// 1文字チェンジ: change one letter at a time, always by way of real words, until the goal is reached.
// 個人戦: everyone solves the same puzzle at once. チーム戦: a longer puzzle, with the letters shared out among the team.

import { freshFirst, type Seen } from "./fresh";
import { LADDER_SOLO, LADDER_TEAM, LADDER_WORDS, type LadderEntry } from "./ladderWords";
import { judgeTeamWin, higherTeam, splitTeams, TEAMS } from "./teamplay";
import type { TeamMap } from "./shinken";
import type { LadderPuzzle, LadderState, Team } from "./types";

type Rand = () => number;

export const LADDER_MIN = 2;
export const LADDER_QUESTION_CHOICES = [3, 5];
export const LADDER_LEAD_MS = 3_000;
export const LADDER_SOLO_MS = 60_000;
export const LADDER_TEAM_MS = 120_000;
/** A word on the way shows up for everyone after this part of the time. */
export const LADDER_HINT_AT = 0.5;

/** How an entry is named in the list of what a room has already had (seen.ts). */
export const ladderName = ([path]: LadderEntry): string => path;

function toPuzzle([path, letters]: LadderEntry): LadderPuzzle {
  const words = path.split(" ");
  return { start: words[0], goal: words[words.length - 1], path: words, letters: [...letters] };
}

export function startLadder(config: LadderState["config"], order: string[], teams: TeamMap | null, now: number, rand: Rand, seen?: Seen): LadderState {
  const list = config.mode === "team" ? LADDER_TEAM : LADDER_SOLO;
  const picked = freshFirst(list, rand, seen).slice(0, config.questions);
  // Fewer changes first.
  const puzzles = picked.map(toPuzzle).sort((a, b) => a.path.length - b.path.length);
  const l = {
    config,
    puzzles,
    index: 0,
    teams: teams && order.length ? splitTeams(order, teams).map((t) => ({ ...t, hands: {} })) : null,
    scores: Object.fromEntries((config.mode === "team" ? TEAMS : order).map((k) => [k, 0])),
  } as unknown as LadderState;
  ask(l, now);
  return l;
}

function ask(l: LadderState, now: number) {
  const { start, letters } = l.puzzles[l.index];
  const time = l.config.mode === "team" ? LADDER_TEAM_MS : LADDER_SOLO_MS;
  l.askAt = now + LADDER_LEAD_MS;
  l.hintAt = l.askAt + time * LADDER_HINT_AT;
  l.endsAt = l.askAt + time;
  l.hinted = false;
  l.revealed = false;
  l.trails = Object.fromEntries(Object.keys(l.scores).map((k) => [k, [start]]));
  l.misses = {};
  l.doneAt = {};
  // Each team member holds some of the letters. Whoever gets the first one moves on with every question,
  // so the same person isn't always the one with fewer.
  for (const t of l.teams ?? []) {
    t.hands = Object.fromEntries(t.members.map((id) => [id, []]));
    const n = Math.max(letters.length, t.members.length);
    for (let i = 0; i < n; i++) t.hands[t.members[(i + l.index) % t.members.length]].push(letters[i % letters.length]);
  }
}

/** Whose word this person changes: their own or their team's. */
export function ladderKey(l: LadderState, id: string): string | null {
  if (l.teams) return l.teams.find((t) => t.members.includes(id))?.team ?? null;
  return l.trails[id] ? id : null;
}

/** The letters this person can put in, with those of teammates whose phones have dropped out. */
export function ladderLetters(l: LadderState, id: string, online: (id: string) => boolean): string[] {
  const { letters } = l.puzzles[l.index];
  if (!l.teams) return letters;
  const t = l.teams.find((x) => x.members.includes(id));
  if (!t) return [];
  const mine = t.members.filter((m) => m === id || !online(m)).flatMap((m) => t.hands[m]);
  return letters.filter((c) => mine.includes(c));
}

export const ladderWord = (l: LadderState, key: string): string => l.trails[key][l.trails[key].length - 1];

export function putLetter(word: string, place: number, letter: string): string {
  return word.slice(0, place) + letter + word.slice(place + 1);
}

/** One change. `from` is the word the phone was showing: a teammate may have changed it in the meantime. */
export function changeLadder(l: LadderState, id: string, move: { from: string; place: number; letter: string }, now: number, online: (id: string) => boolean) {
  const key = ladderKey(l, id);
  if (!key || l.revealed || now < l.askAt || l.doneAt[key] !== undefined || ladderWord(l, key) !== move.from) return;
  if (![0, 1, 2].includes(move.place) || !ladderLetters(l, id, online).includes(move.letter)) return;
  const word = putLetter(move.from, move.place, move.letter);
  if (word === move.from) return;
  if (!LADDER_WORDS.has(word)) {
    l.misses[key] = { word, by: id, count: (l.misses[key]?.count ?? 0) + 1 };
    return;
  }
  // Coming back to a word takes back what was done since.
  const trail = l.trails[key];
  const back = trail.indexOf(word);
  l.trails[key] = back >= 0 ? trail.slice(0, back + 1) : [...trail, word];
  if (word === l.puzzles[l.index].goal) l.doneAt[key] = now - l.askAt;
}

