// Logic for 一斉あっちむいてホイ: one pointer against everyone else, and a heart lost for every hit.

import type { HoiDir, HoiState, RoomState } from "./types";

type Rand = () => number;

export const HOI_MIN = 2;
/** How many hearts everyone starts with. */
export const HOI_HEART_CHOICES = [1, 2, 3];
export const HOI_HEARTS = 3;
export const HOI_PICK_MS = 8_000;
/** 「あっちむいて…」 between the last pick and the reveal. */
export const HOI_LEAD_MS = 1_500;
export const HOI_REVEAL_MS = 3_000;
/** Longer when the game is over, so everyone can read who ran out of hearts. */
export const HOI_END_MS = 4_000;
export const HOI_DIRS: readonly HoiDir[] = ["up", "down", "left", "right"];

const pickOne = <T>(items: readonly T[], rand: Rand): T => items[Math.floor(rand() * items.length)];

/** `order` is who points when, going round and round. */
export function startHoi(hearts: number, order: string[], now: number): HoiState {
  return {
    config: { hearts },
    order,
    turn: 0,
    answers: {},
    revealed: false,
    endsAt: now + HOI_PICK_MS,
    showAt: 0,
    nextAt: 0,
    outs: [],
    hearts: Object.fromEntries(order.map((id) => [id, hearts])),
  };
}

export function hoiPointer(h: HoiState, turn = h.turn): string {
  return h.order[turn % h.order.length] ?? "";
}

/** Everyone but the pointer. */
export function hoiFaces(h: HoiState): string[] {
  return h.order.filter((id) => id !== hoiPointer(h));
}

/** Out of hearts: the game ends as soon as there is anyone. */
export function hoiLosers(h: HoiState): string[] {
  return h.order.filter((id) => h.hearts[id] <= 0);
}

/** Missing picks are filled in at random. Facing the pointed way costs a heart. */
export function revealHoi(h: HoiState, now: number, rand: Rand) {
  for (const id of h.order) h.answers[id] ??= pickOne(HOI_DIRS, rand);
  const dir = h.answers[hoiPointer(h)];
  h.outs = hoiFaces(h).filter((id) => h.answers[id] === dir);
  for (const id of h.outs) h.hearts[id]--;
  h.revealed = true;
  h.showAt = now + HOI_LEAD_MS;
  h.nextAt = h.showAt + (hoiLosers(h).length ? HOI_END_MS : HOI_REVEAL_MS);
}

/** Goes on to the next pointer. Returns false when the game is over. */
export function nextHoi(h: HoiState, now: number): boolean {
  if (hoiLosers(h).length) return false;
  h.turn++;
  h.answers = {};
  h.outs = [];
  h.revealed = false;
  h.showAt = 0;
  h.nextAt = 0;
  h.endsAt = now + HOI_PICK_MS;
  return true;
}

/** Rooms saved while this game still ran on points: a running game starts over with hearts. */
export function upgradeOldHoi(s: RoomState, now: number) {
  if (s.pendingGame?.game === "hoi") s.pendingGame.config.hearts ??= HOI_HEARTS;
  const g = s.game;
  if (!g?.hoi || g.hoi.hearts) return;
  const { scores = {} } = g.hoi as unknown as { scores?: Record<string, number> };
  g.hoi = startHoi(HOI_HEARTS, g.participants, now);
  if (s.phase !== "playing") g.hoi.hearts = scores;
}
