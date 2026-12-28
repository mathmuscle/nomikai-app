// 短期記憶のゲーム: 消えたのはどれ？ (kieta) and 光った順タッチ (hikari).

import { shuffle } from "./party7";
import type { HikariState, KietaQuestion, KietaState } from "./types";

type Rand = () => number;

// ---------------- 消えたのはどれ？ ----------------

export const KIETA_MIN = 2;
export const KIETA_QUESTION_CHOICES = [5, 10];
export const KIETA_LEAD_MS = 1_500;
/** How long the pictures can be seen. */
export const KIETA_LOOK_MS = 3_000;
/** All cards are face down while one is taken away and the rest change places. */
export const KIETA_COVER_MS = 900;
export const KIETA_ANSWER_MS = 8_000;
export const KIETA_REVEAL_MS = 4_000;

/** Names of the pictures; the drawings are in src/screens/KiokuArt.tsx. */
export const KIETA_PICTURES = [
  "ビール", "枝豆", "おにぎり", "だんご", "目玉焼き", "魚", "ピザ", "ソフトクリーム",
  "ドーナツ", "りんご", "バナナ", "さくらんぼ", "スイカ", "きのこ", "にんじん", "コーヒー",
  "傘", "星", "月", "カギ", "時計", "メガネ", "ぼうし", "くつ下",
  "スマホ", "風船", "家", "王冠", "ハート", "サボテン", "電球", "プレゼント",
  "ろうそく", "ヨット", "車", "ロケット", "えんぴつ", "はさみ", "本", "手紙",
  "カメラ", "テレビ", "サイコロ", "太鼓", "ギター", "ベル", "かなづち", "バケツ",
  "ほうき", "いす", "くつ", "Tシャツ", "手ぶくろ", "ネクタイ", "リボン", "指輪",
  "ケーキ", "ハンバーガー", "フライドポテト", "ラーメン", "お寿司", "たい焼き", "プリン",
  "チーズ", "食パン", "ぶどう", "いちご", "パイナップル", "レモン", "とうもろこし", "なす",
  "ひまわり", "チューリップ", "木", "クローバー", "太陽", "雲", "かみなり", "雪だるま",
  "ネコ", "うさぎ", "パンダ", "ペンギン", "ひよこ", "カエル", "カメ", "タコ",
  "カニ", "クジラ", "カタツムリ", "ちょうちょ", "てんとう虫", "おばけ", "ロボット", "サッカーボール",
  "野球のバット", "トロフィー", "旗", "砂時計", "磁石", "虫めがね", "トランプ",
] as const;

/** 9 pictures at first, then 12, then 16. */
export function kietaSize(index: number, questions: number): number {
  const at = index / Math.max(1, questions - 1);
  return at < 0.34 ? 9 : at < 0.7 ? 12 : 16;
}

/** The wrong choices are pictures that were never there: everything else is still on the screen. */
export function makeKietaQuestion(size: number, rand: Rand): KietaQuestion {
  const [missing, ...rest] = shuffle([...KIETA_PICTURES], rand);
  const stayed = rest.slice(0, size - 1);
  return {
    before: shuffle([missing, ...stayed], rand),
    after: shuffle(stayed, rand),
    missing,
    choices: shuffle([missing, ...rest.slice(size - 1, size + 2)], rand),
  };
}

function askKieta(k: KietaState, now: number, rand: Rand) {
  k.q = makeKietaQuestion(kietaSize(k.index, k.config.questions), rand);
  k.lookAt = now + KIETA_LEAD_MS;
  k.hideAt = k.lookAt + KIETA_LOOK_MS;
  k.askAt = k.hideAt + KIETA_COVER_MS;
  k.endsAt = k.askAt + KIETA_ANSWER_MS;
  k.answers = {};
  k.revealed = false;
  k.nextAt = 0;
}

export function startKieta(questions: number, players: string[], now: number, rand: Rand): KietaState {
  const k = { config: { questions }, index: 0, scores: Object.fromEntries(players.map((id) => [id, 0])) } as KietaState;
  askKieta(k, now, rand);
  return k;
}

/** Points this question gave: the first right answer 2, other right answers 1. */
export function kietaPoints(k: KietaState): Record<string, number> {
  const right = Object.entries(k.answers)
    .filter(([, a]) => a.choice === k.q.missing)
    .sort((a, b) => a[1].ms - b[1].ms);
  return Object.fromEntries(right.map(([id], i) => [id, i === 0 ? 2 : 1]));
}

export function revealKieta(k: KietaState, now: number) {
  for (const [id, n] of Object.entries(kietaPoints(k))) k.scores[id] = (k.scores[id] ?? 0) + n;
  k.revealed = true;
  k.nextAt = now + KIETA_REVEAL_MS;
}

