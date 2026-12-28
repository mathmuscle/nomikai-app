import { describe, expect, it } from "vitest";
import { GAMES } from "../src/games";
import { freshFirst, pickFresh } from "./fresh";
import { QUIZ_BANK } from "./party2";
import { ADDED_MAX, chosenPenalties, PENALTIES, PENALTY_LEAD_MS, penaltySeconds, PER_LOSER_PUSHUPS, TALK_PENALTIES } from "./penalties";
import { applyMessage, MAX_PLAYERS_BY_GAME, MIN_PLAYERS_BY_GAME, newRoom, publicView } from "./room";
import { LISTS, type ListName } from "./seen";
import { stepOf } from "./step";
import { allReady } from "./testing";
import type { ClientMessage, GameSpec, GameType, RoomState } from "./types";

const ctx = { now: 1000, rand: Math.random };
const send = (s: RoomState, id: string, msg: ClientMessage, now = ctx.now) => applyMessage(s, id, msg, { ...ctx, now });
const room = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`).reduce((s, id) => send(s, id, { type: "join", playerId: id, name: id }), newRoom("ABCD", 0));
const start = (s: RoomState, spec: GameSpec) => allReady(send(send(s, "p0", { type: "openSelect" }), "p0", { type: "selectGame", ...spec } as ClientMessage), ctx);
const abort = (s: RoomState) => send(s, "p0", { type: "abortGame" });
/** くじ引き with one ハズレ, drawn by everyone. */
function lose(s: RoomState, misses = 1): RoomState {
  s = start(s, { game: "kuji", config: { hits: 0, misses } });
  s.game!.participants.forEach((id, card) => (s = send(s, id, { type: "kujiPick", card } as ClientMessage)));
  expect(s.phase).toBe("result");
  return s;
}

describe("fresh", () => {
  it("puts what has not come up first, then the older half", () => {
    const got = freshFirst(["a", "b", "c", "d", "e", "f"], Math.random, [4, 0, 2, 1]);
    expect(got.slice(0, 2).sort()).toEqual(["d", "f"]);
    expect(got.slice(2, 4).sort()).toEqual(["a", "e"]);
    expect(got.slice(4).sort()).toEqual(["b", "c"]);
  });
  it("picks an old one only when everything has come up, and never a banned one", () => {
    for (let i = 0; i < 30; i++) {
      expect(pickFresh(["a", "b", "c"], Math.random, [0, 1])).toBe("c");
      expect(pickFresh(["a", "b", "c"], Math.random, [0, 1], (x) => x === "c")).toBe("a");
      expect(["b", "c"]).toContain(pickFresh(["a", "b", "c"], Math.random, [1, 2, 0]));
    }
  });
});

describe("topics that have come up in this room", () => {
  // What came up is remembered by its text, so of two alike the second would never count as used.
  // "words" may: えだまめ belongs to two genres, and used words are compared by text there.
  it.each(Object.entries(LISTS).filter(([name]) => name !== "words"))("%s has no text twice", (_, texts: readonly string[]) => {
    expect(texts.filter((t, i) => texts.indexOf(t) !== i)).toEqual([]);
  });

  it("asks every quiz question once before any comes again", () => {
    let s = room(2);
    const asked: string[] = [];
    let now = 1e6;
    for (let game = 0; game < QUIZ_BANK.length / 10; game++) {
      s = start(s, { game: "quiz", config: { mode: "solo", questions: 10 } });
      while (s.phase === "playing") {
        asked.push(s.game!.quiz!.questions[s.game!.quiz!.index].q);
        for (const id of ["p0", "p1"]) s = send(s, id, { type: "quizAnswer", choice: 0 }, (now += 60_000));
        s = send(s, "p0", { type: "quizNext" }, now);
      }
    }
    expect(asked).toHaveLength(QUIZ_BANK.length);
    expect(new Set(asked).size).toBe(QUIZ_BANK.length);
    // And it still works when all have been asked.
    expect(start(s, { game: "quiz", config: { mode: "solo", questions: 10 } }).phase).toBe("playing");
  });

  it("counts only the questions people saw when a game is stopped halfway", () => {
    let s = start(room(3), { game: "maru", config: {} });
    s = abort(s);
    expect(s.seen!.maru).toHaveLength(1);
  });

  const LIST_OF: [GameSpec, ListName][] = [
    [{ game: "wordwolf", config: { talkMinutes: 3 } }, "wolf"],
    [{ game: "ngword", config: { minutes: 5 } }, "ng"],
    [{ game: "survey", config: { questions: 3 } }, "survey"],
    [{ game: "unubore", config: {} }, "survey"],
    [{ game: "number", config: { minutes: 3 } }, "number"],
    [{ game: "kokon", config: { seconds: 8 } }, "kokon"],
    [{ game: "relay", config: { mode: "solo" } }, "kokon"],
    [{ game: "hitokoto", config: { mode: "solo", rounds: 1 } }, "hitokoto"],
    [{ game: "dotchi", config: { rounds: 1 } }, "dotchi"],
    [{ game: "dareno", config: { rounds: 1 } }, "dareno"],
    [{ game: "match", config: { mode: "solo", rounds: 3 } }, "match"],
    [{ game: "warai", config: { mode: "solo" } }, "warai"],
    [{ game: "king", config: {} }, "king"],
    [{ game: "banana", config: {} }, "banana"],
    [{ game: "approx", config: { mode: "solo", questions: 3 } }, "approx"],
    [{ game: "sugo", config: {} }, "sugo"],
    [{ game: "shiritori", config: { mode: "solo", minutes: 3 } }, "start"],
    [{ game: "moji2", config: { mode: "solo", n: 5 } }, "moji2"],
    [{ game: "taku2", config: { mode: "solo", n: 3 } }, "taku2"],
    [{ game: "gocha", config: { mode: "solo", n: 6 } }, "words"],
    [{ game: "ghost", config: { mode: "solo", n: 6 } }, "laws"],
  ];
  it.each(LIST_OF)("%o does not repeat", (spec, list) => {
    let s = room(4);
    let before = 0;
    for (let i = 0; i < 5; i++) {
      s = start(s, spec);
      const now = s.seen![list]!.length;
      if (i === 0) before = now;
      else expect(now).toBe(before * (i + 1));
      s = abort(s);
    }
    expect(before).toBeGreaterThan(0);
  });

  it.each(["gesture", "katakana"] as const)("%s remembers the words that were put up", (game) => {
    let s = start(room(3), { game, config: { mode: "solo", seconds: 60 } });
    s = send(s, game === "gesture" ? s.game!.gesture!.order[0] : s.game!.katakana!.order[0], { type: `${game}Start` } as ClientMessage);
    expect(s.seen![game]).toHaveLength(1);
  });

  it("is never sent to the phones, because it would give away the secret words", () => {
    const s = start(room(4), { game: "wordwolf", config: { talkMinutes: 3 } });
    expect(s.seen!.wolf).toHaveLength(1);
    expect(publicView(s, "p0").seen).toBeUndefined();
    expect(publicView(abort(s), "p0").seen).toBeUndefined();
  });
});

describe("罰ゲーム", () => {
  const use = (s: RoomState, texts: readonly string[], on: boolean, id = "p1") => send(s, id, { type: "usePenalties", texts: [...texts], on });
  const texts = (s: RoomState) => s.game!.result!.penalties.map((p) => p.text);

  it("is random every time, whatever has come up before", () => {
    const first = (s: RoomState) => {
      s.game = null;
      s.phase = "lobby";
      s = start(s, { game: "kuji", config: { hits: 0, misses: 1 } });
      s.game!.participants.forEach((id, card) => (s = applyMessage(s, id, { type: "kujiPick", card } as ClientMessage, { ...ctx, rand: () => 0 })));
      return s;
    };
    let s = first(room(3));
    expect(texts(s)).toEqual([PENALTIES[0]]);
    s = first(s);
    expect(texts(s)).toEqual([PENALTIES[0]]);
  });

  it("gives only the ones the room has chosen, 別のにする included", () => {
    const three = [PENALTIES[1], PENALTIES[4], "プランク30秒"];
    let s = use(use(room(3), PENALTIES, false), three, true, "p2");
    expect(chosenPenalties(s.settings)).toEqual(three);
    const got = new Set<string>();
    for (let i = 0; i < 40; i++) {
      s = lose(s, 2);
      texts(s).forEach((t) => got.add(t));
      const before = texts(s);
      s.game!.result!.penalties.forEach(({ playerId }) => (s = send(s, playerId, { type: "reroll" })));
      texts(s).forEach((t, k) => {
        expect(three).toContain(t);
        expect(t).not.toBe(before[k]);
      });
    }
    expect([...got].sort()).toEqual([...three].sort());
  });

  it("changes only the ones pressed, and ignores unknown ones", () => {
    let s = use(use(room(3), [PENALTIES[0]], false), [PENALTIES[2]], false, "p2");
    s = use(s, ["知らない罰ゲーム"], false);
    expect(s.settings.penaltyOff).toEqual([PENALTIES[0], PENALTIES[2]]);
    expect(chosenPenalties(use(s, [PENALTIES[0]], true).settings)).toHaveLength(PENALTIES.length - 1);
  });

  it("uses all of them while none is chosen", () => {
    const s = use(room(3), PENALTIES, false);
    expect(chosenPenalties(s.settings)).toEqual([]);
    expect(texts(lose(s))).toHaveLength(1);
  });

  it("with only one chosen, everyone gets it and it cannot be changed for another", () => {
    const s = lose(use(use(room(3), PENALTIES, false), [PER_LOSER_PUSHUPS], true), 2);
    expect(texts(s)).toEqual(Array(2).fill("腕立て伏せ10回（負けた人数×5回）"));
    expect(() => send(s, s.game!.result!.penalties[0].playerId, { type: "reroll" })).toThrow("ほかにありません");
    let r = start(use(use(room(3), PENALTIES, false), [PER_LOSER_PUSHUPS], true), { game: "roulette", config: {} });
    r = send(r, "p0", { type: "rouletteSpin", purpose: "罰ゲーム" });
    expect(r.game!.roulette!.spins[0].penalty!.text).toBe("腕立て伏せ5回（負けた人数×5回）");
  });

  it("keeps 体を動かす罰ゲーム out in a room that had switched them off before", () => {
    const s = room(3);
    s.settings.exercise = false;
    expect(chosenPenalties(s.settings)).toEqual(TALK_PENALTIES);
    const next = use(s, ["プランク30秒"], true);
    expect(chosenPenalties(next.settings)).toEqual([...TALK_PENALTIES, "プランク30秒"]);
  });

  it("can have ones people add, which come up like the others until removed", () => {
    const add = (s: RoomState, text: string, id = "p1") => send(s, id, { type: "addPenalty", text });
    let s = add(use(room(3), PENALTIES, false), "  変顔を  10秒 ");
    expect(s.settings.penaltyAdded).toEqual(["変顔を 10秒"]);
    s = lose(s);
    expect(texts(s)).toEqual(["変顔を 10秒"]);
    expect(penaltySeconds(s.game!.result!.penalties[0])).toBeNull();
    // Off, then typed again: back in, and not twice. The same for one in the app.
    s = add(use(s, ["変顔を 10秒"], false), "変顔を 10秒", "p2");
    s = add(s, PENALTIES[3]);
    expect(s.settings.penaltyAdded).toEqual(["変顔を 10秒"]);
    expect(chosenPenalties(s.settings)).toEqual([PENALTIES[3], "変顔を 10秒"]);
    s = send(use(s, ["変顔を 10秒"], false), "p0", { type: "removePenalty", text: "変顔を 10秒" });
    s = send(s, "p0", { type: "removePenalty", text: PENALTIES[3] }); // not an added one
    expect(chosenPenalties(s.settings)).toEqual([PENALTIES[3]]);
    expect(s.settings.penaltyOff).not.toContain("変顔を 10秒");
  });

  it("takes up to 20 added ones, 40 letters each, and none that is empty", () => {
    let s = room(2);
    expect(() => send(s, "p0", { type: "addPenalty", text: "  " })).toThrow("入力");
    for (let i = 0; i < ADDED_MAX; i++) s = send(s, "p0", { type: "addPenalty", text: `${i}`.padEnd(60, "あ") });
    expect(s.settings.penaltyAdded).toHaveLength(ADDED_MAX);
    expect(s.settings.penaltyAdded!.every((p) => p.length === 40)).toBe(true);
    expect(() => send(s, "p0", { type: "addPenalty", text: "もう1つ" })).toThrow("20個まで");
  });

  it("counts down only those with a time", () => {
    const timed = PENALTIES.filter((text) => penaltySeconds({ text, kind: "random" }) !== null);
    expect(timed.map((text) => penaltySeconds({ text, kind: "random" }))).toEqual([30, 30, 30, 20]);
    expect(penaltySeconds({ text: "10秒で一発ギャグ", kind: "custom" })).toBeNull();
  });

  it("starts the countdown once, whoever presses, and drops it with the 罰ゲーム", () => {
    let s = lose(room(3));
    const pen = s.game!.result!.penalties[0];
    const other = s.players.find((p) => p.id !== pen.playerId)!.id;
    const at = (x: RoomState) => x.game!.result!.penalties[0].timerAt;
    pen.text = "何かのモノマネ";
    expect(at(send(s, other, { type: "penaltyTimer", playerId: pen.playerId }))).toBeUndefined();
    pen.text = "プランク30秒";
    s = send(s, other, { type: "penaltyTimer", playerId: pen.playerId }, 5_000);
    expect(at(s)).toBe(5_000 + PENALTY_LEAD_MS);
    expect(at(send(s, pen.playerId, { type: "penaltyTimer", playerId: pen.playerId }, 20_000))).toBe(at(s));
    expect(at(send(s, pen.playerId, { type: "penaltyTimer", playerId: pen.playerId }, 60_000))).toBe(60_000 + PENALTY_LEAD_MS);
    expect(at(send(s, pen.playerId, { type: "penaltyDrink" }))).toBeUndefined();
  });
});

describe("次はこれ？", () => {
  it.each(GAMES.filter((g) => g.available).map((g) => g.id as GameType))("%s goes straight from a result to its rules", (game) => {
    for (const n of [Math.max(2, MIN_PLAYERS_BY_GAME[game]), Math.min(8, MAX_PLAYERS_BY_GAME[game] ?? 12)]) {
      const s = send(lose(room(n)), "p0", { type: "quickGame", game });
      expect(s.phase).toBe("ready");
      expect(s.pendingGame!.game).toBe(game);
      expect(allReady(s, ctx).phase).toBe("playing");
    }
  });

  it("two people pressing different ones at once: the first counts", () => {
    const s = lose(room(3));
    const at = stepOf(s);
    const first = applyMessage(s, "p0", { type: "quickGame", game: "bomb", at }, ctx);
    const second = applyMessage(first, "p1", { type: "quickGame", game: "slot", at }, ctx);
    expect(second.pendingGame!.game).toBe("bomb");
  });

  it("people whose phones are offline sit it out", () => {
    const s = lose(room(4));
    s.players[3].connected = false;
    expect(send(s, "p0", { type: "quickGame", game: "bomb" }).ready!.participants).toEqual(["p0", "p1", "p2"]);
  });
});
