import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import type { RoomProps } from "./RoomScreen";
import { bestOf, DURATIONS, KINDS, recommend, type Duration, type GameInfo, type Kind } from "../games";
import { maxLosers, TARGET_MAX, TARGET_MIN } from "../../shared/timing";
import type { Mode, Team } from "../../shared/types";
import { NAME_MAX } from "../../shared/types";
import { cleanName, joinedPlayers } from "../../shared/room";
import { MINUTES_MAX, MINUTES_MIN } from "../../shared/shiritori";
import { BOMB_TILE_CHOICES, NG_MINUTE_CHOICES, SURVEY_QUESTION_CHOICES, WOLF_MINUTE_CHOICES } from "../../shared/party";
import { MASH_SECOND_CHOICES, MATCH_ROUND_CHOICES, TEL_SECOND_CHOICES } from "../../shared/party3";
import { GESTURE_SECOND_CHOICES, KOKON_SECOND_CHOICES, NUMBER_MINUTE_CHOICES, QUIZ_QUESTION_CHOICES } from "../../shared/party2";
import { APPROX_QUESTION_CHOICES, STROOP_QUESTION_CHOICES } from "../../shared/party5";
import { ATO_QUESTION_CHOICES } from "../../shared/party6";
import { HOI_ROUND_CHOICES } from "../../shared/party7";
import Stats from "./Stats";
import { PlayerChip } from "./common";
import { playCymbal, playDrumroll } from "../sound";

type LobbyTab = "members" | "stats";

/** 待合室: invite people, set names and teams, then move on to the participation check. */
export default function Lobby({ state, me, send }: RoomProps) {
  const [tab, setTab] = useState<LobbyTab>("members");
  const self = state.players.find((p) => p.id === me)!;

  return (
    <main className="page lobby">
      <header className="room-header">
        <div className="room-tag">
          <span>ROOM</span>
          <strong>{state.code}</strong>
        </div>
        <button className="member-count" onClick={() => setTab("members")}>
          {state.players.length}人
        </button>
      </header>

      {tab === "members" && (
        <>
          <Invite code={state.code} />
          <section className="card">
            <h3 className="sticker-title">メンバー</h3>
            <div className="chips">
              {state.players.map((p) => (
                <PlayerChip key={p.id} player={p} me={me} />
              ))}
            </div>
          </section>
          <MyPanel name={self.name} team={self.team} send={send} />
          <section className="card">
            <label className="switch">
              <input
                type="checkbox"
                checked={state.settings.drinkMode}
                onChange={(e) => send({ type: "setSettings", settings: { drinkMode: e.target.checked } })}
              />
              <span>罰ゲームで「お酒を飲む」を選べる</span>
            </label>
            <p className="hint">負けた人は、出た罰ゲームの代わりに「お酒を飲む」を選べます。オフにすると選べません。</p>
          </section>
        </>
      )}

      {tab === "stats" && <Stats state={state} me={me} />}

      <nav className="bottom-tabs">
        {(
          [
            ["members", "メンバー"],
            ["stats", "成績"],
          ] as [LobbyTab, string][]
        ).map(([id, label]) => (
          <button key={id} className={tab === id ? "active" : ""} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
        <button className="go" onClick={() => send({ type: "openEntry", sameGame: false })}>
          ゲームを始める
        </button>
      </nav>
    </main>
  );
}

/** A folded 招待QR for people who arrive after the games have started. */
export function InviteToggle({ code }: { code: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="invite-toggle">
      <button className="btn ghost" onClick={() => setOpen(!open)}>
        {open ? "招待QRを閉じる" : "遅れて来た人を呼ぶ（招待QR）"}
      </button>
      {open && <Invite code={code} />}
    </div>
  );
}

function Invite({ code }: { code: string }) {
  const url = `${location.origin}/r/${code}`;
  const [qr, setQr] = useState<string>("");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    QRCode.toDataURL(url, { width: 480, margin: 1 }).then(setQr);
  }, [url]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };
  return (
    <section className="card invite">
      <h3 className="sticker-title tilt">友だちを呼ぶ</h3>
      {qr && <img src={qr} alt="部屋のQRコード" />}
      <p className="hint">カメラでQRコードを読み取ると参加できます</p>
      <button className="btn small" onClick={copy}>
        {copied ? "コピーしました" : "リンクをコピー"}
      </button>
    </section>
  );
}

function MyPanel({ name, team, send }: { name: string; team: Team | null; send: RoomProps["send"] }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);
  useEffect(() => setValue(name), [name]);
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const n = cleanName(value);
    if (n) {
      send({ type: "setName", name: n });
      localStorage.setItem("nomikai:name", n);
    }
    setEditing(false);
  };
  return (
    <section className="card">
      <h3 className="sticker-title">自分</h3>
      {editing ? (
        <form className="row" onSubmit={save}>
          <input value={value} onChange={(e) => setValue(e.target.value)} maxLength={NAME_MAX * 2} autoFocus />
          <button className="btn small" type="submit">
            保存
          </button>
        </form>
      ) : (
        <div className="row">
          <strong className="my-name">{name}</strong>
          <button className="btn small ghost" onClick={() => setEditing(true)}>
            名前を変える
          </button>
        </div>
      )}
      <div className="team-picker">
        <span>チーム</span>
        {([null, "A", "B"] as (Team | null)[]).map((t) => (
          <button
            key={t ?? "none"}
            className={`btn small team-btn ${t ? `team-${t}` : ""} ${team === t ? "selected" : ""}`}
            onClick={() => send({ type: "setTeam", team: t })}
          >
            {t ? `チーム${t}` : "なし"}
          </button>
        ))}
        <button className="btn small mint" onClick={() => send({ type: "shuffleTeams" })}>
          全員をランダムに分ける
        </button>
      </div>
    </section>
  );
}

