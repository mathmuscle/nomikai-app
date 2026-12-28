// ひとこと演技当て: one person says a few set words with a feeling only they know. The others pick it from six.

import { freshFirst, type Seen } from "./fresh";
import { HITOKOTO_FEELINGS, HITOKOTO_PHRASES } from "./hitokotoTopics";
import type { HitokotoConfig, HitokotoTopic, HitokotoState } from "./types";

type Rand = () => number;

export const HITOKOTO_MIN = 3;
export const HITOKOTO_ROUND_CHOICES = [1, 2, 3];
/** Feelings to choose from. Two of them come from the same group. */
export const HITOKOTO_FEELING_COUNT = 6;

/** With few people it is over at once, so everyone acts twice. */
export function hitokotoRoundsFor(players: number): number {
  return players <= 4 ? 2 : 1;
}

function shuffle<T>(items: readonly T[], rand: Rand): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Six feelings, one group giving two. Nothing in `used` comes again until its group has run out. */
function pickFeelings(used: Set<string>, rand: Rand): string[] {
  const groups = shuffle(HITOKOTO_FEELINGS, rand).slice(0, HITOKOTO_FEELING_COUNT - 1);
  const picked = groups.flatMap((g, i) => {
    const count = i === 0 ? 2 : 1;
    if (g.filter((f) => !used.has(f)).length < count) g.forEach((f) => used.delete(f));
    return shuffle(g.filter((f) => !used.has(f)), rand).slice(0, count);
  });
  picked.forEach((f) => used.add(f));
  return shuffle(picked, rand);
}

export function startHitokoto(config: HitokotoConfig, order: string[], rand: Rand, seen?: Seen): HitokotoState {
  const phrases = freshFirst(HITOKOTO_PHRASES, rand, seen);
  const used = new Set<string>();
  return {
    config,
    order: [...order],
    topics: Array.from({ length: config.rounds * order.length }, (_, i): HitokotoTopic => {
      const feelings = pickFeelings(used, rand);
      return { phrase: phrases[i], feelings, answer: Math.floor(rand() * feelings.length) };
    }),
    turn: 0,
    votes: {},
    revealed: false,
    scores: Object.fromEntries(order.map((id) => [id, 0])),
    history: [],
  };
}

export function hitokotoActor(h: HitokotoState): string {
  return h.order[h.turn % h.order.length];
}

export function hitokotoTopic(h: HitokotoState): HitokotoTopic {
  return h.topics[h.turn];
}

export function hitokotoLast(h: HitokotoState): boolean {
  return h.turn + 1 >= h.order.length * h.config.rounds;
}

/** Who still has to choose. */
export function hitokotoWaiting(h: HitokotoState): string[] {
  const actor = hitokotoActor(h);
  return h.order.filter((id) => id !== actor && h.votes[id] === undefined);
}

export function voteHitokoto(h: HitokotoState, id: string, choice: number) {
  h.votes[id] = choice;
  if (hitokotoWaiting(h).length === 0) revealHitokoto(h);
}

/** A point for everyone who got it, and as many for the one who acted. */
export function revealHitokoto(h: HitokotoState) {
  const { phrase, feelings, answer } = hitokotoTopic(h);
  const actor = hitokotoActor(h);
  const right = h.order.filter((id) => h.votes[id] === answer);
  for (const id of right) h.scores[id]++;
  h.scores[actor] += right.length;
  h.revealed = true;
  h.history.push({ actor, phrase, feeling: feelings[answer], right });
}

/** On to the next person. False when everyone has had their turns. */
export function nextHitokoto(h: HitokotoState): boolean {
  if (hitokotoLast(h)) return false;
  h.turn++;
  h.votes = {};
  h.revealed = false;
  return true;
}

/** While playing: the feeling is for the actor only, choices stay hidden until the reveal, and nothing shows of later turns. */
export function viewHitokoto(h: HitokotoState, viewerId: string | null): HitokotoState {
  const known = h.revealed || hitokotoActor(h) === viewerId;
  return {
    ...h,
    topics: h.topics.slice(0, h.turn + 1).map((t, i) => (i < h.turn || known ? t : { ...t, answer: -1 })),
    votes: h.revealed ? h.votes : Object.fromEntries(Object.entries(h.votes).map(([id, v]) => [id, id === viewerId ? v : -1])),
  };
}
