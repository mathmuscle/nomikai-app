// チンチロ play screen and result.

import { useEffect } from "react";
import type { RoomProps } from "./RoomScreen";
import { nameOf } from "./common";
import { Watching } from "./PartyPlay";
import { BET_MAX, BET_MIN, childrenOf, finalHand, handLabel, MAX_ROLLS, parentOf, settled } from "../../shared/chinchiro";
import type { ChinchiroState, RoomState } from "../../shared/types";
import { playCymbal, playOut, playSuccess } from "../sound";

const PIPS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

function Die({ n }: { n: number }) {
  return (
    <span className={`die ${n === 1 ? "one" : ""}`} aria-label={String(n)}>
      {Array.from({ length: 9 }, (_, i) => (
        <i key={i} className={PIPS[n]?.includes(i) ? "pip" : ""} />
      ))}
    </span>
  );
}

export function DiceRow({ rolls }: { rolls: number[][] | undefined }) {
  if (!rolls?.length) return <span className="note">まだ</span>;
  const last = rolls[rolls.length - 1];
  return (
    <span className="dice-row">
      {last.map((n, i) => (
        <Die key={i} n={n} />
      ))}
      <b className="hand-label">{handLabel(finalHand(rolls))}</b>
      {rolls.length > 1 && <small className="note">{rolls.length}投目</small>}
    </span>
  );
}

export function ChinchiroScores({ state, me, c }: { state: RoomState; me: string; c: ChinchiroState }) {
  const ids = Object.keys(c.scores).sort((a, b) => c.scores[b] - c.scores[a]);
  return (
    <div className="chips">
      {ids.map((id) => (
        <span key={id} className={`chip ${id === me ? "me" : ""}`}>
          {nameOf(state, id)} <small className="note">{c.scores[id] > 0 ? `+${c.scores[id]}` : c.scores[id]}点</small>
        </span>
      ))}
    </div>
  );
}

export function ChinchiroPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const c = g.chinchiro!;
  const parent = parentOf(c);
  const isParent = parent === me;
  const playing = g.participants.includes(me);
  const kids = childrenOf(c, g.participants);
  const myRolls = c.rolls[me] ?? [];
  const last = c.history[c.history.length - 1];
  const isLast = c.round + 1 >= c.parents.length;
  const rollCount = Object.values(c.rolls).reduce((n, r) => n + r.length, 0);

  useEffect(() => {
    if (rollCount > 0) playCymbal();
  }, [rollCount]);
  useEffect(() => {
    if (c.stage !== "settle" || !last) return;
    const d = last.deltas[me] ?? 0;
    if (d > 0) playSuccess();
    else if (d < 0) playOut();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.stage, c.round]);

  const rollButton = (
    <button className="btn primary big huge" data-sound="none" onClick={() => send({ type: "chinchiroRoll" })}>
      サイコロを振る（{myRolls.length + 1}/{MAX_ROLLS}投目）
    </button>
  );

  return (
    <main className="page chinchiro">
      <p className="label">
        {c.round + 1}回目／全{c.parents.length}回
      </p>
      <div className={`turn-banner ${isParent ? "mine" : ""}`}>{isParent ? "あなたが親！" : `親：${nameOf(state, parent)} さん`}</div>
      <ChinchiroScores state={state} me={me} c={c} />

      {c.stage === "bet" && (
        <>
          {!playing ? (
            <Watching />
          ) : isParent ? (
            <p className="watch-note">子のみんなが賭け点を決めるのを待っています。</p>
          ) : (
            <>
              <p className="label">賭け点を選んでね（{BET_MIN}〜{BET_MAX}点）</p>
              <div className="pittari-grid">
                {Array.from({ length: BET_MAX - BET_MIN + 1 }, (_, i) => i + BET_MIN).map((n) => (
                  <button key={n} className={`btn big ${c.bets[me] === n ? "selected" : ""}`} onClick={() => send({ type: "chinchiroBet", bet: n })}>
                    {n}
                  </button>
                ))}
              </div>
            </>
          )}
          <p className="hint">
            決めた人 {kids.filter((id) => c.bets[id] !== undefined).length}/{kids.length}
            {kids.some((id) => c.bets[id] === undefined) &&
              `（まだ：${kids.filter((id) => c.bets[id] === undefined).map((id) => nameOf(state, id)).join("、")}）`}
          </p>
        </>
      )}

      {c.stage === "parent" && (
        <>
          <div className="card dice-card">
            <span className="mash-label">親 {nameOf(state, parent)} さん</span>
            <DiceRow rolls={c.rolls[parent]} />
          </div>
          {isParent ? rollButton : <p className="watch-note">親がサイコロを振っています。</p>}
          <p className="hint">親がピンゾロ・ゾロ目・シゴロなら親の総取り、ヒフミなら親の総負け。それ以外は子が振ります。</p>
        </>
      )}

      {c.stage === "children" && (
        <>
          <div className="card dice-card">
            <span className="mash-label">親 {nameOf(state, parent)} さん</span>
            <DiceRow rolls={c.rolls[parent]} />
          </div>
          {playing && !isParent && !settled(myRolls) && rollButton}
          {playing && !isParent && settled(myRolls) && <p className="watch-note">振り終わりました。みんなを待っています。</p>}
          <div className="ng-list">
            {kids.map((id) => (
              <div key={id} className={`card ng-row ${id === me ? "me" : ""}`}>
                <span className="who">
                  {nameOf(state, id)} <small className="note">{c.bets[id]}点</small>
                </span>
                <DiceRow rolls={c.rolls[id]} />
              </div>
            ))}
          </div>
        </>
      )}

      {c.stage === "settle" && last && (
        <>
          <div className="card dice-card">
            <span className="mash-label">親 {nameOf(state, parent)} さん</span>
            <DiceRow rolls={last.rolls[parent]} />
            <strong className={`delta ${last.deltas[parent] > 0 ? "plus" : last.deltas[parent] < 0 ? "minus" : ""}`}>
              {last.deltas[parent] > 0 ? `+${last.deltas[parent]}` : last.deltas[parent]}点
            </strong>
          </div>
          <div className="ng-list">
            {kids.map((id) => {
              const d = last.deltas[id] ?? 0;
              return (
                <div key={id} className={`card ng-row ${d > 0 ? "won" : d < 0 ? "out" : ""}`}>
                  <span className="who">
                    {nameOf(state, id)} <small className="note">{last.bets[id]}点賭け</small>
                  </span>
                  {last.rolls[id] ? <DiceRow rolls={last.rolls[id]} /> : <span className="note">振らずに決着</span>}
                  <strong>{d > 0 ? `+${d}` : d === 0 ? "引き分け" : d}</strong>
                </div>
              );
            })}
          </div>
          <button className="btn primary big" onClick={() => send({ type: "chinchiroNext" })}>
            {isLast ? "結果を見る" : "次の親へ"}
          </button>
        </>
      )}
    </main>
  );
}

export function ChinchiroResult({ state, me }: { state: RoomState; me: string }) {
  const c = state.game!.chinchiro!;
  return (
    <>
      <p className="summary">最終得点（{c.history.length}回勝負）</p>
      <ChinchiroScores state={state} me={me} c={c} />
    </>
  );
}
