// 1文字チェンジ: change one letter at a time until the goal word is reached.

import { useEffect, useRef, useState } from "react";
import type { RoomProps } from "./RoomScreen";
import { CloseEarly, nameOf, RevealNext } from "./common";
import { useMsLeft } from "./PartyPlay3";
import { useDue } from "./PartyPlay6";
import { TeamTotals } from "./ShinkenPlay";
import { TeamDot, TeamOutcome } from "./TeamPlay";
import { WinLose } from "./WinLose";
import { ladderHint, ladderKey, ladderLetters, ladderPoints, ladderTeamMap, ladderWord } from "../../shared/ladder";
import { TEAMS } from "../../shared/teamplay";
import { playOut, playSuccess, playTap } from "../sound";
import type { LadderState, RoomState, Team } from "../../shared/types";

const sec = (ms: number) => `${(ms / 1000).toFixed(1)}秒`;
const changedAt = (a: string, b: string) => [0, 1, 2].findIndex((i) => a[i] !== b[i]);

/** The words so far, each with the letter that was changed marked. */
function Trail({ words }: { words: string[] }) {
  return (
    <p className="ladder-trail">
      {words.map((w, i) => (
        <span key={i}>
          {i > 0 && <i aria-hidden="true">→</i>}
          <b>{[...w].map((c, k) => (i > 0 && k === changedAt(words[i - 1], w) ? <mark key={k}>{c}</mark> : c))}</b>
        </span>
      ))}
    </p>
  );
}

export function LadderPlay(props: RoomProps) {
  // What is half chosen belongs to one question of one person.
  return <LadderQuestion key={`${props.state.game!.startedAt}/${props.state.game!.ladder!.index}/${props.me}`} {...props} />;
}

function LadderQuestion({ state, me, send }: RoomProps) {
  const l = state.game!.ladder!;
  const p = l.puzzles[l.index];
  const key = ladderKey(l, me);
  const toAsk = useMsLeft(l.askAt);
  const toEnd = useMsLeft(l.endsAt);
  useDue(l.revealed ? 0 : l.hinted ? l.endsAt : l.hintAt, send);
  const started = toAsk === 0;
  const left = Math.ceil(toEnd / 1000);
  return (
    <main className="page ladder">
      <div className="draw-head">
        <p className="label">
          {l.index + 1} / {l.config.questions} 問目・{p.path.length - 1}回で着けるよ
        </p>
        <span className={`timer ${started && !l.revealed && left <= 10 ? "hurry" : ""}`}>{l.revealed ? "-" : started ? left : Math.ceil(toAsk / 1000)}</span>
      </div>
      {!started ? (
        <div className="card ladder-lead" role="status">
          <span className="mash-label">{l.teams ? "文字はチームで分担！" : "1文字ずつ変えて、目的の言葉へ"}</span>
          <span className="hilo-num">{Math.ceil(toAsk / 1000)}</span>
        </div>
      ) : l.revealed ? (
        <Answer state={state} me={me} send={send} />
      ) : key ? (
        <Board state={state} me={me} send={send} mine={key} />
      ) : (
        <>
          <Goal goal={p.goal} hint={l.hinted ? ladderHint(p) : null} />
          <p className="summary">見学中</p>
          <Trails state={state} l={l} me={me} />
        </>
      )}
      {started && !l.revealed && (
        <>
          <Others state={state} l={l} me={me} />
          <CloseEarly state={state} me={me} ask="まだ着いていない人がいても、答えを見ますか？" yes="答えを見る" onConfirm={() => send({ type: "closeRound" })}>
            あきらめて答えを見る
          </CloseEarly>
        </>
      )}
    </main>
  );
}

function Goal({ goal, hint }: { goal: string; hint: string | null }) {
  return (
    <div className="card ladder-goal">
      <span className="mash-label">目的の言葉</span>
      <strong>{goal}</strong>
      {hint && <span className="ladder-hint">ヒント：「{hint}」を通ると行ける</span>}
    </div>
  );
}

