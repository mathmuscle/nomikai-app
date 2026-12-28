import { describe, expect, it } from "vitest";
import { beatKeeper, SOLO_CODE } from "./solo";
import type { RoomState } from "./types";

describe("beatKeeper", () => {
  const players = (away: string[]) => ["a", "b", "c"].map((id) => ({ id, connected: !away.includes(id) })) as RoomState["players"];
  it("ひとりで試すでは、席順が何番目でも手元のスマホが鳴らす", () => {
    expect(beatKeeper({ code: SOLO_CODE, players: players([]) }, ["a", "b", "c"], "c")).toBe("c");
  });
  it("ふつうの部屋では1台だけ。先頭の人の接続が切れていたら次の人", () => {
    expect(beatKeeper({ code: "ABCD", players: players([]) }, ["a", "b", "c"], "c")).toBe("a");
    expect(beatKeeper({ code: "ABCD", players: players(["a"]) }, ["a", "b", "c"], "c")).toBe("b");
    expect(beatKeeper({ code: "ABCD", players: players(["a", "b", "c"]) }, ["a", "b", "c"], "c")).toBe("a");
  });
});
