// Play and result screens for 王様ゲーム, 時限爆弾リレー, たけのこニョッキ, ジャッジ投票,
// 傾けバランス, マジカルバナナ, 色だまし and 数字タッチ.

import { serverNow } from "../clock";
import { useEffect, useRef, useState } from "react";
import type { RoomProps } from "./RoomScreen";
import { CloseEarly, nameOf } from "./common";
import { Watching, WatchProgress } from "./PartyPlay";
import { Scoreboard, useMsLeft } from "./PartyPlay3";
import { useTimeUp } from "./PartyPlay4";
import { APPROX_UNITS, NUMTOUCH_COUNT, NUMTOUCH_MISS_MS, STROOP_COLORS, fillCommand, kingSlots, nextRelay, relayTeamOf, tiltRadius, tiltStanding, tiltTeamStanding, tiltWind, turnWind } from "../../shared/party5";
import type { TiltPos, TiltState } from "../../shared/types";
import { TeamDot, TeamOutcome } from "./TeamPlay";
import { TeamTotals } from "./ShinkenPlay";
import { tiltLive } from "../tiltLive";
import { playCymbal, playOut, playSuccess, playTap } from "../sound";

const colorOf = (id: string) => STROOP_COLORS.find((c) => c.id === id);

/** Pick losers from the participants, then send. Used by the games played out loud. */
function LoserPicker({ state, onDecide }: { state: RoomProps["state"]; onDecide: (losers: string[]) => void }) {
  const g = state.game!;
  const [losers, setLosers] = useState<string[]>([]);
  const toggle = (id: string) => setLosers(losers.includes(id) ? losers.filter((x) => x !== id) : [...losers, id]);
  return (
    <>
      <div className="ng-list">
        {g.participants.map((id) => (
          <div key={id} className={`card ng-row ${losers.includes(id) ? "out" : ""}`}>
            <span className="who">{nameOf(state, id)}</span>
            <button className={`btn small ${losers.includes(id) ? "danger" : ""}`} onClick={() => toggle(id)}>
              負け
            </button>
          </div>
        ))}
      </div>
      <button className={`btn primary big ${losers.length ? "stay" : ""}`} disabled={losers.length === 0} onClick={() => onDecide(losers)}>
        {losers.length === 0 ? "負けた人を選んでね" : "この結果で決定"}
      </button>
    </>
  );
}

// ---------------- 王様ゲーム ----------------

/** Only the king sees this: choose a command, then the numbers it is for. */
function KingOrder({ draft, count, send }: { draft: string; count: number; send: RoomProps["send"] }) {
  const slots = kingSlots(draft);
  const [picks, setPicks] = useState<number[]>([]);
  const ready = picks.length === slots;
  const toggle = (n: number) =>
    setPicks(picks.includes(n) ? picks.filter((x) => x !== n) : [...picks.slice(0, slots - 1), n]);
  return (
    <>
      <div className="card topic-card">
        <span className="sticker-title tilt">命令の候補</span>
        <strong className="secret-word">{fillCommand(draft, picks)}</strong>
      </div>
      {slots > 0 && (
        <>
          <p className="label">指名する番号を{slots}つ選ぶ</p>
          <div className="king-numbers">
            {Array.from({ length: count }, (_, i) => i + 1).map((n) => (
              <button key={n} className={`btn ${picks.includes(n) ? "on" : ""}`} aria-pressed={picks.includes(n)} onClick={() => toggle(n)}>
                {n}
              </button>
            ))}
          </div>
          {slots > 1 && <p className="hint">選んだ順に、左の○から入ります。もう一度押すと取り消せます。</p>}
        </>
      )}
      <div className="hilo-buttons">
        <button className="btn big" onClick={() => send({ type: "kingReroll" })}>
          別の命令
        </button>
        <button className="btn primary big" data-sound="none" disabled={!ready} onClick={() => send({ type: "kingAnnounce", picks })}>
          {ready ? "発表する" : "番号を選ぶ"}
        </button>
      </div>
    </>
  );
}

export function KingPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const k = g.king!;
  const iAmKing = k.king === me;
  const myNumber = k.numbers[me];
  useEffect(() => {
    if (k.command) playCymbal();
  }, [k.command]);
  return (
    <main className="page king">
      <p className="label">{k.round}ラウンド目</p>
      <div className={`turn-banner ${iAmKing ? "mine" : ""}`}>{iAmKing ? "あなたが王様！" : `王様は ${nameOf(state, k.king)} さん`}</div>
      {!iAmKing && myNumber !== undefined && (
        <div className="card hilo-card">
          <span className="mash-label">あなたの番号</span>
          <span className="hilo-num">{myNumber}</span>
          <small className="hint">ほかの人には見えません</small>
        </div>
      )}
      {!g.participants.includes(me) && <Watching />}
      {k.command ? (
        <div className="card topic-card acting">
          <span className="sticker-title tilt">王様の命令</span>
          <strong className="secret-word">{k.command}</strong>
        </div>
      ) : iAmKing ? (
        <KingOrder key={`${k.round}-${k.draft}`} draft={k.draft} count={g.participants.length - 1} send={send} />
      ) : (
        <p className="hint">王様が命令と番号を選んでいます…</p>
      )}
      {k.command && g.participants.includes(me) && (
        <button className="btn primary big stay" onClick={() => send({ type: "kingNext" })}>
          次のラウンド
        </button>
      )}
      <CloseEarly state={state} me={me} ask="王様ゲームを全員分終わりにしますか？" yes="終わる" onConfirm={() => send({ type: "closeRound" })}>
        終わる
      </CloseEarly>
    </main>
  );
}

