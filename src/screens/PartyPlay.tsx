// Play screens for ドキドキ爆弾, ワードウルフ, NGワードゲーム and 匿名アンケート.

import { serverNow } from "../clock";
import { useEffect, useRef, useState } from "react";
import type { RoomProps } from "./RoomScreen";
import { CloseEarly, ConfirmButton, nameOf, SkipButton } from "./common";
import { bombTurn, ngAlive, ngTeamCount } from "../../shared/party";
import type { Team } from "../../shared/types";
import { playCymbal, playOut } from "../sound";
import { useDue } from "./PartyPlay6";
import { TeamTotals } from "./ShinkenPlay";

/** Seconds left until `endsAt`, updated every half second. */
export function useSecondsLeft(endsAt: number): number {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const t = setInterval(() => setNow(serverNow()), 500);
    return () => clearInterval(t);
  }, []);
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

export function clock(sec: number): string {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

export function Watching() {
  return <p className="watch-note">見学中です。みんなの様子を見守ろう。</p>;
}

/** For people watching: who has finished and who is still at it, without what they chose. */
export function WatchProgress({ state, done, label }: { state: RoomProps["state"]; done: string[]; label: string }) {
  return (
    <>
      <Watching />
      <div className="chips">
        {state.game!.participants.map((id) => (
          <span key={id} className={`chip ${done.includes(id) ? "ok" : ""}`}>
            {nameOf(state, id)} <small className="note">{done.includes(id) ? label : "まだ"}</small>
          </span>
        ))}
      </div>
    </>
  );
}

// ---------------- ドキドキ爆弾 ----------------

export function BombPlay({ state, me, send }: RoomProps) {
  const b = state.game!.bomb!;
  const turn = bombTurn(b);
  const mine = turn === me;
  const openedBy = (i: number) => b.opened.find((o) => o.tile === i);

  return (
    <main className="page bomb">
      <h2 className="page-title">ドキドキ爆弾</h2>
      <div className={`turn-banner ${mine ? "mine" : ""}`}>{mine ? "あなたの番！1マスめくって" : `${nameOf(state, turn)} さんの番`}</div>
      <div className={`bomb-grid tiles-${b.config.tiles}`}>
        {Array.from({ length: b.config.tiles }, (_, i) => {
          const o = openedBy(i);
          return (
            <button key={i} className={`bomb-tile ${o ? "safe" : ""}`} disabled={!mine || !!o} onClick={() => send({ type: "bombOpen", tile: i })}>
              {o ? <small>{nameOf(state, o.playerId)}</small> : i + 1}
            </button>
          );
        })}
      </div>
      <p className="hint">
        残り{b.config.tiles - b.opened.length}マスのどこかに爆弾が1つ。
      </p>
      {!state.game!.participants.includes(me) && <Watching />}
      <SkipButton state={state} me={me} who={turn} step={b.opened.length} onSkip={() => send({ type: "closeRound" })}>
        {nameOf(state, turn)} さんの代わりにめくる
      </SkipButton>
    </main>
  );
}

// ---------------- ワードウルフ ----------------

export function WolfPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const w = g.wordwolf!;
  const left = useSecondsLeft(w.talkEndsAt);
  const playing = g.participants.includes(me);
  const myWord = w.words[me];
  const [hidden, setHidden] = useState(false);
  const [guess, setGuess] = useState("");
  const voted = Object.keys(w.votes).length;

  const wordCard = playing && (
    <button className="card word-card" onClick={() => setHidden(!hidden)}>
      <span className="sticker-title">あなたのお題</span>
      <strong className="secret-word">{hidden ? "＊＊＊" : myWord}</strong>
      <small>タップで{hidden ? "表示" : "かくす"}</small>
    </button>
  );

  if (w.stage === "talk") {
    return (
      <main className="page wolf">
        <div className="draw-head">
          <h2 className="page-title">話し合い</h2>
          <span className={`timer wide ${left <= 30 ? "hurry" : ""}`}>{clock(left)}</span>
        </div>
        {wordCard}
        {!playing && <Watching />}
        <p className="hint">{w.config.topics === 3 ? "お題は3つ。違うお題の「ウルフ」が2人いて、ウルフどうしもお題が違います。" : "お題について話そう。1人だけ（7人以上なら2人）違うお題の「ウルフ」がいます。"}
          自分がウルフかもしれません。見つかっても、みんなのお題を当てれば逆転勝ちです。</p>
        {playing &&
          (left === 0 ? (
            <button className="btn primary big" onClick={() => send({ type: "wolfStartVote" })}>
              時間です！投票へ
            </button>
          ) : (
            <ConfirmButton
              className="btn primary big"
              ask="話し合いを終わりにして、全員で投票に進みますか？"
              yes="投票に進む"
              onConfirm={() => send({ type: "wolfStartVote" })}
            >
              投票に進む
            </ConfirmButton>
          ))}
      </main>
    );
  }

  if (w.stage === "vote") {
    const myVote = w.votes[me];
    return (
      <main className="page wolf">
        <h2 className="page-title">ウルフは誰？</h2>
        <p className="hint">同票だと、ウルフの逃げ切り勝ちです。</p>
        {wordCard}
        {playing ? (
          <div className="vote-list">
            {g.participants
              .filter((id) => id !== me)
              .map((id) => (
                <button key={id} className={`btn big ${myVote === id ? "selected" : ""}`} onClick={() => send({ type: "wolfVote", target: id })}>
                  {nameOf(state, id)}
                </button>
              ))}
          </div>
        ) : (
          <Watching />
        )}
        <p className="summary">
          投票 {voted}/{g.participants.length}人
        </p>
        <CloseEarly state={state} me={me} ask="まだの人がいても、投票を締め切りますか？" yes="締め切る" onConfirm={() => send({ type: "closeRound" })}>
          投票を締め切る
        </CloseEarly>
      </main>
    );
  }

  // stage "guess": a wolf was voted out and gets one chance to name the citizens' word.
  const amWolf = w.wolves.includes(me);
  return (
    <main className="page wolf">
      <h2 className="page-title result-banner">ウルフ発見！</h2>
      <p className="summary">{w.votedOut ? nameOf(state, w.votedOut) : ""} さんはウルフでした</p>
      {w.wolves.length > 1 && <p className="summary">ウルフは {w.wolves.map((id) => nameOf(state, id)).join(" さんと ")} さん</p>}
      {amWolf ? (
        <form
          className="card guess-form"
          onSubmit={(e) => {
            e.preventDefault();
            send({ type: "wolfGuess", word: guess });
          }}
        >
          <p>逆転のチャンス！みんなのお題を当てたらウルフの勝ち。</p>
          <input value={guess} onChange={(e) => setGuess(e.target.value)} maxLength={20} placeholder="ひらがな・カタカナで" autoFocus />
          <button className="btn primary big" type="submit" disabled={!guess.trim()}>
            これで答える
          </button>
        </form>
      ) : (
        <p className="card">ウルフがみんなのお題を考えています。当てられたら逆転負け…！</p>
      )}
      <CloseEarly state={state} me={me} ask="ウルフの答えを待たずに、結果へ進みますか？" yes="結果へ進む" onConfirm={() => send({ type: "closeRound" })}>
        答えずに結果へ
      </CloseEarly>
    </main>
  );
}

