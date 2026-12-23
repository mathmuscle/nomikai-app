// チンチロ play screen and result.

import { useEffect } from "react";
import type { RoomProps } from "./RoomScreen";
import { nameOf } from "./common";
import { Watching } from "./PartyPlay";
import { DiceBowl, DiceRow, useRollingDice } from "./Dice";
import { BET_MAX, BET_MIN, childrenOf, finalHand, MAX_ROLLS, parentOf, settled, stageOnScreen, strength } from "../../shared/chinchiro";
import type { ChinchiroState, RoomState } from "../../shared/types";
import { playOut, playSuccess } from "../sound";

export function ChinchiroScores({ state, me, scores }: { state: RoomState; me: string; scores: ChinchiroState["scores"] }) {
  const ids = Object.keys(scores).sort((a, b) => scores[b] - scores[a]);
  return (
    <div className="chips">
      {ids.map((id) => (
        <span key={id} className={`chip ${id === me ? "me" : ""}`}>
          {nameOf(state, id)} <small className="note">{scores[id] > 0 ? `+${scores[id]}` : scores[id]}点</small>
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
  const rolling = useRollingDice(c);
  const stage = stageOnScreen(c, rolling);
  const isRolling = (id: string) => rolling.includes(id);
  // Points already moved on the server: hold them back until the dice stop.
  const scores =
    c.stage === "settle" && stage !== "settle" && last
      ? Object.fromEntries(Object.entries(c.scores).map(([id, n]) => [id, n - (last.deltas[id] ?? 0)]))
      : c.scores;

  useEffect(() => {
    if (stage !== "settle" || !last) return;
    const d = last.deltas[me] ?? 0;
    if (d > 0) playSuccess();
    else if (d < 0) playOut();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, c.round]);

  const rollButton = isRolling(me) ? (
    <button className="btn primary big huge" disabled>
      コロコロ…
    </button>
  ) : (
    <button className="btn primary big huge" data-sound="none" onClick={() => send({ type: "chinchiroRoll" })}>
      サイコロを振る（{myRolls.length + 1}/{MAX_ROLLS}投目）
    </button>
  );
  const iRollNow = playing && !isParent && (isRolling(me) || !settled(myRolls));

  return (
    <main className="page chinchiro">
      <p className="label">
        {c.round + 1}回目／全{c.parents.length}回
      </p>
      <div className={`turn-banner ${isParent ? "mine" : ""}`}>{isParent ? "あなたが親！" : `親：${nameOf(state, parent)} さん`}</div>
      <ChinchiroScores state={state} me={me} scores={scores} />

      {stage === "bet" && (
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

      {stage === "children" && (
        <>
          {playing && !isParent && (
            <div className="card dice-card">
              <span className="mash-label">あなた</span>
              <DiceBowl rolls={c.rolls[me]} rolling={isRolling(me)} />
            </div>
          )}
          {iRollNow && rollButton}
          <p className="watch-note">
            {isParent
              ? "子のみんなが振っています。全員終わったら、最後にあなたが振ります。"
              : iRollNow
                ? "子が全員振り終わったら、最後に親が振ります。"
                : "ほかの子が振り終わるのを待っています。最後に親が振ります。"}
          </p>
        </>
      )}

      {stage === "parent" && (
        <>
          <div className="card dice-card">
            <span className="mash-label">親 {nameOf(state, parent)} さん</span>
            <DiceBowl rolls={c.rolls[parent]} rolling={isRolling(parent)} />
          </div>
          {isParent ? rollButton : <p className="watch-note">最後に親がサイコロを振ります。</p>}
        </>
      )}

      {(stage === "children" || stage === "parent") && (
        <div className="ng-list">
          {kids.map((id) => (
            <div key={id} className={`card ng-row ${id === me ? "me" : ""}`}>
              <span className="who">
                {nameOf(state, id)} <small className="note">{c.bets[id]}点</small>
              </span>
              <DiceRow rolls={c.rolls[id]} rolling={isRolling(id)} />
            </div>
          ))}
        </div>
      )}

      {stage === "settle" && last && (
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
              const same = strength(finalHand(last.rolls[id])) === strength(finalHand(last.rolls[parent]));
              return (
                <div key={id} className={`card ng-row ${d > 0 ? "won" : d < 0 ? "out" : ""}`}>
                  <span className="who">
                    {nameOf(state, id)} <small className="note">{last.bets[id]}点賭け</small>
                  </span>
                  <DiceRow rolls={last.rolls[id]} />
                  <strong>{d > 0 ? `+${d}` : d}</strong>
                  {same && <small className="note">同じ役なので親の勝ち</small>}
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
      <ChinchiroScores state={state} me={me} scores={c.scores} />
    </>
  );
}
