// The parts ゲーム一覧 and ゲーム選び share: the type buttons, the menus that narrow the list down, and the lines of the list.

import { useEffect, useRef, type ReactNode } from "react";
import { catchOf, KINDS, minutesOf, type GameInfo, type Kind } from "./games";

/** One type of game, the saved games, or null for every game. */
export type Shelf = Kind | "saved" | null;

const SHELVES: { id: Shelf; short: string; label: string }[] = [
  { id: null, short: "すべて", label: "すべてのゲーム" },
  ...KINDS,
  { id: "saved", short: "気になる", label: "気になるゲーム" },
];

/** Stays at the top while the list scrolls, so another type is always one tap away. */
export function ShelfTabs({ shelf, onShelf }: { shelf: Shelf; onShelf: (s: Shelf) => void }) {
  const start = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const before = useRef(shelf);
  // Tapped from far down the list: show the new one from its first game.
  useEffect(() => {
    if (before.current === shelf) return;
    before.current = shelf;
    if (start.current!.getBoundingClientRect().top < bar.current!.getBoundingClientRect().top) start.current!.scrollIntoView();
  }, [shelf]);
  return (
    <>
      <div ref={start} className="shelf-start" />
      <div ref={bar} className="shelves" role="group" aria-label="ゲームのタイプ">
        {SHELVES.map((s) => (
          <button
            key={s.id ?? "all"}
            type="button"
            className={s.id && s.id !== "saved" ? `kind-${s.id}` : ""}
            aria-pressed={shelf === s.id}
            aria-label={s.label}
            onClick={() => onShelf(shelf === s.id ? null : s.id)}
          >
            {s.short}
          </button>
        ))}
      </div>
    </>
  );
}

/** A small menu. It is filled in while it narrows the list, so nobody wonders where the other games went. */
export function Menu<T extends string | number>(props: {
  label: string;
  value: T | null;
  /** The choice for null comes first. */
  options: [T | null, string][];
  onChange: (v: T | null) => void;
}) {
  const { label, value, options, onChange } = props;
  return (
    <label className={`menu ${value === null ? "" : "on"}`}>
      <span>{label}</span>
      <select value={options.findIndex(([v]) => v === value)} onChange={(e) => onChange(options[Number(e.target.value)][0])}>
        {options.map(([v, text], i) => (
          <option key={String(v)} value={i}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Two lines per game: its name and length, then what it is in a few words. The full description shows when it is open. */
export function GameLine({ game, open = false, side }: { game: GameInfo; open?: boolean; side?: ReactNode }) {
  return (
    <>
      <div className="row-top">
        <span className="game-name">{game.name}</span>
        <span className="row-time">{minutesOf(game)}</span>
      </div>
      <div className="row-top">
        <span className="game-desc">{catchOf(game.id)}</span>
        {side}
      </div>
      {open && <div className="game-desc full">{game.description}</div>}
    </>
  );
}

/** Opening a game closes the one before it. When that one was above, this brings the new one back into view. */
export function useKeepInView(open: boolean) {
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = card.current;
    if (open && el && el.getBoundingClientRect().top < parseFloat(getComputedStyle(el).scrollMarginTop)) el.scrollIntoView();
  }, [open]);
  return card;
}
