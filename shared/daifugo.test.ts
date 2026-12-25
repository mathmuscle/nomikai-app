import { describe, expect, it } from "vitest";
import { applyMessage, newRoom, publicView } from "./room";
import { allReady } from "./testing";
import { canPlayDaifugo, daifugoActive, daifugoRanking, daifugoRules, DAIFUGO_RULE_KEYS, strength } from "./daifugo";
import { rankOf } from "./cards";
import type { ClientMessage, DaifugoRules, DaifugoState, RoomState } from "./types";

let now = 1000;
let rand: () => number = () => 0.5;
const ctx = { get now() { return now; }, rand: () => rand() };
const send = (s: RoomState, id: string, msg: ClientMessage) => applyMessage(s, id, msg, ctx);

function started(names: string[], rules: Partial<DaifugoRules>): RoomState {
  now = 1000;
  let s = newRoom("ABCD", 0);
  for (const n of names) s = send(s, n, { type: "join", playerId: n, name: n });
  s = send(s, names[0], { type: "openEntry", sameGame: false });
  s = send(s, names[0], { type: "toSelect" });
  return allReady(send(s, names[0], { type: "selectGame", game: "daifugo", config: rules }), ctx);
}
const F = (s: RoomState) => s.game!.daifugo!;
/** A game with fixed hands, a → b → c → d, a to play. */
function table(rules: Partial<DaifugoRules>, hands: Record<string, string[]>, more: Partial<DaifugoState> = {}): RoomState {
  const s = started(Object.keys(hands), rules);
  Object.assign(F(s), { order: Object.keys(hands), hands, turn: "a", ...more });
  return s;
}
const play = (s: RoomState, id: string, ...cards: string[]) => send(s, id, { type: "daifugoPlay", cards });
const pass = (s: RoomState, id: string) => send(s, id, { type: "daifugoPass" });
const REST = ["D4", "C4", "D6"];

