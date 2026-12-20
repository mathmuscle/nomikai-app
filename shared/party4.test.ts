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
  it("knocks out wrong guesses, hides the deck and other guesses, survivors win", () => {
    let s = started(["a", "b", "c"], { game: "hilo", config: {} });
    const h = s.game!.hilo!;
    h.current = 7;
    h.deck = [10, 2, 5, 5];
    s = send(s, "a", { type: "hiloGuess", guess: "high" });
    const view = publicView(s, "b").game!.hilo!;
    expect(view.deck).toEqual([]);
    expect(view.guesses).toEqual({});
    expect(view.waiting).toEqual(["b", "c"]);
    s = send(s, "b", { type: "hiloGuess", guess: "low" });
    s = send(s, "c", { type: "hiloGuess", guess: "high" });
    expect(s.game!.hilo!.alive).toEqual(["a", "c"]);
    s = send(s, "a", { type: "hiloNext" });
    // 10 → 2: a wrong, c right
    s = send(s, "a", { type: "hiloGuess", guess: "high" });
    s = send(s, "c", { type: "hiloGuess", guess: "low" });
    s = send(s, "a", { type: "hiloNext" });
    expect(s.phase).toBe("result");
    expect(s.game!.result!.winners).toEqual(["c"]);
    expect(s.game!.result!.losers).toEqual(["b"]);
  });

  it("keeps everyone when everyone is wrong or the number is the same", () => {
    let s = started(["a", "b"], { game: "hilo", config: {} });
    const h = s.game!.hilo!;
    h.current = 7;
    h.deck = [7, 3];
    s = send(s, "a", { type: "hiloGuess", guess: "high" });
    s = send(s, "b", { type: "hiloGuess", guess: "low" });
    expect(s.game!.hilo!.alive).toEqual(["a", "b"]);
    s = send(s, "a", { type: "hiloNext" });
    s = send(s, "a", { type: "hiloGuess", guess: "high" });
    s = send(s, "b", { type: "hiloGuess", guess: "high" });
    expect(s.game!.hilo!.alive).toEqual(["a", "b"]);
  });

  it("treats no guess at time-up as wrong", () => {
    let s = started(["a", "b"], { game: "hilo", config: {} });
    s.game!.hilo!.current = 7;
    s.game!.hilo!.deck = [10];
    s = send(s, "a", { type: "hiloGuess", guess: "high" });
    s = send(s, "a", { type: "roundTimeUp" });
    expect(s.game!.hilo!.stage).toBe("guess"); // too early
    now += 16000;
    s = send(s, "a", { type: "roundTimeUp" });
    expect(s.game!.hilo!.alive).toEqual(["a"]);
  });
});

describe("くじ引き", () => {
  it("fits hits and misses to the players", () => {
    expect(fitKuji({ hits: 5, misses: 5 }, 4)).toEqual({ hits: 4, misses: 0 });
    expect(fitKuji({ hits: 0, misses: 0 }, 4)).toEqual({ hits: 0, misses: 1 });
  });

  it("hides cards until opened, hits win and misses lose", () => {
    let s = started(["a", "b", "c"], { game: "kuji", config: { hits: 1, misses: 1 } });
    const cards = s.game!.kuji!.cards;
    expect(Object.values(cards).sort()).toEqual(["hit", "miss", "safe"]);
    s = send(s, "a", { type: "kujiOpen" });
    const view = publicView(s, "a").game!.kuji!;
    expect(view.cards.a).toBe(cards.a);
    expect(view.cards.b).toBeNull();
    s = send(s, "b", { type: "kujiOpen" });
    s = send(s, "c", { type: "kujiOpen" });
    expect(s.phase).toBe("result");
    const hit = Object.keys(cards).find((id) => cards[id] === "hit")!;
    const miss = Object.keys(cards).find((id) => cards[id] === "miss")!;
    expect(s.game!.result!.winners).toEqual([hit]);
    expect(s.game!.result!.losers).toEqual([miss]);
  });
});

describe("ジャンケン大会", () => {
  it("finds the winning hands", () => {
    expect(winningHands(["rock", "scissors"])).toEqual(["rock"]);
    expect(winningHands(["rock", "rock"])).toEqual([]);
    expect(winningHands(["rock", "scissors", "paper"])).toEqual([]);
    // All three hands are あいこ, until the tiebreak after 3 あいこ in a row.
    expect(winningHands(["rock", "scissors", "scissors", "paper"])).toEqual([]);
    // rock beats 2 scissors, loses to 1 paper → +1; scissors beats 1 paper, loses to 1 rock → 0; paper beats 1 rock, loses to 2 scissors → -1
    expect(winningHands(["rock", "scissors", "scissors", "paper"], true)).toEqual(["rock"]);
    expect(winningHands(["rock", "scissors", "paper"], true)).toEqual([]);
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

  it("3種類の手はあいこ、3回続いたら勝てる相手が多い手の勝ち", () => {
    let s = started(["a", "b", "c", "d"], { game: "janken", config: { rule: "win" } });
    const play = (hs: string[]) => {
      ["a", "b", "c", "d"].forEach((id, i) => (s = send(s, id, { type: "jankenHand", hand: hs[i] as never })));
    };
    for (let k = 0; k < 3; k++) {
      play(["rock", "paper", "paper", "scissors"]);
      expect(s.game!.janken!.alive.length).toBe(4);
      s = send(s, "a", { type: "jankenNext" });
    }
    expect(s.game!.janken!.aiko).toBe(3);
    // rock: beats 1, loses to 2 → -1; paper: beats 1, loses to 1 → 0; scissors: beats 2, loses to 1 → +1
    play(["rock", "paper", "paper", "scissors"]);
    expect(s.game!.janken!.alive).toEqual(["d"]);
    expect(s.game!.janken!.aiko).toBe(0);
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
  it("shows each phone only its own number", () => {
    let s = started(["a", "b", "c"], { game: "poker", config: {} });
    const view = publicView(s, "a").game!.poker!;
    expect(view.cards.a).toBe(s.game!.poker!.cards.a);
    expect(view.cards.b).toBe(0);
    s = send(s, "a", { type: "pokerChoose", choice: "fight" });
    expect(publicView(s, "b").game!.poker!.choices).toEqual({});
    expect(publicView(s, "b").game!.poker!.decided).toEqual(["a"]);
  });

  it("judges fighters, a lone fighter and everyone folding", () => {
    const cards = { a: 3, b: 9, c: 5 };
    expect(judgePoker({ cards, choices: { a: "fight", b: "fight", c: "fold" } }, ["a", "b", "c"])).toEqual({ winners: ["b"], losers: ["a"] });
    expect(judgePoker({ cards, choices: { a: "fight", b: "fold", c: "fold" } }, ["a", "b", "c"])).toEqual({ winners: ["a"], losers: ["c"] });
    expect(judgePoker({ cards, choices: { a: "fold", b: "fold", c: "fold" } }, ["a", "b", "c"])).toEqual({ winners: [], losers: ["a"] });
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
