import { describe, expect, it } from "vitest";
import { applyMessage, newRoom, RoomError } from "./room";
import { judgeTiming, rankTiming, resolveTarget } from "./timing";
import { DRINK_PENALTIES, SOBER_PENALTIES } from "./penalties";
import type { ClientMessage, RoomState, TimingConfig } from "./types";

const ctx = { now: 1000, rand: () => 0.5 };

function run(state: RoomState, steps: [string, ClientMessage][]): RoomState {
  return steps.reduce((s, [id, msg]) => applyMessage(s, id, msg, ctx), state);
}

function roomWith(names: string[]): RoomState {
  return run(
    newRoom("ABCD", 0),
    names.map((n) => [n, { type: "join", playerId: n, name: n }]),
  );
}

function startTiming(s: RoomState, ids: string[], config: TimingConfig = { target: 10, loserCount: 1, mode: "solo" }) {
  s = applyMessage(s, ids[0], { type: "selectGame", game: "timing", config }, ctx);
  for (const id of ids) s = applyMessage(s, id, { type: "entry", choice: "join" }, ctx);
  return applyMessage(s, ids[0], { type: "startGame" }, ctx);
}

describe("joining", () => {
  it("adds players and dedupes names", () => {
    const s = run(newRoom("ABCD", 0), [
      ["p1", { type: "join", playerId: "p1", name: "なおと" }],
      ["p2", { type: "join", playerId: "p2", name: "なおと" }],
    ]);
    expect(s.players.map((p) => p.name)).toEqual(["なおと", "なおと2"]);
  });

  it("rejoining keeps one player", () => {
    let s = roomWith(["a"]);
    s = applyMessage(s, "a", { type: "join", playerId: "a", name: "A2" }, ctx);
    expect(s.players).toHaveLength(1);
    expect(s.players[0].name).toBe("A2");
  });

  it("caps the room at 12", () => {
    const s = roomWith(Array.from({ length: 12 }, (_, i) => `p${i}`));
    expect(() => applyMessage(s, "x", { type: "join", playerId: "x", name: "x" }, ctx)).toThrow(RoomError);
  });

  it("rejects empty names", () => {
    expect(() => applyMessage(newRoom("ABCD", 0), "a", { type: "join", playerId: "a", name: "   " }, ctx)).toThrow(RoomError);
  });
});

describe("timing game", () => {
  it("needs two participants", () => {
    let s = roomWith(["a", "b"]);
    s = applyMessage(s, "a", { type: "selectGame", game: "timing", config: { target: 5, loserCount: 1, mode: "solo" } }, ctx);
    s = applyMessage(s, "a", { type: "entry", choice: "join" }, ctx);
    s = applyMessage(s, "b", { type: "entry", choice: "watch" }, ctx);
    expect(() => applyMessage(s, "a", { type: "startGame" }, ctx)).toThrow("2人以上");
  });

  it("finishes when everyone records, ranks, and updates stats", () => {
    let s = startTiming(roomWith(["a", "b", "c"]), ["a", "b", "c"]);
    expect(s.phase).toBe("playing");
    s = applyMessage(s, "a", { type: "timingSubmit", elapsedMs: 10100 }, ctx);
    s = applyMessage(s, "b", { type: "timingSubmit", elapsedMs: 9000 }, ctx);
    expect(s.phase).toBe("playing");
    s = applyMessage(s, "c", { type: "timingSubmit", elapsedMs: 10050 }, ctx);
    expect(s.phase).toBe("result");
    const r = s.game!.result!;
    expect(r.rows.map((x) => x.playerId)).toEqual(["c", "a", "b"]);
    expect(r.winners).toEqual(["c"]);
    expect(r.losers).toEqual(["b"]);
    expect(r.penalties).toHaveLength(1);
    expect(s.stats.c).toEqual({ played: 1, wins: 1, losses: 0 });
    expect(s.stats.b).toEqual({ played: 1, wins: 0, losses: 1 });
    expect(s.stats.a).toEqual({ played: 1, wins: 0, losses: 0 });
  });

  it("watchers are not counted", () => {
    let s = roomWith(["a", "b", "c"]);
    s = applyMessage(s, "a", { type: "selectGame", game: "timing", config: { target: 5, loserCount: 1, mode: "solo" } }, ctx);
    s = run(s, [
      ["a", { type: "entry", choice: "join" }],
      ["b", { type: "entry", choice: "join" }],
      ["c", { type: "entry", choice: "watch" }],
      ["a", { type: "startGame" }],
    ]);
    expect(s.game!.participants).toEqual(["a", "b"]);
    expect(() => applyMessage(s, "c", { type: "timingSubmit", elapsedMs: 5000 }, ctx)).toThrow(RoomError);
    s = run(s, [
      ["a", { type: "timingSubmit", elapsedMs: 5000 }],
      ["b", { type: "timingSubmit", elapsedMs: 6000 }],
    ]);
    expect(s.stats.c.played).toBe(0);
  });

  it("closing early puts missing records last", () => {
    let s = startTiming(roomWith(["a", "b", "c"]), ["a", "b", "c"]);
    s = applyMessage(s, "a", { type: "timingSubmit", elapsedMs: 15000 }, ctx);
    s = applyMessage(s, "b", { type: "closeRound" }, ctx);
    expect(s.phase).toBe("result");
    const rows = s.game!.result!.rows;
    expect(rows[0].playerId).toBe("a");
    expect(s.game!.result!.losers).toHaveLength(1);
    expect(rows.slice(1).every((r) => r.elapsedMs === null)).toBe(true);
  });

  it("caps loser count at participants - 1", () => {
    const s = startTiming(roomWith(["a", "b"]), ["a", "b"], { target: 3, loserCount: 5, mode: "solo" });
    expect(s.game!.config.loserCount).toBe(1);
  });

  it("supports several losers", () => {
    let s = startTiming(roomWith(["a", "b", "c", "d"]), ["a", "b", "c", "d"], { target: 10, loserCount: 2, mode: "solo" });
    s = run(s, [
      ["a", { type: "timingSubmit", elapsedMs: 10000 }],
      ["b", { type: "timingSubmit", elapsedMs: 12000 }],
      ["c", { type: "timingSubmit", elapsedMs: 10500 }],
      ["d", { type: "timingSubmit", elapsedMs: 7000 }],
    ]);
    expect(s.game!.result!.losers.sort()).toEqual(["b", "d"]);
    expect(new Set(s.game!.result!.penalties.map((p) => p.text)).size).toBe(2);
  });

  it("team mode needs both teams and judges by average", () => {
    let s = roomWith(["a", "b", "c", "d"]);
    const cfg = { target: 10, loserCount: 1, mode: "team" as const };
    expect(() => startTiming(s, ["a", "b", "c", "d"], cfg)).toThrow("チーム");
    s = run(s, [
      ["a", { type: "setTeam", team: "A" }],
      ["b", { type: "setTeam", team: "A" }],
      ["c", { type: "setTeam", team: "B" }],
      ["d", { type: "setTeam", team: "B" }],
    ]);
    s = startTiming(s, ["a", "b", "c", "d"], cfg);
    s = run(s, [
      ["a", { type: "timingSubmit", elapsedMs: 10000 }], // A: 0, 3000 → 1500
      ["b", { type: "timingSubmit", elapsedMs: 13000 }],
      ["c", { type: "timingSubmit", elapsedMs: 9000 }], // B: 1000, 1000 → 1000
      ["d", { type: "timingSubmit", elapsedMs: 11000 }],
    ]);
    const r = s.game!.result!;
    expect(r.winners.sort()).toEqual(["c", "d"]);
    expect(r.losers.sort()).toEqual(["a", "b"]);
    expect(r.teams!.find((t) => t.team === "B")!.avgDiffMs).toBe(1000);
  });

  it("only the first record counts", () => {
    let s = startTiming(roomWith(["a", "b", "c"]), ["a", "b", "c"]);
    s = applyMessage(s, "a", { type: "timingSubmit", elapsedMs: 1000 }, ctx);
    s = applyMessage(s, "a", { type: "timingSubmit", elapsedMs: 10000 }, ctx);
    expect(s.game!.records.a.elapsedMs).toBe(1000);
  });
});