describe("大富豪のルール", () => {
  it("the rules chosen before the game are kept, and unknown values are off", () => {
    const s = started(["a", "b", "c"], { eight: true, lock: "yes" as never });
    expect(F(s).rules).toEqual({ ...daifugoRules({}), eight: true });
    expect(daifugoRules({ spade3: true }).spade3).toBe(false);
  });

  it("without local rules, an 8, a J and four of a kind do nothing special", () => {
    let s = table({}, { a: ["S8", "S5", "H5", "D5", "C5", "S3"], b: [...REST], c: [...REST] });
    s = play(s, "a", "S5", "H5", "D5", "C5");
    expect(F(s).revolution).toBe(false);
    s = pass(pass(s, "b"), "c");
    s = play(s, "a", "S8");
    expect(F(s).turn).toBe("b");
    expect(() => play(s, "b", "D4")).toThrow();
  });

  it("革命 turns the strength over, also with a joker, and again back", () => {
    let s = table({ revolution: true, joker: true }, { a: ["S5", "H5", "D5", "JK", "S9"], b: ["S4", "H4", "D4", "C4", "S13"], c: [...REST] });
    s = play(s, "a", "S5", "H5", "D5", "JK");
    expect(F(s).revolution).toBe(true);
    s = play(s, "b", "S4", "H4", "D4", "C4"); // weaker numbers win now
    expect(F(s).revolution).toBe(false);
  });

  it("8切り clears the field and the same player leads", () => {
    let s = table({ eight: true }, { a: ["S8", "S5"], b: [...REST], c: [...REST] });
    s = play(s, "a", "S8");
    expect(F(s).field).toBeNull();
    expect(F(s).turn).toBe("a");
    expect(F(s).last!.notes).toEqual(["8切り"]);
  });

  it("Jバック lasts until the field clears", () => {
    let s = table({ jback: true }, { a: ["S11", "S5", "S6"], b: ["D4", "C13", "D6"], c: [...REST] });
    s = play(s, "a", "S11");
    expect(() => play(s, "b", "C13")).toThrow();
    s = play(s, "b", "D4");
    s = pass(pass(s, "c"), "a");
    expect(F(s).jback).toBe(false);
    expect(F(s).turn).toBe("b");
  });

  it("階段 needs one suit in a row, and is beaten only by a higher 階段 of the same length", () => {
    const f = F(table({ stairs: true, joker: true }, { a: REST, b: REST, c: REST }));
    expect(canPlayDaifugo(f, ["S3", "S4", "S5"])).toBe(true);
    expect(canPlayDaifugo(f, ["S12", "S13", "S1"])).toBe(true);
    expect(canPlayDaifugo(f, ["S1", "S2", "S3"])).toBe(false); // 2 is the top
    expect(canPlayDaifugo(f, ["S3", "H4", "S5"])).toBe(false);
    expect(canPlayDaifugo(f, ["S3", "S4"])).toBe(false);
    expect(canPlayDaifugo(f, ["S3", "JK", "S5"])).toBe(true);
    expect(canPlayDaifugo(f, ["S3", "JK", "S6"])).toBe(false);
    f.field = { cards: ["S4", "S5", "S6"], by: "x" };
    expect(canPlayDaifugo(f, ["H5", "H6", "H7"])).toBe(true);
    expect(canPlayDaifugo(f, ["H4", "H5", "H6"])).toBe(false);
    expect(canPlayDaifugo(f, ["H9", "D9", "S9"])).toBe(false);
    f.revolution = true;
    expect(canPlayDaifugo(f, ["H3", "H4", "H5"])).toBe(true);
    expect(canPlayDaifugo(f, ["H4", "H5", "JK"])).toBe(true); // the joker goes below
    expect(canPlayDaifugo(F(table({}, { a: REST, b: REST, c: REST })), ["S3", "S4", "S5"])).toBe(false);
  });

  it("しばり locks to the suit after two in a row; the joker still goes", () => {
    let s = table({ lock: true, joker: true }, { a: ["S5", "S6"], b: ["S7", "H4"], c: ["H9", "S9", "JK"] });
    s = play(play(s, "a", "S5"), "b", "S7");
    expect(F(s).lock).toEqual(["S"]);
    expect(() => play(s, "c", "H9")).toThrow();
    expect(canPlayDaifugo(F(s), ["S9"])).toBe(true);
    expect(canPlayDaifugo(F(s), ["JK"])).toBe(true);
  });

  it("スペ3返し beats a lone joker and clears the field", () => {
    const hands = { a: ["JK", "S5"], b: ["S3", "H3", "H4"], c: [...REST] };
    let s = play(table({ joker: true, spade3: true }, hands), "a", "JK");
    expect(() => play(s, "b", "H3")).toThrow();
    s = play(s, "b", "S3");
    expect(F(s).field).toBeNull();
    expect(F(s).turn).toBe("b");
    s = play(table({ joker: true }, hands), "a", "JK");
    expect(() => play(s, "b", "S3")).toThrow();
  });

  it("5スキップ skips one player per 5, who can come back once someone plays", () => {
    const hands = () => ({ a: ["S5", "H5", "S6"], b: ["S9", "H9", "D4"], c: ["C9", "D9", "C4"], d: ["S10", "H10", "D6"] });
    let s = play(table({ skip5: true }, hands()), "a", "S5");
    expect(F(s).turn).toBe("c");
    s = play(s, "c", "C9");
    s = play(s, "d", "S10");
    s = pass(s, "a");
    expect(F(s).turn).toBe("b");
    expect(F(play(table({ skip5: true }, hands()), "a", "S5", "H5")).turn).toBe("d");
    // Skipping everyone clears the field.
    s = play(table({ skip5: true }, { a: ["S5", "H5", "S6"], b: ["S9", "H9"], c: ["C9", "D9"] }), "a", "S5", "H5");
    expect(F(s).turn).toBe("a");
    expect(F(s).field).toBeNull();
  });

  it("7渡し hands cards to the next player, and only those two see them", () => {
    let s = play(table({ give7: true }, { a: ["S7", "S3", "S4"], b: ["S9"], c: [...REST] }), "a", "S7");
    expect(F(s).turn).toBe("a");
    expect(() => play(s, "a", "S3")).toThrow();
    expect(() => pass(s, "a")).toThrow();
    expect(() => send(s, "b", { type: "daifugoStep", cards: ["S9"] })).toThrow();
    expect(() => send(s, "a", { type: "daifugoStep", cards: ["S3", "S4"] })).toThrow(); // one 7, one card
    expect(() => send(s, "a", { type: "daifugoStep", cards: ["H13"] })).toThrow();
    s = send(s, "a", { type: "daifugoStep", cards: ["S3"] });
    expect(F(s).hands.b).toEqual(["S9", "S3"]);
    expect(F(s).hands.a).toEqual(["S4"]);
    expect(F(s).turn).toBe("b");
    expect(publicView(s, "b").game!.daifugo!.swaps).toHaveLength(1);
    expect(publicView(s, "c").game!.daifugo!.swaps).toHaveLength(0);
  });

  it("10捨て throws cards away and can go out", () => {
    let s = play(table({ drop10: true, foul: true }, { a: ["S10", "S3"], b: ["S9", "S4"], c: [...REST] }), "a", "S10");
    s = send(s, "a", { type: "daifugoStep", cards: ["S3"] });
    expect(F(s).finished).toEqual(["a"]);
    expect(F(s).turn).toBe("b");
  });

  it("Qボンバー takes the named numbers from everyone, but not the joker", () => {
    let s = play(table({ bombQ: true, joker: true }, { a: ["S12", "S3", "S4"], b: ["H3", "D3"], c: ["C3", "JK", "D9"], d: [...REST] }), "a", "S12");
    expect(() => send(s, "a", { type: "daifugoStep", ranks: [3, 4] })).toThrow();
    s = send(s, "a", { type: "daifugoStep", ranks: [3] });
    expect(F(s).hands).toEqual({ a: ["S4"], b: [], c: ["JK", "D9"], d: REST });
    expect(F(s).finished).toEqual(["b"]);
    expect(F(s).turn).toBe("c");
  });

  it("Qボンバー that empties everyone still ends with a ranking from the bomber on", () => {
    let s = play(table({ bombQ: true }, { a: ["S12", "S3"], b: ["H3"], c: ["C3"] }), "a", "S12");
    s = send(s, "a", { type: "daifugoStep", ranks: [3] });
    expect(s.phase).toBe("result");
    expect(daifugoRanking(F(s))).toEqual(["a", "b", "c"]);
  });

  it("a 階段 sets off each effect in turn, then 8切り", () => {
    let s = play(table({ stairs: true, joker: true, eight: true, give7: true, drop10: true }, { a: ["S7", "JK", "S9", "S10", "S3", "S4", "S5"], b: [...REST], c: [...REST] }), "a", "S7", "JK", "S9", "S10");
    expect(F(s).field!.cards).toEqual(["S7", "JK", "S9", "S10"]);
    expect(F(s).step!.queue.map((q) => q.kind)).toEqual(["give", "drop"]);
    s = send(s, "a", { type: "daifugoStep", cards: ["S3"] });
    s = send(s, "a", { type: "daifugoStep", cards: [] });
    expect(F(s).field).toBeNull(); // the joker stood in for the 8
    expect(F(s).turn).toBe("a");
  });

  it("反則あがり puts them last: 2, joker, 8 with 8切り, and 3 instead of 2 in a 革命", () => {
    const out = (rules: Partial<DaifugoRules>, card: string, more = {}) =>
      (F(play(table({ foul: true, joker: true, ...rules }, { a: [card], b: [...REST], c: [...REST] }, more), "a", card)).bottom ?? []).length === 1;
    expect(out({}, "S2")).toBe(true);
    expect(out({}, "JK")).toBe(true);
    expect(out({}, "S8")).toBe(false);
    expect(out({ eight: true }, "S8")).toBe(true);
    expect(out({}, "S3")).toBe(false);
    expect(out({}, "S3", { revolution: true })).toBe(true);
    expect(out({}, "S2", { revolution: true })).toBe(false);
    expect(out({ foul: false }, "S2")).toBe(false);
    let s = table({ foul: true }, { a: ["S2"], b: ["S5"], c: [...REST] });
    s = play(s, "a", "S2");
    s = pass(pass(s, "b"), "c");
    expect(F(s).turn).toBe("b");
    s = play(s, "b", "S5");
    expect(s.phase).toBe("result");
    expect(daifugoRanking(F(s))).toEqual(["b", "c", "a"]);
    expect(s.game!.result!.losers).toEqual(["a"]);
  });

  it("都落ち drops last game's 大富豪 when someone else goes out first", () => {
    let s = play(table({ fall: true }, { a: ["S5"], b: [...REST], c: [...REST], d: [...REST] }, { king: "c" }), "a", "S5");
    expect(daifugoActive(F(s))).toEqual(["b", "d"]);
    expect(daifugoRanking(F(s)).at(-1)).toBe("c");
    s = play(table({ fall: true }, { a: ["S5"], b: [...REST], c: [...REST], d: [...REST] }, { king: "a" }), "a", "S5");
    expect(F(s).bottom).toEqual([]);
  });

  it("カード交換 happens only when the same people play again", () => {
    let s = play(table({ swap: true, fall: true }, { a: ["S5"], b: [...REST], c: [...REST], d: [...REST] }), "a", "S5");
    F(s).hands = { a: [], b: ["S6"], c: ["S7"], d: ["S9"] };
    s = play(play(s, "b", "S6"), "c", "S7");
    expect(s.phase).toBe("result");
    s = send(s, "a", { type: "replaySame" });
    const f = F(s);
    expect(f.king).toBe("a");
    expect(f.swaps!.map((x) => [x.from, x.to, x.cards.length])).toEqual([["d", "a", 2], ["a", "d", 2], ["c", "b", 1], ["b", "c", 1]]);
    expect(Object.values(f.hands).flat().sort()).toHaveLength(52);
    expect(new Set(Object.values(f.hands).flat()).size).toBe(52);
    for (const x of f.swaps!) expect(x.cards.every((c) => f.hands[x.to].includes(c))).toBe(true);
    expect(Math.min(...f.swaps![0].cards.map(strength))).toBeGreaterThanOrEqual(Math.max(...f.hands.d.filter((c) => !f.swaps![1].cards.includes(c)).map(strength)));
    expect(F(started(["a", "b", "c"], { swap: true })).swaps).toEqual([]);
  });

  it("制限時間 passes, leads with the weakest card, or skips the choice", () => {
    const late = (s: RoomState) => {
      now = F(s).turnEndsAt! + 1;
      return send(s, "c", { type: "roundTimeUp" });
    };
    let s = table({ timer: true, give7: true }, { a: ["S9", "S4"], b: ["S10", "S12"], c: ["S7", "H12", "H13"] });
    s = send(s, "c", { type: "roundTimeUp" });
    expect(F(s).turn).toBe("a");
    s = late(s);
    expect(F(s).field!.cards).toEqual(["S4"]);
    s = late(s);
    expect(F(s).passed).toEqual(["b"]);
    s = late(play(s, "c", "S7"));
    expect(F(s).step).toBeNull();
    expect(F(s).turn).toBe("a");
  });

  it("random games with random rules always finish with everyone ranked once", () => {
    let seed = 1;
    rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let n = 0; n < 300; n++) {
      const rules = daifugoRules(Object.fromEntries(DAIFUGO_RULE_KEYS.map((k) => [k, n < 100 || rand() < 0.5])));
      const names = ["a", "b", "c", "d", "e", "f"].slice(0, 3 + (n % 4));
      let s = started(names, rules);
      for (let game = 0; game < 2; game++) {
        let moves = 0;
        for (; s.phase === "playing" && moves < 2000; moves++) {
          const f = F(s);
          const hand = f.hands[f.turn];
          expect(hand.length).toBeGreaterThan(0);
          const step = f.step?.queue[0];
          if (step) {
            s = send(s, f.turn, { type: "daifugoStep", cards: hand.slice(0, step.n), ranks: [1 + Math.floor(rand() * 13)] });
            continue;
          }
          const sets = [...new Set(hand.map(rankOf))].flatMap((r) => {
            const same = hand.filter((c) => rankOf(c) === r);
            return same.map((_, i) => same.slice(0, i + 1)).concat(hand.includes("JK") ? [[...same.filter((c) => c !== "JK"), "JK"]] : []);
          });
          const runs = hand.flatMap((c) => [3, 4].map((len) => Array.from({ length: len }, (_, i) => `${c[0]}${rankOf(c) + i}`)).filter((r) => r.every((x) => hand.includes(x))));
          const can = [...sets, ...runs].filter((c) => canPlayDaifugo(f, c));
          s = can.length > 0 && (!f.field || rand() < 0.8) ? play(s, f.turn, ...can[Math.floor(rand() * can.length)]) : pass(s, f.turn);
        }
        expect(s.phase).toBe("result");
        expect([...daifugoRanking(F(s))].sort()).toEqual(names);
        s = send(s, "a", { type: "replaySame" });
      }
    }
    rand = () => 0.5;
    // 600 whole games take close to the default 5 seconds.
  }, 30_000);
});
