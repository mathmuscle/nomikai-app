// Picks from a list of topics so that nothing comes twice in a room until everything has come up.
// What has come up is kept per list in RoomState.seen (see seen.ts), as positions in the list, oldest first.

type Rand = () => number;

/** Positions in one list that have already come up, oldest first. */
export type Seen = readonly number[];

function shuffle<T>(items: readonly T[], rand: Rand): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** The whole list, shuffled: first what has not come up yet, then the older half of the rest, then the newer half. */
export function freshFirst<T>(items: readonly T[], rand: Rand, seen: Seen = []): T[] {
  const old = seen.filter((i) => i < items.length);
  const half = Math.ceil(old.length / 2);
  const known = new Set(old);
  return [items.flatMap((_, i) => (known.has(i) ? [] : [i])), old.slice(0, half), old.slice(half)].flatMap((part) => shuffle(part, rand)).map((i) => items[i]);
}

/** One that has not come up yet, or one of the older half when all have. `not`: never this one. */
export function pickFresh<T>(items: readonly T[], rand: Rand, seen: Seen = [], not?: (item: T) => boolean): T {
  const free = items.flatMap((x, i) => (not?.(x) ? [] : [i]));
  const known = new Set(seen);
  const unseen = free.filter((i) => !known.has(i));
  const old = seen.filter((i) => free.includes(i));
  const pool = unseen.length ? unseen : old.slice(0, Math.ceil(old.length / 2));
  return items[pool[Math.floor(rand() * pool.length)]];
}
