import { describe, expect, it } from "vitest";
import { applyMessage, newRoom, publicView } from "./room";
import { bingoAt, makeBingoCard, startDefuse } from "./party7";
import { canPlayDaifugo, dropPairs, nanaPlayable, strength } from "./cards";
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
const abcd = ["a", "b", "c", "d"];

describe("5×5ビンゴ", () => {
  it("cards have a free center and 24 numbers 1〜50; ends when one is left; last loses", () => {
    const card = makeBingoCard(Math.random);
    expect(card[12]).toBe(0);
    expect(new Set(card).size).toBe(25);
    expect(card.every((n) => n >= 0 && n <= 50)).toBe(true);
    expect(bingoAt(card, [card[0], card[6], card[18], card[24]])).toBe(4);
    let s = started(abcd, { game: "bingo", config: {} });
    const b = s.game!.bingo!;
    expect(Object.keys(publicView(s, "a").game!.bingo!.cards)).toEqual(["a"]);
    now = b.startAt + b.endCount * b.intervalMs + 1;
    s = send(s, "a", { type: "roundTimeUp" });
    expect(s.phase).toBe("result");
    const worst = Math.max(...abcd.map((id) => b.bingoAt[id]));
    expect(s.game!.result!.losers.every((id) => b.bingoAt[id] === worst)).toBe(true);
  });
});

describe("○×サバイバル", () => {
  it("keeps going until everyone has missed once; fewest misses win", () => {
    let s = started(["a", "b"], { game: "maru", config: {} });
    for (let i = 0; i < 15 && s.phase === "playing"; i++) {
      const right = s.game!.maru!.items[s.game!.maru!.index].a;
      expect(publicView(s, "a").game!.maru!.items[s.game!.maru!.index].note).toBe("");
      s = send(s, "a", { type: "maruAnswer", value: i === 2 ? !right : right }); // a misses once
      s = send(s, "b", { type: "maruAnswer", value: i < 4 ? !right : right }); // b misses 4
      s = send(s, "a", { type: "maruNext" });
    }
    expect(s.phase).toBe("result");
    expect(s.game!.result!.winners).toEqual(["a"]);
    expect(s.game!.maru!.miss).toEqual({ a: 1, b: 3 }); // ends once both have missed
  });
});

describe("目つぶりお絵かき", () => {
  it("each sees only own topic; guesses decide; the least guessed loses", () => {
    let s = started(["a", "b", "c"], { game: "metsu", config: {} });
    const m = s.game!.metsu!;
    expect(Object.keys(publicView(s, "a").game!.metsu!.topic)).toEqual(["a"]);
    for (const id of ["a", "b", "c"]) expect(m.choices[id]).toContain(m.topic[id]);
    s = send(s, "a", { type: "metsuImage", image: "data:a" });
    expect(publicView(s, "b").game!.metsu!.images).toEqual({});
    now = m.endsAt + 1;
    s = send(s, "b", { type: "roundTimeUp" });
    expect(s.game!.metsu!.stage).toBe("guess");
    const wrong = (id: string) => m.choices[id].find((t) => t !== m.topic[id])!;
    s = send(s, "a", { type: "metsuGuess", guesses: { b: m.topic.b, c: m.topic.c } });
    s = send(s, "b", { type: "metsuGuess", guesses: { a: m.topic.a, c: m.topic.c } });
    s = send(s, "c", { type: "metsuGuess", guesses: { a: m.topic.a, b: wrong("b") } });
    expect(s.phase).toBe("result");
    expect(s.game!.result!.losers).toEqual(["b"]);
  });
});

describe("爆弾解除", () => {
  it("hints narrow 4 different digits down to one code; each player gets at least one hint", () => {
    for (let k = 0; k < 20; k++) {
      const d = startDefuse(["a", "b", "c"], 0, Math.random);
      expect(new Set(d.code).size).toBe(4);
      for (const id of ["a", "b", "c"]) expect(d.hints[id].length).toBeGreaterThan(0);
    }
    let s = started(["a", "b", "c"], { game: "defuse", config: {} });
    const code = s.game!.defuse!.code;
    expect(publicView(s, "a").game!.defuse!.code).toBe("");
    s = send(s, "a", { type: "defuseGuess", code: code === "1234" ? "5678" : "1234" });
    s = send(s, "b", { type: "defuseGuess", code });
    expect(s.game!.result!.winners.length).toBe(3);
  });
});

describe("すごろく", () => {
  it("rolls, does the task, and the last one not at the goal loses", () => {
    let s = started(["a", "b"], { game: "sugo", config: {} });
    for (let i = 0; i < 200 && s.phase === "playing"; i++) {
      r = (i * 0.37) % 1;
      const turn = s.game!.sugo!.order[s.game!.sugo!.turn % 2];
      s = send(s, turn, { type: "sugoRoll" });
      s = send(s, "a", { type: "sugoDone" });
    }
    r = 0.5;
    expect(s.phase).toBe("result");
    expect(s.game!.result!.winners.length).toBe(1);
    expect(s.game!.result!.losers.length).toBe(1);
  });
});

