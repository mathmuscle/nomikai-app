// Logic and word lists for 以心伝心, 連打バトル, ウソつき自己紹介, お絵かき伝言ゲーム,
// 山手線ゲーム, 指スマ and ルーレット指名.

import { choose } from "./party";
import { KOKON_TOPICS } from "./party2";
import type { LiarState, MashConfig, MashState, MatchConfig, MatchState, TelConfig, TelState } from "./types";

type Rand = () => number;

function shuffle<T>(items: readonly T[], rand: Rand): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const zeroScores = (ids: string[]) => Object.fromEntries(ids.map((id) => [id, 0]));

// ---------------- 以心伝心 ----------------

export const MATCH_MIN = 3;
export const MATCH_ROUND_CHOICES = [3, 5];
export const ANSWER_MAX = 20;

export const MATCH_TOPICS = [
  "赤いものといえば？",
  "夏といえば？",
  "冬といえば？",
  "コンビニで買うものといえば？",
  "おにぎりの具といえば？",
  "ラーメンの味といえば？",
  "飲み会の最初の一杯といえば？",
  "居酒屋のおつまみといえば？",
  "朝ごはんといえば？",
  "動物園の人気者といえば？",
  "お寿司のネタといえば？",
  "子どもの頃の遊びといえば？",
  "旅行で行きたい国といえば？",
  "カラオケの定番曲のジャンルといえば？",
  "日本の有名な山といえば？",
  "スポーツといえば？",
  "フルーツといえば？",
  "お祭りの屋台といえば？",
  "給食のメニューといえば？",
  "ハンバーガーのお店といえば？",
  "お正月といえば？",
  "誕生日にもらいたいものといえば？",
  "休日にすることといえば？",
  "丸いものといえば？",
  "鍋の具といえば？",
];

/** Makes answers comparable: trims, removes spaces, katakana to hiragana, full-width to half-width. */
export function normalizeAnswer(text: string): string {
  return Array.from(
    (text ?? "")
      .normalize("NFKC")
      .replace(/\s+/g, "")
      .replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
      .toLowerCase(),
  )
    .slice(0, ANSWER_MAX)
    .join("");
}

export function startMatch(config: MatchConfig, players: string[], rand: Rand): MatchState {
  const rounds = choose(config.rounds, MATCH_ROUND_CHOICES, 3);
  return {
    config: { mode: config.mode, rounds },
    topics: shuffle(MATCH_TOPICS, rand).slice(0, rounds),
    index: 0,
    answers: {},
    revealed: false,
    scores: zeroScores(players),
    history: [],
  };
}

/** Each player scores one point for every other player who wrote the same answer. */
export function scoreMatchRound(m: MatchState) {
  const counts = new Map<string, number>();
  for (const a of Object.values(m.answers)) if (a) counts.set(a, (counts.get(a) ?? 0) + 1);
  for (const [id, a] of Object.entries(m.answers)) if (a) m.scores[id] = (m.scores[id] ?? 0) + (counts.get(a)! - 1);
}

// ---------------- 連打バトル ----------------

export const MASH_MIN = 2;
export const MASH_SECOND_CHOICES = [5, 10];
export const COUNTDOWN_MS = 3000;
/** Nobody can tap faster than this, so higher counts are capped. */
export const MAX_TAPS_PER_SEC = 25;

export function startMash(config: MashConfig, now: number): MashState {
  const seconds = choose(config.seconds, MASH_SECOND_CHOICES, 10);
  const startsAt = now + COUNTDOWN_MS;
  return { config: { mode: config.mode, seconds }, startsAt, endsAt: startsAt + seconds * 1000, counts: {} };
}

// ---------------- ウソつき自己紹介 ----------------

export const LIAR_MIN = 3;
export const STATEMENT_MAX = 40;

export function startLiar(players: string[], rand: Rand): LiarState {
  return {
    config: { statements: 3 },
    stage: "write",
    entries: Object.fromEntries(players.map((id) => [id, null])),
    order: shuffle(players, rand),
    index: 0,
    votes: {},
    scores: zeroScores(players),
  };
}

/** Voters who find the lie get 1 point; the speaker gets 1 point for each voter they fooled. */
export function scoreLiarRound(l: LiarState) {
  const speaker = l.order[l.index];
  const lie = l.entries[speaker]?.lie ?? -1;
  for (const [voter, choice] of Object.entries(l.votes)) {
    if (choice === lie) l.scores[voter] = (l.scores[voter] ?? 0) + 1;
    else l.scores[speaker] = (l.scores[speaker] ?? 0) + 1;
  }
}

// ---------------- お絵かき伝言ゲーム ----------------

export const TEL_MIN = 4;
export const TEL_SECOND_CHOICES = [45, 60, 90];
/** Guessing what a drawing is takes less time than drawing it. */
export const TEL_GUESS_SECONDS = 30;

export const TEL_TOPICS = [
  "ゾウ", "キリン", "パンダ", "ペンギン", "タコ", "カブトムシ", "ラーメン", "おにぎり", "ケーキ", "すいか",
  "自転車", "飛行機", "新幹線", "ロケット", "東京タワー", "富士山", "雪だるま", "サンタクロース", "忍者", "宇宙人",
  "傘", "メガネ", "ギター", "時計", "テレビ", "掃除機", "観覧車", "花火", "虹", "カッパ",
];

export function startTel(config: TelConfig, players: string[], now: number, rand: Rand): TelState {
  return {
    config: { seconds: choose(config.seconds, TEL_SECOND_CHOICES, 60) },
    topic: TEL_TOPICS[Math.floor(rand() * TEL_TOPICS.length)],
    order: shuffle(players, rand),
    steps: [],
    turnStartedAt: now,
  };
}

/** Steps alternate: draw, guess, draw, guess... Everyone takes one turn. */
export function telKind(t: TelState): "draw" | "guess" {
  return t.steps.length % 2 === 0 ? "draw" : "guess";
}

export function telCurrent(t: TelState): string | null {
  return t.steps.length < t.order.length ? t.order[t.steps.length] : null;
}

// ---------------- 山手線ゲーム ----------------

export const YAMANOTE_MIN = 2;
export const YAMANOTE_TOPICS = KOKON_TOPICS;

export function pickTopic(rand: Rand, not?: string): string {
  const pool = YAMANOTE_TOPICS.filter((t) => t !== not);
  return pool[Math.floor(rand() * pool.length)];
}

// ---------------- 指スマ / ルーレット指名 ----------------

export const YUBI_MIN = 2;
export const ROULETTE_MIN = 2;
export const ROULETTE_COUNTDOWN_MS = 5000;
export const ROULETTE_PURPOSES = ["次に話す人", "乾杯の音頭", "次のゲームの進行役", "注文する人", "一発ギャグ"];
export const PURPOSE_MAX = 20;
