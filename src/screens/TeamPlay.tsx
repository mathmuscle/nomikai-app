// チーム戦 of 笑ったら負け, 数字タッチ and だいたい当てクイズ, and what the team games show in common.

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { RoomProps } from "./RoomScreen";
import { CloseEarly, nameOf, useStalled } from "./common";
import { Watching } from "./PartyPlay";
import { useMsLeft } from "./PartyPlay3";
import { useTimeUp } from "./PartyPlay4";
import { ApproxUnit, fmt } from "./PartyPlay5";
import { TeamTotals } from "./ShinkenPlay";
import { waraiListeners, waraiTeamLaughs } from "../../shared/party4";
import { NUMTOUCH_COUNT } from "../../shared/party5";
import { NUMTOUCH_LOCK_MS, otherTeam, TEAMS } from "../../shared/teamplay";
import type { NumTouchTeam, Team } from "../../shared/types";
import { playCymbal, playOut, playSuccess, playTap } from "../sound";

export function TeamDot({ team }: { team: Team | null | undefined }) {
  return team ? <span className={`team-dot team-${team}`}>{team}</span> : null;
}

/** The two teams side by side with their score, at the top of a result. */
export function TeamOutcome({ state, teams, score }: { state: RoomProps["state"]; teams: Record<string, Team>; score: (team: Team) => ReactNode }) {
  const { winners } = state.game!.result!;
  return (
    <div className="team-results">
      {TEAMS.map((t) => {
        const won = winners.some((id) => teams[id] === t);
        return (
          <div key={t} className={`card team-result team-${t} ${won ? "won" : "lost"}`}>
            <div className="team-label">チーム{t}</div>
            <div className="team-score">{score(t)}</div>
            <div className="team-outcome">{won ? "勝ち！" : winners.length ? "負け" : "引き分け"}</div>
          </div>
        );
      })}
    </div>
  );
}

// ---------------- 笑ったら負け ----------------

/** 「3回」, with laughs per person when the teams aren't the same size, because that decides it. */
export function waraiTeamScore(state: RoomProps["state"], team: Team): string {
  const g = state.game!;
  const w = g.warai!;
  const { total, each } = waraiTeamLaughs(w, g.participants, team);
  const size = (t: Team) => g.participants.filter((id) => w.teams![id] === t).length;
  return size("A") === size("B") ? `${total}回` : `${total}回（1人${Math.round(each * 10) / 10}回）`;
}