/** Closes the question or moves on when its time is up. Returns true when the game is over. */
export function tickKieta(k: KietaState, now: number, rand: Rand): boolean {
  if (!k.revealed) {
    if (now >= k.endsAt) revealKieta(k, now);
    return false;
  }
  if (now < k.nextAt) return false;
  if (k.index + 1 >= k.config.questions) return true;
  k.index++;
  askKieta(k, now, rand);
  return false;
}

/** What was taken away and what others chose stay secret until the answer is shown. */
export function viewKieta(k: KietaState, viewerId: string | null): KietaState {
  if (k.revealed) return k;
  const answers = Object.fromEntries(Object.entries(k.answers).map(([id, a]) => [id, id === viewerId ? a : { choice: "", ms: 0 }]));
  return { ...k, q: { ...k.q, missing: "" }, answers };
}

// ---------------- 光った順タッチ ----------------

export const HIKARI_MIN = 2;
export const HIKARI_COLORS = 4;
/** Lights in the first round. Every round has one more. */
export const HIKARI_START = 3;
/** Whoever gets this many right has won; the game doesn't go on forever. */
export const HIKARI_MAX = 12;
export const HIKARI_LEAD_MS = 2_000;
export const HIKARI_REVEAL_MS = 4_000;

/** From one light to the next. Longer rounds flash faster. */
export function hikariStep(length: number): number {
  return Math.max(400, 650 - (length - HIKARI_START) * 35);
}

export function hikariLength(index: number): number {
  return HIKARI_START + index;
}

function lightHikari(h: HikariState, now: number, rand: Rand) {
  const length = hikariLength(h.index);
  h.order = Array.from({ length }, () => Math.min(HIKARI_COLORS - 1, Math.floor(rand() * HIKARI_COLORS)));
  h.showAt = now + HIKARI_LEAD_MS;
  h.tapAt = h.showAt + length * hikariStep(length);
  h.endsAt = h.tapAt + 3_000 + length * 1_000;
  h.taps = {};
  h.revealed = false;
}

export function startHikari(now: number, rand: Rand): HikariState {
  const h = { index: 0, out: {}, close: false } as unknown as HikariState;
  lightHikari(h, now, rand);
  return h;
}

export function hikariAlive(h: HikariState, players: string[]): string[] {
  return players.filter((id) => h.out[id] === undefined);
}

/** How many this person has got right so far. */
export function hikariRight(h: HikariState, id: string): number {
  const taps = h.taps[id] ?? [];
  const wrong = taps.findIndex((t, i) => t !== h.order[i]);
  return wrong < 0 ? taps.length : wrong;
}

/** Finished: everything right, or one mistake. */
export function hikariDone(h: HikariState, id: string): boolean {
  return hikariRight(h, id) === h.order.length || hikariRight(h, id) < (h.taps[id]?.length ?? 0);
}

/**
 * Takes everything a phone has tapped in this round, so nothing is lost when one message is.
 * What was already tapped can't be changed, and nothing counts after a mistake.
 */
export function tapHikari(h: HikariState, id: string, taps: unknown) {
  if (h.revealed || h.out[id] !== undefined || hikariDone(h, id) || !Array.isArray(taps)) return;
  const before = h.taps[id] ?? [];
  if (taps.length <= before.length || before.some((t, i) => taps[i] !== t)) return;
  const next = [...before];
  for (const t of taps.slice(before.length, h.order.length)) {
    if (!Number.isInteger(t) || t < 0 || t >= HIKARI_COLORS) return;
    next.push(t);
    if (t !== h.order[next.length - 1]) break;
  }
  h.taps[id] = next;
}

/**
 * Whoever didn't get the whole order goes out. When nobody left did, whoever got furthest stays,
 * so the game always comes to an end.
 */
export function closeHikari(h: HikariState, players: string[], now: number) {
  const alive = hikariAlive(h, players);
  const best = Math.max(0, ...alive.map((id) => hikariRight(h, id)));
  h.close = best < h.order.length;
  for (const id of alive) if (hikariRight(h, id) < best) h.out[id] = h.index;
  h.revealed = true;
  h.endsAt = now + HIKARI_REVEAL_MS;
}

/** Closes the round or moves on when its time is up. Returns true when the game is over. */
export function tickHikari(h: HikariState, players: string[], now: number, rand: Rand, oneLoss = false): boolean {
  if (now < h.endsAt) return false;
  if (!h.revealed) {
    closeHikari(h, players, now);
    return false;
  }
  const left = hikariAlive(h, players).length;
  if (left <= 1 || (oneLoss && left < players.length) || h.order.length >= HIKARI_MAX) return true;
  h.index++;
  lightHikari(h, now, rand);
  return false;
}

/** Whoever is left wins; whoever went out first loses. */
export function judgeHikari(h: HikariState, players: string[]) {
  const alive = hikariAlive(h, players);
  if (alive.length === players.length) return { winners: [], losers: [] };
  const first = Math.min(...Object.values(h.out));
  return { winners: alive, losers: players.filter((id) => h.out[id] === first) };
}
