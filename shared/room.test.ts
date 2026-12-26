import { describe, expect, it } from "vitest";
import { applyMessage, dropRemovedGame, newRoom, publicView, RoomError } from "./room";
import { allReady } from "./testing";
import { judgeTiming, rankTiming, resolveTarget } from "./timing";
import { DRINK_PENALTY, PENALTIES, penaltyText } from "./penalties";
import { connects, currentDrawer, stuckChain, findBreaks, lastDrawing, lastSound, toHiragana } from "./shiritori";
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
  s = applyMessage(s, ids[0], { type: "openEntry", sameGame: false }, ctx);
  for (const p of s.players) s = applyMessage(s, p.id, { type: "entry", choice: ids.includes(p.id) ? "join" : "watch" }, ctx);
  s = applyMessage(s, ids[0], { type: "toSelect" }, ctx);
  return allReady(applyMessage(s, ids[0], { type: "selectGame", game: "timing", config }, ctx), ctx);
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

  it("caps the room at 30", () => {
    const s = roomWith(Array.from({ length: 30 }, (_, i) => `p${i}`));
    expect(() => applyMessage(s, "x", { type: "join", playerId: "x", name: "x" }, ctx)).toThrow(RoomError);
  });

  it("rejects empty names", () => {
    expect(() => applyMessage(newRoom("ABCD", 0), "a", { type: "join", playerId: "a", name: "   " }, ctx)).toThrow(RoomError);
  });
});

