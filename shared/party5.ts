// Logic for 王様ゲーム, 時限爆弾リレー, たけのこニョッキ and ジャッジ投票.

import { SURVEY_QUESTIONS } from "./party";
import { KOKON_TOPICS } from "./party2";
import type { TeamMap } from "./shinken";
import { alternateTurn, dealNumbers, higherTeam, judgeTeamWin, NUMTOUCH_TEAM_LIMIT_MS, numTouchWinner, splitTeams, TEAMS } from "./teamplay";
import { missionPlayer } from "./traitor";
import type { ApproxState, KingState, NumTouchState, RelayState, RoomState, StroopQuestion, StroopState, Team, TiltPos, TiltState, UnuboreState } from "./types";

type Rand = () => number;

function shuffle<T>(items: readonly T[], rand: Rand): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---------------- 王様ゲーム ----------------

export const KING_MIN = 4;

/** Light commands anyone can do, drinking or not. The king picks the numbers for {a} and {b}. */
export const KING_COMMANDS = [
  "{a}番と{b}番がハイタッチ",
  "{a}番と{b}番が握手して、お互いのいいところを1つずつ言う",
  "{a}番が{b}番の第一印象を発表",
  "{a}番が好きな食べ物ベスト3を発表",
  "{a}番が最近あった小さな幸せを話す",
  "{a}番と{b}番が10秒見つめ合う",
  "{a}番が変顔を5秒キープ",
  "{a}番が{b}番を全力でほめる",
  "{a}番が好きな芸能人のモノマネ",
  "{a}番と{b}番でじゃんけん。負けた方が一発ギャグ",
  "{a}番が子どもの頃の夢を発表",
  "{a}番が王様に好きなお菓子を1つ教える",
  "{a}番と{b}番が背中合わせで、合図と同時に振り向いてポーズ",
  "{a}番が今日の飲み会の感想を一言",
  "{a}番が{b}番に「いつもありがとう」と言う",
  "{a}番が最近ハマっていることを30秒で紹介",
  "{a}番が動物のモノマネ（動物は王様が決める）",
  "{a}番と{b}番が肩を組んで写真を撮る",
  "{a}番がスマホの待ち受けを見せる",
  "{a}番が一番最近撮った写真を見せる",
  "{a}番が自分の長所を3つ言う",
  "{a}番が10秒で早口言葉に挑戦",
  "{a}番と{b}番があっち向いてホイで勝負",
  "{a}番が王様の肩を10秒もむ",
  "{a}番がこの中で一番気が合いそうな人を発表",
  "{a}番が好きな季節とその理由を話す",
  "{a}番と{b}番が一緒に「ハッピーバースデー」を1フレーズ歌う",
  "{a}番が次の乾杯の音頭をとる",
  "{a}番と{b}番がグータッチ",
  "{a}番と{b}番が指でハートを作って写真を撮る",
  "{a}番と{b}番がにらめっこで勝負",
  "{a}番と{b}番が指相撲で勝負",
  "{a}番と{b}番が腕相撲で勝負",
  "{a}番と{b}番が同時に好きな食べ物を言う。同じだったら全員で拍手",
  "{a}番と{b}番が「せーの」で同じポーズに挑戦",
  "{a}番と{b}番が10秒だけ漫才コンビのふりをする",
  "{a}番と{b}番が席を入れ替わる",
  "{a}番が{b}番に新しいあだ名をつける",
  "{a}番が{b}番を動物にたとえる",
  "{a}番が{b}番に似合いそうな職業を言う",
  "{a}番が{b}番の今日のすてきなところを1つ言う",
  "{a}番が{b}番に質問を1つする",
  "{a}番が{b}番のモノマネをする",
  "{a}番が{b}番をアナウンサー風に紹介する",
  "{a}番が全員とハイタッチ",
  "{a}番が赤ちゃん言葉で自己紹介",
  "{a}番が語尾に「にゃん」をつけて自己紹介",
  "{a}番が王様に「陛下、おつかれさまです」と言う",
  "{a}番が決めポーズで写真を1枚撮ってもらう",
  "{a}番が王様に投げキッス",
  "{a}番がいい声で「いらっしゃいませ」と言う",
  "{a}番がロボットの動きを10秒",
  "{a}番がエアギターを10秒",
  "{a}番が好きな曲のサビを1フレーズ歌う",
  "{a}番が片足立ちで20秒",
  "{a}番がスクワットを5回",
  "{a}番が最近買ってよかったものを発表",
  "{a}番が得意料理か、好きなお店を1つ発表",
  "{a}番が今一番行きたい場所を発表",
  "{a}番が最近笑ったことを話す",
  "{a}番が学生時代の部活を発表",
  "{a}番が好きな曲を1つ教える",
  "{a}番が今日の自分に点数をつける",
  "{a}番が宝くじで1億円当たったら何をするか言う",
  "{a}番が1つだけ魔法を使えるなら何がいいか言う",
  "{a}番が最近のちょっとした失敗を話す",
  "{a}番がスマホの一番よく使うアプリを発表",
  "{a}番が全員に向かって「みんな大好き！」と言う",
  "{a}番が自分のあだ名の由来を話す",
  "{a}番が王様に一番似合いそうな職業を言う",
  "{a}番と{b}番が小指で指切り",
  "{a}番と{b}番が10秒間、手をつなぐ",
  "{a}番と{b}番がお互いの好きなところを同時に言う",
  "{a}番と{b}番がじゃんけん3回勝負。負けた方が勝った方をほめる",
  "{a}番と{b}番が息を合わせて「せーの、ジャンプ！」",
  "{a}番と{b}番が同じ動物のモノマネを同時にする",
  "{a}番と{b}番が10秒だけ恋愛ドラマのワンシーンを演じる",
  "{a}番と{b}番が目を合わせたまま「だるまさんがころんだ」を言う",
  "{a}番と{b}番がお互いを1文字の漢字で表す",
  "{a}番と{b}番が10秒間しりとり",
  "{a}番と{b}番がヒーローと悪役になって一言ずつ決めゼリフ",
  "{a}番と{b}番が手で大きなハートを作る",
  "{a}番が{b}番に指ハートを送る",
  "{a}番が{b}番の肩を10秒もむ",
  "{a}番が{b}番に執事かメイドのように「おかえりなさいませ」と言う",
  "{a}番が{b}番にキメ顔で「きみの瞳に乾杯」と言う",
  "{a}番が{b}番の好きな食べ物を予想する",
  "{a}番が{b}番を有名人にたとえる",
  "{a}番が{b}番のキャッチコピーを考える",
  "{a}番が{b}番のいいところを3つ言う",
  "{a}番が{b}番に投げキッス。受け取る方はキャッチする",
  "{a}番がニワトリの鳴きマネ",
  "{a}番が赤ちゃんの泣きマネ",
  "{a}番がニュースキャスター風に今の様子を伝える",
  "{a}番が天気予報風に明日の気分を発表",
  "{a}番がヒーローの変身ポーズをする",
  "{a}番がモデル歩きで3歩進んでポーズ",
  "{a}番がその場で3回まわって「ワン！」と言う",
  "{a}番がラジオ体操の動きを1つやる",
  "{a}番が目を閉じて、王様の指の数を勘で当てる",
  "{a}番が好きな漢字1文字と、その理由を言う",
  "{a}番が今の気持ちを五・七・五で言う",
  "{a}番が今までで一番おいしかったものを発表",
  "{a}番が今年中にやりたいことを1つ宣言",
  "{a}番が無人島に持っていくものを1つ言う",
  "{a}番が小学生のころ流行っていたものを発表",
  "{a}番が自分の名前を大きな声で言って決めポーズ",
  "{a}番が王様をドラマの予告編風に紹介する",
];

