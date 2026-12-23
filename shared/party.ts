// Logic for ドキドキ爆弾, ワードウルフ, NGワードゲーム and 匿名アンケート.
// Each start/judge function is pure; room.ts wires them to messages.

import { toHiragana } from "./shiritori";
import type { BombConfig, BombState, NgConfig, NgState, SurveyConfig, SurveyState, WolfConfig, WolfState } from "./types";

type Rand = () => number;

function shuffle<T>(items: T[], rand: Rand): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const choose = <T>(value: T, choices: readonly T[], fallback: T): T => (choices.includes(value) ? value : fallback);

// ---------------- ドキドキ爆弾 ----------------

export const BOMB_TILE_CHOICES = [12, 16, 20];

export function startBomb(config: BombConfig, players: string[], rand: Rand): BombState {
  const tiles = choose(config.tiles, BOMB_TILE_CHOICES, 16);
  return { config: { tiles }, order: shuffle(players, rand), bomb: Math.floor(rand() * tiles), opened: [] };
}

export function bombTurn(b: BombState): string {
  return b.order[b.opened.length % b.order.length];
}

export function bombExploded(b: BombState): boolean {
  return b.opened.some((o) => o.tile === b.bomb);
}

export function judgeBomb(b: BombState) {
  const hit = b.opened.find((o) => o.tile === b.bomb);
  if (!hit) return { winners: [], losers: [] };
  return { winners: b.order.filter((id) => id !== hit.playerId), losers: [hit.playerId] };
}

// ---------------- ワードウルフ ----------------

export const WOLF_MIN = 3;
export const WOLF_MINUTE_CHOICES = [2, 3, 5];

/**
 * A game uses any two words of one group. Two kinds of groups, about equally likely:
 * - three different kinds of things that share one trait (in the comment), so the talk overlaps
 *   but your own word doesn't give the other away
 * - classic pairs of similar things (いぬ/ねこ)
 * Written in kana, and without a common second name, since a caught wolf types the citizens' word.
 */
export const WOLF_GROUPS: string[][] = [
  ["こたつ", "おんせん", "みそしる"], // あたたまる
  ["びょういん", "ゆうえんち", "くうこう"], // 並ぶ・待つ
  ["ジェットコースター", "こくはく", "ちゅうしゃ"], // 直前がドキドキ
  ["はなび", "せみ", "かみなり"], // 夏・音が大きい
  ["コーヒー", "シャワー", "ラジオたいそう"], // 朝・目が覚める
  ["わたあめ", "ひつじ", "まくら"], // ふわふわ
  ["ガチャ", "おみくじ", "ふくぶくろ"], // 何が出るか楽しみ
  ["おとしだま", "ボーナス", "ラブレター"], // もらうとうれしい
  ["そつぎょうしき", "しつれん", "たまねぎ"], // 涙が出る
  ["にんにく", "なっとう", "くつした"], // におう
  ["しゅうでん", "ラーメン", "ホラーえいが"], // 夜遅く
  ["かきごおり", "プール", "せんぷうき"], // 夏・涼しい
  ["ゴキブリ", "おばけ", "へび"], // 出たら逃げる
  ["ダイエット", "にっき", "えいかいわ"], // 三日坊主
  ["トマト", "ポスト", "しょうぼうしゃ"], // 赤い
  ["バナナ", "ひよこ", "カレー"], // 黄色い
  ["かんらんしゃ", "ひこうき", "スカイツリー"], // 高い・景色がいい
  ["もち", "チーズ", "ガム"], // のびる
  ["かさ", "さいふ", "しゅくだい"], // 忘れると困る
  ["パンダ", "ピアノ", "オセロ"], // 白と黒
  ["ビール", "シャンプー", "はみがき"], // 泡が出る
  ["けっこんしき", "めんせつ", "せいじんしき"], // きちんとした服
  ["シャボンだま", "ちょうちょ", "ふうせん"], // ふわっと飛ぶ
  ["はなみ", "うんどうかい", "キャンプ"], // 外・天気が大事
  ["じゅぎょう", "しんかんせん", "びよういん"], // 座っていると眠くなる
  ["へそくり", "うわき", "すっぴん"], // バレたくない
  ["ふつかよい", "まんいんでんしゃ", "マラソン"], // つらい
  ["とうふ", "ゆきだるま", "ソフトクリーム"], // 白くて冷たい
  ["いびき", "あかちゃん", "こうじ"], // うるさくて眠れない
  ["つめ", "ケーキ", "スイカ"], // 切る
  // Classic pairs
  ["うどん", "そば"],
  ["ラーメン", "つけめん"],
  ["コーヒー", "こうちゃ"],
  ["ビール", "ハイボール"],
  ["いぬ", "ねこ"],
  ["すし", "やきにく"],
  ["カレー", "シチュー"],
  ["なつやすみ", "ふゆやすみ"],
  ["ディズニーランド", "ユニバ"],
  ["コンビニ", "スーパー"],
  ["うみ", "プール"],
  ["サッカー", "バスケ"],
  ["きのこのやま", "たけのこのさと"],
  ["からあげ", "とんかつ"],
  ["マクドナルド", "モスバーガー"],
  ["インスタ", "ティックトック"],
  ["おんせん", "サウナ"],
  ["カラオケ", "ボウリング"],
  ["パン", "ごはん"],
  ["いちご", "さくらんぼ"],
  ["バレンタイン", "クリスマス"],
  ["ひこうき", "しんかんせん"],
  ["えいが", "ドラマ"],
  ["やきとり", "おでん"],
  ["ゆうえんち", "どうぶつえん"],
  ["ラブレター", "ねんがじょう"],
  ["たこやき", "おこのみやき"],
  ["アイス", "かきごおり"],
  ["にちようび", "どようび"],
  ["キャンプ", "バーベキュー"],
];

