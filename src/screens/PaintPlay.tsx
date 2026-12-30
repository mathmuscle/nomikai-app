// 塗り合いバトル: the board, the taps on it and the result.

import { memo, useEffect, useMemo, useRef, useState } from "react";
import type { RoomProps } from "./RoomScreen";
import { fewNames, nameOf } from "./common";
import { useMsLeft } from "./PartyPlay3";
import { useDue } from "./PartyPlay6";
import { WinLose } from "./WinLose";
import { applyPaint, PAINT_COLS, PAINT_LATE_MS, PAINT_ROWS, PAINT_TEAM_NAMES, paintBombAt, paintCells, paintChange, paintPause, paintScores } from "../../shared/paint";
import { serverNow, tapTime } from "../clock";
import { playBeep, playPaintBomb, playSplat, playTurn } from "../sound";
import type { PaintState } from "../../shared/types";

/** A tap the server hasn't confirmed by then was lost, so the board goes back to what everyone else sees. */
const UNCONFIRMED_MS = 1_500;

/** Each team also has a shape, so the board can be read without telling the colours apart. */
const SHAPES = ["M12 3a9 9 0 1 0 .01 0z", "M12 2.5 22 20.5H2z", "M3.5 3.5h17v17h-17z", "M12 1.5 22.5 12 12 22.5 1.5 12z"];

function TeamShape({ side }: { side: number }) {
  return (
    <svg className="paint-shape" viewBox="0 0 24 24" aria-hidden="true">
      <path d={SHAPES[side]} />
    </svg>
  );
}

function TeamName({ side }: { side: number }) {
  return (
    <span className={`paint-team side-${side}`}>
      <TeamShape side={side} />
      {PAINT_TEAM_NAMES[side]}チーム
    </span>
  );
}

const Cell = memo(function Cell({ side, bomb }: { side: number; bomb: boolean }) {
  return (
    <div className={`paint-cell ${side >= 0 ? `side-${side}` : ""}`}>
      {/* The key makes the splash play again each time the cell changes hands. */}
      {side >= 0 && (
        <span key={side} className="paint-mark">
          <TeamShape side={side} />
        </span>
      )}
      {bomb && (
        <svg className="paint-bomb" viewBox="0 0 40 40" aria-hidden="true">
          <circle cx="18" cy="24" r="13" fill="#1e1e24" stroke="#fffdf6" strokeWidth="2" />
          <path d="M26 14q3-7 9-6" fill="none" stroke="#1e1e24" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="35" cy="8" r="3.5" fill="#ff6b4a" stroke="#1e1e24" strokeWidth="1.5" />
          <circle cx="13" cy="19" r="3" fill="#fffdf6" />
        </svg>
      )}
    </div>
  );
});

function Cells({ p, now }: { p: PaintState; now: number }) {
  return (
    <>
      {p.owner.map((side, c) => (
        <Cell key={c} side={side} bomb={paintBombAt(p, c, now) >= 0} />
      ))}
    </>
  );
}

const membersOf = (p: PaintState, side: number) => Object.keys(p.sides).filter((id) => p.sides[id] === side);

