// Logic for ハイ＆ロー, くじ引き, ジャンケン大会 and インディアンポーカー.

import type { ChickenState, Hand, HiloState, JankenConfig, JankenState, KujiCard, KujiConfig, KujiState, PokerState } from "./types";

type Rand = () => number;

function shuffle<T>(items: readonly T[], rand: Rand): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Players knocked out in the earliest round (the first to drop). */
function firstOut(outRound: Record<string, number>): string[] {
  const rounds = Object.values(outRound);
  if (rounds.length === 0) return [];
  const first = Math.min(...rounds);
  return Object.keys(outRound).filter((id) => outRound[id] === first);
}

// ---------------- ハイ＆ロー ----------------

export const HILO_MIN = 2;
export const HILO_MAX_ROUNDS = 10;
export const HILO_SECONDS = 15;

/** A shuffled deck of 1〜13, four of each (like playing cards). */
export function startHilo(players: string[], now: number, rand: Rand): HiloState {
  const deck = shuffle(
    Array.from({ length: 52 }, (_, i) => (i % 13) + 1),
    rand,
  );
  // Start from a middle-ish card so the first guess isn't obvious.
  let first = deck.findIndex((n) => n >= 4 && n <= 10);
  if (first < 0) first = 0;
  const [current] = deck.splice(first, 1);
  return {
    current,
    deck,
    round: 1,
    alive: [...players],
    guesses: {},
    stage: "guess",
    endsAt: now + HILO_SECONDS * 1000,
    history: [],
    outRound: {},
  };
}

/** Draws the next card. Wrong guesses (and no guess) are out; a tie keeps everyone; if everyone is wrong, nobody is out. */
export function resolveHilo(h: HiloState) {
  const from = h.current;
  const to = h.deck.shift() ?? from;
  const right = to > from ? "high" : "low";
  let out = to === from ? [] : h.alive.filter((id) => h.guesses[id] !== right);
  if (out.length === h.alive.length) out = [];
  for (const id of out) h.outRound[id] = h.round;
  h.history.push({ from, to, guesses: { ...h.guesses }, out });
  h.alive = h.alive.filter((id) => !out.includes(id));
  h.current = to;
  h.stage = "reveal";
}

export function hiloOver(h: HiloState): boolean {
  return h.alive.length <= 1 || h.round >= HILO_MAX_ROUNDS || h.deck.length === 0;
}

export function nextHiloRound(h: HiloState, now: number) {
  h.round++;
  h.guesses = {};
  h.stage = "guess";
  h.endsAt = now + HILO_SECONDS * 1000;
}

/** Survivors win; those who dropped first lose. Nobody wins or loses if nobody dropped. */
export function judgeHilo(h: HiloState) {
  const losers = firstOut(h.outRound);
  if (losers.length === 0) return { winners: [], losers: [] };
  return { winners: [...h.alive], losers };
}

// ---------------- くじ引き ----------------

export const KUJI_MIN = 2;

/** Hits and misses that fit the number of players (at least one card that is not セーフ). */
export function fitKuji(config: KujiConfig, players: number): KujiConfig {
  const clamp = (n: unknown) => Math.max(0, Math.min(players, Math.round(Number(n)) || 0));
  const hits = clamp(config.hits);
  const misses = Math.min(clamp(config.misses), players - hits);
  if (hits + misses === 0) return { hits: 0, misses: Math.min(1, players) };
  return { hits, misses };
}

export function startKuji(config: KujiConfig, players: string[], rand: Rand): KujiState {
  const c = fitKuji(config, players.length);
  const kinds: KujiCard[] = [
    ...Array<KujiCard>(c.hits).fill("hit"),
    ...Array<KujiCard>(c.misses).fill("miss"),
    ...Array<KujiCard>(players.length - c.hits - c.misses).fill("safe"),
  ];
  const deck = shuffle(kinds, rand);
  return { config: c, cards: Object.fromEntries(players.map((id, i) => [id, deck[i]])), opened: [] };
}

export function judgeKuji(k: KujiState) {
  const ids = Object.keys(k.cards);
  return { winners: ids.filter((id) => k.cards[id] === "hit"), losers: ids.filter((id) => k.cards[id] === "miss") };
}

// ---------------- ジャンケン大会 ----------------

export const JANKEN_MIN = 2;
export const JANKEN_SECONDS = 10;
export const HANDS: Hand[] = ["rock", "scissors", "paper"];
const BEATS: Record<Hand, Hand> = { rock: "scissors", scissors: "paper", paper: "rock" };

export function startJanken(config: JankenConfig, players: string[], now: number): JankenState {
  const rule = config.rule === "lose" || config.rule === "rank" ? config.rule : "win";
  return {
    config: { rule },
    alive: [...players],
    hands: {},
    stage: "pick",
    round: 1,
    endsAt: now + JANKEN_SECONDS * 1000,
    history: [],
    outRound: {},
    ...(rule === "rank" ? { groups: [[...players]] } : {}),
  };
}

/** Which hands win: only when exactly two kinds are out. Returns [] for あいこ (one kind or all three). */
export function winningHands(hands: Hand[]): Hand[] {
  const present = HANDS.filter((h) => hands.includes(h));
  if (present.length !== 2) return [];
  return present.filter((h) => present.includes(BEATS[h]));
}

/**
 * Missing hands are picked at random. あいこ: everyone plays again.
 * 勝ち残り keeps the winners, 負け残り keeps the losers.
 * 順位決め: the group splits into winners (higher places) and losers (lower places).
 */
