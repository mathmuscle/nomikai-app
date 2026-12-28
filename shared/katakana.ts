// Logic for カタカナ禁止説明: describe a カタカナ word aloud without saying any other カタカナ word.

import { freshFirst, type Seen } from "./fresh";
import { choose } from "./party";
import { alternateTeams, shuffle } from "./party2";
import type { KatakanaConfig, KatakanaState, Player } from "./types";

type Rand = () => number;

export const KATAKANA_MIN = 3;
export const KATAKANA_SECOND_CHOICES = [20, 30, 45, 60];
export const KATAKANA_SECONDS = 45;
/** Everyone speaks once, so a big group starts with shorter turns. */
export function katakanaSecondsFor(players: number): number {
  return players >= 10 ? 20 : players >= 7 ? 30 : KATAKANA_SECONDS;
}
/** Nobody can break the rule this soon after a new word came up: a tap then was meant for the word before. */
export const KATAKANA_SETTLE_MS = 1000;

/** Everyday words that people can describe in a sentence or two. */
export const KATAKANA_TOPICS = [
  // 食べ物・飲み物
  "ハンバーガー", "フライドポテト", "ピザ", "カレーライス", "オムライス", "スパゲッティ", "ラーメン", "ハンバーグ",
  "サンドイッチ", "ホットドッグ", "グラタン", "コロッケ", "エビフライ", "ステーキ", "シチュー", "サラダ",
  "ソフトクリーム", "ショートケーキ", "シュークリーム", "プリン", "ドーナツ", "チョコレート", "ポップコーン", "ポテトチップス",
  "ホットケーキ", "クレープ", "マシュマロ", "クッキー", "ヨーグルト", "チーズ", "バター", "マヨネーズ",
  "ケチャップ", "ドレッシング", "ソーセージ", "メロンパン", "フランスパン", "トースト", "キムチ", "タピオカ",
  "トマト", "キャベツ", "レタス", "ピーマン", "ブロッコリー", "アスパラガス", "トウモロコシ", "アボカド",
  "バナナ", "パイナップル", "メロン", "レモン", "オレンジ", "マンゴー", "キウイ", "ココナッツ",
  "コーヒー", "ビール", "ワイン", "ハイボール", "レモンサワー", "コーラ", "ミネラルウォーター",
  // 家にあるもの
  "テレビ", "リモコン", "エアコン", "ストーブ", "ドライヤー", "アイロン", "ミシン", "トースター",
  "フライパン", "スプーン", "フォーク", "ストロー", "コップ", "ラップ", "スポンジ", "タオル",
  "シャンプー", "トイレットペーパー", "ティッシュ", "ベッド", "ソファー", "カーテン", "クッション", "ハンガー",
  "ドア", "カレンダー", "アルバム", "ライター", "バケツ", "コンセント", "シャワー",
  // 身につけるもの
  "ネクタイ", "スカート", "ズボン", "ワンピース", "セーター", "パジャマ", "スーツ", "コート",
  "マフラー", "ベルト", "ポケット", "ボタン", "ハイヒール", "サンダル", "スニーカー", "リュックサック",
  "ネックレス", "ピアス", "サングラス", "マスク", "ヘルメット", "ハンカチ", "マニキュア", "コンタクトレンズ",
  // 文房具・電気製品
  "スマートフォン", "パソコン", "イヤホン", "カメラ", "ロボット", "ドローン", "キーボード", "プリンター",
  "ノート", "ボールペン", "シャープペンシル", "ホチキス", "セロハンテープ", "ランドセル", "クレヨン", "パスワード",
  // 乗り物・場所
  "タクシー", "バス", "トラック", "オートバイ", "ヘリコプター", "ロケット", "ヨット", "パトカー",
  "エレベーター", "エスカレーター", "コンビニ", "スーパーマーケット", "デパート", "レストラン", "ホテル", "トイレ",
  "マンション", "ビル", "ガソリンスタンド", "トンネル", "ダム", "カラオケ", "サウナ", "ガソリン",
  "ジェットコースター", "メリーゴーランド", "プラネタリウム", "ピラミッド", "オーロラ", "ハワイ", "アメリカ",
  // スポーツ・音楽・遊び
  "サッカー", "テニス", "バスケットボール", "バレーボール", "ゴルフ", "ボウリング", "ボクシング", "プロレス",
  "マラソン", "スキー", "スケート", "サーフィン", "オリンピック", "ホームラン", "キャンプ", "バーベキュー",
  "ピアノ", "ギター", "バイオリン", "トランペット", "タンバリン", "ダンス", "コンサート", "オーケストラ",
  "トランプ", "ジグソーパズル", "ルービックキューブ", "ブランコ", "シーソー", "クイズ", "マジック", "ガチャガチャ",
  // 人・生き物・行事
  "アイドル", "サンタクロース", "クリスマス", "ハロウィン", "バレンタインデー", "ゴールデンウィーク", "プレゼント", "プロポーズ",
  "デート", "サラリーマン", "アルバイト", "ボーナス", "ダイエット", "ストレス", "アレルギー", "インフルエンザ",
  "ライオン", "キリン", "パンダ", "ペンギン", "コアラ", "カンガルー", "カメレオン", "イルカ",
  "ゴリラ", "ラクダ", "ダチョウ", "フクロウ", "ゴキブリ", "カブトムシ", "チューリップ", "サボテン",
  "チーズケーキ", "モンブラン", "ティラミス", "パフェ", "ゼリー", "キャラメル", "ガム", "グミ",
  "キャンディー", "ワッフル", "マカロン", "カステラ", "バウムクーヘン", "アップルパイ", "チャーハン", "ギョーザ",
  "シューマイ", "マーボードウフ", "チキンナゲット", "ナポリタン", "カルボナーラ", "リゾット", "パエリア", "タコス",
  "ケバブ", "ナン", "ローストビーフ", "ベーコン", "ハム", "ポテトサラダ", "コーンスープ", "フライドチキン",
  "メンチカツ", "カツサンド", "ロールキャベツ", "オリーブオイル", "ソース", "マスタード", "タバスコ", "ジャム",
  "ズッキーニ", "オクラ", "パセリ", "パクチー", "カリフラワー", "ニンニク", "ブルーベリー", "ラズベリー",
  "グレープフルーツ", "ライチ", "アーモンド", "ピーナッツ", "ココア", "サイダー", "ウイスキー", "カクテル",
  "シャンパン", "スムージー", "ミルクティー", "ジンジャーエール", "レンジ", "ドアノブ", "カーペット", "テーブル",
  "タンス", "ロウソク", "スリッパ", "エプロン", "ハサミ", "カッター", "ホース", "スコップ",
  "バスタオル", "バスタブ", "シャンデリア", "スピーカー", "マイク", "ヘッドホン", "モニター", "ルーター",
  "ジーンズ", "パーカー", "ポロシャツ", "ブーツ", "マント", "リボン", "ブレスレット", "トランク",
  "ハンドバッグ", "ヘアピン", "カチューシャ", "ウィッグ", "リップクリーム", "マスカラ", "レインコート", "ダウンジャケット",
  "タキシード", "ウェディングドレス", "ユニフォーム", "サンバイザー", "キックボード", "スケートボード", "スノーボード", "トロッコ",
  "ロープウェイ", "ケーブルカー", "フェリー", "パラシュート", "グライダー", "クレーン", "ブルドーザー", "ショベルカー",
  "サイドミラー", "ハンドル", "ブレーキ", "シートベルト", "タイヤ", "エンジン", "カーナビ", "クラクション",
  "プール", "ジム", "コインランドリー", "コインロッカー", "ゲームセンター", "スタジアム", "ドーム", "テーマパーク",
  "フードコート", "バイキング", "ドライブスルー", "サービスエリア", "パーキング", "ロビー", "ベランダ", "バルコニー",
  "エントランス", "インターホン", "バドミントン", "ハンドボール", "ラグビー", "フェンシング", "カーリング", "ボルダリング",
  "トライアスロン", "リレー", "ハードル", "スパイク", "ゴールキーパー", "ペナルティーキック", "ハットトリック", "イエローカード",
  "トロフィー", "メダル", "ガッツポーズ", "ハイタッチ", "ドリブル", "オウンゴール", "ドラム", "フルート",
  "サックス", "ハーモニカ", "カスタネット", "アコーディオン", "ウクレレ", "メトロノーム", "ミュージカル", "オペラ",
  "アンコール", "アドリブ", "ドミノ", "ビンゴ", "ダーツ", "ビリヤード", "トランポリン", "フラフープ",
  "ヨーヨー", "ジャングルジム", "コーヒーカップ", "スタンプラリー", "フリーマーケット", "クリスマスツリー", "イルミネーション", "サプライズ",
  "パーティー", "ドレスコード", "ハネムーン", "プロフィール", "ニックネーム", "サイン", "アンケート", "ポイントカード",
  "クーポン", "レシート", "キャッシュカード", "バーコード", "スタンプ", "カンニング", "ホームシック", "リフレッシュ",
  "リハビリ", "ギプス", "レントゲン", "サプリメント", "マッサージ", "ストレッチ",
  "テレパシー", "デジャヴ", "ジンクス", "ダジャレ", "モノマネ", "ドッキリ",
  "ヒョウ", "チーター", "ゾウ", "シマウマ", "ハムスター", "モルモット", "アルパカ", "カピバラ",
  "ナマケモノ", "アザラシ", "クラゲ", "ヒトデ", "ペリカン", "フラミンゴ", "カモメ", "ツバメ",
  "カラス", "スズメ", "ワニ", "トカゲ", "ヒマワリ", "タンポポ", "アサガオ", "コスモス",
  "ガーデニング", "ハチミツ", "ダイヤモンド", "エメラルド", "アルミホイル", "ペットボトル", "マグカップ", "ジョッキ",
  "ワイングラス", "コースター", "テントウムシ", "クワガタ", "カマキリ", "ダンゴムシ", "ティラノサウルス", "マンモス",
];

