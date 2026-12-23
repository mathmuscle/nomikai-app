// Logic for 価値観ナンバー, 古今東西, ジェスチャー当て and 早押しクイズ.

import { choose } from "./party";
import type {
  GestureConfig,
  GestureState,
  KokonConfig,
  KokonState,
  NumberConfig,
  NumberState,
  Player,
  QuizConfig,
  QuizState,
  Team,
} from "./types";

type Rand = () => number;

function shuffle<T>(items: readonly T[], rand: Rand): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Highest score wins and lowest loses; when everyone ties, nobody wins or loses. */
export function judgeScores(scores: Record<string, number>, ids: string[]) {
  if (ids.length === 0) return { winners: [], losers: [] };
  const vals = ids.map((id) => scores[id] ?? 0);
  const max = Math.max(...vals);
  const min = Math.min(...vals);
  if (max === min) return { winners: [], losers: [] };
  return { winners: ids.filter((id) => (scores[id] ?? 0) === max), losers: ids.filter((id) => (scores[id] ?? 0) === min) };
}

/** Team version: compares each team's average score. The whole losing team loses; a tie is a draw. */
export function judgeTeamScores(scores: Record<string, number>, ids: string[], players: Player[]) {
  const teamOf = (id: string): Team | null => players.find((p) => p.id === id)?.team ?? null;
  const avg = (t: Team) => {
    const m = ids.filter((id) => teamOf(id) === t);
    return m.length ? m.reduce((sum, id) => sum + (scores[id] ?? 0), 0) / m.length : 0;
  };
  const a = avg("A");
  const b = avg("B");
  const teamScores = [
    { team: "A" as Team, score: Math.round(a * 10) / 10 },
    { team: "B" as Team, score: Math.round(b * 10) / 10 },
  ];
  if (a === b) return { winners: [], losers: [], teamScores };
  const win: Team = a > b ? "A" : "B";
  return { winners: ids.filter((id) => teamOf(id) === win), losers: ids.filter((id) => teamOf(id) !== win), teamScores };
}

// ---------------- 価値観ナンバー ----------------

export const NUMBER_MIN = 3;
export const NUMBER_MINUTE_CHOICES = [3, 5];

export const NUMBER_TOPICS = [
  "人気の食べ物（1=不人気、100=大人気）",
  "強そうな動物（1=弱い、100=最強）",
  "もらってうれしいプレゼント（1=微妙、100=最高）",
  "怖いもの（1=全然怖くない、100=めちゃ怖い）",
  "テンションが上がる場所（1=下がる、100=最高）",
  "大きいもの（1=小さい、100=巨大）",
  "モテる職業（1=モテない、100=モテる）",
  "人気のキャラクター（1=不人気、100=大人気）",
  "言われてうれしい言葉（1=微妙、100=最高）",
  "高そうなもの（1=安い、100=高い）",
  "朝ごはんに食べたいもの（1=いらない、100=最高）",
  "旅行で行きたい場所（1=行きたくない、100=絶対行きたい）",
  "便利な道具（1=いらない、100=手放せない）",
  "かっこいい乗り物（1=ダサい、100=最高）",
  "飲み会で起きたらうれしいこと（1=いや、100=最高）",
  "子どもに人気のもの（1=不人気、100=大人気）",
];

export function startNumber(config: NumberConfig, players: string[], now: number, rand: Rand): NumberState {
  const minutes = choose(config.minutes, NUMBER_MINUTE_CHOICES, 3);
  const pool = shuffle(Array.from({ length: 100 }, (_, i) => i + 1), rand);
  const numbers: Record<string, number> = {};
  players.forEach((id, i) => (numbers[id] = pool[i]));
  return {
    config: { minutes },
    topic: "",
    topicChoices: shuffle(NUMBER_TOPICS, rand).slice(0, 3),
    numbers,
    stage: "pick",
    talkEndsAt: 0,
    order: shuffle(players, rand),
  };
}

/** Picks one of the 3 topics and starts the talk timer. */
export function pickNumberTopic(n: NumberState, index: number, now: number) {
  const topic = n.topicChoices?.[index];
  if (n.stage !== "pick" || !topic) return false;
  n.topic = topic;
  n.stage = "talk";
  n.talkEndsAt = now + n.config.minutes * 60_000;
  return true;
}

/** Players standing in the wrong place lose; a perfect line means everyone wins. */
export function judgeNumber(n: NumberState, players: string[]) {
  const right = [...players].sort((a, b) => (n.numbers[a] ?? 0) - (n.numbers[b] ?? 0));
  const wrong = players.filter((id) => n.order.indexOf(id) !== right.indexOf(id));
  if (wrong.length === 0) return { winners: [...players], losers: [] };
  return { winners: players.filter((id) => !wrong.includes(id)), losers: wrong };
}

// ---------------- 古今東西 ----------------

export const KOKON_MIN = 3;
export const KOKON_SECOND_CHOICES = [5, 8, 10];

