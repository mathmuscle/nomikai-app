import { describe, expect, it } from "vitest";
import { applyMessage, newRoom, publicView } from "./room";
import { allReady, allReadyToEnd } from "./testing";
import { bombTurn, startWolf, tallyWolf, WOLF_GROUPS } from "./party";
import { toHiragana } from "./shiritori";
import type { ClientMessage, GameSpec, RoomState } from "./types";

const ctx = { now: 1000, rand: () => 0.5 };
const send = (s: RoomState, id: string, msg: ClientMessage) => applyMessage(s, id, msg, ctx);

function started(names: string[], spec: GameSpec): RoomState {
  let s = newRoom("ABCD", 0);
  for (const n of names) s = send(s, n, { type: "join", playerId: n, name: n });
  s = send(s, names[0], { type: "openEntry", sameGame: false });
  s = send(s, names[0], { type: "toSelect" });
  return allReadyToEnd(send(s, names[0], { type: "selectGame", ...spec }), ctx);
}

describe("ドキドキ爆弾", () => {
  it("takes turns and the player who opens the bomb loses", () => {
    let s = started(["a", "b", "c"], { game: "bomb", config: { tiles: 12 } });
    const bomb = s.game!.bomb!.bomb!;
    expect(publicView(s, "a").game!.bomb!.bomb).toBeNull();
    const first = bombTurn(s.game!.bomb!);
    const other = ["a", "b", "c"].find((x) => x !== first)!;
    expect(() => send(s, other, { type: "bombOpen", tile: 0 })).toThrow("番ではありません");
    const safe = bomb === 0 ? 1 : 0;
    s = send(s, first, { type: "bombOpen", tile: safe });
    expect(() => send(s, bombTurn(s.game!.bomb!), { type: "bombOpen", tile: safe })).toThrow("選べません");
    const second = bombTurn(s.game!.bomb!);
    s = send(s, second, { type: "bombOpen", tile: bomb });
    expect(s.phase).toBe("result");
    expect(s.game!.result!.losers).toEqual([second]);
    expect(s.game!.result!.winners).toHaveLength(2);
    expect(s.game!.result!.penalties).toHaveLength(1);
    expect(publicView(s, "a").game!.bomb!.bomb).toBe(bomb);
  });
});

