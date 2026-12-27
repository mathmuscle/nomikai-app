// Play screens for 価値観ナンバー, 古今東西, ジェスチャー当て and 早押しクイズ.

import { serverNow } from "../clock";
import { useEffect, useRef, useState } from "react";
import type { RoomProps } from "./RoomScreen";
import { CloseEarly, nameOf, SkipButton } from "./common";
import { clock, useSecondsLeft, Watching } from "./PartyPlay";
import { gestureScores, kokonTurn, QUIZ_COUNTDOWN_MS } from "../../shared/party2";
import { playCymbal, playOut, playSuccess, playTap } from "../sound";
import { USUAL_MAX_PLAYERS, type QuizQuestion, type QuizState, type RoomState } from "../../shared/types";

// ---------------- 価値観ナンバー ----------------

export function NumberPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const n = g.number!;
  const left = useSecondsLeft(n.talkEndsAt);
  const playing = g.participants.includes(me);
  const [hidden, setHidden] = useState(false);

  const topicCard = (
    <div className="card topic-card">
      <span className="sticker-title tilt">お題</span>
      <strong>{n.topic}</strong>
    </div>
  );
  const numberCard = playing && (
    <button className="card word-card" onClick={() => setHidden(!hidden)}>
      <span className="sticker-title tilt">あなたの数字</span>
      <strong className="secret-number">{hidden ? "＊＊" : n.numbers[me]}</strong>
      <small>タップで{hidden ? "表示" : "かくす"}</small>
    </button>
  );

  if (n.stage === "pick") {
    return (
      <main className="page number">
        <h2 className="page-title">価値観ナンバー</h2>
        {numberCard}
        {!playing && <Watching />}
        <p className="label">お題を1つ選んでね（誰が選んでもOK）</p>
        <div className="choice-list">
          {(n.topicChoices ?? []).map((t, i) => (
            <button key={t} className="btn big topic-choice" disabled={!playing} onClick={() => send({ type: "numberTopic", index: i })}>
              {t}
            </button>
          ))}
        </div>
        <p className="hint">選んだら話し合いのタイマーが始まります。</p>
      </main>
    );
  }

  if (n.stage === "talk") {
    return (
      <main className="page number">
        <div className="draw-head">
          <h2 className="page-title">価値観ナンバー</h2>
          <span className={`timer wide ${left <= 30 ? "hurry" : ""}`}>{clock(left)}</span>
        </div>
        {topicCard}
        {numberCard}
        {!playing && <Watching />}
        <p className="hint">数字は言わずに、数字の大きさに合うものをお題の中から言おう。例：お題が「人気の食べ物」で、90なら「お寿司」、10なら「ゴーヤ」。</p>
        {left > 0 ? (
          <CloseEarly state={state} me={me} ask="話し合いを終わりにして、全員で並べ替えに進みますか？" yes="並べ替えに進む" onConfirm={() => send({ type: "numberArrange" })}>
            並べ替えに進む
          </CloseEarly>
        ) : (
          playing && (
            <button className="btn primary big" onClick={() => send({ type: "numberArrange" })}>
              時間です！並べ替えへ
            </button>
          )
        )}
      </main>
    );
  }

  const move = (i: number, d: number) => {
    const order = [...n.order];
    const j = i + d;
    if (j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j], order[i]];
    send({ type: "numberOrder", order });
  };
  return (
    <main className="page number">
      <h2 className="page-title">大きい順に並べよう</h2>
      {topicCard}
      <p className="label">大きい（100）</p>
      <ol className="order-list">
        {n.order.map((id, i) => (
          <li key={id} className={`card order-row ${id === me ? "me" : ""}`}>
            <span className="order-no">{i + 1}</span>
            <span className="who">
              {nameOf(state, id)}
              {id === me && <small>（あなた：{n.numbers[me]}）</small>}
            </span>
            {playing && (
              <span className="order-btns">
                <button className="btn small" onClick={() => move(i, -1)} disabled={i === 0} aria-label="上へ">
                  ↑
                </button>
                <button className="btn small" onClick={() => move(i, 1)} disabled={i === n.order.length - 1} aria-label="下へ">
                  ↓
                </button>
              </span>
            )}
          </li>
        ))}
      </ol>
      <p className="label">小さい（1）</p>
      <p className="hint">誰のスマホからでも並べ替えられます。みんなで話して決めよう。</p>
      <button className="btn primary big" onClick={() => send({ type: "numberSubmit" })}>
        この順番で決定
      </button>
    </main>
  );
}

// ---------------- 古今東西 ----------------

