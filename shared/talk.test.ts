import { describe, expect, it } from "vitest";
import { startDareno } from "./dareno";
import { dotchiStar, startDotchi } from "./dotchi";
import { stalledBy } from "./offline";
import { applyMessage, newRoom, publicView } from "./room";
import { stepOf } from "./step";
import { allReady } from "./testing";
import type { ClientMessage, RoomState } from "./types";

const ctx = { now: 1000, rand: () => 0.5 };
const send = (s: RoomState, id: string, msg: ClientMessage) => applyMessage(s, id, msg, ctx);
const ids = ["a", "b", "c", "d"];
const offline = (s: RoomState, ...gone: string[]): RoomState => ({ ...s, players: s.players.map((p) => ({ ...p, connected: !gone.includes(p.id) })) });

function started(game: "dotchi" | "dareno", rounds = 1): RoomState {
  let s = newRoom("ABCD", 0);
  for (const n of ids) s = send(s, n, { type: "join", playerId: n, name: n });
  s = send(s, "a", { type: "openEntry", sameGame: false });
  s = send(s, "a", { type: "toSelect" });
  return allReady(send(s, "a", { type: "selectGame", game, config: { rounds } }), ctx);
}

describe("あの人はどっち？", () => {
  const dOf = (s: RoomState) => s.game!.dotchi!;
  const pick = (s: RoomState, id: string, choice: number) => send(s, id, { type: "dotchiPick", no: dOf(s).at, choice });
  const others = (s: RoomState) => ids.filter((id) => id !== dotchiStar(dOf(s)));

  it("has a different question for every turn, even if everyone swaps, in the largest game", () => {
    const d = startDotchi({ rounds: 3 }, Array.from({ length: 12 }, (_, i) => String(i)), Math.random);
    expect(new Set(d.questions).size).toBe(72);
  });

  it("gives a point to those who guessed the star's answer, and hides every choice until then", () => {
    let s = started("dotchi");
    const star = dotchiStar(dOf(s));
    const [x, y, z] = others(s);
    s = pick(s, star, 1);
    s = pick(s, x, 0);
    s = pick(s, x, 1);
    s = pick(s, y, 0);
    expect(dOf(publicView(s, x)).picks).toEqual({ [star]: -1, [x]: 1, [y]: -1 });
    expect(dOf(publicView(s, null)).questions).toHaveLength(1);
    s = pick(s, z, 1);
    expect(dOf(s)).toMatchObject({ revealed: true, scores: { [star]: 0, [x]: 1, [y]: 0, [z]: 1 } });
    expect(dOf(pick(s, y, 1)).scores[y]).toBe(0);
  });

  it("lets only the star change the question, once, and drops guesses about the old one", () => {
    let s = started("dotchi");
    const star = dotchiStar(dOf(s));
    const [x] = others(s);
    s = pick(s, x, 0);
    expect(() => send(s, x, { type: "dotchiSwap", no: 0 })).toThrow("主役だけ");
    s = send(s, star, { type: "dotchiSwap", no: 0 });
    expect(dOf(s)).toMatchObject({ at: 1, turn: 0, picks: {} });
    // A guess that was on its way when the question changed.
    expect(dOf(send(s, x, { type: "dotchiPick", no: 0, choice: 1 })).picks).toEqual({});
    expect(dOf(send(s, star, { type: "dotchiSwap", no: 1 })).at).toBe(1);
  });

  it("everyone is the star once per round, then the best guesser wins", () => {
    let s = started("dotchi", 2);
    const stars: string[] = [];
    while (s.phase === "playing") {
      const star = dotchiStar(dOf(s));
      stars.push(star);
      for (const id of ids) s = pick(s, id, id === star || id === "a" ? 1 : 0);
      s = send(s, "b", { type: "dotchiNext" });
    }
    for (const id of ids) expect(stars.filter((x) => x === id)).toHaveLength(2);
    expect(s.game!.result).toMatchObject({ winners: ["a"], losers: ["b", "c", "d"] });
  });

  it("closing or going on without offline phones never reveals before the star has answered", () => {
    let s = started("dotchi");
    const star = dotchiStar(dOf(s));
    const [x, y, z] = others(s);
    s = pick(s, x, 0);
    expect(dOf(send(s, x, { type: "closeRound" }))).toMatchObject({ turn: 1, revealed: false, history: [] });
    expect(stalledBy(offline(s, y, z))).toEqual([]);
    expect(stalledBy(offline(s, star))).toEqual([star]);
    expect(dOf(send(offline(s, star), x, { type: "skipOffline" })).turn).toBe(1);
    s = pick(s, star, 0);
    expect(stalledBy(offline(s, y, z)).sort()).toEqual([y, z].sort());
    expect(dOf(send(offline(s, y, z), x, { type: "skipOffline" }))).toMatchObject({ revealed: true, scores: { [x]: 1 } });
  });
});