/** How many numbers the king has to pick for this command. */
export function kingSlots(template: string): number {
  return ["{a}", "{b}"].filter((slot) => template.includes(slot)).length;
}

/** Puts the picked numbers into the command. Unpicked places show as ○. */
export function fillCommand(template: string, picks: readonly number[]): string {
  return template.replace("{a}", String(picks[0] ?? "○")).replace("{b}", String(picks[1] ?? "○"));
}

/** The king's picks must fill every place with different numbers that someone holds. */
export function validKingPicks(k: KingState, picks: unknown): picks is number[] {
  if (!Array.isArray(picks) || picks.length !== kingSlots(k.draft)) return false;
  const held = Object.values(k.numbers);
  return new Set(picks).size === picks.length && picks.every((n) => held.includes(n));
}

/** Picks a king (not the same one twice in a row when possible) and deals numbers 1〜N to everyone else. */
export function dealKing(k: KingState, players: string[], rand: Rand) {
  const pool = players.length > 1 && k.king ? players.filter((id) => id !== k.king) : players;
  const king = pool[Math.floor(rand() * pool.length)];
  const others = shuffle(
    players.filter((id) => id !== king),
    rand,
  );
  k.round++;
  k.king = king;
  k.numbers = Object.fromEntries(others.map((id, i) => [id, i + 1]));
  k.draft = KING_COMMANDS[Math.floor(rand() * KING_COMMANDS.length)];
  k.command = null;
}

export function rerollKing(k: KingState, rand: Rand) {
  let next = k.draft;
  for (let i = 0; i < 5 && next === k.draft; i++) next = KING_COMMANDS[Math.floor(rand() * KING_COMMANDS.length)];
  k.draft = next;
}

// ---------------- 時限爆弾リレー ----------------

export const RELAY_MIN = 3;
export const RELAY_MIN_MS = 20_000;
export const RELAY_MAX_MS = 60_000;

