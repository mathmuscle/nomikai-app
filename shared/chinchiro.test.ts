import { describe, expect, it } from "vitest";
import { applyMessage, newRoom } from "./room";
import { allReady } from "./testing";
import { handOf, payout, strength } from "./chinchiro";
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

  it("parent's strong hand takes everything at once; ヒフミ pays everyone double", () => {
    let s = started(["a", "b", "c", "d"], { game: "chinchiro", config: {} });
    const c = () => s.game!.chinchiro!;
    const parent = c().parents[0];
    const kids = ["a", "b", "c", "d"].filter((id) => id !== parent);
    expect(() => send(s, parent, { type: "chinchiroBet", bet: 3 })).toThrow();
    kids.forEach((id, i) => (s = send(s, id, { type: "chinchiroBet", bet: i + 1 })));
    expect(c().stage).toBe("parent");
    queue = [4, 5, 6]; // シゴロ ×2
    s = send(s, parent, { type: "chinchiroRoll" });
    expect(c().stage).toBe("settle");
    expect(c().scores[parent]).toBe((1 + 2 + 3) * 2);
    expect(c().scores[kids[2]]).toBe(-6);
    s = send(s, parent, { type: "chinchiroNext" });
    const p2 = c().parents[1];
    const k2 = ["a", "b", "c", "d"].filter((id) => id !== p2);
    k2.forEach((id) => (s = send(s, id, { type: "chinchiroBet", bet: 5 })));
    const before = { ...c().scores };
    queue = [1, 2, 3]; // ヒフミ: parent pays double to everyone
    s = send(s, p2, { type: "chinchiroRoll" });
    expect(c().scores[p2] - before[p2]).toBe(-30);
    for (const id of k2) expect(c().scores[id] - before[id]).toBe(10);
  });

  it("otherwise the children roll and compare one on one; up to 3 rolls", () => {
    let s = started(["a", "b", "c"], { game: "chinchiro", config: {} });
    const c = () => s.game!.chinchiro!;
    const parent = c().parents[0];
    const [x, y] = ["a", "b", "c"].filter((id) => id !== parent);
    s = send(s, x, { type: "chinchiroBet", bet: 4 });
    s = send(s, y, { type: "chinchiroBet", bet: 2 });
    queue = [1, 3, 6, 2, 2, 4]; // 役なし, then 4の目
    s = send(s, parent, { type: "chinchiroRoll" });
    expect(c().stage).toBe("parent");
    s = send(s, parent, { type: "chinchiroRoll" });
    expect(c().stage).toBe("children");
    queue = [5, 5, 3, 3, 3, 3]; // x: 3の目 (lose ×1), y: 3のゾロ目 (win ×3)
    s = send(s, x, { type: "chinchiroRoll" });
    expect(() => send(s, x, { type: "chinchiroRoll" })).toThrow();
    s = send(s, y, { type: "chinchiroRoll" });
    expect(c().stage).toBe("settle");
    expect(c().scores).toEqual({ [parent]: 4 - 6, [x]: -4, [y]: 6 });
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
