// Play and result screens for the two games that get people talking: あの人はどっち？ and これ誰の話？.

import { useEffect, useState } from "react";
import type { RoomProps } from "./RoomScreen";
import { CloseEarly, nameOf, SkipButton } from "./common";
import { WatchProgress } from "./PartyPlay";
import { Scoreboard } from "./PartyPlay3";
import { WinLose } from "./WinLose";
import { DARENO_ANSWER_MAX, darenoLast, darenoWaiting } from "../../shared/dareno";
import { dotchiLast, dotchiStar } from "../../shared/dotchi";
import type { RoomState } from "../../shared/types";
import { playCymbal, playOut, playSuccess } from "../sound";

const names = (state: RoomState, ids: string[]) => ids.map((id) => nameOf(state, id)).join("、");

// ---------------- あの人はどっち？ ----------------

export function DotchiPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const d = g.dotchi!;
  const star = dotchiStar(d);
  const starring = star === me;
  const playing = g.participants.includes(me);
  const starName = nameOf(state, star);
  const { q, choices } = d.questions[d.at];
  const mine = d.picks[me];
  const answer = d.picks[star];
  const right = d.revealed ? d.order.filter((id) => id !== star && d.picks[id] === answer) : [];

  useEffect(() => {
    if (!d.revealed) return;
    if (!playing || starring) playCymbal();
    else if (mine === answer) playSuccess();
    else playOut();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d.revealed, d.at]);

  const banner = !d.revealed
    ? starring
      ? "あなたが主役！"
      : `主役は ${starName} さん`
    : starring
      ? right.length > 0
        ? `${right.length}人に当てられた！`
        : "誰にも当てられなかった！"
      : !playing
        ? `答えは「${choices[answer]}」`
        : mine === answer
          ? "当たり！ ＋1点"
          : mine === undefined
            ? "あなたは未回答"
            : "はずれ…";

  return (
    <main className="page talk">
      <p className="label">
        {d.config.rounds > 1 && `${Math.floor(d.turn / d.order.length) + 1}周目／全${d.config.rounds}周・`}
        {(d.turn % d.order.length) + 1}人目／全{d.order.length}人
      </p>
      <div className={`turn-banner ${starring ? "mine" : ""}`} role="status">
        {banner}
      </div>
      <h2 className="question card">{q}</h2>
      {d.revealed ? (
        <>
          <ul className="talk-choices">
            {choices.map((c, i) => (
              <li key={c} className={i === answer ? "right" : ""}>
                {i === answer && <span className="talk-mark">{starring ? "あなた" : `${starName} さん`}の答え</span>}
                <strong>{c}</strong>
                <small>{names(state, d.order.filter((id) => id !== star && d.picks[id] === i)) || "予想した人なし"}</small>
              </li>
            ))}
          </ul>
          <p className="talk-prompt">{starring ? "理由をみんなに話してみよう" : `${starName} さんに「なんで？」と聞いてみよう`}</p>
          <p className="label">ここまでの点数</p>
          <Scoreboard state={state} me={me} scores={d.scores} />
          {playing && (
            <button className="btn primary big stay" onClick={() => send({ type: "dotchiNext" })}>
              {dotchiLast(d) ? "結果を見る" : `次へ（${d.order[(d.turn + 1) % d.order.length] === me ? "あなた" : `${nameOf(state, d.order[(d.turn + 1) % d.order.length])} さん`}が主役）`}
            </button>
          )}
        </>
      ) : (
        <>
          <p className="label">{starring ? "自分に近いほうを選ぼう。答えは発表まで秘密" : `${starName} さんはどっちを選ぶ？`}</p>
          {playing ? (
            <div className="talk-choices">
              {choices.map((c, i) => (
                <button key={c} className={`btn ${mine === i ? "selected" : ""}`} aria-pressed={mine === i} onClick={() => send({ type: "dotchiPick", no: d.at, choice: i })}>
                  {c}
                </button>
              ))}
            </div>
          ) : (
            <>
              <ul className="talk-choices">
                {choices.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
              <WatchProgress state={state} done={Object.keys(d.picks)} label="OK" />
            </>
          )}
          {playing && (
            <p className="summary">
              選んだ人 {Object.keys(d.picks).length}/{d.order.length}人{mine !== undefined && "（まだ変えられます）"}
            </p>
          )}
          {starring && !d.swapped && (
            <button className="btn ghost" onClick={() => send({ type: "dotchiSwap", no: d.at })}>
              別の質問にする（1回だけ）
            </button>
          )}
          {d.swapped && !starring && <p className="hint">{starName} さんが質問を変えました。</p>}
          {answer !== undefined ? (
            <CloseEarly key={d.at} state={state} me={me} ask="まだの人がいても、締め切って答えを見ますか？" yes="締め切る" onConfirm={() => send({ type: "closeRound" })}>
              締め切って答えを見る
            </CloseEarly>
          ) : (
            <SkipButton state={state} me={me} who={star} step={d.at} onSkip={() => send({ type: "closeRound" })}>
              {starName} さんを飛ばす
            </SkipButton>
          )}
        </>
      )}
    </main>
  );
}

