// Rules shared by games that can also be played as team A against team B.

import type { TeamMap } from "./shinken";
import type { NumTouchTeam, Team, TeamMembers } from "./types";

export const TEAMS: Team[] = ["A", "B"];

export function otherTeam(t: Team): Team {
  return t === "A" ? "B" : "A";
}

/** Each team's members in the order given. The first person's team comes first. */
export function splitTeams(order: string[], teams: TeamMap): TeamMembers[] {
  const first = teams[order[0]] ?? "A";
  return [first, otherTeam(first)].map((team) => ({ team, members: order.filter((id) => teams[id] === team) }));
}

/** Whose turn it is when the teams strictly alternate, each going round its own members, so uneven teams get equal turns. */
export function alternateTurn(sides: TeamMembers[], turn: number): string {
  const { members } = sides[turn % 2];
  return members[Math.floor(turn / 2) % members.length];
}

/** The whole team wins or loses. null: a draw. */
export function judgeTeamWin(teams: TeamMap, players: string[], win: Team | null): { winners: string[]; losers: string[] } {
  if (!win) return { winners: [], losers: [] };
  return { winners: players.filter((id) => teams[id] === win), losers: players.filter((id) => teams[id] !== win) };
}

/** The team with the higher number, or null when they are level. */
export function higherTeam(a: number, b: number): Team | null {
  return a === b ? null : a > b ? "A" : "B";
}

// ---------------- 数字タッチ ----------------

export const NUMTOUCH_TEAM_LIMIT_MS = 90_000;
/** After a wrong number nobody in the team can touch for this long. */
export const NUMTOUCH_LOCK_MS = 1_000;

/** Every number belongs to one member. `numbers` is already shuffled. */
export function dealNumbers(numbers: number[], sides: TeamMembers[]): NumTouchTeam[] {
  return sides.map(({ team, members }) => {
    const hands: Record<string, number[]> = Object.fromEntries(members.map((id) => [id, []]));
    numbers.forEach((n, i) => hands[members[i % members.length]].push(n));
    return { team, members, hands, next: 1, misses: 0, lockedUntil: 0, doneAt: null };
  });
}

/** Who has the number this team needs now. null once it has finished. */
export function numberHolder(t: NumTouchTeam): string | null {
  return t.members.find((id) => t.hands[id].includes(t.next)) ?? null;
}

/** One touch. Touches during a lock and on finished numbers do nothing. */
export function touchNumber(t: NumTouchTeam, id: string, value: number, count: number, now: number) {
  if (t.doneAt !== null || now < t.lockedUntil || !t.hands[id]?.includes(value) || value < t.next) return;
  if (value !== t.next) {
    t.misses++;
    t.lockedUntil = now + NUMTOUCH_LOCK_MS;
    return;
  }
  t.next++;
  if (t.next > count) t.doneAt = now;
}

/** Someone's phone has dropped out: the numbers they still have go to the teammates who are here. */
export function passNumbersOn(t: NumTouchTeam, away: string, here: string[]) {
  const left = t.hands[away].filter((n) => n >= t.next);
  t.hands[away] = t.hands[away].filter((n) => n < t.next);
  left.forEach((n, i) => t.hands[here[i % here.length]].push(n));
}

/** First to finish wins; at the time limit, the team that got further. */
export function numTouchWinner(sides: NumTouchTeam[]): Team | null {
  const next = (team: Team) => sides.find((t) => t.team === team)!.next;
  return higherTeam(next("A"), next("B"));
}