export function startRelay(players: string[], now: number, rand: Rand, teams: TeamMap | null = null): RelayState {
  const order = [...players];
  return {
    teams: teams && splitTeams(order, teams),
    order,
    holder: order[0],
    topic: KOKON_TOPICS[Math.floor(rand() * KOKON_TOPICS.length)],
    passes: 0,
    startedAt: now,
    explodesAt: now + RELAY_MIN_MS + Math.floor(rand() * (RELAY_MAX_MS - RELAY_MIN_MS)),
  };
}

export function passRelay(r: RelayState) {
  r.holder = nextRelay(r);
  r.passes++;
}

/** Who gets the bomb next. */
export function nextRelay(r: RelayState): string {
  if (r.teams) return alternateTurn(r.teams, r.passes + 1);
  return r.order[(r.order.indexOf(r.holder) + 1) % r.order.length];
}

export function relayTeamOf(r: RelayState, id: string): Team | null {
  return r.teams?.find((t) => t.members.includes(id))?.team ?? null;
}

/** Whoever holds the bomb loses, in チーム戦 with their whole team. */
export function judgeRelay(r: RelayState, players: string[]) {
  const team = relayTeamOf(r, r.holder);
  const lost = (id: string) => (team ? relayTeamOf(r, id) === team : id === r.holder);
  return { winners: players.filter((id) => !lost(id)), losers: players.filter(lost) };
}

// ---------------- たけのこニョッキ ----------------

export const NYOKKI_MIN = 4;

// ---------------- 自己評価ランキング ----------------

export const UNUBORE_MIN = 4;

/** Up to 6 players each vote for a top 3; 7 or more vote for a top 5. */
export function unuborePicks(players: number): number {
  return players >= 7 ? 5 : 3;
}

export function startUnubore(players: string[], rand: Rand): UnuboreState {
  return {
    stage: "topic",
    chooser: players[Math.floor(rand() * players.length)] ?? "",
    topicChoices: shuffle(SURVEY_QUESTIONS, rand).slice(0, 3),
    topic: "",
    picks: unuborePicks(players.length),
    votes: {},
    guesses: {},
    points: {},
    lo: {},
    hi: {},
    revealed: 0,
  };
}

/** 1st place gets `picks` points, 2nd one less, … the last pick 1. Ties share a range of places. */
export function rankUnubore(u: UnuboreState, players: string[]) {
  const points: Record<string, number> = Object.fromEntries(players.map((id) => [id, 0]));
  for (const ranks of Object.values(u.votes)) ranks.forEach((id, i) => id in points && (points[id] += u.picks - i));
  u.points = points;
  for (const id of players) {
    const above = players.filter((o) => points[o] > points[id]).length;
    const same = players.filter((o) => points[o] === points[id]).length;
    u.lo[id] = above + 1;
    u.hi[id] = above + same;
  }
  u.stage = "reveal";
  u.revealed = 0;
}

/** Positive: rated themselves higher than they came (うぬぼれ). Negative: lower (謙遜). 0: inside their place range. */
export function unuboreGap(u: UnuboreState, id: string): number | null {
  const g = u.guesses[id];
  if (g === undefined) return null;
  if (g < u.lo[id]) return u.lo[id] - g;
  if (g > u.hi[id]) return u.hi[id] - g;
  return 0;
}

/** The most overconfident lose; exact guesses win, or else the smallest miss. Too modest is neither. */
export function judgeUnubore(u: UnuboreState, players: string[]) {
  const gaps = players.map((id) => ({ id, gap: unuboreGap(u, id) })).filter((x): x is { id: string; gap: number } => x.gap !== null);
  const maxOver = Math.max(0, ...gaps.map((x) => x.gap));
  const losers = maxOver > 0 ? gaps.filter((x) => x.gap === maxOver).map((x) => x.id) : [];
  const rest = gaps.filter((x) => !losers.includes(x.id));
  const best = Math.min(...rest.map((x) => Math.abs(x.gap)));
  const winners = rest.filter((x) => Math.abs(x.gap) === best).map((x) => x.id);
  return { winners, losers };
}

/** Lowest place first, for announcing one by one. */
export function unuboreOrder(u: UnuboreState, players: string[]): string[] {
  return [...players].sort((a, b) => (u.lo[b] ?? 0) - (u.lo[a] ?? 0));
}

// ---------------- だいたい当てクイズ ----------------

export const APPROX_MIN = 2;
export const APPROX_QUESTION_CHOICES = [3, 5];

