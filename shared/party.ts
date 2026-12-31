// Logic for ドキドキ爆弾, ワードウルフ, NGワードゲーム and 匿名アンケート.
// Each start/judge function is pure; room.ts wires them to messages.

import { freshFirst, pickFresh, type Seen } from "./fresh";
import { toHiragana } from "./shiritori";
import { higherTeam, judgeTeamWin, TEAMS } from "./teamplay";
import type { BombConfig, BombState, NgConfig, NgMode, NgState, SurveyConfig, SurveyState, Team, WolfConfig, WolfState } from "./types";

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
  return { config: { tiles }, order: [...players], bomb: Math.floor(rand() * tiles), opened: [] };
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
export const WOLF_TOPIC_CHOICES = [2, 3];
/** With three words. Two wolves and at least two people who share a word. */
export const WOLF_THREE_MIN = 4;

/**
 * A game uses any two words of one group, or with 3 topics all three words of a group of the first kind.
 * Two kinds of groups, about equally likely:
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

export function wolfConfig(config: WolfConfig): WolfConfig {
  return { talkMinutes: choose(config.talkMinutes, WOLF_MINUTE_CHOICES, 3), topics: choose(config.topics ?? 2, WOLF_TOPIC_CHOICES, 2) };
}

export function startWolf(config: WolfConfig, players: string[], now: number, rand: Rand, seen?: Seen): WolfState {
  const { talkMinutes, topics } = wolfConfig(config);
  const three = topics === 3;
  // `seen` holds positions in WOLF_GROUPS, so the pairs are skipped here.
  const group = pickFresh(WOLF_GROUPS, rand, seen, three ? (g) => g.length < 3 : undefined);
  const [majorityWord, minorityWord, thirdWord] = shuffle(group, rand);
  const wolves = shuffle(players, rand).slice(0, three || players.length >= 7 ? 2 : 1);
  const words: Record<string, string> = {};
  for (const id of players) words[id] = !wolves.includes(id) ? majorityWord : three && id === wolves[1] ? thirdWord : minorityWord;
  return {
    config: { talkMinutes, topics },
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
export const NG_MODES: NgMode[] = ["solo", "team", "secret"];
/** With fewer, one アウト would give both teams away. */
export const NG_SECRET_MIN = 4;
/** 1人負けたら終わり: how long an アウト can be taken back before the game ends. */
export const NG_UNDO_MS = 6_000;

/** Everyday words that come up naturally in conversation. */
export const NG_WORDS = [
  "まじ", "やばい", "えー", "たしかに", "なるほど", "ほんとに", "いや", "でも", "すごい", "かわいい",
  "おいしい", "うん", "ちょっと", "とりあえず", "なんか", "わかる", "めっちゃ", "それな", "おつかれ", "かんぱい",
  "ビール", "おかわり", "あれ", "だれ", "なに", "いつ", "どこ", "なんで", "しごと", "やすみ",
  "あした", "きょう", "きのう", "さいきん", "むかし", "ねむい", "さむい", "あつい", "おなか", "たのしい",
  "ごめん", "ありがとう", "おねがい", "だいじょうぶ", "ほんと", "うそ", "すき", "きらい", "スマホ", "LINE",
  "テレビ", "ゲーム", "おかね", "でんしゃ", "えき", "いえ", "かれし", "かのじょ", "ともだち", "せんぱい",
  "うける", "まって", "むり", "さすが", "ぜったい", "たぶん", "やっぱり", "もちろん", "いいね", "いいよ",
  "そうなんだ", "そうそう", "そういえば", "ていうか", "だから", "だって", "けっこう", "ふつうに", "ぎゃくに", "いちおう",
  "びみょう", "やった", "うれしい", "かなしい", "つかれた", "めんどくさい", "はずかしい", "こわい", "おもしろい", "つまんない",
  "うまい", "まずい", "からい", "あまい", "おおきい", "ちいさい", "たかい", "やすい", "はやい", "おそい",
  "おなじ", "ちがう", "だめ", "すみません", "すいません", "いただきます", "ごちそうさま", "おめでとう", "はじめて", "ひさしぶり",
  "こんど", "つぎ", "さいご", "もういっかい", "あと", "まだ", "もう", "いま", "ぜんぶ", "いっぱい",
  "みず", "おちゃ", "コーヒー", "ハイボール", "からあげ", "ラーメン", "ごはん", "にく", "おかし", "トイレ",
  "でんわ", "しゃしん", "えいが", "おんがく", "カラオケ", "りょこう", "かいもの", "くるま", "こうえん", "てんき",
  "がっこう", "かいしゃ", "じょうし", "バイト", "テスト", "しゅくだい", "べんきょう", "ダイエット", "筋トレ", "おふろ",
  "おかあさん", "おとうさん", "きょうだい", "こども", "せんせい", "けっこん", "こいびと", "モテる", "イケメン", "たんじょうび",
];

export function ngConfig(config: NgConfig): NgConfig {
  return { minutes: choose(config.minutes, NG_MINUTE_CHOICES, 10), mode: choose(config.mode ?? "solo", NG_MODES, "solo") };
}

