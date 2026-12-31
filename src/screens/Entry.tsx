import { SK_CHOICES, skSecs } from "../../shared/shinken";
import { PAINT_SECONDS } from "../../shared/paint";
import type { RoomProps } from "./RoomScreen";
import { LeaveButton, PlayerChip } from "./common";
import { joinedPlayers } from "../../shared/room";
import { MIN_PLAYERS_BY_GAME } from "../../shared/room";
import type { GameSpec, TimingConfig } from "../../shared/types";
import { NG_MODE_NAMES, DAIFUGO_RULES, daifugoRulesOn, MAHJONG_LAPS, UMIGAME_LENGTHS } from "../rules";

export function timingSummary(config: TimingConfig): string {
  const target = config.target ? `目標${config.target}秒` : "目標タイムはランダム";
  const how = config.mode === "team" ? "チーム戦" : `個人戦・負け${config.loserCount}人`;
  return `${target}／${how}`;
}

const TITLES: Record<GameSpec["game"], string> = {
  timing: "時間ぴったりゲーム",
  shiritori: "絵しりとり",
  bomb: "ドキドキ爆弾",
  wordwolf: "ワードウルフ",
  ngword: "NGワードゲーム",
  survey: "匿名アンケート",
  number: "価値観ナンバー",
  kokon: "古今東西（山手線ゲーム）",
  gesture: "ジェスチャー当て",
  katakana: "カタカナ禁止説明",
  hitokoto: "ひとこと演技当て",
  dotchi: "あの人はどっち？",
  dareno: "これ誰の話？",
  quiz: "早押しクイズ",
  match: "以心伝心",
  mash: "連打バトル",
  liar: "ウソつき自己紹介",
  tel: "お絵かき伝言ゲーム",
  yamanote: "山手線ゲーム",
  yubi: "指スマ",
  roulette: "ルーレット指名",
  hilo: "ハイ＆ロー",
  kuji: "くじ引き",
  janken: "ジャンケン大会",
  poker: "インディアンポーカー",
  chicken: "チキンレース",
  pittari: "ぴったり合計",
  warai: "笑ったら負け",
  stealth: "ステルス数字",
  chinchiro: "チンチロ",
  king: "王様ゲーム",
  relay: "時限爆弾リレー",
  nyokki: "たけのこニョッキ",
  unubore: "自己評価ランキング",
  approx: "だいたい当てクイズ",
  tilt: "傾けバランス",
  banana: "マジカルバナナ",
  stroop: "色だまし",
  clap: "手拍子リレー",
  echo: "まねっこリズム",
  numtouch: "数字タッチ",
  stack: "スマホ積み木",
  slot: "スロット勝負",
  daruma: "だるまさんストップ",
  ato: "後出しジャンケン",
  memory: "みんなで神経衰弱",
  bingo: "5×5ビンゴ",
  maru: "○×サバイバル",
  kieta: "消えたのはどれ？",
  ladder: "1文字チェンジ",
  hikari: "光った順タッチ",
  paint: "塗り合いバトル",
  sugo: "罰ゲームすごろく",
  defuse: "爆弾解除",
  hoi: "一斉あっちむいてホイ",
  baba: "ババ抜き",
  nana: "七並べ",
  doubt: "ダウト",
  daifugo: "大富豪",
  umigame: "ウミガメの島",
  gocha: "バラバラ文字ならべ",
  moji2: "頭2文字リレー",
  taku2: "勝ち残り2択",
  limit: "文字数しばりしりとり",
  ghost: "おばけの仲間はずれ",
  kakehoi: "ドボンあっち向いてホイ",
  kakejan: "手札じゃんけん",
  traitor: "裏切り者は誰だ！",
  mahjong: "ミニ麻雀",
};

export function gameTitle(spec: GameSpec): string {
  return TITLES[spec.game];
}

function daifugoSummary(names: string[]): string {
  if (names.length === 0) return "ローカルルールなし";
  return names.length <= 4 ? names.join("・") : `選んだルール${names.length}個`;
}

