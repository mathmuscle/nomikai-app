import { describe, expect, it } from "vitest";
import { applyMessage, newRoom } from "./room";
import type { ClientMessage, RoomState } from "./types";

const ctx = { now: 1000, rand: () => 0.5 };
const send = (s: RoomState, id: string, msg: ClientMessage) => applyMessage(s, id, msg, ctx);
const join = (s: RoomState, id: string) => send(s, id, { type: "join", playerId: id, name: id });
const roomWith = (...ids: string[]) => ids.reduce(join, newRoom("ABCD", 0));

describe("部屋を出る", () => {
  it("takes only the sender off, chair and choice included, and frees the name", () => {
    let s = send(roomWith("a", "b", "c"), "a", { type: "openSeating" });
    s = send(s, "a", { type: "toLobby" });
    s = send(s, "b", { type: "leaveRoom" });
    expect(s.players.map((p) => p.id)).toEqual(["a", "c"]);
    expect(s.entries).not.toHaveProperty("b");
    expect([...s.seats!.at, ...s.seats!.away]).not.toContain("b");
    s = send(s, "d", { type: "join", playerId: "d", name: "b" });
    expect(s.players.at(-1)!.name).toBe("b");
  });

  it("keeps their stats for when they come back", () => {
    let s = roomWith("a", "b");
    s.stats.b = { played: 4, wins: 1, losses: 2 };
    s = join(send(s, "b", { type: "leaveRoom" }), "b");
    expect(s.stats.b.played).toBe(4);
  });

  it("lets the last person leave, and someone join afterwards", () => {
    const s = send(roomWith("a"), "a", { type: "leaveRoom" });
    expect(s.players).toEqual([]);
    expect(join(s, "b").players).toHaveLength(1);
  });

  it("is refused for people in a game, but not for those watching it", () => {
    let s = send(roomWith("a", "b", "c", "w"), "a", { type: "openEntry", sameGame: false });
    s = send(s, "w", { type: "entry", choice: "watch" });
    s = send(s, "a", { type: "toSelect" });
    s = send(s, "a", { type: "selectGame", game: "maru", config: {} } as ClientMessage);
    expect(() => send(s, "b", { type: "leaveRoom" })).toThrow("ゲームに参加中");
    for (const id of ["a", "b", "c"]) s = send(s, id, { type: "readyOk" });
    expect(s.phase).toBe("playing");
    expect(() => send(s, "b", { type: "leaveRoom" })).toThrow("ゲームに参加中");
    expect(send(s, "w", { type: "leaveRoom" }).players.map((p) => p.id)).toEqual(["a", "b", "c"]);
  });

  it("does nothing for someone who is not in the room", () => {
    expect(() => send(roomWith("a"), "x", { type: "leaveRoom" })).toThrow("参加していません");
  });
});

describe("参加確認から部屋を出る", () => {
  it("takes one person off and leaves everyone else on the same screen", () => {
    let s = send(roomWith("a", "b", "c"), "a", { type: "openEntry", sameGame: false });
    s = send(s, "b", { type: "leaveRoom" });
    expect(s.phase).toBe("entry");
    expect(s.players.map((p) => p.id)).toEqual(["a", "c"]);
  });
});
