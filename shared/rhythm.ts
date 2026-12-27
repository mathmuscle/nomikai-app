// 手拍子リレー (clap) and まねっこリズム (echo).
//
// Phones differ in their clocks, their network and how late their touch screen and speaker are, so neither game
// compares when a tap reaches the server. Each phone stamps its own taps. 手拍子リレー also measures how late each person
// is on average while everyone claps along to the practice beat, and takes that away from every later tap.
// まねっこリズム looks only at the gaps between one person's taps, so when they start makes no difference.

import { judgeScores } from "./party2";
import type { ClapOut, ClapState, EchoState, Player } from "./types";

type Rand = () => number;

const median = (values: number[]): number => {
  const v = [...values].sort((a, b) => a - b);
  const mid = v.length >> 1;
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
};

function choose(value: unknown, choices: readonly number[], initial: number): number {
  return choices.includes(Number(value)) ? Number(value) : initial;
}

// ---------------- 手拍子リレー ----------------

export const CLAP_MIN = 2;
export const CLAP_PRACTICE_BEATS = 8;
export const CLAP_BEAT_MS = 600;
/** Time to read the screen before the practice beat. The phones also set their clocks in it. */
const PRACTICE_LEAD_MS = 4_500;
/** A phone sends its practice taps this long after the last beat. */
export const CLAP_PRACTICE_TAIL_MS = 400;
/** The room goes on without phones that sent nothing by then. */
const PRACTICE_WAIT_MS = 2_000;
/** The beats counted out before a run. */
export const CLAP_COUNT_IN = 4;
const RUN_LEAD_MS = 1_200;
const OUT_MS = 3_200;
/** How long a tap may take to reach the server before the turn counts as missed. */
const GRACE_MS = 800;
const MIN_BEAT_MS = 330;
/** One run never goes on longer than this; everyone left then wins together. */
export const CLAP_BEATS_MAX = 160;
/** Beats at the same speed before it gets faster. */
const SPEED_UP_EVERY = 8;
/** With this many people, waiting for a single survivor takes too long: the last three win together. */
export const CLAP_BIG = 7;
export const CLAP_BIG_WINNERS = 3;

/** `oneLoss`: the first one out ends it. Losing the connection is not a loss, so then it goes on. */
export function clapWon(c: Pick<ClapState, "order" | "alive" | "outs">, oneLoss = false): boolean {
  if (oneLoss && c.outs.some((o) => o.why !== "away")) return true;
  return c.alive.length <= (c.order.length >= CLAP_BIG ? CLAP_BIG_WINNERS : 1);
}

export interface ClapBeat {
  who: string;
  /** Server time. */
  at: number;
  /** Until the next beat. */
  ms: number;
  /** How far off a tap may be. */
  win: number;
  /** 1: in seat order, -1: the other way. */
  dir: 1 | -1;
  /** The direction changed here. With two people left, the same person goes again instead. */
  flip: boolean;
}