export function gameSummary(spec: GameSpec): string {
  switch (spec.game) {
    case "shiritori": {
      const c = spec.config;
      return `制限時間${c.minutes}分／${c.mode === "team" ? "チーム戦" : "個人戦"}`;
    }
    case "bomb":
      return `${spec.config.tiles}マス`;
    case "wordwolf":
      return `話し合い${spec.config.talkMinutes}分／お題${spec.config.topics ?? 2}つ`;
    case "ngword":
      return `制限時間${spec.config.minutes}分／${NG_MODE_NAMES[spec.config.mode ?? "solo"]}`;
    case "survey":
      return `質問${spec.config.questions}問`;
    case "number":
      return `話し合い${spec.config.minutes}分`;
    case "kokon":
      return `1人${spec.config.seconds}秒`;
    case "gesture":
    case "katakana":
      return `1人${spec.config.seconds}秒／${spec.config.mode === "team" ? "チーム戦" : "個人戦"}`;
    case "hitokoto":
      return `1人${spec.config.rounds}回ずつ演じる／${spec.config.mode === "team" ? "チーム戦" : "個人戦"}`;
    case "dotchi":
      return `1人${spec.config.rounds}回ずつ主役`;
    case "dareno":
      return `お題${spec.config.rounds}つ`;
    case "match":
      return `${spec.config.rounds}問／${spec.config.mode === "team" ? "チーム戦" : "個人戦"}`;
    case "mash":
      return `${spec.config.seconds}秒／${spec.config.mode === "team" ? "チーム戦" : "個人戦"}`;
    case "liar":
      return "1人3つの話";
    case "tel":
      return `描く時間${spec.config.seconds}秒`;
    case "yamanote":
      return "最後に負けた人を入力";
    case "yubi":
      return "勝ち負けを入力";
    case "roulette":
      return "5秒カウントダウン";
    case "hilo":
      return "1人外れたら終わり";
    case "kuji":
      return `当たり${spec.config.hits}・ハズレ${spec.config.misses}`;
    case "janken":
      return (spec.config.oya ? "親 対 全員・" : "") + (spec.config.rule === "lose" ? "負け残り" : spec.config.rule === "rank" ? "順位決め" : "勝ち残り");
    case "poker":
      return "交換は2回まで";
    case "chicken":
      return "上限は秘密";
    case "warai":
      return spec.config.mode === "team" ? "チーム戦・交互に読む" : "全員1回ずつ読む";
    case "chinchiro":
      return "全員が1回ずつ親";
    case "stealth":
      return "1〜10から1つ";
    case "pittari":
      return spec.config.mode === "team" ? "チーム戦" : "全員で協力";
    case "king":
      return "軽い命令だけ";
    case "relay":
      return `${spec.config.mode === "team" ? "チーム戦・" : ""}爆発は20〜60秒のどこか`;
    case "nyokki":
      return "負けた人を入力";
    case "banana":
      return "お題とリズム";
    case "unubore":
      return "上位を匿名で投票";
    case "approx":
      return `${spec.config.questions}問／${spec.config.mode === "team" ? "チーム戦" : "個人戦"}`;
    case "tilt":
      return spec.config.mode === "team" ? "チーム戦・1人でも残れば勝ち" : "最初に落とした人が負け";
    case "paint":
      return `${spec.config.teams}チーム・${PAINT_SECONDS}秒`;
    case "hikari":
      return "3つから始まり、1回ごとに1つ増える";
    case "ladder":
      return `${spec.config.questions}問／${spec.config.mode === "team" ? "チーム戦・文字を分担" : "個人戦"}`;
    case "kieta":
    case "stroop":
      return `${spec.config.questions}問`;
    case "clap":
      return "ズレたら脱落";
    case "echo":
      return `リズム${spec.config.rounds}つ`;
    case "bingo":
      return "1〜50・最下位が決まるまで";
    case "maru":
      return "最大15問";
    case "sugo":
      return "軽いお題だけ";
    case "defuse":
      return `${spec.config.mode === "team" ? "チーム戦" : "全員で協力"}・制限時間3分`;
    case "hoi":
      return `1人${spec.config.laps}回ずつ指す`;
    case "baba":
      return "ジョーカー1枚";
    case "nana":
      return "パスは3回まで";
    case "doubt":
      return "ウソもOK";
    case "daifugo":
      return daifugoSummary(daifugoRulesOn(spec.config).map((k) => DAIFUGO_RULES[k].name));
    case "mahjong":
      return MAHJONG_LAPS[spec.config.laps];
    case "traitor":
      return `ミッション最大${spec.config.missions}つ`;
    case "umigame":
      return `${UMIGAME_LENGTHS[spec.config.length].name}・${UMIGAME_LENGTHS[spec.config.length].time}`;
    case "stack":
      if (spec.config.mode !== "team") return "個人戦";
      return spec.config.race ? "チーム戦・別々のタワー" : "チーム戦・1つのタワー";
    case "slot":
      return "1人3回まわす";
    case "daruma":
      return "赤で触ったらスタートへ";
    case "ato":
      return `${spec.config.questions}問`;
    case "memory":
      return "ペアが一番少ない人が負け";
    case "numtouch":
      return spec.config.mode === "team" ? "チーム戦・1〜20を分担" : "1〜20を順番に";
    case "quiz":
      return `${spec.config.questions}問／${spec.config.mode === "team" ? "チーム戦" : "個人戦"}`;
    case "gocha":
    case "moji2":
    case "taku2":
    case "limit":
    case "ghost":
    case "kakehoi":
    case "kakejan": {
      const { suffix } = SK_CHOICES[spec.game];
      const unit = { gocha: "", moji2: "1人", taku2: "最大", limit: "最大", ghost: "", kakehoi: "", kakejan: "" }[spec.game];
      const each = spec.game === "ghost" || spec.game === "limit" ? `／${spec.game === "ghost" ? "1問" : "1人"}${skSecs(spec.game, spec.config)}秒` : "";
      return `${unit}${spec.config.n}${suffix}${each}／${spec.config.mode === "team" ? "チーム戦" : "個人戦"}`;
    }
    case "timing":
      return timingSummary(spec.config);
  }
}