function Board({ state, me, send, mine }: RoomProps & { mine: string }) {
  const l = state.game!.ladder!;
  const p = l.puzzles[l.index];
  const word = ladderWord(l, mine);
  const trail = l.trails[mine];
  const miss = l.misses[mine];
  const done = l.doneAt[mine] !== undefined;
  const letters = ladderLetters(l, me, (id) => state.players.find((x) => x.id === id)?.connected ?? false);
  const [place, setPlace] = useState<number | null>(null);
  const [letter, setLetter] = useState<string | null>(null);
  // A miss stays on the screen until the word changes or the next choice begins.
  const [seenMiss, setSeenMiss] = useState(miss?.count ?? 0);
  const missed = miss && miss.count > seenMiss ? miss : null;

  const before = useRef({ word, misses: miss?.count ?? 0 });
  useEffect(() => {
    const was = before.current;
    if (word !== was.word) {
      if (word === p.goal) playSuccess();
      else playTap();
      setSeenMiss(miss?.count ?? 0);
    } else if ((miss?.count ?? 0) > was.misses) playOut();
    before.current = { word, misses: miss?.count ?? 0 };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [word, miss?.count]);

  const choose = (nextPlace: number | null, nextLetter: string | null) => {
    setSeenMiss(miss?.count ?? 0);
    if (nextPlace === null || nextLetter === null || word[nextPlace] === nextLetter) {
      setPlace(nextPlace);
      setLetter(nextPlace !== null && nextLetter !== null ? null : nextLetter);
      return;
    }
    send({ type: "ladderChange", index: l.index, from: word, place: nextPlace, letter: nextLetter });
    setPlace(null);
    setLetter(null);
  };

  return (
    <>
      <Goal goal={p.goal} hint={l.hinted ? ladderHint(p) : null} />
      <div className={`ladder-word ${done ? "done" : ""} ${missed ? "missed" : ""}`} key={missed?.count ?? 0}>
        {[...word].map((c, i) => (
          <button key={i} className={`ladder-tile ${place === i ? "selected" : ""} ${c === p.goal[i] ? "same" : ""}`} aria-label={`${i + 1}文字目 ${c}`} aria-pressed={place === i} data-sound="none" disabled={done} onClick={() => choose(place === i ? null : i, letter)}>
            {c}
          </button>
        ))}
      </div>
      <p className={`ladder-say ${missed ? "bad" : ""}`} role="status">
        {done
          ? `着いた！ ${sec(l.doneAt[mine])}`
          : missed
            ? `「${missed.word}」は辞書にないよ`
            : place !== null
              ? `${place + 1}文字目を何に変える？`
              : letter !== null
                ? `「${letter}」をどこに入れる？`
                : "変える場所と、入れる文字をタップ"}
      </p>
      {!done && (
        <>
          {l.teams && <p className="label">あなたの文字（残りは仲間のスマホに）</p>}
          <div className="ladder-letters">
            {letters.map((c) => (
              <button key={c} className={`ladder-letter ${letter === c ? "selected" : ""}`} aria-pressed={letter === c} data-sound="none" onClick={() => choose(place, letter === c ? null : c)}>
                {c}
              </button>
            ))}
          </div>
        </>
      )}
      <div className="ladder-way">
        <Trail words={trail} />
        {!done && (
          <button className="btn small" disabled={trail.length < 2} onClick={() => send({ type: "ladderUndo", index: l.index, from: word })}>
            1つ戻す
          </button>
        )}
      </div>
    </>
  );
}

/** How far the others are. Their words stay hidden, so only the number of changes shows. */
function Others({ state, l, me }: { state: RoomState; l: LadderState; me: string }) {
  if (l.teams) {
    const mine = ladderKey(l, me);
    return (
      <div className="chips">
        {TEAMS.map((t) => (
          <span key={t} className={`chip ${t === mine ? "me" : ""}`}>
            <TeamDot team={t} />
            {t === mine ? "自分のチーム" : mine ? "相手" : `チーム${t}`} <small className="note">{l.trails[t].length - 1}回変えた・{l.scores[t]}点</small>
          </span>
        ))}
      </div>
    );
  }
  return (
    <div className="chips">
      {state.game!.participants.map((id) => (
        <span key={id} className={`chip ${id === me ? "me" : ""} ${l.doneAt[id] !== undefined ? "ok" : ""}`}>
          {nameOf(state, id)} <small className="note">{l.doneAt[id] !== undefined ? `着いた ${sec(l.doneAt[id])}` : "考え中"}</small>
        </span>
      ))}
    </div>
  );
}

/** Everyone's words, the first to arrive on top. */
function Trails({ state, l, me }: { state: RoomState; l: LadderState; me: string }) {
  const points = l.revealed ? ladderPoints(l) : {};
  const keys = Object.keys(l.trails).sort((a, b) => (l.doneAt[a] ?? Infinity) - (l.doneAt[b] ?? Infinity) || 0);
  const mine = ladderKey(l, me);
  return (
    <ul className="ranking ladder-trails">
      {keys.map((k) => (
        <li key={k} className={`${points[k] ? "winner" : ""} ${k === mine ? "me" : ""}`}>
          <span className="who">
            {l.teams ? (
              <>
                <TeamDot team={k as Team} /> チーム{k}
              </>
            ) : (
              nameOf(state, k)
            )}{" "}
            <small className="note">{l.doneAt[k] !== undefined ? sec(l.doneAt[k]) : l.revealed ? "着けず" : "考え中"}</small>
          </span>
          {points[k] && <span className="mark win">+{points[k]}</span>}
          <Trail words={l.trails[k]} />
        </li>
      ))}
    </ul>
  );
}

function Answer({ state, me, send }: RoomProps) {
  const l = state.game!.ladder!;
  const p = l.puzzles[l.index];
  const first = Object.entries(l.doneAt).sort((a, b) => a[1] - b[1])[0]?.[0];
  return (
    <>
      <div className="card ladder-answer">
        <span className="mash-label">答えの例</span>
        <Trail words={p.path} />
      </div>
      <p className="summary">{!first ? (l.teams ? "どちらのチームも着けませんでした" : "着いた人はいませんでした") : l.teams ? `先に着いたのはチーム${first}！` : `一番早かったのは ${nameOf(state, first)} さん`}</p>
      <Trails state={state} l={l} me={me} />
      {l.teams ? (
        <TeamTotals a={`${l.scores.A}点`} b={`${l.scores.B}点`} />
      ) : (
        <div className="chips">
          {[...state.game!.participants]
            .sort((a, b) => l.scores[b] - l.scores[a])
            .map((id) => (
              <span key={id} className={`chip ${id === me ? "me" : ""}`}>
                {nameOf(state, id)} <small className="note">{l.scores[id]}点</small>
              </span>
            ))}
        </div>
      )}
      <RevealNext state={state} me={me} send={send}>
        次の問題へ
      </RevealNext>
    </>
  );
}

export function LadderResult(props: RoomProps) {
  const l = props.state.game!.ladder!;
  if (!l.teams)
    return (
      <>
        <p className="summary">得点（早く着いた人ほど高い点・着けなかったら0点）</p>
        <WinLose {...props} scores={l.scores} />
      </>
    );
  const teams = ladderTeamMap(l);
  return (
    <>
      <TeamOutcome state={props.state} teams={teams} score={(t) => `${l.scores[t]}点`} />
      <WinLose {...props} teams={teams} />
    </>
  );
}