/** ゲーム選び: recommends games for the people who chose to play. */
export function GamePicker({ state, send }: RoomProps) {
  const [duration, setDuration] = useState<Duration>(3);
  const [kind, setKind] = useState<Kind | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const playing = joinedPlayers(state).length;
  const games = recommend(duration, playing, kind);
  const [spinName, setSpinName] = useState<string | null>(null);
  const spinning = useRef(false);

  // おまかせ: names flash by like a roulette, then one game is picked and opened.
  const omakase = () => {
    const pool = games.filter((g) => g.available);
    if (!pool.length || spinning.current) return;
    spinning.current = true;
    setSelected(null);
    const pick = pool[Math.floor(Math.random() * pool.length)];
    const total = 2200;
    playDrumroll(total);
    const started = Date.now();
    const tick = () => {
      const t = Date.now() - started;
      if (t >= total) {
        setSpinName(pick.name);
        playCymbal();
        spinning.current = false;
        setSelected(pick.id);
        window.setTimeout(() => document.getElementById(`game-${pick.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 600);
        return;
      }
      setSpinName(pool[Math.floor(Math.random() * pool.length)].name);
      window.setTimeout(tick, 60 + (t / total) * 200);
    };
    tick();
  };

  return (
    <section className="picker">
      <h2 className="page-title">何して遊ぶ？</h2>
      <p className="summary">{playing}人で遊ぶ</p>
      <p className="label">遊べる時間</p>
      <div className="segmented">
        {DURATIONS.map((d) => (
          <button key={d} className={d === duration ? "active" : ""} onClick={() => setDuration(d)}>
            {d}分
          </button>
        ))}
      </div>
      <p className="label">タイプ</p>
      <div className="moods">
        <button className={`pill ${kind === null ? "active" : ""}`} onClick={() => setKind(null)}>
          すべて
        </button>
        {KINDS.map((k) => (
          <button key={k.id} className={`pill ${kind === k.id ? "active" : ""}`} onClick={() => setKind(kind === k.id ? null : k.id)}>
            {k.label}
          </button>
        ))}
      </div>
      <p className="hint">{playing}人で遊べるゲームだけを、おすすめ人数に合うものから並べています。</p>

      {games.some((g) => g.available) && (
        <div className="omakase">
          <button className="btn primary big" onClick={omakase}>
            おまかせ（ルーレットで選ぶ）
          </button>
          {spinName && (
            <div className="card omakase-card tilt">
              <span className="sticker-title">次のゲームは…</span>
              <strong>{spinName}</strong>
            </div>
          )}
        </div>
      )}

      {games.length === 0 && <p className="hint">この時間・人数・タイプで遊べるゲームはありません。</p>}
      {games.map((g, i) => (
        <GameCard
          key={g.id}
          index={i}
          game={g}
          recommended={i === 0 && g.available}
          open={selected === g.id}
          onOpen={() => setSelected(selected === g.id ? null : g.id)}
          playerCount={playing}
          state={state}
          send={send}
        />
      ))}
      <InviteToggle code={state.code} />
    </section>
  );
}

function GameCard(props: {
  index: number;
  game: GameInfo;
  recommended: boolean;
  open: boolean;
  onOpen: () => void;
  playerCount: number;
  state: RoomProps["state"];
  send: RoomProps["send"];
}) {
  const { game, recommended, open, onOpen } = props;
  return (
    <div
      id={`game-${game.id}`}
      className={`game-card ${recommended ? "hero" : `variant-${props.index % 3}`} ${game.available ? "" : "disabled"} ${open ? "open" : ""}`}
    >
      <button className="game-head" onClick={game.available ? onOpen : undefined} disabled={!game.available}>
        <div>
          <div className="game-name">
            {recommended && <span className="badge tilt">オススメ</span>}
            {game.name}
          </div>
          <div className="game-desc">{game.description}</div>
        </div>
        <div className="game-meta">
          {game.available ? (
            <>
              {game.minMinutes === game.maxMinutes ? `${game.minMinutes}分` : `${game.minMinutes}〜${game.maxMinutes}分`}
              <span className={`tag ${props.playerCount >= bestOf(game.id)[0] && props.playerCount <= bestOf(game.id)[1] ? "best" : ""}`}>
                おすすめ{bestOf(game.id)[0]}〜{bestOf(game.id)[1]}人
              </span>
              {game.team && <span className="tag">チーム戦OK</span>}
            </>
          ) : (
            <span className="tag">準備中</span>
          )}
        </div>
      </button>
      {open && game.id === "timing" && <TimingSetup playerCount={props.playerCount} state={props.state} send={props.send} />}
      {open && game.id === "shiritori" && <ShiritoriSetup state={props.state} send={props.send} />}
      {open && game.id === "bomb" && (
        <ChoiceSetup
          label="マスの数" choices={BOMB_TILE_CHOICES} initial={16} suffix="マス"
          hint="順番にマスを1つずつめくります。爆弾を引いた人が負け。"
          onStart={(tiles) => props.send({ type: "selectGame", game: "bomb", config: { tiles } })}
        />
      )}
      {open && game.id === "wordwolf" && (
        <ChoiceSetup
          label="話し合う時間" choices={WOLF_MINUTE_CHOICES} initial={3} suffix="分"
          hint="お題について話して、1人だけ違うお題の人（ウルフ）を投票で当てます。7人以上ならウルフは2人。"
          onStart={(talkMinutes) => props.send({ type: "selectGame", game: "wordwolf", config: { talkMinutes } })}
        />
      )}
      {open && game.id === "ngword" && (
        <ChoiceSetup
          label="制限時間" choices={NG_MINUTE_CHOICES} initial={10} suffix="分"
          hint="自分以外のNGワードが見えます。普通に話して、相手に言わせよう。言った人を見つけたら「アウト」を押します。"
          onStart={(minutes) => props.send({ type: "selectGame", game: "ngword", config: { minutes } })}
        />
      )}
      {open && game.id === "number" && (
        <ChoiceSetup
          label="話し合う時間" choices={NUMBER_MINUTE_CHOICES} initial={3} suffix="分"
          hint="1〜100の秘密の数字が配られます。お題は3つから選べます。数字は言わずに、お題に沿ったたとえで伝え合って、小さい順に並びます。間違った位置の人が負け。"
          onStart={(minutes) => props.send({ type: "selectGame", game: "number", config: { minutes } })}
        />
      )}
      {open && game.id === "kokon" && (
        <ChoiceSetup
          label="1人の持ち時間" choices={KOKON_SECOND_CHOICES} initial={8} suffix="秒"
          hint="お題に合うものを順番に口で答えます。言えたら誰かが「言えた」を押して次の人へ。詰まった人が負け。"
          onStart={(seconds) => props.send({ type: "selectGame", game: "kokon", config: { seconds } })}
        />
      )}
      {open && game.id === "gesture" && <ModeChoiceSetup state={props.state} send={props.send}
        label="1人の持ち時間" choices={GESTURE_SECOND_CHOICES} initial={60} suffix="秒"
        hint="演じる人のスマホにだけお題が出ます。声を出さずに体で表現して、当ててもらえたら「正解」。全員1回ずつ演じます。"
        onStart={(seconds, mode) => props.send({ type: "selectGame", game: "gesture", config: { seconds, mode } })}
      />}
      {open && game.id === "quiz" && <ModeChoiceSetup state={props.state} send={props.send}
        label="問題数" choices={QUIZ_QUESTION_CHOICES} initial={5} suffix="問"
        hint="全員のスマホに同じ4択が出ます。正解で1点、一番早く正解した人はさらに1点。"
        onStart={(questions, mode) => props.send({ type: "selectGame", game: "quiz", config: { questions, mode } })}
      />}
      {open && game.id === "match" && <ModeChoiceSetup state={props.state} send={props.send}
        label="問題数" choices={MATCH_ROUND_CHOICES} initial={3} suffix="問"
        hint="お題に全員がこっそり答えます。同じ答えの人が1人いるごとに1点。"
        onStart={(rounds, mode) => props.send({ type: "selectGame", game: "match", config: { rounds, mode } })}
      />}
      {open && game.id === "mash" && <ModeChoiceSetup state={props.state} send={props.send}
        label="連打する時間" choices={MASH_SECOND_CHOICES} initial={10} suffix="秒"
        hint="3秒のカウントダウンのあと、画面をひたすら連打。"
        onStart={(seconds, mode) => props.send({ type: "selectGame", game: "mash", config: { seconds, mode } })}
      />}
      {open && game.id === "liar" && (
        <SimpleSetup
          hint="自分の話を3つ書いて、1つだけウソを混ぜます。1人ずつ発表して、みんなでウソを当てます。当てたら1点、だませた人数だけ話した人に1点。"
          onStart={() => props.send({ type: "selectGame", game: "liar", config: { statements: 3 } })}
        />
      )}
      {open && game.id === "tel" && (
        <ChoiceSetup
          label="1人が描く時間" choices={TEL_SECOND_CHOICES} initial={60} suffix="秒"
          hint="1人目がお題を絵に、2人目はその絵を見て言葉に、3人目はその言葉を絵に…と全員で1回ずつ回します。勝ち負けなし。"
          onStart={(seconds) => props.send({ type: "selectGame", game: "tel", config: { seconds } })}
        />
      )}
      {open && game.id === "yamanote" && (
        <SimpleSetup
          hint="スマホはお題を出すだけです。手拍子に合わせて順番に答えて、詰まった人が負け。終わったら負けた人を選びます。"
          onStart={() => props.send({ type: "selectGame", game: "yamanote", config: {} })}
        />
      )}
      {open && game.id === "yubi" && (
        <SimpleSetup
          hint="指スマはリアルで遊んで、終わったら勝った人・負けた人をスマホで入力します。"
          onStart={() => props.send({ type: "selectGame", game: "yubi", config: {} })}
        />
      )}
      {open && game.id === "roulette" && (
        <SimpleSetup
          hint="ボタンを押すと5秒カウントダウンして、参加している人から1人を指名します。"
          onStart={() => props.send({ type: "selectGame", game: "roulette", config: {} })}
        />
      )}
      {open && game.id === "hilo" && (
        <SimpleSetup
          hint="順番に、前の人の数字（1〜13）より次の数字が上か下かを15秒以内に選びます。前と同じ数字は出ません。外れた人は脱落。最後まで残った人の勝ち、最初に脱落した人の負け。"
          onStart={() => props.send({ type: "selectGame", game: "hilo", config: {} })}
        />
      )}
      {open && game.id === "kuji" && <KujiSetup state={props.state} send={props.send} />}
      {open && game.id === "janken" && <JankenSetup send={props.send} />}
      {open && game.id === "poker" && (
        <SimpleSetup
          hint="全員に1〜13の数字が配られます。自分の数字だけ見えないので、スマホをおでこに当ててみんなに見せます。みんなの反応を見て、数字の交換は2回まで。全員で勝負して、一番大きい人の勝ち、一番小さい人の負け。"
          onStart={() => props.send({ type: "selectGame", game: "poker", config: {} })}
        />
      )}
      {open && game.id === "chicken" && (
        <SimpleSetup
          hint="画面の数字がどんどん増えていきます。好きなところでタップしてストップ。ほかの人が止めたかは分かりません。一番大きい数で止めた人の勝ち。でも隠れた上限を超えた時点で止めていない人は全員アウト。"
          onStart={() => props.send({ type: "selectGame", game: "chicken", config: {} })}
        />
      )}
      {open && game.id === "chinchiro" && (
        <SimpleSetup
          hint="全員0点スタート（マイナスあり）。親はランダムな順番で全員1回ずつ（2〜3人なら2周）。子が1〜10点を賭けて、親が先にサイコロ3個を振ります（役が出るまで3回まで）。ピンゾロ5倍・ゾロ目3倍・シゴロ2倍は親の総取り、ヒフミは親の総負け。それ以外は子も振って親と1対1で勝負。最後に一番点が多い人の勝ち、一番少ない人の負け。"
          onStart={() => props.send({ type: "selectGame", game: "chinchiro", config: {} })}
        />
      )}
      {open && game.id === "warai" && (
        <SimpleSetup
          hint="1人ずつ順番に、自分のスマホにだけ出る変なセリフを真顔で読み上げます。笑った人はみんなでタップ。一番たくさん笑った人の負け、一度も笑わなかった人の勝ち。"
          onStart={() => props.send({ type: "selectGame", game: "warai", config: {} })}
        />
      )}
      {open && game.id === "stealth" && (
        <SimpleSetup
          hint="全員が1〜10をこっそり1つ選びます。誰とも被らなかった中で一番大きい数の人が勝ち。ほかの人と被った人は負け（被りがなければ一番小さい数の人が負け）。"
          onStart={() => props.send({ type: "selectGame", game: "stealth", config: {} })}
        />
      )}
      {open && game.id === "king" && (
        <SimpleSetup
          hint="王様を1人ランダムに決めて、ほかの人には自分だけに見える番号を配ります。王様はスマホに出る命令（飲めない人もできる軽いもの）を発表。勝ち負けはありません。"
          onStart={() => props.send({ type: "selectGame", game: "king", config: {} })}
        />
      )}
      {open && game.id === "relay" && (
        <SimpleSetup
          hint="爆弾を持っている人は、お題に合うものを1つ答えてボタンでパス。20〜60秒のどこかで爆発し、そのとき持っていた人の負け。"
          onStart={() => props.send({ type: "selectGame", game: "relay", config: {} })}
        />
      )}
      {open && game.id === "nyokki" && (
        <SimpleSetup
          hint="「1ニョッキ」「2ニョッキ」と順番に言って手を上げる。同時に言った人と最後に残った人が負け。スマホは負けた人を入力するだけです。"
          onStart={() => props.send({ type: "selectGame", game: "nyokki", config: {} })}
        />
      )}
      {open && game.id === "banana" && (
        <SimpleSetup
          hint="スマホに出るお題から「〇〇といったら△△」と連想をつなぐ。詰まった人が負け。リズム音も鳴らせます。"
          onStart={() => props.send({ type: "selectGame", game: "banana", config: {} })}
        />
      )}
      {open && game.id === "unubore" && (
        <SimpleSetup
          hint="指名された人がお題を3つから選び、全員が自分以外の上位3人（7人以上は5人）に匿名で投票。同時に自分が何位かを予想します。一番自分を高く見積もりすぎた人の負け、予想ぴったりの人の勝ち。"
          onStart={() => props.send({ type: "selectGame", game: "unubore", config: {} })}
        />
      )}
      {open && game.id === "approx" && (
        <ChoiceSetup
          label="問題の数" choices={APPROX_QUESTION_CHOICES} initial={3} suffix="問"
          hint="「東京タワーの高さは？」のような数字の問題に、だいたいで答えます。一番近い人+1点、一番遠い人−1点。最後に一番点が低い人の負け。"
          onStart={(questions) => props.send({ type: "selectGame", game: "approx", config: { questions } })}
        />
      )}
      {open && game.id === "tilt" && (
        <SimpleSetup
          hint="スマホを傾けて、画面のボールを円の中に保つ。だんだん風が強くなります。最初に落とした人の負け。iPhoneは最初に傾きの許可が出ます。"
          onStart={() => props.send({ type: "selectGame", game: "tilt", config: {} })}
        />
      )}
      {open && game.id === "stroop" && (
        <ChoiceSetup
          label="問題の数" choices={STROOP_QUESTION_CHOICES} initial={5} suffix="問"
          hint="「あお」が赤い字で出るなど、文字と色が食い違います。文字の「色」を早押しで答えよう。一番早い正解は2点、ほかの正解は1点。"
          onStart={(questions) => props.send({ type: "selectGame", game: "stroop", config: { questions } })}
        />
      )}
      {open && game.id === "numtouch" && (
        <SimpleSetup
          hint="バラバラに並んだ1〜20を順番にタッチ。全員同時にスタートして、一番速い人の勝ち、一番遅い人の負け。"
          onStart={() => props.send({ type: "selectGame", game: "numtouch", config: {} })}
        />
      )}
      {open && game.id === "bingo" && (
        <SimpleSetup
          hint="全員に5×5のカード（真ん中はフリー、数字は1〜50）。数字は自動で読み上げます。自分のカードにあったらタップして空け、空けるべき人が全員空けたら次の数字へ。最下位が決まるまで続けて、最初にビンゴした人の勝ち、最後までビンゴできなかった人の負け。途中で終わることもできます。"
          onStart={() => props.send({ type: "selectGame", game: "bingo", config: {} })}
        />
      )}
      {open && game.id === "maru" && (
        <SimpleSetup
          hint="○か×かの問題に全員で答えます。正解は問題ごとには出さず、最後に全問の答えと全員の回答をまとめて発表。間違えても脱落せず、全員が1回は間違えるまで（最大15問）続けて、間違いが一番少ない人の勝ち、一番多い人の負け。"
          onStart={() => props.send({ type: "selectGame", game: "maru", config: {} })}
        />
      )}
      {open && game.id === "metsu" && (
        <SimpleSetup
          hint="自分のスマホにだけお題と見本のイラストが出ます。見本を覚えたら目を閉じて25秒で描いて、みんなで何の絵か当て合います。一番当ててもらえなかった人の負け。"
          onStart={() => props.send({ type: "selectGame", game: "metsu", config: {} })}
        />
      )}
      {open && game.id === "sugo" && (
        <SimpleSetup
          hint="順番にサイコロを振って進み、止まったマスの軽いお題（ハイタッチ・変顔など）をやります。最初にゴールした人の勝ち、最後まで残った人の負け。"
          onStart={() => props.send({ type: "selectGame", game: "sugo", config: {} })}
        />
      )}
      {open && game.id === "defuse" && (
        <SimpleSetup
          hint="1人ずつ違うヒント（「2桁目は奇数」など）が配られます。口で伝え合って、3分以内に4けたの解除コードを当てよう。チャンスは3回。成功なら全員の勝ち、失敗なら全員の負け。"
          onStart={() => props.send({ type: "selectGame", game: "defuse", config: {} })}
        />
      )}
      {open && game.id === "hoi" && (
        <ChoiceSetup
          label="回数" choices={HOI_ROUND_CHOICES} initial={5} suffix="回"
          hint="「ホイ！」で上下左右の矢印が出たら、すばやく違う方向へスワイプ。同じ方向を向いたり間に合わなかったらアウト。アウトが一番多い人の負け。"
          onStart={(rounds) => props.send({ type: "selectGame", game: "hoi", config: { rounds } })}
        />
      )}
      {open && game.id === "baba" && (
        <SimpleSetup
          hint="手札は自分のスマホにだけ表示。順番に隣の人の手札から1枚引き、同じ数字の2枚は自動で捨てます。最初にあがった人の勝ち、最後にジョーカーを持っていた人の負け。（3〜8人）"
          onStart={() => props.send({ type: "selectGame", game: "baba", config: {} })}
        />
      )}
      {open && game.id === "nana" && (
        <SimpleSetup
          hint="7は最初から場に並びます。場のカードのとなりの数字を順番に出していき、パスは3回まで。最初にあがった人の勝ち、最後まで手札が残った人の負け。（3〜8人）"
          onStart={() => props.send({ type: "selectGame", game: "nana", config: {} })}
        />
      )}
      {open && game.id === "doubt" && (
        <SimpleSetup
          hint="A→2→…→Kの順に1〜4枚を裏向きで出します。ウソをついてもOK。怪しいと思ったら6秒以内に「ダウト！」。最初に手札がなくなった人の勝ち、一番多く残った人の負け。（3〜8人）"
          onStart={() => props.send({ type: "selectGame", game: "doubt", config: {} })}
        />
      )}
      {open && game.id === "daifugo" && (
        <SimpleSetup
          hint="ローカルルールなしの基本ルール。3が一番弱く2が一番強い。場と同じ枚数でより強いカードを出し、全員パスで場が流れます。最初にあがった人の勝ち（大富豪）、最後の人の負け（大貧民）。（3〜6人）"
          onStart={() => props.send({ type: "selectGame", game: "daifugo", config: {} })}
        />
      )}
      {open && game.id === "stack" && (
        <SimpleSetup
          hint="順番に、左右に動くブロックをタップで落として積み上げます。はみ出した分は削れて細くなり、下の段から外して崩した人の負け。"
          onStart={() => props.send({ type: "selectGame", game: "stack", config: {} })}
        />
      )}
      {open && game.id === "slot" && (
        <SimpleSetup
          hint="自分のスマホでスロットを3回まわし、リールを1つずつ止めます。合計点が一番高い人の勝ち、一番低い人の負け。"
          onStart={() => props.send({ type: "selectGame", game: "slot", config: {} })}
        />
      )}
      {open && game.id === "daruma" && (
        <SimpleSetup
          hint="画面が緑の間だけ長押しで前に進み、赤になったらすぐ指を離す。赤で触っていたらスタートに戻されます。一番早くゴールした人の勝ち、一番遅れた人の負け。"
          onStart={() => props.send({ type: "selectGame", game: "daruma", config: {} })}
        />
      )}
      {open && game.id === "ato" && (
        <ChoiceSetup
          label="問題の数" choices={ATO_QUESTION_CHOICES} initial={5} suffix="問"
          hint="「グー」と「勝て！」のように出るので、正しい手を早押し。一番早い正解は2点、ほかの正解は1点、まちがいは−1点。"
          onStart={(questions) => props.send({ type: "selectGame", game: "ato", config: { questions } })}
        />
      )}
      {open && game.id === "memory" && (
        <SimpleSetup
          hint="全員のスマホに同じカードが並びます。順番に2枚めくってペアを探し、そろったらもう1回。取ったペアが一番少ない人の負け。"
          onStart={() => props.send({ type: "selectGame", game: "memory", config: {} })}
        />
      )}
      {open && game.id === "pittari" && <PittariSetup state={props.state} send={props.send} />}
      {open && game.id === "survey" && (
        <ChoiceSetup
          label="質問の数" choices={SURVEY_QUESTION_CHOICES} initial={3} suffix="問"
          hint="誰が誰に投票したかは誰にも見えません。勝ち負けと罰ゲームはなしです。"
          onStart={(questions) => props.send({ type: "selectGame", game: "survey", config: { questions } })}
        />
      )}
    </div>
  );
}

function TimingSetup({ playerCount, state, send }: { playerCount: number; state: RoomProps["state"]; send: RoomProps["send"] }) {
  const [random, setRandom] = useState(true);
  const [target, setTarget] = useState(10);
  const [mode, setMode] = useState<Mode>("solo");
  const [losers, setLosers] = useState(1);
  const max = maxLosers(playerCount);
  const loserCount = Math.min(losers, max);

  return (
    <div className="setup">
      <div className="field">
        <span>目標タイム</span>
        <div className="row">
          <button className={`btn small ${random ? "selected" : ""}`} onClick={() => setRandom(true)}>
            ランダム
          </button>
          <button className={`btn small ${!random ? "selected" : ""}`} onClick={() => setRandom(false)}>
            指定する
          </button>
        </div>
        {!random && (
          <Stepper value={target} min={TARGET_MIN} max={TARGET_MAX} onChange={setTarget} suffix="秒" />
        )}
      </div>
      <div className="field">
        <span>対戦方法</span>
        <div className="row">
          <button className={`btn small ${mode === "solo" ? "selected" : ""}`} onClick={() => setMode("solo")}>
            個人戦
          </button>
          <button className={`btn small ${mode === "team" ? "selected" : ""}`} onClick={() => setMode("team")}>
            チーム戦
          </button>
        </div>
      </div>
      {mode === "solo" ? (
        <div className="field">
          <span>負ける人数</span>
          <Stepper value={loserCount} min={1} max={max} onChange={setLosers} suffix="人" />
        </div>
      ) : (
        <>
          <p className="hint">チームの平均で、目標から遠いチームが全員負けです。</p>
          <TeamAssign state={state} send={send} />
        </>
      )}
      <StartButton
        problem={mode === "team" ? teamProblem(state, 1) : null}
        onClick={() =>
          send({ type: "selectGame", game: "timing", config: { target: random ? 0 : target, loserCount, mode } })
        }
      />
      
    </div>
  );
}

function ShiritoriSetup({ state, send }: { state: RoomProps["state"]; send: RoomProps["send"] }) {
  const [mode, setMode] = useState<Mode>("solo");
  const [minutes, setMinutes] = useState(3);
  return (
    <div className="setup">
      <div className="field">
        <span>{mode === "team" ? "制限時間（チームごと）" : "制限時間（全員で）"}</span>
        <Stepper value={minutes} min={MINUTES_MIN} max={MINUTES_MAX} onChange={setMinutes} suffix="分" />
      </div>
      <div className="field">
        <span>対戦方法</span>
        <div className="row">
          <button className={`btn small ${mode === "solo" ? "selected" : ""}`} onClick={() => setMode("solo")}>
            個人戦
          </button>
          <button className={`btn small ${mode === "team" ? "selected" : ""}`} onClick={() => setMode("team")}>
            チーム戦
          </button>
        </div>
      </div>
      <p className="hint">
        {mode === "solo"
          ? "時間がなくなるまで順番に描き続けます。描いたものの名前を書くと次の人へ。しりとりをつなげなかった人（最初の文字が違う・「ん」で終わる・白紙）が負け。"
          : "チームごとに同時に、時間がなくなるまで順番に描き続けます。つながった枚数が多いチームの勝ち。各チーム2人以上必要です。"}
      </p>
      {mode === "team" && <TeamAssign state={state} send={send} />}
      <StartButton
        problem={mode === "team" ? teamProblem(state, 2) : null}
        onClick={() => send({ type: "selectGame", game: "shiritori", config: { mode, minutes } })}
      />
    </div>
  );
}

function KujiSetup({ state, send }: { state: RoomProps["state"]; send: RoomProps["send"] }) {
  const players = joinedPlayers(state).length;
  const [hits, setHits] = useState(1);
  const [misses, setMisses] = useState(1);
  const safe = players - hits - misses;
  const problem = hits + misses === 0 ? "当たりかハズレを1枚以上にしてね" : safe < 0 ? `くじは参加者の${players}枚までです` : null;
  return (
    <div className="setup">
      <div className="field">
        <span>当たり（勝ち）</span>
        <Stepper value={hits} min={0} max={players} onChange={setHits} suffix="枚" />
      </div>
      <div className="field">
        <span>ハズレ（負け・罰ゲーム）</span>
        <Stepper value={misses} min={0} max={players} onChange={setMisses} suffix="枚" />
      </div>
      <p className="hint">
        参加者{players}人なので、残り{Math.max(0, safe)}枚はセーフ。人数分のくじが並ぶので、早い者勝ちで1枚選びます。結果は本人にしか見えず、全員引いたら発表。
      </p>
      <StartButton problem={problem} onClick={() => send({ type: "selectGame", game: "kuji", config: { hits, misses } })} />
    </div>
  );
}

function PittariSetup({ state, send }: { state: RoomProps["state"]; send: RoomProps["send"] }) {
  const [mode, setMode] = useState<Mode>("solo");
  return (
    <div className="setup">
      <div className="field">
        <span>対戦方法</span>
        <div className="row">
          <button className={`btn small ${mode === "solo" ? "selected" : ""}`} onClick={() => setMode("solo")}>
            全員で
          </button>
          <button className={`btn small ${mode === "team" ? "selected" : ""}`} onClick={() => setMode("team")}>
            チーム戦
          </button>
        </div>
      </div>
      <p className="hint">
        目標の数字が出ます。話したら負け！相談なしで1〜10をこっそり選び、全員選んだら「結果を見る」。合計がぴったりになるまで何回でも繰り返します。
        {mode === "team" ? "チームごとに別の目標で同時にスタート。少ない回数でそろえたチームの勝ち。各チーム2人以上。" : "全員で協力。話した人だけ負けです。"}
      </p>
      {mode === "team" && <TeamAssign state={state} send={send} />}
      <StartButton problem={mode === "team" ? teamProblem(state, 2) : null} onClick={() => send({ type: "selectGame", game: "pittari", config: { mode } })} />
    </div>
  );
}

function JankenSetup({ send }: { send: RoomProps["send"] }) {
  const [rule, setRule] = useState<"win" | "lose" | "rank">("win");
  return (
    <div className="setup">
      <div className="field">
        <span>ルール</span>
        <div className="row">
          <button className={`btn small ${rule === "win" ? "selected" : ""}`} onClick={() => setRule("win")}>
            勝ち残り
          </button>
          <button className={`btn small ${rule === "lose" ? "selected" : ""}`} onClick={() => setRule("lose")}>
            負け残り
          </button>
          <button className={`btn small ${rule === "rank" ? "selected" : ""}`} onClick={() => setRule("rank")}>
            順位決め
          </button>
        </div>
      </div>
      <p className="hint">
        {rule === "win"
          ? "全員が10秒以内に手を選んで一斉にジャンケン。勝った人だけ残り、最後の1人が勝ち。最初に抜けた人が負け。"
          : rule === "lose"
            ? "全員が10秒以内に手を選んで一斉にジャンケン。負けた人だけ残り、最後の1人が負け。"
            : "全員で一斉にジャンケンしたあと、勝ったグループと負けたグループが同時にそれぞれ続けて、全員の順位が決まるまで勝負します。1位が勝ち、最下位が負け。"}
        3種類の手が出たり全員同じ手だったりしたらあいこで、やり直しです。
      </p>
      <button className="btn primary big" onClick={() => send({ type: "selectGame", game: "janken", config: { rule } })}>
        このゲームで遊ぶ
      </button>
    </div>
  );
}

function SimpleSetup({ hint, onStart }: { hint: string; onStart: () => void }) {
  return (
    <div className="setup">
      <p className="hint">{hint}</p>
      <button className="btn primary big" onClick={onStart}>
        このゲームで遊ぶ
      </button>
    </div>
  );
}

function ChoiceSetup(props: {
  label: string;
  choices: number[];
  initial: number;
  suffix: string;
  hint: string;
  onStart: (value: number) => void;
}) {
  const [value, setValue] = useState(props.initial);
  return (
    <div className="setup">
      <div className="field">
        <span>{props.label}</span>
        <div className="row">
          {props.choices.map((c) => (
            <button key={c} className={`btn small ${value === c ? "selected" : ""}`} onClick={() => setValue(c)}>
              {c}
              {props.suffix}
            </button>
          ))}
        </div>
      </div>
      <p className="hint">{props.hint}</p>
      <button className="btn primary big" onClick={() => props.onStart(value)}>
        このゲームで遊ぶ
      </button>
    </div>
  );
}

function ModeChoiceSetup(props: {
  state: RoomProps["state"];
  send: RoomProps["send"];
  label: string;
  choices: number[];
  initial: number;
  suffix: string;
  hint: string;
  onStart: (value: number, mode: Mode) => void;
}) {
  const [value, setValue] = useState(props.initial);
  const [mode, setMode] = useState<Mode>("solo");
  return (
    <div className="setup">
      <div className="field">
        <span>{props.label}</span>
        <div className="row">
          {props.choices.map((c) => (
            <button key={c} className={`btn small ${value === c ? "selected" : ""}`} onClick={() => setValue(c)}>
              {c}
              {props.suffix}
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <span>対戦方法</span>
        <div className="row">
          <button className={`btn small ${mode === "solo" ? "selected" : ""}`} onClick={() => setMode("solo")}>
            個人戦
          </button>
          <button className={`btn small ${mode === "team" ? "selected" : ""}`} onClick={() => setMode("team")}>
            チーム戦
          </button>
        </div>
      </div>
      <p className="hint">
        {props.hint}
        {mode === "team" ? "チーム戦はチームの平均点で勝負。" : "一番点が高い人の勝ち、一番低い人の負け。"}
      </p>
      {mode === "team" && <TeamAssign state={props.state} send={props.send} />}
      <StartButton problem={mode === "team" ? teamProblem(props.state, 1) : null} onClick={() => props.onStart(value, mode)} />
    </div>
  );
}

/** Why team play can't start yet, or null when every player is in a team and both teams are big enough. */
function teamProblem(state: RoomProps["state"], minPerTeam: number): string | null {
  const ids = joinedPlayers(state);
  const teamOf = (id: string) => state.players.find((p) => p.id === id)?.team ?? null;
  if (ids.some((id) => !teamOf(id))) return "先にチームを決めよう";
  for (const t of ["A", "B"] as Team[]) {
    if (ids.filter((id) => teamOf(id) === t).length < minPerTeam) return `チーム${t}に${minPerTeam}人以上必要です`;
  }
  return null;
}

/** Team setup shown inside a game's settings when チーム戦 is chosen. Anyone can move anyone. */
function TeamAssign({ state, send }: { state: RoomProps["state"]; send: RoomProps["send"] }) {
  const ids = joinedPlayers(state);
  return (
    <div className="team-assign">
      <div className="team-assign-head">
        <span>チーム分け</span>
        <button className="btn small mint" onClick={() => send({ type: "shuffleTeams" })}>
          ランダムに分ける
        </button>
      </div>
      {ids.map((id) => {
        const p = state.players.find((x) => x.id === id)!;
        return (
          <div key={id} className="team-assign-row">
            <span className="who">{p.name}</span>
            {(["A", "B"] as Team[]).map((t) => (
              <button
                key={t}
                className={`btn small team-btn team-${t} ${p.team === t ? "selected" : ""}`}
                onClick={() => send({ type: "setTeam", team: t, playerId: id })}
              >
                {t}
              </button>
            ))}
          </div>
        );
      })}
    </div>
  );
}

function StartButton({ problem, onClick }: { problem: string | null; onClick: () => void }) {
  return (
    <button className="btn primary big" onClick={onClick} disabled={!!problem}>
      {problem ?? "このゲームで遊ぶ"}
    </button>
  );
}

function Stepper(props: { value: number; min: number; max: number; onChange: (v: number) => void; suffix: string }) {
  const { value, min, max, onChange, suffix } = props;
  return (
    <div className="stepper">
      <button className="btn small" onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min}>
        −
      </button>
      <span className="stepper-value">
        {value}
        {suffix}
      </span>
      <button className="btn small" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max}>
        ＋
      </button>
    </div>
  );
}