// ---------------- 時限爆弾リレー ----------------

export function RelayPlay({ state, me, send }: RoomProps) {
  const r = state.game!.relay!;
  const mine = r.holder === me;
  const team = relayTeamOf(r, r.holder);
  const next = nextRelay(r);
  // Ticks speed up as time passes. When it explodes is never sent to phones.
  useEffect(() => {
    let stop = false;
    let t = 0;
    const tick = () => {
      if (stop) return;
      playTap();
      const elapsed = serverNow() - r.startedAt;
      t = window.setTimeout(tick, Math.max(250, 900 - elapsed / 60));
    };
    tick();
    return () => {
      stop = true;
      window.clearTimeout(t);
    };
  }, [r.startedAt]);
  // Every phone asks the server now and then whether it has gone off.
  useEffect(() => {
    const t = window.setInterval(() => send({ type: "roundTimeUp" }), 2000);
    return () => window.clearInterval(t);
  }, [send]);
  return (
    <main className={`page relay ${mine ? "holding" : ""}`}>
      <div className="card topic-card">
        <span className="sticker-title tilt">お題</span>
        <strong className="secret-word">{r.topic}</strong>
      </div>
      {team && (
        <div className={`turn-banner relay-team team-${team}`}>
          <TeamDot team={team} />
          爆弾はチーム{team}に！
        </div>
      )}
      <div className={`card relay-bomb ${mine ? "mine" : ""}`}>
        <span className="relay-fuse">BOMB</span>
        <span className="mash-label">{mine ? "あなたが持っています！" : `${nameOf(state, r.holder)} さんが持っています`}</span>
      </div>
      {mine ? (
        <button className="btn primary big huge" onClick={() => send({ type: "relayPass" })}>
          {team ? "答えて相手チームへパス" : "答えて次の人へパス"}
        </button>
      ) : (
        <p className="hint">{r.teams ? "お題に合うものを1つ答えたら、相手チームに爆弾が移ります。爆発したとき持っていたチームの負け。" : "お題に合うものを1つ答えたら、次の人に爆弾が移ります。いつ爆発するかは誰にもわかりません。"}</p>
      )}
      {r.teams ? (
        <p className="summary">
          次は <TeamDot team={relayTeamOf(r, next)} />
          {next === me ? "あなた！" : `${nameOf(state, next)} さん`}
        </p>
      ) : (
        <p className="hint">
          パス{r.passes}回・順番：{r.order.map((id) => nameOf(state, id)).join(" → ")}
        </p>
      )}
    </main>
  );
}

export function RelayResult({ state }: RoomProps) {
  const r = state.game!.relay!;
  const team = relayTeamOf(r, r.holder);
  return (
    <p className="summary">
      {team && `チーム${team}の `}
      {nameOf(state, r.holder)} さんの手元で爆発！（パス{r.passes}回）
    </p>
  );
}

// ---------------- たけのこニョッキ ----------------

export function NyokkiPlay({ state, send }: RoomProps) {
  return (
    <main className="page nyokki">
      <h2 className="page-title">たけのこニョッキ</h2>
      <div className="card rules-card">
        <p>1. 全員で手を合わせて「たけのこ たけのこ ニョッキッキ！」</p>
        <p>2. 好きなタイミングで「1ニョッキ！」と手を上げる。次の人は「2ニョッキ！」…と続ける</p>
        <p>3. 同時に言った人たちと、最後まで残った人が負け</p>
      </div>
      <p className="hint">終わったら、負けた人を選んで決定します。</p>
      <LoserPicker state={state} onDecide={(losers) => send({ type: "nyokkiResult", losers })} />
    </main>
  );
}

// ---------------- マジカルバナナ ----------------

export function BananaPlay({ state, me, send }: RoomProps) {
  const b = state.game!.banana!;
  const playing = state.game!.participants.includes(me);
  const [beat, setBeat] = useState(false);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!beat) return;
    const t = window.setInterval(() => {
      playTap();
      setN((x) => x + 1);
    }, 600);
    return () => window.clearInterval(t);
  }, [beat]);
  return (
    <main className="page banana">
      <p className="label">{b.round}つ目のお題</p>
      <div className={`card topic-card acting banana-word ${beat && n % 2 ? "pulse" : ""}`}>
        <span className="sticker-title tilt">マジカルバナナ</span>
        <strong className="secret-word">{b.word}といったら？</strong>
      </div>
      <p className="hint">「{b.word}といったら〇〇」「〇〇といったら△△」とリズムに合わせて連想をつなごう。詰まった人・つながっていない人が負け。</p>
      <div className="hilo-buttons">
        <button className={`btn big ${beat ? "selected" : ""}`} data-sound="none" onClick={() => setBeat(!beat)}>
          {beat ? "リズムを止める" : "リズムを鳴らす"}
        </button>
        <button className="btn big" disabled={!playing} onClick={() => send({ type: "bananaNext" })}>
          別のお題
        </button>
      </div>
      {playing ? <LoserPicker state={state} onDecide={(losers) => send({ type: "bananaResult", losers })} /> : <Watching />}
    </main>
  );
}

// ---------------- 自己評価ランキング ----------------

const placeText = (lo: number, hi: number) => (lo === hi ? `${lo}位` : `同率${lo}位`);

