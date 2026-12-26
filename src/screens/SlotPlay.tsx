// Play and result screens for スロット勝負.

import { useEffect, useRef, useState } from "react";
import type { RoomProps } from "./RoomScreen";
import { nameOf } from "./common";
import { Watching } from "./PartyPlay";
import { Scoreboard } from "./PartyPlay3";
import { SlotSymbol } from "./SlotSymbol";
import { SLOT_SPINS, slotScore, slotTotal } from "../../shared/party6";
import { playCymbal, playOut, playSuccess, playTap } from "../sound";

const REEL_STRIPS = [
  ["7", "ベル", "スイカ", "チェリー", "BAR", "リプレイ", "ベル", "スイカ", "リプレイ"],
  ["BAR", "スイカ", "7", "リプレイ", "ベル", "チェリー", "スイカ", "リプレイ", "ベル"],
  ["リプレイ", "7", "チェリー", "ベル", "スイカ", "BAR", "リプレイ", "ベル", "スイカ"],
];
const REELS = [0, 1, 2];
/** Height of one picture and of the slice visible above the center row; keep in step with .slot-reel in styles.css. */
const CELL_PX = 76;
const PEEK_PX = 46;
const REEL_MS = 110; // time for one picture to pass
const SPIN_UP_MS = 400;
const SETTLE_MS = 280;
/** A picture stays stoppable until it is this far (in pictures) past the center. */
const LATE = 0.3;
/** Time to look at the stopped reels before the result goes out: the last player's send ends the round. */
const SHOW_MS = 1100;

const PAYOUTS: [string, number][] = [["7", 100], ["BAR", 50], ["ベル", 30], ["スイカ", 30], ["チェリー", 26], ["リプレイ", 10]];

const mod = (v: number, n: number) => ((v % n) + n) % n;

/** One reel's motion. Positions count pictures that have rolled down past the center since the strip's top one. */
interface Reel {
  from: number;
  startAt: number; // 0 = at rest on `from`
  stop: { at: number; from: number; to: number } | null;
}

function rolling(r: Reel, now: number): number {
  const t = Math.max(0, now - r.startAt);
  const run = t < SPIN_UP_MS ? (t * t) / (2 * SPIN_UP_MS) : t - SPIN_UP_MS / 2;
  return r.from + run / REEL_MS;
}

function position(r: Reel, now: number): number {
  if (!r.startAt) return r.from;
  if (!r.stop) return rolling(r, now);
  const t = Math.min(1, (now - r.stop.at) / SETTLE_MS) - 1;
  const eased = 1 + 2.7 * t ** 3 + 1.7 * t ** 2; // runs slightly past the stop, then drops back
  return r.stop.from + (r.stop.to - r.stop.from) * eased;
}

const symbolAt = (reel: number, pos: number) => REEL_STRIPS[reel][mod(-pos, REEL_STRIPS[reel].length)];

/** Which of the three pictures earned points. */
function scoring(reels: string[]): boolean[] {
  return reels.map((r, i) => r === "チェリー" || reels.some((o, j) => j !== i && o === r));
}