export const KOKON_TOPICS = [
  "果物の名前",
  "野菜の名前",
  "動物の名前",
  "都道府県",
  "国の名前",
  "コンビニで売っているもの",
  "お寿司のネタ",
  "居酒屋のメニュー",
  "お酒の名前",
  "スポーツの名前",
  "赤いもの",
  "丸いもの",
  "冷蔵庫に入っているもの",
  "ジブリ作品",
  "ディズニーのキャラクター",
  "お菓子の名前",
  "ラーメンの種類",
  "鳥の名前",
  "魚の名前",
  "楽器の名前",
  "山手線の駅",
  "職業の名前",
  "家にある家電",
  "カタカナ4文字の言葉",
  "「あ」から始まる言葉",
  "夏といえば",
  "冬といえば",
  "学校にあるもの",
  "乗り物の名前",
  "ポケモンの名前",
];

export function startKokon(config: KokonConfig, players: string[], now: number, rand: Rand): KokonState {
  const seconds = choose(config.seconds, KOKON_SECOND_CHOICES, 8);
  return {
    config: { seconds },
    topic: KOKON_TOPICS[Math.floor(rand() * KOKON_TOPICS.length)],
    order: shuffle(players, rand),
    count: 0,
    turnEndsAt: now + seconds * 1000,
    loser: null,
  };
}

export function kokonTurn(k: KokonState): string {
  return k.order[k.count % k.order.length];
}

export function judgeKokon(k: KokonState, players: string[]) {
  if (!k.loser) return { winners: [], losers: [] };
  return { winners: players.filter((id) => id !== k.loser), losers: [k.loser] };
}

// ---------------- ジェスチャー当て ----------------

export const GESTURE_MIN = 3;
export const GESTURE_SECOND_CHOICES = [45, 60, 90];

export const GESTURE_TOPICS = [
  "サッカー", "野球", "ゴルフ", "ボウリング", "水泳", "スキー", "相撲", "ボクシング",
  "ゴリラ", "ペンギン", "カニ", "うさぎ", "ゾウ", "ヘビ", "ニワトリ", "カンガルー",
  "歯みがき", "ラーメンを食べる", "カラオケ", "自撮り", "満員電車", "寝坊", "料理", "掃除機",
  "美容師", "警察官", "カメラマン", "指揮者", "バーテンダー", "パイロット", "お医者さん", "DJ",
  "ゾンビ", "忍者", "ロボット", "サンタクロース", "スーパーマン", "魔法使い", "侍", "宇宙飛行士",
  "乾杯", "雪だるま作り", "花火", "釣り", "サーフィン", "ヨガ", "けん玉", "縄跳び",
];

export function startGesture(config: GestureConfig, players: string[], allPlayers: Player[], rand: Rand): GestureState {
  const seconds = choose(config.seconds, GESTURE_SECOND_CHOICES, 60);
  let order = shuffle(players, rand);
  if (config.mode === "team") {
    // Alternate A, B, A, B so both teams act the same number of times as far as possible.
    const teamOf = (id: string) => allPlayers.find((p) => p.id === id)?.team;
    const a = order.filter((id) => teamOf(id) === "A");
    const b = order.filter((id) => teamOf(id) === "B");
    order = [];
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      if (a[i]) order.push(a[i]);
      if (b[i]) order.push(b[i]);
    }
  }
  return {
    config: { mode: config.mode, seconds },
    order,
    turns: [],
    current: 0,
    stage: "ready",
    endsAt: 0,
    topic: null,
    deck: shuffle(GESTURE_TOPICS, rand),
  };
}

export function nextTopic(g: GestureState): string {
  if (g.deck.length === 0) g.deck = [...GESTURE_TOPICS];
  return g.deck.shift()!;
}

export function gestureScores(g: GestureState): Record<string, number> {
  const scores: Record<string, number> = {};
  for (const t of g.turns) scores[t.playerId] = (scores[t.playerId] ?? 0) + t.correct.length;
  return scores;
}

// ---------------- 早押しクイズ ----------------

export const QUIZ_MIN = 2;
export const QUIZ_QUESTION_CHOICES = [5, 10];
/** Countdown between 次の問題へ and the next question. */
export const QUIZ_COUNTDOWN_MS = 3000;