describe("これ誰の話？", () => {
  const dOf = (s: RoomState) => s.game!.dareno!;
  const write = (s: RoomState, id: string, text: string) => send(s, id, { type: "darenoAnswer", no: dOf(s).at, text });
  const pick = (s: RoomState, id: string, who: string) => send(s, id, { type: "darenoPick", no: dOf(s).at, index: dOf(s).index, who });
  const next = (s: RoomState) => send(s, "a", { type: "darenoNext" });
  const written = (rounds = 1) => ids.reduce((s, id) => write(s, id, `${id}の話`), started("dareno", rounds));
  /** Everyone chooses: `right` get it, the rest choose someone else. */
  const guess = (s: RoomState, right: string[]) => {
    const [author] = dOf(s).items[dOf(s).index].authors;
    return ids.reduce((r, id) => pick(r, id, right.includes(id) && id !== author ? author : dOf(s).left.find((p) => p !== id && p !== author) ?? author), s);
  };

  it("starts guessing when everyone has written, and keeps who wrote what off the other phones", () => {
    let s = started("dareno", 2);
    s = write(s, "a", "  ひみつ  ");
    expect(dOf(publicView(s, "b")).answers).toEqual({ a: "" });
    expect(dOf(publicView(s, "b")).topics).toHaveLength(1);
    for (const id of ["b", "c", "d"]) s = write(s, id, `${id}の話`);
    expect(dOf(s).stage).toBe("guess");
    const [author] = dOf(s).items[0].authors;
    const other = ids.find((id) => id !== author)!;
    s = pick(s, author, other);
    const seen = dOf(publicView(s, other));
    expect(seen.items[0].authors).toEqual([]);
    expect(seen.items.slice(1).every((i) => i.text === "" && i.authors.length === 0)).toBe(true);
    expect(seen.answers[author]).toBe("");
    expect(seen.picks).toEqual({ [author]: "" });
    expect(seen.left).toEqual(ids);
    expect(dOf(publicView(s, author)).items[0].authors).toEqual([author]);
  });

  it("gives a point for each right guess, or one to the writer when nobody gets it; the last answer opens by itself", () => {
    let s = written();
    const authors = dOf(s).items.map((i) => i.authors[0]);
    const x = authors[1];
    s = guess(s, [x]);
    expect(dOf(s)).toMatchObject({ revealed: true, scores: { [x]: 1, [authors[0]]: 0 } });
    s = next(s);
    expect(dOf(s).left).not.toContain(authors[0]);
    // Those who are left know it isn't them, so someone always has only one name to choose; the rest get it wrong.
    s = pick(pick(s, authors[0], authors[2]), authors[1], authors[2]);
    s = pick(pick(s, authors[2], authors[3]), authors[3], authors[2]);
    expect(dOf(s).scores).toEqual({ [authors[0]]: 0, [authors[1]]: 2, [authors[2]]: 0, [authors[3]]: 0 });
    s = next(s);
    s = send(s, authors[0], { type: "closeRound" });
    // Closed without a guess: nobody was fooled either.
    expect(dOf(s).scores[authors[2]]).toBe(0);
    s = next(s);
    expect(dOf(s)).toMatchObject({ index: 3, revealed: true });
    expect(dOf(s).history.at(-1)!.right).toBeNull();
    s = next(s);
    expect(s.phase).toBe("result");
    expect(s.game!.result!.winners).toEqual([x]);
  });

  it("puts two people who wrote the same into one answer, and either name is right", () => {
    let s = started("dareno");
    for (const [id, text] of [["a", "カレー！"], ["b", "ｶﾚｰ"], ["c", "すし"], ["d", "そば"]]) s = write(s, id, text);
    expect(dOf(s).items).toHaveLength(3);
    while (!dOf(s).items[dOf(s).index].authors.includes("a")) s = next(send(s, "a", { type: "closeRound" }));
    if (!dOf(s).revealed) {
      const before = dOf(s).scores;
      s = send(pick(pick(s, "c", "a"), "d", "b"), "c", { type: "closeRound" });
      expect(dOf(s).scores).toEqual({ ...before, c: before.c + 1, d: before.d + 1 });
    }
  });

  it("changes the topic once, only before anyone has answered", () => {
    let s = started("dareno");
    s = send(s, "b", { type: "darenoSwap", no: 0 });
    expect(dOf(s).at).toBe(1);
    expect(dOf(send(s, "b", { type: "darenoSwap", no: 1 })).at).toBe(1);
    expect(() => send(s, "a", { type: "darenoAnswer", no: 0, text: "前のお題" })).toThrow();
    const t = write(started("dareno"), "a", "x");
    expect(dOf(send(t, "b", { type: "darenoSwap", no: 0 })).at).toBe(0);
  });

  it("waits for someone rewriting, and keeps the old answer when they change their mind", () => {
    let s = write(started("dareno"), "a", "前の答え");
    s = send(s, "a", { type: "darenoEdit", on: true });
    for (const id of ["b", "c", "d"]) s = write(s, id, id);
    expect(dOf(s).stage).toBe("write");
    expect(() => send(s, "b", { type: "closeRound" })).toThrow("書き直している");
    s = send(s, "a", { type: "darenoEdit", on: false });
    expect(dOf(s).stage).toBe("guess");
    expect(dOf(s).items.map((i) => i.text)).toContain("前の答え");
  });

  it("goes on without offline phones, and passes over a topic nobody answered", () => {
    let s = write(started("dareno", 2), "a", "x");
    s = write(s, "b", "y");
    const away = offline(s, "c", "d");
    expect(stalledBy(away)).toEqual(["c", "d"]);
    s = send(away, "a", { type: "skipOffline" });
    expect(dOf(s)).toMatchObject({ stage: "guess", left: ["a", "b"] });
    expect(dOf(send(started("dareno", 2), "a", { type: "closeRound" }))).toMatchObject({ round: 1, stage: "write" });
    expect(send(started("dareno", 1), "a", { type: "closeRound" }).phase).toBe("result");
  });

  it("phones and server name the same step, and nothing but the first topic is dealt twice", () => {
    const s = written(2);
    for (const id of ids) expect(stepOf(publicView(s, id))).toBe(stepOf(s));
    expect(new Set(startDareno({ rounds: 3 }, ids, Math.random).topics).size).toBe(6);
  });
});
