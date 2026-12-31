import { describe, expect, it } from "vitest";
import { applyMessage, newRoom, publicView } from "./room";
import { allReady } from "./testing";
import { rankOf } from "./cards";
import { CHICKEN_END_MS, chickenRange, chickenValue, fitKuji, hiloCards, judgeChicken, judgePoker, judgeStealth, winningHands } from "./party4";
import type { ClientMessage, GameSpec, RoomState } from "./types";

let now = 1000;
let r = 0.5;
const ctx = { get now() { return now; }, rand: () => r };
const send = (s: RoomState, id: string, msg: ClientMessage) => applyMessage(s, id, msg, ctx);

function started(names: string[], spec: GameSpec): RoomState {
  now = 1000;
  let s = newRoom("ABCD", 0);
  for (const n of names) s = send(s, n, { type: "join", playerId: n, name: n });
  s = send(s, names[0], { type: "openEntry", sameGame: false });
  s = send(s, names[0], { type: "toSelect" });
  return allReady(send(s, names[0], { type: "selectGame", ...spec }), ctx);
}

describe("ハイ＆ロー", () => {
  it("shows real cards: the drawn numbers, and never the same card twice", () => {
    const turn = (from: number, to: number) => ({ playerId: "a", from, to, guess: null, out: false });
    expect(hiloCards({ current: 7, history: [] }).map(rankOf)).toEqual([7]);
    const cards = hiloCards({ current: 7, history: [turn(7, 12), turn(12, 7), turn(7, 12), turn(12, 7), turn(7, 12), turn(12, 7)] });
    expect(cards.map(rankOf)).toEqual([7, 12, 7, 12, 7, 12, 7]);
    expect(new Set(cards).size).toBe(7);
  });

  it("takes turns guessing against the previous number; never the same number; the first wrong guess ends it", () => {
    let s = started(["a", "b", "c"], { game: "hilo", config: {} });
    const h = s.game!.hilo!;
    h.alive = ["a", "b", "c"];
    h.turn = "a";
    h.current = 7;
    h.deck = [10, 10, 2, 5];
    expect(publicView(s, "b").game!.hilo!.deck).toEqual([]);
    expect(() => send(s, "b", { type: "hiloGuess", guess: "high" })).toThrow();
    s = send(s, "a", { type: "hiloGuess", guess: "high" }); // 7→10 right
    s = send(s, "a", { type: "hiloNext" });
    expect(s.game!.hilo!.turn).toBe("b");
    s = send(s, "b", { type: "hiloGuess", guess: "low" }); // 10 is skipped: 10→2 right
    expect(s.game!.hilo!.history.at(-1)).toMatchObject({ from: 10, to: 2, out: false });
    s = send(s, "a", { type: "hiloNext" });
    s = send(s, "c", { type: "hiloGuess", guess: "high" }); // 2→10 right
    s = send(s, "a", { type: "hiloNext" });
    s = send(s, "a", { type: "hiloGuess", guess: "high" }); // 10→5 wrong
    expect(s.game!.hilo!.history.at(-1)!.out).toBe(true);
    s = send(s, "a", { type: "hiloNext" });
    expect(s.phase).toBe("result");
    expect(s.game!.result).toMatchObject({ winners: ["b", "c"], losers: ["a"] });
  });

  it.each([13, 1])("gives the next player a new card after %i", (end) => {
    let s = started(["a", "b"], { game: "hilo", config: {} });
    const h = s.game!.hilo!;
    h.alive = ["a", "b"];
    h.turn = "a";
    h.current = 7;
    h.deck = [end, 2, 5, 9];
    s = send(s, "a", { type: "hiloGuess", guess: end === 13 ? "high" : "low" });
    expect(s.game!.hilo!.current).toBe(end);
    s = send(s, "a", { type: "hiloNext" });
    expect(s.game!.hilo!).toMatchObject({ turn: "b", current: 5, deck: [2, 9] });
    expect(hiloCards(s.game!.hilo!).map(rankOf)).toEqual([7, end, 5]);
    s = send(s, "b", { type: "hiloGuess", guess: "low" });
    expect(hiloCards(s.game!.hilo!).map(rankOf)).toEqual([7, end, 5, 2]);
  });

  it("treats no guess at time-up as wrong", () => {
    let s = started(["a", "b"], { game: "hilo", config: {} });
    const h = s.game!.hilo!;
    h.current = 7;
    h.deck = [10];
    const who = h.turn;
    s = send(s, "a", { type: "roundTimeUp" });
    expect(s.game!.hilo!.stage).toBe("guess"); // too early
    now += 16000;
    s = send(s, "a", { type: "roundTimeUp" });
    expect(s.game!.hilo!.history[0]).toMatchObject({ playerId: who, guess: null, out: true });
  });
});