export function UnuborePlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const u = g.unubore!;
  const n = g.participants.length;
  const playing = g.participants.includes(me);
  const [ranks, setRanks] = useState<string[]>([]);
  const [guess, setGuess] = useState<number | null>(null);
  const done = (u.decided ?? []).includes(me);
  const order = [...g.participants].filter((id) => u.lo[id] !== undefined).sort((a, b) => u.lo[b] - u.lo[a]);
  useEffect(() => {
    if (u.stage === "reveal" && u.revealed > 0) (u.revealed === n ? playCymbal : playTap)();
  }, [u.revealed, u.stage, n]);

  const toggle = (id: string) =>
    setRanks((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < u.picks ? [...prev, id] : prev));

  if (u.stage === "topic") {
    const chooser = u.chooser === me;
    return (
      <main className="page unubore">
        <h2 className="page-title">自己評価ランキング</h2>
        <div className={`turn-banner ${chooser ? "mine" : ""}`}>{chooser ? "お題を選んでください" : `${nameOf(state, u.chooser)} さんがお題を選んでいます`}</div>
        <div className="stack">
          {u.topicChoices.map((t, i) => (
            <button key={t} className="btn big topic-choice" disabled={!chooser} onClick={() => send({ type: "unuboreTopic", index: i })}>
              {t}
            </button>
          ))}
        </div>
      </main>
    );
  }

  const topicCard = (
    <div className="card topic-card">
      <span className="sticker-title tilt">お題</span>
      <strong className="secret-word">{u.topic}</strong>
    </div>
  );

  if (u.stage === "vote") {
    return (
      <main className="page unubore">
        {topicCard}
        {!playing ? (
          <WatchProgress state={state} label="投票した" done={u.decided ?? []} />
        ) : done ? (
          <p className="summary">
            投票済み（{(u.decided ?? []).length} / {n}人）
          </p>
        ) : (
          <>
            <p className="hint">自分以外から上位{u.picks}人を、1位から順にタップ（もう一度押すと取り消し）。誰が誰に入れたかは見えません。</p>
            <div className="ng-list">
              {g.participants
                .filter((id) => id !== me)
                .map((id) => {
                  const place = ranks.indexOf(id);
                  return (
                    <button key={id} className={`card ng-row pick-row ${place >= 0 ? "won" : ""}`} onClick={() => toggle(id)}>
                      <span className="rank">{place >= 0 ? `${place + 1}位` : ""}</span>
                      <span className="who">{nameOf(state, id)}</span>
                    </button>
                  );
                })}
            </div>
            <p className="hint">自分は{n}人中、何位だと思う？</p>
            <div className="place-grid">
              {Array.from({ length: n }, (_, i) => i + 1).map((k) => (
                <button key={k} className={`pill ${guess === k ? "active" : ""}`} onClick={() => setGuess(k)}>
                  {k}位
                </button>
              ))}
            </div>
            <button
              className={`btn primary big ${ranks.length === u.picks && guess !== null ? "stay" : ""}`}
              disabled={ranks.length !== u.picks || guess === null}
              onClick={() => send({ type: "unuboreSubmit", ranks, guess: guess! })}
            >
              {ranks.length !== u.picks ? `あと${u.picks - ranks.length}人選んでね` : guess === null ? "自分の順位を予想してね" : "これで決定"}
            </button>
          </>
        )}
        <CloseEarly state={state} me={me} ask="まだの人がいても、投票を締め切りますか？" yes="発表する" onConfirm={() => send({ type: "closeRound" })}>
          そろっていないけど発表する
        </CloseEarly>
      </main>
    );
  }

  // reveal: lowest place first, one at a time
  const shown = order.slice(0, u.revealed);
  return (
    <main className="page unubore">
      {topicCard}
      <ul className="ranking">
        {[...shown].reverse().map((id) => {
          const gap = unuboreGapView(u, id);
          return (
            <li key={id} className={`${gap !== null && gap > 0 ? "loser" : gap === 0 ? "winner" : ""} ${id === me ? "me" : ""}`}>
              <span className="rank place">{placeText(u.lo[id], u.hi[id])}</span>
              <span className="who">
                {nameOf(state, id)}{" "}
                <small className="note">
                  {u.points[id]}点・予想{u.guesses[id] === undefined ? "なし" : `${u.guesses[id]}位`}
                </small>
              </span>
              {gap !== null && <span className={`mark ${gap > 0 ? "lose" : "win"}`}>{gap > 0 ? `うぬぼれ+${gap}` : gap < 0 ? "謙遜しすぎ" : "ぴったり"}</span>}
            </li>
          );
        })}
      </ul>
      {!playing ? (
        <Watching />
      ) : u.revealed < n ? (
        <button className="btn primary big huge" data-sound="none" onClick={() => send({ type: "unuboreReveal" })}>
          {u.revealed === 0 ? `${n}位から発表する` : "次の人を発表"}
        </button>
      ) : (
        <button className="btn primary big" onClick={() => send({ type: "closeRound" })}>
          勝ち負けを見る
        </button>
      )}
    </main>
  );
}

function unuboreGapView(u: NonNullable<RoomProps["state"]["game"]>["unubore"] & object, id: string): number | null {
  const g = u.guesses[id];
  if (g === undefined || u.lo[id] === undefined) return null;
  if (g < u.lo[id]) return u.lo[id] - g;
  if (g > u.hi[id]) return u.hi[id] - g;
  return 0;
}