/** Only questions with a fixed, well-established answer. */
export const APPROX_QUESTIONS: { q: string; unit: string; answer: number }[] = [
  { q: "東京タワーの高さは？", unit: "m", answer: 333 },
  { q: "東京スカイツリーの高さは？", unit: "m", answer: 634 },
  { q: "富士山の高さは？", unit: "m", answer: 3776 },
  { q: "エベレストの高さは？（2020年の測量）", unit: "m", answer: 8849 },
  { q: "フルマラソンの距離は？", unit: "m", answer: 42195 },
  { q: "1日は何秒？", unit: "秒", answer: 86400 },
  { q: "うるう年ではない1年は何時間？", unit: "時間", answer: 8760 },
  { q: "大人の人間の骨は何本？", unit: "本", answer: 206 },
  { q: "大人の歯は親知らずを入れて何本？", unit: "本", answer: 32 },
  { q: "ピアノ（標準的なもの）の鍵盤の数は？", unit: "個", answer: 88 },
  { q: "将棋盤のマスの数は？", unit: "マス", answer: 81 },
  { q: "囲碁の盤（19路）の交点の数は？", unit: "個", answer: 361 },
  { q: "ルービックキューブ（3×3）の表面の色マスは全部で？", unit: "マス", answer: 54 },
  { q: "サイコロの1〜6の目の点を全部足すと？", unit: "", answer: 21 },
  { q: "トランプはジョーカーを除いて何枚？", unit: "枚", answer: 52 },
  { q: "漢字「鬱」の画数は？", unit: "画", answer: 29 },
  { q: "日本国憲法は第何条まで？", unit: "条", answer: 103 },
  { q: "山手線の駅の数は？", unit: "駅", answer: 30 },
  { q: "日本で一番長い川、信濃川の長さは？", unit: "km", answer: 367 },
  { q: "日本で一番深い湖、田沢湖の深さは？", unit: "m", answer: 423 },
  { q: "一升瓶には何ミリリットル入る？", unit: "ml", answer: 1800 },
  { q: "月までの平均距離は？", unit: "km", answer: 384400 },
  { q: "地球の赤道の一周の長さは？", unit: "km", answer: 40075 },
  { q: "光は1秒間に何km進む？", unit: "km", answer: 299792 },
  { q: "自由の女神の高さは台座を入れて？", unit: "m", answer: 93 },
  { q: "1マイルは何メートル？（小数点以下切り捨て）", unit: "m", answer: 1609 },
  { q: "サッカーのゴールの横幅は？（約）", unit: "cm", answer: 732 },
  { q: "野球のホームベースから一塁までの距離は？（約）", unit: "cm", answer: 2743 },
  { q: "1万円札の横の長さは？", unit: "mm", answer: 160 },
  { q: "日本の郵便番号は何けた？", unit: "けた", answer: 7 },
  { q: "東京スカイツリーより高い、ドバイのブルジュ・ハリファの高さは？（公式の高さ）", unit: "m", answer: 828 },
  { q: "パリのエッフェル塔の高さは？（2022年からのアンテナ込み）", unit: "m", answer: 330 },
  { q: "大阪の通天閣の高さは？", unit: "m", answer: 108 },
  { q: "大阪のあべのハルカスの高さは？", unit: "m", answer: 300 },
  { q: "横浜ランドマークタワーの高さは？", unit: "m", answer: 296 },
  { q: "茨城県の牛久大仏の高さは？（台座込み）", unit: "m", answer: 120 },
  { q: "東京ディズニーランドのシンデレラ城の高さは？", unit: "m", answer: 51 },
  { q: "日本で2番目に高い山、北岳の高さは？", unit: "m", answer: 3193 },
  { q: "アフリカで一番高い山、キリマンジャロの高さは？", unit: "m", answer: 5895 },
  { q: "アルプスのマッターホルンの高さは？", unit: "m", answer: 4478 },
  { q: "和歌山県の那智の滝の落差は？", unit: "m", answer: 133 },
  { q: "栃木県の華厳の滝の落差は？", unit: "m", answer: 97 },
  { q: "本州と淡路島をつなぐ明石海峡大橋の全長は？", unit: "m", answer: 3911 },
  { q: "青函トンネルの全長は？（四捨五入）", unit: "km", answer: 54 },
  { q: "日本で2番目に長い川、利根川の長さは？", unit: "km", answer: 322 },
  { q: "琵琶湖の面積は？（約）", unit: "km²", answer: 669 },
  { q: "琵琶湖の一番深いところは？（約）", unit: "m", answer: 104 },
  { q: "東京ドームの広さ（建築面積）は？", unit: "m²", answer: 46755 },
  { q: "東海道新幹線の駅は全部で何駅？（東京と新大阪も入れて）", unit: "駅", answer: 17 },
  { q: "東海道新幹線、東京〜新大阪の営業キロは？（四捨五入）", unit: "km", answer: 553 },
  { q: "国連に加盟している国の数は？（2021年時点）", unit: "か国", answer: 193 },
  { q: "地球の直径は？（赤道で測って、約）", unit: "km", answer: 12756 },
  { q: "月の直径は？（約）", unit: "km", answer: 3474 },
  { q: "木星が太陽を1周するのに何年かかる？（約）", unit: "年", answer: 12 },
  { q: "海王星が太陽を1周するのに何年かかる？（約）", unit: "年", answer: 165 },
  { q: "太陽の光が地球に届くまで何秒？（約）", unit: "秒", answer: 499 },
  { q: "空気中の音は1秒間に何m進む？（15℃、約）", unit: "m", answer: 340 },
  { q: "ハレー彗星は約何年ごとに地球に近づく？", unit: "年", answer: 75 },
  { q: "ハレー彗星が次に地球に近づくのは西暦何年？", unit: "年", answer: 2061 },
  { q: "人間の染色体は何本？", unit: "本", answer: 46 },
  { q: "子どもの歯（乳歯）は全部で何本？", unit: "本", answer: 20 },
  { q: "大人の犬の歯は何本？", unit: "本", answer: 42 },
  { q: "大人の猫の歯は何本？", unit: "本", answer: 30 },
  { q: "ゾウの妊娠期間は約何か月？", unit: "か月", answer: 22 },
  { q: "イカの心臓の数とタコの足の数を足すと？", unit: "", answer: 11 },
  { q: "1円玉の直径は？", unit: "mm", answer: 20 },
  { q: "500円玉の直径は？", unit: "mm", answer: 26.5 },
  { q: "500円玉の重さは？", unit: "g", answer: 7.1 },
  { q: "10円玉の重さは？", unit: "g", answer: 4.5 },
  { q: "千円札の横の長さは？", unit: "mm", answer: 150 },
  { q: "麻雀牌は全部で何枚？（花牌・予備は除く）", unit: "枚", answer: 136 },
  { q: "花札は全部で何枚？", unit: "枚", answer: 48 },
  { q: "将棋の駒は2人分あわせて何枚？", unit: "枚", answer: 40 },
  { q: "チェスの駒は2人分あわせて何個？", unit: "個", answer: 32 },
  { q: "ダーツ3本で取れる最高得点は？", unit: "点", answer: 180 },
  { q: "ボウリングで全部ストライクを取ると何点？", unit: "点", answer: 300 },
  { q: "ボウリングの投げる線から先頭のピンまでの距離は？（約）", unit: "cm", answer: 1829 },
  { q: "バスケットゴールのリングの高さは？", unit: "cm", answer: 305 },
  { q: "バスケットゴールのリングの内側の直径は？", unit: "cm", answer: 45 },
  { q: "バレーボールのネットの高さは？（一般男子）", unit: "cm", answer: 243 },
  { q: "卓球台の長さは？", unit: "cm", answer: 274 },
  { q: "卓球台の高さは？（床から）", unit: "cm", answer: 76 },
  { q: "大相撲の土俵の円の直径は？", unit: "cm", answer: 455 },
  { q: "野球の硬式ボールの縫い目はいくつ？", unit: "個", answer: 108 },
  { q: "甲子園球場のホームベースから両翼までの距離は？", unit: "m", answer: 95 },
  { q: "富士山を描いた葛飾北斎の「富嶽三十六景」、実は全部で何枚？", unit: "枚", answer: 46 },
  { q: "源氏物語は全部で何帖（じょう）？", unit: "帖", answer: 54 },
  { q: "お琴（箏）の弦は何本？", unit: "本", answer: 13 },
  { q: "カジノのルーレット（ヨーロピアン）の数字のマスはいくつ？", unit: "個", answer: 37 },
  { q: "初代「ポケットモンスター 赤・緑」のポケモンは全部で何種類？（ミュウも入れて）", unit: "種類", answer: 151 },
  { q: "初代ウォークマンの発売当時の値段は？", unit: "円", answer: 33000 },
  { q: "チキンラーメンの発売当時の値段は？", unit: "円", answer: 35 },
  { q: "チキンラーメンが発売されたのは西暦何年？", unit: "年", answer: 1958 },
  { q: "カップヌードルが発売されたのは西暦何年？", unit: "年", answer: 1971 },
  { q: "初代ファミコンが発売されたのは西暦何年？", unit: "年", answer: 1983 },
  { q: "初代ウォークマンが発売されたのは西暦何年？", unit: "年", answer: 1979 },
  { q: "東京ディズニーランドが開園したのは西暦何年？", unit: "年", answer: 1983 },
  { q: "甲子園球場ができたのは西暦何年？", unit: "年", answer: 1924 },
  { q: "エッフェル塔が完成したのは西暦何年？", unit: "年", answer: 1889 },
  { q: "1週間は何時間？", unit: "時間", answer: 168 },
  { q: "1週間は何秒？", unit: "秒", answer: 604800 },
  { q: "うるう年ではない1年は何分？", unit: "分", answer: 525600 },
  { q: "1から100までの数字を全部足すと？", unit: "", answer: 5050 },
  { q: "九九の答え81個を全部足すと？", unit: "", answer: 2025 },
  { q: "2を10回かけると？（2×2×2…）", unit: "", answer: 1024 },
  { q: "トランプ52枚の数字を全部足すと？（Jは11、Qは12、Kは13）", unit: "", answer: 364 },
  { q: "10人が全員と1回ずつ乾杯すると、乾杯は全部で何回？", unit: "回", answer: 45 },
  { q: "5人が横一列に並ぶ並び方は何通り？", unit: "通り", answer: 120 },
  { q: "4けたの暗証番号は全部で何通り？", unit: "通り", answer: 10000 },
  { q: "石油の1バレルは何リットル？（約）", unit: "L", answer: 159 },
  { q: "1貫は何グラム？", unit: "g", answer: 3750 },
];