export function SlotPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const sl = g.slot!;
  const playing = g.participants.includes(me);
  const mySpins = sl.spins[me] ?? [];
  const lastSpin = mySpins[mySpins.length - 1];
  const strips = useRef<(HTMLDivElement | null)[]>([]);
  const reels = useRef<Reel[]>(REELS.map((i) => ({ from: lastSpin ? -REEL_STRIPS[i].indexOf(lastSpin[i]) : 0, startAt: 0, stop: null })));
  const timers = useRef<number[]>([]);
  const [spinning, setSpinning] = useState([false, false, false]);
  const [busy, setBusy] = useState(false); // from スタート until the result has been sent
  const [shown, setShown] = useState<string[] | null>(lastSpin ?? null);

  useEffect(() => {
    let raf = 0;
    const draw = () => {
      const now = performance.now();
      reels.current.forEach((r, i) => {
        const el = strips.current[i];
        if (el) el.style.transform = `translate3d(0, ${PEEK_PX - (mod(-position(r, now), REEL_STRIPS[i].length) + 1) * CELL_PX}px, 0)`;
      });
      if (busy) raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [busy, playing]);

  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  const start = () => {
    const now = performance.now();
    reels.current = reels.current.map((r, i) => ({ from: r.stop ? r.stop.to : r.from, startAt: now + i * 90, stop: null }));
    setShown(null);
    setSpinning([true, true, true]);
    setBusy(true);
  };

  const stop = (i: number) => {
    const r = reels.current[i];
    if (!busy || r.stop) return;
    const now = performance.now();
    const from = rolling(r, now);
    r.stop = { at: now, from, to: Math.ceil(from - LATE) };
    setSpinning((s) => s.map((v, j) => v && j !== i));
    playTap();
    if (!reels.current.every((x) => x.stop)) return;

    const result = reels.current.map((x, j) => symbolAt(j, x.stop!.to));
    const score = slotScore(result);
    timers.current = [
      window.setTimeout(() => {
        setShown(result);
        (score >= 20 ? playCymbal : score > 0 ? playSuccess : playOut)();
      }, SETTLE_MS),
      window.setTimeout(() => {
        send({ type: "slotResult", reels: result });
        setBusy(false);
      }, SETTLE_MS + SHOW_MS),
    ];
  };

  const hits = shown ? scoring(shown) : [false, false, false];
  const score = shown ? slotScore(shown) : 0;
  return (
    <main className="page slot-game">
      <h2 className="page-title">スロット勝負</h2>
      {!playing ? (
        <>
          <Watching />
          <ul className="ranking">
            {g.participants.map((id) => (
              <li key={id}>
                <span className="rank slot-total">{slotTotal(sl.spins[id])}</span>
                <div className="slot-who">
                  <span className="who">
                    {nameOf(state, id)} <small className="note">{(sl.spins[id] ?? []).length}/{SLOT_SPINS}回</small>
                  </span>
                  <SpinHistory spins={sl.spins[id]} />
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <p className="label">
            {Math.min(mySpins.length + (busy ? 1 : 0), SLOT_SPINS)} / {SLOT_SPINS} 回目・合計 {slotTotal(mySpins)}点
          </p>
          <div className={`slot-machine ${score >= 20 ? "jackpot" : ""}`}>
            <div className="slot-window">
              {REELS.map((i) => (
                <div key={i} className={`slot-reel ${hits[i] ? "hit" : ""}`}>
                  <div className="slot-strip" ref={(el) => void (strips.current[i] = el)}>
                    {/* The strip's ends repeat so that it wraps around without a seam. */}
                    {[REEL_STRIPS[i][REEL_STRIPS[i].length - 1], ...REEL_STRIPS[i], REEL_STRIPS[i][0]].map((name, k) => (
                      <div key={k} className="slot-cell">
                        <SlotSymbol name={name} />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <p className="slot-score" aria-live="polite">
              {shown ? (score > 0 ? `${score}点！` : "ハズレ") : busy ? "止めて！" : "3回勝負"}
            </p>
          </div>
          {busy ? (
            <div className="slot-stops">
              {REELS.map((i) => (
                // Stops on touch, not on release, so that aiming works; onClick covers the keyboard.
                <button key={i} className="btn big" data-sound="none" disabled={!spinning[i]} onPointerDown={() => stop(i)} onClick={() => stop(i)}>
                  ストップ
                </button>
              ))}
            </div>
          ) : mySpins.length < SLOT_SPINS ? (
            <button className="btn primary big huge" onClick={start}>
              {mySpins.length === 0 ? "スタート" : "もう一回まわす"}
            </button>
          ) : (
            <p className="summary">3回終わり！みんなを待っています…</p>
          )}
        </>
      )}
      <ul className="slot-payouts">
        {PAYOUTS.map(([name, points]) => (
          <li key={name}>
            <SlotSymbol name={name} />
            <SlotSymbol name={name} />
            <SlotSymbol name={name} />
            <b>{points}点</b>
          </li>
        ))}
      </ul>
      <p className="hint">2つそろうと5点（7は10点）。チェリーは1個につき2点。</p>
      {playing && <Scoreboard state={state} me={me} scores={Object.fromEntries(g.participants.map((id) => [id, slotTotal(sl.spins[id])]))} />}
    </main>
  );
}

function SpinHistory({ spins = [] }: { spins?: string[][] }) {
  return (
    <span className="slot-history">
      {spins.map((spin, i) => (
        <span key={i}>
          {spin.map((name, j) => (
            <SlotSymbol key={j} name={name} />
          ))}
        </span>
      ))}
    </span>
  );
}

export function SlotResult({ state, me }: RoomProps) {
  const sl = state.game!.slot!;
  const r = state.game!.result!;
  const ids = [...state.game!.participants].sort((a, b) => slotTotal(sl.spins[b]) - slotTotal(sl.spins[a]));
  return (
    <ul className="ranking">
      {ids.map((id) => (
        <li key={id} className={`${r.winners.includes(id) ? "winner" : ""} ${r.losers.includes(id) ? "loser" : ""} ${id === me ? "me" : ""}`}>
          <span className="rank slot-total">{slotTotal(sl.spins[id])}</span>
          <div className="slot-who">
            <span className="who">{nameOf(state, id)}</span>
            <SpinHistory spins={sl.spins[id]} />
          </div>
          {r.winners.includes(id) && <span className="mark win">勝ち</span>}
          {r.losers.includes(id) && <span className="mark lose">負け</span>}
        </li>
      ))}
    </ul>
  );
}
