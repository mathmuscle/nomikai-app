/** Penalties that anyone can do, drinking or not. */
export const SOBER_PENALTIES = [
  "変顔で全員と写真を撮る",
  "指名された人のモノマネをする",
  "最近あった恥ずかしい話をする",
  "右隣の人を3つ褒める",
  "次のゲームまで語尾に「〜にゃん」をつける",
  "次のゲームの進行役をする",
  "全員に1つずつ質問されて正直に答える",
  "好きな人のタイプを具体的に話す",
  "10秒間、全力の決めポーズ",
  "スマホの最新の写真を1枚見せる",
];

/** Drinking penalties. Always phrased so a soft drink also counts. */
export const DRINK_PENALTIES = ["一口飲む（ソフトドリンクでもOK）", "グラスを持って乾杯の音頭をとり、一口飲む（ソフトドリンクでもOK）"];

export function penaltyPool(drinkMode: boolean): string[] {
  return drinkMode ? [...SOBER_PENALTIES, ...DRINK_PENALTIES] : [...SOBER_PENALTIES];
}

/** Picks a penalty, avoiding `exclude` when possible. `rand` returns [0, 1). */
export function pickPenalty(drinkMode: boolean, exclude: string[] = [], rand: () => number = Math.random): string {
  const pool = penaltyPool(drinkMode);
  const fresh = pool.filter((p) => !exclude.includes(p));
  const from = fresh.length ? fresh : pool;
  return from[Math.floor(rand() * from.length)];
}
