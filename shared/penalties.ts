// Penalties from the design doc. The loser gets one at random and may change it once,
// pick "お酒を飲む" when drinking is on, or decide their own.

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
];

export const DRINK_PENALTY = "お酒を飲む";

export const CUSTOM_MAX = 40;

/** Picks a penalty, avoiding `exclude` when possible. `rand` returns [0, 1). */
export function pickPenalty(exclude: string[] = [], rand: () => number = Math.random): string {
  const fresh = PENALTIES.filter((p) => !exclude.includes(p));
  const from = fresh.length ? fresh : PENALTIES;
  return from[Math.floor(rand() * from.length)];
}