describe("ワードウルフ", () => {
  const names = ["a", "b", "c", "d"];

  it("shows each phone only its own word", () => {
    const s = started(names, { game: "wordwolf", config: { talkMinutes: 2 } });
    const w = s.game!.wordwolf!;
    expect(w.wolves).toHaveLength(1);
    expect(w.talkEndsAt).toBe(1000 + 2 * 60_000);
    const v = publicView(s, "a").game!.wordwolf!;
    expect(v.words.a).toBe(w.words.a);
    expect(v.words.b).toBeNull();
    expect(v.wolves).toEqual([]);
    expect(v.majorityWord).toBeNull();
  });

  it("every topic can be typed in kana, and no pair is listed twice", () => {
    const pairs: string[] = [];
    for (const g of WOLF_GROUPS) {
      for (const w of g) expect(toHiragana(w), w).not.toBeNull();
      g.forEach((x, i) => g.slice(i + 1).forEach((y) => pairs.push([x, y].sort().join("/"))));
    }
    expect(new Set(pairs).size).toBe(pairs.length);
    expect(pairs).toContain(["いぬ", "ねこ"].sort().join("/"));
    expect(pairs).toContain(["けっこんしき", "めんせつ"].sort().join("/"));
    expect(pairs).toHaveLength(120);
  });

  it("deals two different words from one group, in every combination", () => {
    const pairs = new Set<string>();
    for (let i = 0; i < 20_000; i++) {
      const w = startWolf({ talkMinutes: 3 }, ["a", "b", "c"], 0, Math.random);
      expect(w.majorityWord).not.toBe(w.minorityWord);
      expect(WOLF_GROUPS.some((g) => g.includes(w.majorityWord!) && g.includes(w.minorityWord!))).toBe(true);
      pairs.add(`${w.majorityWord}/${w.minorityWord}`);
    }
    expect(pairs.size).toBe(120 * 2);
  });

  it("has two wolves with seven or more players", () => {
    const s = started(["a", "b", "c", "d", "e", "f", "g"], { game: "wordwolf", config: { talkMinutes: 3 } });
    expect(s.game!.wordwolf!.wolves).toHaveLength(2);
  });

  it("with three topics, two wolves have a word each and everyone else shares one", () => {
    const trios = WOLF_GROUPS.filter((g) => g.length === 3).length;
    let seen: number[] = [];
    for (let i = 0; i < trios; i++) {
      const w = startWolf({ talkMinutes: 3, topics: 3 }, names, 0, Math.random, seen);
      expect(w.wolves).toHaveLength(2);
      const [x, y] = w.wolves.map((id) => w.words[id]);
      expect(new Set([x, y, w.majorityWord]).size).toBe(3);
      expect(names.filter((id) => w.words[id] === w.majorityWord)).toHaveLength(2);
      const at = WOLF_GROUPS.findIndex((g) => g.length === 3 && [x, y, w.majorityWord].every((t) => g.includes(t!)));
      expect(at).toBeGreaterThanOrEqual(0);
      expect(seen).not.toContain(at); // every trio comes up before one repeats
      seen = [...seen, at];
    }
  });

  it("with three topics, keeps the setting, hides the words, and either wolf can turn it around", () => {
    let s = started(names, { game: "wordwolf", config: { talkMinutes: 3, topics: 3 } });
    const w = s.game!.wordwolf!;
    expect(w.config.topics).toBe(3);
    const [first, second] = w.wolves;
    const v = publicView(s, first).game!.wordwolf!;
    expect(Object.values(v.words).filter((x) => x !== null)).toEqual([w.words[first]]);
    expect(v.wolves).toEqual([]);
    s = send(s, "a", { type: "wolfStartVote" });
    for (const id of names) s = send(s, id, { type: "wolfVote", target: id === first ? second : first });
    expect(s.game!.wordwolf!.stage).toBe("guess");
    s = send(s, second, { type: "wolfGuess", word: w.majorityWord! });
    expect(s.game!.result!.winners.sort()).toEqual([first, second].sort());
    expect(publicView(s, "a").game!.wordwolf!.words).toEqual(w.words);
  });

  it("three topics need four players", () => {
    expect(() => started(["a", "b", "c"], { game: "wordwolf", config: { talkMinutes: 3, topics: 3 } })).toThrow("4人以上");
  });

  it("citizens win when they catch the wolf and the guess is wrong", () => {
    let s = started(names, { game: "wordwolf", config: { talkMinutes: 3 } });
    const wolf = s.game!.wordwolf!.wolves[0];
    s = send(s, "a", { type: "wolfStartVote" });
    for (const id of names) {
      const target = id === wolf ? names.find((x) => x !== wolf)! : wolf;
      s = send(s, id, { type: "wolfVote", target });
    }
    expect(s.game!.wordwolf!.stage).toBe("guess");
    expect(publicView(s, "a").game!.wordwolf!.wolves).toEqual([wolf]);
    const notWolf = names.find((x) => x !== wolf)!;
    expect(() => send(s, notWolf, { type: "wolfGuess", word: "x" })).toThrow("ウルフだけ");
    s = send(s, wolf, { type: "wolfGuess", word: "ちがうもの" });
    expect(s.phase).toBe("result");
    expect(s.game!.result!.losers).toEqual([wolf]);
    expect(s.game!.result!.winners).toHaveLength(3);
  });

  it("a caught wolf who guesses the citizens' word wins (katakana accepted)", () => {
    let s = started(names, { game: "wordwolf", config: { talkMinutes: 3 } });
    const w = s.game!.wordwolf!;
    const wolf = w.wolves[0];
    s = send(s, "a", { type: "wolfStartVote" });
    for (const id of names) s = send(s, id, { type: "wolfVote", target: id === wolf ? names.find((x) => x !== wolf)! : wolf });
    const kata = w.majorityWord!.replace(/[\u3041-\u3096]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));
    s = send(s, wolf, { type: "wolfGuess", word: kata });
    expect(s.game!.result!.winners).toEqual([wolf]);
  });

  it("a tied vote lets the wolf escape", () => {
    expect(tallyWolf({ a: "b", b: "a" })).toBeNull();
    expect(tallyWolf({ a: "b", b: "a", c: "b" })).toBe("b");
    let s = started(names, { game: "wordwolf", config: { talkMinutes: 3 } });
    const wolf = s.game!.wordwolf!.wolves[0];
    s = send(s, "a", { type: "wolfStartVote" });
    s = send(s, "a", { type: "wolfVote", target: "b" });
    s = send(s, "b", { type: "wolfVote", target: "a" });
    expect(publicView(s, "a").game!.wordwolf!.votes).toEqual({ a: "b", b: "" });
    s = send(s, "a", { type: "closeRound" }); // close voting with a tie
    expect(s.phase).toBe("result");
    expect(s.game!.result!.winners).toEqual([wolf]);
  });

  it("can't vote for yourself", () => {
    let s = started(names, { game: "wordwolf", config: { talkMinutes: 3 } });
    s = send(s, "a", { type: "wolfStartVote" });
    expect(() => send(s, "a", { type: "wolfVote", target: "a" })).toThrow();
  });
});