export function KokonPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const k = g.kokon!;
  const left = useSecondsLeft(k.turnEndsAt);
  const turn = kokonTurn(k);
  const playing = g.participants.includes(me);

  return (
    <main className="page kokon">
      <div className="card topic-card">
        <span className="sticker-title tilt">古今東西</span>
        <strong>{k.topic}</strong>
      </div>
      <div className={`turn-banner big-turn ${turn === me ? "mine" : ""}`}>
        <span>{turn === me ? "あなたの番！" : `${nameOf(state, turn)} さんの番`}</span>
        <span className={`timer ${left <= 3 ? "hurry" : ""}`}>{left}</span>
      </div>
      <p className="summary">{k.count}個 言えた</p>
      {playing ? (
        <>
          <button className="btn primary big huge" onClick={() => send({ type: "kokonOk" })}>
            言えた！次の人へ
          </button>
          <button className={`btn big ${left === 0 ? "danger" : ""}`} data-sound="out" onClick={() => send({ type: "kokonOut" })}>
            {left === 0 ? "時間切れ！アウト" : "言えなかった（アウト）"}
          </button>
        </>
      ) : (
        <Watching />
      )}
      <div className="chips order-chips">
        {k.order.map((id) => (
          <span key={id} className={`chip ${id === turn ? "me" : ""}`}>
            {nameOf(state, id)}
          </span>
        ))}
      </div>
      <p className="hint">答えは口で言います。言えたら誰が押してもOK。同じ答え・お題に合わない答えもアウト。</p>
    </main>
  );
}

// ---------------- ジェスチャー当て ----------------

export function GesturePlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const ge = g.gesture!;
  const actor = ge.order[ge.current];
  const mine = actor === me;
  const playing = g.participants.includes(me);
  const left = useSecondsLeft(ge.endsAt);
  const turn = ge.stage === "acting" ? ge.turns[ge.turns.length - 1] : null;
  const ended = useRef(false);

  // The actor's phone moves on by itself when time is up.
  useEffect(() => {
    if (mine && ge.stage === "acting" && left === 0 && !ended.current) {
      ended.current = true;
      send({ type: "gestureEnd" });
    }
    if (ge.stage === "ready") ended.current = false;
  }, [mine, ge.stage, left, send]);

  const head = (
    <div className="draw-head">
      <p className="label">
        {ge.current + 1}/{ge.order.length}人目
      </p>
      {ge.stage === "acting" && <span className={`timer ${left <= 10 ? "hurry" : ""}`}>{left}</span>}
    </div>
  );

  if (ge.stage === "ready") {
    return (
      <main className="page gesture">
        {head}
        <h2 className="page-title">{mine ? "あなたが演じる番！" : `次は ${nameOf(state, actor)} さん`}</h2>
        {mine ? (
          <>
            <p className="card">お題はあなたのスマホにだけ出ます。声を出さずに体だけで表現しよう。{ge.config.mode === "solo" ? "当たったら、当てた人の名前をタップ。" : "当ててもらえたら「正解」。"}無理なら「パス」。</p>
            <button className="btn primary big huge" onClick={() => send({ type: "gestureStart" })}>
              スタート（{ge.config.seconds}秒）
            </button>
          </>
        ) : (
          <p className="card">{nameOf(state, actor)} さんがスタートするのを待っています。</p>
        )}
        <GestureScores state={state} />
        <SkipButton state={state} me={me} who={actor} step={ge.current} onSkip={() => send({ type: "gestureEnd" })}>
          {nameOf(state, actor)} さんを飛ばす
        </SkipButton>
      </main>
    );
  }

  return (
    <main className="page gesture">
      {head}
      {mine ? (
        <>
          <div className="card topic-card acting">
            <span className="sticker-title tilt">お題</span>
            <strong className="secret-word">{ge.topic}</strong>
          </div>
          <div className="gesture-btns">
            {ge.config.mode === "solo" ? (
              <>
                <p className="label">当たったら、当てた人をタップ（2人に1点ずつ）</p>
                <div className="guesser-grid">
                  {g.participants
                    .filter((id) => id !== me)
                    .map((id) => (
                      <button key={id} className="btn primary" data-sound="success" onClick={() => send({ type: "gestureMark", result: "correct", by: id })}>
                        {nameOf(state, id)}
                      </button>
                    ))}
                </div>
              </>
            ) : (
              <button className="btn primary big huge" data-sound="success" onClick={() => send({ type: "gestureMark", result: "correct" })}>
                正解！
              </button>
            )}
            <button className="btn big" onClick={() => send({ type: "gestureMark", result: "pass" })}>
              パス
            </button>
          </div>
        </>
      ) : (
        <>
          <h2 className="page-title">{nameOf(state, actor)} さんが演技中</h2>
          <p className="card">何を表しているか、声に出して当てよう！{ge.config.mode === "solo" && playing && "当てた人にも1点入ります。"}</p>
        </>
      )}
      <p className="summary">正解 {turn?.correct.length ?? 0}個</p>
      {mine ? (
        <button className="btn ghost" onClick={() => send({ type: "gestureEnd" })}>
          終わって次の人へ
        </button>
      ) : (
        // The actor's phone moves on by itself when time is up; this is for when it can't.
        <SkipButton state={state} me={me} who={actor} step={`${ge.current}-${left > 0}`} ms={left > 0 ? 600_000 : 5_000} onSkip={() => send({ type: "gestureEnd" })}>
          次の人へ進める
        </SkipButton>
      )}
    </main>
  );
}