export function UnuboreResult(props: RoomProps) {
  const { state, me } = props;
  const u = state.game!.unubore!;
  const r = state.game!.result!;
  if (u.stage !== "reveal") return <p className="summary">投票がありませんでした</p>;
  const ids = [...state.game!.participants].sort((a, b) => (u.lo[a] ?? 99) - (u.lo[b] ?? 99));
  return (
    <>
      <p className="summary">{u.topic}</p>
      <ul className="ranking">
        {ids.map((id) => {
          const gap = unuboreGapView(u, id);
          return (
            <li key={id} className={`${r.winners.includes(id) ? "winner" : ""} ${r.losers.includes(id) ? "loser" : ""} ${id === me ? "me" : ""}`}>
              <span className="rank place">{placeText(u.lo[id], u.hi[id])}</span>
              <span className="who">
                {nameOf(state, id)}{" "}
                <small className="note">
                  予想{u.guesses[id] === undefined ? "なし" : `${u.guesses[id]}位`}
                  {gap !== null && gap < 0 ? "・謙遜しすぎ" : ""}
                </small>
              </span>
              {r.winners.includes(id) && <span className="mark win">勝ち</span>}
              {r.losers.includes(id) && <span className="mark lose">負け</span>}
            </li>
          );
        })}
      </ul>
    </>
  );
}

// ---------------- だいたい当てクイズ ----------------

/** Years are written without a comma (1958年, not 1,958年). */
export const fmt = (v: number, unit: string) => (unit === "年" ? String(v) : v.toLocaleString("ja-JP"));

/** Under the question: the unit to answer in, spelled out. */
export function ApproxUnit({ unit }: { unit: string }) {
  const u = APPROX_UNITS[unit];
  return (
    <p className="approx-unit">
      {unit === "" ? (
        <b>単位なし（数字だけ）</b>
      ) : (
        <>
          単位は <b>{u ? `${unit}（${u.name}）` : unit}</b>
          {u?.hint && <small>{u.hint}</small>}
        </>
      )}
    </p>
  );
}

export function ApproxPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const a = g.approx!;
  const item = a.items[a.index];
  const playing = g.participants.includes(me);
  const [value, setValue] = useState("");
  const done = (a.decided ?? []).includes(me);
  useEffect(() => {
    setValue("");
    if (a.revealed) playCymbal();
  }, [a.index, a.revealed]);

  const dist = (id: string) => (a.answers[id] === undefined ? Infinity : Math.abs(a.answers[id] - item.answer));
  const ids = [...g.participants].sort((x, y) => dist(x) - dist(y));
  const min = Math.min(...ids.map(dist));
  const max = Math.max(...ids.map(dist));
  const num = Number(value);

  return (
    <main className="page approx">
      <p className="label">
        {a.index + 1} / {a.items.length} 問目
      </p>
      <div className="card topic-card">
        <span className="sticker-title tilt">だいたいでOK</span>
        <strong className="secret-word">{item.q}</strong>
        <ApproxUnit unit={item.unit} />
      </div>
      {a.revealed ? (
        <>
          <div className="card hilo-card">
            <span className="mash-label">正解</span>
            <span className="hilo-num small">
              {fmt(item.answer, item.unit)}
              <small className="unit">{item.unit}</small>
            </span>
          </div>
          <ul className="ranking">
            {ids.map((id) => {
              const near = min !== max && dist(id) === min;
              const far = min !== max && dist(id) === max;
              return (
                <li key={id} className={`${near ? "winner" : ""} ${far ? "loser" : ""} ${id === me ? "me" : ""}`}>
                  <span className="who">
                    {nameOf(state, id)}{" "}
                    <small className="note">{a.answers[id] === undefined ? "答えなし" : `${fmt(a.answers[id], item.unit)}${item.unit}`}</small>
                  </span>
                  {near && <span className="mark win">ニアピン +1</span>}
                  {far && <span className="mark lose">一番遠い −1</span>}
                </li>
              );
            })}
          </ul>
          <Scoreboard state={state} me={me} scores={a.scores} />
          {playing && (
            <button className="btn primary big stay" onClick={() => send({ type: "approxNext" })}>
              {a.index + 1 >= a.items.length ? "結果を見る" : "次の問題"}
            </button>
          )}
        </>
      ) : !playing ? (
        <WatchProgress state={state} label="答えた" done={a.decided ?? []} />
      ) : done ? (
        <p className="summary">
          回答済み（{(a.decided ?? []).length} / {g.participants.length}人）
        </p>
      ) : (
        <form
          className="guess-form card"
          onSubmit={(e) => {
            e.preventDefault();
            if (value !== "" && Number.isFinite(num)) send({ type: "approxAnswer", value: num });
          }}
        >
          <div className="approx-input">
            <input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value.replace(/[^0-9.]/g, "").slice(0, 12))} placeholder="数字を入力" autoFocus />
            <span className="unit">{item.unit}</span>
          </div>
          <button className="btn primary big" type="submit" disabled={value === "" || !Number.isFinite(num)}>
            {value === "" || !Number.isFinite(num) ? "これで決定" : `「${fmt(num, item.unit)}${item.unit}」で決定`}
          </button>
        </form>
      )}
      {!a.revealed && (
        <CloseEarly key={a.index} state={state} me={me} ask="まだの人がいても、回答を締め切りますか？" yes="答えを見る" onConfirm={() => send({ type: "closeRound" })}>
          そろっていないけど答えを見る
        </CloseEarly>
      )}
    </main>
  );
}