/** 参加確認: everyone picks 参加 or 見学. Last round's choice is already selected. */
export default function Entry({ state, me, send }: RoomProps) {
  const pending = state.pendingGame;
  const mine = state.entries[me] ?? "join";
  const joined = joinedPlayers(state).length;
  const min = pending ? MIN_PLAYERS_BY_GAME[pending.game] : 2;

  return (
    <main className="page entry">
      <h2 className="page-title">参加確認</h2>
      {pending ? (
        <p className="summary">
          {gameTitle(pending)}（{gameSummary(pending)}）をもう一回
        </p>
      ) : (
        <p className="summary">次のゲームに参加する？</p>
      )}

      <div className="entry-buttons">
        <button className={`btn big ${mine === "join" ? "primary" : ""}`} onClick={() => send({ type: "entry", choice: "join" })}>
          参加する
        </button>
        <button className={`btn big ${mine === "watch" ? "selected" : ""}`} onClick={() => send({ type: "entry", choice: "watch" })}>
          見学する
        </button>
      </div>

      <section className="card">
        <h3 className="sticker-title">
          参加 <span className="count">{joined}人</span>
        </h3>
        <div className="chips">
          {state.players.map((p) => (
            <PlayerChip key={p.id} player={p} me={me} note={state.entries[p.id] === "watch" ? "見学" : "参加"} />
          ))}
        </div>
        <p className="hint">前回の選択がそのまま入っています。変えたい人だけ押してください。接続が切れている人は見学になっています。</p>
      </section>

      {pending ? (
        <>
          <button className="btn primary big" onClick={() => send({ type: "startGame" })} disabled={joined < min}>
            {joined < min ? `参加者が${min}人以上必要です` : `${joined}人でルール確認へ`}
          </button>
          <button className="btn" onClick={() => send({ type: "toSelect" })} disabled={joined < 2}>
            別のゲームにする
          </button>
        </>
      ) : (
        <button className="btn primary big" onClick={() => send({ type: "toSelect" })} disabled={joined < 2}>
          {joined < 2 ? "参加者が2人以上必要です" : `${joined}人でゲームを選ぶ`}
        </button>
      )}
      <button className="btn ghost" onClick={() => send({ type: "toLobby" })}>
        みんなで待合室に戻る
      </button>
      <LeaveButton state={state} send={send} />
    </main>
  );
}
