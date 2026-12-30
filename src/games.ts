// Catalog of games shown on the game-selection screen.
// Games with available: false are listed as coming soon.

import { MAX_PLAYERS_BY_GAME } from "../shared/room";
import { USUAL_MAX_PLAYERS } from "../shared/types";

export const DURATIONS = [1, 3, 5, 10, 15, 20, 30] as const;
export type Duration = (typeof DURATIONS)[number];

export type Mood = "talk" | "hype" | "brain" | "body";
export const MOODS: { id: Mood; label: string }[] = [
  { id: "talk", label: "ゆるく話したい" },
  { id: "hype", label: "がっつり盛り上がりたい" },
  { id: "brain", label: "頭を使う" },
  { id: "body", label: "体を動かす" },
];

export type Kind = "mind" | "luck" | "cards" | "speed" | "real" | "together";
/** `short` fits the buttons that filter by type. */
export const KINDS: { id: Kind; label: string; short: string }[] = [
  { id: "mind", label: "心理戦・読み合い", short: "心理戦" },
  { id: "luck", label: "運・ギャンブル", short: "運だめし" },
  { id: "cards", label: "トランプ", short: "トランプ" },
  { id: "speed", label: "反射・スピード", short: "スピード" },
  { id: "real", label: "言葉・リアル", short: "言葉" },
  { id: "together", label: "みんなで", short: "みんなで" },
];

const KIND_OF: Record<string, Kind> = {
  mahjong: "mind", poker: "mind", chicken: "mind", wordwolf: "mind", number: "mind", stealth: "mind", doubt: "mind", unubore: "mind", hoi: "mind", kakehoi: "mind", kakejan: "mind", traitor: "mind",
  chinchiro: "luck", kuji: "luck", hilo: "luck", bomb: "luck", janken: "luck", slot: "luck", roulette: "luck", bingo: "luck", sugo: "luck", umigame: "luck",
  baba: "cards", nana: "cards", daifugo: "cards", memory: "cards",
  timing: "speed", mash: "speed", quiz: "speed", stroop: "speed", numtouch: "speed", kieta: "speed", hikari: "speed", ladder: "speed", paint: "speed", ato: "speed", daruma: "speed", tilt: "speed", stack: "speed", gocha: "speed", ghost: "speed", clap: "speed", echo: "speed",
  ngword: "real", kokon: "real", yamanote: "real", banana: "real", gesture: "real", katakana: "real", hitokoto: "real", shiritori: "real", warai: "real", nyokki: "real", yubi: "real", relay: "real", king: "real", moji2: "real", limit: "real",
  approx: "together", maru: "together", pittari: "together", match: "together", dotchi: "together", dareno: "together", defuse: "together", survey: "together", taku2: "together",
};

/** Recommended number of players [from, to]. */
const BEST: Record<string, [number, number]> = {
  timing: [2, 8], shiritori: [4, 10], wordwolf: [4, 8], ngword: [3, 8], number: [3, 8], survey: [4, 12], quiz: [2, 30], kokon: [3, 8],
  gesture: [4, 10], katakana: [3, 8], hitokoto: [4, 8], dotchi: [3, 8], dareno: [4, 8], bomb: [2, 6], match: [3, 10], mash: [2, 30], yamanote: [3, 10], yubi: [3, 6], hilo: [2, 8], kuji: [3, 12],
  janken: [3, 30], poker: [3, 8], chicken: [2, 10], pittari: [3, 8], warai: [3, 8], stealth: [4, 10], chinchiro: [3, 8], roulette: [3, 12],
  king: [4, 10], relay: [4, 10], nyokki: [4, 8], banana: [3, 8], tilt: [2, 8], stroop: [2, 8], numtouch: [2, 10], unubore: [5, 10],
  approx: [3, 10], stack: [2, 6], slot: [2, 8], daruma: [2, 10], ato: [2, 8], memory: [2, 5], bingo: [3, 12], maru: [3, 30], kieta: [2, 10], hikari: [2, 10], ladder: [2, 10], paint: [4, 12],
  sugo: [3, 6], defuse: [3, 6], hoi: [3, 10], baba: [3, 6], nana: [3, 6], doubt: [3, 6], daifugo: [4, 6], umigame: [3, 6], traitor: [5, 10], mahjong: [3, 5],
  gocha: [2, 12], moji2: [3, 10], taku2: [3, 12], limit: [3, 10], ghost: [2, 12], kakehoi: [2, 8], kakejan: [2, 12],
  clap: [3, 8], echo: [3, 10],
};