/** Every question of the finished game with the right answer and everyone's guesses, closest first. */
export function ApproxReview({ state, me }: RoomProps) {
  const g = state.game!;
  const a = g.approx!;
  const history = a.history ?? [];
  if (history.length === 0) return null;
  return (
    <>
      <p className="summary">問題の振り返り</p>
      {history.map((answers, i) => {
        const item = a.items[i];
        const dist = (id: string) => (answers[id] === undefined ? Infinity : Math.abs(answers[id] - item.answer));
        const ids = [...g.participants].sort((x, y) => dist(x) - dist(y));
        const min = dist(ids[0]);
        const max = dist(ids[ids.length - 1]);
        return (
          <section key={i} className="card quiz-review">
            <h3 className="question-small">
              {i + 1}. {item.q}
            </h3>
            <p>
              正解：
              <strong>
                {fmt(item.answer, item.unit)}
                {item.unit}
              </strong>
            </p>
            <div className="chips">
              {ids.map((id) => (
                <span key={id} className={`chip ${min !== max && dist(id) === min ? "ok" : ""} ${min !== max && dist(id) === max ? "ng" : ""} ${id === me ? "me" : ""}`}>
                  {nameOf(state, id)} <small className="note">{answers[id] === undefined ? "答えなし" : `${fmt(answers[id], item.unit)}${item.unit}`}</small>
                </span>
              ))}
            </div>
          </section>
        );
      })}
    </>
  );
}

// ---------------- 傾けバランス ----------------

type DOE = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<"granted" | "denied"> };

export async function askTiltPermission(): Promise<boolean> {
  const D = (window as unknown as { DeviceOrientationEvent?: DOE }).DeviceOrientationEvent;
  if (!D) return false;
  if (typeof D.requestPermission === "function") {
    try {
      return (await D.requestPermission()) === "granted";
    } catch {
      return false;
    }
  }
  return true;
}

export function TiltPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const t = g.tilt!;
  const playing = g.participants.includes(me);
  const toStart = useMsLeft(t.startAt);
  const left = Math.ceil(useMsLeft(t.endsAt) / 1000);
  const fell = t.falls.find((f) => f.id === me);
  const standing = tiltStanding(t, g.participants);
  const teamOf = (id: string) => t.teams?.[id];
  // Your own team first, to cheer them on.
  const watched = [...standing].sort((a, b) => Number(teamOf(b) === teamOf(me)) - Number(teamOf(a) === teamOf(me)));
  useTimeUp(left, t.stage === "play" && toStart === 0, send);

  if (t.stage === "ready") {
    const ready = t.ready.includes(me);
    return (
      <main className="page tilt-game">
        <h2 className="page-title">傾けバランス</h2>
        <p className="hint">スマホを平らに持って、傾けてボールを円の中に保とう。風は矢印の方向から吹いてきて、数秒ごとに向きが変わります。風はだんだん強くなり、円もだんだん狭くなります。{t.teams ? "相手チームが全員落とすまで、1人でも残っていたチームの勝ち。" : g.oneLoss ? "1人落としたら終わりで、その人の負け。" : "最初に落とした人の負け、最後まで残った人の勝ち。"}</p>
        {playing ? (
          <button
            className={`btn big ${ready ? "selected" : "primary"}`}
            disabled={ready}
            onClick={async () => {
              await askTiltPermission();
              send({ type: "tiltReady" });
            }}
          >
            {ready ? "準備OK！" : "準備OK（傾きセンサーを使う）"}
          </button>
        ) : (
          <Watching />
        )}
        <p className="summary">
          準備OK {t.ready.length} / {g.participants.length}人
        </p>
        <button className="btn ghost" onClick={() => send({ type: "tiltGo" })}>
          そろっていないけど始める
        </button>
      </main>
    );
  }

  return (
    <main className="page tilt-game">
      <div className="draw-head">
        <h2 className="page-title">傾けバランス</h2>
        <span className="timer">{toStart > 0 ? "--" : left}</span>
      </div>
      {t.teams && <TeamTotals a={`残り${tiltTeamStanding(t, g.participants, "A")}人`} b={`残り${tiltTeamStanding(t, g.participants, "B")}人`} />}
      {playing && !fell ? (
        <TiltArena
          startAt={t.startAt}
          countdown={toStart}
          watched={state.players.some((p) => p.connected && !standing.includes(p.id))}
          onMove={(pos) => send({ type: "tiltPos", ...pos })}
          onFall={() => send({ type: "tiltFall" })}
        />
      ) : (
        <>
          {fell ? (
            <div className="card tilt-fell">
              <span className="mash-label">落ちた！</span>
              <span className="hilo-num small">{(fell.ms / 1000).toFixed(1)}秒</span>
            </div>
          ) : (
            <Watching />
          )}
          {t.teams && fell && <p className="summary">残った仲間を応援しよう！</p>}
          <TiltWatch state={state} ids={watched} startAt={t.startAt} teams={t.teams} />
        </>
      )}
      <ul className="ranking">
        {g.participants.map((id) => {
          const f = t.falls.find((x) => x.id === id);
          return (
            <li key={id} className={`${f ? "loser" : ""} ${id === me ? "me" : ""}`}>
              <span className="who">
                <TeamDot team={teamOf(id)} />
                {nameOf(state, id)}
              </span>
              <span className={`mark ${f ? "lose" : "win"}`}>{f ? `${(f.ms / 1000).toFixed(1)}秒で落下` : "がんばり中"}</span>
            </li>
          );
        })}
      </ul>
    </main>
  );
}

/** The 8 directions the wind can come from, clockwise from the right (y points down). */
const WIND_FROM = ["右", "右下", "下", "左下", "左", "左上", "上", "右上"];