export function resolveJanken(j: JankenState, rand: Rand) {
  for (const id of j.alive) if (!j.hands[id]) j.hands[id] = HANDS[Math.floor(rand() * 3)];
  const win = winningHands(j.alive.map((id) => j.hands[id]));
  const winners = j.alive.filter((id) => win.includes(j.hands[id]));
  const losers = j.alive.filter((id) => win.length > 0 && !winners.includes(id));
  if (j.config.rule === "rank") {
    j.history.push({ hands: { ...j.hands }, out: losers });
    if (losers.length && j.groups) {
      const i = j.groups.findIndex((gr) => gr.includes(j.alive[0]));
      j.groups.splice(i, 1, winners, losers);
    }
  } else {
    const keep = win.length === 0 ? j.alive : j.config.rule === "win" ? winners : losers;
    const out = j.alive.filter((id) => !keep.includes(id));
    for (const id of out) j.outRound[id] = j.round;
    j.history.push({ hands: { ...j.hands }, out });
    j.alive = keep;
  }
  j.stage = "reveal";
}

/** 順位決め: the highest group that still has more than one person plays next. */
function nextGroup(j: JankenState): string[] | null {
  return j.groups?.find((gr) => gr.length > 1) ?? null;
}

export function jankenDone(j: JankenState): boolean {
  return j.config.rule === "rank" ? nextGroup(j) === null : j.alive.length <= 1;
}

export function nextJankenRound(j: JankenState, now: number) {
  if (j.config.rule === "rank") j.alive = [...(nextGroup(j) ?? [])];
  j.round++;
  j.hands = {};
  j.stage = "pick";
  j.endsAt = now + JANKEN_SECONDS * 1000;
}

/**
 * 勝ち残り: the last one wins and the first out lose. 負け残り: the last one loses and the first out win.
 * 順位決め: 1位 wins and the last place loses.
 */
export function judgeJanken(j: JankenState) {
  if (j.config.rule === "rank") {
    const g = j.groups ?? [];
    return { winners: [...(g[0] ?? [])], losers: g.length > 1 ? [...g[g.length - 1]] : [] };
  }
  const first = firstOut(j.outRound);
  return j.config.rule === "win" ? { winners: [...j.alive], losers: first } : { winners: first, losers: [...j.alive] };
}

// ---------------- インディアンポーカー ----------------

export const POKER_MIN = 2;

/** Everyone gets a different number from 1〜13. */
export function startPoker(players: string[], rand: Rand): PokerState {
  const nums = shuffle(
    Array.from({ length: 13 }, (_, i) => i + 1),
    rand,
  );
  return { cards: Object.fromEntries(players.map((id, i) => [id, nums[i]])), choices: {} };
}

/**
 * 2人以上が勝負: 勝負した中で一番大きい人の勝ち、一番小さい人の負け。
 * 1人だけ勝負: その人の勝ち、降りた中で一番小さい人の負け。
 * 全員降りた: 一番小さい人の負け。
 */
export function judgePoker(p: PokerState, players: string[]) {
  const fight = players.filter((id) => p.choices[id] === "fight");
  const fold = players.filter((id) => p.choices[id] !== "fight");
  const lowest = (ids: string[]) => (ids.length ? [ids.reduce((a, b) => (p.cards[a] <= p.cards[b] ? a : b))] : []);
  const highest = (ids: string[]) => (ids.length ? [ids.reduce((a, b) => (p.cards[a] >= p.cards[b] ? a : b))] : []);
  if (fight.length >= 2) return { winners: highest(fight), losers: lowest(fight) };
  if (fight.length === 1) return { winners: fight, losers: lowest(fold) };
  return { winners: [], losers: lowest(players) };
}

// ---------------- チキンレース ----------------

export const CHICKEN_MIN = 2;
export const CHICKEN_COUNTDOWN_MS = 3000;
/** The hidden limit comes somewhere between these times after the start. */
export const CHICKEN_LIMIT_MIN_MS = 4000;
export const CHICKEN_LIMIT_MAX_MS = 20000;

/** The number shown after `ms` of climbing: slow at first, then faster (5秒で45, 10秒で140, 20秒で480). */
export function chickenValue(ms: number): number {
  const t = Math.max(0, ms) / 1000;
  return Math.floor(t * (t + 4));
}

export function startChicken(now: number, rand: Rand): ChickenState {
  const startsAt = now + CHICKEN_COUNTDOWN_MS;
  const limitMs = CHICKEN_LIMIT_MIN_MS + Math.floor(rand() * (CHICKEN_LIMIT_MAX_MS - CHICKEN_LIMIT_MIN_MS));
  return { startsAt, bustAt: startsAt + limitMs, stops: {} };
}

/** Stopped in time: the biggest number wins. Anyone still going at the limit is out; if nobody is out, the smallest number loses. */
export function judgeChicken(c: ChickenState, players: string[]) {
  const limit = c.bustAt - c.startsAt;
  const safe = players.filter((id) => c.stops[id] !== undefined && c.stops[id] < limit);
  const out = players.filter((id) => !safe.includes(id));
  const val = (id: string) => chickenValue(c.stops[id]);
  const best = safe.length ? Math.max(...safe.map(val)) : -1;
  const winners = safe.filter((id) => val(id) === best);
  if (out.length) return { winners, losers: out };
  const worst = Math.min(...safe.map(val));
  const losers = safe.filter((id) => val(id) === worst);
  return losers.length === safe.length ? { winners: [], losers: [] } : { winners, losers };
}