function GestureScores({ state }: { state: RoomState }) {
  const ge = state.game!.gesture!;
  if (ge.turns.length === 0) return null;
  const scores = gestureScores(ge);
  return (
    <div className="chips">
      {ge.order.map((id) => (
        <span key={id} className="chip">
          {nameOf(state, id)} <small className="note">{scores[id] ?? 0}点</small>
        </span>
      ))}
    </div>
  );
}

// ---------------- 早押しクイズ ----------------

/**
 * Seconds left in the countdown before this question (0 = show the question).
 * Timed on this phone from the moment the question arrives, so phones whose clocks are off
 * still count exactly 3 seconds. A phone that joins midway uses the server's time instead.
 */
function useQuizCountdown(q: QuizState): number {
  const [timer, setTimer] = useState(() => ({
    index: q.index,
    until: Math.min(q.askedAt, serverNow() + QUIZ_COUNTDOWN_MS),
  }));
  const [now, setNow] = useState(serverNow);
  let current = timer;
  if (timer.index !== q.index) {
    const t = serverNow();
    current = { index: q.index, until: t + QUIZ_COUNTDOWN_MS };
    setTimer(current);
    setNow(t);
  }
  // No countdown before the first question. If someone has already answered, this phone came
  // back late, so show the question at once.
  const started = q.index === 0 || q.revealed || Object.keys(q.answers).length > 0;
  const left = started ? 0 : Math.max(0, Math.ceil((current.until - now) / 1000));
  useEffect(() => {
    if (left === 0) return;
    const t = setInterval(() => setNow(serverNow()), 50);
    return () => clearInterval(t);
  }, [left === 0]);
  useEffect(() => {
    if (left > 0) playTap();
  }, [left]);
  return left;
}

export function QuizPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const q = g.quiz!;
  const qq = q.questions[q.index];
  const playing = g.participants.includes(me);
  const mine = q.answers[me];
  const answered = Object.keys(q.answers).length;
  const fastest = q.revealed
    ? Object.entries(q.answers)
        .filter(([, a]) => a.choice === qq.answer)
        .sort((a, b) => a[1].ms - b[1].ms)[0]
    : undefined;
  const isLast = q.index + 1 >= q.config.questions;
  const countdown = useQuizCountdown(q);

  // When the answer is shown: a fanfare if you got it, a buzzer if you missed.
  useEffect(() => {
    if (!q.revealed) return;
    if (!mine) playCymbal();
    else if (mine.choice === qq.answer) playSuccess();
    else playOut();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.revealed, q.index]);

  if (countdown > 0)
    return (
      <main className="page quiz">
        <div className="mash-zone">
          <span className="mash-label">
            第{q.index + 1}問／全{q.config.questions}問
          </span>
          <span className="mash-big">{countdown}</span>
          <span className="mash-label">早押しの準備！</span>
        </div>
      </main>
    );

  return (
    <main className="page quiz">
      <p className="label">
        第{q.index + 1}問／全{q.config.questions}問
      </p>
      <h2 className="question card">{qq.q}</h2>
      <div className="choices">
        {qq.choices.map((c, i) => {
          const right = q.revealed && i === qq.answer;
          const wrongPick = q.revealed && mine?.choice === i && i !== qq.answer;
          return (
            <button
              key={i}
              className={`btn big choice ${mine?.choice === i ? "selected" : ""} ${right ? "right" : ""} ${wrongPick ? "wrong" : ""}`}
              disabled={!playing || !!mine || q.revealed}
              onClick={() => send({ type: "quizAnswer", choice: i })}
            >
              {c}
            </button>
          );
        })}
      </div>
      {!q.revealed ? (
        <>
          {!playing && <Watching />}
          <p className="summary">
            回答 {answered}/{g.participants.length}人
          </p>
          <CloseEarly key={q.index} state={state} me={me} ask="まだの人がいても、回答を締め切りますか？" yes="締め切る" onConfirm={() => send({ type: "quizNext" })}>
            締め切って答えを見る
          </CloseEarly>
        </>
      ) : (
        <>
          <div className="turn-banner" role="status">
            {mine ? (mine.choice === qq.answer ? "あなたは正解！" : "あなたは不正解…") : playing ? "あなたは未回答" : `正解は「${qq.choices[qq.answer!]}」`}
          </div>
          <p className="summary">
            {fastest ? `一番早く正解：${nameOf(state, fastest[0])}（${(fastest[1].ms / 1000).toFixed(1)}秒）` : "正解者なし"}
          </p>
          <QuizAnswers state={state} me={me} question={qq} answers={q.answers} />
          <p className="label">ここまでの点数</p>
          <QuizScores state={state} me={me} />
          {playing && (
            <button className="btn primary big stay" onClick={() => send({ type: "quizNext" })}>
              {isLast ? "結果を見る" : "次の問題へ"}
            </button>
          )}
        </>
      )}
    </main>
  );
}