describe("penalties", () => {
  function finished(drinkMode: boolean) {
    let s = roomWith(["a", "b"]);
    s = applyMessage(s, "a", { type: "setSettings", settings: { drinkMode } }, ctx);
    s = startTiming(s, ["a", "b"]);
    return run(s, [
      ["a", { type: "timingSubmit", elapsedMs: 10000 }],
      ["b", { type: "timingSubmit", elapsedMs: 20000 }],
    ]);
  }

  it("never picks drinking penalties when drinking is off", () => {
    for (let i = 0; i < 20; i++) {
      const s = finished(false);
      expect(SOBER_PENALTIES).toContain(s.game!.result!.penalties[0].text);
    }
    expect(DRINK_PENALTIES.every((p) => p.includes("ソフトドリンク"))).toBe(true);
  });

  it("lets the loser reroll once", () => {
    let s = finished(false);
    const before = s.game!.result!.penalties[0].text;
    expect(() => applyMessage(s, "a", { type: "reroll" }, ctx)).toThrow(RoomError);
    s = applyMessage(s, "b", { type: "reroll" }, ctx);
    expect(s.game!.result!.penalties[0].text).not.toBe(before);
    expect(() => applyMessage(s, "b", { type: "reroll" }, ctx)).toThrow("1回だけ");
  });
});

describe("helpers", () => {
  it("random target is within 1-30", () => {
    expect(resolveTarget({ target: 0, loserCount: 1, mode: "solo" }, () => 0)).toBe(1);
    expect(resolveTarget({ target: 0, loserCount: 1, mode: "solo" }, () => 0.9999)).toBe(30);
    expect(resolveTarget({ target: 12, loserCount: 1, mode: "solo" })).toBe(12);
  });

  it("ties share a rank", () => {
    const rows = rankTiming(["a", "b", "c"], { a: { elapsedMs: 900 }, b: { elapsedMs: 1100 }, c: { elapsedMs: 1500 } }, 1);
    expect(rows.map((r) => r.rank)).toEqual([1, 1, 3]);
  });

  it("solo judge with 2 players has one winner and one loser", () => {
    const r = judgeTiming({ target: 1, loserCount: 1, mode: "solo" }, ["a", "b"], { a: { elapsedMs: 1000 }, b: { elapsedMs: 2000 } }, 1, []);
    expect(r.winners).toEqual(["a"]);
    expect(r.losers).toEqual(["b"]);
  });
});