describe("くじ引き", () => {
  it("fits hits and misses to the players", () => {
    expect(fitKuji({ hits: 5, misses: 5 }, 4)).toEqual({ hits: 4, misses: 0 });
    expect(fitKuji({ hits: 0, misses: 0 }, 4)).toEqual({ hits: 0, misses: 1 });
  });

  it("first come first served; only the drawer sees their card; hits win and misses lose", () => {
    let s = started(["a", "b", "c"], { game: "kuji", config: { hits: 1, misses: 1 } });
    const deck = s.game!.kuji!.deck;
    expect([...deck].sort()).toEqual(["hit", "miss", "safe"]);
    s = send(s, "a", { type: "kujiPick", card: 2 });
    expect(() => send(s, "b", { type: "kujiPick", card: 2 })).toThrow();
    expect(() => send(s, "a", { type: "kujiPick", card: 1 })).toThrow();
    expect(publicView(s, "a").game!.kuji!.deck).toEqual([null, null, deck[2]]);
    expect(publicView(s, "b").game!.kuji!.deck).toEqual([null, null, null]);
    expect(publicView(s, "b").game!.kuji!.picks).toEqual({ a: 2 });
    s = send(s, "b", { type: "kujiPick", card: 0 });
    s = send(s, "c", { type: "kujiPick", card: 1 });
    expect(s.phase).toBe("result");
    const owner = (kind: string) => ["a", "b", "c"].find((id) => deck[s.game!.kuji!.picks[id]] === kind)!;
    expect(s.game!.result!.winners).toEqual([owner("hit")]);
    expect(s.game!.result!.losers).toEqual([owner("miss")]);
  });
});

describe("ジャンケン大会", () => {
  it("finds the winning hands", () => {
    expect(winningHands(["rock", "scissors"])).toEqual(["rock"]);
    expect(winningHands(["rock", "rock"])).toEqual([]);
    expect(winningHands(["rock", "scissors", "paper"])).toEqual([]);
    expect(winningHands(["rock", "scissors", "scissors", "paper"])).toEqual([]);
  });

  it("勝ち残り: the last one wins, the first out lose; hands hidden until reveal", () => {
    let s = started(["a", "b", "c"], { game: "janken", config: { rule: "win" } });
    s = send(s, "a", { type: "jankenHand", hand: "rock" });
    expect(publicView(s, "b").game!.janken!.hands).toEqual({});
    s = send(s, "b", { type: "jankenHand", hand: "scissors" });
    s = send(s, "c", { type: "jankenHand", hand: "scissors" });
    expect(s.game!.janken!.alive).toEqual(["a"]);
    s = send(s, "a", { type: "jankenNext" });
    expect(s.game!.result!.winners).toEqual(["a"]);
    expect(s.game!.result!.losers.sort()).toEqual(["b", "c"]);
  });

  it("3種類の手は何回でもあいこ", () => {
    let s = started(["a", "b", "c", "d"], { game: "janken", config: { rule: "win" } });
    for (let k = 0; k < 5; k++) {
      ["rock", "paper", "paper", "scissors"].forEach((h, i) => (s = send(s, "abcd"[i], { type: "jankenHand", hand: h as never })));
      expect(s.game!.janken!.alive.length).toBe(4);
      s = send(s, "a", { type: "jankenNext" });
    }
  });

  it("順位決め: the winners' group and the losers' group play at the same time until every place is set", () => {
    let s = started(["a", "b", "c", "d"], { game: "janken", config: { rule: "rank" } });
    const play = (hands: Record<string, string>) => {
      for (const [id, h] of Object.entries(hands)) s = send(s, id, { type: "jankenHand", hand: h as never });
      s = send(s, "a", { type: "jankenNext" });
    };
    play({ a: "rock", b: "rock", c: "scissors", d: "scissors" }); // a,b over c,d
    expect(s.game!.janken!.groups).toEqual([["a", "b"], ["c", "d"]]);
    expect(s.game!.janken!.alive).toEqual(["a", "b", "c", "d"]);
    play({ a: "paper", b: "paper", c: "rock", d: "paper" }); // a,b あいこ; d over c
    expect(s.game!.janken!.groups).toEqual([["a", "b"], ["d"], ["c"]]);
    expect(s.game!.janken!.alive).toEqual(["a", "b"]);
    expect(() => send(s, "c", { type: "jankenHand", hand: "rock" })).toThrow();
    play({ a: "paper", b: "rock" });
    expect(s.phase).toBe("result");
    expect(s.game!.janken!.groups).toEqual([["a"], ["b"], ["d"], ["c"]]);
    expect(s.game!.result!.winners).toEqual(["a"]);
    expect(s.game!.result!.losers).toEqual(["c"]);
  });

  it("負け残り: the last one loses", () => {
    let s = started(["a", "b", "c"], { game: "janken", config: { rule: "lose" } });
    s = send(s, "a", { type: "jankenHand", hand: "rock" });
    s = send(s, "b", { type: "jankenHand", hand: "rock" });
    s = send(s, "c", { type: "jankenHand", hand: "paper" });
    expect(s.game!.janken!.alive).toEqual(["a", "b"]);
    s = send(s, "a", { type: "jankenNext" });
    s = send(s, "a", { type: "jankenHand", hand: "paper" });
    s = send(s, "b", { type: "jankenHand", hand: "scissors" });
    s = send(s, "a", { type: "jankenNext" });
    expect(s.game!.result!.losers).toEqual(["a"]);
    expect(s.game!.result!.winners).toEqual(["c"]);
  });
});