/** `openTeams` are the teams people chose themselves; secret ones are drawn here. */
export function startNg(config: NgConfig, players: string[], now: number, rand: Rand, openTeams: Record<string, Team> | null = null, seen?: Seen): NgState {
  const { minutes, mode } = ngConfig(config);
  const words = freshFirst(NG_WORDS, rand, seen);
  const byPlayer: Record<string, string> = {};
  players.forEach((id, i) => (byPlayer[id] = words[i % words.length]));
  const teams = mode === "secret" ? Object.fromEntries(shuffle(players, rand).map((id, i) => [id, TEAMS[i % 2]])) : mode === "team" ? openTeams : null;
  return { config: { minutes, mode }, words: byPlayer, out: [], endsAt: now + minutes * 60_000, teams, shown: [] };
}

/** With open teams only the other team knows the word, so only they can call it. */
export function ngCanCall(n: NgState, by: string, target: string): boolean {
  return n.config.mode !== "team" || n.teams?.[by] !== n.teams?.[target];
}

export function ngTeamCount(n: NgState, players: string[], team: Team): { left: number; size: number } {
  const members = players.filter((id) => n.teams?.[id] === team);
  return { left: ngAlive(n, members).length, size: members.length };
}

/** One player is left, or one whole team is out. */
export function ngOver(n: NgState, players: string[]): boolean {
  if (n.teams) return TEAMS.some((t) => ngTeamCount(n, players, t).left === 0);
  return ngAlive(n, players).length <= 1;
}

/** What one phone may see during the game. */
export function viewNg(n: NgState, viewerId: string | null): NgState {
  const mine = viewerId ? n.teams?.[viewerId] : undefined;
  const hidden = (id: string) => id === viewerId || (n.config.mode === "team" && mine !== undefined && n.teams?.[id] === mine);
  const words = Object.fromEntries(Object.entries(n.words).map(([id, w]) => [id, hidden(id) ? null : w]));
  if (n.config.mode !== "secret" || !n.teams) return { ...n, words };
  const known = Object.entries(n.teams).filter(([id]) => id === viewerId || n.shown?.includes(id));
  return { ...n, words, teams: Object.fromEntries(known) };
}

export function ngAlive(n: NgState, players: string[]): string[] {
  return players.filter((id) => !n.out.some((o) => o.playerId === id));
}