export function startWolf(config: WolfConfig, players: string[], now: number, rand: Rand): WolfState {
  const talkMinutes = choose(config.talkMinutes, WOLF_MINUTE_CHOICES, 3);
  const group = WOLF_GROUPS[Math.floor(rand() * WOLF_GROUPS.length)];
  const [majorityWord, minorityWord] = shuffle(group, rand);
  const wolves = shuffle(players, rand).slice(0, players.length >= 7 ? 2 : 1);
  const words: Record<string, string> = {};
  for (const id of players) words[id] = wolves.includes(id) ? minorityWord : majorityWord;
  return {
    config: { talkMinutes },
    stage: "talk",
    words,
    wolves,
    majorityWord,
    minorityWord,
    talkEndsAt: now + talkMinutes * 60_000,
    votes: {},
    votedOut: null,
    wolfGuess: null,
  };
}

/** Counts the votes. Returns the one player with the most votes, or null on a tie. */
export function tallyWolf(votes: Record<string, string>): string | null {
  const counts = new Map<string, number>();
  for (const t of Object.values(votes)) counts.set(t, (counts.get(t) ?? 0) + 1);
  const max = Math.max(0, ...counts.values());
  const top = [...counts].filter(([, n]) => n === max).map(([id]) => id);
  return max > 0 && top.length === 1 ? top[0] : null;
}

export function guessIsRight(w: WolfState, guess: string): boolean {
  const g = toHiragana(guess);
  return g !== null && w.majorityWord !== null && g === toHiragana(w.majorityWord);
}

/** Wolves win when the vote ties, a citizen is voted out, or a caught wolf guesses the citizens' word. */
export function wolvesWin(w: WolfState): boolean {
  if (!w.votedOut || !w.wolves.includes(w.votedOut)) return true;
  return w.wolfGuess !== null && guessIsRight(w, w.wolfGuess);
}

export function judgeWolf(w: WolfState, players: string[]) {
  const wolves = players.filter((id) => w.wolves.includes(id));
  const citizens = players.filter((id) => !w.wolves.includes(id));
  return wolvesWin(w) ? { winners: wolves, losers: citizens } : { winners: citizens, losers: wolves };
}