// ---------------- NGワードゲーム ----------------

/** Hidden until tapped, because the people beside you must not see it. */
function SecretTeam({ team, known }: { team: Team; known: boolean }) {
  const [open, setOpen] = useState(false);
  if (known)
    return (
      <p className="summary">
        あなたは <span className={`team-dot team-${team}`}>{team}</span> チーム{team}（公開済み）
      </p>
    );
  return (
    <button className="card word-card" onClick={() => setOpen(!open)}>
      <span className="sticker-title">あなたのチーム</span>
      <strong className="secret-word">{open ? `チーム${team}` : "＊＊＊"}</strong>
      <small>{open ? "タップでかくす" : "まわりに見られないように、タップで表示"}</small>
    </button>
  );
}

export function NgPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const n = g.ngword!;
  const left = useSecondsLeft(n.endsAt);
  const closing = useSecondsLeft(n.closeAt ?? 0);
  useDue(n.closeAt ?? 0, send);
  const playing = g.participants.includes(me);
  const alive = ngAlive(n, g.participants).length;
  const isOut = (id: string) => n.out.some((o) => o.playerId === id);

  // Everyone hears it when someone is called out.
  const outCount = n.out.length;
  const prevOut = useRef(outCount);
  useEffect(() => {
    if (outCount > prevOut.current) playOut();
    prevOut.current = outCount;
  }, [outCount]);

  const secret = n.config.mode === "secret";
  const open = n.config.mode === "team";
  const mine = n.teams?.[me];
  const count = (t: Team) => {
    const { left, size } = ngTeamCount(n, g.participants, t);
    return `残り${left}／${size}人`;
  };
  // With open teams the rivals, whose words you watch for, come first.
  const rows = open && mine ? [...g.participants].sort((a, b) => Number(n.teams![a] === mine) - Number(n.teams![b] === mine)) : g.participants;

  return (
    <main className="page ngword">
      <div className="draw-head">
        <h2 className="page-title">NGワード</h2>
        <span className={`timer wide ${left <= 30 ? "hurry" : ""}`}>{clock(left)}</span>
      </div>
      {open && <TeamTotals a={count("A")} b={count("B")} />}
      {secret && mine && <SecretTeam team={mine} known={n.shown?.includes(me) ?? false} />}
      <p className="hint">
        {open
          ? "見えるのは相手チームの言葉だけ。相手が言ったら「アウト」を押そう。"
          : secret
            ? "自分のNGワードだけ見えません。アウトになった人は、チームが公開されます。"
            : "自分のNGワードだけ見えません。言った人がいたら「アウト」を押そう。"}
      </p>
      {n.closeAt && (
        <div className="card sk-out" role="status">
          <strong>{nameOf(state, n.out[0].playerId)} さん アウト！</strong>
          <p className="hint">あと{closing}秒で終わります。まちがいなら「取り消す」を押してください。</p>
        </div>
      )}
      <div className="ng-list">
        {rows.map((id) => {
          const out = isOut(id);
          const self = id === me;
          const team = secret && !n.shown?.includes(id) ? null : n.teams?.[id];
          const canCall = playing && !(open && n.teams?.[id] === mine);
          return (
            <div key={id} className={`card ng-row ${out ? "out" : ""} ${self ? "me" : ""}`}>
              <div className="ng-info">
                <span className="ng-name">
                  {team && <span className={`team-dot team-${team}`}>{team}</span>}
                  {nameOf(state, id)}
                </span>
                <strong className="ng-word">{n.words[id] ?? "？？？"}</strong>
              </div>
              {!canCall || (n.closeAt && !out) ? null : out ? (
                <button className="btn small" onClick={() => send({ type: "ngUndo", target: id })}>
                  取り消す
                </button>
              ) : secret ? (
                // A slip of the finger would give a team away for good.
                <ConfirmButton className="btn small danger" ask="言った？チームが公開されます" yes="アウト" no="やめる" onConfirm={() => send({ type: "ngOut", target: id })}>
                  アウト
                </ConfirmButton>
              ) : (
                <button className="btn small danger" data-sound="none" onClick={() => send({ type: "ngOut", target: id })}>
                  アウト
                </button>
              )}
              {out && <span className="mark lose">アウト</span>}
            </div>
          );
        })}
      </div>
      {!playing && <Watching />}
      <p className="summary">残り {alive}人</p>
      {left > 0 ? (
        <CloseEarly state={state} me={me} ask="NGワードゲームを全員分終わりにしますか？" yes="終わる" onConfirm={() => send({ type: "closeRound" })}>
          ここで終わる
        </CloseEarly>
      ) : (
        playing && (
          <button className="btn big primary" onClick={() => send({ type: "closeRound" })}>
            時間切れ！結果へ
          </button>
        )
      )}
    </main>
  );
}

