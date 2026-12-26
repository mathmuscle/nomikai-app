import { describe, expect, it } from "vitest";
import { applyMessage, newRoom } from "./room";
import { allReady } from "./testing";
import { HAND_NAME, handOf, multOf, payout, rollingIds, stageOnScreen, strength } from "./chinchiro";
import { CHINCHIRO_HANDS } from "../src/rules";
import type { ClientMessage, GameSpec, RoomState } from "./types";

let now = 1000;
let queue: number[] = [];
// Dice come from the queue: value v (1〜6) is returned as rand (v-1)/6 + tiny.
const ctx = { get now() { return now; }, rand: () => (queue.length ? (queue.shift()! - 1) / 6 + 0.01 : 0.5) };
const send = (s: RoomState, id: string, msg: ClientMessage) => applyMessage(s, id, msg, ctx);

function started(names: string[], spec: GameSpec): RoomState {
  let s = newRoom("ABCD", 0);
  for (const n of names) s = send(s, n, { type: "join", playerId: n, name: n });
  s = send(s, names[0], { type: "openEntry", sameGame: false });
  s = send(s, names[0], { type: "toSelect" });
  return allReady(send(s, names[0], { type: "selectGame", ...spec }), ctx);
}

describe("チンチロの役", () => {
  it("reads hands and ranks them", () => {
    expect(handOf([1, 1, 1]).kind).toBe("pinzoro");
    expect(handOf([3, 3, 3])).toEqual({ kind: "zorome", value: 3 });
    expect(handOf([6, 4, 5]).kind).toBe("shigoro");
    expect(handOf([3, 1, 2]).kind).toBe("hifumi");
    expect(handOf([2, 5, 2])).toEqual({ kind: "me", value: 5 });
    expect(handOf([1, 3, 6]).kind).toBe("none");
    const order = [[1, 1, 1], [6, 6, 6], [2, 2, 2], [4, 5, 6], [1, 1, 6], [3, 3, 1], [1, 3, 6], [1, 2, 3]].map((d) => strength(handOf(d)));
    expect([...order].sort((a, b) => b - a)).toEqual(order);
    expect(payout(3, handOf([2, 2, 5]), handOf([1, 2, 3]))).toBe(6); // ヒフミ pays double
    expect(payout(3, handOf([2, 2, 2]), handOf([1, 3, 6]))).toBe(9);
  });
});