/** Units that are easy to mix up, spelled out with how they convert. The others (本, 枚, 年…) are clear as they are. */
export const APPROX_UNITS: Record<string, { name: string; hint?: string }> = {
  mm: { name: "ミリメートル", hint: "1cm＝10mm" },
  cm: { name: "センチメートル", hint: "1m＝100cm" },
  m: { name: "メートル", hint: "1km＝1,000m" },
  km: { name: "キロメートル", hint: "1km＝1,000m" },
  "m²": { name: "平方メートル", hint: "1辺1mの正方形＝1m²" },
  "km²": { name: "平方キロメートル", hint: "1辺1kmの正方形＝1km²" },
  g: { name: "グラム", hint: "1kg＝1,000g" },
  ml: { name: "ミリリットル", hint: "1L＝1,000ml" },
  L: { name: "リットル" },
};

export function startApprox(questions: number, players: string[], rand: Rand, teams: TeamMap | null = null): ApproxState {
  return {
    teams,
    by: {},
    config: { questions },
    items: shuffle(APPROX_QUESTIONS, rand).slice(0, questions),
    index: 0,
    answers: {},
    revealed: false,
    scores: Object.fromEntries((teams ? TEAMS : players).map((id) => [id, 0])),
    history: [],
  };
}

/** Who gives an answer: every player, or in チーム戦 each team. */
export function approxSides(a: ApproxState, players: string[]): string[] {
  return a.teams ? TEAMS : players;
}

