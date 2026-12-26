// Logic for 一斉あっちむいてホイ: one pointer against everyone else, until everyone has pointed equally often.

import type { HoiDir, HoiState, RoomState } from "./types";

type Rand = () => number;

export const HOI_MIN = 2;
/** How many times each player points. */
export const HOI_LAP_CHOICES = [1, 2, 3];
export const HOI_LAPS = 2;
/** The fewer the players, the more laps it takes to tell them apart. */
export function hoiLapsFor(players: number): number {
  return players <= 3 ? 3 : players <= 6 ? 2 : 1;
}
export const HOI_PICK_MS = 8_000;
/** 「あっちむいて…」 between the last pick and the reveal. */
export const HOI_LEAD_MS = 1_500;
export const HOI_REVEAL_MS = 3_000;
/** Longer when the game is over, so everyone can read the last result. */
export const HOI_END_MS = 4_000;
export const HOI_DIRS: readonly HoiDir[] = ["up", "down", "left", "right"];

const pickOne = <T>(items: readonly T[], rand: Rand): T => items[Math.floor(rand() * items.length)];

/** `order` is who points when, going round and round. */
export function startHoi(laps: number, order: string[], now: number): HoiState {
  return {
    config: { laps },
    order,
    turn: 0,
    answers: {},
    revealed: false,
    endsAt: now + HOI_PICK_MS,
    showAt: 0,
    nextAt: 0,
    outs: [],
    hits: Object.fromEntries(order.map((id) => [id, 0])),
  };
}

export function hoiPointer(h: HoiState, turn = h.turn): string {
  return h.order[turn % h.order.length] ?? "";
}

/** Everyone but the pointer. */
export function hoiFaces(h: HoiState): string[] {
  return h.order.filter((id) => id !== hoiPointer(h));
}

/** How many ホイ the whole game takes. */
export function hoiTurns(h: HoiState): number {
  return h.config.laps * h.order.length;
}

/** The last ホイ: after it, everyone has pointed equally often. */
export function hoiLast(h: HoiState): boolean {
  return h.turn + 1 >= hoiTurns(h);
}

/** Missing picks are filled in at random. Facing the pointed way is a hit. */
export function revealHoi(h: HoiState, now: number, rand: Rand) {
  for (const id of h.order) h.answers[id] ??= pickOne(HOI_DIRS, rand);
  const dir = h.answers[hoiPointer(h)];
  h.outs = hoiFaces(h).filter((id) => h.answers[id] === dir);
  for (const id of h.outs) h.hits[id]++;
  h.revealed = true;
  h.showAt = now + HOI_LEAD_MS;
  h.nextAt = h.showAt + (hoiLast(h) ? HOI_END_MS : HOI_REVEAL_MS);
}

/** Goes on to the next pointer. Returns false when the game is over. */
export function nextHoi(h: HoiState, now: number): boolean {
  if (hoiLast(h)) return false;
  h.turn++;
  h.answers = {};
  h.outs = [];
  h.revealed = false;
  h.showAt = 0;
  h.nextAt = 0;
  h.endsAt = now + HOI_PICK_MS;
  return true;
}

/** Rooms saved while this game still ran on hearts or points: a running game starts over. */
export function upgradeOldHoi(s: RoomState, now: number) {
  if (s.pendingGame?.game === "hoi") s.pendingGame.config.laps ??= HOI_LAPS;
  const g = s.game;
  if (!g?.hoi || g.hoi.hits) return;
  const { hearts, config } = g.hoi as unknown as { hearts?: Record<string, number>; config: { hearts?: number } };
  g.hoi = startHoi(HOI_LAPS, g.participants, now);
  if (s.phase !== "playing" && hearts) for (const id of g.participants) g.hoi.hits[id] = (config.hearts ?? 0) - (hearts[id] ?? 0);
}
