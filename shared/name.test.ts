import { describe, expect, it } from "vitest";
import { fitName, nameLength, nameProblem } from "./name";
import { applyMessage, newRoom } from "./room";
import type { RoomState } from "./types";

const ctx = { now: 0, rand: () => 0.5 };
const join = (s: RoomState, id: string, name: string) => applyMessage(s, id, { type: "join", playerId: id, name }, ctx);
const nameOf = (s: RoomState, id: string) => s.players.find((p) => p.id === id)!.name;

describe("名前の長さ", () => {
  it("allows 6 full-width characters or 12 half-width ones", () => {
    expect(nameProblem("あいうえおか")).toBeNull();
    expect(nameProblem("あいうえおかき")).toContain("6文字以内");
    expect(nameProblem("Christopher1")).toBeNull();
    expect(nameProblem("Christopher12")).not.toBeNull();
    expect(nameProblem("なおとNAOTO1")).toBeNull();
    expect(nameProblem("  あいうえおか  ")).toBeNull();
    expect(nameProblem("")).toBeNull();
  });

  it("counts an emoji as one character and never splits it", () => {
    expect(nameLength("👨‍👩‍👧")).toBe(1);
    expect(fitName("あいうえお👨‍👩‍👧か")).toBe("あいうえお👨‍👩‍👧");
  });

  it("the server cuts names that are too long, and numbered duplicates still fit", () => {
    let s = join(newRoom("ABCD", 0), "a", "まつもとゆうすけ");
    s = join(s, "b", "まつもとゆう");
    s = join(s, "c", "まつもとゆう");
    expect(nameOf(s, "a")).toBe("まつもとゆう");
    expect(nameOf(s, "b")).toBe("まつもとゆ2");
    expect(nameOf(s, "c")).toBe("まつもとゆ3");
    expect(s.players.every((p) => nameLength(p.name) <= 6)).toBe(true);
  });

  it("someone already in a room keeps an older long name when they reconnect", () => {
    let s = join(newRoom("ABCD", 0), "a", "a");
    s.players[0].name = "まつもとゆうすけ";
    s = join(s, "a", "まつもとゆうすけ");
    expect(nameOf(s, "a")).toBe("まつもとゆうすけ");
    s = join(s, "a", "ゆうすけ");
    expect(nameOf(s, "a")).toBe("ゆうすけ");
  });
});
