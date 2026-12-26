// Play screen for カタカナ禁止説明.

import { useEffect, useRef } from "react";
import type { RoomProps } from "./RoomScreen";
import { nameOf, SkipButton } from "./common";
import { useSecondsLeft, Watching } from "./PartyPlay";
import { katakanaCanJudge, katakanaScores, katakanaSpeaker } from "../../shared/katakana";
import type { RoomState } from "../../shared/types";
import { playOut } from "../sound";

export function KatakanaPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const k = g.katakana!;
  const speaker = katakanaSpeaker(k);
  const mine = speaker === me;
  const playing = g.participants.includes(me);
  const team = k.config.mode === "team";
  const judging = katakanaCanJudge(k, me, g.participants, state.players);
  const left = useSecondsLeft(k.endsAt);
  const turn = k.stage === "talking" ? k.turns[k.turns.length - 1] : null;
  const ended = useRef(false);

  // The speaker's phone moves on by itself when time is up.
  useEffect(() => {
    if (mine && k.stage === "talking" && left === 0 && !ended.current) {
      ended.current = true;
      send({ type: "katakanaEnd" });
    }
    if (k.stage === "ready") ended.current = false;
  }, [mine, k.stage, left, send]);

  // Everyone hears an アウト. The phone that tapped it has already buzzed with its button.
  const heard = useRef(k.seq);
  useEffect(() => {
    if (heard.current === k.seq) return;
    heard.current = k.seq;
    if (k.lastOut && k.lastOut.by !== me) playOut();
  }, [k.seq, k.lastOut, me]);

  const head = (
    <div className="draw-head">
      <p className="label">
        {k.current + 1}/{k.order.length}人目
      </p>
      {k.stage === "talking" && <span className={`timer ${left <= 10 ? "hurry" : ""}`}>{left}</span>}
    </div>
  );

  if (k.stage === "ready") {
    return (
      <main className="page katakana">
        {head}
        <h2 className="page-title">{mine ? "あなたが説明する番！" : `次は ${nameOf(state, speaker)} さん`}</h2>
        {mine ? (
          <>
            <p className="card">
              お題はあなたのスマホにだけ出ます。カタカナの言葉を使わずに、口だけで説明しよう。{team ? "当ててもらえたら「正解」。" : "当たったら、当てた人の名前をタップ。"}無理なら「パス」。
            </p>
            <button className="btn primary big huge" onClick={() => send({ type: "katakanaStart" })}>
              スタート（{k.config.seconds}秒）
            </button>
          </>
        ) : (
          <p className="card">{nameOf(state, speaker)} さんがスタートするのを待っています。</p>
        )}
        <KatakanaTally state={state} />
        <SkipButton state={state} me={me} who={speaker} step={k.current} onSkip={() => send({ type: "katakanaEnd" })}>
          {nameOf(state, speaker)} さんを飛ばす
        </SkipButton>
      </main>
    );
  }

  // Always there, so the buttons below never move under someone's finger.
  const news = (
    <div key={k.seq} className={`kata-news ${k.lastOut ? "out" : ""}`} role="status">
      {k.lastOut ? (
        <>
          <strong>アウト！ −1点</strong>
          <small>
            「{k.lastOut.topic}」は終わり（気づいた人：{nameOf(state, k.lastOut.by)}）
          </small>
        </>
      ) : (
        <span>
          正解 {turn!.correct.length}個・アウト {turn!.outs.length}回
        </span>
      )}
    </div>
  );

  return (
    <main className="page katakana">
      {head}
      {mine ? (
        <>
          {news}
          <div className="card topic-card acting">
            <span className="sticker-title tilt">お題</span>
            <strong className="secret-word">{k.topic}</strong>
          </div>
          <div className="gesture-btns">
            {team ? (
              <button className="btn primary big huge" data-sound="success" onClick={() => send({ type: "katakanaMark", result: "correct", seq: k.seq })}>
                正解！
              </button>
            ) : (
              <>
                <p className="label">当たったら、当てた人をタップ（2人に1点ずつ）</p>
                <div className={`guesser-grid ${g.participants.length > 7 ? "many" : ""}`}>
                  {g.participants
                    .filter((id) => id !== me)
                    .map((id) => (
                      <button key={id} className="btn primary" data-sound="success" onClick={() => send({ type: "katakanaMark", result: "correct", by: id, seq: k.seq })}>
                        {nameOf(state, id)}
                      </button>
                    ))}
                </div>
              </>
            )}
            <button className="btn big" onClick={() => send({ type: "katakanaMark", result: "pass", seq: k.seq })}>
              パス
            </button>
          </div>
          <button className="btn ghost" onClick={() => send({ type: "katakanaEnd" })}>
            終わって次の人へ
          </button>
        </>
      ) : (
        <>
          <h2 className="page-title">{nameOf(state, speaker)} さんが説明中</h2>
          {news}
          {judging && (
            <>
              <button className="btn danger kata-out" data-sound="out" onClick={() => send({ type: "katakanaOut", seq: k.seq })}>
                アウト！
                <small>カタカナの言葉を言ったらタップ</small>
              </button>
              <p className="hint">{team ? "相手チームが答える番です。カタカナを言わないか見張ろう。" : "何のことか、声に出して当てよう！答える人はカタカナを使ってOK。"}</p>
              {k.lastOut?.by === me && (
                <button className="btn" onClick={() => send({ type: "katakanaUndo", seq: k.seq })}>
                  今のアウトを取り消す
                </button>
              )}
            </>
          )}
          {playing && !judging && <p className="card">仲間の番です。何のことか、声に出して当てよう！答える人はカタカナを使ってOK。</p>}
          {!playing && <Watching />}
          {/* The speaker's phone moves on by itself when time is up; this is for when it can't. */}
          <SkipButton state={state} me={me} who={speaker} step={`${k.current}-${left > 0}`} ms={left > 0 ? 600_000 : 5_000} onSkip={() => send({ type: "katakanaEnd" })}>
            次の人へ進める
          </SkipButton>
        </>
      )}
    </main>
  );
}

function KatakanaTally({ state }: { state: RoomState }) {
  const k = state.game!.katakana!;
  if (k.turns.length === 0) return null;
  const scores = katakanaScores(k);
  return (
    <div className="chips">
      {k.order.map((id) => (
        <span key={id} className="chip">
          {nameOf(state, id)} {scores[id] ?? 0}点
        </span>
      ))}
    </div>
  );
}