/** Closest gets +1 and farthest −1 (ties share it); in チーム戦 only the closer team's +1. Everyone the same distance: nothing. */
export function revealApprox(a: ApproxState, participants: string[]) {
  const players = approxSides(a, participants);
  const answer = a.items[a.index].answer;
  const dist = (id: string) => (a.answers[id] === undefined ? Infinity : Math.abs(a.answers[id] - answer));
  const ds = players.map(dist);
  const min = Math.min(...ds);
  const max = Math.max(...ds);
  if (min !== max) {
    for (const id of players) {
      if (dist(id) === min) a.scores[id] = (a.scores[id] ?? 0) + 1;
      if (dist(id) === max && !a.teams) a.scores[id] = (a.scores[id] ?? 0) - 1;
    }
  }
  a.history?.push({ ...a.answers });
  a.revealed = true;
}

/** 個人戦 is judged by the points alone; in チーム戦 the team with more points wins. */
export function judgeApproxTeams(a: ApproxState, players: string[]) {
  return judgeTeamWin(a.teams!, players, higherTeam(a.scores.A, a.scores.B));
}

// ---------------- 傾けバランス ----------------

export const TILT_MIN = 2;
export const TILT_COUNTDOWN_MS = 3_000;
export const TILT_LIMIT_MS = 60_000;

export function startTiltPlay(t: TiltState, now: number) {
  t.stage = "play";
  t.startAt = now + TILT_COUNTDOWN_MS;
  t.endsAt = t.startAt + TILT_LIMIT_MS;
}

/** The circle stays full size for a moment, then shrinks steadily until the time limit. */
export const TILT_SHRINK_FROM_MS = 5_000;
export const TILT_MIN_RADIUS = 0.3;

/** How far from the center the ball may go before it falls (1 = the full-size circle). */
export function tiltRadius(elapsedMs: number): number {
  const k = Math.min(1, Math.max(0, (elapsedMs - TILT_SHRINK_FROM_MS) / (TILT_LIMIT_MS - TILT_SHRINK_FROM_MS)));
  return 1 - k * (1 - TILT_MIN_RADIUS);
}

export function tiltWind(elapsedMs: number): number {
  return 0.15 + Math.max(0, elapsedMs / 1000) * 0.03;
}

/** angle: where the wind blows toward now. target: where it's turning to. nextAt: when it picks a new direction (elapsed ms). */
export interface TiltGust {
  angle: number;
  target: number;
  nextAt: number;
}

const TILT_TURN_SPEED = 2.5; // radians a second