describe("チンチロ", () => {
  it("2〜3 players go round twice; everyone starts at 0", () => {
    const s = started(["a", "b", "c"], { game: "chinchiro", config: {} });
    const c = s.game!.chinchiro!;
    expect(c.parents).toHaveLength(6);
    expect(c.scores).toEqual({ a: 0, b: 0, c: 0 });
    const s4 = started(["a", "b", "c", "d"], { game: "chinchiro", config: {} });
    expect(s4.game!.chinchiro!.parents).toHaveLength(4);
  });

  /** 4 players, everyone has bet: kids[0] 1点, kids[1] 2点, kids[2] 3点. */
  function betsIn() {
    let s = started(["a", "b", "c", "d"], { game: "chinchiro", config: {} });
    const parent = s.game!.chinchiro!.parents[0];
    const kids = ["a", "b", "c", "d"].filter((id) => id !== parent);
    expect(() => send(s, parent, { type: "chinchiroBet", bet: 3 })).toThrow();
    kids.forEach((id, i) => (s = send(s, id, { type: "chinchiroBet", bet: i + 1 })));
    return { s, parent, kids };
  }
  function roll(s: RoomState, id: string, ...dice: number[]) {
    queue = dice;
    return send(s, id, { type: "chinchiroRoll" });
  }

  it("children roll first; the parent cannot roll until every child is done", () => {
    let { s, parent, kids } = betsIn();
    const c = () => s.game!.chinchiro!;
    expect(c().stage).toBe("children");
    expect(() => send(s, parent, { type: "chinchiroRoll" })).toThrow();
    s = roll(s, kids[0], 2, 2, 4);
    expect(() => send(s, kids[0], { type: "chinchiroRoll" })).toThrow();
    s = roll(s, kids[1], 5, 5, 3);
    s = roll(s, kids[2], 1, 3, 6); // 役なし: rolls again
    expect(c().stage).toBe("children");
    s = roll(s, kids[2], 1, 2, 3);
    expect(c().stage).toBe("parent");
    expect(() => send(s, kids[0], { type: "chinchiroRoll" })).toThrow();
  });

  it("the parent's last roll settles against each child one on one", () => {
    let { s, parent, kids } = betsIn();
    const c = () => s.game!.chinchiro!;
    s = roll(s, kids[0], 3, 3, 3); // ゾロ目 ×3
    s = roll(s, kids[1], 2, 2, 4); // same hand: the parent wins
    s = roll(s, kids[2], 1, 2, 3); // ヒフミ: loses ×2
    s = roll(s, parent, 1, 3, 6); // 役なし: rolls again
    expect(c().stage).toBe("parent");
    s = roll(s, parent, 5, 5, 4);
    expect(c().stage).toBe("settle");
    expect(c().scores).toEqual({ [parent]: 5, [kids[0]]: 3, [kids[1]]: -2, [kids[2]]: -6 });
  });

  it("a child's stronger hand beats the parent's シゴロ", () => {
    let { s, parent, kids } = betsIn();
    s = roll(s, kids[0], 1, 1, 1); // ピンゾロ ×5
    s = roll(s, kids[1], 4, 5, 6); // same hand: the parent wins ×2
    s = roll(s, kids[2], 2, 2, 6);
    s = roll(s, parent, 6, 5, 4);
    expect(s.game!.chinchiro!.scores).toEqual({ [parent]: 5, [kids[0]]: 5, [kids[1]]: -4, [kids[2]]: -6 });
  });

  it("the parent's ヒフミ pays double, or the child's own multiplier when bigger", () => {
    let { s, parent, kids } = betsIn();
    s = roll(s, kids[0], 1, 1, 1);
    s = roll(s, kids[1], 2, 2, 4);
    s = roll(s, kids[2], 3, 2, 1); // same hand: the parent wins, and ヒフミ pays double
    s = roll(s, parent, 1, 2, 3);
    expect(s.game!.chinchiro!.scores).toEqual({ [parent]: -3, [kids[0]]: 5, [kids[1]]: 4, [kids[2]]: -6 });
  });

  it("skipping quiet phones also goes bets, children, parent", () => {
    let s = started(["a", "b", "c"], { game: "chinchiro", config: {} });
    const c = () => s.game!.chinchiro!;
    const stages = [c().stage];
    for (let i = 0; i < 3; i++) {
      s = send(s, "a", { type: "closeRound" });
      stages.push(c().stage);
    }
    expect(stages).toEqual(["bet", "children", "parent", "settle"]);
    expect(Object.keys(c().history[0].rolls)).toHaveLength(3);
  });

  it("most points wins, fewest loses, ties all lose", () => {
    let s = started(["a", "b"], { game: "chinchiro", config: {} });
    s.game!.chinchiro!.round = 3;
    s.game!.chinchiro!.stage = "settle";
    s.game!.chinchiro!.scores = { a: 5, b: -5 };
    s = send(s, "a", { type: "chinchiroNext" });
    expect(s.game!.result!.winners).toEqual(["a"]);
    expect(s.game!.result!.losers).toEqual(["b"]);
  });
});

describe("チンチロの振る演出", () => {
  const base = { parents: ["p", "a"], round: 0, bets: {}, scores: {}, history: [] };
  it("dice roll on screen until that throw has landed", () => {
    const c = { ...base, stage: "children" as const, rolls: { a: [[1, 3, 6], [2, 2, 5]], b: [[1, 1, 4]] } };
    expect(rollingIds(c, { round: 0, counts: { a: 1, b: 1 } })).toEqual(["a"]);
    expect(rollingIds(c, { round: 0, counts: { a: 2, b: 1 } })).toEqual([]);
    // What landed last round doesn't count for this one.
    expect(rollingIds({ ...c, round: 1 }, { round: 0, counts: { a: 2, b: 1 } })).toEqual(["a", "b"]);
  });
  it("the screen waits for rolling dice before it moves on", () => {
    const c = { ...base, stage: "parent" as const, rolls: {} };
    expect(stageOnScreen(c, ["a"])).toBe("children");
    expect(stageOnScreen(c, [])).toBe("parent");
    expect(stageOnScreen({ ...c, stage: "settle" }, ["p"])).toBe("parent");
    expect(stageOnScreen({ ...c, stage: "settle" }, [])).toBe("settle");
  });
});

describe("役の早見表", () => {
  it("強い順に並び、名前と倍率が実際の計算と合っている", () => {
    const rolled = CHINCHIRO_HANDS.map((h) => ({ ...h, hand: handOf(h.dice ?? [1, 2, 4]) }));
    expect(rolled.map((h) => h.name)).toEqual(rolled.map((h) => HAND_NAME[h.hand.kind]));
    expect(rolled).toHaveLength(Object.keys(HAND_NAME).length);
    const power = rolled.map((h) => strength(h.hand));
    expect(power).toEqual([...power].sort((a, b) => b - a));
    for (const h of rolled.filter((x) => x.name !== "ヒフミ")) expect(h.rate).toBe(`${multOf(h.hand)}倍`);
  });
});
