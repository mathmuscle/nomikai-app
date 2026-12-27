import { describe, expect, it } from "vitest";
import { applyMessage, newRoom, OMAKASE_MS } from "./room";
import type { ClientMessage, RoomState } from "./types";

const ctx = { now: 1000, rand: () => 0.5 };
const send = (s: RoomState, id: string, msg: ClientMessage) => applyMessage(s, id, msg, ctx);

function choosing(names: string[]): RoomState {
  let s = newRoom("ABCD", 0);
  for (const n of names) s = send(s, n, { type: "join", playerId: n, name: n });
  s = send(s, names[0], { type: "openEntry", sameGame: false });
  return s;
}
function chosen(names: string[], watchers: string[] = []): RoomState {
  let s = choosing(names);
  for (const w of watchers) s = send(s, w, { type: "entry", choice: "watch" });
  s = send(s, names[0], { type: "toSelect" });
  return send(s, names[0], { type: "selectGame", game: "ngword", config: { minutes: 10 } });
}
const ok = (s: RoomState, ...ids: string[]) => ids.reduce((r, id) => send(r, id, { type: "readyOk" }), s);
const offline = (s: RoomState, id: string) => {
  const t = structuredClone(s);
  t.players.find((p) => p.id === id)!.connected = false;
  return t;
};

describe("準備OK", () => {
  it("starts only after every participant is OK, and timers run from then", () => {
    let s = chosen(["a", "b", "c", "w"], ["w"]);
    expect(s.phase).toBe("ready");
    expect(s.pendingGame).toEqual({ game: "ngword", config: { minutes: 10, mode: "solo" } });
    s = ok(s, "a", "b", "a");
    expect(s.phase).toBe("ready");
    expect(s.ready!.ok).toEqual(["a", "b"]);
    s = applyMessage(s, "c", { type: "readyOk" }, { ...ctx, now: 50_000 });
    expect(s.phase).toBe("playing");
    expect(s.game!.participants).toEqual(["a", "b", "c"]);
    expect(s.game!.ngword!.endsAt).toBe(50_000 + 10 * 60_000);
    expect(s.ready).toBeNull();
    expect(ok(s, "c").phase).toBe("playing");
  });

  it("watchers can't tap OK, and late arrivals wait for the next game", () => {
    let s = chosen(["a", "b", "c", "w"], ["w"]);
    expect(() => ok(s, "w")).toThrow("見学");
    s = send(s, "late", { type: "join", playerId: "late", name: "late" });
    s = ok(s, "a", "b", "c");
    expect(s.phase).toBe("playing");
    expect(s.game!.participants).toEqual(["a", "b", "c"]);
  });

  it("can go ahead without phones that are offline, but not without people who are here", () => {
    let s = ok(chosen(["a", "b", "c", "d"]), "a", "b");
    s = offline(s, "d");
    expect(() => send(s, "a", { type: "readySkip" })).toThrow("まだ準備OK");
    s = send(ok(s, "c"), "a", { type: "readySkip" });
    expect(s.phase).toBe("playing");
    expect(s.game!.participants).toEqual(["a", "b", "c"]);
    expect(s.entries.d).toBe("watch");
  });

  it("won't skip offline people when too few would be left", () => {
    const s = offline(ok(chosen(["a", "b", "c"]), "a", "b"), "c");
    expect(() => send(s, "a", { type: "readySkip" })).toThrow("3人以上");
  });

  it("can go back to choosing a game, and OKs don't carry over", () => {
    let s = ok(chosen(["a", "b", "c"]), "a", "b");
    s = send(s, "c", { type: "toSelect" });
    expect(s.phase).toBe("select");
    expect(s.ready).toBeNull();
    s = send(s, "a", { type: "selectGame", game: "yubi", config: {} });
    expect(s.ready!.ok).toEqual([]);
  });
});

describe("ゲーム一覧からゲームに進む", () => {
  const jump = (s: RoomState) => send(s, "a", { type: "openSelect" });

  it("goes to ゲーム選び from the lobby and from 準備OK, keeping who watches", () => {
    let s = choosing(["a", "b", "c"]);
    s = send(s, "c", { type: "entry", choice: "watch" });
    s = jump(send(s, "a", { type: "toLobby" }));
    expect(s.phase).toBe("select");
    expect(s.entries.c).toBe("watch");

    s = jump(chosen(["a", "b", "c"]));
    expect(s.phase).toBe("select");
    expect(s.ready).toBeNull();
    expect(s.pendingGame).toBeNull();
  });

  it("never stops a running game", () => {
    const s = ok(chosen(["a", "b", "c"]), "a", "b", "c");
    expect(s.phase).toBe("playing");
    expect(() => jump(s)).toThrow("ゲーム中です");
  });

  it("stays put when fewer than two phones are online", () => {
    const s = send(choosing(["a", "b"]), "a", { type: "toLobby" });
    expect(() => jump(offline(s, "b"))).toThrow("2人以上");
  });

  it("tells every phone which game was chosen, until the group moves on", () => {
    const pick = (t: RoomState, game: "kuji" | "slot", now: number) => applyMessage(t, "b", { type: "openSelect", game }, { ...ctx, now });
    let s = pick(choosing(["a", "b"]), "kuji", 2000);
    expect(s.pick).toEqual({ game: "kuji", at: 2000 });
    s = pick(s, "slot", 3000); // chosen while already on ゲーム選び
    expect(s.phase).toBe("select");
    expect(s.pick).toEqual({ game: "slot", at: 3000 });
    expect(() => send(s, "a", { type: "openSelect", game: "nope" as "kuji" })).toThrow("不明なゲーム");

    const started = send(s, "a", { type: "selectGame", game: "kuji", config: { hits: 1, misses: 1 } });
    expect(send(started, "a", { type: "toSelect" }).pick ?? null).toBeNull();
    s = send(s, "a", { type: "openEntry", sameGame: false });
    expect(send(s, "a", { type: "toSelect" }).pick ?? null).toBeNull();
  });

  it("おまかせの結果は全員に伝わり、抽選中の2回目と、ゲームが決まった後の押し遅れは無視する", () => {
    const draw = (t: RoomState, id: string, game: "kuji" | "slot", now: number) => applyMessage(t, id, { type: "openSelect", game, omakase: true }, { ...ctx, now });
    let s = send(choosing(["a", "b"]), "a", { type: "openSelect" });
    s = draw(s, "a", "kuji", 5000);
    expect(s.pick).toEqual({ game: "kuji", at: 5000, omakase: true });
    expect(draw(s, "b", "slot", 5000 + OMAKASE_MS - 1).pick!.game).toBe("kuji");
    expect(draw(s, "b", "slot", 5000 + OMAKASE_MS).pick!.game).toBe("slot");
    const chosen = send(s, "a", { type: "selectGame", game: "kuji", config: { hits: 1, misses: 1 } });
    const late = draw(chosen, "b", "slot", 9000);
    expect(late.phase).toBe("ready");
    expect(late.pendingGame).toEqual(chosen.pendingGame);
  });
});

describe("人数の上限", () => {
  it.each([["baba", 8], ["doubt", 8], ["daifugo", 6]] as const)("%s は%i人まで。人が増えてから同じゲームを選んでも始まらない", (game, max) => {
    const ids = Array.from({ length: max + 1 }, (_, i) => `p${i}`);
    const start = (n: number) => send(send(choosing(ids.slice(0, n)), "p0", { type: "openSelect" }), "p0", { type: "selectGame", game, config: {} } as ClientMessage);
    expect(start(max).phase).toBe("ready");
    expect(() => start(max + 1)).toThrow(`${max}人まで`);
  });
});
