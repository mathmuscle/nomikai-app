// 塗り合いバトル: everyone taps the same board at once. A cell belongs to whoever tapped it LAST, by the time
// of the tap itself (server clock, stamped on the phone). So the order in which the taps reach the server makes
// no difference, and a slow connection costs a player nothing.

import { judgeScores } from "./party2";
import type { PaintChange, PaintState } from "./types";

type Rand = () => number;

export const PAINT_MIN = 2;
export const PAINT_COLS = 8;
export const PAINT_ROWS = 10;
export const PAINT_CELLS = PAINT_COLS * PAINT_ROWS;
export const PAINT_TEAM_CHOICES = [2, 3, 4];
export const PAINT_TEAM_NAMES = ["赤", "青", "黄", "緑"];
export const PAINT_SECONDS = 30;
/** The board is counted twice: when this many seconds are left (1 point a cell), and at the end (2 points). */
export const PAINT_DOUBLE_SECONDS = 10;
/** Long enough to see which team you are in, as the teams are drawn when the game starts. */
export const PAINT_LEAD_MS = 5_000;
/** A tap may reach the server this late and still count from the moment it was made. */
export const PAINT_LATE_MS = 800;
/** Phones measure the pause between two taps themselves; clocks are being corrected meanwhile. */
const PAUSE_SLACK_MS = 40;

const FIRST_BOMB_MS = 4_000;
/** The last bomb appears early enough for people to run for it. */
const LAST_BOMB_BEFORE_END_MS = 2_000;

export const paintTeamsFor = (players: number) => (players === 3 ? 3 : 2);

const bombEvery = (players: number) => (players <= 4 ? 3_500 : players <= 8 ? 2_500 : 1_800);

/** The pause after each tap in the biggest team. Longer with more people, so the board stays readable. */
const basePause = (players: number) => (players <= 4 ? 250 : players <= 8 ? 300 : 400);

/** Smaller teams get shorter pauses, so every team can paint the same number of cells. */
export function paintPause(p: PaintState, id: string): number {
  const sides = Object.values(p.sides);
  const size = (side: number) => sides.filter((s) => s === side).length;
  const biggest = Math.max(...Array.from({ length: p.teams }, (_, side) => size(side)));
  return Math.round((basePause(sides.length) * size(p.sides[id])) / biggest);
}

function shuffled<T>(items: T[], rand: Rand): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function startPaint(config: { teams: number }, players: string[], now: number, rand: Rand): PaintState {
  const teams = Math.min(config.teams, Math.max(2, players.length));
  const startAt = now + PAINT_LEAD_MS;
  const endsAt = startAt + PAINT_SECONDS * 1000;
  const bombs: PaintState["bombs"] = [];
  for (let at = startAt + FIRST_BOMB_MS; at <= endsAt - LAST_BOMB_BEFORE_END_MS; at += bombEvery(players.length)) {
    // Never at the edge, so that every bomb paints a full 3×3, and never where a recent one may still lie.
    const free = Array.from({ length: PAINT_CELLS }, (_, c) => c).filter((c) => paintAround(c).length === 9 && !bombs.some((b) => b.cell === c));
    bombs.push({ cell: free[Math.floor(rand() * free.length)], at, by: null });
  }
  return {
    config,
    teams,
    sides: Object.fromEntries(shuffled(players, rand).map((id, i) => [id, i % teams])),
    startAt,
    doubleAt: endsAt - PAINT_DOUBLE_SECONDS * 1000,
    endsAt,
    owner: Array(PAINT_CELLS).fill(-1),
    when: Array(PAINT_CELLS).fill(0),
    half: { owner: Array(PAINT_CELLS).fill(-1), when: Array(PAINT_CELLS).fill(0) },
    bombs,
    last: {},
  };
}

/** The cell and its neighbours on the board. */
export function paintAround(cell: number): number[] {
  const x = cell % PAINT_COLS;
  const y = Math.floor(cell / PAINT_COLS);
  const out: number[] = [];
  for (let j = Math.max(0, y - 1); j <= Math.min(PAINT_ROWS - 1, y + 1); j++)
    for (let i = Math.max(0, x - 1); i <= Math.min(PAINT_COLS - 1, x + 1); i++) out.push(j * PAINT_COLS + i);
  return out;
}

/** Index of the bomb lying on this cell at that moment, or -1. */
export function paintBombAt(p: PaintState, cell: number, at: number): number {
  return p.bombs.findIndex((b) => b.cell === cell && b.by === null && b.at <= at);
}

/** What a tap would do, without doing it. Phones use it to show their own taps at once. */
export function paintChange(p: PaintState, side: number, cell: number, at: number): PaintChange {
  const bomb = paintBombAt(p, cell, at);
  return bomb < 0 ? { side, at, cells: [cell] } : { side, at, cells: paintAround(cell), bomb };
}

/** Changes the board in place. Doing it twice, or in another order, gives the same board. */
export function applyPaint(p: PaintState, c: PaintChange) {
  for (const board of c.at < p.doubleAt ? [p, p.half] : [p])
    for (const cell of c.cells) {
      if (c.at < board.when[cell]) continue; // someone has painted over it since
      board.owner[cell] = c.side;
      board.when[cell] = c.at;
    }
  if (c.bomb !== undefined) p.bombs[c.bomb].by = c.side;
}

/** One tap, `at` being when the phone says it happened. Changes `p` and returns what to tell the phones, or null. */
export function tapPaint(p: PaintState, id: string, cell: number, at: number, now: number): PaintChange | null {
  const side = p.sides[id];
  if (side === undefined || !Number.isInteger(cell) || cell < 0 || cell >= PAINT_CELLS) return null;
  const t = Math.round(Math.min(now, Math.max(now - PAINT_LATE_MS, Number.isFinite(at) ? at : now)));
  if (t < p.startAt || t >= p.endsAt) return null;
  if (t < (p.last[id] ?? 0) + paintPause(p, id) - PAUSE_SLACK_MS) return null;
  p.last[id] = t;
  const change = paintChange(p, side, cell, t);
  applyPaint(p, change);
  return change;
}

/** All taps are in. */
export const paintOver = (p: PaintState, now: number) => now >= p.endsAt + PAINT_LATE_MS;

/** How many cells each team holds. */
export function paintCells(p: PaintState, owner = p.owner): number[] {
  return Array.from({ length: p.teams }, (_, side) => owner.filter((o) => o === side).length);
}

/** Points of each team: the cells it held at half time, and twice those at the end. */
export function paintScores(p: PaintState): number[] {
  const half = paintCells(p, p.half.owner);
  return paintCells(p).map((n, side) => half[side] + n * 2);
}

/** The team with the most points wins and the one with the fewest loses. All the same: a draw. */
export function judgePaint(p: PaintState, players: string[]) {
  const scores = paintScores(p);
  return judgeScores(Object.fromEntries(players.map((id) => [id, scores[p.sides[id]] ?? 0])), players);
}