/** One question's answers: right ones first (fastest on top), then wrong ones, then no answer. */
function answerRows(ids: string[], question: QuizQuestion, answers: QuizState["answers"]) {
  return ids
    .map((id) => {
      const a = answers[id];
      const ok = !!a && a.choice === question.answer;
      return { id, a, ok, order: ok ? 0 : a ? 1 : 2 };
    })
    .sort((x, y) => x.order - y.order || (x.a?.ms ?? 0) - (y.a?.ms ?? 0));
}

/** Who got this question right or wrong, one row per player. */
function QuizAnswers({ state, me, question, answers }: { state: RoomState; me: string; question: QuizQuestion; answers: QuizState["answers"] }) {
  const all = answerRows(state.game!.participants, question, answers);
  const big = all.length > USUAL_MAX_PLAYERS;
  // In a big group: how many got it, the fastest five, and yourself.
  const rows = big ? all.filter((r, i) => r.id === me || (r.ok && i < 5)) : all;
  return (
    <>
    {big && (
      <p className="summary">
        正解 {all.filter((r) => r.ok).length}人・不正解 {all.filter((r) => r.a && !r.ok).length}人・未回答 {all.filter((r) => !r.a).length}人
      </p>
    )}
    <ul className="quiz-answers">
      {rows.map(({ id, a, ok }) => (
        <li key={id} className={`${ok ? "ok" : "ng"} ${id === me ? "me" : ""}`}>
          <span className="quiz-mark">{ok ? "○" : "×"}</span>
          <strong>
            {nameOf(state, id)}
            {id === me && "（あなた）"}
          </strong>
          <small>{!a ? "未回答" : ok ? `正解 ${(a.ms / 1000).toFixed(1)}秒` : `不正解「${question.choices[a.choice]}」`}</small>
        </li>
      ))}
    </ul>
    </>
  );
}

/** All questions of the finished game with the right answer and everyone's answers. */
export function QuizReview({ state, me }: { state: RoomState; me: string }) {
  const q = state.game!.quiz!;
  const history = q.history ?? [];
  if (history.length === 0) return null;
  return (
    <>
      <p className="summary">問題の振り返り</p>
      {history.map((answers, i) => {
        const qq = q.questions[i];
        return (
          <section key={i} className="card quiz-review">
            <h3 className="question-small">
              {i + 1}. {qq.q}
            </h3>
            <p>
              正解：<strong>{qq.choices[qq.answer!]}</strong>
            </p>
            {state.game!.participants.length > USUAL_MAX_PLAYERS && (
              <p>
                {state.game!.participants.length}人中 {Object.values(answers).filter((a) => a.choice === qq.answer).length}人が正解
              </p>
            )}
            <div className="chips">
              {answerRows(state.game!.participants.length > USUAL_MAX_PLAYERS ? state.game!.participants.filter((id) => id === me) : state.game!.participants, qq, answers).map(({ id, a, ok }) => (
                <span key={id} className={`chip ${ok ? "ok" : "ng"} ${id === me ? "me" : ""}`}>
                  {ok ? "○" : "×"} {nameOf(state, id)}
                  {!ok && <small className="note">{a ? qq.choices[a.choice] : "未回答"}</small>}
                </span>
              ))}
            </div>
          </section>
        );
      })}
    </>
  );
}

export function QuizScores({ state, me }: { state: RoomState; me: string }) {
  const q = state.game!.quiz!;
  const all = Object.entries(q.scores).sort((a, b) => b[1] - a[1]);
  const rows = all.length > USUAL_MAX_PLAYERS ? all.filter(([id], i) => i < 5 || id === me) : all;
  return (
    <div className="chips">
      {rows.map(([id, n]) => (
        <span key={id} className={`chip ${id === me ? "me" : ""}`}>
          {nameOf(state, id)} <small className="note">{n}点</small>
        </span>
      ))}
    </div>
  );
}