function seeded(seed: number): Rand {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** The speed a run starts at. Later runs start faster. */
export function clapRunBeatMs(run: number): number {
  return Math.max(420, Math.round(CLAP_BEAT_MS * 0.96 ** run));
}

/** The whole run, worked out alike by the server and every phone, so the light needs no messages to move. */
export function clapBeats(c: Pick<ClapState, "alive" | "startAt" | "run" | "seed"> & { order?: string[] }): ClapBeat[] {
  const { alive } = c;
  const n = alive.length;
  if (n < 2) return [];
  const rand = seeded(c.seed);
  const beats: ClapBeat[] = [];
  // In a big group every run also starts stricter than the one before.
  const strict = (c.order?.length ?? 0) >= CLAP_BIG ? c.run * 2 : 0;
  let ms = clapRunBeatMs(c.run);
  let at = c.startAt;
  let who = 0;
  let dir: 1 | -1 = 1;
  let sinceFlip = 0;
  for (let i = 0; i < CLAP_BEATS_MAX; i++) {
    if (i > 0 && i % SPEED_UP_EVERY === 0) ms = Math.max(MIN_BEAT_MS, Math.round(ms * 0.93));
    // The first time round is plain, so everyone has seen where the light goes.
    const flip = i >= Math.max(4, n) && sinceFlip >= 3 && rand() < 0.2;
    sinceFlip = flip ? 0 : sinceFlip + 1;
    if (flip && n > 2) dir = dir === 1 ? -1 : 1;
    // Wide enough for a beginner at first. It keeps closing in, so a run ends sooner or later.
    const step = Math.floor(i / SPEED_UP_EVERY) + strict;
    const win = Math.round(Math.max(60, Math.min(170, ms * 0.28) * 0.97 ** step));
    beats.push({ who: alive[who], at: Math.round(at), ms, win, dir, flip });
    at += ms;
    if (!(flip && n === 2)) who = (who + dir + n) % n;
  }
  return beats;
}

export function startClap(order: string[], now: number, rand: Rand): ClapState {
  return {
    stage: "practice", startAt: now + PRACTICE_LEAD_MS, order, alive: [...order], lags: {}, run: 0, seed: Math.floor(rand() * 2 ** 31),
    hits: {}, fouls: [], judged: 0, outs: [], until: 0,
  };
}

export const clapPracticeEnd = (c: ClapState) => c.startAt + (CLAP_PRACTICE_BEATS - 1) * CLAP_BEAT_MS + CLAP_PRACTICE_TAIL_MS;

/** How late this person taps on average, on this phone. null when there are too few taps to tell. */
export function clapLag(startAt: number, taps: number[]): number | null {
  const off: number[] = [];
  // The first two beats are for finding the rhythm.
  for (let i = 2; i < CLAP_PRACTICE_BEATS; i++) {
    const beat = startAt + i * CLAP_BEAT_MS;
    const near = taps.map((t) => t - beat).filter((d) => Math.abs(d) < CLAP_BEAT_MS / 2);
    if (near.length) off.push(near.reduce((a, b) => (Math.abs(b) < Math.abs(a) ? b : a)));
  }
  return off.length >= 3 ? Math.round(median(off)) : null;
}

export function clapPractice(c: ClapState, id: string, taps: number[], now: number) {
  if (c.stage !== "practice" || c.lags[id] !== undefined) return;
  c.lags[id] = clapLag(c.startAt, taps);
  if (c.order.every((p) => c.lags[p] !== undefined)) startRun(c, now);
}

function startRun(c: ClapState, now: number) {
  if (c.stage === "practice") {
    // Someone who didn't practise gets the usual delay of the others.
    const known = Object.values(c.lags).filter((x) => x !== null);
    const usual = known.length ? Math.round(median(known)) : 0;
    for (const id of c.order) c.lags[id] ??= usual;
  } else {
    c.run++;
    c.seed = (Math.imul(c.seed, 48271) + 11) & 0x7fffffff;
  }
  Object.assign(c, { stage: "run", hits: {}, fouls: [], judged: 0, startAt: now + RUN_LEAD_MS + CLAP_COUNT_IN * clapRunBeatMs(c.run) });
}

/** A tap, by the phone's own (server-set) clock. */
export function clapTap(c: ClapState, id: string, run: number, ms: number) {
  if (c.stage !== "run" || run !== c.run || !c.alive.includes(id) || !Number.isFinite(ms)) return;
  const t = ms - (c.lags[id] ?? 0);
  const beats = clapBeats(c);
  // Clapping along with the count-in is fine.
  if (t < beats[0].at - beats[0].ms / 2) return;
  const nearest = (mine: boolean) =>
    beats.reduce((best, b, i) => ((!mine || b.who === id) && (best < 0 || Math.abs(t - b.at) < Math.abs(t - beats[best].at)) ? i : best), -1);
  const own = nearest(true);
  if (own >= 0 && Math.abs(t - beats[own].at) <= beats[own].ms / 2) {
    // A second touch on the same beat is a bounce of the finger.
    if (own >= c.judged) c.hits[own] ??= Math.round(t - beats[own].at);
    return;
  }
  c.fouls.push({ id, beat: Math.max(c.judged, nearest(false)) });
}

/** When the next beat would count as missed if no tap comes. */
export function clapMissAt(c: ClapState, beats: ClapBeat[]): number {
  const b = beats[c.judged];
  return b ? b.at + (c.lags[b.who] ?? 0) + b.win + GRACE_MS : 0;
}

/** When the room needs a nudge from a phone, because no tap would move it on. */
export function clapDue(c: ClapState, beats: ClapBeat[]): number {
  if (c.stage === "practice") return clapPracticeEnd(c) + PRACTICE_WAIT_MS;
  return c.stage === "out" ? c.until : clapMissAt(c, beats);
}

/** Judges every beat that can be judged by now, in order. True when the game is over. */
export function settleClap(c: ClapState, players: Player[], now: number, oneLoss = false): boolean {
  if (c.stage === "practice") {
    if (now >= clapDue(c, [])) startRun(c, now);
    return false;
  }
  if (c.stage === "out") {
    if (now < c.until) return false;
    if (clapWon(c, oneLoss)) return true;
    startRun(c, now);
    return false;
  }
  const beats = clapBeats(c);
  const out = (o: ClapOut) => {
    c.outs.push(o);
    // The next run starts with the person after them.
    const i = c.alive.indexOf(o.id);
    c.alive = [...c.alive.slice(i + 1), ...c.alive.slice(0, i)];
    c.stage = "out";
    c.until = now + OUT_MS;
    return false;
  };
  for (; c.judged < beats.length; c.judged++) {
    const b = beats[c.judged];
    const hit = c.hits[c.judged];
    if (hit === undefined) {
      if (now < clapMissAt(c, beats)) return false;
      const away = players.find((p) => p.id === b.who)?.connected === false;
      return out({ id: b.who, why: away ? "away" : "miss" });
    }
    if (Math.abs(hit) > b.win) return out({ id: b.who, why: hit < 0 ? "early" : "late", ms: Math.abs(hit) });
    const foul = c.fouls.find((f) => f.beat <= c.judged);
    if (foul) return out({ id: foul.id, why: "foul" });
  }
  return true;
}

/** Everyone left wins. The first one out loses, unless their phone had only lost its connection. */
export function judgeClap(c: ClapState) {
  const first = c.outs.find((o) => o.why !== "away");
  return first ? { winners: [...c.alive], losers: [first.id] } : { winners: [], losers: [] };
}

// ---------------- まねっこリズム ----------------

export const ECHO_MIN = 2;
export const ECHO_ROUND_CHOICES = [2, 3, 5];
export const ECHO_ROUNDS = 3;
export const ECHO_TAPS_MIN = 3;
export const ECHO_TAPS_MAX = 8;
export const ECHO_LENGTH_MAX_MS = 6_000;
const COPY_TAPS_MAX = 30;
const LISTEN_LEAD_MS = 1_500;
const COPY_LEAD_MS = 1_400;
const COPY_EXTRA_MS = 4_000;
const ECHO_GRACE_MS = 1_200;
/** What a missing or extra tap costs, and the worst score there is. */
export const ECHO_WORST_MS = 300;

/** For when the person who should make the rhythm is away. */
const PRESETS = [
  [0, 500, 750, 1000],
  [0, 250, 500, 1000, 1500],
  [0, 500, 1000, 1250, 1500],
  [0, 375, 750, 1250, 1500],
  [0, 250, 750, 1000, 1500, 2000],
];

export function startEcho(config: { rounds?: unknown }, order: string[]): EchoState {
  return { config: { rounds: choose(config.rounds, ECHO_ROUND_CHOICES, ECHO_ROUNDS) }, order, index: 0, stage: "make", pattern: [], listenAt: 0, copyAt: 0, endsAt: 0, copies: {}, history: [] };
}

export const echoLeader = (e: EchoState) => e.order[e.index % e.order.length];

/** Times from the first tap, in order. */
function cleanTaps(taps: unknown, most: number): number[] {
  const t = (Array.isArray(taps) ? taps : []).slice(0, most).map(Number).filter(Number.isFinite).sort((a, b) => a - b);
  return t.map((x) => Math.round(x - t[0]));
}

/** False when it isn't a rhythm people can copy. */
export function echoRhythm(e: EchoState, taps: unknown, now: number): boolean {
  const pattern = cleanTaps(taps, ECHO_TAPS_MAX);
  const length = pattern.at(-1) ?? 0;
  if (pattern.length < ECHO_TAPS_MIN || length > ECHO_LENGTH_MAX_MS) return false;
  const listenAt = now + LISTEN_LEAD_MS;
  const copyAt = listenAt + length + COPY_LEAD_MS;
  Object.assign(e, { stage: "copy", pattern, listenAt, copyAt, endsAt: copyAt + length + COPY_EXTRA_MS, copies: {} });
  return true;
}

export function echoPreset(e: EchoState, now: number, rand: Rand) {
  echoRhythm(e, PRESETS[Math.floor(rand() * PRESETS.length)], now);
}

/** The cheapest way to pair the taps with the pattern in order, for one start time. */
function pairUp(pattern: number[], taps: number[], shift: number): { cost: number; off: number[] } {
  let row = Array.from({ length: taps.length + 1 }, (_, j) => ({ cost: j * ECHO_WORST_MS, off: [] as number[] }));
  for (const t of pattern) {
    const next = [{ cost: row[0].cost + ECHO_WORST_MS, off: row[0].off }];
    for (let j = 1; j <= taps.length; j++) {
      const d = taps[j - 1] - shift - t;
      const pair = { cost: row[j - 1].cost + Math.abs(d), off: [...row[j - 1].off, d] };
      const miss = { cost: row[j].cost + ECHO_WORST_MS, off: row[j].off };
      const extra = { cost: next[j - 1].cost + ECHO_WORST_MS, off: next[j - 1].off };
      next.push([pair, miss, extra].reduce((a, b) => (b.cost < a.cost ? b : a)));
    }
    row = next;
  }
  return row[taps.length];
}

/**
 * How far someone's rhythm is from the pattern, per tap. Starting early or late costs nothing: the start that suits
 * them best is used. `lined` is their taps moved to that start, to draw under the pattern.
 */
export function echoScore(pattern: number[], taps: number[]): { ms: number; lined: number[] } {
  if (taps.length === 0) return { ms: ECHO_WORST_MS, lined: [] };
  let best = { cost: Infinity, off: [] as number[], shift: 0 };
  const attempt = (shift: number) => {
    const r = pairUp(pattern, taps, shift);
    if (r.cost < best.cost) best = { ...r, shift };
  };
  // The best start always puts one tap exactly on one tap of the pattern.
  for (const u of taps) for (const t of pattern) attempt(u - t);
  return { ms: Math.min(ECHO_WORST_MS, Math.round(best.cost / pattern.length)), lined: taps.map((u) => Math.round(u - best.shift)) };
}

export function echoCopy(e: EchoState, id: string, taps: unknown, participants: string[]) {
  if (e.stage !== "copy" || e.copies[id]) return;
  e.copies[id] = echoScore(e.pattern, cleanTaps(taps, COPY_TAPS_MAX));
  if (participants.every((p) => e.copies[p])) reveal(e);
}

function reveal(e: EchoState) {
  e.stage = "reveal";
  e.history.push({ leader: echoLeader(e), scores: Object.fromEntries(Object.entries(e.copies).map(([id, x]) => [id, x.ms])) });
}

export const echoDue = (e: EchoState) => (e.stage === "copy" ? e.endsAt + ECHO_GRACE_MS : 0);

/** Closes the round once time is up. People who are here but sent nothing get the worst score; those away get none. */
export function tickEcho(e: EchoState, participants: string[], players: Player[], now: number) {
  if (e.stage !== "copy" || now < echoDue(e)) return;
  for (const id of participants) {
    if (!e.copies[id] && players.find((p) => p.id === id)?.connected !== false) e.copies[id] = echoScore(e.pattern, []);
  }
  reveal(e);
}

/** False when that was the last round. */
export function nextEcho(e: EchoState): boolean {
  if (e.index + 1 >= e.config.rounds) return false;
  Object.assign(e, { index: e.index + 1, stage: "make", pattern: [], copies: {} });
  return true;
}

/** Average over the rounds each person took part in. */
export function echoAverages(e: EchoState): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of e.order) {
    const got = e.history.map((h) => h.scores[id]).filter((x) => x !== undefined);
    if (got.length) out[id] = Math.round(got.reduce((a, b) => a + b, 0) / got.length);
  }
  return out;
}

export function judgeEcho(e: EchoState) {
  const avg = echoAverages(e);
  return judgeScores(Object.fromEntries(Object.entries(avg).map(([id, ms]) => [id, -ms])), Object.keys(avg));
}
