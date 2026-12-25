// チンチロ play screen and result.

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { RoomProps } from "./RoomScreen";
import { nameOf } from "./common";
import { DiceBowl, SeatDice, useRollingDice } from "./Dice";
import { clockwiseFrom, Felt, NameTag } from "./Table";
import { BET_MAX, BET_MIN, childrenOf, finalHand, handLabel, MAX_ROLLS, parentOf, settled, stageOnScreen, strength } from "../../shared/chinchiro";
import type { ChinchiroState, RoomState } from "../../shared/types";
import { playOut, playSuccess } from "../sound";

const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);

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

type Side = "left" | "top" | "right";
/** How many of the others sit at the left, top and right, by how many there are. */
const SIDES: [number, number, number][] = [[0, 0, 0], [0, 1, 0], [1, 0, 1], [1, 1, 1], [1, 2, 1], [2, 1, 2], [2, 2, 2], [2, 3, 2], [3, 2, 3], [3, 3, 3], [4, 2, 4], [4, 3, 4]];

/** Which side each of the others sits at, clockwise from this phone's own seat (left out). */
function sidesOf(others: number): Side[] {
  const extra = Math.max(0, others - (SIDES.length - 1));
  const [left, top, right] = SIDES[others - extra];
  return [...Array<Side>(left).fill("left"), ...Array<Side>(top + extra).fill("top"), ...Array<Side>(right).fill("right")];
}

/**
 * Whose dice are in the bowl. Several children can throw at once: this phone's own throw always takes the bowl,
 * someone else's only when the bowl is still, so no throw is cut off or shown twice.
 */
