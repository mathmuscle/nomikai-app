// Penalties from the design doc. The loser gets one at random and may change it once,
// pick "お酒を飲む" when drinking is on, or decide their own.

/** Shown with the real count once the losers are known (see penaltyText). */
export const PER_LOSER_PUSHUPS = "負けた人数×5回の腕立て伏せ";

export const PENALTIES = [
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

export const DRINK_PENALTY = "お酒を飲む";

/** 罰ゲームをする人数 to choose from. 0 = everyone who lost. */
export const PENALTY_COUNT_CHOICES = [0, 1, 2, 3, 4, 5];

export const CUSTOM_MAX = 40;

/** Picks a penalty, avoiding `exclude` when possible. `rand` returns [0, 1). */
export function pickPenalty(exclude: string[] = [], rand: () => number = Math.random): string {
  const fresh = PENALTIES.filter((p) => !exclude.includes(p));
  const from = fresh.length ? fresh : PENALTIES;
  return from[Math.floor(rand() * from.length)];
}

/** Fills in numbers that depend on the round, such as 負けた人数×5回. `losers`: how many got a 罰ゲーム. */
export function penaltyText(text: string, losers: number): string {
  return text === PER_LOSER_PUSHUPS ? `腕立て伏せ${losers * 5}回（負けた人数×5回）` : text;
}
