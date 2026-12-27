import { describe, expect, it } from "vitest";
import { addRecent, dropRecent, readRecent, type RecentRoom } from "./recent";

const room = (code: string, expiresAt = 1000): RecentRoom => ({ code, name: "ゆき", expiresAt });
const codes = (list: RecentRoom[]) => list.map((r) => r.code);

describe("最近入った部屋", () => {
  it("keeps the 3 newest, newest first", () => {
    const list = ["AAAA", "BBBB", "CCCC", "DDDD"].reduce((l, c) => addRecent(l, room(c)), [] as RecentRoom[]);
    expect(codes(list)).toEqual(["DDDD", "CCCC", "BBBB"]);
  });

  it("going back into a room moves it to the front, with the name used now", () => {
    const list = addRecent([room("AAAA"), room("BBBB")], { ...room("BBBB"), name: "なおと" });
    expect(codes(list)).toEqual(["BBBB", "AAAA"]);
    expect(list[0].name).toBe("なおと");
  });

  it("drops only the room that is gone", () => {
    expect(codes(dropRecent([room("AAAA"), room("BBBB")], "AAAA"))).toEqual(["BBBB"]);
  });

  it("leaves out expired rooms and broken data", () => {
    expect(codes(readRecent([room("AAAA", 500), room("BBBB", 501), null, { code: "../x", name: "a", expiresAt: 9999 }], 500))).toEqual(["BBBB"]);
    expect(readRecent({ code: "AAAA" }, 0)).toEqual([]);
  });
});