function useBowl(c: ChinchiroState, me: string, rolling: string[], hold: boolean): string | null {
  const [bowl, setBowl] = useState<{ round: number; id: string } | null>(null);
  const seen = useRef(new Set<string>());
  const keyOf = (id: string) => `${c.round}:${id}:${c.rolls[id].length}`;
  const throws = rolling.map(keyOf).join("|");
  const inBowl = bowl?.round === c.round ? bowl.id : null;

  useLayoutEffect(() => {
    const fresh = rolling.filter((id) => !seen.current.has(keyOf(id)));
    fresh.forEach((id) => seen.current.add(keyOf(id)));
    if (fresh.includes(me)) setBowl({ round: c.round, id: me });
    else if (fresh.length > 0 && !hold && !(inBowl && rolling.includes(inBowl) && !fresh.includes(inBowl))) setBowl({ round: c.round, id: fresh[0] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [throws]);

  return inBowl;
}

export function ChinchiroPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const c = g.chinchiro!;
  const parent = parentOf(c);
  const isParent = parent === me;
  const playing = g.participants.includes(me);
  const kids = childrenOf(c, g.participants);
  const last = c.history[c.history.length - 1];
  const isLast = c.round + 1 >= c.parents.length;
  const rolling = useRollingDice(c);
  const stage = stageOnScreen(c, rolling);
  const isRolling = (id: string) => rolling.includes(id);
  /** Still has to throw, or the dice are still moving. */
  const notDone = (id: string) => isRolling(id) || !settled(c.rolls[id] ?? []);
  const result = stage === "settle" ? last : undefined;
  // Points already moved on the server: hold them back until the dice stop.
  const scoreOf = (id: string) => (c.scores[id] ?? 0) - (c.stage === "settle" && !result ? (last?.deltas[id] ?? 0) : 0);

  useEffect(() => {
    if (!result) return;
    const d = result.deltas[me] ?? 0;
    if (d > 0) playSuccess();
    else if (d < 0) playOut();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, c.round]);

  const isKid = playing && !isParent;
  const myThrow = (stage === "children" && isKid && notDone(me)) || (stage === "parent" && isParent);
  const myBet = stage === "bet" && isKid && c.bets[me] === undefined;
  const thrown = useBowl(c, me, rolling, stage === "children" && myThrow);
  const inBowl = stage === "bet" ? null : stage === "children" ? (myThrow ? me : thrown) : parent;

  // The turn order is the seating order; with 2〜3 players it is listed twice.
  const order = [...new Set(c.parents)];
  const [near, ...others] = clockwiseFrom(order.indexOf(me), order.length).map((i) => order[i]);
  const sides = sidesOf(others.length);
  const who = (id: string) => (id === me ? "あなた" : `${nameOf(state, id)} さん`);

  const from = (id: string | null): [number, number] => {
    const k = id === null ? -1 : others.indexOf(id);
    if (k < 0) return [0, 1];
    const top = sides.filter((s) => s === "top").length;
    if (sides[k] === "top") return [top > 1 ? (2 * (k - sides.indexOf("top"))) / (top - 1) - 1 : 0, -1];
    return [sides[k] === "left" ? -1 : 1, 0];
  };

  const waiting = (id: string) =>
    stage === "bet" ? id !== parent && c.bets[id] === undefined : stage === "children" ? id !== parent && notDone(id) : stage === "parent" && id === parent;

  const seat = (id: string) => {
    const d = result?.deltas[id] ?? 0;
    const rolls = c.rolls[id];
    const bet = c.bets[id];
    const total = signed(scoreOf(id));
    const note = result ? `${signed(d)}（計${total}）` : id !== parent && stage !== "bet" ? `${total}点・賭け${bet}` : `${total}点`;
    return (
      <div key={id} className={`cc-seat ${id === parent ? "parent" : ""} ${d > 0 ? "won" : d < 0 ? "lost" : ""}`}>
        <NameTag names={[id === me ? "あなた" : nameOf(state, id)]} now={waiting(id)} note={note} />
        {id === parent && <span className="cc-parent">親</span>}
        {rolls?.length ? (
          <SeatDice rolls={rolls} rolling={isRolling(id)} />
        ) : (
          <span className="cc-status">{id === parent ? "最後に振る" : stage !== "bet" ? "これから" : bet === undefined ? "考え中" : id === me ? "決定" : "賭けた！"}</span>
        )}
        {result && id === near && <strong className="cc-delta">{signed(d)}点</strong>}
      </div>
    );
  };

  const ready = kids.filter((id) => !waiting(id)).length;
  const banner = result
    ? isParent
      ? `あなた（親）は${signed(result.deltas[me])}点`
      : `親は「${handLabel(finalHand(result.rolls[parent]))}」`
    : stage === "bet"
      ? isParent
        ? "あなたが親！賭け点を待っています"
        : myBet
          ? "何点賭ける？"
          : `賭け点を待っています（${ready}/${kids.length}人）`
      : myThrow
        ? isParent
          ? "最後はあなた！サイコロを振って"
          : "あなたの番！サイコロを振って"
        : stage === "parent"
          ? `最後に親の ${nameOf(state, parent)} さんが振ります`
          : `子が振っています（${ready}/${kids.length}人）`;

  const label = inBowl && c.rolls[inBowl]?.length ? (isRolling(inBowl) ? "コロコロ…" : handLabel(finalHand(c.rolls[inBowl]))) : null;
  const ties = result ? kids.filter((id) => strength(finalHand(result.rolls[id])) === strength(finalHand(result.rolls[parent]))) : [];
  const throwNo = (c.rolls[me]?.length ?? 0) + 1;

  return (
    <main className="page chinchiro">
      <div className={`turn-banner ${myBet || myThrow ? "mine" : ""}`} aria-live="polite">
        <span>{banner}</span>
      </div>

      <Felt className={`cc-table ${others.length === 1 ? "duel" : others.length > 7 ? "crowd" : ""}`}>
        <div className="cc-ring">
          {(["top", "left", "right"] as const).map((side) => (
            <div key={side} className={`cc-side ${side}`}>
              {others.filter((_, k) => sides[k] === side).map(seat)}
            </div>
          ))}
          <div className="cc-center">
            <DiceBowl key={inBowl ?? ""} rolls={inBowl ? c.rolls[inBowl] : undefined} rolling={!!inBowl && isRolling(inBowl)} from={from(inBowl)} />
            <p className="cc-label" aria-live="polite">
              {label ? (
                <>
                  <small>{who(inBowl!)}</small>
                  <strong>{label}</strong>
                </>
              ) : (
                <small>
                  {c.round + 1}回目／全{c.parents.length}回
                </small>
              )}
            </p>
          </div>
        </div>

        <div className="cc-near">{seat(near)}</div>

        {/* One slot for whatever this phone can do now, always the same size. */}
        <div className="cc-slot">
          {stage === "bet" && isKid ? (
            <div className="cc-bets" role="group" aria-label={`賭け点（${BET_MIN}〜${BET_MAX}点）`}>
              {Array.from({ length: BET_MAX - BET_MIN + 1 }, (_, i) => i + BET_MIN).map((n) => (
                <button key={n} className={`btn ${c.bets[me] === n ? "selected" : ""}`} aria-pressed={c.bets[me] === n} onClick={() => send({ type: "chinchiroBet", bet: n })}>
                  {n}
                </button>
              ))}
            </div>
          ) : myThrow ? (
            <button className="btn primary big" data-sound="none" disabled={isRolling(me)} onClick={() => send({ type: "chinchiroRoll" })}>
              {isRolling(me) ? "コロコロ…" : `サイコロを振る（${throwNo}/${MAX_ROLLS}投目）`}
            </button>
          ) : result ? (
            <>
              {ties.length > 0 && <p>{ties.map(who).join("、")}は同じ役なので親の勝ち</p>}
              <button className="btn primary big" disabled={!playing} onClick={() => send({ type: "chinchiroNext" })}>
                {isLast ? "結果を見る" : "次の親へ"}
              </button>
            </>
          ) : (
            <p>
              {!playing
                ? "見学中です"
                : stage === "bet"
                  ? "親は賭けません。最後にサイコロを振ります"
                  : stage === "children"
                    ? isParent
                      ? "子が全員振ったら、最後にあなたが振ります"
                      : "子が全員振ったら、最後に親が振ります"
                    : "親の目で勝ち負けが決まります"}
            </p>
          )}
        </div>
      </Felt>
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