export function DotchiResult(props: RoomProps) {
  const { state } = props;
  const d = state.game!.dotchi!;
  return (
    <>
      {state.game!.result!.losers.length === 0 && <p className="summary">全員同じ点で引き分け！</p>}
      <WinLose {...props} scores={d.scores} />
      {d.history.length > 0 && (
        <section className="card talk-review">
          <h3 className="question-small">みんなの答え</h3>
          {d.history.map((t, i) => (
            <p key={i} className="topic-list">
              <strong>{nameOf(state, t.star)}</strong>：{t.q}「{t.answer}」
              <br />
              {t.right.length > 0 ? `当てた人：${names(state, t.right)}` : "誰にも当てられず"}
            </p>
          ))}
        </section>
      )}
    </>
  );
}

// ---------------- これ誰の話？ ----------------

export function DarenoPlay(props: RoomProps) {
  const { state, me } = props;
  const d = state.game!.dareno!;
  return (
    <main className="page talk">
      <p className="label">
        {d.config.rounds > 1 && `お題${d.round + 1}/${d.config.rounds}`}
        {d.config.rounds > 1 && d.stage === "guess" && "・"}
        {d.stage === "guess" && `${d.index + 1}つ目／全${d.items.length}つ`}
      </p>
      {d.stage === "write" ? <DarenoWrite key={d.at} {...props} /> : <DarenoGuess {...props} />}
      {d.stage === "guess" && d.revealed && state.game!.participants.includes(me) && (
        <button className="btn primary big stay" onClick={() => props.send({ type: "darenoNext" })}>
          {darenoLast(d) ? "結果を見る" : d.index + 1 < d.items.length ? "次の答えへ" : "次のお題へ"}
        </button>
      )}
    </main>
  );
}

function DarenoWrite({ state, me, send }: RoomProps) {
  const g = state.game!;
  const d = g.dareno!;
  const playing = g.participants.includes(me);
  const mine = d.answers[me];
  const editing = d.editing.includes(me);
  const [text, setText] = useState("");
  const editors = d.editing.filter((id) => state.players.find((p) => p.id === id)?.connected);
  const waiting = darenoWaiting(d);
  const done = g.participants.filter((id) => !waiting.includes(id));
  const tooLong = [...text.trim()].length > DARENO_ANSWER_MAX;

  return (
    <>
      <h2 className="question card">{d.topics[d.at]}は？</h2>
      {!playing ? (
        <WatchProgress state={state} label="書いた" done={done} />
      ) : mine && !editing ? (
        <div className="card guess-form">
          <p>あなたの答え</p>
          <p className="match-mine">{mine}</p>
          <button
            className="btn"
            onClick={() => {
              setText(mine);
              send({ type: "darenoEdit", on: true });
            }}
          >
            答えを直す
          </button>
        </div>
      ) : (
        // Only the button sends: the keyboard's Enter (often tapped to confirm kana) just closes the keyboard.
        <form
          className="card guess-form"
          onSubmit={(e) => {
            e.preventDefault();
            (document.activeElement as HTMLElement | null)?.blur();
          }}
        >
          <p>一言でOK。名前を隠して発表するので、自分だとバレないように書こう。</p>
          <input value={text} onChange={(e) => setText(e.target.value)} aria-label="あなたの答え" placeholder={`${DARENO_ANSWER_MAX}文字まで`} />
          {tooLong && <p className="talk-long">{DARENO_ANSWER_MAX}文字までにしてください</p>}
          <button className="btn primary big" type="button" disabled={!text.trim() || tooLong} onClick={() => send({ type: "darenoAnswer", no: d.at, text })}>
            {editing ? "この答えに直す" : "これで答える"}
          </button>
          {editing && (
            <button className="btn ghost" type="button" onClick={() => send({ type: "darenoEdit", on: false })}>
              直さず「{mine}」のままにする
            </button>
          )}
        </form>
      )}
      {playing && (
        <p className="summary">
          書いた人 {done.length}/{g.participants.length}人
        </p>
      )}
      {playing && !d.swapped && Object.keys(d.answers).length === 0 && (
        <button className="btn ghost" onClick={() => send({ type: "darenoSwap", no: d.at })}>
          全員のお題を変える（1回だけ）
        </button>
      )}
      {editors.length > 0 ? (
        <p className="hint">{names(state, editors)}が書き直し中。終わるまで締め切れません。</p>
      ) : (
        done.length > 0 && (
          <CloseEarly state={state} me={me} ask="まだの人がいても、締め切って発表に進みますか？" yes="締め切る" onConfirm={() => send({ type: "closeRound" })}>
            締め切って発表に進む
          </CloseEarly>
        )
      )}
    </>
  );
}