export function judgeNg(n: NgState, players: string[]) {
  if (n.teams) {
    // The share still in, compared without dividing so that equal shares are exactly equal.
    const [a, b] = TEAMS.map((t) => ngTeamCount(n, players, t));
    return judgeTeamWin(n.teams, players, higherTeam(a.left * b.size, b.left * a.size));
  }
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
  "この中で一番初対面でもすぐ仲良くなれそうなのは？",
  "この中で一番旅行の計画を立てるのが上手そうなのは？",
  "この中で一番一緒に旅行したら楽しそうなのは？",
  "この中で一番荷物が多そうなのは？",
  "この中で一番部屋がきれいそうなのは？",
  "この中で一番部屋が散らかっていそうなのは？",
  "この中で一番冷蔵庫の中がすごいことになっていそうなのは？",
  "この中で一番衝動買いをしそうなのは？",
  "この中で一番貯金していそうなのは？",
  "この中で一番おごってくれそうなのは？",
  "この中で一番財布をなくしそうなのは？",
  "この中で一番スマホの充電がいつも切れそうなのは？",
  "この中で一番未読メッセージをためていそうなのは？",
  "この中で一番返信が早そうなのは？",
  "この中で一番既読スルーしそうなのは？",
  "この中で一番長文のメッセージを送ってきそうなのは？",
  "この中で一番スタンプだけで返してきそうなのは？",
  "この中で一番写真を撮るのが上手そうなのは？",
  "この中で一番自撮りが上手そうなのは？",
  "この中で一番SNSでバズりそうなのは？",
  "この中で一番動画配信者に向いていそうなのは？",
  "この中で一番お笑い芸人になれそうなのは？",
  "この中で一番アイドルになれそうなのは？",
  "この中で一番声優になれそうなのは？",
  "この中で一番モデルになれそうなのは？",
  "この中で一番学校の先生に向いていそうなのは？",
  "この中で一番名探偵になれそうなのは？",
  "この中で一番スパイに向いていそうなのは？",
  "この中で一番怪盗になれそうなのは？",
  "この中で一番忍者に向いていそうなのは？",
  "この中で一番魔法が使えたらいたずらしそうなのは？",
  "この中で一番宇宙に行っても普通に暮らせそうなのは？",
  "この中で一番タイムマシンがあったら真っ先に乗りそうなのは？",
  "この中で一番前世が王様・お姫様っぽいのは？",
  "この中で一番前世が武士っぽいのは？",
  "この中で一番犬っぽいのは？",
  "この中で一番猫っぽいのは？",
  "この中で一番たぬきっぽいのは？",
  "この中で一番RPGなら勇者っぽいのは？",
  "この中で一番RPGなら魔法使いっぽいのは？",
  "この中で一番ラスボスっぽいのは？",
  "この中で一番少年マンガの主人公っぽいのは？",
  "この中で一番恋愛ドラマのライバル役っぽいのは？",
  "この中で一番ホラー映画で最初に逃げ出しそうなのは？",
  "この中で一番おばけ屋敷で一番大きな声を出しそうなのは？",
  "この中で一番ジェットコースターで真顔でいそうなのは？",
  "この中で一番映画で泣きそうなのは？",
  "この中で一番感動しやすいのは？",
  "この中で一番笑いのツボが浅そうなのは？",
  "この中で一番笑い方が印象に残るのは？",
  "この中で一番声が大きいのは？",
  "この中で一番話が長そうなのは？",
  "この中で一番話を盛りそうなのは？",
  "この中で一番ウソが下手そうなのは？",
  "この中で一番ポーカーフェイスが上手そうなのは？",
  "この中で一番ドッキリに引っかかりそうなのは？",
  "この中で一番だまされやすそうなのは？",
  "この中で一番口が堅そうなのは？",
  "この中で一番うっかり秘密をしゃべりそうなのは？",
  "この中で一番相談に乗ってくれそうなのは？",
  "この中で一番困ったときに真っ先に頼りたいのは？",
  "この中で一番災害のときに頼りになりそうなのは？",
  "この中で一番リーダーに向いていそうなのは？",
  "この中で一番縁の下の力持ちなのは？",
  "この中で一番負けず嫌いなのは？",
  "この中で一番マイペースなのは？",
  "この中で一番寂しがり屋なのは？",
  "この中で一番ツンデレっぽいのは？",
  "この中で一番天然なのは？",
  "この中で一番しっかり者なのは？",
  "この中で一番優しそうに見えて実は毒舌なのは？",
  "この中で一番見た目より中身が若いのは？",
  "この中で一番昔から変わっていなさそうなのは？",
  "この中で一番子どもの頃やんちゃだったであろうのは？",
  "この中で一番学級委員をやっていそうなのは？",
  "この中で一番給食のおかわりが早かったであろうのは？",
  "この中で一番夏休みの宿題を最終日にやっていたであろうのは？",
  "この中で一番テスト前に「全然勉強してない」と言いながら高得点だったのは？",
  "この中で一番運動会で活躍していたであろうのは？",
  "この中で一番足が速そうなのは？",
  "この中で一番腕相撲が強そうなのは？",
  "この中で一番ダンスが上手そうなのは？",
  "この中で一番歌が上手そうなのは？",
  "この中で一番絵が上手そうなのは？",
  "この中で一番字がきれいそうなのは？",
  "この中で一番ゲームが強そうなのは？",
  "この中で一番じゃんけんが強そうなのは？",
  "この中で一番クイズ番組で優勝しそうなのは？",
  "この中で一番大食い大会で勝てそうなのは？",
  "この中で一番辛いものが得意そうなのは？",
  "この中で一番甘いものに目がなさそうなのは？",
  "この中で一番お店選びのセンスが良さそうなのは？",
  "この中で一番メニューを決めるのに時間がかかりそうなのは？",
  "この中で一番二度寝が好きそうなのは？",
  "この中で一番どこでも寝られそうなのは？",
  "この中で一番寝言を言っていそうなのは？",
  "この中で一番夜ふかししていそうなのは？",
  "この中で一番健康に気をつかっていそうなのは？",
  "この中で一番ダイエットが続かなさそうなのは？",
  "この中で一番三日坊主になりそうなのは？",
  "この中で一番運転が上手そうなのは？",
  "この中で一番キャンプで大活躍しそうなのは？",
  "この中で一番プレゼント選びが上手そうなのは？",
  "この中で一番記念日を大切にしそうなのは？",
  "この中で一番恋愛で尽くしそうなのは？",
  "この中で一番一目ぼれしやすそうなのは？",
  "この中で一番告白された回数が多そうなのは？",
  "この中で一番告白するときにかみそうなのは？",
  "この中で一番子どもに好かれそうなのは？",
  "この中で一番動物に好かれそうなのは？",
  "この中で一番お年寄りに好かれそうなのは？",
  "この中で一番おしゃれなのは？",
  "この中で一番今日のファッションがすてきなのは？",
  "この中で一番服の色がいつも同じなのは？",
  "この中で一番10年後に一番変わっていそうなのは？",
  "この中で一番海外に住んでいそうなのは？",
  "この中で一番田舎でのんびり暮らしていそうなのは？",
  "この中で一番100歳まで元気でいそうなのは？",
  "この中で一番自伝を書いたら面白そうなのは？",
  "この中で一番1日入れ替わってみたいのは？",
];

export function startSurvey(config: SurveyConfig, rand: Rand, seen?: Seen): SurveyState {
  const questions = choose(config.questions, SURVEY_QUESTION_CHOICES, 3);
  return { config: { questions }, questions: freshFirst(SURVEY_QUESTIONS, rand, seen).slice(0, questions), index: 0, votes: {}, revealed: false, history: [] };
}

export function countVotes(votes: Record<string, string>): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const t of Object.values(votes)) counts[t] = (counts[t] ?? 0) + 1;
  return counts;
}