// ---------------- NGワードゲーム ----------------

export const NG_MIN = 3;
export const NG_MINUTE_CHOICES = [5, 10, 15];

/** Everyday words that come up naturally in conversation. */
export const NG_WORDS = [
  "まじ", "やばい", "えー", "たしかに", "なるほど", "ほんとに", "いや", "でも", "すごい", "かわいい",
  "おいしい", "うん", "ちょっと", "とりあえず", "なんか", "わかる", "めっちゃ", "それな", "おつかれ", "かんぱい",
  "ビール", "おかわり", "あれ", "だれ", "なに", "いつ", "どこ", "なんで", "しごと", "やすみ",
  "あした", "きょう", "きのう", "さいきん", "むかし", "ねむい", "さむい", "あつい", "おなか", "たのしい",
  "ごめん", "ありがとう", "おねがい", "だいじょうぶ", "ほんと", "うそ", "すき", "きらい", "スマホ", "LINE",
  "テレビ", "ゲーム", "おかね", "でんしゃ", "えき", "いえ", "かれし", "かのじょ", "ともだち", "せんぱい",
];

export function startNg(config: NgConfig, players: string[], now: number, rand: Rand): NgState {
  const minutes = choose(config.minutes, NG_MINUTE_CHOICES, 10);
  const words = shuffle(NG_WORDS, rand);
  const byPlayer: Record<string, string> = {};
  players.forEach((id, i) => (byPlayer[id] = words[i % words.length]));
  return { config: { minutes }, words: byPlayer, out: [], endsAt: now + minutes * 60_000 };
}

export function ngAlive(n: NgState, players: string[]): string[] {
  return players.filter((id) => !n.out.some((o) => o.playerId === id));
}

export function judgeNg(n: NgState, players: string[]) {
  return { winners: ngAlive(n, players), losers: players.filter((id) => n.out.some((o) => o.playerId === id)) };
}

// ---------------- 匿名アンケート ----------------

export const SURVEY_MIN = 3;
export const SURVEY_QUESTION_CHOICES = [3, 5];

export const SURVEY_QUESTIONS = [
  "この中で一番モテそうなのは？",
  "この中で一番お金持ちになりそうなのは？",
  "この中で一番寝坊しそうなのは？",
  "この中で一番泣き上戸なのは？",
  "この中で一番秘密が多そうなのは？",
  "この中で一番結婚が早そうなのは？",
  "この中で一番方向音痴なのは？",
  "この中で一番忘れ物が多そうなのは？",
  "この中で一番料理が上手そうなのは？",
  "この中で一番怒らせると怖いのは？",
  "この中で一番無人島で生き残れそうなのは？",
  "この中で一番芸能人になれそうなのは？",
  "この中で一番サプライズが上手そうなのは？",
  "この中で一番スマホを見ている時間が長そうなのは？",
  "この中で一番ギャップがあるのは？",
  "この中で一番宝くじが当たりそうなのは？",
  "この中で一番ノリがいいのは？",
  "この中で一番聞き上手なのは？",
  "この中で一番朝に強そうなのは？",
  "この中で一番ゾンビ映画で最後まで生き残りそうなのは？",
  "この中で一番カラオケで盛り上げてくれるのは？",
  "この中で一番遅刻しそうなのは？",
  "この中で一番社長になりそうなのは？",
  "この中で一番おばあちゃん・おじいちゃんになっても変わらなそうなのは？",
  "この中で一番ドラマの主人公っぽいのは？",
];

export function startSurvey(config: SurveyConfig, rand: Rand): SurveyState {
  const questions = choose(config.questions, SURVEY_QUESTION_CHOICES, 3);
  return { config: { questions }, questions: shuffle(SURVEY_QUESTIONS, rand).slice(0, questions), index: 0, votes: {}, revealed: false, history: [] };
}

export function countVotes(votes: Record<string, string>): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const t of Object.values(votes)) counts[t] = (counts[t] ?? 0) + 1;
  return counts;
}
