// 席替えチェンジ！: the seating chart. Seats run clockwise seen from above, and turn games follow them.

import type { GameType, Player, Seats, SeatSides } from "./types";

type Rand = () => number;

export type SeatPreset = "face" | "square" | "line" | "round";

/** Most chairs on [top, right, bottom, left]. The long sides run down the phone screen. */
export const SIDE_MAX: SeatSides = [4, 12, 4, 12];
export const CHAIRS_MAX = 16;
/** How long the names keep flashing on every phone before the new seats show. */
export const SEAT_SHUFFLE_MS = 2600;

/** Games where people take turns; with a seating chart they go clockwise. */
export const TURN_GAMES: GameType[] = [
  "shiritori", "bomb", "kokon", "gesture", "katakana", "hitokoto", "hilo", "warai", "chinchiro", "relay", "memory", "stack", "sugo", "umigame", "baba", "nana", "doubt", "daifugo", "dotchi",
  "moji2", "taku2", "limit", "kakehoi", "traitor", "mahjong", "hoi", "clap", "echo",
  // The phones don't show whose turn it is in these two, but people still go round the table.
  "banana", "yubi",
];

function shuffled<T>(items: readonly T[], rand: Rand): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function seatedPeople(seats: Seats): string[] {
  return seats.at.filter((id) => id !== null);
}

function presetSides(preset: SeatPreset, n: number): SeatSides {
  if (preset === "line") return [0, 0, 0, n];
  if (preset === "square") {
    // Right, left, top, bottom in turn.
    const share = (k: number) => Math.floor((n + 3 - k) / 4);
    return [share(2), share(0), share(3), share(1)];
  }
  return [0, Math.floor(n / 2), 0, Math.ceil(n / 2)];
}

/** Lays the table out again for exactly the people sitting, who keep their order around it. */
export function applyPreset(seats: Seats, preset: SeatPreset) {
  seats.at = seatedPeople(seats);
  seats.shape = preset === "round" ? "round" : "table";
  seats.sides = presetSides(preset, seats.at.length);
}

/** The first chart: everyone whose phone is connected, facing each other in the order they joined. */
export function newSeats(players: Player[]): Seats {
  const here = players.filter((p) => p.connected).map((p) => p.id);
  const at = here.slice(0, CHAIRS_MAX);
  const seats: Seats = {
    shape: "table",
    sides: [0, 0, 0, 0],
    at,
    away: players.map((p) => p.id).filter((id) => !at.includes(id)),
    last: null,
  };
  applyPreset(seats, "face");
  return seats;
}

/** Index in `at` of the first chair on each side. */
export function sideStart(sides: SeatSides, side: number): number {
  return sides.slice(0, side).reduce((a, b) => a + b, 0);
}

/** One more empty chair on this side (ignored for a round table). False when there is no room. */
export function addChair(seats: Seats, side: number): boolean {
  if (seats.at.length >= CHAIRS_MAX) return false;
  if (seats.shape === "round") {
    seats.at.push(null);
    return true;
  }
  if (seats.sides[side] >= SIDE_MAX[side]) return false;
  // The left side runs upwards, so its first chair is the one at the bottom of the screen.
  const index = sideStart(seats.sides, side) + (side === 3 ? 0 : seats.sides[side]);
  seats.at.splice(index, 0, null);
  seats.sides[side]++;
  return true;
}

function dropChair(seats: Seats, index: number) {
  if (seats.shape === "table") {
    const side = [3, 2, 1, 0].find((i) => seats.sides[i] > 0 && index >= sideStart(seats.sides, i))!;
    seats.sides[side]--;
  }
  seats.at.splice(index, 1);
}

/** One chair fewer on this side. Anyone sitting there moves to an empty chair; false when there is none. */
export function removeChair(seats: Seats, side: number): boolean {
  if (!seats.at.includes(null)) return false;
  const start = seats.shape === "round" ? 0 : sideStart(seats.sides, side);
  const count = seats.shape === "round" ? seats.at.length : seats.sides[side];
  if (count === 0) return false;
  const chairs = seats.at.slice(start, start + count);
  const empty = chairs.lastIndexOf(null);
  if (empty >= 0) {
    dropChair(seats, start + empty);
    return true;
  }
  const index = start + (side === 3 ? 0 : count - 1);
  const person = seats.at[index];
  dropChair(seats, index);
  seats.at[seats.at.indexOf(null)] = person;
  return true;
}

/**
 * Gives someone an empty chair, bringing one more to the table if every chair is taken.
 * False when the table is full: they stay away from it.
 */
export function seatPerson(seats: Seats, id: string): boolean {
  if (seats.at.includes(id)) return true;
  if (!seats.at.includes(null)) {
    // Keep the shape: the emptiest side in use, the long sides first.
    const used = [1, 3, 0, 2].filter((i) => seats.sides[i] > 0 && seats.sides[i] < SIDE_MAX[i]).sort((a, b) => seats.sides[a] - seats.sides[b]);
    if (!addChair(seats, used[0] ?? 1)) {
      if (!seats.away.includes(id)) seats.away.push(id);
      return false;
    }
  }
  seats.away = seats.away.filter((x) => x !== id);
  seats.at[seats.at.indexOf(null)] = id;
  return true;
}

/** Someone who isn't at the table: their chair goes too. */
export function unseatPerson(seats: Seats, id: string) {
  const index = seats.at.indexOf(id);
  if (index >= 0) dropChair(seats, index);
  if (!seats.away.includes(id)) seats.away.push(id);
}

/** Moves someone to another chair, swapping with whoever is there. */
export function moveSeat(seats: Seats, id: string, to: number) {
  const from = seats.at.indexOf(id);
  if (from < 0 || seats.at[to] === undefined) return;
  [seats.at[from], seats.at[to]] = [seats.at[to], seats.at[from]];
}

/** 席替えチェンジ！: a random new chart where nobody keeps their chair. */
export function shuffleSeats(seats: Seats, now: number, rand: Rand) {
  const before = seats.at;
  const stays = (at: Seats["at"]) => at.some((id, i) => id !== null && id === before[i]);
  let at = shuffled(before, rand);
  for (let i = 0; i < 50 && stays(at); i++) at = shuffled(before, rand);
  if (stays(at)) at = [...before.slice(1), before[0]]; // everyone moves over by one
  seats.at = at;
  seats.last = { at: now, before };
}

/** These people in seat order, clockwise. Anyone without a chair comes last. */
export function clockwise(seats: Seats, ids: string[]): string[] {
  const ring = seatedPeople(seats).filter((id) => ids.includes(id));
  return [...ring, ...ids.filter((id) => !ring.includes(id))];
}

/** Turn order for a game: clockwise from a random person, or fully random without a seating chart. */
export function turnOrder(seats: Seats | null | undefined, ids: string[], rand: Rand): string[] {
  if (!seats) return shuffled(ids, rand);
  const ring = clockwise(seats, ids);
  const first = Math.floor(rand() * ring.length);
  return [...ring.slice(first), ...ring.slice(0, first)];
}