describe("インディアンポーカー", () => {
  it("shows each phone only its own number, allows 2 swaps, everyone plays", () => {
    let s = started(["a", "b", "c"], { game: "poker", config: {} });
    const view = publicView(s, "a").game!.poker!;
    expect(view.cards.a).toBe(s.game!.poker!.cards.a);
    expect(view.cards.b).toBe(0);
    const before = s.game!.poker!.cards.a;
    s = send(s, "a", { type: "pokerSwap" });
    expect(s.game!.poker!.cards.a).not.toBe(before);
    s = send(s, "a", { type: "pokerSwap" });
    expect(() => send(s, "a", { type: "pokerSwap" })).toThrow();
    s.game!.poker!.cards = { a: 3, b: 9, c: 5 };
    s = send(s, "a", { type: "pokerReady" });
    expect(() => send(s, "a", { type: "pokerSwap" })).toThrow();
    s = send(s, "b", { type: "pokerReady" });
    s = send(s, "c", { type: "pokerReady" });
    expect(s.game!.result!.winners).toEqual(["b"]);
    expect(s.game!.result!.losers).toEqual(["a"]);
  });

  it("judges ties", () => {
    expect(judgePoker({ cards: { a: 3, b: 3, c: 9 }, swaps: {}, ready: [] }, ["a", "b", "c"])).toEqual({ winners: ["c"], losers: ["a", "b"] });
  });
});

