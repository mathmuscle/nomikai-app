import { describe, expect, it } from "vitest";
import { HITOKOTO_FEELING_COUNT, hitokotoActor, hitokotoAnswer, startHitokoto } from "./hitokoto";
import { HITOKOTO_FEELINGS } from "./hitokotoTopics";
import { stalledBy } from "./offline";
import { applyMessage, newRoom, publicView } from "./room";
import { allReady } from "./testing";
import type { ClientMessage, RoomState } from "./types";

const ctx = { now: 1000, rand: () => 0.5 };
const send = (s: RoomState, id: string, msg: ClientMessage) => applyMessage(s, id, msg, ctx);
const ids = ["a", "b", "c", "d"];

function started(rounds = 1, teams?: Record<string, "A" | "B">): RoomState {
  let s = newRoom("ABCD", 0);
  for (const n of ids) s = send(s, n, { type: "join", playerId: n, name: n });
  for (const [id, team] of Object.entries(teams ?? {})) s = send(s, id, { type: "setTeam", team });
  s = send(s, "a", { type: "openEntry", sameGame: false });
  s = send(s, "a", { type: "toSelect" });
  return allReady(send(s, "a", { type: "selectGame", game: "hitokoto", config: { rounds, mode: teams ? "team" : "solo" } }), ctx);
}
const hOf = (s: RoomState) => s.game!.hitokoto!;
const vote = (s: RoomState, id: string, choice: number) => send(s, id, { type: "hitokotoVote", turn: hOf(s).turn, choice });
/** The people guessing now. */
const guessers = (s: RoomState) => ids.filter((id) => id !== hitokotoActor(hOf(s)));
const offline = (s: RoomState, ...gone: string[]): RoomState => ({ ...s, players: s.players.map((p) => ({ ...p, connected: !gone.includes(p.id) })) });

describe("ひとこと演技当て", () => {
  it("deals six feelings with exactly one pair from the same group, none twice in a game, and no feeling to more than two people", () => {
    for (let i = 0; i < 200; i++) {
      const h = startHitokoto({ mode: "solo", rounds: 3 }, Array.from({ length: 12 }, (_, k) => String(k)), Math.random);
      const all = h.rounds.flatMap((r) => r.feelings);
      expect(new Set(all).size).toBe(3 * HITOKOTO_FEELING_COUNT);
      expect(new Set(h.rounds.map((r) => r.phrase)).size).toBe(3);
      for (const r of h.rounds) {
        expect(new Set(r.feelings.map((f) => HITOKOTO_FEELINGS.findIndex((g) => g.includes(f)))).size).toBe(HITOKOTO_FEELING_COUNT - 1);
        for (let f = 0; f < HITOKOTO_FEELING_COUNT; f++) expect(r.answers.filter((a) => a === f).length).toBeLessThanOrEqual(2);
      }
    }
  });

  it("shows the feeling to the actor only, and nobody's choice before the reveal", () => {
    let s = started(2);
    const actor = hitokotoActor(hOf(s));
    const [x, y] = guessers(s);
    s = vote(s, x, 3);
    expect(hitokotoAnswer(hOf(publicView(s, actor)))).toBe(hitokotoAnswer(hOf(s)));
    for (const id of [x, null]) expect(hOf(publicView(s, id)).rounds.flatMap((r) => r.answers)).toEqual([-1, -1, -1, -1]);
    // Not even the actor sees the feelings of the people after them.
    expect(hOf(publicView(s, actor)).rounds.flatMap((r) => r.answers).filter((a) => a >= 0)).toHaveLength(1);
    expect(hOf(publicView(s, x)).votes[x]).toBe(3);
    expect(hOf(publicView(s, y)).votes[x]).toBe(-1);
  });

  it("gives a point to each who got it and as many to the actor, and lets a choice be changed until the last one", () => {
    let s = started();
    const actor = hitokotoActor(hOf(s));
    const answer = hitokotoAnswer(hOf(s));
    const wrong = (answer + 1) % 6;
    const [x, y, z] = guessers(s);
    expect(() => vote(s, actor, answer)).toThrow("演じる人");
    expect(() => vote(s, x, 6)).toThrow();
    s = vote(s, x, wrong);
    s = vote(s, x, answer);
    s = vote(s, y, answer);
    s = vote(s, z, wrong);
    expect(hOf(s).revealed).toBe(true);
    expect(hOf(s).scores).toEqual({ [actor]: 2, [x]: 1, [y]: 1, [z]: 0 });
    // Too late to change, and a press from the turn before does nothing.
    expect(hOf(vote(s, z, answer)).scores[z]).toBe(0);
    s = send(s, x, { type: "hitokotoNext" });
    expect(hOf(send(s, z, { type: "hitokotoVote", turn: 0, choice: 1 })).votes).toEqual({});
  });

  it("everyone acts once per round, then the result", () => {
    let s = started(2);
    const actors: string[] = [];
    while (s.phase === "playing") {
      actors.push(hitokotoActor(hOf(s)));
      const answer = hitokotoAnswer(hOf(s));
      for (const id of guessers(s)) s = vote(s, id, id === "a" ? answer : (answer + 1) % 6);
      s = send(s, "b", { type: "hitokotoNext" });
    }
    expect(actors).toHaveLength(8);
    for (const id of ids) expect(actors.filter((a) => a === id)).toHaveLength(2);
    expect(s.game!.result!.winners).toEqual(["a"]);
    expect(hOf(s).history).toHaveLength(8);
  });

  it("team play: teams act in turn, everyone guesses, and the better average wins", () => {
    const teams = { a: "A", b: "A", c: "A", d: "B" } as const;
    let s = started(1, teams);
    expect(hOf(s).order.map((id) => teams[id as keyof typeof teams]).slice(0, 2)).toEqual(["A", "B"]);
    expect([...hOf(s).order].sort()).toEqual(ids);
    while (s.phase === "playing") {
      const answer = hitokotoAnswer(hOf(s));
      for (const id of guessers(s)) s = vote(s, id, id === "d" ? answer : (answer + 1) % 6);
      s = send(s, "a", { type: "hitokotoNext" });
    }
    // d got all three; a, b and c got one each for acting.
    expect(s.game!.result).toMatchObject({ winners: ["d"], losers: ["a", "b", "c"], teamScores: [{ team: "A", score: 1 }, { team: "B", score: 3 }] });
  });

  it("締め切る reveals with the choices so far; without any the turn is passed over", () => {
    let s = started();
    s = send(s, guessers(s)[0], { type: "closeRound" });
    expect(hOf(s)).toMatchObject({ turn: 1, revealed: false, history: [] });
    s = vote(s, guessers(s)[0], hitokotoAnswer(hOf(s)));
    s = send(s, guessers(s)[1], { type: "closeRound" });
    expect(hOf(s)).toMatchObject({ turn: 1, revealed: true });
  });

  it("goes on without people whose phones are offline", () => {
    let s = started();
    const actor = hitokotoActor(hOf(s));
    const [x, y, z] = guessers(s);
    const noActor = offline(s, actor);
    expect(stalledBy(noActor)).toEqual([actor]);
    expect(hOf(send(noActor, x, { type: "skipOffline" })).turn).toBe(1);

    s = vote(vote(s, x, 0), y, 0);
    expect(stalledBy(offline(s, actor))).toEqual([]); // the acting is done
    const noGuesser = offline(s, z);
    expect(stalledBy(noGuesser)).toEqual([z]);
    expect(hOf(send(noGuesser, x, { type: "skipOffline" }))).toMatchObject({ turn: 0, revealed: true });
  });
});