describe("NGワード", () => {
  it("hides your own word, and ends when one player is left", () => {
    let s = started(["a", "b", "c"], { game: "ngword", config: { minutes: 5 } });
    const n = s.game!.ngword!;
    expect(new Set(Object.values(n.words)).size).toBe(3);
    const v = publicView(s, "a").game!.ngword!;
    expect(v.words.a).toBeNull();
    expect(v.words.b).toBe(n.words.b);
    s = send(s, "a", { type: "ngOut", target: "b" });
    s = send(s, "c", { type: "ngUndo", target: "b" });
    expect(s.game!.ngword!.out).toHaveLength(0);
    s = send(s, "a", { type: "ngOut", target: "b" });
    s = send(s, "a", { type: "ngOut", target: "c" });
    expect(s.phase).toBe("result");
    expect(s.game!.result!.winners).toEqual(["a"]);
    expect(s.game!.result!.losers).toEqual(["b", "c"]);
    expect(publicView(s, "a").game!.ngword!.words.a).toBe(n.words.a);
  });

  it("time up: survivors win", () => {
    let s = started(["a", "b", "c"], { game: "ngword", config: { minutes: 10 } });
    s = send(s, "a", { type: "ngOut", target: "b" });
    s = send(s, "a", { type: "closeRound" });
    expect(s.game!.result!.winners).toEqual(["a", "c"]);
    expect(s.game!.result!.losers).toEqual(["b"]);
  });
});

describe("匿名アンケート", () => {
  it("keeps votes anonymous, reveals counts, and has no winners", () => {
    let s = started(["a", "b", "c"], { game: "survey", config: { questions: 3 } });
    const v0 = s.game!.survey!;
    expect(v0.questions).toHaveLength(3);
    s = send(s, "a", { type: "surveyVote", target: "b" });
    s = send(s, "b", { type: "surveyVote", target: "b" });
    expect(publicView(s, "c").game!.survey!.votes).toEqual({ a: "", b: "" });
    s = send(s, "c", { type: "surveyVote", target: "a" });
    expect(s.game!.survey!.revealed).toBe(true);
    expect(s.game!.survey!.history[0].counts).toEqual({ b: 2, a: 1 });
    expect(() => send(s, "a", { type: "surveyVote", target: "c" })).toThrow("締め切り");
    s = send(s, "a", { type: "surveyNext" }); // question 2
    s = send(s, "a", { type: "surveyNext" }); // close early
    s = send(s, "a", { type: "surveyNext" }); // question 3
    s = send(s, "a", { type: "surveyNext" }); // close
    s = send(s, "a", { type: "surveyNext" }); // finish
    expect(s.phase).toBe("result");
    expect(s.game!.survey!.history).toHaveLength(3);
    expect(s.game!.result!.winners).toEqual([]);
    expect(s.game!.result!.penalties).toEqual([]);
    expect(s.stats.a.played).toBe(1);
    // Votes stay anonymous in the result too.
    expect(Object.values(publicView(s, "a").game!.survey!.votes).every((t) => t === "")).toBe(true);
  });

  it("needs three players and can be replayed with the same settings", () => {
    let s = newRoom("ABCD", 0);
    for (const n of ["a", "b"]) s = send(s, n, { type: "join", playerId: n, name: n });
    s = send(s, "a", { type: "openEntry", sameGame: false });
    s = send(s, "a", { type: "toSelect" });
    expect(() => send(s, "a", { type: "selectGame", game: "survey", config: { questions: 3 } })).toThrow("3人以上");

    s = started(["a", "b", "c"], { game: "survey", config: { questions: 5 } });
    s = send(s, "a", { type: "closeRound" });
    s = send(s, "a", { type: "openEntry", sameGame: true });
    expect(s.pendingGame).toEqual({ game: "survey", config: { questions: 5 } });
    s = allReady(send(s, "a", { type: "startGame" }), ctx);
    expect(s.game!.survey!.questions).toHaveLength(5);
  });
});
