// Logic for 一斉あっちむいてホイ: one pointer against everyone else.

import type { HoiDir, HoiState } from "./types";

type Rand = () => number;

export const HOI_MIN = 2;
/** How many times the pointer changes. Always even, so two players point equally often. */
export const HOI_ROUND_CHOICES = [2, 4, 6];
export const HOI_PICK_MS = 8_000;
/** 「あっちむいて…」 between the last pick and the reveal. */
export const HOI_LEAD_MS = 1_500;
export const HOI_REVEAL_MS = 2_500;
/** Longer when the round is over, so everyone can read who points next. */
export const HOI_ROUND_END_MS = 4_000;
export const HOI_DIRS: readonly HoiDir[] = ["up", "down", "left", "right"];

const pickOne = <T>(items: readonly T[], rand: Rand): T => items[Math.floor(rand() * items.length)];

export function startHoi(rounds: number, players: string[], now: number, rand: Rand): HoiState {
  const pointer = pickOne(players, rand) ?? "";
  return {
    config: { rounds },
    round: 0,
    turn: 0,
    pointer,
    alive: players.filter((id) => id !== pointer),
    answers: {},
    revealed: false,
    endsAt: now + HOI_PICK_MS,
    showAt: 0,
    nextAt: 0,
    outs: [],
    next: null,
    past: [],
    scores: Object.fromEntries(players.map((id) => [id, 0])),
  };
}

/** Everyone who picks a direction this time. */
export function hoiPickers(h: HoiState): string[] {
  return [h.pointer, ...h.alive];
}

/**
 * Missing picks are filled in at random. Facing the pointed way is out; dodging scores a point, and so does hitting anyone.
 * Once one player or none is left, whoever lasted longest points next (drawn if several went out together).
 */
export function revealHoi(h: HoiState, now: number, rand: Rand) {
  for (const id of hoiPickers(h)) h.answers[id] ??= pickOne(HOI_DIRS, rand);
  const dir = h.answers[h.pointer];
  h.outs = h.alive.filter((id) => h.answers[id] === dir);
  const left = h.alive.filter((id) => !h.outs.includes(id));
  for (const id of h.outs.length ? [h.pointer, ...left] : left) h.scores[id]++;
  if (left.length <= 1) h.next = left[0] ?? pickOne(h.outs, rand);
  h.revealed = true;
  h.showAt = now + HOI_LEAD_MS;
  h.nextAt = h.showAt + (h.next ? HOI_ROUND_END_MS : HOI_REVEAL_MS);
}

/** Goes on to the next ホイ, or to the next pointer. Returns false when the game is over. */
export function nextHoi(h: HoiState, players: string[], now: number): boolean {
  if (h.next) {
    if (h.round + 1 >= h.config.rounds) return false;
    h.round++;
    h.pointer = h.next;
    h.alive = players.filter((id) => id !== h.pointer);
    h.past = [];
  } else {
    h.alive = h.alive.filter((id) => !h.outs.includes(id));
    h.past.push(h.answers[h.pointer]);
  }
  h.turn++;
  h.answers = {};
  h.outs = [];
  h.next = null;
  h.revealed = false;
  h.showAt = 0;
  h.nextAt = 0;
  h.endsAt = now + HOI_PICK_MS;
  return true;
}