/** What the game is in CATCH_MAX letters or fewer, so a list shows it whole on one line. */
export const CATCH_MAX = 14;
const CATCH: Record<string, string> = {
  timing: "目標の秒数ぴったりで止めろ",
  shiritori: "絵だけでしりとりをつなぐ",
  traitor: "じゃまする裏切り者を探せ",
  wordwolf: "1人だけお題が違うのは誰？",
  ngword: "言ったらアウトの秘密の言葉",
  number: "数字を言葉でたとえて並ぶ",
  survey: "一番〇〇な人に匿名で投票",
  quiz: "4択クイズを早い者勝ち",
  kokon: "お題の答えを順番に言う",
  gesture: "体の動きだけで伝える",
  katakana: "カタカナなしで説明しろ",
  hitokoto: "その一言、どんな気持ち？",
  dotchi: "主役が選んだ方を当てる",
  dareno: "名前を隠した話の主を当てる",
  bomb: "めくって爆弾なら負け",
  match: "みんなと同じ答えを書け",
  mash: "とにかく画面を連打",
  yubi: "上がる親指の数を当てる",
  hilo: "次の数字は上か下か",
  kuji: "当たりかハズレか1枚引く",
  janken: "全員で一斉にじゃんけん",
  poker: "自分だけ見えない数で勝負",
  chicken: "上限ぎりぎりで止めろ",
  pittari: "しゃべらず合計をそろえる",
  warai: "変なセリフを真顔で読め",
  stealth: "かぶらない大きい数を選べ",
  chinchiro: "サイコロ3個で賭け勝負",
  king: "王様が番号を指名して命令",
  relay: "答えて爆弾を次の人へ",
  nyokki: "かぶらないように手を上げろ",
  banana: "「といったら」で連想つなぎ",
  unubore: "自分は何位？うぬぼれ注意",
  approx: "一番遠い数字を答えたら負け",
  tilt: "傾けて玉を円の中に残せ",
  stroop: "文字の「色」だけを答えろ",
  numtouch: "1から20まで急いで押せ",
  ladder: "1文字ずつ変えて別の言葉へ",
  kieta: "消えた絵を早押しで当てる",
  hikari: "光った順番を覚えて押す",
  paint: "30秒で陣地を塗り広げろ",
  clap: "自分の番の拍でたたけ",
  echo: "聞いたリズムをまねる",
  stack: "崩さずブロックを積む",
  slot: "3回まわして合計点勝負",
  daruma: "緑で進んで赤で止まれ",
  ato: "言われた通りに勝て・負けろ",
  memory: "52枚から同じ数字を探す",
  bingo: "最後までそろわないと負け",
  maru: "間違えたら即脱落の○×",
  sugo: "お題をこなしてゴールへ",
  umigame: "カメに乗って島を一周",
  defuse: "ヒントを伝え合って解除",
  hoi: "1人が指す、全員がよける",
  gocha: "並べ替えて言葉を当てる",
  moji2: "もらった2文字に続けて言う",
  taku2: "2択に正解して勝ち残れ",
  limit: "決まった文字数でしりとり",
  ghost: "仲間はずれのおばけをたたけ",
  kakehoi: "当たると点がぜんぶ消える",
  kakejan: "5枚の手札でじゃんけん勝負",
  baba: "最後にジョーカーなら負け",
  nana: "7から順にカードを並べる",
  doubt: "ウソのカードを見破れ",
  daifugo: "手札を早く出し切れ",
  mahjong: "5枚でできる簡単な麻雀",
  roulette: "次の人をルーレットで決定",
};

export function kindOf(id: string): Kind {
  return KIND_OF[id] ?? "together";
}
export function catchOf(id: string): string {
  return CATCH[id] ?? "";
}
export function bestOf(id: string): [number, number] {
  return BEST[id] ?? [2, 12];
}
export function maxPlayersOf(id: string): number {
  return (MAX_PLAYERS_BY_GAME as Record<string, number | undefined>)[id] ?? USUAL_MAX_PLAYERS;
}

export interface GameInfo {
  id: string;
  name: string;
  description: string;
  minMinutes: number;
  maxMinutes: number;
  minPlayers: number;
  team: boolean;
  moods: Mood[];
  available: boolean;
}

