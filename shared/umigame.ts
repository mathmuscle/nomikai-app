// ウミガメの島: a turtle race around an island. Turtles ride on each other, and only the top one gets the eggs.

import type { UmigameConfig, UmigameState } from "./types";

type Rand = () => number;

export const UMIGAME_MIN = 2;
export const UMIGAME_MAX = 7;
/** Spaces 1〜21 go round the island; 0 is the raft where everyone starts. */
export const UMIGAME_SPACES = 21;
export const RAFT = 0;
/** A total over this fails. */
export const UMIGAME_LIMIT = 7;
export const UMIGAME_DICE = 3;
/** The last nest. Whoever takes it ends the game. */
export const LAST_NEST = 7;

function shuffle<T>(items: readonly T[], rand: Rand): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Egg cards before the last nest: 20 in the full game, about one each in the short one. */
export function eggCards(length: UmigameConfig["length"], players: number): number {
  return length === "full" ? 20 : Math.max(4, players);
}

/** Turtles each player races: two with 2〜3 players, otherwise one. */
export function turtlesEach(players: number): number {
  return players <= 3 ? 2 : 1;
}

export function startUmigame(config: UmigameConfig, players: string[], rand: Rand): UmigameState {
  const order = shuffle(players, rand);
  const turtles = order.flatMap((owner, i) => Array.from({ length: turtlesEach(players.length) }, (_, k) => ({ id: `${i}-${k}`, owner })));
  const cards = shuffle(Array.from({ length: 24 }, (_, i) => 1 + (i % 6)), rand);
  const u: UmigameState = {
    config,
    order,
    turn: 0,
    turtles,
    board: Array.from({ length: UMIGAME_SPACES + 1 }, (_, i) => (i === RAFT ? turtles.map((t) => t.id) : [])),
    todo: [],
    active: null,
    dice: [],
    deck: [...cards.slice(0, eggCards(config.length, players.length)), LAST_NEST],
    eggs: Object.fromEntries(players.map((id) => [id, []])),
    step: 0,
    moves: 0,
    last: null,
  };
  if (order.length > 0) beginTurn(u);
  return u;
}

export function umigameTurn(u: UmigameState): string {
  return u.order[u.turn % u.order.length];
}

export function umigameOver(u: UmigameState): boolean {
  return u.deck.length === 0;
}

export function ownerOf(u: UmigameState, turtle: string): string {
  return u.turtles.find((t) => t.id === turtle)!.owner;
}

export function spaceOf(board: string[][], turtle: string): number {
  return board.findIndex((stack) => stack.includes(turtle));
}

/** The turtle and everyone riding on it, bottom first. Nobody rides on the raft. */
export function carriedBy(board: string[][], turtle: string): string[] {
  const space = spaceOf(board, turtle);
  return space === RAFT ? [turtle] : board[space].slice(board[space].indexOf(turtle));
}

/** Who acts now: the player whose turn it is, but once the first die is out the top turtle's owner decides. */
export function umigameActor(u: UmigameState): string {
  if (!u.active || u.dice.length === 0) return umigameTurn(u);
  return ownerOf(u, carriedBy(u.board, u.active).at(-1)!);
}

export function diceTotal(dice: number[]): number {
  return dice.reduce((a, b) => a + b, 0);
}

/** Where a turtle ends up, and whether it reaches or passes space 21 on the way. */
export function destination(from: number, steps: number): { to: number; laid: boolean } {
  const n = (from % UMIGAME_SPACES) + steps;
  return { to: n > UMIGAME_SPACES ? n - UMIGAME_SPACES : n, laid: n >= UMIGAME_SPACES };
}

function beginTurn(u: UmigameState) {
  const me = umigameTurn(u);
  u.todo = u.turtles.filter((t) => t.owner === me).map((t) => t.id);
  chooseNext(u);
}

/** With one turtle left (or all of them on the raft, where they're the same) there is nothing to choose. */
function chooseNext(u: UmigameState) {
  u.dice = [];
  u.active = u.todo.length === 1 || u.todo.every((t) => spaceOf(u.board, t) === RAFT) ? u.todo[0] : null;
}

export function pickTurtle(u: UmigameState, turtle: string): boolean {
  if (u.active || !u.todo.includes(turtle)) return false;
  u.active = turtle;
  u.step++;
  return true;
}

/** Rolls one more die. A failure, a total of 7 or the third die ends the roll by itself. */
export function rollUmigame(u: UmigameState, rand: Rand) {
  u.dice.push(1 + Math.floor(rand() * 6));
  u.step++;
  if (u.dice.length === UMIGAME_DICE || diceTotal(u.dice) >= UMIGAME_LIMIT) moveUmigame(u);
}

/** Stops rolling and moves total × number of dice (or back to the raft after a failure). */
export function moveUmigame(u: UmigameState) {
  const turtle = u.active!;
  const from = spaceOf(u.board, turtle);
  const carried = carriedBy(u.board, turtle);
  const bust = diceTotal(u.dice) > UMIGAME_LIMIT;
  const steps = bust ? 0 : diceTotal(u.dice) * u.dice.length;
  const { to, laid } = bust ? { to: RAFT, laid: false } : destination(from, steps);
  u.board[from] = u.board[from].filter((t) => !carried.includes(t));
  u.board[to].push(...carried);
  let egg: { owner: string; value: number } | null = null;
  if (laid) {
    egg = { owner: ownerOf(u, carried.at(-1)!), value: u.deck.shift()! };
    u.eggs[egg.owner].push(egg.value);
  }
  u.moves++;
  u.step++;
  u.last = { player: umigameTurn(u), carried, from, to, steps, dice: u.dice, bust, egg };
  u.todo = u.todo.filter((t) => t !== turtle);
  if (umigameOver(u)) {
    u.active = null;
    u.dice = [];
    u.todo = [];
  } else if (u.todo.length > 0) {
    chooseNext(u);
  } else {
    u.turn++;
    beginTurn(u);
  }
}

/** Plays one safe step for someone whose phone went quiet. */
export function autoUmigame(u: UmigameState, rand: Rand) {
  if (!u.active) pickTurtle(u, u.todo[0]);
  else if (u.dice.length === 0) rollUmigame(u, rand);
  else moveUmigame(u);
}

export function eggTotal(eggs: number[] | undefined): number {
  return diceTotal(eggs ?? []);
}

/** Players from most to fewest eggs. With equal eggs, more cards (not counting the last nest) ranks higher. */
export function rankUmigame(u: UmigameState, players: string[]): { id: string; rank: number }[] {
  const score = (id: string) => eggTotal(u.eggs[id]) * 100 + (u.eggs[id] ?? []).filter((v) => v !== LAST_NEST).length;
  return players
    .map((id) => ({ id, rank: 1 + players.filter((other) => score(other) > score(id)).length }))
    .sort((a, b) => a.rank - b.rank);
}

/** Most eggs wins, fewest loses (ties included). Everyone level: no winner or loser. */
export function judgeUmigame(u: UmigameState, players: string[]) {
  const ranked = rankUmigame(u, players);
  const worst = Math.max(...ranked.map((r) => r.rank));
  if (worst === 1) return { winners: [], losers: [] };
  return { winners: ranked.filter((r) => r.rank === 1).map((r) => r.id), losers: ranked.filter((r) => r.rank === worst).map((r) => r.id) };
}