export function startKatakana(config: KatakanaConfig, players: string[], allPlayers: Player[], rand: Rand, seen?: Seen): KatakanaState {
  return {
    config: { mode: config.mode, seconds: choose(config.seconds, KATAKANA_SECOND_CHOICES, KATAKANA_SECONDS) },
    order: config.mode === "team" ? alternateTeams(players, allPlayers) : [...players],
    turns: [],
    current: 0,
    stage: "ready",
    endsAt: 0,
    topic: null,
    topicAt: 0,
    seq: 0,
    lastOut: null,
    deck: freshFirst(KATAKANA_TOPICS, rand, seen),
  };
}

/** Puts up the next word. */
function deal(k: KatakanaState, now: number) {
  if (k.deck.length === 0) k.deck = [...KATAKANA_TOPICS];
  k.topic = k.deck.shift()!;
  k.topicAt = now;
  k.seq++;
  k.lastOut = null;
}

export function katakanaSpeaker(k: KatakanaState): string {
  return k.order[k.current];
}

/** Who may tap アウト: everyone but the speaker, and in teams only the other team. */
export function katakanaCanJudge(k: KatakanaState, id: string, participants: string[], players: Player[]): boolean {
  const speaker = katakanaSpeaker(k);
  if (id === speaker || !participants.includes(id)) return false;
  if (k.config.mode !== "team") return true;
  const teamOf = (p: string) => players.find((x) => x.id === p)?.team;
  return teamOf(id) !== teamOf(speaker);
}

