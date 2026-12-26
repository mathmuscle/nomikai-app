import { beforeEach, describe, expect, it } from "vitest";
import { applyMessage, newRoom, publicView } from "./room";
import { allReady } from "./testing";
import { HOI_HEARTS, HOI_PICK_MS, hoiPointer, upgradeOldHoi } from "./hoi";
import type { ClientMessage, HoiDir, RoomState } from "./types";

let now = 1000;
let r = 0;
const ctx = { get now() { return now; }, rand: () => r };
const send = (s: RoomState, id: string, msg: ClientMessage) => applyMessage(s, id, msg, ctx);
/** Points in the order a, b, c…: the seating chart is off, so the order is set by hand. */
function started(names: string[], hearts = 2): RoomState {
  let s = newRoom("ABCD", 0);
  for (const n of names) s = send(s, n, { type: "join", playerId: n, name: n });
  s = send(s, names[0], { type: "openEntry", sameGame: false });
  s = send(s, names[0], { type: "toSelect" });
  s = allReady(send(s, names[0], { type: "selectGame", game: "hoi", config: { hearts } }), ctx);
  hoi(s).order = names;
  return s;
}
const hoi = (s: RoomState) => s.game!.hoi!;
function pick(s: RoomState, dirs: Record<string, HoiDir>): RoomState {
  for (const [id, dir] of Object.entries(dirs)) s = send(s, id, { type: "hoiAnswer", dir });
  return s;
}
function next(s: RoomState): RoomState {
  now = hoi(s).nextAt;
  return send(s, "a", { type: "roundTimeUp" });
}

beforeEach(() => {
  now = 1000;
  r = 0;
});

describe("一斉あっちむいてホイ", () => {
  it("nobody sees the pointer's direction until everyone has picked", () => {
    let s = pick(started(["a", "b", "c"]), { a: "left", b: "up" });
    expect(hoiPointer(hoi(s))).toBe("a");
    expect(hoi(s).revealed).toBe(false);
    const seen = hoi(publicView(s, "b"));
    expect(seen.answers).toEqual({ b: "up" });
    expect(seen.waiting).toEqual(["c"]);
    s = pick(s, { c: "down" });
    expect(hoi(s).revealed).toBe(true);
    expect(hoi(publicView(s, "b")).answers).toEqual({ a: "left", b: "up", c: "down" });
  });

  it("a pick can be changed until everyone has picked, but not after", () => {
    let s = pick(started(["a", "b", "c"]), { a: "left", b: "left" });
    s = pick(s, { b: "up", c: "up" });
    s = pick(s, { b: "left" });
    expect(hoi(s).answers.b).toBe("up");
    expect(hoi(s).outs).toEqual([]);
  });

  it("facing the pointed way costs a heart; everyone still plays, and the next person points", () => {
    let s = pick(started(["a", "b", "c", "d"]), { a: "left", b: "left", c: "up", d: "down" });
    expect(hoi(s).outs).toEqual(["b"]);
    expect(hoi(s).hearts).toEqual({ a: 2, b: 1, c: 2, d: 2 });
    s = next(s);
    expect(hoi(s)).toMatchObject({ turn: 1, revealed: false, answers: {}, outs: [] });
    expect(hoiPointer(hoi(s))).toBe("b");
    // The pointer never loses a heart by their own direction.
    s = pick(s, { a: "up", b: "up", c: "left", d: "left" });
    expect(hoi(s).hearts).toEqual({ a: 1, b: 1, c: 2, d: 2 });
  });

  it("the pointer goes round and round", () => {
    let s = started(["a", "b", "c"]);
    const seen: string[] = [];
    for (let i = 0; i < 5; i++) {
      seen.push(hoiPointer(hoi(s)));
      const dirs = Object.fromEntries(["a", "b", "c"].map((id) => [id, id === seen[i] ? "up" : "down"])) as Record<string, HoiDir>;
      s = next(pick(s, dirs));
    }
    expect(seen).toEqual(["a", "b", "c", "a", "b"]);
    expect(hoi(s).hearts).toEqual({ a: 2, b: 2, c: 2 });
  });

  it("with a seating chart the pointer goes clockwise", () => {
    let s = newRoom("ABCD", 0);
    for (const n of ["a", "b", "c", "d"]) s = send(s, n, { type: "join", playerId: n, name: n });
    s = send(s, "a", { type: "openSeating" });
    s = send(s, "a", { type: "seatShuffle" });
    const seats = s.seats!.at.filter((id) => id !== null);
    s = send(s, "a", { type: "openSelect" });
    s = allReady(send(s, "a", { type: "selectGame", game: "hoi", config: { hearts: 2 } }), ctx);
    const { order } = hoi(s);
    const from = seats.indexOf(order[0]);
    expect(order).toEqual([...seats.slice(from), ...seats.slice(0, from)]);
  });

  it("missing picks are filled in when time runs out, not before", () => {
    let s = pick(started(["a", "b", "c"]), { b: "left" });
    now += HOI_PICK_MS - 1;
    s = send(s, "b", { type: "roundTimeUp" });
    expect(hoi(s).revealed).toBe(false);
    now += 1;
    s = send(s, "b", { type: "roundTimeUp" });
    expect(hoi(s).revealed).toBe(true);
    expect(Object.keys(hoi(s).answers).sort()).toEqual(["a", "b", "c"]);
  });

  it("ends when someone runs out of hearts: they lose, and the most hearts win", () => {
    let s = next(pick(started(["a", "b", "c"]), { a: "left", b: "left", c: "up" }));
    s = next(pick(s, { b: "up", a: "up", c: "down" }));
    expect(s.phase).toBe("playing");
    s = pick(s, { c: "down", a: "up", b: "down" });
    expect(hoi(s).hearts).toEqual({ a: 1, b: 0, c: 2 });
    s = next(s);
    expect(s.phase).toBe("result");
    expect(s.game!.result!.winners).toEqual(["c"]);
    expect(s.game!.result!.losers).toEqual(["b"]);
  });

  it("everyone who runs out together loses", () => {
    const s = next(pick(started(["a", "b", "c", "d"], 1), { a: "left", b: "left", c: "left", d: "up" }));
    expect(s.game!.result!.winners).toEqual(["a", "d"]);
    expect(s.game!.result!.losers).toEqual(["b", "c"]);
  });

  it("a room saved with the old points version starts over with hearts", () => {
    const s = started(["a", "b"]);
    s.game!.hoi = { config: { rounds: 4 }, pointer: "a", alive: ["b"], scores: { a: 1, b: 0 } } as never;
    upgradeOldHoi(s, now);
    expect(hoi(s)).toMatchObject({ order: ["a", "b"], hearts: { a: HOI_HEARTS, b: HOI_HEARTS } });
    expect(pick(s, { a: "up", b: "up" }).game!.hoi!.hearts.b).toBe(HOI_HEARTS - 1);
  });

  it("rejects a direction that does not exist", () => {
    expect(() => pick(started(["a", "b"]), { a: "north" as HoiDir })).toThrow();
  });
});
