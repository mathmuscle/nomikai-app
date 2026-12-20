import type { GameResult, Player, Team, TeamResultRow, TimingConfig, TimingRecord, TimingResultRow } from "./types";

export const TARGET_MIN = 1;
export const TARGET_MAX = 30;

/** Picks the target seconds for a round. `rand` returns [0, 1). */
export function resolveTarget(config: TimingConfig, rand: () => number = Math.random): number {
  if (config.target >= TARGET_MIN && config.target <= TARGET_MAX) return Math.round(config.target);
  return TARGET_MIN + Math.floor(rand() * (TARGET_MAX - TARGET_MIN + 1));
}

/** Largest allowed loser count for this many participants (at least one person must not lose). */
export function maxLosers(participantCount: number): number {
  return Math.max(1, participantCount - 1);
}

/**
 * Ranks the participants by how close they stopped to the target.
 * Players without a record rank last.
 */
export function rankTiming(
  participants: string[],
  records: Record<string, TimingRecord>,
  targetSec: number,
): TimingResultRow[] {
  const targetMs = targetSec * 1000;
  const rows = participants.map((playerId) => {
    const rec = records[playerId];
    const elapsedMs = rec ? rec.elapsedMs : null;
    const diffMs = elapsedMs === null ? null : Math.abs(elapsedMs - targetMs);
    return { playerId, elapsedMs, diffMs, rank: 0 };
  });
  rows.sort((a, b) => {
    if (a.diffMs === null && b.diffMs === null) return 0;
    if (a.diffMs === null) return 1;
    if (b.diffMs === null) return -1;
    return a.diffMs - b.diffMs;
  });
  let prev: number | null | undefined;
  rows.forEach((row, i) => {
    row.rank = i > 0 && row.diffMs === prev ? rows[i - 1].rank : i + 1;
    prev = row.diffMs;
  });
  return rows;
}

/** Computes winners and losers. Penalties are added by the caller. */
export function judgeTiming(
  config: TimingConfig,
  participants: string[],
  records: Record<string, TimingRecord>,
  targetSec: number,
  players: Player[],
): Omit<GameResult, "penalties"> {
  const rows = rankTiming(participants, records, targetSec);
  if (rows.length === 0) return { rows, winners: [], losers: [] };

  if (config.mode === "team") {
    const teamOf = new Map(players.map((p) => [p.id, p.team]));
    const teams: TeamResultRow[] = (["A", "B"] as Team[]).map((team) => {
      const diffs = rows.filter((r) => teamOf.get(r.playerId) === team);
      const recorded = diffs.filter((r) => r.diffMs !== null).map((r) => r.diffMs as number);
      const avgDiffMs = recorded.length ? recorded.reduce((s, d) => s + d, 0) / recorded.length : null;
      return { team, avgDiffMs };
    });
    const [a, b] = teams;
    const score = (t: TeamResultRow) => (t.avgDiffMs === null ? Infinity : t.avgDiffMs);
    if (score(a) === score(b)) return { rows, teams, winners: [], losers: [] };
    const winTeam = score(a) < score(b) ? "A" : "B";
    const members = (team: Team) => rows.filter((r) => teamOf.get(r.playerId) === team).map((r) => r.playerId);
    return {
      rows,
      teams,
      winners: members(winTeam),
      losers: members(winTeam === "A" ? "B" : "A"),
    };
  }

  const loserCount = Math.min(Math.max(1, config.loserCount), maxLosers(rows.length));
  const losers = rows.length < 2 ? [] : rows.slice(rows.length - loserCount).map((r) => r.playerId);
  const best = rows[0].diffMs;
  const winners =
    best === null
      ? []
      : rows.filter((r) => r.diffMs === best && !losers.includes(r.playerId)).map((r) => r.playerId);
  return { rows, winners, losers };
}