export function undoLadder(l: LadderState, id: string, from: string) {
  const key = ladderKey(l, id);
  if (!key || l.revealed || l.doneAt[key] !== undefined || ladderWord(l, key) !== from || l.trails[key].length < 2) return;
  l.trails[key] = l.trails[key].slice(0, -1);
}

/** チーム戦 stops at the first team that gets there; 個人戦 when everyone has. */
export function ladderSettled(l: LadderState): boolean {
  const done = Object.keys(l.doneAt).length;
  return l.teams ? done > 0 : done === Object.keys(l.trails).length;
}

/**
 * One point fewer for each place, down to 1 for the last of all the players to get there. Fewer points than
 * places would leave most of a big group level at the bottom, and all of them would lose.
 */
export function ladderPoints(l: LadderState): Record<string, number> {
  const order = Object.entries(l.doneAt).sort((a, b) => a[1] - b[1]);
  const players = Object.keys(l.scores).length;
  return Object.fromEntries(order.map(([k], i) => [k, l.teams ? 1 : players - i]));
}

export function revealLadder(l: LadderState) {
  if (l.revealed) return;
  for (const [k, n] of Object.entries(ladderPoints(l))) l.scores[k] += n;
  l.revealed = true;
}

/** The timer: first the hint, then the answer. */
export function tickLadder(l: LadderState, now: number) {
  if (l.revealed) return;
  if (now >= l.endsAt) revealLadder(l);
  else if (now >= l.hintAt) l.hinted = true;
}

/** The last question, or one team can't be caught any more. */
export function ladderLast(l: LadderState): boolean {
  const left = l.config.questions - l.index - 1;
  return left <= 0 || (l.config.mode === "team" && Math.abs((l.scores.A ?? 0) - (l.scores.B ?? 0)) > left);
}

export function nextLadder(l: LadderState, now: number) {
  l.index++;
  ask(l, now);
}

export function ladderTeamMap(l: LadderState): Record<string, Team> {
  return Object.fromEntries((l.teams ?? []).flatMap((t) => t.members.map((id) => [id, t.team])));
}

export function judgeLadderTeams(l: LadderState, players: string[]) {
  return judgeTeamWin(ladderTeamMap(l) as TeamMap, players, higherTeam(l.scores.A, l.scores.B));
}

/** The word on the way that the hint gives away. */
export function ladderHint(p: LadderPuzzle): string {
  return p.path[Math.floor(p.path.length / 2)];
}

/** The next word on a shortest way to the goal, or null when these letters don't lead there from here. */
export function ladderStep(word: string, goal: string, letters: readonly string[]): string | null {
  const from = new Map([[word, ""]]);
  const queue = [word];
  for (const w of queue) {
    if (w === goal) {
      let at = w;
      while (from.get(at) && from.get(at) !== word) at = from.get(at)!;
      return at;
    }
    for (let i = 0; i < 3; i++)
      for (const c of letters) {
        const next = putLetter(w, i, c);
        if (from.has(next) || !LADDER_WORDS.has(next)) continue;
        from.set(next, w);
        queue.push(next);
      }
  }
  return null;
}

/** The way there and the puzzles still to come stay secret, and so do the words others have reached. Onlookers see those. */
export function viewLadder(l: LadderState, viewerId: string | null): LadderState {
  const hide = (p: LadderPuzzle, i: number): LadderPuzzle => {
    if (i < l.index || (i === l.index && l.revealed)) return p;
    if (i > l.index) return { start: "", goal: "", letters: [], path: [] };
    // Only the word for the hint, so the number of changes stays known.
    return { ...p, path: p.path.map((w) => (l.hinted && w === ladderHint(p) ? w : "")) };
  };
  const mine = viewerId === null ? null : ladderKey(l, viewerId);
  const own = <T,>(all: Record<string, T>, blank: (x: T) => T) => (l.revealed || !mine ? all : Object.fromEntries(Object.entries(all).map(([k, x]) => [k, k === mine ? x : blank(x)])));
  return {
    ...l,
    puzzles: l.puzzles.map(hide),
    trails: own(l.trails, (t) => t.map(() => "")),
    misses: own(l.misses, (m) => ({ ...m, word: "" })),
  };
}
