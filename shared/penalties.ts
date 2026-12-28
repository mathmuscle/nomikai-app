// Penalties from the design doc. The loser gets one at random and may change it once,
// pick "お酒を飲む" when drinking is on, or decide their own.

import type { Penalty, RoomSettings } from "./types";

/** Shown with the real count once the losers are known (see penaltyText). */
export const PER_LOSER_PUSHUPS = "負けた人数×5回の腕立て伏せ";

/** 話す・ちょっとやる罰ゲーム, which can be done at the table. */
export const TALK_PENALTIES: readonly string[] = [
  "何かのモノマネ",
  "最近あった恥ずかしい話をする",
  "秘密にしていた話をする",
  "ゲーム参加者の中の1人を1つ褒める",
  "好きな人のタイプを発表する",
  "初恋の話をする",
  "黒歴史を1つ話す",
  "「実は…」で始まる秘密を1つ話す",
  "最近泣いたことを話す",
  "最近一番お金を使ったものを発表する",
  "自分のいいところを3つ言う",
];

/** 体を動かす罰ゲーム: hard to do in a restaurant. */
export const EXERCISE_PENALTIES: readonly string[] = [
  "腕立て伏せ15回",
  "空気椅子30秒",
  "プランク30秒",
  "バーピー10回",
  "スクワット20回",
  "腹筋15回",
  "ジャンピングスクワット10回",
  "片足立ちで目を閉じて30秒",
  "腕立て伏せの姿勢で20秒キープ",
  PER_LOSER_PUSHUPS,
];

export const PENALTIES: readonly string[] = [...TALK_PENALTIES, ...EXERCISE_PENALTIES];

export const DRINK_PENALTY = "お酒を飲む";

/** 罰ゲームをする人数 to choose from. 0 = everyone who lost. */
export const PENALTY_COUNT_CHOICES = [0, 1, 2, 3, 4, 5];

export const CUSTOM_MAX = 40;

type PenaltySettings = Pick<RoomSettings, "penaltyOff" | "penaltyAdded" | "exercise">;

/** How many 罰ゲーム of its own a room can add. */
export const ADDED_MAX = 20;

/** Every 罰ゲーム the room can choose from: the ones in the app, then the ones people added. */
export function allPenalties({ penaltyAdded = [] }: PenaltySettings): readonly string[] {
  return [...PENALTIES, ...penaltyAdded];
}

/** What someone typed as a 罰ゲーム, tidied up. Empty when there is nothing in it. */
export function cleanPenalty(text: string): string {
  return Array.from((text ?? "").replace(/\s+/g, " ").trim()).slice(0, CUSTOM_MAX).join("");
}

/** The 罰ゲーム this room has chosen to use. Can be empty while people are choosing. */
export function chosenPenalties(settings: PenaltySettings): string[] {
  const { penaltyOff, exercise } = settings;
  const off = penaltyOff ?? (exercise === false ? EXERCISE_PENALTIES : []);
  return allPenalties(settings).filter((p) => !off.includes(p));
}

/** The 罰ゲーム that can come up: those chosen, or all of them when none is. */
export function penaltyPool(settings: PenaltySettings): readonly string[] {
  const chosen = chosenPenalties(settings);
  return chosen.length ? chosen : allPenalties(settings);
}

/** What 別のにする can give instead of `text`. The one counted by losers makes no sense for the one person a roulette picks (`losers` 0). */
export function otherPenalties(settings: PenaltySettings, text: string, losers: number): string[] {
  return penaltyPool(settings).filter((p) => penaltyText(p, losers || 1) !== text && (losers > 0 || p !== PER_LOSER_PUSHUPS));
}

/** Picks one of `pool` at random, avoiding `exclude` when possible. `rand` returns [0, 1). */
export function pickPenalty(pool: readonly string[], exclude: readonly string[], rand: () => number): string {
  const left = pool.filter((p) => !exclude.includes(p));
  const from = left.length ? left : pool;
  return from[Math.floor(rand() * from.length)];
}

/** Before the countdown of a 罰ゲーム starts, so the person can get into position. */
export const PENALTY_LEAD_MS = 3_000;

/** How long to keep it up, for the 罰ゲーム in the app with a time. Those people write themselves have no countdown. */
export function penaltySeconds(p: Pick<Penalty, "text" | "kind">): number | null {
  const m = p.kind === "random" && PENALTIES.includes(p.text) ? p.text.match(/(\d+)秒/) : null;
  return m ? Number(m[1]) : null;
}

/** When the countdown reaches 0. */
export function penaltyEndsAt(p: Penalty): number {
  return (p.timerAt ?? 0) + (penaltySeconds(p) ?? 0) * 1000;
}

/** Fills in numbers that depend on the round, such as 負けた人数×5回. `losers`: how many got a 罰ゲーム. */
export function penaltyText(text: string, losers: number): string {
  return text === PER_LOSER_PUSHUPS ? `腕立て伏せ${losers * 5}回（負けた人数×5回）` : text;
}
