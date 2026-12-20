import { describe, expect, it } from "vitest";
import { applyMessage, newRoom, publicView } from "./room";
import { chickenValue, fitKuji, judgePoker, winningHands } from "./party4";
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
  return send(s, names[0], { type: "selectGame", ...spec });
}

describe("ハイ＆ロー", () => {
  it("takes turns guessing against the previous number; wrong is out; last one wins", () => {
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
    s = send(s, "b", { type: "hiloGuess", guess: "low" }); // 10→10 same: safe
    s = send(s, "a", { type: "hiloNext" });
    s = send(s, "c", { type: "hiloGuess", guess: "high" }); // 10→2 wrong
    expect(s.game!.hilo!.history.at(-1)!.out).toBe(true);
    s = send(s, "a", { type: "hiloNext" });
    expect(s.game!.hilo!.alive).toEqual(["a", "b"]);
    expect(s.game!.hilo!.turn).toBe("a");
    s = send(s, "a", { type: "hiloGuess", guess: "low" }); // 2→5 wrong
    s = send(s, "a", { type: "hiloNext" });
    expect(s.phase).toBe("result");
    expect(s.game!.result!.winners).toEqual(["b"]);
    expect(s.game!.result!.losers).toEqual(["c"]);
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
  it("hides picks; exactly the target means everyone wins, otherwise everyone loses", () => {
    let s = started(["a", "b", "c"], { game: "pittari", config: {} });
    const t = s.game!.pittari!.target;
    expect(t).toBeGreaterThanOrEqual(9);
    expect(t).toBeLessThanOrEqual(21);
    s.game!.pittari!.target = 15;
    s = send(s, "a", { type: "pittariPick", value: 5 });
    expect(publicView(s, "b").game!.pittari!.picks).toEqual({});
    expect(publicView(s, "b").game!.pittari!.decided).toEqual(["a"]);
    expect(() => send(s, "b", { type: "pittariPick", value: 11 })).toThrow();
    s = send(s, "b", { type: "pittariPick", value: 4 });
    s = send(s, "c", { type: "pittariPick", value: 6 });
    expect(s.game!.result!.winners).toEqual(["a", "b", "c"]);
    let s2 = started(["a", "b"], { game: "pittari", config: {} });
    s2.game!.pittari!.target = 10;
    s2 = send(s2, "a", { type: "pittariPick", value: 5 });
    s2 = send(s2, "b", { type: "pittariPick", value: 6 });
    expect(s2.game!.result!.losers).toEqual(["a", "b"]);
  });
});

describe("チキンレース", () => {
  it("biggest stop wins, anyone still going at the limit is out, the limit stays hidden", () => {
    r = 0.5; // limit = 4000 + 8000 = 12000ms after the start
    let s = started(["a", "b", "c"], { game: "chicken", config: {} });
    expect(publicView(s, "a").game!.chicken!.bustAt).toBe(0);
    expect(() => send(s, "a", { type: "chickenStop" })).toThrow();
    now = 4000 + 5000;
    s = send(s, "a", { type: "chickenStop" });
    now = 4000 + 10000;
    s = send(s, "b", { type: "chickenStop" });
    expect(s.game!.chicken!.stops).toEqual({ a: 5000, b: 10000 });
    // Nobody can tell whether the others stopped.
    expect(publicView(s, "a").game!.chicken!.stops).toEqual({ a: 5000 });
    expect(publicView(s, "c").game!.chicken!.stops).toEqual({});
    now = 4000 + 12000;
    s = send(s, "a", { type: "roundTimeUp" });
    expect(s.phase).toBe("result");
    expect(s.game!.result!.winners).toEqual(["b"]);
    expect(s.game!.result!.losers).toEqual(["c"]);
    expect(chickenValue(10000)).toBe(140);
  });

  it("when nobody busts, the smallest stop loses", () => {
    r = 0.5;
    let s = started(["a", "b"], { game: "chicken", config: {} });
    now = 4000 + 2000;
    s = send(s, "a", { type: "chickenStop" });
    now = 4000 + 3000;
    s = send(s, "b", { type: "chickenStop" });
    expect(s.game!.result!.winners).toEqual(["b"]);
    expect(s.game!.result!.losers).toEqual(["a"]);
  });
});