function windText(wind: number, elapsed: number): string {
  const from = Math.round((wind + Math.PI) / (Math.PI / 4));
  const w = tiltWind(elapsed);
  return `${WIND_FROM[((from % 8) + 8) % 8]}から${w < 0.6 ? "弱い" : w < 1.2 ? "強い" : "猛烈な"}風`;
}

function paintTilt(el: HTMLElement, pos: TiltPos, elapsed: number) {
  const set = (k: string, v: number) => el.style.setProperty(k, v.toFixed(4));
  set("--px", pos.x);
  set("--py", pos.y);
  set("--r", tiltRadius(elapsed));
  set("--wind", pos.wind);
  set("--gust", Math.min(1, tiltWind(elapsed) / 2));
}

/** What's drawn: the shrinking circle, the wind blowing across it and the ball. paintTilt moves it all. */
function TiltDisc() {
  return (
    <>
      <div className="tilt-arena">
        <div className="tilt-zone" />
        <div className="tilt-wind">
          {[18, 38, 62, 82].map((top, i) => (
            <i key={top} style={{ top: `${top}%`, animationDelay: `${-0.35 * i}s` }} />
          ))}
        </div>
        <div className="tilt-center" />
        <div className="tilt-ball" />
      </div>
      <div className="tilt-from">
        <svg viewBox="0 0 40 40" aria-hidden="true">
          <path d="M4 14h14V5l18 15-18 15v-9H4z" />
        </svg>
      </div>
    </>
  );
}

