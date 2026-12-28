// これ誰の話？: everyone answers a topic in a few words, then the answers come up one by one without a name.

import { freshFirst, type Seen } from "./fresh";
import { DARENO_TOPICS } from "./talkTopics";
import type { DarenoConfig, DarenoItem, DarenoState } from "./types";

type Rand = () => number;

export const DARENO_MIN = 3;
export const DARENO_ROUND_CHOICES = [1, 2, 3];
export const DARENO_ANSWER_MAX = 20;

/** With few people one topic is over at once, so it starts with two. */
export function darenoRoundsFor(players: number): number {
  return players <= 5 ? 2 : 1;
}

function shuffle<T>(items: readonly T[], rand: Rand): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function startDareno(config: DarenoConfig, players: string[], rand: Rand, seen?: Seen): DarenoState {
  return {
    config,
    // One for every round, and one more in case it is swapped.
    topics: freshFirst(DARENO_TOPICS, rand, seen).slice(0, config.rounds * 2),
    at: 0,
    round: 0,
    swapped: false,
    stage: "write",
    answers: {},
    editing: [],
    items: [],
    index: 0,
    left: [],
    picks: {},
    revealed: false,
    scores: Object.fromEntries(players.map((id) => [id, 0])),
    history: [],
  };
}

export function cleanDareno(text: unknown): string {
  return [...String(text ?? "").replace(/\s+/g, " ").trim()].slice(0, DARENO_ANSWER_MAX).join("");
}

/** Two answers that read the same are one answer by two people. */
const sameKey = (text: string) => text.normalize("NFKC").toLowerCase().replace(/[\s。、.!！?？]/g, "");

const playersOf = (d: DarenoState) => Object.keys(d.scores);

/** Another topic for everyone, once a round and only before anybody has answered. */
export function swapDareno(d: DarenoState) {
  if (d.swapped || Object.keys(d.answers).length > 0) return;
  d.swapped = true;
  d.at++;
}

/** Closes the writing and brings up the first answer. False when nobody answered. */
export function openDareno(d: DarenoState, rand: Rand): boolean {
  const items = new Map<string, DarenoItem>();
  for (const id of playersOf(d)) {
    const text = d.answers[id];
    if (!text) continue;
    const key = sameKey(text) || text;
    const same = items.get(key);
    if (same) same.authors.push(id);
    else items.set(key, { text, authors: [id] });
  }
  if (items.size === 0) return false;
  d.items = shuffle([...items.values()], rand);
  d.stage = "guess";
  d.editing = [];
  showItem(d, 0);
  return true;
}

function showItem(d: DarenoState, index: number) {
  d.index = index;
  d.picks = {};
  d.revealed = false;
  const writers = d.items.slice(index).flatMap((i) => i.authors);
  // In joining order: the order of the answers would give them away.
  d.left = playersOf(d).filter((id) => writers.includes(id));
  // Only one is left, so everybody knows: no guessing and no points.
  if (index === d.items.length - 1) {
    d.revealed = true;
    d.history.push({ topic: d.topics[d.at], text: d.items[index].text, authors: d.items[index].authors, right: null });
  }
}

/** Who still has to choose. The writer pretends to, so that nobody can tell who isn't tapping. */
export function darenoWaiting(d: DarenoState): string[] {
  const done = d.stage === "write" ? (id: string) => !!d.answers[id] && !d.editing.includes(id) : (id: string) => d.picks[id] !== undefined;
  return d.revealed ? [] : playersOf(d).filter((id) => !done(id));
}

export function pickDareno(d: DarenoState, id: string, who: string) {
  d.picks[id] = who;
  if (darenoWaiting(d).length === 0) revealDareno(d);
}

/** A point for everyone who got it. When people guessed and nobody did, the writers get the point. */
export function revealDareno(d: DarenoState) {
  const { text, authors } = d.items[d.index];
  const guessers = playersOf(d).filter((id) => !authors.includes(id) && d.picks[id] !== undefined);
  const right = guessers.filter((id) => authors.includes(d.picks[id]));
  for (const id of right) d.scores[id]++;
  if (guessers.length > 0 && right.length === 0) for (const id of authors) d.scores[id]++;
  d.revealed = true;
  d.history.push({ topic: d.topics[d.at], text, authors, right });
}

export function darenoLast(d: DarenoState): boolean {
  return d.round + 1 >= d.config.rounds && (d.stage === "write" || d.index + 1 >= d.items.length);
}

/** The next answer, or the next topic. False when all are done. */
export function nextDareno(d: DarenoState): boolean {
  if (d.stage === "guess" && d.index + 1 < d.items.length) {
    showItem(d, d.index + 1);
    return true;
  }
  if (d.round + 1 >= d.config.rounds) return false;
  d.round++;
  d.at++;
  d.swapped = false;
  d.stage = "write";
  d.answers = {};
  d.editing = [];
  d.items = [];
  d.index = 0;
  d.left = [];
  d.picks = {};
  d.revealed = false;
  return true;
}

/** While playing: nobody's phone gets what it may not know: who wrote what, the answers to come, and what others chose. */
export function viewDareno(d: DarenoState, viewerId: string | null): DarenoState {
  const own = (id: string) => id === viewerId;
  return {
    ...d,
    topics: d.topics.slice(0, d.at + 1),
    answers: Object.fromEntries(Object.entries(d.answers).map(([id, a]) => [id, own(id) ? a : ""])),
    items: d.items.map((item, i) => {
      if (i < d.index || (i === d.index && d.revealed)) return item;
      return i === d.index ? { text: item.text, authors: item.authors.filter(own) } : { text: "", authors: [] };
    }),
    picks: d.revealed ? d.picks : Object.fromEntries(Object.entries(d.picks).map(([id, v]) => [id, own(id) ? v : ""])),
  };
}
