import { describe, expect, it } from "vitest";
import { changeLadder, ladderHint, ladderLast, ladderLetters, ladderStep, ladderWord, LADDER_LEAD_MS, LADDER_SOLO_MS, LADDER_TEAM_MS, nextLadder, putLetter, revealLadder, startLadder, tickLadder, undoLadder, viewLadder } from "./ladder";
import { LADDER_SOLO, LADDER_TEAM, LADDER_WORDS } from "./ladderWords";
import type { LadderState } from "./types";

const all = () => true;
const T = 1_000_000;
const solo = () => startLadder({ mode: "solo", questions: 3 }, ["a", "b"], null, T, Math.random);
const TEAMS = { a: "A", b: "A", c: "B", d: "B" } as const;
const team = () => startLadder({ mode: "team", questions: 3 }, ["a", "c", "b", "d"], { ...TEAMS }, T, Math.random);
const at = T + LADDER_LEAD_MS + 1_000;

/** Makes the next right change, by whichever of `ids` can. */
function step(l: LadderState, ids: string[], key: string, now = at) {
  const { goal, letters } = l.puzzles[l.index];
  const from = ladderWord(l, key);
  const next = ladderStep(from, goal, letters)!;
  const place = [0, 1, 2].find((i) => next[i] !== from[i])!;
  const id = ids.find((x) => ladderLetters(l, x, all).includes(next[place]))!;
  changeLadder(l, id, { from, place, letter: next[place] }, now, all);
}

describe("1文字チェンジの問題", () => {
  it.each([["個人戦", LADDER_SOLO, 2, 3, 8], ["チーム戦", LADDER_TEAM, 4, 5, 12]] as const)("%s: 途中はぜんぶ実在の言葉で、手数は決めた範囲", (_n, list, min, max, letters) => {
    expect(new Set(list.map(([p]) => p)).size).toBe(list.length);
    for (const [path, choices] of list) {
      const words = path.split(" ");
      expect(new Set(choices).size, path).toBe(letters);
      expect(words.length - 1).toBeGreaterThanOrEqual(min);
      expect(words.length - 1).toBeLessThanOrEqual(max);
      words.forEach((w, i) => {
        expect(LADDER_WORDS.has(w), w).toBe(true);
        if (i === 0) return;
        const changed = [0, 1, 2].filter((k) => w[k] !== words[i - 1][k]);
        expect(changed, path).toHaveLength(1);
        expect(choices, path).toContain(w[changed[0]]);
      });
      // No shorter way with these letters.
      let n = 0;
      for (let w = words[0]; w !== words[words.length - 1]; n++) w = ladderStep(w, words[words.length - 1], [...choices])!;
      expect(n, path).toBe(words.length - 1);
    }
  });

  it("よく使う言葉が辞書に入っている", () => {
    for (const w of ["くるま", "くるみ", "くすみ", "かすみ", "おもち", "たべる", "あおい", "はしる"]) expect(LADDER_WORDS.has(w), w).toBe(true);
    expect(LADDER_WORDS.has("くるぬ")).toBe(false);
  });
});