/** Everyone still balancing, live, for those who have dropped the ball or sat out. */
export function TiltWatch({ state, ids, startAt, headStart = 0, teams }: { state: RoomProps["state"]; ids: string[]; startAt: number; headStart?: number; teams?: TiltState["teams"] }) {
  const els = useRef(new Map<string, HTMLDivElement>());
  useEffect(() => {
    tiltLive.clear(); // nothing left over from the last game
    const shown = new Map<string, TiltPos>();
    let raf = 0;
    let last = performance.now();
    const step = (ts: number) => {
      const k = 1 - Math.exp(-(ts - last) / 80); // glide between the positions received
      last = ts;
      for (const [id, el] of els.current) {
        const live = tiltLive.get(id);
        el.classList.toggle("waiting", !live);
        if (live) {
          const p = shown.get(id) ?? { ...live };
          p.x += (live.x - p.x) * k;
          p.y += (live.y - p.y) * k;
          p.wind += (live.wind - p.wind) * k;
          shown.set(id, p);
          paintTilt(el, p, serverNow() - startAt + headStart);
        } else paintTilt(el, { x: 0, y: 0, wind: 0 }, serverNow() - startAt + headStart);
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [startAt, headStart]);
  if (ids.length === 0) return null;
  return (
    <>
      <p className="summary">残り{ids.length}人の様子</p>
      <div className={`tilt-watch ${ids.length === 1 ? "one" : ""}`}>
        {ids.map((id) => (
          <div key={id} className="card tilt-mini">
            <div
              className="tilt-stage"
              ref={(el) => {
                if (el) els.current.set(id, el);
                else els.current.delete(id);
              }}
            >
              <TiltDisc />
            </div>
            <span className="who">
              <TeamDot team={teams?.[id]} />
              {nameOf(state, id)}
            </span>
          </div>
        ))}
      </div>
    </>
  );
}

const TILT_SEND_MS = 125;

/** The ball. Tilt (or a finger drag where there's no sensor) pushes it; wind grows stronger and the circle shrinks over time. */
export function TiltArena({
  startAt,
  headStart = 0,
  countdown,
  watched,
  onMove,
  onFall,
}: {
  startAt: number;
  /** Begin with the wind and circle of this many ms into the game. */
  headStart?: number;
  countdown: number;
  /** Someone is watching, so the ball's position needs sending. */
  watched: boolean;
  onMove: (pos: TiltPos) => void;
  onFall: () => void;
}) {
  const windRef = useRef<HTMLParagraphElement>(null);
  const arenaRef = useRef<HTMLDivElement>(null);
  const tilt = useRef<{ x: number; y: number } | null>(null);
  const base = useRef<{ x: number; y: number } | null>(null);
  const drag = useRef({ x: 0, y: 0 });
  const [sensor, setSensor] = useState(true);
  const fallRef = useRef(onFall);
  fallRef.current = onFall;
  const moveRef = useRef<((pos: TiltPos) => void) | null>(null);
  moveRef.current = watched ? onMove : null;

  useEffect(() => {
    const onTilt = (e: DeviceOrientationEvent) => {
      if (e.gamma === null || e.beta === null) return;
      tilt.current = { x: e.gamma, y: e.beta };
    };
    window.addEventListener("deviceorientation", onTilt);
    const check = window.setTimeout(() => setSensor(tilt.current !== null), 1500);
    return () => {
      window.removeEventListener("deviceorientation", onTilt);
      window.clearTimeout(check);
    };
  }, []);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const p = { x: 0, y: 0 };
    const v = { x: 0, y: 0 };
    const from = Math.random() * Math.PI * 2;
    const wind = { angle: from, target: from, nextAt: 0 };
    let done = false;
    let sentAt = 0;
    const step = (ts: number) => {
      const dt = Math.min(0.05, (ts - last) / 1000);
      last = ts;
      const now = serverNow();
      if (now >= startAt && !done) {
        if (base.current === null && tilt.current) base.current = { ...tilt.current };
        const elapsed = now - startAt + headStart;
        let ax = 0;
        let ay = 0;
        if (tilt.current && base.current) {
          ax = (tilt.current.x - base.current.x) / 25;
          ay = (tilt.current.y - base.current.y) / 25;
        } else {
          ax = drag.current.x;
          ay = drag.current.y;
        }
        turnWind(wind, elapsed, dt, Math.random);
        const strength = tiltWind(elapsed);
        ax += Math.cos(wind.angle) * strength;
        ay += Math.sin(wind.angle) * strength;
        v.x = (v.x + ax * dt * 2.2) * (1 - 0.6 * dt);
        v.y = (v.y + ay * dt * 2.2) * (1 - 0.6 * dt);
        p.x += v.x * dt;
        p.y += v.y * dt;
        if (Math.hypot(p.x, p.y) > tiltRadius(elapsed)) {
          done = true;
          playOut();
          fallRef.current();
        } else if (moveRef.current && ts - sentAt >= TILT_SEND_MS) {
          sentAt = ts;
          const round = (n: number) => Math.round(n * 1000) / 1000;
          moveRef.current({ x: round(p.x), y: round(p.y), wind: round(wind.angle) });
        }
      }
      if (arenaRef.current) paintTilt(arenaRef.current, { ...p, wind: wind.angle }, now - startAt + headStart);
      if (windRef.current) {
        const text = windText(wind.angle, now - startAt + headStart);
        if (windRef.current.textContent !== text) windRef.current.textContent = text;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [startAt, headStart]);

  const onPointer = (e: React.PointerEvent) => {
    if (sensor) return;
    const r = arenaRef.current!.getBoundingClientRect();
    drag.current = { x: ((e.clientX - r.left) / r.width - 0.5) * 2, y: ((e.clientY - r.top) / r.height - 0.5) * 2 };
  };

  return (
    <>
      <div
        ref={arenaRef}
        className="tilt-stage"
        onPointerDown={onPointer}
        onPointerMove={onPointer}
        onPointerUp={() => (drag.current = { x: 0, y: 0 })}
      >
        <TiltDisc />
        {countdown > 0 && <span className="tilt-count">{Math.ceil(countdown / 1000)}</span>}
      </div>
      <p ref={windRef} className="tilt-wind-text" />
      <p className="hint">{sensor ? "スマホを傾けてボールを円の中に保とう" : "傾きセンサーが使えないので、指を置いた方向にボールが転がります"}</p>
    </>
  );
}

export function TiltResult(props: RoomProps) {
  const { state, me } = props;
  const t = state.game!.tilt!;
  const r = state.game!.result!;
  const msOf = (id: string) => t.falls.find((f) => f.id === id)?.ms ?? Infinity;
  const ids = [...state.game!.participants].sort((a, b) => msOf(b) - msOf(a));
  if (t.falls.length === 0) return <p className="summary">誰も落とさなかった！引き分け</p>;
  return (
    <>
      {t.teams && <TeamOutcome state={state} teams={t.teams} score={(team) => `残り${tiltTeamStanding(t, state.game!.participants, team)}人`} />}
      <ul className="ranking">
        {ids.map((id) => {
          const ms = msOf(id);
          return (
            <li key={id} className={`${r.winners.includes(id) ? "winner" : ""} ${r.losers.includes(id) ? "loser" : ""} ${id === me ? "me" : ""}`}>
              <span className="who">
                <TeamDot team={t.teams?.[id]} />
                {nameOf(state, id)} <small className="note">{ms === Infinity ? "最後まで落とさず" : `${(ms / 1000).toFixed(1)}秒で落下`}</small>
              </span>
              {r.winners.includes(id) && <span className="mark win">勝ち</span>}
              {r.losers.includes(id) && <span className="mark lose">負け</span>}
            </li>
          );
        })}
      </ul>
    </>
  );
}

// ---------------- 色だまし ----------------

export function StroopPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const st = g.stroop!;
  const playing = g.participants.includes(me);
  const toShow = useMsLeft(st.showAt);
  const toEnd = useMsLeft(st.endsAt);
  const mine = st.answers[me];
  const shown = toShow === 0;

  // Ask the server to move on when the answer time or the reveal pause is over.
  useEffect(() => {
    const due = st.revealed ? st.nextAt : st.endsAt;
    const wait = Math.max(0, due - serverNow()) + 300;
    const first = window.setTimeout(() => send({ type: "roundTimeUp" }), wait);
    const again = window.setInterval(() => {
      if (serverNow() > due) send({ type: "roundTimeUp" });
    }, 2000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(again);
    };
  }, [st.revealed, st.index, st.nextAt, st.endsAt, send]);

  useEffect(() => {
    if (!st.revealed) return;
    const a = st.answers[me];
    if (!a) return;
    (a.choice === st.q.ink ? playSuccess : playOut)();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [st.revealed, st.index]);

  const word = colorOf(st.q.word);
  const ink = colorOf(st.q.ink);
  const fastest = st.revealed
    ? Object.entries(st.answers)
        .filter(([, a]) => a.choice === st.q.ink)
        .sort((a, b) => a[1].ms - b[1].ms)[0]?.[0]
    : undefined;

  return (
    <main className="page stroop">
      <div className="draw-head">
        <p className="label">
          {st.index + 1} / {st.config.questions} 問目
        </p>
        <span className="timer">{!shown ? "--" : st.revealed ? "-" : Math.ceil(toEnd / 1000)}</span>
      </div>
      <p className="hint center-text">文字の「色」を答えよう！</p>
      <div className="card stroop-card">
        {shown && word && ink ? (
          <span className="stroop-word" style={{ color: ink.hex }}>
            {word.name}
          </span>
        ) : (
          <span className="mash-big">{Math.ceil(toShow / 1000)}</span>
        )}
      </div>
      {st.revealed ? (
        <>
          <p className="summary">
            正解は「{ink?.name}」{fastest ? `／一番早かったのは ${nameOf(state, fastest)} さん` : ""}
          </p>
          <ul className="ranking">
            {g.participants.map((id) => {
              const a = st.answers[id];
              const right = a?.choice === st.q.ink;
              return (
                <li key={id} className={`${right ? "winner" : ""} ${id === me ? "me" : ""}`}>
                  <span className="who">
                    {nameOf(state, id)} <small className="note">{a ? `${colorOf(a.choice)?.name}・${(a.ms / 1000).toFixed(2)}秒` : "答えなし"}</small>
                  </span>
                  <span className={`mark ${right ? "win" : "lose"}`}>{right ? (id === fastest ? "+2" : "+1") : "×"}</span>
                </li>
              );
            })}
          </ul>
        </>
      ) : !playing ? (
        <Watching />
      ) : (
        <div className="stroop-choices">
          {(shown ? st.q.choices : ["", "", "", ""]).map((c, i) => (
            <button
              key={c || i}
              className={`btn big stroop-choice ${mine?.choice === c ? "selected" : ""}`}
              disabled={!shown || !!mine}
              data-sound="none"
              onClick={() => send({ type: "stroopAnswer", choice: c })}
            >
              {colorOf(c)?.name ?? "　"}
            </button>
          ))}
        </div>
      )}
      {mine && !st.revealed && <p className="summary">回答済み。みんなを待っています…</p>}
      <Scoreboard state={state} me={me} scores={st.scores} />
    </main>
  );
}

// ---------------- 数字タッチ ----------------

export function NumTouchPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const n = g.numtouch!;
  const playing = g.participants.includes(me);
  const toStart = useMsLeft(n.startAt);
  const toEnd = useMsLeft(n.endsAt);
  const [next, setNext] = useState(1);
  const [miss, setMiss] = useState<number | null>(null);
  const [misses, setMisses] = useState(0);
  const myTime = n.times[me];
  useTimeUp(Math.ceil(toEnd / 1000), toStart === 0, send);

  const touch = (k: number) => {
    if (toStart > 0 || next > NUMTOUCH_COUNT) return;
    if (k < next) return; // a double tap on a finished number is not a mistake
    if (k !== next) {
      setMiss(k);
      setMisses(misses + 1);
      playOut();
      window.setTimeout(() => setMiss(null), 300);
      return;
    }
    playTap();
    if (k === NUMTOUCH_COUNT) {
      playSuccess();
      send({ type: "numtouchDone", misses });
    }
    setNext(k + 1);
  };

  const finished = Object.keys(n.times).length;
  return (
    <main className="page numtouch">
      <div className="draw-head">
        <h2 className="page-title">{next > NUMTOUCH_COUNT ? "ゴール！" : `次は ${next}`}</h2>
        <span className="timer">{toStart > 0 ? Math.ceil(toStart / 1000) : Math.ceil(toEnd / 1000)}</span>
      </div>
      {!playing ? (
        <Watching />
      ) : (
        <div className={`numtouch-grid ${toStart > 0 ? "waiting" : ""}`}>
          {n.layout.map((k) => (
            <button
              key={k}
              className={`numtouch-cell ${k < next ? "done" : ""} ${miss === k ? "miss" : ""}`}
              data-sound="none"
              onPointerDown={(e) => {
                e.preventDefault();
                touch(k);
              }}
            >
              {toStart > 0 ? "" : k}
            </button>
          ))}
        </div>
      )}
      {playing && misses > 0 && (
        <p className="numtouch-miss" key={misses}>
          ミス{misses}回 <strong>+{(misses * NUMTOUCH_MISS_MS) / 1000}秒</strong>
        </p>
      )}
      {myTime !== undefined && <p className="summary">あなたのタイム {(myTime / 1000).toFixed(2)}秒</p>}
      <p className="hint">
        ゴールした人 {finished} / {g.participants.length}人・1から{NUMTOUCH_COUNT}まで順番にタッチ。間違えるたびに+1秒。一番速い人の勝ち、一番遅い人の負け。
      </p>
    </main>
  );
}

export function NumTouchResult(props: RoomProps) {
  const { state, me } = props;
  const n = state.game!.numtouch!;
  const r = state.game!.result!;
  const t = (id: string) => n.times[id] ?? Infinity;
  const ids = [...state.game!.participants].sort((a, b) => t(a) - t(b));
  return (
    <ul className="ranking">
      {ids.map((id, i) => (
        <li key={id} className={`${r.winners.includes(id) ? "winner" : ""} ${r.losers.includes(id) ? "loser" : ""} ${id === me ? "me" : ""}`}>
          <span className="rank">{i + 1}</span>
          <span className="who">
            {nameOf(state, id)} <small className="note">{t(id) === Infinity ? "時間切れ" : `${(t(id) / 1000).toFixed(2)}秒${n.misses[id] ? `（ミス${n.misses[id]}回 +${(n.misses[id] * NUMTOUCH_MISS_MS) / 1000}秒こみ）` : ""}`}</small>
          </span>
          {r.winners.includes(id) && <span className="mark win">勝ち</span>}
          {r.losers.includes(id) && <span className="mark lose">負け</span>}
        </li>
      ))}
    </ul>
  );
}