export const GAMES: GameInfo[] = [
  {
    id: "timing",
    name: "時間ぴったりゲーム",
    description: "目標タイムぴったりで画面をタップ。一番遠い人が負け！",
    minMinutes: 1,
    maxMinutes: 3,
    minPlayers: 2,
    team: true,
    moods: ["hype", "brain"],
    available: true,
  },
  {
    id: "shiritori",
    name: "絵しりとり",
    description: "前の人の絵だけを見て、しりとりで絵をつなぐ。最後に答え合わせ！",
    minMinutes: 1,
    maxMinutes: 10,
    minPlayers: 4,
    team: true,
    moods: ["hype", "brain"],
    available: true,
  },
  { id: "traitor", name: "裏切り者は誰だ！", description: "協力ミッションの中に、わざと失敗させる裏切り者が1人。最後に投票で見つけ出そう", minMinutes: 10, maxMinutes: 20, minPlayers: 4, team: false, moods: ["talk", "hype"], available: true },
  { id: "wordwolf", name: "ワードウルフ", description: "1人だけ違うお題の人（ウルフ）を会話で探す", minMinutes: 3, maxMinutes: 10, minPlayers: 3, team: false, moods: ["talk", "brain"], available: true },
  { id: "ngword", name: "NGワードゲーム", description: "自分だけ知らないNGワード。言ったらアウト！チーム戦は、チームを秘密にもできる", minMinutes: 5, maxMinutes: 30, minPlayers: 3, team: true, moods: ["talk", "hype"], available: true },
  { id: "number", name: "価値観ナンバー", description: "秘密の数字をお題に沿った言葉で表して、みんなで大きい順に並ぶ", minMinutes: 5, maxMinutes: 10, minPlayers: 3, team: false, moods: ["talk", "brain"], available: true },
  { id: "survey", name: "匿名アンケート", description: "「この中で一番〇〇なのは？」に匿名で投票。勝ち負けなし", minMinutes: 3, maxMinutes: 10, minPlayers: 3, team: false, moods: ["talk", "hype"], available: true },
  { id: "quiz", name: "早押しクイズ", description: "4択クイズを早押しで。正解で1点、一番早い正解は2点", minMinutes: 3, maxMinutes: 10, minPlayers: 2, team: true, moods: ["brain", "hype"], available: true },
  { id: "kokon", name: "古今東西（山手線ゲーム）", description: "お題に沿って順番に答える。時間内に言えなかったら負け", minMinutes: 1, maxMinutes: 5, minPlayers: 3, team: false, moods: ["talk", "hype"], available: true },
  { id: "gesture", name: "ジェスチャー当て", description: "お題を体だけで表現。演じた人にも当てた人にも点が入る", minMinutes: 5, maxMinutes: 20, minPlayers: 3, team: true, moods: ["body", "hype"], available: true },
  { id: "katakana", name: "カタカナ禁止説明", description: "カタカナの言葉を使わずに、お題を口で説明。うっかり言ったら「アウト！」", minMinutes: 3, maxMinutes: 10, minPlayers: 3, team: true, moods: ["talk", "hype"], available: true },
  { id: "hitokoto", name: "ひとこと演技当て", description: "お題の一言を、自分だけに出た気持ちで言う。どんな気持ちか、6つから当てよう", minMinutes: 3, maxMinutes: 10, minPlayers: 3, team: true, moods: ["talk", "hype"], available: true },
  { id: "dotchi", name: "あの人はどっち？", description: "主役が2択にこっそり答える。どっちを選んだか当てたら1点。話題に困ったときに", minMinutes: 3, maxMinutes: 10, minPlayers: 2, team: false, moods: ["talk"], available: true },
  { id: "dareno", name: "これ誰の話？", description: "「最近買った物」などに全員が一言で答える。名前を隠して1つずつ出るので、誰の話か当てよう", minMinutes: 3, maxMinutes: 10, minPlayers: 3, team: false, moods: ["talk", "hype"], available: true },
  { id: "bomb", name: "ドキドキ爆弾", description: "順番にマスをめくる。爆弾を引いたら負け！", minMinutes: 1, maxMinutes: 3, minPlayers: 2, team: false, moods: ["hype"], available: true },
  { id: "match", name: "以心伝心", description: "お題にみんなで答えて、同じ答えの人が多いほど得点", minMinutes: 3, maxMinutes: 10, minPlayers: 3, team: true, moods: ["talk", "brain"], available: true },
  { id: "mash", name: "連打バトル", description: "制限時間内に画面を連打。回数が多い人の勝ち", minMinutes: 1, maxMinutes: 3, minPlayers: 2, team: true, moods: ["hype", "body"], available: true },
  { id: "yamanote", name: "山手線ゲーム", description: "スマホはお題を出すだけ。順番に口で答えよう", minMinutes: 1, maxMinutes: 10, minPlayers: 2, team: false, moods: ["talk", "hype"], available: false },
  { id: "yubi", name: "指スマ", description: "リアルで遊んで、勝ち負けだけ入力", minMinutes: 1, maxMinutes: 10, minPlayers: 2, team: false, moods: ["hype", "body"], available: true },
  { id: "hilo", name: "ハイ＆ロー", description: "順番に、前の人の数字より上か下かを当てる。最初に外れた人の負け", minMinutes: 1, maxMinutes: 3, minPlayers: 2, team: false, moods: ["hype"], available: true },
  { id: "kuji", name: "くじ引き", description: "人数分のくじから早い者勝ちで1枚。当たりとハズレの数を選べる", minMinutes: 1, maxMinutes: 1, minPlayers: 2, team: false, moods: ["hype", "talk"], available: true },
  { id: "janken", name: "ジャンケン大会", description: "全員のスマホで一斉にジャンケン。人数が多いときは「親 対 全員」ですぐ決まる", minMinutes: 1, maxMinutes: 3, minPlayers: 2, team: false, moods: ["hype"], available: true },
  { id: "poker", name: "インディアンポーカー", description: "自分の数字だけ見えない。スマホをおでこに当てて、交換は2回まで", minMinutes: 3, maxMinutes: 5, minPlayers: 2, team: false, moods: ["hype", "talk"], available: true },
  { id: "chicken", name: "チキンレース", description: "増え続ける数字を好きなところでストップ。ヒントの範囲に隠れた上限に、一番近い人の勝ち", minMinutes: 1, maxMinutes: 1, minPlayers: 2, team: false, moods: ["hype"], available: true },
  { id: "pittari", name: "ぴったり合計", description: "話したら負け。1〜10を出し合って、合計を目標の数字ぴったりに。全員でもチーム戦でも", minMinutes: 1, maxMinutes: 5, minPlayers: 2, team: true, moods: ["talk", "brain"], available: true },
  { id: "warai", name: "笑ったら負け", description: "スマホに出る変なセリフを真顔で読み上げる。笑った人の負け。チーム戦は相手チームを笑わせよう", minMinutes: 3, maxMinutes: 10, minPlayers: 3, team: true, moods: ["hype", "talk"], available: true },
  { id: "stealth", name: "ステルス数字", description: "1〜10をこっそり選ぶ。誰とも被らない一番大きい数の人が勝ち", minMinutes: 1, maxMinutes: 1, minPlayers: 3, team: false, moods: ["brain", "hype"], available: true },
  { id: "chinchiro", name: "チンチロ", description: "サイコロ3個で親と子が勝負。賭け点を増やして一番稼いだ人の勝ち", minMinutes: 5, maxMinutes: 20, minPlayers: 2, team: false, moods: ["hype"], available: true },
  { id: "king", name: "王様ゲーム", description: "番号は自分だけに見える。王様が番号を指名して命令を発表。飲めない人もできる軽い命令だけ", minMinutes: 3, maxMinutes: 20, minPlayers: 4, team: false, moods: ["talk", "hype"], available: true },
  { id: "relay", name: "時限爆弾リレー", description: "お題に答えて爆弾をパス。いつ爆発するかは誰にもわからない。個人戦でもチーム戦でも", minMinutes: 1, maxMinutes: 3, minPlayers: 3, team: true, moods: ["hype", "talk"], available: true },
  { id: "nyokki", name: "たけのこニョッキ", description: "早い者勝ちで数字を言って手を上げる。かぶったら負け。スマホは結果を入力するだけ", minMinutes: 1, maxMinutes: 5, minPlayers: 4, team: false, moods: ["hype", "body"], available: true },
  { id: "banana", name: "マジカルバナナ", description: "「〇〇といったら△△」と連想をつなぐ。スマホはお題とリズムを出すだけ", minMinutes: 1, maxMinutes: 10, minPlayers: 3, team: false, moods: ["talk", "hype"], available: true },
  { id: "unubore", name: "自己評価ランキング", description: "お題で匿名ランキング投票。自分が何位か予想して、うぬぼれすぎた人の負け", minMinutes: 3, maxMinutes: 10, minPlayers: 4, team: false, moods: ["talk", "hype"], available: true },
  { id: "approx", name: "だいたい当てクイズ", description: "「東京タワーの高さは？」に勘で数字を答える。一番遠い人の負け。チーム戦は相談して答える", minMinutes: 3, maxMinutes: 10, minPlayers: 2, team: true, moods: ["talk", "brain"], available: true },
  { id: "tilt", name: "傾けバランス", description: "スマホを傾けてボールを円の中に。最初に落とした人の負け。個人戦でもチーム戦でも", minMinutes: 1, maxMinutes: 3, minPlayers: 2, team: true, moods: ["hype", "body"], available: true },
  { id: "stroop", name: "色だまし", description: "文字と色が食い違う問題で、文字の「色」を早押し。酔うほど間違える", minMinutes: 1, maxMinutes: 3, minPlayers: 2, team: false, moods: ["hype", "brain"], available: true },
  { id: "numtouch", name: "数字タッチ", description: "バラバラの1〜20を順番にタッチ。全員同時に30秒ほどでタイム勝負。チーム戦は声をかけ合う", minMinutes: 1, maxMinutes: 1, minPlayers: 2, team: true, moods: ["hype", "body"], available: true },
  { id: "kieta", name: "消えたのはどれ？", description: "絵を3秒だけ見て覚える。1つ消えて並びも変わるので、消えた絵を早押しで当てる", minMinutes: 1, maxMinutes: 3, minPlayers: 2, team: false, moods: ["hype", "brain"], available: true },
  { id: "ladder", name: "1文字チェンジ", description: "「くるま→くるみ」のように1文字ずつ変えて、目的の言葉を目指す早解き。チーム戦は少し長い問題を、文字を分担して解く", minMinutes: 3, maxMinutes: 5, minPlayers: 2, team: true, moods: ["brain", "hype"], available: true },
  { id: "hikari", name: "光った順タッチ", description: "4色が光った順番を覚えて、全員同時に押す。1回ごとに1つ長くなり、間違えたら脱落", minMinutes: 1, maxMinutes: 3, minPlayers: 2, team: false, moods: ["hype", "brain"], available: true },
  { id: "clap", name: "手拍子リレー", description: "光が席順に回る。自分の番の拍で画面をたたこう。速くなったり逆回りになったり、ズレたら脱落", minMinutes: 1, maxMinutes: 5, minPlayers: 2, team: false, moods: ["hype", "body"], available: true },
  { id: "echo", name: "まねっこリズム", description: "1人が「タン・タタ・タン」とリズムを作り、全員が一斉にまねする。一番ズレた人の負け", minMinutes: 1, maxMinutes: 3, minPlayers: 2, team: false, moods: ["hype"], available: true },
  { id: "paint", name: "塗り合いバトル", description: "2〜4チームで同じ盤を一斉にタップして、自分の色に塗る。塗り返しあり、30秒の陣取り", minMinutes: 1, maxMinutes: 1, minPlayers: 2, team: true, moods: ["hype", "body"], available: true },
  { id: "stack", name: "スマホ積み木", description: "順番に動くブロックを落として積む。ずれた分は削れて、崩したら負け。個人戦でもチーム戦でも", minMinutes: 1, maxMinutes: 5, minPlayers: 2, team: true, moods: ["hype"], available: true },
  { id: "slot", name: "スロット勝負", description: "自分のスマホでスロットを3回。目押しと運で合計点を競う", minMinutes: 1, maxMinutes: 3, minPlayers: 2, team: false, moods: ["hype"], available: true },
  { id: "daruma", name: "だるまさんストップ", description: "緑の間だけ長押しで進み、赤で離す。触っていたらスタートに戻される", minMinutes: 1, maxMinutes: 1, minPlayers: 2, team: false, moods: ["hype", "body"], available: true },
  { id: "ato", name: "後出しジャンケン", description: "出てきた手に「勝て！」なら何を出す？正しい手を早押し", minMinutes: 1, maxMinutes: 3, minPlayers: 2, team: false, moods: ["hype", "brain"], available: true },
  { id: "memory", name: "みんなで神経衰弱", description: "全員のスマホに同じトランプ52枚。順番にめくって同じ数字のペアを集める", minMinutes: 5, maxMinutes: 15, minPlayers: 2, team: false, moods: ["brain", "talk"], available: true },
  { id: "bingo", name: "5×5ビンゴ", description: "読み上げた数字を自分で空ける。最後までビンゴできなかった人の負け", minMinutes: 3, maxMinutes: 10, minPlayers: 2, team: false, moods: ["hype"], available: true },
  { id: "maru", name: "○×サバイバル", description: "○か×かに全員で答える。間違えたらその場で脱落、最後の1人の勝ち", minMinutes: 3, maxMinutes: 10, minPlayers: 2, team: false, moods: ["talk", "brain"], available: true },
  { id: "sugo", name: "罰ゲームすごろく", description: "止まったマスの軽いお題をこなしながらゴールを目指す", minMinutes: 5, maxMinutes: 20, minPlayers: 2, team: false, moods: ["hype", "talk"], available: true },
  { id: "umigame", name: "ウミガメの島", description: "カメに乗って島を一周。一番上に乗ったカメだけがたまごをもらえる。短縮版と通常版", minMinutes: 5, maxMinutes: 20, minPlayers: 2, team: false, moods: ["hype", "brain"], available: true },
  { id: "defuse", name: "爆弾解除", description: "1人ずつ違うヒントを口で伝え合い、4けたの解除コードを当てる。全員で協力でもチーム戦でも", minMinutes: 3, maxMinutes: 5, minPlayers: 3, team: true, moods: ["talk", "brain"], available: true },
  { id: "hoi", name: "一斉あっちむいてホイ", description: "指す人 対 全員の読み合い。全員が同じ回数ずつ指して、指と同じ方向を一番多く向いた人の負け", minMinutes: 1, maxMinutes: 5, minPlayers: 2, team: false, moods: ["hype", "body"], available: true },
  { id: "gocha", name: "バラバラ文字ならべ", description: "バラバラの文字を並べ替えて言葉を当てる。後半はいらない文字がまざる", minMinutes: 3, maxMinutes: 7, minPlayers: 2, team: true, moods: ["brain", "hype"], available: true },
  { id: "moji2", name: "頭2文字リレー", description: "前の人が言った2文字に続きをつけて、次の人に2文字を渡す。リズムに遅れたら脱落", minMinutes: 3, maxMinutes: 10, minPlayers: 2, team: true, moods: ["hype", "brain"], available: true },
  { id: "taku2", name: "勝ち残り2択", description: "「高いのはどっち？」に1人ずつ6秒で答える。勝ち残った方が次の問題にも出る", minMinutes: 3, maxMinutes: 10, minPlayers: 2, team: true, moods: ["brain", "talk"], available: true },
  { id: "limit", name: "文字数しばりしりとり", description: "くじで決まった文字数でしりとり。時間内に言えなければ脱落", minMinutes: 3, maxMinutes: 10, minPlayers: 2, team: true, moods: ["brain", "hype"], available: true },
  { id: "ghost", name: "おばけの仲間はずれ", description: "せまってくるおばけから仲間はずれの2体を見つけてたたく", minMinutes: 3, maxMinutes: 5, minPlayers: 2, team: true, moods: ["hype", "brain"], available: true },
  { id: "kakehoi", name: "ドボンあっち向いてホイ", description: "向く方向で点が違う（右は100点）。指と同じ向きなら、ためた点がぜんぶ消えるドボン", minMinutes: 3, maxMinutes: 10, minPlayers: 2, team: true, moods: ["hype", "brain"], available: true },
  { id: "kakejan", name: "手札じゃんけん", description: "5枚のカードを1枚ずつ出し合う5回勝負。配られた手から相手の手札を読む", minMinutes: 3, maxMinutes: 5, minPlayers: 2, team: true, moods: ["brain", "hype"], available: true },
  { id: "baba", name: "ババ抜き", description: "自分の手札はスマホに。前の人から1枚引いて、最後にジョーカーを持っていた人の負け", minMinutes: 5, maxMinutes: 15, minPlayers: 3, team: false, moods: ["hype", "talk"], available: true },
  { id: "nana", name: "七並べ", description: "場の7から順番にカードを並べる。パスは3回まで", minMinutes: 5, maxMinutes: 15, minPlayers: 3, team: false, moods: ["brain"], available: true },
  { id: "doubt", name: "ダウト", description: "1から順に裏向きで出す。ウソもOK、怪しいと思ったら「ダウト！」", minMinutes: 3, maxMinutes: 7, minPlayers: 3, team: false, moods: ["brain", "hype"], available: true },
  { id: "daifugo", name: "大富豪", description: "革命や8切りなど、使うルールをゲームごとに選べる。あがり順で大富豪から大貧民まで", minMinutes: 5, maxMinutes: 15, minPlayers: 3, team: false, moods: ["brain"], available: true },
  { id: "mahjong", name: "ミニ麻雀", description: "手持ち5枚で、3枚組を2つそろえたら上がり。麻雀を知らなくても遊べる。6人以上は2〜3人で1つの手を相談", minMinutes: 3, maxMinutes: 15, minPlayers: 2, team: false, moods: ["brain", "hype"], available: true },
  { id: "roulette", name: "ルーレット指名", description: "5秒のカウントダウンで、次に話す人や罰ゲームをする人を決める", minMinutes: 1, maxMinutes: 3, minPlayers: 2, team: false, moods: ["talk", "hype"], available: true },
];

