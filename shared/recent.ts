// The rooms this phone was in lately, so the top page can offer a way back into each.

export interface RecentRoom {
  code: string;
  /** The name used in that room. */
  name: string;
  expiresAt: number;
}

export const RECENT_MAX = 3;

/** What the phone had stored, newest first, without rooms that are gone or entries that make no sense. */
export function readRecent(stored: unknown, now: number): RecentRoom[] {
  if (!Array.isArray(stored)) return [];
  return stored
    .filter(
      (r): r is RecentRoom =>
        typeof r?.code === "string" && /^[A-Z0-9]{4}$/.test(r.code) && typeof r.name === "string" && typeof r.expiresAt === "number" && now < r.expiresAt,
    )
    .slice(0, RECENT_MAX);
}

/** Puts this room first. The oldest one drops off when there are too many. */
export function addRecent(list: RecentRoom[], room: RecentRoom): RecentRoom[] {
  return [room, ...dropRecent(list, room.code)].slice(0, RECENT_MAX);
}

export function dropRecent(list: RecentRoom[], code: string): RecentRoom[] {
  return list.filter((r) => r.code !== code);
}
