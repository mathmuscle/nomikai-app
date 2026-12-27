// 罰ゲームをする人を決める: when more people lost than the room wants to punish, they settle it with
// a roulette, lots or じゃんけん on the result screen.

import { BEATS, HANDS, winningHands } from "./party4";
import type { DrawMethod, GameSpec, Hand, PenaltyDraw } from "./types";

type Rand = () => number;

export const DRAW_METHODS: DrawMethod[] = ["roulette", "kuji", "janken"];

/** The first name comes up this long after the spin, and each further one this much later. */
export const SPIN_FIRST_MS = 4000;
export const SPIN_NEXT_MS = 2500;

/** With more hands than this, あいこ would go on for ages, so everyone plays against one hand shown by the app. */
export const JANKEN_ALL_MAX = 5;

/** False for games where at most one person can lose, so there is nothing to choose. */
export function manyCanLose(spec: GameSpec, oneLoss = false): boolean {
  switch (spec.game) {
    case "survey":
    case "tel":
    case "roulette":
    case "king":
    case "bomb":
    case "kokon":
    case "baba":
    case "nana":
    case "daifugo":
    case "clap":
      return false;
    case "ngword":
    case "moji2":
    case "limit":
    case "taku2":
      return !oneLoss;
    case "tilt":
    case "relay":
    case "stack":
      return spec.config.mode !== "solo";
    case "timing":
      return spec.config.mode === "team" || spec.config.loserCount > 1;
    case "kuji":
      return spec.config.misses > 1;
    default:
      return true;
  }
}

export function newDraw(losers: string[], count: number): PenaltyDraw {
  return { count, from: [...losers], method: null, picked: [], doneAt: null };
}

/** When the roulette shows its `i`th name. */
export const spinRevealAt = (d: PenaltyDraw, i: number) => d.doneAt! - (d.count - 1 - i) * SPIN_NEXT_MS;

/** True once everyone may see who was picked. */
export const drawOver = (d: PenaltyDraw, now: number) => d.doneAt !== null && (d.method !== "roulette" || now >= d.doneAt);

export function startDraw(d: PenaltyDraw, method: DrawMethod, now: number, rand: Rand) {
  d.method = method;
  if (method === "roulette") {
    d.picked = pick(d.from, d.count, rand);
    d.doneAt = now + SPIN_FIRST_MS + (d.count - 1) * SPIN_NEXT_MS;
  } else if (method === "kuji") {
    d.tickets = { hits: pick(d.from.map((_, i) => i), d.count, rand), picks: {} };
  } else {
    d.janken = { round: 1, alive: [...d.from], hands: {}, last: null };
  }
}

/** Who still has to take a lot or show a hand. */
export function drawWaiting(d: PenaltyDraw): string[] {
  if (d.doneAt !== null) return [];
  if (d.tickets) return d.from.filter((id) => d.tickets!.picks[id] === undefined);
  if (d.janken) return d.janken.alive.filter((id) => !(id in d.janken!.hands));
  return [];
}

/** Everyone takes one; all are opened together once the last one is gone. */
export function takeTicket(d: PenaltyDraw, id: string, card: number, now: number) {
  const t = d.tickets!;
  t.picks[id] = card;
  if (drawWaiting(d).length > 0) return;
  d.picked = d.from.filter((p) => t.hits.includes(t.picks[p]));
  d.doneAt = now;
}

export function showHand(d: PenaltyDraw, id: string, hand: Hand, now: number, rand: Rand) {
  d.janken!.hands[id] = hand;
  if (drawWaiting(d).length === 0) resolveRound(d, now, rand);
}

/** Goes on for the people everyone is waiting for. */
export function drawForRest(d: PenaltyDraw, now: number, rand: Rand) {
  for (const id of drawWaiting(d)) {
    if (d.tickets) {
      const free = d.from.map((_, i) => i).filter((i) => !Object.values(d.tickets!.picks).includes(i));
      takeTicket(d, id, free[Math.floor(rand() * free.length)], now);
    } else showHand(d, id, HANDS[Math.floor(rand() * 3)], now, rand);
  }
}

/**
 * The losing side is picked. When that is too many, they play on among themselves; when it is too few,
 * the others play on for the places left.
 */
function resolveRound(d: PenaltyDraw, now: number, rand: Rand) {
  const j = d.janken!;
  const hands = j.hands as Record<string, Hand>;
  const app = j.alive.length > JANKEN_ALL_MAX ? HANDS[Math.floor(rand() * 3)] : null;
  const win = app ? [] : winningHands(Object.values(hands));
  const lost = j.alive.filter((id) => (app ? BEATS[app] === hands[id] : win.length > 0 && !win.includes(hands[id])));
  const again = lost.length === 0 || lost.length === j.alive.length;
  j.last = { alive: j.alive, hands, app, losers: again ? [] : lost };
  j.hands = {};
  j.round++;
  if (again) return;
  const need = d.count - d.picked.length;
  if (lost.length > need) {
    j.alive = lost;
    return;
  }
  d.picked.push(...lost);
  if (lost.length === need) {
    j.alive = [];
    d.doneAt = now;
  } else j.alive = j.alive.filter((id) => !lost.includes(id));
}

/** Hides which lots are the bad ones, and what others have shown before everyone has. */
export function viewDraw(d: PenaltyDraw, viewer: string | null): PenaltyDraw {
  if (d.doneAt !== null) return d;
  return {
    ...d,
    ...(d.tickets && { tickets: { ...d.tickets, hits: [] } }),
    ...(d.janken && {
      janken: { ...d.janken, hands: Object.fromEntries(Object.entries(d.janken.hands).map(([id, h]) => [id, id === viewer ? h : null])) },
    }),
  };
}

function pick<T>(items: T[], n: number, rand: Rand): T[] {
  const left = [...items];
  return Array.from({ length: n }, () => left.splice(Math.floor(rand() * left.length), 1)[0]);
}
