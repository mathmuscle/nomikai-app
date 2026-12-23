import { beforeEach, describe, expect, it } from "vitest";
import { applyMessage, newRoom, publicView } from "./room";
import { allReady } from "./testing";
import { HOI_PICK_MS, HOI_ROUND_CHOICES } from "./hoi";
import type { ClientMessage, HoiDir, RoomState } from "./types";

let now = 1000;
let r = 0;
const ctx = { get now() { return now; }, rand: () => r };
const send = (s: RoomState, id: string, msg: ClientMessage) => applyMessage(s, id, msg, ctx);
/** With r = 0 the first player points first. */
function started(names: string[], rounds = 2): RoomState {
  let s = newRoom("ABCD", 0);
  for (const n of names) s = send(s, n, { type: "join", playerId: n, name: n });
  s = send(s, names[0], { type: "openEntry", sameGame: false });
  s = send(s, names[0], { type: "toSelect" });
  return allReady(send(s, names[0], { type: "selectGame", game: "hoi", config: { rounds } }), ctx);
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
    expect(hoi(s).pointer).toBe("a");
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

  it("the same direction is out; dodging scores a point, and so does hitting anyone", () => {
    let s = pick(started(["a", "b", "c", "d"]), { a: "left", b: "left", c: "up", d: "down" });
    expect(hoi(s).outs).toEqual(["b"]);
    expect(hoi(s).scores).toEqual({ a: 1, b: 0, c: 1, d: 1 });
    s = next(s);
    expect(hoi(s)).toMatchObject({ round: 0, pointer: "a", alive: ["c", "d"], revealed: false, answers: {}, past: ["left"] });
    // Whoever is out just watches, and the others don't wait for them.
    expect(() => pick(s, { b: "up" })).toThrow("アウト");
    s = pick(s, { a: "up", c: "left", d: "left" });
    expect(hoi(s).scores).toEqual({ a: 1, b: 0, c: 2, d: 2 });
  });

  it("the last one left points next, and everyone else is back in", () => {
    let s = pick(started(["a", "b", "c"]), { a: "left", b: "left", c: "up" });
    expect(hoi(s).next).toBe("c");
    s = next(s);
    expect(hoi(s)).toMatchObject({ round: 1, pointer: "c", alive: ["a", "b"], past: [], next: null });
  });

  it("if the last ones go out together, one of them is drawn to point next", () => {
    r = 0;
    let s = started(["a", "b", "c"]);
    r = 0.9;
    s = pick(s, { a: "left", b: "left", c: "left" });
    expect(hoi(s).outs).toEqual(["b", "c"]);
    expect(hoi(s).next).toBe("c");
  });

  it("two players take turns pointing, equally often", () => {
    for (const n of HOI_ROUND_CHOICES) expect(n % 2).toBe(0);
    let s = next(pick(started(["a", "b"]), { a: "left", b: "left" }));
    expect(hoi(s).pointer).toBe("b");
    s = next(pick(s, { a: "up", b: "left" }));
    expect(s.phase).toBe("result");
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

  it("after the last round the highest score wins and the lowest loses", () => {
    let s = next(pick(started(["a", "b", "c"]), { a: "left", b: "left", c: "up" }));
    s = pick(s, { c: "down", a: "up", b: "down" });
    expect(hoi(s).scores).toEqual({ a: 2, b: 0, c: 2 });
    s = next(s);
    expect(s.phase).toBe("result");
    expect(s.game!.result!.winners).toEqual(["a", "c"]);
    expect(s.game!.result!.losers).toEqual(["b"]);
  });

  it("rejects a direction that does not exist", () => {
    expect(() => pick(started(["a", "b"]), { a: "north" as HoiDir })).toThrow();
  });
});
