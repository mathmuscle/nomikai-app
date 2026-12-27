// あの人はどっち？: one person secretly answers an either-or question, the others guess what they chose.

import { DOTCHI_QUESTIONS } from "./talkTopics";
import type { DotchiConfig, DotchiState } from "./types";

type Rand = () => number;

export const DOTCHI_MIN = 2;
export const DOTCHI_ROUND_CHOICES = [1, 2, 3];

/** With few people one round is over at once, so it starts with more. */
export function dotchiRoundsFor(players: number): number {
  return players <= 3 ? 3 : players <= 5 ? 2 : 1;
}

export function startDotchi(config: DotchiConfig, order: string[], rand: Rand): DotchiState {
  const deck = DOTCHI_QUESTIONS.map(([q, a, b]) => ({ q, choices: [a, b] as [string, string] }));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return {
    config,
    order: [...order],
    // One for every turn, and one more in case it is swapped.
    questions: deck.slice(0, order.length * config.rounds * 2),
    at: 0,
    turn: 0,
    swapped: false,
    picks: {},
    revealed: false,
    scores: Object.fromEntries(order.map((id) => [id, 0])),
    history: [],
  };
}

/** The person the question is about. */
export function dotchiStar(d: DotchiState): string {
  return d.order[d.turn % d.order.length];
}

export function dotchiLast(d: DotchiState): boolean {
  return d.turn + 1 >= d.order.length * d.config.rounds;
}

/** Who still has to choose, the star included. */
export function dotchiWaiting(d: DotchiState): string[] {
  return d.order.filter((id) => d.picks[id] === undefined);
}

export function pickDotchi(d: DotchiState, id: string, choice: number) {
  d.picks[id] = choice;
  if (dotchiWaiting(d).length === 0) revealDotchi(d);
}

/** Another question for the star, once a turn. Guesses about the old one are dropped. */
export function swapDotchi(d: DotchiState) {
  if (d.swapped) return;
  d.swapped = true;
  d.at++;
  d.picks = {};
}

/** Needs the star's answer. A point for everyone who guessed it. */
export function revealDotchi(d: DotchiState) {
  const star = dotchiStar(d);
  const answer = d.picks[star];
  const right = d.order.filter((id) => id !== star && d.picks[id] === answer);
  for (const id of right) d.scores[id]++;
  d.revealed = true;
  const { q, choices } = d.questions[d.at];
  d.history.push({ star, q, answer: choices[answer], right });
}

/** On to the next person. False when everyone has had their turns. */
export function nextDotchi(d: DotchiState): boolean {
  if (dotchiLast(d)) return false;
  d.turn++;
  d.at++;
  d.swapped = false;
  d.picks = {};
  d.revealed = false;
  return true;
}

/** While playing: what others chose is -1 until the reveal, and the questions to come are left out. */
export function viewDotchi(d: DotchiState, viewerId: string | null): DotchiState {
  return {
    ...d,
    questions: d.questions.slice(0, d.at + 1),
    picks: d.revealed ? d.picks : Object.fromEntries(Object.entries(d.picks).map(([id, v]) => [id, id === viewerId ? v : -1])),
  };
}