/** The first choice is the right one; choices are shuffled when the game starts. */
export const QUIZ_BANK: [string, string, string, string, string][] = [
  ["日本で一番高い山は？", "富士山", "北岳", "槍ヶ岳", "阿蘇山"],
  ["日本で一番大きい湖は？", "琵琶湖", "霞ヶ浦", "猪苗代湖", "浜名湖"],
  ["日本で一番面積が大きい都道府県は？", "北海道", "岩手県", "長野県", "新潟県"],
  ["日本で一番面積が小さい都道府県は？", "香川県", "大阪府", "東京都", "沖縄県"],
  ["1年で一番昼が長い日は？", "夏至", "春分", "秋分", "冬至"],
  ["太陽系で一番大きい惑星は？", "木星", "土星", "天王星", "地球"],
  ["太陽に一番近い惑星は？", "水星", "金星", "火星", "地球"],
  ["サッカーの1チームの試合に出る人数は？", "11人", "9人", "10人", "12人"],
  ["野球の1チームの守備につく人数は？", "9人", "8人", "10人", "11人"],
  ["バスケットボールの1チームのコート上の人数は？", "5人", "4人", "6人", "7人"],
  ["オリンピックの五輪の色に入っていないのは？", "白", "青", "黄", "緑"],
  ["ビールの主な原料の穀物は？", "大麦", "米", "とうもろこし", "そば"],
  ["日本酒の主な原料は？", "米", "麦", "芋", "ぶどう"],
  ["ワインの主な原料は？", "ぶどう", "りんご", "米", "麦"],
  ["焼酎の「芋」は何の芋？", "さつまいも", "じゃがいも", "里芋", "長芋"],
  ["「枝豆」が成長すると何になる？", "大豆", "小豆", "そら豆", "えんどう豆"],
  ["パンダの主食は？", "竹（笹）", "りんご", "にんじん", "魚"],
  ["一番足が速い陸上の動物は？", "チーター", "ライオン", "ウマ", "ダチョウ"],
  ["タコの足は何本？", "8本", "6本", "10本", "12本"],
  ["イカの腕（足）は何本？", "10本", "8本", "6本", "12本"],
  ["昆虫の足は何本？", "6本", "8本", "4本", "10本"],
  ["クモの足は何本？", "8本", "6本", "10本", "12本"],
  ["1時間は何秒？", "3600秒", "1200秒", "6000秒", "360秒"],
  ["うるう年の2月は何日まで？", "29日", "28日", "30日", "31日"],
  ["干支で最初の動物は？", "ねずみ", "うし", "とら", "いぬ"],
  ["干支で最後の動物は？", "いのしし", "いぬ", "とり", "さる"],
  ["信号機の「進め」の色は日本語で何と呼ぶことが多い？", "青", "緑", "白", "黄"],
  ["日本の国花とされることが多い花は？", "桜", "梅", "ひまわり", "チューリップ"],
  ["寿司ネタ「えんがわ」は主にどの魚の部位？", "ヒラメ・カレイ", "マグロ", "サーモン", "ブリ"],
  ["「シャリ」とはお寿司の何？", "ご飯", "ネタ", "しょうが", "お茶"],
  ["お寿司屋さんの「ガリ」は何？", "しょうがの甘酢漬け", "わさび", "お茶", "卵焼き"],
  ["トランプのカードはジョーカーを除いて何枚？", "52枚", "48枚", "54枚", "50枚"],
  ["サイコロの向かい合う面の数字を足すといくつ？", "7", "6", "8", "10"],
  ["虹の色は日本ではふつう何色といわれる？", "7色", "5色", "6色", "8色"],
  ["水が凍る温度は（1気圧で）何度？", "0度", "10度", "マイナス10度", "4度"],
  ["水が沸とうする温度は（1気圧で）何度？", "100度", "90度", "80度", "120度"],
  ["日本の首都は？", "東京", "大阪", "京都", "名古屋"],
  ["オーストラリアの首都は？", "キャンベラ", "シドニー", "メルボルン", "パース"],
  ["カナダの首都は？", "オタワ", "トロント", "バンクーバー", "モントリオール"],
  ["「ハンバーガー」の名前の由来になったドイツの都市は？", "ハンブルク", "ベルリン", "ミュンヘン", "フランクフルト"],
];

export function startQuiz(config: QuizConfig, players: string[], now: number, rand: Rand): QuizState {
  const count = choose(config.questions, QUIZ_QUESTION_CHOICES, 5);
  const questions = shuffle(QUIZ_BANK, rand)
    .slice(0, count)
    .map(([q, right, ...wrong]) => {
      const choices = shuffle([right, ...wrong], rand);
      return { q, choices, answer: choices.indexOf(right) };
    });
  const scores: Record<string, number> = {};
  for (const id of players) scores[id] = 0;
  return { config: { mode: config.mode, questions: count }, questions, index: 0, askedAt: now, answers: {}, revealed: false, scores };
}

/** Right answers score 1 point, and the fastest right answer gets 1 more. */
export function scoreQuestion(q: QuizState) {
  const qq = q.questions[q.index];
  for (const [id, a] of Object.entries(q.answers)) if (a.choice === qq.answer) q.scores[id] = (q.scores[id] ?? 0) + 1;
  const fastest = fastestRight(q);
  if (fastest) q.scores[fastest] += 1;
}

export function fastestRight(q: QuizState): string | null {
  const qq = q.questions[q.index];
  const right = Object.entries(q.answers).filter(([, a]) => a.choice === qq.answer);
  return right.sort((a, b) => a[1].ms - b[1].ms)[0]?.[0] ?? null;
}
