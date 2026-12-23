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
  const right = [...players].sort((a, b) => (n.numbers[b] ?? 0) - (n.numbers[a] ?? 0));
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
  ["日本で一番長い川は？", "信濃川", "利根川", "石狩川", "北上川"],
  ["海に面していない県は？", "長野県", "福井県", "三重県", "島根県"],
  ["47都道府県のうち「県」はいくつ？", "43", "47", "45", "44"],
  ["仙台市がある県は？", "宮城県", "岩手県", "福島県", "山形県"],
  ["松山市がある県は？", "愛媛県", "香川県", "高知県", "徳島県"],
  ["厳島神社がある県は？", "広島県", "山口県", "岡山県", "島根県"],
  ["兼六園がある県は？", "石川県", "岡山県", "茨城県", "富山県"],
  ["りんごの生産量が日本一の県は？", "青森県", "長野県", "山形県", "岩手県"],
  ["さくらんぼの生産量が日本一の県は？", "山形県", "青森県", "長野県", "山梨県"],
  ["「わんこそば」で有名な県は？", "岩手県", "秋田県", "長野県", "新潟県"],
  ["「きりたんぽ」で有名な県は？", "秋田県", "青森県", "岩手県", "新潟県"],
  ["日本の標準時の基準（東経135度）で有名な市は？", "明石市", "神戸市", "京都市", "横浜市"],
  ["東京スカイツリーの高さは？", "634m", "333m", "555m", "600m"],
  ["東京タワーの高さは？", "333m", "634m", "300m", "444m"],
  ["世界で一番高い山は？", "エベレスト", "K2", "キリマンジャロ", "マッターホルン"],
  ["世界で一番面積が大きい国は？", "ロシア", "カナダ", "中国", "アメリカ"],
  ["世界で一番面積が小さい国は？", "バチカン市国", "モナコ", "サンマリノ", "ツバル"],
  ["世界で一番大きい海は？", "太平洋", "大西洋", "インド洋", "北極海"],
  ["世界で一番大きい大陸は？", "ユーラシア大陸", "アフリカ大陸", "北アメリカ大陸", "南極大陸"],
  ["イタリアの首都は？", "ローマ", "ミラノ", "ベネチア", "ナポリ"],
  ["ブラジルの首都は？", "ブラジリア", "リオデジャネイロ", "サンパウロ", "サルバドール"],
  ["トルコの首都は？", "アンカラ", "イスタンブール", "イズミル", "アンタルヤ"],
  ["ニュージーランドの首都は？", "ウェリントン", "オークランド", "クライストチャーチ", "クイーンズタウン"],
  ["自由の女神像がある、リバティ島のあるアメリカの都市は？", "ニューヨーク", "ロサンゼルス", "ボストン", "シカゴ"],
  ["アンコールワットがある国は？", "カンボジア", "タイ", "ベトナム", "ラオス"],
  ["マチュピチュがある国は？", "ペルー", "メキシコ", "チリ", "ブラジル"],
  ["サグラダ・ファミリアがある都市は？", "バルセロナ", "マドリード", "ローマ", "リスボン"],
  ["タージ・マハルがある国は？", "インド", "イラン", "トルコ", "パキスタン"],
  ["アメリカの国旗の星はいくつ？", "50", "48", "52", "13"],
  ["カナダの国旗に描かれている葉は？", "カエデ", "イチョウ", "オリーブ", "クローバー"],
  ["オリンピック発祥の国は？", "ギリシャ", "イタリア", "フランス", "イギリス"],
  ["パエリアはどこの国の料理？", "スペイン", "イタリア", "フランス", "ギリシャ"],
  ["トムヤムクンはどこの国の料理？", "タイ", "ベトナム", "インドネシア", "韓国"],
  ["麺料理「フォー」はどこの国の料理？", "ベトナム", "タイ", "韓国", "インド"],
  ["豆腐を固めるのに使うのは？", "にがり", "片栗粉", "寒天", "ゼラチン"],
  ["テキーラの原料は？", "アガベ（リュウゼツラン）", "サトウキビ", "とうもろこし", "ぶどう"],
  ["ラム酒の原料は？", "サトウキビ", "大麦", "ぶどう", "じゃがいも"],
  ["ハイボールは、ふつうウイスキーを何で割る？", "炭酸水", "お湯", "ウーロン茶", "牛乳"],
  ["「モスコミュール」のベースのお酒は？", "ウォッカ", "ジン", "ラム", "テキーラ"],
  ["「モヒート」のベースのお酒は？", "ラム", "ウォッカ", "ジン", "テキーラ"],
  ["「森のバター」と呼ばれる果物は？", "アボカド", "マンゴー", "バナナ", "ドリアン"],
  ["「イクラ」は何の卵？", "サケ", "タラ", "チョウザメ", "ニシン"],
  ["「たらこ」は何の卵？", "スケトウダラ", "サケ", "ニシン", "トビウオ"],
  ["「数の子」は何の卵？", "ニシン", "サケ", "タラ", "ボラ"],
  ["「とびこ」は何の卵？", "トビウオ", "サケ", "ニシン", "タラ"],
  ["「キャビア」は何の卵？", "チョウザメ", "サケ", "マグロ", "タラ"],
  ["大人の歯は、親知らずを除くと全部で何本？", "28本", "24本", "30本", "36本"],
  ["人の体で一番長い骨はどこの骨？", "太もも", "二の腕", "すね", "ろっ骨"],
  ["日本人に一番多い血液型は？", "A型", "B型", "O型", "AB型"],
  ["世界で一番大きい動物は？", "シロナガスクジラ", "アフリカゾウ", "ジンベエザメ", "キリン"],
  ["世界で一番大きい魚は？", "ジンベエザメ", "シロナガスクジラ", "ホホジロザメ", "マグロ"],
  ["世界で一番背が高い動物は？", "キリン", "アフリカゾウ", "ダチョウ", "ラクダ"],
  ["世界で一番大きい鳥は？", "ダチョウ", "コンドル", "ハクチョウ", "ペンギン"],
  ["コウモリは何の仲間？", "哺乳類", "鳥類", "爬虫類", "両生類"],
  ["ペンギンは何の仲間？", "鳥類", "哺乳類", "魚類", "両生類"],
  ["コアラの主食は？", "ユーカリの葉", "竹", "バナナ", "どんぐり"],
  ["タコの心臓はいくつ？", "3つ", "1つ", "2つ", "8つ"],
  ["太陽系の惑星はいくつ？", "8つ", "7つ", "9つ", "10個"],
  ["地球に一番近い恒星は？", "太陽", "シリウス", "北極星", "ベガ"],
  ["七夕の「織姫」にあたる星は？", "ベガ", "アルタイル", "デネブ", "シリウス"],
  ["空気に一番多く含まれている気体は？", "窒素", "酸素", "二酸化炭素", "水素"],
  ["「金」の元素記号は？", "Au", "Ag", "Fe", "Cu"],
  ["ダイヤモンドは何の元素でできている？", "炭素", "ケイ素", "鉄", "酸素"],
  ["三角形の内角を全部足すと何度？", "180度", "360度", "90度", "270度"],
  ["円周率「3.14」の次の数字は？", "1", "5", "9", "2"],
  ["1グロスは何個？", "144個", "100個", "120個", "200個"],
  ["1インチは約何センチ？", "2.54cm", "1.54cm", "3.54cm", "30.48cm"],
  ["フルマラソンの距離は？", "42.195km", "42.915km", "41.195km", "40.195km"],
  ["2024年に発行が始まった一万円札の人物は？", "渋沢栄一", "福沢諭吉", "津田梅子", "北里柴三郎"],
  ["2024年に発行が始まった五千円札の人物は？", "津田梅子", "樋口一葉", "渋沢栄一", "紫式部"],
  ["2024年に発行が始まった千円札の人物は？", "北里柴三郎", "野口英世", "夏目漱石", "渋沢栄一"],
  ["江戸幕府を開いたのは？", "徳川家康", "豊臣秀吉", "織田信長", "徳川家光"],
  ["鎌倉幕府を開いたのは？", "源頼朝", "源義経", "足利尊氏", "平清盛"],
  ["「本能寺の変」を起こしたのは？", "明智光秀", "豊臣秀吉", "石田三成", "武田信玄"],
  ["『吾輩は猫である』の作者は？", "夏目漱石", "芥川龍之介", "太宰治", "森鴎外"],
  ["『走れメロス』の作者は？", "太宰治", "夏目漱石", "芥川龍之介", "宮沢賢治"],
  ["「モナ・リザ」を描いたのは？", "レオナルド・ダ・ヴィンチ", "ミケランジェロ", "ピカソ", "ゴッホ"],
  ["交響曲第5番「運命」の作曲者は？", "ベートーヴェン", "モーツァルト", "バッハ", "ショパン"],
  ["一般的なピアノの鍵盤はいくつ？", "88", "76", "100", "66"],
  ["一般的なギターの弦は何本？", "6本", "4本", "5本", "8本"],
  ["バイオリンの弦は何本？", "4本", "5本", "6本", "3本"],
  ["将棋で、最初に自分が持つ駒は何枚？", "20枚", "16枚", "18枚", "22枚"],
  ["オセロの盤は何マス×何マス？", "8×8", "9×9", "10×10", "6×6"],
  ["ボウリングで全部ストライクだと何点？", "300点", "200点", "100点", "360点"],
  ["ゴルフで、規定打数より1打少ないことを何という？", "バーディー", "イーグル", "ボギー", "パー"],
  ["15人制ラグビーのトライは何点？", "5点", "3点", "6点", "7点"],
  ["テニスで「0点」のことを何という？", "ラブ", "ゼロ", "デュース", "フォルト"],
  ["大相撲で一番上の番付は？", "横綱", "大関", "関脇", "小結"],
  ["「米寿」は何歳のお祝い？", "88歳", "77歳", "99歳", "80歳"],
  ["「還暦」は何歳のお祝い？", "60歳", "70歳", "55歳", "65歳"],
  ["「弥生」は何月のこと？", "3月", "2月", "4月", "5月"],
  ["「神無月」は何月のこと？", "10月", "9月", "11月", "6月"],
  ["「紫陽花」の読み方は？", "あじさい", "つつじ", "すみれ", "あやめ"],
  ["「秋刀魚」の読み方は？", "さんま", "さば", "さわら", "いわし"],
  ["「海月」の読み方は？", "くらげ", "ひとで", "うに", "なまこ"],
  ["「蒲公英」の読み方は？", "たんぽぽ", "つくし", "ひまわり", "すみれ"],
  ["「河豚」の読み方は？", "ふぐ", "いるか", "あざらし", "たら"],
  ["ことわざ「二階から○○」に入るのは？", "目薬", "小判", "ぼた餅", "雨"],
  ["ことわざ「馬の耳に○○」に入るのは？", "念仏", "小判", "真珠", "目薬"],
  ["ことわざ「泣きっ面に○○」に入るのは？", "蜂", "蚊", "犬", "塩"],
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
  return { config: { mode: config.mode, questions: count }, questions, index: 0, askedAt: now, answers: {}, revealed: false, scores, history: [] };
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