export function PaintPlay({ state, me, send }: RoomProps) {
  const p = state.game!.paint!;
  const mySide: number | undefined = p.sides[me];
  const toStart = useMsLeft(p.startAt);
  const toDouble = useMsLeft(p.doubleAt);
  const toEnd = useMsLeft(p.endsAt);
  const running = toStart === 0 && toEnd > 0;
  const final = toStart === 0 && toDouble === 0;
  const seconds = Math.ceil((toStart > 0 ? toStart : toEnd) / 1000);
  useDue(p.endsAt + PAINT_LATE_MS, send);

  // My own taps show at once, before the server has passed them on.
  const [mine, setMine] = useState<{ cell: number; at: number }[]>([]);
  const lastAt = useRef(0);
  /** A tap during the pause waits for its end. Only the newest one counts. */
  const [queued, setQueued] = useState<number | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const now = serverNow();
  const shown = useMemo(() => {
    const open = mine.filter((t) => t.at > p.when[t.cell]);
    if (mySide === undefined || open.length === 0) return p;
    const copy = structuredClone(p);
    for (const t of open) applyPaint(copy, paintChange(copy, mySide, t.cell, t.at));
    return copy;
  }, [p, mine, mySide]);
  const latest = useRef(shown);
  latest.current = shown;

  const paint = (cell: number, at: number) => {
    if (at < p.startAt || at >= p.endsAt || mySide === undefined) return;
    lastAt.current = at;
    if (paintBombAt(latest.current, cell, at) >= 0) playPaintBomb();
    else playSplat();
    setMine((list) => [...list.filter((t) => at - t.at < UNCONFIRMED_MS), { cell, at }]);
    send({ type: "paintTap", cell, t: at });
  };
  const paintRef = useRef(paint);
  paintRef.current = paint;

  // The last of my taps has no later one to clear it away.
  useEffect(() => {
    if (mine.length === 0) return;
    const t = window.setTimeout(() => setMine([]), UNCONFIRMED_MS);
    return () => window.clearTimeout(t);
  }, [mine]);

  const tap = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!running || mySide === undefined) return;
    const box = e.currentTarget.getBoundingClientRect();
    const x = Math.floor(((e.clientX - box.left) / box.width) * PAINT_COLS);
    const y = Math.floor(((e.clientY - box.top) / box.height) * PAINT_ROWS);
    if (x < 0 || y < 0 || x >= PAINT_COLS || y >= PAINT_ROWS) return;
    const cell = y * PAINT_COLS + x;
    window.clearTimeout(timer.current);
    const at = tapTime(e);
    const wait = lastAt.current + paintPause(p, me) - at;
    if (wait <= 0) {
      setQueued(null);
      return paint(cell, at);
    }
    setQueued(cell);
    timer.current = window.setTimeout(() => {
      setQueued(null);
      paintRef.current(cell, serverNow());
    }, wait);
  };

  const beep = toStart > 0 ? seconds <= 3 : toEnd > 0 && seconds <= 5;
  useEffect(() => {
    if (beep) playBeep(toStart > 0 ? 0 : seconds <= 3 ? 2 : 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seconds, beep]);
  useEffect(() => {
    if (final && running) playTurn();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [final]);

  // The score of the second half stays secret until the result.
  const cells = paintCells(shown, final ? shown.half.owner : shown.owner);
  return (
    <main className={`page mash paint ${final && running ? "final" : ""}`}>
      <div className="paint-head">
        <div className="paint-status">
          {mySide === undefined ? <span className="paint-team">見学中</span> : <TeamName side={mySide} />}
          <strong className="paint-clock" role="timer">
            {toStart > 0 ? "まもなく開始" : toEnd > 0 ? `残り${seconds}秒` : "終了！"}
          </strong>
        </div>
        {final ? (
          <div className="paint-final" role="status">
            <strong>{toEnd > 0 ? "ここから2倍！" : "集計中…"}</strong>
            <span>
              前半
              {cells.map((n, side) => (
                <b key={side} className={`side-${side}`} aria-label={`${PAINT_TEAM_NAMES[side]}チーム ${n}点`}>
                  <TeamShape side={side} />
                  {n}
                </b>
              ))}
            </span>
          </div>
        ) : (
          <div className="paint-scores">
            {cells.map((n, side) => (
              <span key={side} className={`side-${side}`} style={{ flexGrow: 6 + n }} aria-label={`${PAINT_TEAM_NAMES[side]}チーム ${n}点`}>
                <TeamShape side={side} />
                {n}
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="paint-fit">
        <div className="paint-board" onPointerDown={tap} onContextMenu={(e) => e.preventDefault()}>
          <Cells p={shown} now={now} />
          {queued !== null && (
            <i className="paint-next" style={{ left: `${((queued % PAINT_COLS) / PAINT_COLS) * 100}%`, top: `${(Math.floor(queued / PAINT_COLS) / PAINT_ROWS) * 100}%` }} />
          )}
          {toStart > 0 && (
            <div className="paint-intro">
              {mySide === undefined ? (
                <p>見学中</p>
              ) : (
                <>
                  <p>あなたは</p>
                  <TeamName side={mySide} />
                  <p className="paint-mates">
                    {membersOf(p, mySide).length === 1 ? "1人チーム" : `仲間：${fewNames(state, membersOf(p, mySide).filter((id) => id !== me), 5)}`}
                  </p>
                </>
              )}
              <strong>{seconds}</strong>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

export function PaintResult(props: RoomProps) {
  const { state } = props;
  const p = state.game!.paint!;
  const scores = paintScores(p);
  const half = paintCells(p, p.half.owner);
  const cells = paintCells(p);
  const order = scores.map((_, side) => side).sort((a, b) => scores[b] - scores[a]);
  return (
    <>
      {state.game!.result!.winners.length === 0 && <p className="summary">同じ点で引き分け！</p>}
      <ul className="paint-rank">
        {order.map((side) => (
          <li key={side} className={`side-${side}`}>
            <div>
              <TeamName side={side} />
              <strong>{scores[side]}点</strong>
            </div>
            <small>
              前半{half[side]}マス×1点 ＋ 後半{cells[side]}マス×2点
            </small>
            <small>{membersOf(p, side).map((id) => nameOf(state, id)).join("、")}</small>
          </li>
        ))}
      </ul>
      <div className="paint-board small" role="img" aria-label="最後の盤面">
        {/* Bombs nobody took don't matter any more. */}
        <Cells p={p} now={0} />
      </div>
      <WinLose {...props} scores={Object.fromEntries(state.game!.participants.map((id) => [id, scores[p.sides[id]]]))} note={(id) => `${PAINT_TEAM_NAMES[p.sides[id]]}チーム`} />
    </>
  );
}