/** 1〜3分, or 1分 when it is always the same. */
export function minutesOf(game: GameInfo): string {
  return game.minMinutes === game.maxMinutes ? `${game.minMinutes}分` : `${game.minMinutes}〜${game.maxMinutes}分`;
}

/** The order of a list of games: under a heading for each type, or one list. */
export type Order = "kind" | "short" | "fresh";

/** Splits games into headed groups. `label` is null for a list without types. */
export function arrange(games: GameInfo[], order: Order, playedBy: (id: string) => number): { id: string; label: string | null; games: GameInfo[] }[] {
  if (order === "kind") {
    return KINDS.map((k) => ({ id: k.id, label: k.label, games: games.filter((g) => kindOf(g.id) === k.id) })).filter((x) => x.games.length > 0);
  }
  if (!games.length) return [];
  const sorted = [...games].sort((a, b) =>
    order === "short" ? a.maxMinutes - b.maxMinutes || a.minMinutes - b.minMinutes : playedBy(a.id) - playedBy(b.id),
  );
  return [{ id: order, label: null, games: sorted }];
}

/** Whether this many players is within the recommended range. */
export function fitsBest(id: string, players: number): boolean {
  const [lo, hi] = bestOf(id);
  return players >= lo && players <= hi;
}

/**
 * Games that can be played with this many players (within the chosen time and of the chosen type, when given), best match
 * first: games whose recommended range includes this many players, then games whose length fits the time chosen.
 */
