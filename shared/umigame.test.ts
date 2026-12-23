import { describe, expect, it } from "vitest";
import { applyMessage, newRoom, publicView } from "./room";
import { allReady } from "./testing";
import {
  autoUmigame,
  destination,
  eggCards,
  judgeUmigame,
  moveUmigame,
  rankUmigame,
  rollUmigame,
  spaceOf,
  startUmigame,
  umigameActor,
  umigameOver,
  umigameTurn,
} from "./umigame";
import type { ClientMessage, RoomState, UmigameState } from "./types";

/** rand() values that make the dice come up as listed. */
const dice = (...faces: number[]) => {
  const q = faces.map((f) => (f - 0.5) / 6);
  return () => q.shift() ?? 0;
};
/** Players sit in the order given; turtles are "0-0", "1-0", … */
function game(players: string[], length: "short" | "full" = "short"): UmigameState {
  return startUmigame({ length }, players, () => 0.999999);
}
function put(u: UmigameState, spaces: Record<number, string[]>) {
  u.board = u.board.map(() => []);
  for (const [n, stack] of Object.entries(spaces)) u.board[Number(n)] = stack;
}

describe("ウミガメの島", () => {
  it("full uses 20 cards, short about one per player, and both end with the 7-egg nest", () => {
    expect(game(["a", "b", "c", "d"], "full").deck).toHaveLength(21);
    expect(game(["a", "b", "c", "d"], "full").deck.at(-1)).toBe(7);
    expect([2, 4, 5, 7].map((n) => eggCards("short", n))).toEqual([4, 4, 5, 7]);
    expect(game(["a", "b", "c", "d"]).deck).toHaveLength(5);
  });

  it("moves total × number of dice, and the third die moves by itself", () => {
    const u = game(["a", "b", "c", "d"]);
    rollUmigame(u, dice(2));
    rollUmigame(u, dice(3));
    moveUmigame(u);
    expect(u.last).toMatchObject({ player: "a", steps: 10, from: 0, to: 10, bust: false, egg: null });
    expect(umigameTurn(u)).toBe("b");
    for (const f of [1, 2, 1]) rollUmigame(u, dice(f));
    expect(u.last).toMatchObject({ player: "b", steps: 12, to: 12 });
    expect(umigameTurn(u)).toBe("c");
  });

  it("7 with three dice goes a full lap; 8 or more goes back to the raft", () => {
    const u = game(["a", "b", "c", "d"]);
    const first = u.deck[0];
    for (const f of [1, 2, 4]) rollUmigame(u, dice(f));
    expect(u.last).toMatchObject({ steps: 21, to: 21, egg: { owner: "a", value: first } });
    put(u, { 0: ["2-0", "3-0"], 9: ["1-0", "0-0"] });
    for (const f of [5, 3]) rollUmigame(u, dice(f));
    expect(u.last).toMatchObject({ player: "b", bust: true, to: 0, carried: ["1-0", "0-0"] });
    expect(u.board[9]).toEqual([]);
    expect(u.board[0]).toHaveLength(4);
  });

  it("counts laying on and past space 21, but not when leaving it", () => {
    expect(destination(0, 21)).toEqual({ to: 21, laid: true });
    expect(destination(20, 1)).toEqual({ to: 21, laid: true });
    expect(destination(20, 4)).toEqual({ to: 3, laid: true });
    expect(destination(21, 4)).toEqual({ to: 4, laid: false });
    expect(destination(21, 21)).toEqual({ to: 21, laid: true });
  });

  it("carries riders, leaves the ones below, and the top one decides and gets the eggs", () => {
    const u = game(["a", "b", "c", "d"]);
    put(u, { 0: ["3-0"], 5: ["1-0"], 18: ["2-0", "0-0", "1-0"] });
    u.board[5] = [];
    expect(umigameActor(u)).toBe("a");
    rollUmigame(u, dice(4));
    expect(umigameActor(u)).toBe("b");
    const value = u.deck[0];
    moveUmigame(u);
    expect(u.board[18]).toEqual(["2-0"]);
    expect(u.board[1]).toEqual(["0-0", "1-0"]);
    expect(u.eggs).toEqual({ a: [], b: [value], c: [], d: [] });
  });

  it("lands on top of whoever is there", () => {
    const u = game(["a", "b", "c", "d"]);
    put(u, { 0: ["0-0", "2-0", "3-0"], 3: ["1-0"] });
    rollUmigame(u, dice(3));
    moveUmigame(u);
    expect(u.board[3]).toEqual(["1-0", "0-0"]);
  });

  it("2〜3 players race two turtles each and move both, in the order they choose", () => {
    const u = game(["a", "b"]);
    expect(u.turtles).toHaveLength(4);
    expect(u.active).toBe("0-0"); // both on the raft: nothing to choose
    rollUmigame(u, dice(3));
    moveUmigame(u);
    expect([umigameTurn(u), u.active]).toEqual(["a", "0-1"]);
    rollUmigame(u, dice(4));
    moveUmigame(u);
    expect(umigameTurn(u)).toBe("b");
    for (let i = 0; i < 2; i++) {
      rollUmigame(u, dice(1));
      moveUmigame(u);
    }
    expect([umigameTurn(u), u.active, u.todo]).toEqual(["a", null, ["0-0", "0-1"]]);
  });

  it("ends when the 7-egg nest is taken; equal eggs go to more cards", () => {
    const u = game(["a", "b", "c", "d"]);
    u.deck = [7];
    put(u, { 0: ["1-0", "2-0", "3-0"], 20: ["0-0"] });
    rollUmigame(u, dice(1));
    moveUmigame(u);
    expect(umigameOver(u)).toBe(true);
    u.eggs = { a: [7], b: [3, 4], c: [6], d: [] };
    expect(rankUmigame(u, ["a", "b", "c", "d"]).map((r) => [r.id, r.rank])).toEqual([["b", 1], ["a", 2], ["c", 3], ["d", 4]]);
    expect(judgeUmigame(u, ["a", "b", "c", "d"])).toEqual({ winners: ["b"], losers: ["d"] });
  });

  it("always finishes with every turtle on the board and every card handed out", () => {
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let n = 2; n <= 7; n++) {
      const u = startUmigame({ length: "full" }, Array.from({ length: n }, (_, i) => `p${i}`), rand);
      let guard = 0;
      while (!umigameOver(u) && guard++ < 20_000) {
        autoUmigame(u, rand);
        expect(u.board.flat().sort()).toEqual(u.turtles.map((t) => t.id).sort());
      }
      expect(Object.values(u.eggs).flat()).toHaveLength(21);
    }
  });
});