/** The wind holds a direction for 3-5 seconds at first (1.5-2.5 by the end), then swings 60-180 degrees either way. */
export function turnWind(w: TiltGust, elapsedMs: number, dt: number, rand: Rand) {
  if (elapsedMs >= w.nextAt) {
    if (w.nextAt > 0) w.target = w.angle + (rand() < 0.5 ? -1 : 1) * (Math.PI / 3) * (1 + 2 * rand());
    const calm = 1 - 0.5 * Math.min(1, elapsedMs / TILT_LIMIT_MS);
    w.nextAt = elapsedMs + (3000 + 2000 * rand()) * calm;
  }
  const left = w.target - w.angle;
  w.angle += Math.sign(left) * Math.min(Math.abs(left), TILT_TURN_SPEED * dt);
}

/** Still balancing: in the round and hasn't dropped the ball. */
export function tiltStanding(t: TiltState, players: string[]): string[] {
  return players.filter((id) => !t.falls.some((f) => f.id === id));
}

/** Who gets to see `from`'s ball: everyone who isn't balancing themselves. Null when it shouldn't be passed on. */
export function relayTilt(s: RoomState, from: string, msg: TiltPos): { to: string[]; pos: TiltPos } | null {
  const g = s.game;
  if (s.phase !== "playing" || !g) return null;
  // In the relay of 裏切り者は誰だ！ one person balances and everyone else watches.
  const relay = g.traitor?.mission?.kind === "tilt" ? missionPlayer(g.traitor) : null;
  if (!relay && g.tilt?.stage !== "play") return null;
  const standing = relay ? [relay] : tiltStanding(g.tilt!, g.participants);
  if (!standing.includes(from)) return null;
  const { x, y, wind } = msg;
  if (![x, y, wind].every((n) => Number.isFinite(n))) return null;
  const clamp = (n: number) => Math.max(-1, Math.min(1, n));
  return { to: s.players.map((p) => p.id).filter((id) => !standing.includes(id)), pos: { x: clamp(x), y: clamp(y), wind } };
}

export function tiltTeamStanding(t: TiltState, players: string[], team: Team): number {
  return tiltStanding(t, players).filter((id) => t.teams![id] === team).length;
}

/** One person is left (with `oneLoss`, one has dropped it), or in チーム戦 one team has nobody left. */
export function tiltOver(t: TiltState, players: string[], oneLoss = false): boolean {
  if (t.teams) return TEAMS.some((team) => tiltTeamStanding(t, players, team) === 0);
  return t.falls.length >= (oneLoss ? 1 : players.length - 1);
}

/** チーム戦: the team with more people still balancing wins. 個人戦: first to drop the ball loses; whoever is still holding on wins. Nobody fell: no result. */
export function judgeTilt(t: TiltState, players: string[]) {
  if (t.falls.length === 0) return { winners: [], losers: [] };
  if (t.teams) return judgeTeamWin(t.teams, players, higherTeam(tiltTeamStanding(t, players, "A"), tiltTeamStanding(t, players, "B")));
  const fell = new Set(t.falls.map((f) => f.id));
  const standing = players.filter((id) => !fell.has(id));
  return { winners: standing.length ? standing : [t.falls[t.falls.length - 1].id], losers: [t.falls[0].id] };
}

// ---------------- マジカルバナナ ----------------

export const BANANA_MIN = 3;

export const BANANA_WORDS = [
  "バナナ", "りんご", "ビール", "海", "夏", "サンタクロース", "富士山", "ラーメン", "猫", "雪",
  "学校", "カレー", "電車", "お寿司", "花火", "パンダ", "東京", "コーヒー", "サッカー", "雷",
  "誕生日", "温泉", "カラオケ", "宇宙", "焼き肉", "おばけ", "トマト", "月", "犬", "お正月",
  "みかん", "チョコレート", "アイス", "パン", "たまご", "チーズ", "おにぎり", "ハンバーガー", "たこ焼き", "納豆",
  "お茶", "牛乳", "ワイン", "からし", "にんにく", "ポテトチップス", "うどん", "ピザ", "おもち", "わたあめ",
  "ゾウ", "ペンギン", "うさぎ", "ライオン", "金魚", "カエル", "クジラ", "恐竜", "セミ", "カラス",
  "冬", "春", "秋", "朝", "夜", "雨", "虹", "星", "太陽", "風",
  "山", "川", "森", "砂漠", "島", "北海道", "沖縄", "京都", "アメリカ", "フランス",
  "会社", "病院", "コンビニ", "遊園地", "動物園", "図書館", "お風呂", "トイレ", "公園", "映画館",
  "飛行機", "新幹線", "自転車", "ロケット", "船", "タクシー", "信号", "駅", "地図", "旅行",
  "スマホ", "テレビ", "時計", "メガネ", "傘", "帽子", "くつ", "布団", "せっけん", "消しゴム",
  "野球", "相撲", "マラソン", "ダンス", "ピアノ", "ギター", "マンガ", "じゃんけん", "折り紙", "キャンプ",
  "忍者", "侍", "王様", "お医者さん", "アイドル", "赤ちゃん", "宇宙人", "桃太郎", "魔女", "ロボット",
  "クリスマス", "ハロウィン", "夏休み", "結婚式", "運動会", "宝くじ", "お年玉", "宿題", "給料日", "初恋",
];

