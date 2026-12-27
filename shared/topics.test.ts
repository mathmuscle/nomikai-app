import { describe, expect, it } from "vitest";
import { HITOKOTO_FEELINGS, HITOKOTO_PHRASES } from "./hitokotoTopics";
import { DARENO_TOPICS, DOTCHI_QUESTIONS } from "./talkTopics";
import { NG_WORDS, SURVEY_QUESTIONS } from "./party";
import { GESTURE_TOPICS, KOKON_TOPICS } from "./party2";
import { KATAKANA_TOPICS } from "./katakana";
import { WARAI_LINES } from "./party4";
import { BANANA_WORDS, KING_COMMANDS } from "./party5";
import { SUGO_TASKS } from "./party7";
import { lastSound, START_WORDS } from "./shiritori";

describe("お題", () => {
  it.each([
    ["匿名アンケート", SURVEY_QUESTIONS, 140],
    ["NGワード", NG_WORDS, 150],
    ["古今東西", KOKON_TOPICS, 130],
    ["ジェスチャー", GESTURE_TOPICS, 190],
    ["カタカナ禁止説明", KATAKANA_TOPICS, 200],
    ["ひとこと演技当て（一言）", HITOKOTO_PHRASES, 101],
    ["ひとこと演技当て（気持ち）", HITOKOTO_FEELINGS.flat(), 101],
    ["あの人はどっち？", DOTCHI_QUESTIONS.map((q) => q.join("/")), 101],
    ["これ誰の話？", DARENO_TOPICS, 101],
    ["笑ったら負け", WARAI_LINES, 101],
    ["マジカルバナナ", BANANA_WORDS, 130],
    ["王様ゲーム", KING_COMMANDS, 101],
    ["すごろく", SUGO_TASKS, 101],
    ["絵しりとり", START_WORDS, 101],
  ])("%s: enough topics, none twice", (_, topics: readonly string[], min) => {
    expect(topics.length).toBeGreaterThanOrEqual(min);
    expect(new Set(topics).size).toBe(topics.length);
  });

  it("each fits its game", () => {
    for (const w of KATAKANA_TOPICS) expect(w).toMatch(/^[ァ-ヶー]+$/);
    for (const q of SURVEY_QUESTIONS) expect(q).toMatch(/^この中で一番.+のは？$/);
    // Each number is filled in once, so a command may use {a} and {b} only once each.
    for (const c of KING_COMMANDS) {
      expect(c.split("{a}").length).toBe(2);
      expect(c.split("{b}").length).toBeLessThanOrEqual(2);
    }
    for (const w of START_WORDS) expect(["ん", null]).not.toContain(lastSound(w));
  });
});
