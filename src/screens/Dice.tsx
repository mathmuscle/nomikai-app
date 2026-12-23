// チンチロ dice: flat dice, tumbling 3D dice, and the bowl they are thrown into.

import { useEffect, useRef, useState } from "react";
import { finalHand, handLabel, rollingIds, type LandedRolls } from "../../shared/chinchiro";
import type { ChinchiroState } from "../../shared/types";
import { playCymbal, playDice } from "../sound";

/** From the throw until the last die stops. Matches the dice-* animations in styles.css. */
const ROLL_MS = 1700;

const PIPS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
/** Turns that bring each face to the front. Opposite faces add up to 7. */
const TURN: Record<number, [number, number]> = { 1: [0, 0], 2: [-90, 0], 3: [0, -90], 4: [0, 90], 5: [90, 0], 6: [0, 180] };

export function Die({ n }: { n: number }) {
  return (
    <span className={`die ${n === 1 ? "one" : ""}`} aria-label={String(n)}>
      {Array.from({ length: 9 }, (_, i) => (
        <i key={i} className={PIPS[n]?.includes(i) ? "pip" : ""} />
      ))}
    </span>
  );
}

/** A 3D die that tumbles and stops with n in front. */
function Cube({ n, i }: { n: number; i: number }) {
  const [x, y] = TURN[n];
  const style = { "--rx": `${x}deg`, "--ry": `${y}deg` } as React.CSSProperties;
  return (
    <span className={`cube-throw t${i}`} aria-hidden="true">
      <span className="cube" style={style}>
        {[1, 2, 3, 4, 5, 6].map((f) => (
          <span key={f} className={`face f${f}`}>
            <Die n={f} />
          </span>
        ))}
      </span>
    </span>
  );
}

export function DiceRow({ rolls, rolling = false }: { rolls: number[][] | undefined; rolling?: boolean }) {
  if (!rolls?.length) return <span className="note">まだ</span>;
  const last = rolls[rolls.length - 1];
  return (
    <span className="dice-row">
      {last.map((n, i) => (rolling ? <Cube key={`${rolls.length}-${i}`} n={n} i={i} /> : <Die key={i} n={n} />))}
      {rolling ? <span className="note">コロコロ…</span> : <b className="hand-label">{handLabel(finalHand(rolls))}</b>}
      {rolls.length > 1 && <small className="note">{rolls.length}投目</small>}
    </span>
  );
}

/** The bowl, seen from above. Each throw drops three dice into it. */
export function DiceBowl({ rolls, rolling }: { rolls: number[][] | undefined; rolling: boolean }) {
  const last = rolls?.[rolls.length - 1];
  return (
    <>
      <div className={`bowl ${rolling ? "rolling" : ""}`}>{last?.map((n, i) => <Cube key={`${rolls!.length}-${i}`} n={n} i={i} />)}</div>
      <strong className="bowl-label" aria-live="polite">
        {!last ? "まだ振っていません" : rolling ? "コロコロ…" : handLabel(finalHand(rolls!))}
        {last && rolls!.length > 1 && <small className="note">（{rolls!.length}投目）</small>}
      </strong>
    </>
  );
}

/** Who is rolling right now, with the sounds. Throws made before this screen opened don't roll again. */
export function useRollingDice(c: ChinchiroState): string[] {
  const [landed, setLanded] = useState<LandedRolls>(() => ({
    round: c.round,
    counts: Object.fromEntries(Object.entries(c.rolls).map(([id, r]) => [id, r.length])),
  }));
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const rolling = rollingIds(c, landed);
  const throws = rolling.map((id) => `${c.round}:${id}:${c.rolls[id].length}`).join("|");

  useEffect(() => {
    for (const id of rolling) {
      const { round } = c;
      const count = c.rolls[id].length;
      const key = `${round}:${id}:${count}`;
      if (timers.current.has(key)) continue;
      playDice();
      timers.current.set(
        key,
        setTimeout(() => {
          setLanded((l) => {
            if (round < l.round) return l;
            const counts = l.round === round ? l.counts : {};
            return { round, counts: { ...counts, [id]: Math.max(counts[id] ?? 0, count) } };
          });
          playCymbal();
        }, ROLL_MS),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [throws]);
  useEffect(() => {
    const all = timers.current;
    return () => {
      all.forEach((t) => clearTimeout(t));
      all.clear();
    };
  }, []);

  return rolling;
}