function DarenoGuess({ state, me, send }: RoomProps) {
  const g = state.game!;
  const d = g.dareno!;
  const playing = g.participants.includes(me);
  const { text, authors } = d.items[d.index];
  const wrote = authors.includes(me);
  const mine = d.picks[me];
  const last = d.revealed ? d.history[d.history.length - 1] : null;
  const picked = Object.keys(d.picks);

  useEffect(() => {
    if (!last) return;
    if (last.right?.includes(me)) playSuccess();
    else if (last.right === null || wrote || !playing) playCymbal();
    else playOut();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d.revealed, d.index, d.at]);

  const quote = (
    <div className="card topic-card talk-quote">
      <span className="sticker-title tilt">{d.topics[d.at]}</span>
      <strong>「{text}」</strong>
    </div>
  );

  if (last) {
    const nobody = last.right !== null && last.right.length === 0 && picked.some((id) => !authors.includes(id));
    return (
      <>
        {quote}
        <div className="talk-author" role="status">
          <strong>{names(state, authors)}</strong> さんの話！
        </div>
        <p className="summary">
          {last.right === null
            ? "最後の1つなので、そのまま発表"
            : last.right.length > 0
              ? `当てた人（＋1点）：${names(state, last.right)}`
              : nobody
                ? `誰にも当てられなかったので、${names(state, authors)} さんに＋1点`
                : "予想した人がいませんでした"}
        </p>
        <p className="talk-prompt">{wrote ? "くわしい話をみんなにしてみよう" : `${names(state, authors)} さんにくわしく聞いてみよう`}</p>
        <p className="label">ここまでの点数</p>
        <Scoreboard state={state} me={me} scores={d.scores} />
      </>
    );
  }

  return (
    <>
      {quote}
      {playing ? (
        <>
          <p className="label">これ誰の話？</p>
          {wrote && <p className="talk-secret">あなたの話です。<br />バレないように、選ぶふりをしよう</p>}
          <div className="talk-names">
            {d.left
              .filter((id) => id !== me)
              .map((id) => (
                <button key={id} className={`btn ${mine === id ? "selected" : ""}`} aria-pressed={mine === id} onClick={() => send({ type: "darenoPick", no: d.at, index: d.index, who: id })}>
                  {nameOf(state, id)}
                </button>
              ))}
          </div>
          <p className="summary">
            選んだ人 {picked.length}/{g.participants.length}人{mine !== undefined && "（まだ変えられます）"}
          </p>
        </>
      ) : (
        <WatchProgress state={state} done={picked} label="OK" />
      )}
      {picked.length > 0 && (
        <CloseEarly key={d.index} state={state} me={me} ask="まだの人がいても、締め切って正解を見ますか？" yes="締め切る" onConfirm={() => send({ type: "closeRound" })}>
          締め切って正解を見る
        </CloseEarly>
      )}
    </>
  );
}

export function DarenoResult(props: RoomProps) {
  const { state } = props;
  const d = state.game!.dareno!;
  const topics = [...new Set(d.history.map((h) => h.topic))];
  return (
    <>
      {state.game!.result!.losers.length === 0 && <p className="summary">全員同じ点で引き分け！</p>}
      <WinLose {...props} scores={d.scores} />
      {topics.map((topic) => (
        <section key={topic} className="card talk-review">
          <h3 className="question-small">{topic}</h3>
          {d.history
            .filter((h) => h.topic === topic)
            .map((h, i) => (
              <p key={i} className="topic-list">
                <strong>{names(state, h.authors)}</strong>「{h.text}」
                {h.right !== null && (
                  <>
                    <br />
                    {h.right.length > 0 ? `当てた人：${names(state, h.right)}` : "誰にも当てられず"}
                  </>
                )}
              </p>
            ))}
        </section>
      ))}
    </>
  );
}