describe("ぴったり合計", () => {
  it("全員: repeats until the total hits the target; the reveal button needs everyone; talkers lose", () => {
    let s = started(["a", "b", "c"], { game: "pittari", config: { mode: "solo" } });
    const gr = () => s.game!.pittari!.groups[0];
    expect(gr().target).toBeGreaterThanOrEqual(9);
    expect(gr().target).toBeLessThanOrEqual(21);
    gr().target = 15;
    s = send(s, "a", { type: "pittariPick", value: 5 });
    expect(publicView(s, "b").game!.pittari!.groups[0].picks).toEqual({});
    expect(publicView(s, "b").game!.pittari!.groups[0].decided).toEqual(["a"]);
    expect(() => send(s, "b", { type: "pittariPick", value: 11 })).toThrow();
    expect(() => send(s, "a", { type: "pittariReveal" })).toThrow();
    s = send(s, "b", { type: "pittariPick", value: 4 });
    s = send(s, "c", { type: "pittariPick", value: 5 });
    s = send(s, "c", { type: "pittariReveal" });
    expect(gr().tries.at(-1)!.sum).toBe(14);
    expect(publicView(s, "b").game!.pittari!.groups[0].picks).toEqual({ a: 5, b: 4, c: 5 });
    s = send(s, "a", { type: "pittariRetry" });
    s = send(s, "b", { type: "pittariTalk", target: "c" });
    ["a", "b", "c"].forEach((id, i) => (s = send(s, id, { type: "pittariPick", value: [5, 4, 6][i] })));
    s = send(s, "a", { type: "pittariReveal" });
    expect(s.phase).toBe("result");
    expect(gr().tries.length).toBe(2);
    expect(s.game!.result!.winners).toEqual([]);
    expect(s.game!.result!.losers).toEqual(["c"]);
  });

  it("チーム戦: each team plays its own target; fewer tries wins", () => {
    let s = started(["a", "b", "c", "d"], { game: "pittari", config: { mode: "solo" } });
    // set teams then start team mode
    s = newRoom("ABCD", 0);
    for (const n of ["a", "b", "c", "d"]) s = send(s, n, { type: "join", playerId: n, name: n });
    s = send(s, "a", { type: "setTeam", team: "A", playerId: "a" });
    s = send(s, "a", { type: "setTeam", team: "A", playerId: "b" });
    s = send(s, "a", { type: "setTeam", team: "B", playerId: "c" });
    s = send(s, "a", { type: "setTeam", team: "B", playerId: "d" });
    s = send(s, "a", { type: "openEntry", sameGame: false });
    s = send(s, "a", { type: "toSelect" });
    s = allReady(send(s, "a", { type: "selectGame", game: "pittari", config: { mode: "team" } }), ctx);
    const [A, B] = s.game!.pittari!.groups;
    expect(A.members).toEqual(["a", "b"]);
    A.target = 10;
    B.target = 10;
    const tryTeam = (ids: string[], vals: number[]) => {
      ids.forEach((id, i) => (s = send(s, id, { type: "pittariPick", value: vals[i] })));
      s = send(s, ids[0], { type: "pittariReveal" });
    };
    tryTeam(["c", "d"], [3, 3]);
    s = send(s, "c", { type: "pittariRetry" });
    tryTeam(["c", "d"], [5, 5]); // B done in 2
    tryTeam(["a", "b"], [5, 5]); // A done in 1
    expect(s.phase).toBe("result");
    expect(s.game!.result!.winners).toEqual(["a", "b"]);
    expect(s.game!.result!.losers).toEqual(["c", "d"]);
  });
});

describe("チキンレース", () => {
  // r = 0.5 puts the hidden limit 12000ms after the start, where the number is 192.
  const at = (ms: number) => 4000 + ms;
  const stop = (s: RoomState, id: string, ms: number) => {
    now = at(ms);
    return send(s, id, { type: "chickenStop" });
  };

  it("keeps the limit and the other players' stops hidden while playing", () => {
    r = 0.5;
    let s = started(["a", "b", "c"], { game: "chicken", config: {} });
    expect(publicView(s, "a").game!.chicken!.bustAt).toBe(0);
    const c = s.game!.chicken!;
    const [from, to] = publicView(s, "a").game!.chicken!.range!;
    const limit = chickenValue(c.bustAt - c.startsAt);
    expect(to - from).toBe(100);
    expect(limit >= from && limit <= to).toBe(true);
    expect(() => send(s, "a", { type: "chickenStop" })).toThrow();
    s = stop(s, "a", 5000);
    s = stop(s, "b", 10000);
    expect(publicView(s, "a").game!.chicken!.stops).toEqual({ a: 5000 });
    expect(publicView(s, "c").game!.chicken!.stops).toEqual({});
  });

  it("carries on past the limit, and going slightly over beats stopping far below", () => {
    r = 0.5;
    let s = started(["a", "b", "c"], { game: "chicken", config: {} });
    s = stop(s, "a", 5000); // 45: 147 under
    s = stop(s, "b", 10000); // 140: 52 under
    now = at(12500);
    s = send(s, "a", { type: "roundTimeUp" });
    expect(s.phase).toBe("playing");
    s = stop(s, "c", 13000); // 221: 29 over
    expect(s.phase).toBe("result");
    expect(s.game!.result!.winners).toEqual(["c"]);
    expect(s.game!.result!.losers).toEqual(["a"]);
  });

  it("going far over loses to stopping a little below", () => {
    r = 0.5;
    let s = started(["a", "b"], { game: "chicken", config: {} });
    s = stop(s, "a", 10000); // 52 under
    s = stop(s, "b", 16000); // 320: 128 over
    expect(s.game!.result!.winners).toEqual(["a"]);
    expect(s.game!.result!.losers).toEqual(["b"]);
  });

  it("counts anyone who never stops as stopping at the end of the round", () => {
    r = 0.5;
    let s = started(["a", "b"], { game: "chicken", config: {} });
    s = stop(s, "a", 5000);
    now = at(CHICKEN_END_MS);
    s = send(s, "a", { type: "roundTimeUp" });
    expect(s.phase).toBe("result");
    expect(s.game!.result!.winners).toEqual(["a"]);
    expect(s.game!.result!.losers).toEqual(["b"]);
  });

  it("nobody wins or loses when everyone is equally far off", () => {
    expect(judgeChicken({ startsAt: 0, bustAt: 12000, stops: { a: 10000, b: 10000 } }, ["a", "b"])).toEqual({ winners: [], losers: [] });
  });
});