describe("timing game", () => {
  it("needs two participants before choosing a game", () => {
    let s = roomWith(["a", "b"]);
    s = applyMessage(s, "a", { type: "openEntry", sameGame: false }, ctx);
    expect(s.entries).toEqual({ a: "join", b: "join" });
    s = applyMessage(s, "b", { type: "entry", choice: "watch" }, ctx);
    expect(() => applyMessage(s, "a", { type: "toSelect" }, ctx)).toThrow("2人以上");
  });

  it("continuing the same game goes back to the participation check and keeps choices", () => {
    let s = startTiming(roomWith(["a", "b", "c"]), ["a", "b"]);
    s = run(s, [
      ["a", { type: "timingSubmit", elapsedMs: 10000 }],
      ["b", { type: "timingSubmit", elapsedMs: 9000 }],
    ]);
    s = applyMessage(s, "c", { type: "openEntry", sameGame: true }, ctx);
    expect(s.phase).toBe("entry");
    expect(s.pendingGame).toMatchObject({ game: "timing", config: { target: 10 } });
    expect(s.entries.c).toBe("watch");
    s = applyMessage(s, "c", { type: "entry", choice: "join" }, ctx);
    s = allReady(applyMessage(s, "c", { type: "startGame" }, ctx), ctx);
    expect(s.phase).toBe("playing");
    expect(s.game!.participants.sort()).toEqual(["a", "b", "c"]);
  });

  it("choosing another game goes to game selection", () => {
    let s = startTiming(roomWith(["a", "b"]), ["a", "b"]);
    s = applyMessage(s, "a", { type: "closeRound" }, ctx);
    s = applyMessage(s, "a", { type: "openEntry", sameGame: false }, ctx);
    expect(s.pendingGame).toBeNull();
    expect(() => applyMessage(s, "a", { type: "startGame" }, ctx)).toThrow("ゲームを選んで");
    s = applyMessage(s, "a", { type: "toSelect" }, ctx);
    expect(s.phase).toBe("select");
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
    expect(s.stats.c).toEqual({ played: 1, wins: 1, losses: 0, games: { timing: 1 } });
    expect(s.stats.b).toEqual({ played: 1, wins: 0, losses: 1, games: { timing: 1 } });
    expect(s.stats.a).toEqual({ played: 1, wins: 0, losses: 0, games: { timing: 1 } });
  });

  it("watchers are not counted", () => {
    let s = startTiming(roomWith(["a", "b", "c"]), ["a", "b"], { target: 5, loserCount: 1, mode: "solo" });
    expect(s.game!.participants).toEqual(["a", "b"]);
    expect(() => applyMessage(s, "c", { type: "timingSubmit", elapsedMs: 5000 }, ctx)).toThrow(RoomError);
    s = run(s, [
      ["a", { type: "timingSubmit", elapsedMs: 5000 }],
      ["b", { type: "timingSubmit", elapsedMs: 6000 }],
    ]);
    expect(s.stats.c.played).toBe(0);
    expect(s.stats.c.games).toBeUndefined();
  });

  it("counts how many times each game was played, but not aborted ones", () => {
    let s = startTiming(roomWith(["a", "b"]), ["a", "b"]);
    s = applyMessage(s, "a", { type: "closeRound" }, ctx);
    // A room made before per-game counts existed keeps its total and starts counting from here.
    delete s.stats.b.games;
    s = startTiming(s, ["a", "b"]);
    s = applyMessage(s, "a", { type: "closeRound" }, ctx);
    expect(s.stats.a).toMatchObject({ played: 2, games: { timing: 2 } });
    expect(s.stats.b).toMatchObject({ played: 2, games: { timing: 1 } });
    s = startTiming(s, ["a", "b"]);
    s = applyMessage(s, "a", { type: "abortGame" }, ctx);
    expect(s.stats.a.games).toEqual({ timing: 2 });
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

  it("only players can end a round early", () => {
    let s = startTiming(roomWith(["a", "b", "c"]), ["a", "b"]);
    expect(() => applyMessage(s, "c", { type: "closeRound" }, ctx)).toThrow("参加していません");
    s = applyMessage(s, "b", { type: "closeRound" }, ctx);
    expect(s.phase).toBe("result");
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

  it("picks from the list in the design doc", () => {
    const pen = finished(true).game!.result!.penalties[0];
    expect(PENALTIES.map((p) => penaltyText(p, 1))).toContain(pen.text);
    expect(pen.kind).toBe("random");
  });

  it("fills in the push-up count from the number of losers", () => {
    expect(penaltyText("負けた人数×5回の腕立て伏せ", 3)).toBe("腕立て伏せ15回（負けた人数×5回）");
    expect(penaltyText("プランク30秒", 3)).toBe("プランク30秒");
  });

  it("lets the loser change it once", () => {
    let s = finished(false);
    const before = s.game!.result!.penalties[0].text;
    expect(() => applyMessage(s, "a", { type: "reroll" }, ctx)).toThrow(RoomError);
    s = applyMessage(s, "b", { type: "reroll" }, ctx);
    expect(s.game!.result!.penalties[0].text).not.toBe(before);
    expect(() => applyMessage(s, "b", { type: "reroll" }, ctx)).toThrow("1回だけ");
  });

  it("allows drinking only when drinking is on", () => {
    expect(() => applyMessage(finished(false), "b", { type: "penaltyDrink" }, ctx)).toThrow("飲みなし");
    const s = applyMessage(finished(true), "b", { type: "penaltyDrink" }, ctx);
    expect(s.game!.result!.penalties[0]).toMatchObject({ text: DRINK_PENALTY, kind: "drink" });
  });

  it("lets the loser decide their own", () => {
    const s = applyMessage(finished(false), "b", { type: "penaltyCustom", text: "  逆立ちする " }, ctx);
    expect(s.game!.result!.penalties[0]).toMatchObject({ text: "逆立ちする", kind: "custom" });
    expect(() => applyMessage(s, "b", { type: "penaltyCustom", text: " " }, ctx)).toThrow(RoomError);
  });
});

describe("絵しりとり", () => {
  const img = "data:image/png;base64,AAAA";
  function startShiritori(names: string[], mode: "solo" | "team" = "solo") {
    let s = roomWith(names);
    if (mode === "team") names.forEach((n, i) => (s = applyMessage(s, n, { type: "setTeam", team: i % 2 ? "B" : "A" }, ctx)));
    s = applyMessage(s, names[0], { type: "openEntry", sameGame: false }, ctx);
    s = applyMessage(s, names[0], { type: "toSelect" }, ctx);
    return allReady(applyMessage(s, names[0], { type: "selectGame", game: "shiritori", config: { mode, minutes: 2 } }, ctx), ctx);
  }
  const later = { ...ctx, now: ctx.now + 2 * 60_000 };
  const timeUp = (s: RoomState) => applyMessage(s, "a", { type: "shiritoriTimeUp" }, later);
  const drawer = (s: RoomState, c = 0) => s.game!.shiritori!.chains[c].order[s.game!.shiritori!.chains[c].turns.length];

  it("needs 4 people", () => {
    expect(() => startShiritori(["a", "b", "c"])).toThrow("4人以上");
  });

  it("plays in order, hides answers, and judges breaks", () => {
    let s = startShiritori(["a", "b", "c", "d"]);
    const chain = s.game!.shiritori!.chains[0];
    chain.startWord = "りんご";
    const words = ["ゴリラ", "らっぱ", "めだか", "かばん"]; // らっぱ→めだか breaks, かばん ends in ん
    for (const w of words) {
      const who = drawer(s);
      const other = s.players.find((p) => p.id !== who)!.id;
      expect(() => applyMessage(s, other, { type: "shiritoriSubmit", image: img, word: "あ" }, ctx)).toThrow("あなたの番");
      s = applyMessage(s, who, { type: "shiritoriSubmit", image: img, word: w }, ctx);
      if (s.phase === "playing") {
        const view = publicView(s).game!.shiritori!.chains[0].turns;
        expect(view.every((t) => t.word === null)).toBe(true);
        expect(view.slice(0, -1).every((t) => t.image === null)).toBe(true);
        expect(view[view.length - 1].image).toBe(img);
      }
    }
    // Turns go round again until the time limit.
    expect(s.phase).toBe("playing");
    expect(applyMessage(s, "a", { type: "shiritoriTimeUp" }, ctx).phase).toBe("playing"); // too early: ignored
    s = timeUp(s);
    expect(s.phase).toBe("result");
    const r = s.game!.result!;
    expect(r.breaks!.map((b) => [b.turn, b.reason])).toEqual([
      [2, "mismatch"],
      [3, "n"],
    ]);
    const order = s.game!.shiritori!.chains[0].order;
    expect(r.losers.sort()).toEqual([order[2], order[3]].sort());
    expect(r.winners.sort()).toEqual([order[0], order[1]].sort());
    expect(publicView(s).game!.shiritori!.chains[0].turns[0].word).toBe("ごりら");
  });

  it("rejects non-kana answers and requires a name", () => {
    const s = startShiritori(["a", "b", "c", "d"]);
    expect(() => applyMessage(s, drawer(s), { type: "shiritoriSubmit", image: img, word: "apple" }, ctx)).toThrow("ひらがな");
    expect(() => applyMessage(s, drawer(s), { type: "shiritoriSubmit", image: img, word: " " }, ctx)).toThrow("名前");
  });

  it("uses one time limit for the whole chain, 1-10 minutes", () => {
    let s = startShiritori(["a", "b", "c", "d"]);
    expect(s.game!.shiritori!.endsAt).toBe(ctx.now + 2 * 60_000);
    const order = s.game!.shiritori!.chains[0].order;
    for (let i = 0; i < 5; i++) s = applyMessage(s, order[i % 4], { type: "shiritoriSubmit", image: img, word: "ごりら" }, ctx);
    expect(s.game!.shiritori!.chains[0].turns[4].playerId).toBe(order[0]); // wrapped around
    // A last drawing just after the limit still counts; a late one ends the game instead.
    s = applyMessage(s, order[1], { type: "shiritoriSubmit", image: img, word: "らくだ" }, { ...ctx, now: later.now + 3000 });
    expect(s.game!.shiritori!.chains[0].turns).toHaveLength(6);
    s = applyMessage(s, order[2], { type: "shiritoriSubmit", image: img, word: "だるま" }, { ...ctx, now: later.now + 9000 });
    expect(s.phase).toBe("result");
    expect(s.game!.shiritori!.chains[0].turns).toHaveLength(6);
    let t = roomWith(["a", "b", "c", "d"]);
    t = applyMessage(t, "a", { type: "openEntry", sameGame: false }, ctx);
    t = applyMessage(t, "a", { type: "toSelect" }, ctx);
    t = allReady(applyMessage(t, "a", { type: "selectGame", game: "shiritori", config: { mode: "solo", minutes: 99 } }, ctx), ctx);
    expect(t.game!.shiritori!.config.minutes).toBe(10);
  });

  it("closing in a team game skips only the offline drawer, not the other team's", () => {
    let s = startShiritori(["a", "b", "c", "d"], "team");
    const [one, two] = s.game!.shiritori!.chains;
    s.players.find((p) => p.id === currentDrawer(two))!.connected = false;
    expect(stuckChain(s.game!.shiritori!, s.players)).toBe(two);
    const by = s.players.find((p) => p.id !== currentDrawer(one) && p.connected)!.id;
    s = applyMessage(s, by, { type: "closeRound" }, ctx);
    expect(s.game!.shiritori!.chains.map((c) => c.turns.length)).toEqual([0, 1]);
  });

  it("closing skips the current drawer as missed", () => {
    let s = startShiritori(["a", "b", "c", "d"]);
    const who = drawer(s);
    s = applyMessage(s, "a", { type: "closeRound" }, ctx);
    expect(s.game!.shiritori!.chains[0].turns[0]).toMatchObject({ playerId: who, missed: true });
  });

  const submit = (s: RoomState, word: string) => applyMessage(s, drawer(s), { type: "shiritoriSubmit", image: img, word }, ctx);
  const pass = (s: RoomState, c = 0) => applyMessage(s, drawer(s, c), { type: "shiritoriPass" }, ctx);

  it("a pass hands the previous drawing on to the next person", () => {
    let s = startShiritori(["a", "b", "c", "d"]);
    const order = s.game!.shiritori!.chains[0].order;
    s = pass(submit(s, "ごりら"));
    const chain = publicView(s).game!.shiritori!.chains[0];
    expect(currentDrawer(chain)).toBe(order[2]);
    expect(lastDrawing(chain)).toMatchObject({ playerId: order[0], image: img, word: null });
  });

  it("only the current drawer can pass", () => {
    const s = startShiritori(["a", "b", "c", "d"]);
    const other = s.game!.shiritori!.chains[0].order[1];
    expect(() => applyMessage(s, other, { type: "shiritoriPass" }, ctx)).toThrow("あなたの番");
  });

  it("each person can pass only once per game", () => {
    let s = startShiritori(["a", "b", "c", "d"]);
    const first = drawer(s);
    for (let i = 0; i < 4; i++) s = pass(s);
    expect(currentDrawer(s.game!.shiritori!.chains[0])).toBe(first);
    expect(() => applyMessage(s, first, { type: "shiritoriPass" }, ctx)).toThrow("1回");
  });

  it("a pass is not a break, and the next word follows the last drawn one", () => {
    let s = startShiritori(["a", "b", "c", "d"]);
    s.game!.shiritori!.chains[0].startWord = "りんご";
    s = timeUp(submit(pass(submit(s, "ごりら")), "らくだ"));
    expect(s.game!.result!.breaks).toEqual([]);
    expect(s.game!.result!.losers).toEqual([]);
  });

  it("a pass does not count as a drawing in the team score", () => {
    let s = startShiritori(["a", "b", "c", "d"], "team");
    s.game!.shiritori!.chains.forEach((c) => (c.startWord = "りんご"));
    s = submit(pass(s), "ごりら");
    s = timeUp(s);
    expect(s.game!.result!.teamLinks).toEqual([
      { team: "A", ok: 1, total: 1 },
      { team: "B", ok: 0, total: 0 },
    ]);
  });

  it("team mode runs one chain per team and compares links", () => {
    let s = startShiritori(["a", "b", "c", "d"], "team");
    const chains = s.game!.shiritori!.chains;
    expect(chains.map((c) => c.team)).toEqual(["A", "B"]);
    chains.forEach((c) => (c.startWord = "りんご"));
    // Team A connects both, team B breaks once.
    const plan: Record<string, string[]> = { A: ["ごりら", "らくだ"], B: ["ごま", "いぬ"] };
    for (let i = 0; i < 2; i++)
      for (let c = 0; c < 2; c++) s = applyMessage(s, drawer(s, c), { type: "shiritoriSubmit", image: img, word: plan[chains[c].team!][i] }, ctx);
    s = timeUp(s);
    const r = s.game!.result!;
    expect(r.teamLinks).toEqual([
      { team: "A", ok: 2, total: 2 },
      { team: "B", ok: 1, total: 2 },
    ]);
    expect(r.winners.sort()).toEqual(["a", "c"]);
  });

  it("kana helpers", () => {
    expect(toHiragana("ゴリラ")).toBe("ごりら");
    expect(lastSound("コーヒー")).toBe("ひ");
    expect(lastSound("きしゃ")).toBe("や");
    expect(connects("かば", "はと")).toBe(true);
    expect(connects("りんご", "こま")).toBe(true);
    expect(connects("りんご", "まり")).toBe(false);
    expect(findBreaks([{ team: null, order: ["x"], startWord: "ねこ", turns: [{ playerId: "x", image: null, word: null, missed: true }], turnStartedAt: 0 }])[0].reason).toBe("missed");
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

describe("team setup from the game screen", () => {
  it("anyone can set another player's team, and shuffling skips watchers", () => {
    let s = roomWith(["a", "b", "c", "d", "e"]);
    s = applyMessage(s, "a", { type: "openEntry", sameGame: false }, ctx);
    s = applyMessage(s, "e", { type: "entry", choice: "watch" }, ctx);
    s = applyMessage(s, "a", { type: "toSelect" }, ctx);
    s = applyMessage(s, "a", { type: "setTeam", team: "B", playerId: "c" }, ctx);
    expect(s.players.find((p) => p.id === "c")!.team).toBe("B");
    s = applyMessage(s, "a", { type: "shuffleTeams" }, ctx);
    expect(s.players.find((p) => p.id === "e")!.team).toBeNull();
    const teams = ["a", "b", "c", "d"].map((id) => s.players.find((p) => p.id === id)!.team);
    expect(teams.filter((t) => t === "A")).toHaveLength(2);
    s = allReady(applyMessage(s, "a", { type: "selectGame", game: "timing", config: { target: 10, loserCount: 1, mode: "team" } }, ctx), ctx);
    expect(s.phase).toBe("playing");
  });
});

describe("a game taken out of the app", () => {
  /** A room saved by the older version, as it comes out of storage. */
  const saved = (over: object) => {
    const s = structuredClone(roomWith(["a", "b", "c"]));
    s.stats.a = { played: 2, wins: 1, losses: 0, games: { metsu: 2 } as never };
    return Object.assign(s, over) as RoomState;
  };
  const game = { type: "metsu", metsu: { stage: "draw" }, participants: ["a", "b", "c"] };
  const pendingGame = { game: "metsu", config: {} };

  it.each([
    ["playing", { phase: "playing", game }],
    ["result", { phase: "result", game }],
    ["ready", { phase: "ready", pendingGame, ready: { participants: ["a", "b", "c"], ok: [] } }],
    ["entry", { phase: "entry", game, pendingGame }],
  ])("a room saved in %s goes back to the participation check, and can go on to another game", (_, over) => {
    const s = saved(over);
    dropRemovedGame(s);
    expect([s.phase, s.game, s.pendingGame, s.ready]).toEqual(["entry", null, null, null]);
    expect(s.stats.a.played).toBe(2);
    expect(applyMessage(s, "a", { type: "toSelect" }, ctx).phase).toBe("select");
  });

  it("forgets it as the chosen game", () => {
    const s = saved({ phase: "select", pick: { game: "metsu", at: 0 } });
    dropRemovedGame(s);
    expect([s.phase, s.pick]).toEqual(["select", null]);
  });

  it("leaves the other games alone", () => {
    const s = saved({ phase: "result", game: { type: "timing" }, pendingGame: { game: "maru", config: {} } });
    const before = structuredClone(s);
    dropRemovedGame(s);
    expect(s).toEqual(before);
  });

  it("can't be chosen from a page opened before", () => {
    const s = saved({ phase: "select" });
    expect(() => applyMessage(s, "a", { type: "selectGame", game: "metsu", config: {} } as never, ctx)).toThrow("まだありません");
    expect(() => applyMessage(s, "a", { type: "openSelect", game: "metsu" } as never, ctx)).toThrow("不明なゲーム");
  });
});
