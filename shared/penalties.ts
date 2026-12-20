// Penalties from the design doc. The loser gets one at random and may change it once,
// pick "お酒を飲む" when drinking is on, or decide their own.

export const PENALTIES = [
  "何かのモノマネ",
  "最近あった恥ずかしい話をする",
  "秘密にしていた話をする",
  "ゲーム参加者の中の1人を1つ褒める",
  "次のゲームまで語尾に「〜にゃん」をつける",
  "次のゲームの進行役をする",
];

export const DRINK_PENALTY = "お酒を飲む";

export const CUSTOM_MAX = 40;

/** Picks a penalty, avoiding `exclude` when possible. `rand` returns [0, 1). */
export function pickPenalty(exclude: string[] = [], rand: () => number = Math.random): string {
  const fresh = PENALTIES.filter((p) => !exclude.includes(p));
  const from = fresh.length ? fresh : PENALTIES;
  return from[Math.floor(rand() * from.length)];
}