describe("笑ったら負け", () => {
  it("only the reader sees the line; most laughs loses; never laughed wins", () => {
    let s = started(["a", "b", "c"], { game: "warai", config: {} });
    const w = s.game!.warai!;
    const reader = w.order[0];
    const other = w.order[1];
    expect(publicView(s, reader).game!.warai!.lines[0]).toBe(w.lines[0]);
    expect(publicView(s, other).game!.warai!.lines[0]).toBe("");
    s = send(s, "a", { type: "waraiLaugh", target: other, delta: 1 });
    s = send(s, "a", { type: "waraiLaugh", target: other, delta: 1 });
    s = send(s, "a", { type: "waraiLaugh", target: reader, delta: 1 });
    s = send(s, "a", { type: "waraiLaugh", target: reader, delta: -1 });
    s = send(s, "b", { type: "waraiNext" });
    expect(publicView(s, other).game!.warai!.lines[1]).toBe(w.lines[1]);
    s = send(s, "b", { type: "waraiNext" });
    s = send(s, "b", { type: "waraiNext" });
    expect(s.phase).toBe("result");
    expect(s.game!.result!.losers).toEqual([other]);
    expect(s.game!.result!.winners.sort()).toEqual(["a", "b", "c"].filter((id) => id !== other).sort());
  });
});

describe("ステルス数字", () => {
  it("hides picks; the biggest unique number wins; collided numbers lose", () => {
    let s = started(["a", "b", "c", "d"], { game: "stealth", config: {} });
    s = send(s, "a", { type: "stealthPick", value: 10 });
    expect(publicView(s, "b").game!.stealth!.picks).toEqual({});
    expect(publicView(s, "b").game!.stealth!.decided).toEqual(["a"]);
    s = send(s, "b", { type: "stealthPick", value: 10 });
    s = send(s, "c", { type: "stealthPick", value: 7 });
    s = send(s, "d", { type: "stealthPick", value: 3 });
    expect(s.game!.result!.winners).toEqual(["c"]);
    expect(s.game!.result!.losers).toEqual(["a", "b"]);
  });

  it("when nobody collides, the smallest number loses", () => {
    expect(judgeStealth({ a: 9, b: 4, c: 6 }, ["a", "b", "c"])).toEqual({ winners: ["a"], losers: ["b"] });
  });
});

describe("チキンレースの範囲", () => {
  it("どの上限でも、上限を必ず含む", () => {
    for (let limit = 32; limit <= 480; limit++)
      for (const r of [0, 0.25, 0.5, 0.75, 0.999]) {
        const [from, to] = chickenRange(limit, () => r);
        expect(from).toBeGreaterThanOrEqual(0);
        expect(from % 10).toBe(0);
        expect(limit >= from && limit <= to).toBe(true);
      }
  });
});