export function katakanaBegin(k: KatakanaState, now: number) {
  k.stage = "talking";
  k.endsAt = now + k.config.seconds * 1000;
  k.turns.push({ playerId: katakanaSpeaker(k), correct: [], outs: [], passed: [] });
  deal(k, now);
}

/** The speaker's word was guessed (by whom, in 個人戦) or given up. */
export function katakanaMark(k: KatakanaState, result: "correct" | "pass", by: string | null, now: number) {
  const turn = k.turns[k.turns.length - 1];
  if (result === "correct") turn.correct.push({ topic: k.topic!, by });
  else turn.passed.push(k.topic!);
  deal(k, now);
}

/** Someone heard a カタカナ word: the speaker loses a point and gets another word. */
export function katakanaOut(k: KatakanaState, by: string, now: number) {
  const topic = k.topic!;
  k.turns[k.turns.length - 1].outs.push({ topic, by });
  deal(k, now);
  k.lastOut = { topic, by };
}

/** Takes back the latest アウト. The word it was for has already been shown, so it doesn't come back. */
export function katakanaUndo(k: KatakanaState) {
  k.turns[k.turns.length - 1].outs.pop();
  k.lastOut = null;
}

/** Moves on to the next speaker; true when everyone has had a turn. Someone skipped before starting gets an empty turn. */
export function katakanaNext(k: KatakanaState): boolean {
  if (k.stage === "ready") k.turns.push({ playerId: katakanaSpeaker(k), correct: [], outs: [], passed: [] });
  k.current++;
  k.stage = "ready";
  k.topic = null;
  k.lastOut = null;
  return k.current >= k.order.length;
}

/** One point to the speaker for each right answer, one to whoever guessed it (個人戦), and one off the speaker for each アウト. */
export function katakanaScores(k: KatakanaState): Record<string, number> {
  const scores: Record<string, number> = {};
  const add = (id: string, n: number) => (scores[id] = (scores[id] ?? 0) + n);
  for (const t of k.turns) {
    add(t.playerId, t.correct.length - t.outs.length);
    for (const c of t.correct) if (c.by) add(c.by, 1);
  }
  return scores;
}