// ---------------- 匿名アンケート ----------------

export function SurveyPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const v = g.survey!;
  const playing = g.participants.includes(me);
  const myVote = v.votes[me];
  const voted = Object.keys(v.votes).length;
  const last = v.history[v.history.length - 1];
  const isLast = v.index + 1 >= v.questions.length;

  useEffect(() => {
    if (v.revealed) playCymbal();
  }, [v.revealed, v.index]);

  return (
    <main className="page survey">
      <p className="label">
        質問 {v.index + 1}/{v.questions.length}
      </p>
      <h2 className="question card">{v.questions[v.index]}</h2>

      {!v.revealed ? (
        <>
          {playing ? (
            <div className="vote-list">
              {g.participants.map((id) => (
                <button key={id} className={`btn big ${myVote === id ? "selected" : ""}`} onClick={() => send({ type: "surveyVote", target: id })}>
                  {nameOf(state, id)}
                  {id === me && <small>（自分）</small>}
                </button>
              ))}
            </div>
          ) : (
            <Watching />
          )}
          <p className="summary">
            投票 {voted}/{g.participants.length}人
          </p>
          <p className="hint">誰が誰に入れたかは誰にもわかりません。</p>
          <CloseEarly key={v.index} state={state} me={me} ask="まだの人がいても、投票を締め切りますか？" yes="締め切る" onConfirm={() => send({ type: "surveyNext" })}>
            締め切って結果を見る
          </CloseEarly>
        </>
      ) : (
        <>
          <SurveyBars state={state} counts={last.counts} />
          {playing && (
            <button className="btn primary big stay" onClick={() => send({ type: "surveyNext" })}>
              {isLast ? "まとめを見る" : "次の質問へ"}
            </button>
          )}
        </>
      )}
    </main>
  );
}

export function SurveyBars({ state, counts }: { state: RoomProps["state"]; counts: Record<string, number> }) {
  const rows = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...rows.map(([, n]) => n));
  if (rows.length === 0) return <p className="hint">投票はありませんでした。</p>;
  return (
    <div className="bars">
      {rows.map(([id, n]) => (
        <div key={id} className={`bar-row ${n === max ? "top" : ""}`}>
          <span className="bar-name">{nameOf(state, id)}</span>
          <span className="bar" style={{ width: `${(n / max) * 100}%` }}>
            {n}票
          </span>
        </div>
      ))}
    </div>
  );
}