export function recommend(duration: Duration | null, players: number, kind: Kind | null): GameInfo[] {
  return GAMES.filter((g) => g.available && players >= g.minPlayers && players <= maxPlayersOf(g.id))
    .filter((g) => duration === null || g.minMinutes <= duration)
    .filter((g) => !kind || kindOf(g.id) === kind)
    .map((g) => {
      const best = fitsBest(g.id, players) ? 10 : 0;
      const fits = duration !== null && duration <= g.maxMinutes ? 3 : 0;
      return { g, score: best + fits };
    })
    .sort((a, b) => b.score - a.score)
    .map((x) => x.g);
}

/** The same text always gives the same number, so every phone shuffles alike. */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

export const SUGGEST_COUNT = 3;

/**
 * すすめる順: games that suit this many players, the least played by this group first, shuffled by `seed`.
 * Each set of three has different types as far as possible.
 */
export function suggest(players: number, seed: string, playedBy: (id: string) => number, exclude?: string): GameInfo[][] {
  const rest = recommend(null, players, null)
    .filter((g) => g.id !== exclude)
    .map((g) => ({ g, best: fitsBest(g.id, players) ? 0 : 1, played: playedBy(g.id), mix: hash(`${seed}:${g.id}`) }))
    .sort((a, b) => a.best - b.best || a.played - b.played || a.mix - b.mix)
    .map((x) => x.g);
  const sets: GameInfo[][] = [];
  while (rest.length) {
    const set: GameInfo[] = [];
    while (set.length < SUGGEST_COUNT && rest.length) {
      const other = rest.findIndex((g) => !set.some((x) => kindOf(x.id) === kindOf(g.id)));
      set.push(...rest.splice(Math.max(other, 0), 1));
    }
    sets.push(set);
  }
  return sets;
}