export function pickBananaWord(current: string, rand: Rand): string {
  const pool = BANANA_WORDS.filter((w) => w !== current);
  return pool[Math.floor(rand() * pool.length)];
}

// ---------------- 色だまし ----------------

export const STROOP_MIN = 2;
export const STROOP_QUESTION_CHOICES = [5, 10];
export const STROOP_LEAD_MS = 1_500;
export const STROOP_ANSWER_MS = 5_000;
export const STROOP_REVEAL_MS = 2_500;

export const STROOP_COLORS = [
  { id: "red", name: "あか", hex: "#E63946" },
  { id: "blue", name: "あお", hex: "#1F5FD6" },
  { id: "yellow", name: "きいろ", hex: "#F2B705" },
  { id: "green", name: "みどり", hex: "#14A44D" },
  { id: "black", name: "くろ", hex: "#1E1E24" },
] as const;
export type StroopColor = (typeof STROOP_COLORS)[number]["id"];

/** The word and its ink never match; the right answer (the ink) is always among the 4 choices, as is the word. */
export function makeStroopQuestion(rand: Rand): StroopQuestion {
  const ids = STROOP_COLORS.map((c) => c.id);
  const [ink, word, ...rest] = shuffle(ids, rand);
  return { word, ink, choices: shuffle([ink, word, ...rest.slice(0, 2)], rand) };
}

export function startStroop(questions: number, players: string[], now: number, rand: Rand): StroopState {
  return {
    config: { questions },
    index: 0,
    q: makeStroopQuestion(rand),
    showAt: now + STROOP_LEAD_MS,
    endsAt: now + STROOP_LEAD_MS + STROOP_ANSWER_MS,
    nextAt: 0,
    answers: {},
    revealed: false,
    scores: Object.fromEntries(players.map((id) => [id, 0])),
  };
}

/** The first right answer scores 2, other right answers 1, wrong or none 0. */
export function revealStroop(st: StroopState, now: number) {
  const right = Object.entries(st.answers)
    .filter(([, a]) => a.choice === st.q.ink)
    .sort((a, b) => a[1].ms - b[1].ms);
  right.forEach(([id], i) => (st.scores[id] = (st.scores[id] ?? 0) + (i === 0 ? 2 : 1)));
  st.revealed = true;
  st.nextAt = now + STROOP_REVEAL_MS;
}

export function nextStroop(st: StroopState, now: number, rand: Rand) {
  st.index++;
  st.q = makeStroopQuestion(rand);
  st.showAt = now + STROOP_LEAD_MS;
  st.endsAt = st.showAt + STROOP_ANSWER_MS;
  st.answers = {};
  st.revealed = false;
  st.nextAt = 0;
}

// ---------------- 数字タッチ ----------------

export const NUMTOUCH_MIN = 2;
export const NUMTOUCH_COUNT = 20;
export const NUMTOUCH_LEAD_MS = 3_000;
export const NUMTOUCH_LIMIT_MS = 60_000;
/** Added to the time for every wrong number touched. */
export const NUMTOUCH_MISS_MS = 1_000;

export function startNumTouch(now: number, rand: Rand, players: string[] = [], teams: TeamMap | null = null): NumTouchState {
  const layout = shuffle(
    Array.from({ length: NUMTOUCH_COUNT }, (_, i) => i + 1),
    rand,
  );
  return {
    layout,
    teams: teams && dealNumbers(layout, splitTeams(players, teams)),
    startAt: now + NUMTOUCH_LEAD_MS,
    endsAt: now + NUMTOUCH_LEAD_MS + (teams ? NUMTOUCH_TEAM_LIMIT_MS : NUMTOUCH_LIMIT_MS),
    times: {},
    misses: {},
  };
}

/** Fastest (including the seconds added for misses) wins; the slowest (anyone who didn't finish counts as slowest) loses. */
export function judgeNumTouch(n: NumTouchState, players: string[]) {
  if (n.teams) {
    const teams = Object.fromEntries(n.teams.flatMap((t) => t.members.map((id) => [id, t.team])));
    return judgeTeamWin(teams, players, numTouchWinner(n.teams));
  }
  const t = (id: string) => n.times[id] ?? Infinity;
  const vals = players.map(t);
  const best = Math.min(...vals);
  const worst = Math.max(...vals);
  if (best === worst) return { winners: [], losers: [] };
  return { winners: players.filter((id) => t(id) === best), losers: players.filter((id) => t(id) === worst) };
}
