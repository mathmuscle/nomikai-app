import { describe, expect, it } from "vitest";
import { applyMessage, newRoom, publicView } from "./room";
import { allReady } from "./testing";
import { atoAnswer, darumaGreen, slotScore, stackHolder, stackX } from "./party6";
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

describe("スマホ積み木", () => {
  it("trims the overhang, keeps a perfect drop, and the one who misses collapses it", () => {
    let s = started(["a", "b"], { game: "stack", config: {} });
    const st = s.game!.stack!;
    expect(stackX(0, 60, 2000)).toBe(0);
    expect(stackX(1000, 60, 2000)).toBe(40);
    const first = stackHolder(st);
    const second = st.order.find((id) => id !== first)!;
    now = st.turnStartAt + 10;
    expect(() => send(s, second, { type: "stackDrop", x: 20 })).toThrow();
    s = send(s, first, { type: "stackDrop", x: 30 }); // 30..90 on 20..80 → 30..80
    expect(s.game!.stack!.blocks.at(-1)).toMatchObject({ x: 30, w: 50 });
    now = s.game!.stack!.turnStartAt + 10;
    s = send(s, second, { type: "stackDrop", x: 31 }); // perfect
    expect(s.game!.stack!.blocks.at(-1)).toMatchObject({ x: 30, w: 50, perfect: true });
    now = s.game!.stack!.turnStartAt + 10;
    s = send(s, first, { type: "stackDrop", x: 0 }); // 0..50 on 30..80 → 30..50
    now = s.game!.stack!.turnStartAt + 10;
    s = send(s, second, { type: "stackDrop", x: 80 }); // 80..100 on 30..50: miss
    expect(s.phase).toBe("result");
    expect(s.game!.result!.losers).toEqual([second]);
  });
});

describe("スロット勝負", () => {
  it("scores reels; lowest total after 3 spins each loses", () => {
    expect(slotScore(["7", "7", "7"])).toBe(100);
    expect(slotScore(["7", "BAR", "7"])).toBe(10);
    expect(slotScore(["ベル", "ベル", "スイカ"])).toBe(5);
    expect(slotScore(["チェリー", "BAR", "7"])).toBe(2);
    let s = started(["a", "b"], { game: "slot", config: {} });
    expect(() => send(s, "a", { type: "slotResult", reels: ["x", "7", "7"] })).toThrow();
    for (let i = 0; i < 3; i++) {
      s = send(s, "a", { type: "slotResult", reels: ["7", "7", "7"] });
      s = send(s, "b", { type: "slotResult", reels: ["7", "BAR", "ベル"] });
    }
    expect(s.phase).toBe("result");
    expect(s.game!.result!.winners).toEqual(["a"]);
    expect(s.game!.result!.losers).toEqual(["b"]);
  });
});

describe("だるまさんストップ", () => {
  it("light schedule; first to the goal wins, furthest behind loses", () => {
    expect(darumaGreen([1000, 2500], 500)).toBe(true);
    expect(darumaGreen([1000, 2500], 1500)).toBe(false);
    expect(darumaGreen([1000, 2500], 3000)).toBe(true);
    let s = started(["a", "b", "c"], { game: "daruma", config: {} });
    const d = s.game!.daruma!;
    now = d.startAt + 5000;
    s = send(s, "b", { type: "darumaProgress", progress: 40, resets: 1 });
    s = send(s, "c", { type: "darumaProgress", progress: 70, resets: 0 });
    s = send(s, "a", { type: "darumaDone" });
    now = d.endsAt + 1;
    s = send(s, "a", { type: "roundTimeUp" });
    expect(s.phase).toBe("result");
    expect(s.game!.result!.winners).toEqual(["a"]);
    expect(s.game!.result!.losers).toEqual(["b"]);
  });
});

describe("後出しジャンケン", () => {
  it("knows the right hand; scores like a quick quiz", () => {
    expect(atoAnswer("rock", "win")).toBe("paper");
    expect(atoAnswer("rock", "lose")).toBe("scissors");
    expect(atoAnswer("rock", "draw")).toBe("rock");
    let s = started(["a", "b", "c"], { game: "ato", config: { questions: 5 } });
    const a = s.game!.ato!;
    const right = a.q.answer;
    const wrong = (["rock", "scissors", "paper"] as const).find((h) => h !== right)!;
    now = a.showAt + 300;
    s = send(s, "b", { type: "atoAnswer", hand: right });
    expect(publicView(s, "a").game!.ato!.answers.b.ms).toBe(-1);
    s = send(s, "a", { type: "atoAnswer", hand: right });
    s = send(s, "c", { type: "atoAnswer", hand: wrong });
    expect(s.game!.ato!.scores).toEqual({ a: 1, b: 2, c: -1 });
  });
});

describe("みんなで神経衰弱", () => {
  it("always lays out 48 different playing cards, A to Q in four suits", () => {
    for (const names of [["a", "b"], ["a", "b", "c", "d", "e", "f", "g", "h"]]) {
      const deck = started(names, { game: "memory", config: {} }).game!.memory!.deck;
      expect(deck).toHaveLength(48);
      expect(new Set(deck).size).toBe(48);
      expect(deck.filter((c) => /^[SHDC]([1-9]|1[0-2])$/.test(c))).toHaveLength(48);
    }
  });

  it("hides faces; a match goes again; a miss passes the turn; fewest pairs loses", () => {
    let s = started(["a", "b"], { game: "memory", config: {} });
    const m = s.game!.memory!;
    m.deck = ["S1", "H12", "D1", "C12"];
    m.order = ["a", "b"];
    expect(publicView(s, "a").game!.memory!.deck).toEqual(["", "", "", ""]);
    expect(() => send(s, "b", { type: "memoryFlip", index: 0 })).toThrow();
    s = send(s, "a", { type: "memoryFlip", index: 0 });
    expect(publicView(s, "b").game!.memory!.deck).toEqual(["S1", "", "", ""]);
    s = send(s, "a", { type: "memoryFlip", index: 1 }); // miss
    expect(s.game!.memory!.stage).toBe("show");
    now += 2000;
    s = send(s, "b", { type: "memoryFlip", index: 1 }); // hides the miss first, then b flips
    expect(s.game!.memory!.flipped).toEqual([1]);
    s = send(s, "b", { type: "memoryFlip", index: 3 }); // match
    expect(s.game!.memory!.owner).toEqual({ 1: "b", 3: "b" });
    s = send(s, "b", { type: "memoryFlip", index: 0 });
    s = send(s, "b", { type: "memoryFlip", index: 2 });
    expect(s.phase).toBe("result");
    expect(s.game!.result!.winners).toEqual(["b"]);
    expect(s.game!.result!.losers).toEqual(["a"]);
  });
});
