import { describe, expect, it } from "vitest";
import { judgeSugo, startSugo, sugoOver } from "./party7";
import { applyMessage, markOnline, newRoom, RoomFullError } from "./room";
import { AWAY_MS, MAX_PLAYERS, type ClientMessage, type RoomState } from "./types";

const ids = Array.from({ length: MAX_PLAYERS }, (_, i) => `p${i}`);
const at = (now: number) => ({ now, rand: () => 0.5 });
const join = (s: RoomState, id: string, now: number) => applyMessage(s, id, { type: "join", playerId: id, name: id }, at(now));
const fullRoom = () => ids.reduce((s, id) => join(s, id, 0), newRoom("ABCD", 0));
const without = (...gone: string[]) => new Set(ids.filter((id) => !gone.includes(id)));

describe("満員の部屋", () => {
  it("turns people away while everyone is here, or only just went offline", () => {
    const s = fullRoom();
    expect(() => join(s, "new", 1000)).toThrow(RoomFullError);
    markOnline(s, without("p3"), 1000);
    expect(() => join(s, "new", 1000 + AWAY_MS - 1)).toThrow("満員");
  });

  it("gives the place of whoever has been away longest, chair included, and keeps their stats", () => {
    let s = fullRoom();
    s = applyMessage(s, "p0", { type: "openSeating" }, at(0));
    markOnline(s, without("p5"), 1000);
    markOnline(s, without("p5", "p3"), 2000);
    s.stats.p5 = { played: 4, wins: 1, losses: 2 };
    s = join(s, "new", 2000 + AWAY_MS);
    const now = s.players.map((p) => p.id);
    expect(now).toHaveLength(MAX_PLAYERS);
    expect(now).toContain("new");
    expect(now).toContain("p3");
    expect(now).not.toContain("p5");
    expect([...s.seats!.at, ...s.seats!.away]).not.toContain("p5");
    expect(s.seats!.at).toContain("new");
    s = join(s, "p5", 2000 + AWAY_MS); // p3's place
    expect(s.stats.p5.played).toBe(4);
  });

  it("coming back online starts the wait over", () => {
    const s = fullRoom();
    markOnline(s, without("p3"), 0);
    markOnline(s, new Set(ids), 1000);
    markOnline(s, without("p3"), 2000);
    expect(() => join(s, "new", AWAY_MS + 1000)).toThrow("満員");
  });

  it("never takes someone out of a game that is waiting to start or running", () => {
    let s = fullRoom();
    s = applyMessage(s, "p0", { type: "openSelect" }, at(0));
    s = applyMessage(s, "p0", { type: "selectGame", game: "maru", config: {} } as ClientMessage, at(0));
    markOnline(s, without("p3"), 0);
    expect(() => join(s, "new", AWAY_MS)).toThrow("満員");
    for (const id of ids) s = applyMessage(s, id, { type: "readyOk" }, at(0));
    expect(s.phase).toBe("playing");
    markOnline(s, without("p3"), 0);
    expect(() => join(s, "new", AWAY_MS)).toThrow("満員");
  });
});

describe("すごろくの終わり", () => {
  const game = (n: number, goals: number) => {
    const s = startSugo(ids.slice(0, n), () => 0.5);
    s.goals = ids.slice(0, goals);
    s.order.forEach((id, i) => (s.pos[id] = i < goals ? 20 : i));
    return s;
  };
  it("up to 6 people play until one is left", () => {
    expect(sugoOver(game(6, 3))).toBe(false);
    expect(sugoOver(game(6, 5))).toBe(true);
    expect(judgeSugo(game(6, 5))).toEqual({ winners: ["p0"], losers: ["p5"] });
  });
  it("7 or more stop at the third goal, and the one furthest behind loses", () => {
    expect(sugoOver(game(7, 2))).toBe(false);
    const s = game(12, 3);
    expect(sugoOver(s)).toBe(true);
    s.pos.p9 = 1;
    expect(judgeSugo(s)).toEqual({ winners: ["p0"], losers: ["p9"] });
    s.pos.p4 = 1;
    expect(judgeSugo(s).losers).toEqual(["p4", "p9"]);
  });
});