describe("ウミガメの島 in a room", () => {
  const ctx = { now: 1000, rand: () => 0.4 }; // every die is a 3
  const send = (s: RoomState, id: string, msg: ClientMessage) => applyMessage(s, id, msg, ctx);
  function select(n: number, length: "short" | "full"): RoomState {
    const ids = Array.from({ length: n }, (_, i) => `p${i}`);
    let s = newRoom("ABCD", 0);
    for (const id of ids) s = send(s, id, { type: "join", playerId: id, name: id });
    s = send(s, "p0", { type: "openEntry", sameGame: false });
    s = send(s, "p0", { type: "toSelect" });
    return send(s, "p0", { type: "selectGame", game: "umigame", config: { length } });
  }

  it("keeps the chosen length and takes at most 7 players", () => {
    expect(select(4, "full").pendingGame).toEqual({ game: "umigame", config: { length: "full" } });
    expect(() => select(8, "short")).toThrow("7人まで");
  });

  it("ignores double taps and refuses other players", () => {
    let s = allReady(select(4, "short"), ctx);
    const u = s.game!.umigame!;
    const [first, other] = u.order;
    expect(() => send(s, other, { type: "umigameRoll", step: u.step })).toThrow("番ではありません");
    s = send(s, first, { type: "umigameRoll", step: u.step });
    s = send(s, first, { type: "umigameRoll", step: u.step });
    expect(s.game!.umigame!.dice).toEqual([3]);
    s = send(s, other, { type: "umigameAuto", step: s.game!.umigame!.step });
    expect(spaceOf(s.game!.umigame!.board, "0-0")).toBe(3);
  });

  it("shows each phone only its own eggs until the result", () => {
    let s = allReady(select(4, "short"), ctx);
    s.game!.umigame!.eggs = { p0: [4], p1: [2, 3], p2: [], p3: [] };
    expect(publicView(s, "p1").game!.umigame!.eggs).toEqual({ p1: [2, 3] });
    expect(publicView(s, "watcher").game!.umigame!.eggs).toEqual({});
    while (!umigameOver(s.game!.umigame!)) s = send(s, "p0", { type: "umigameAuto", step: s.game!.umigame!.step });
    expect(Object.keys(publicView(s, "p1").game!.umigame!.eggs)).toEqual(["p1"]);
    s = send(s, "p0", { type: "umigameFinish" });
    expect(Object.keys(publicView(s, "p1").game!.umigame!.eggs)).toHaveLength(4);
  });

  it("shows only the next egg card, and goes to the result after the last nest", () => {
    let s = allReady(select(4, "short"), ctx);
    const deck = s.game!.umigame!.deck;
    expect(publicView(s, "p0").game!.umigame!.deck).toEqual([deck[0], 0, 0, 0, 7]);
    expect(() => send(s, "p0", { type: "umigameFinish" })).toThrow("途中");
    for (let i = 0; i < 2000 && !umigameOver(s.game!.umigame!); i++) s = send(s, "p0", { type: "umigameAuto", step: s.game!.umigame!.step });
    s = send(s, "p0", { type: "umigameFinish" });
    expect(s.phase).toBe("result");
    expect(send(s, "p1", { type: "umigameFinish" }).phase).toBe("result");
  });
});