describe("トランプ", () => {
  it("rules for pairs, 七並べ and 大富豪 strength", () => {
    expect(dropPairs(["S1", "H1", "D2", "JK", "C1"])).toEqual(["D2", "JK", "C1"]);
    expect(nanaPlayable(["S7", "H7"], "S6")).toBe(true);
    expect(nanaPlayable(["S7", "H7"], "S5")).toBe(false);
    expect(strength("S2")).toBeGreaterThan(strength("S1"));
    expect(strength("S1")).toBeGreaterThan(strength("S13"));
    expect(strength("S3")).toBe(0);
    const f = { order: [], hands: {}, turn: "", field: { cards: ["S5", "H5"], by: "x" }, passed: [], finished: [], last: null };
    expect(canPlayDaifugo(f, ["S9", "D9"])).toBe(true);
    expect(canPlayDaifugo(f, ["S9"])).toBe(false);
    expect(canPlayDaifugo(f, ["S4", "D4"])).toBe(false);
  });

  it("ババ抜き: hands hidden, draws from the next player, the joker holder loses", () => {
    let s = started(["a", "b", "c"], { game: "baba", config: {} });
    const b = s.game!.baba!;
    const view = publicView(s, "a").game!.baba!;
    expect(view.hands.b.every((c) => c === "")).toBe(true);
    for (let i = 0; i < 500 && s.phase === "playing"; i++) {
      const bb = s.game!.baba!;
      const target = bb.order[(bb.order.indexOf(bb.turn) + 1) % 3];
      const t2 = bb.finished.includes(target) ? bb.order[(bb.order.indexOf(bb.turn) + 2) % 3] : target;
      s = send(s, bb.turn, { type: "babaDraw", index: Math.floor(Math.random() * bb.hands[t2].length) });
    }
    expect(s.phase).toBe("result");
    const loser = s.game!.result!.losers[0];
    expect(s.game!.baba!.hands[loser]).toEqual(["JK"]);
    expect(b.order.length).toBe(3);
  });

  it("大富豪 plays out to a ranking", () => {
    let s = started(abcd, { game: "daifugo", config: {} });
    for (let i = 0; i < 1000 && s.phase === "playing"; i++) {
      const f = s.game!.daifugo!;
      const hand = f.hands[f.turn];
      const single = [...hand].sort((x, y) => strength(x) - strength(y)).find((c) => canPlayDaifugo(f, [c]));
      const pairRank = hand.find((c) => hand.filter((x) => x.slice(1) === c.slice(1)).length >= 2);
      const pair = pairRank ? hand.filter((x) => x.slice(1) === pairRank.slice(1)).slice(0, 2) : null;
      if (f.field?.cards.length === 2 && pair && canPlayDaifugo(f, pair)) s = send(s, f.turn, { type: "daifugoPlay", cards: pair });
      else if ((!f.field || f.field.cards.length === 1) && single) s = send(s, f.turn, { type: "daifugoPlay", cards: [single] });
      else if (!f.field) s = send(s, f.turn, { type: "daifugoPlay", cards: [hand[0]] });
      else s = send(s, f.turn, { type: "daifugoPass" });
    }
    expect(s.phase).toBe("result");
    expect(s.game!.result!.winners.length).toBe(1);
    expect(s.game!.result!.losers.length).toBe(1);
  });

  it("七並べ plays out; ダウト catches a lie", () => {
    let s = started(abcd, { game: "nana", config: {} });
    for (let i = 0; i < 1000 && s.phase === "playing"; i++) {
      const n = s.game!.nana!;
      const c = n.hands[n.turn].find((x) => nanaPlayable(n.board, x));
      s = send(s, n.turn, c ? { type: "nanaPlay", card: c } : { type: "nanaPass" });
    }
    expect(s.phase).toBe("result");

    let d = started(["a", "b", "c"], { game: "doubt", config: {} });
    const dd = d.game!.doubt!;
    const p = dd.order[0];
    const lie = dd.hands[p].find((c) => Number(c.slice(1)) !== 1)!;
    d = send(d, p, { type: "doubtPlay", cards: [lie] });
    expect(publicView(d, "a").game!.doubt!.play!.cards).toEqual([""]);
    const other = dd.order[1];
    const before = d.game!.doubt!.hands[p].length;
    d = send(d, other, { type: "doubtCall" });
    expect(d.game!.doubt!.lastDoubt).toMatchObject({ lie: true, taker: p });
    expect(d.game!.doubt!.hands[p].length).toBe(before + 1);
    expect(d.game!.doubt!.expect).toBe(2);
  });
});
