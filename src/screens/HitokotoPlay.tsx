// Play and result screens for ひとこと演技当て.

import { useEffect } from "react";
import type { RoomProps } from "./RoomScreen";
import { CloseEarly, nameOf, SkipButton } from "./common";
import { WatchProgress } from "./PartyPlay";
import { WinLose } from "./WinLose";
import { hitokotoActor, hitokotoAnswer, hitokotoLast, hitokotoRound, hitokotoWaiting } from "../../shared/hitokoto";
import { playCymbal, playOut, playSuccess } from "../sound";

const average = (scores: number[]) => Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10;

export function HitokotoPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const h = g.hitokoto!;
  const actor = hitokotoActor(h);
  const acting = actor === me;
  const playing = g.participants.includes(me);
  const { phrase, feelings } = hitokotoRound(h);
  const answer = hitokotoAnswer(h);
  const mine = h.votes[me];
  const voted = Object.keys(h.votes);
  const teamOf = (id: string) => (h.config.mode === "team" ? (state.players.find((p) => p.id === id)?.team ?? null) : null);
  const team = teamOf(actor);
  const right = h.revealed ? h.order.filter((id) => h.votes[id] === answer) : [];

  useEffect(() => {
    if (!h.revealed) return;
    if (!playing) playCymbal();
    else if (acting ? right.length > 0 : mine === answer) playSuccess();
    else playOut();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [h.revealed, h.turn]);

  const head = (
    <>
      <p className="label">
        {h.config.rounds > 1 && `お題${Math.floor(h.turn / h.order.length) + 1}/${h.config.rounds}・`}
        {(h.turn % h.order.length) + 1}人目／全{h.order.length}人
        {team && (
          <>
            {" "}
            <span className={`team-dot team-${team}`}>{team}</span> チーム{team}の番
          </>
        )}
      </p>
      <div className={`turn-banner ${acting ? "mine" : ""}`} role="status">
        {!h.revealed
          ? acting
            ? "あなたが演じる番！"
            : `${nameOf(state, actor)} さんが演じます`
          : acting
            ? right.length > 0
              ? `${right.length}人に伝わった！ ＋${right.length}点`
              : "誰にも伝わらなかった…"
            : !playing
              ? `正解は「${feelings[answer]}」`
              : mine === answer
                ? "あなたは正解！ ＋1点"
                : mine === undefined
                  ? "あなたは未回答"
                  : "あなたは不正解…"}
      </div>
      <div className="card topic-card acting">
        <span className="sticker-title tilt">この一言だけ</span>
        <strong className="hitokoto-phrase">「{phrase}」</strong>
      </div>
    </>
  );

  if (h.revealed) {
    const next = h.order[(h.turn + 1) % h.order.length];
    return (
      <main className="page hitokoto">
        {head}
        <ul className="hitokoto-feelings">
          {feelings.map((f, i) => (
            <li key={f} className={i === answer ? "right" : ""}>
              {i === answer && <span className="hitokoto-mark">正解</span>}
              <strong>{f}</strong>
              <small>{h.order.filter((id) => h.votes[id] === i).map((id) => nameOf(state, id)).join("、")}</small>
            </li>
          ))}
        </ul>
        <p className="label">ここまでの点数</p>
        {team && (
          <div className="hitokoto-teams">
            {(["A", "B"] as const).map((t) => (
              <div key={t}>
                <span className={`team-dot team-${t}`}>{t}</span> 平均{average(h.order.filter((id) => teamOf(id) === t).map((id) => h.scores[id]))}点
              </div>
            ))}
          </div>
        )}
        <div className="chips">
          {[...h.order]
            .sort((a, b) => h.scores[b] - h.scores[a])
            .map((id) => (
              <span key={id} className={`chip ${id === me ? "me" : ""}`}>
                {teamOf(id) && <span className={`team-dot team-${teamOf(id)}`}>{teamOf(id)}</span>}
                {nameOf(state, id)} <small className="note">{h.scores[id]}点</small>
              </span>
            ))}
        </div>
        {playing && (
          <button className="btn primary big stay" onClick={() => send({ type: "hitokotoNext" })}>
            {hitokotoLast(h) ? "結果を見る" : next === me ? "次へ（あなたが演じる番）" : `次へ（${nameOf(state, next)} さんの番）`}
          </button>
        )}
      </main>
    );
  }

  const waiting = hitokotoWaiting(h);
  return (
    <main className="page hitokoto">
      {head}
      {acting ? (
        <>
          <div className="card hitokoto-secret">
            <small>あなただけに見える気持ち</small>
            <strong>{feelings[answer]}</strong>
          </div>
          <p className="hint">声の調子と顔だけで演じよう。身ぶりとほかの言葉は禁止。何回言ってもOK。</p>
          <p className="label">みんなはこの6つから選びます</p>
          <ul className="hitokoto-feelings">
            {feelings.map((f, i) => (
              <li key={f} className={i === answer ? "right" : ""}>
                {f}
              </li>
            ))}
          </ul>
        </>
      ) : playing ? (
        <>
          <p className="label">どんな気持ちで言った？</p>
          <div className="hitokoto-feelings">
            {feelings.map((f, i) => (
              <button key={f} className={`btn ${mine === i ? "selected" : ""}`} aria-pressed={mine === i} onClick={() => send({ type: "hitokotoVote", turn: h.turn, choice: i })}>
                {f}
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <ul className="hitokoto-feelings">
            {feelings.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
          <WatchProgress state={state} done={[...voted, actor]} label="OK" />
        </>
      )}
      {playing && (
        <p className="summary">
          選んだ人 {voted.length}/{h.order.length - 1}人
          {mine !== undefined && waiting.length > 0 && "（まだ変えられます）"}
        </p>
      )}
      {voted.length > 0 ? (
        <CloseEarly key={h.turn} state={state} me={me} ask="まだの人がいても、締め切って正解を見ますか？" yes="締め切る" onConfirm={() => send({ type: "closeRound" })}>
          締め切って正解を見る
        </CloseEarly>
      ) : (
        <SkipButton state={state} me={me} who={actor} step={h.turn} onSkip={() => send({ type: "closeRound" })}>
          {nameOf(state, actor)} さんを飛ばす
        </SkipButton>
      )}
    </main>
  );
}

export function HitokotoResult(props: RoomProps) {
  const { state } = props;
  const h = state.game!.hitokoto!;
  return (
    <>
      {state.game!.result!.losers.length === 0 && <p className="summary">全員同じ点で引き分け！</p>}
      <WinLose {...props} scores={h.scores} />
      {h.history.length > 0 && (
        <section className="card hitokoto-review">
          <h3 className="question-small">演技の振り返り</h3>
          {h.history.map((t, i) => (
            <p key={i} className="topic-list">
              <strong>{nameOf(state, t.actor)}</strong>「{t.phrase}」：{t.feeling}
              <br />
              {t.right.length > 0 ? `当てた人：${t.right.map((id) => nameOf(state, id)).join("、")}` : "誰にも伝わらず"}
            </p>
          ))}
        </section>
      )}
    </>
  );
}