describe("1文字チェンジ 個人戦", () => {
  it("着いた順に1点ずつ減り、着けなかった人は0点", () => {
    const l = startLadder({ mode: "solo", questions: 3 }, ["a", "b", "c", "d"], null, T, Math.random);
    ["c", "a", "d"].forEach((id, i) => {
      while (l.doneAt[id] === undefined) step(l, [id], id, at + i * 1_000);
    });
    revealLadder(l);
    expect(l.scores).toEqual({ a: 3, b: 0, c: 4, d: 2 });
  });

  it("2人なら2点と1点。答えを2回出しても点は増えない", () => {
    const l = solo();
    while (l.doneAt.b === undefined) step(l, ["b"], "b", at);
    while (l.doneAt.a === undefined) step(l, ["a"], "a", at + 5_000);
    revealLadder(l);
    expect(l.scores).toEqual({ a: 1, b: 2 });
    revealLadder(l);
    expect(l.scores).toEqual({ a: 1, b: 2 });
  });

  it("ない言葉には変えられず、1つ戻せる。前の言葉に戻すとその後が消える", () => {
    const l = solo();
    l.puzzles[0] = { start: "くるま", goal: "かすみ", path: ["くるま", "くるみ", "くすみ", "かすみ"], letters: [..."みすかぬま"] };
    l.trails.a = ["くるま"];
    const go = (from: string, place: number, letter: string, now = at) => changeLadder(l, "a", { from, place, letter }, now, all);
    go("くるま", 2, "み", T); // still counting down
    expect(l.trails.a).toEqual(["くるま"]);
    go("くるま", 2, "ぬ");
    expect(l.misses.a).toEqual({ word: "くるぬ", by: "a", count: 1 });
    go("くるま", 2, "ん"); // not one of the letters
    go("くるま", 2, "み");
    go("くるま", 1, "す"); // meant for the word before
    expect(l.trails.a).toEqual(["くるま", "くるみ"]);
    go("くるみ", 1, "す");
    undoLadder(l, "a", "くすみ");
    expect(l.trails.a).toEqual(["くるま", "くるみ"]);
    go("くるみ", 2, "ま");
    expect(l.trails.a).toEqual(["くるま"]);
    undoLadder(l, "a", "くるま");
    expect(l.trails.a).toEqual(["くるま"]);
  });

  it("半分の時間でヒント、時間切れで答え。答えとほかの人の言葉はそれまで見えない", () => {
    const l = solo();
    step(l, ["b"], "b");
    const p = l.puzzles[0];
    const seen = () => viewLadder(l, "a");
    expect(seen().puzzles[0].path.join("")).toBe("");
    expect(seen().puzzles[1].goal).toBe("");
    expect(seen().trails.b).toEqual(["", ""]);
    tickLadder(l, l.hintAt);
    expect(seen().puzzles[0].path.filter(Boolean)).toEqual([ladderHint(p)]);
    expect([p.start, p.goal]).not.toContain(ladderHint(p));
    tickLadder(l, T + LADDER_LEAD_MS + LADDER_SOLO_MS);
    expect(l.revealed).toBe(true);
    expect(seen().puzzles[0].path).toEqual(p.path);
    expect(l.scores).toEqual({ a: 0, b: 0 });
  });
});

describe("1文字チェンジ チーム戦", () => {
  it("文字はチーム内で分かれ、持っている人だけが使える。切れた人の文字は仲間が使える", () => {
    const l = team();
    const letters = l.puzzles[0].letters;
    const mine = ladderLetters(l, "a", all);
    expect([...mine, ...ladderLetters(l, "b", all)].sort()).toEqual([...letters].sort());
    expect(ladderLetters(l, "a", (id) => id !== "b")).toEqual(letters);
    const other = letters.find((c) => !mine.includes(c))!;
    const from = ladderWord(l, "A");
    changeLadder(l, "a", { from, place: 0, letter: other }, at, all);
    expect(l.trails.A).toEqual([from]);
    expect(l.misses.A).toBeUndefined();
  });

  it("先に着いたチームに1点。追いつけなくなったら終わり", () => {
    const l = team();
    for (const n of [1, 2]) {
      const now = l.askAt + 1_000;
      while (l.doneAt.A === undefined) step(l, ["a", "b"], "A", now);
      revealLadder(l);
      expect(l.scores).toEqual({ A: n, B: 0 });
      expect(ladderLast(l)).toBe(n === 2);
      if (n === 1) nextLadder(l, now);
    }
  });

  it("2分で時間切れ。どちらにも点は入らない", () => {
    const l = team();
    tickLadder(l, T + LADDER_LEAD_MS + LADDER_TEAM_MS);
    expect(l.revealed).toBe(true);
    expect(l.scores).toEqual({ A: 0, B: 0 });
  });

  it("人数が文字より多くても、全員に文字がある", () => {
    const ids = Array.from({ length: 14 }, (_, i) => `p${i}`);
    const l = startLadder({ mode: "team", questions: 3 }, [...ids, "z"], { ...Object.fromEntries(ids.map((id) => [id, "A" as const])), z: "B" }, T, Math.random);
    for (const id of [...ids, "z"]) expect(ladderLetters(l, id, all).length).toBeGreaterThan(0);
  });
});

it("putLetter", () => expect(putLetter("くるま", 1, "ろ")).toBe("くろま"));