/** Everyone who may laugh, two or three to a row so that a big group fits on one screen. A tap on the name counts one laugh. */
export function LaughList({ state, send, ids, canTap, reader }: { state: RoomProps["state"]; send: RoomProps["send"]; ids: string[]; canTap: boolean; reader: string }) {
  const { laughs, teams } = state.game!.warai!;
  return (
    <div className={`laugh-list ${ids.length > 8 ? "many" : ""}`}>
      {ids.map((id) => {
        const n = laughs[id] ?? 0;
        return (
          <div key={id} className={`card laugh-row ${n > 0 ? "out" : ""}`}>
            <button className="laugh-tap" disabled={!canTap} data-sound="out" onClick={() => send({ type: "waraiLaugh", target: id, delta: 1 })}>
              <span className="who">
                <TeamDot team={teams?.[id]} />
                {nameOf(state, id)}
              </span>
              <small>
                {ids.length <= 8 && "笑った "}
                <strong>{n}回</strong>
                {id === reader && "・読む人"}
              </small>
            </button>
            {n > 0 && canTap && (
              <button className="laugh-undo" aria-label={`${nameOf(state, id)} さんを1回減らす`} onClick={() => send({ type: "waraiLaugh", target: id, delta: -1 })}>
                −
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function WaraiTeamPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const w = g.warai!;
  const teams = w.teams!;
  const reader = w.order[w.index];
  const reading = teams[reader];
  const holding = otherTeam(reading);
  const mine = teams[me];
  const isReader = reader === me;
  return (
    <main className="page warai">
      <p className="label">
        {w.index + 1}回目／全{w.order.length}回
      </p>
      <div className={`turn-banner ${isReader ? "mine" : ""}`}>
        <TeamDot team={reading} />
        {isReader ? "あなたが読む番！" : `${nameOf(state, reader)} さんが読みます`}
      </div>
      {isReader ? (
        <div className="card topic-card acting">
          <span className="sticker-title tilt">チーム{holding}を笑わせよう！</span>
          <strong className="warai-line">{w.lines[w.index]}</strong>
        </div>
      ) : (
        <div className="card hilo-card">
          <span className="hilo-num small">{mine === holding ? "笑ったら負け" : mine ? "笑わせろ！" : `チーム${holding}ががまん`}</span>
          <span className="mash-label">{mine === holding ? "真顔でこらえよう" : mine ? "あなたのチームは笑ってもOK" : `${nameOf(state, reader)} さんのセリフにこらえられるか`}</span>
        </div>
      )}
      <p className="label">チーム{holding}で笑った人の名前をタップ（間違えたら −）</p>
      <LaughList state={state} send={send} ids={waraiListeners(w, g.participants)} canTap={!!mine} reader={reader} />
      <TeamTotals a={waraiTeamScore(state, "A")} b={waraiTeamScore(state, "B")} />
      {mine ? (
        <button className="btn primary big stay" onClick={() => send({ type: "waraiNext" })}>
          {w.index + 1 >= w.order.length ? "結果を見る" : `次はチーム${holding}が読む`}
        </button>
      ) : (
        <Watching />
      )}
    </main>
  );
}

// ---------------- 数字タッチ ----------------

/** This long without progress, the number that is needed shows up, so a noisy room doesn't get stuck. */
const NUMTOUCH_HINT_MS = 5_000;

function TeamProgress({ t, label }: { t: NumTouchTeam; label: string }) {
  const done = t.next - 1;
  return (
    <div className={`numtouch-progress team-${t.team}`} role="img" aria-label={`${label} ${done}/${NUMTOUCH_COUNT}`}>
      <span className="who">
        <TeamDot team={t.team} /> {label}
      </span>
      <span className="bar">
        <i style={{ width: `${(done / NUMTOUCH_COUNT) * 100}%` }} />
      </span>
      <b>{done}</b>
    </div>
  );
}

export function NumTouchTeamPlay({ state, me, send }: RoomProps) {
  const n = state.game!.numtouch!;
  const sides = n.teams!;
  const own = sides.find((t) => t.members.includes(me));
  const toStart = useMsLeft(n.startAt);
  const toEnd = useMsLeft(n.endsAt);
  const locked = useMsLeft(own?.lockedUntil ?? 0) > 0;
  const started = toStart === 0;
  const stuck = useStalled(`${started}/${own?.next}/${own?.misses}`, NUMTOUCH_HINT_MS);
  useTimeUp(Math.ceil(toEnd / 1000), started, send);
  const misses = useRef(own?.misses ?? 0);
  useEffect(() => {
    if (own && own.misses > misses.current) playOut();
    misses.current = own?.misses ?? 0;
  }, [own?.misses]);

  const hand = own?.hands[me] ?? [];
  const touch = (k: number) => {
    if (!own || !started || locked || k < own.next) return;
    if (k === own.next) {
      if (k === NUMTOUCH_COUNT) playSuccess();
      else playTap();
    }
    // The room decides: this phone may be a moment behind a teammate's touch.
    send({ type: "numtouchTap", value: k });
  };
  return (
    <main className="page numtouch">
      <div className="draw-head">
        <h2 className="page-title">{own ? "声をかけ合え！" : "数字タッチ"}</h2>
        <span className="timer">{started ? Math.ceil(toEnd / 1000) : Math.ceil(toStart / 1000)}</span>
      </div>
      {own ? (
        <>
          <p className={`card numtouch-call ${locked ? "locked" : ""}`} role="status">
            {!started
              ? `チーム${own.team}で1から${NUMTOUCH_COUNT}まで順番に！`
              : locked
                ? `ミス！ チーム全員${NUMTOUCH_LOCK_MS / 1000}秒ストップ`
                : stuck
                  ? `いま必要なのは「${own.next}」！`
                  : "押したら、その数字を声に出そう"}
          </p>
          <div className={`numtouch-grid ${!started || locked ? "waiting" : ""}`} style={{ gridTemplateColumns: `repeat(${hand.length <= 4 ? 2 : hand.length <= 9 ? 3 : 4}, 1fr)` }}>
            {hand.map((k) => (
              <button
                key={k}
                className={`numtouch-cell ${k < own.next ? "done" : ""}`}
                data-sound="none"
                onPointerDown={(e) => {
                  e.preventDefault();
                  touch(k);
                }}
              >
                {started ? k : ""}
              </button>
            ))}
          </div>
          {hand.length === 0 && <p className="hint">あなたの数字は、チームのほかの人に移りました。</p>}
          {sides.filter((t) => t !== own).map((t) => (
            <TeamProgress key={t.team} t={t} label="相手" />
          ))}
          <p className="hint">1〜{NUMTOUCH_COUNT}がチームのみんなに分かれています。「次、7だれ？」と声をかけ合って、先に{NUMTOUCH_COUNT}まで押したチームの勝ち。</p>
        </>
      ) : (
        <>
          <Watching />
          {sides.map((t) => (
            <TeamProgress key={t.team} t={t} label={t.members.map((id) => nameOf(state, id)).join("・")} />
          ))}
        </>
      )}
    </main>
  );
}

// ---------------- だいたい当てクイズ ----------------

export function ApproxTeamPlay({ state, me, send }: RoomProps) {
  const a = state.game!.approx!;
  const item = a.items[a.index];
  const mine = a.teams![me];
  const [value, setValue] = useState("");
  const [changing, setChanging] = useState(false);
  const sent = mine && a.answers[mine];
  const decided = a.decided ?? [];
  useEffect(() => {
    setValue("");
    setChanging(false);
    if (a.revealed) playCymbal();
  }, [a.index, a.revealed]);
  // A teammate has just sent an answer: show it instead of the open form.
  useEffect(() => setChanging(false), [sent]);
  const num = Number(value);
  const ok = value !== "" && Number.isFinite(num);
  const withUnit = (v: number | undefined) => (v === undefined ? "答えなし" : `${fmt(v, item.unit)}${item.unit}`);
  return (
    <main className="page approx">
      <p className="label">
        {a.index + 1} / {a.items.length} 問目
      </p>
      <div className="card topic-card">
        <span className="sticker-title tilt">チームで相談しよう</span>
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
          <ApproxTeamRows answers={a.answers} answer={item.answer} text={withUnit} mine={mine} />
          <TeamTotals a={`${a.scores.A}点`} b={`${a.scores.B}点`} />
          {mine && (
            <button className="btn primary big stay" onClick={() => send({ type: "approxNext" })}>
              {a.index + 1 >= a.items.length ? "結果を見る" : "次の問題"}
            </button>
          )}
        </>
      ) : (
        <>
          {!mine ? (
            <Watching />
          ) : sent !== undefined && !changing ? (
            <div className="card hilo-card">
              <span className="mash-label">
                <TeamDot team={mine} /> チームの答え（{nameOf(state, a.by?.[mine] ?? me)} さんが入力）
              </span>
              <span className="hilo-num small">{withUnit(sent)}</span>
              <button className="btn small" onClick={() => setChanging(true)}>
                答えを変える
              </button>
            </div>
          ) : (
            <form
              className="guess-form card"
              onSubmit={(e) => {
                e.preventDefault();
                if (!ok) return;
                send({ type: "approxAnswer", value: num });
                setChanging(false);
              }}
            >
              <div className="approx-input">
                <input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value.replace(/[^0-9.]/g, "").slice(0, 12))} placeholder="数字を入力" />
                <span className="unit">{item.unit}</span>
              </div>
              <button className="btn primary big" type="submit" disabled={!ok}>
                {ok ? `「${withUnit(num)}」で決定` : "チームの答えにする"}
              </button>
              <p className="hint">だれか1人が入力すれば、チームの答えになります。</p>
            </form>
          )}
          <div className="chips">
            {TEAMS.map((t) => (
              <span key={t} className={`chip ${decided.includes(t) ? "ok" : ""}`}>
                <TeamDot team={t} />
                チーム{t} <small className="note">{decided.includes(t) ? "決まった" : "相談中"}</small>
              </span>
            ))}
          </div>
          <CloseEarly key={a.index} state={state} me={me} ask="まだのチームがあっても、回答を締め切りますか？" yes="答えを見る" onConfirm={() => send({ type: "closeRound" })}>
            そろっていないけど答えを見る
          </CloseEarly>
        </>
      )}
    </main>
  );
}

/** Both teams' answers to one question, the closer one marked. */
function ApproxTeamRows({ answers, answer, text, mine }: { answers: Record<string, number>; answer: number; text: (v: number | undefined) => string; mine?: Team }) {
  const dist = (t: Team) => (answers[t] === undefined ? Infinity : Math.abs(answers[t] - answer));
  return (
    <ul className="ranking">
      {[...TEAMS].sort((x, y) => dist(x) - dist(y)).map((t) => {
        const near = dist(t) < dist(otherTeam(t));
        return (
          <li key={t} className={`${near ? "winner" : ""} ${t === mine ? "me" : ""}`}>
            <span className="who">
              <TeamDot team={t} />
              チーム{t} <small className="note">{text(answers[t])}</small>
            </span>
            {near && <span className="mark win">近い！ +1</span>}
          </li>
        );
      })}
    </ul>
  );
}

export function ApproxTeamReview({ state, me }: RoomProps) {
  const a = state.game!.approx!;
  const history = a.history ?? [];
  if (history.length === 0) return null;
  return (
    <>
      <p className="summary">問題の振り返り</p>
      {history.map((answers, i) => {
        const item = a.items[i];
        const text = (v: number | undefined) => (v === undefined ? "答えなし" : `${fmt(v, item.unit)}${item.unit}`);
        return (
          <section key={i} className="card quiz-review">
            <h3 className="question-small">
              {i + 1}. {item.q}
            </h3>
            <p>
              正解：<strong>{text(item.answer)}</strong>
            </p>
            <ApproxTeamRows answers={answers} answer={item.answer} text={text} mine={a.teams![me]} />
          </section>
        );
      })}
    </>
  );
}
