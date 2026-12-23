// Logic for スマホ積み木, スロット勝負, だるまさんストップ, 後出しジャンケン and みんなで神経衰弱.

import type { AtoState, DarumaState, Hand, MemoryState, StackRaceState, StackState, Team } from "./types";

type Rand = () => number;

function shuffle<T>(items: readonly T[], rand: Rand): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---------------- スマホ積み木 ----------------

export const STACK_MIN = 2;
export const STACK_WIDTH = 100;
export const STACK_TURN_MS = 10_000;
export const STACK_FIRST_PERIOD_MS = 2_400;
export const STACK_MIN_PERIOD_MS = 900;
/** Within this much of the block below counts as perfect: no trim. */
export const STACK_PERFECT = 2;

/** With `teamOf` (チーム戦), both teams build one tower, dropping alternately. */
export function startStack(players: string[], now: number, rand: Rand, teamOf?: (id: string) => Team | null): StackState {
  const order = shuffle(players, rand);
  const s: StackState = {
    order,
    teams: teamOf ? shuffle<Team>(["A", "B"], rand).map((team) => ({ team, members: order.filter((id) => teamOf(id) === team) })) : null,
    turn: 0,
    blocks: [{ x: 20, w: 60, by: "" }],
    turnStartAt: 0,
    turnEndsAt: 0,
    periodMs: STACK_FIRST_PERIOD_MS,
    collapsed: null,
  };
  beginStackTurn(s, now);
  return s;
}

export function beginStackTurn(s: StackState, now: number) {
  s.turnStartAt = now + 600;
  s.turnEndsAt = s.turnStartAt + STACK_TURN_MS;
  const level = s.blocks.length - 1;
  s.periodMs = Math.max(STACK_MIN_PERIOD_MS, STACK_FIRST_PERIOD_MS - level * 120);
}

/** Where the moving block's left edge is, `ms` after the turn began: back and forth across the width. */
export function stackX(ms: number, w: number, periodMs: number): number {
  const span = STACK_WIDTH - w;
  if (span <= 0 || ms <= 0) return 0;
  const phase = (ms % periodMs) / periodMs;
  return span * (phase < 0.5 ? phase * 2 : 2 - phase * 2);
}

export function stackHolder(s: StackState): string {
  if (!s.teams) return s.order[s.turn % s.order.length];
  // Teams always alternate, each going round its own members, so uneven teams drop equally often.
  const { members } = s.teams[s.turn % 2];
  return members[Math.floor(s.turn / 2) % members.length];
}

export function stackTeamOf(s: StackState, id: string): Team | null {
  return s.teams?.find((t) => t.members.includes(id))?.team ?? null;
}

/** 個人戦: whoever collapsed it loses. チーム戦: their whole team loses and the other team wins. */
export function judgeStack(s: StackState): { winners: string[]; losers: string[] } {
  if (!s.collapsed) return { winners: [], losers: [] };
  const { id } = s.collapsed;
  if (!s.teams) return { winners: [], losers: [id] };
  const lost = (t: { members: string[] }) => t.members.includes(id);
  return {
    winners: s.teams.filter((t) => !lost(t)).flatMap((t) => t.members),
    losers: s.teams.filter(lost).flatMap((t) => t.members),
  };
}

/** Drops the block at x. Returns true if the tower collapsed. */
export function dropStack(s: StackState, x: number, now: number): boolean {
  const top = s.blocks[s.blocks.length - 1];
  const by = stackHolder(s);
  const clamped = Math.max(0, Math.min(STACK_WIDTH - top.w, x));
  if (Math.abs(clamped - top.x) <= STACK_PERFECT) {
    s.blocks.push({ x: top.x, w: top.w, by, perfect: true });
  } else {
    const left = Math.max(clamped, top.x);
    const right = Math.min(clamped + top.w, top.x + top.w);
    if (right - left < 1) {
      s.collapsed = { id: by, x: clamped };
      return true;
    }
    s.blocks.push({ x: left, w: right - left, by });
  }
  s.turn++;
  beginStackTurn(s, now);
  return false;
}

export function startStackRace(players: string[], now: number, rand: Rand, teamOf: (id: string) => Team | null): StackRaceState {
  return {
    towers: (["A", "B"] as Team[]).map((team) => ({ team, tower: startStack(players.filter((id) => teamOf(id) === team), now, rand) })),
  };
}

export function stackHeight(s: StackState): number {
  return s.blocks.length - 1;
}

/** Decided once both towers fell, or one fell and the other is already higher. */
export function stackRaceDone(r: StackRaceState): boolean {
  const fallen = r.towers.filter((t) => t.tower.collapsed);
  if (fallen.length === 0) return false;
  const best = Math.max(...fallen.map((t) => stackHeight(t.tower)));
  return r.towers.every((t) => t.tower.collapsed || stackHeight(t.tower) > best);
}

/** The higher tower's team wins; the same height, or a game cut short, is a draw. */
export function judgeStackRace(r: StackRaceState): { winners: string[]; losers: string[] } {
  const [a, b] = r.towers;
  if (!stackRaceDone(r) || stackHeight(a.tower) === stackHeight(b.tower)) return { winners: [], losers: [] };
  const [win, lose] = stackHeight(a.tower) > stackHeight(b.tower) ? [a, b] : [b, a];
  return { winners: [...win.tower.order], losers: [...lose.tower.order] };
}

/** Time's up for this turn: the block drops wherever it is. Returns true if the tower collapsed. */
export function dropLateStack(s: StackState, now: number): boolean {
  if (s.collapsed || now < s.turnEndsAt) return false;
  const top = s.blocks[s.blocks.length - 1];
  return dropStack(s, stackX(now - s.turnStartAt, top.w, s.periodMs), now);
}

// ---------------- スロット勝負 ----------------

export const SLOT_MIN = 2;
export const SLOT_SPINS = 3;
export const SLOT_SYMBOLS = ["7", "BAR", "ベル", "スイカ", "チェリー", "リプレイ"];

const TRIPLE: Record<string, number> = { "7": 100, BAR: 50, ベル: 30, スイカ: 30, チェリー: 20, リプレイ: 10 };

/** 3 of a kind scores big, a pair 5 (7s 10), and each チェリー adds 2. */
export function slotScore(reels: string[]): number {
  const [a, b, c] = reels;
  let score = 0;
  if (a === b && b === c) score = TRIPLE[a] ?? 0;
  else if (a === b || b === c || a === c) score = (a === b ? a : c) === "7" ? 10 : 5;
  return score + reels.filter((r) => r === "チェリー").length * 2;
}

export function slotTotal(spins: string[][] | undefined): number {
  return (spins ?? []).reduce((sum, r) => sum + slotScore(r), 0);
}

// ---------------- だるまさんストップ ----------------

export const DARUMA_MIN = 2;
export const DARUMA_LEAD_MS = 3_000;
export const DARUMA_LIMIT_MS = 60_000;
export const DARUMA_GOAL = 100;

/** Times (ms after start) when the light flips. It starts green. */
export function darumaSwitches(rand: Rand): number[] {
  const out: number[] = [];
  let t = 0;
  let green = true;
  while (t < DARUMA_LIMIT_MS) {
    t += green ? 1_000 + Math.floor(rand() * 2_500) : 1_500 + Math.floor(rand() * 1_500);
    out.push(t);
    green = !green;
  }
  return out;
}

export function darumaGreen(switches: number[], ms: number): boolean {
  if (ms < 0) return false;
  let green = true;
  for (const t of switches) {
    if (ms < t) break;
    green = !green;
  }
  return green;
}

/** When the current light began (ms after start). */
export function darumaSince(switches: number[], ms: number): number {
  let since = 0;
  for (const t of switches) {
    if (ms < t) break;
    since = t;
  }
  return since;
}

export function startDaruma(players: string[], now: number, rand: Rand): DarumaState {
  return {
    startAt: now + DARUMA_LEAD_MS,
    endsAt: now + DARUMA_LEAD_MS + DARUMA_LIMIT_MS,
    switches: darumaSwitches(rand),
    progress: Object.fromEntries(players.map((id) => [id, 0])),
    resets: Object.fromEntries(players.map((id) => [id, 0])),
    finished: {},
  };
}

/** First to the goal wins; whoever is furthest behind loses. */
export function judgeDaruma(d: DarumaState, players: string[]) {
  const score = (id: string) => (d.finished[id] !== undefined ? DARUMA_GOAL * 1000 - d.finished[id] : d.progress[id] ?? 0);
  const vals = players.map(score);
  const best = Math.max(...vals);
  const worst = Math.min(...vals);
  if (best === worst) return { winners: [], losers: [] };
  return { winners: players.filter((id) => score(id) === best), losers: players.filter((id) => score(id) === worst) };
}

// ---------------- 後出しジャンケン ----------------

export const ATO_MIN = 2;
export const ATO_QUESTION_CHOICES = [5, 10];
export const ATO_LEAD_MS = 1_500;
export const ATO_ANSWER_MS = 3_000;
export const ATO_REVEAL_MS = 2_000;

const BEATS: Record<Hand, Hand> = { rock: "scissors", scissors: "paper", paper: "rock" };
const HANDS: Hand[] = ["rock", "scissors", "paper"];

export function atoAnswer(hand: Hand, order: "win" | "lose" | "draw"): Hand {
  if (order === "draw") return hand;
  if (order === "lose") return BEATS[hand];
  return HANDS.find((h) => BEATS[h] === hand)!;
}

export function makeAto(rand: Rand): AtoState["q"] {
  const hand = HANDS[Math.floor(rand() * 3)];
  const r = rand();
  const order = r < 0.45 ? "win" : r < 0.85 ? "lose" : "draw";
  return { hand, order, answer: atoAnswer(hand, order) };
}

export function startAto(questions: number, players: string[], now: number, rand: Rand): AtoState {
  return {
    config: { questions },
    index: 0,
    q: makeAto(rand),
    showAt: now + ATO_LEAD_MS,
    endsAt: now + ATO_LEAD_MS + ATO_ANSWER_MS,
    nextAt: 0,
    answers: {},
    revealed: false,
    scores: Object.fromEntries(players.map((id) => [id, 0])),
  };
}

/** Fastest right answer 2, other right answers 1, a wrong hand −1, no answer 0. */
export function revealAto(a: AtoState, now: number) {
  const right = Object.entries(a.answers)
    .filter(([, x]) => x.hand === a.q.answer)
    .sort((x, y) => x[1].ms - y[1].ms);
  right.forEach(([id], i) => (a.scores[id] = (a.scores[id] ?? 0) + (i === 0 ? 2 : 1)));
  for (const [id, x] of Object.entries(a.answers)) if (x.hand !== a.q.answer) a.scores[id] = (a.scores[id] ?? 0) - 1;
  a.revealed = true;
  a.nextAt = now + ATO_REVEAL_MS;
}

export function nextAto(a: AtoState, now: number, rand: Rand) {
  a.index++;
  a.q = makeAto(rand);
  a.showAt = now + ATO_LEAD_MS;
  a.endsAt = a.showAt + ATO_ANSWER_MS;
  a.answers = {};
  a.revealed = false;
  a.nextAt = 0;
}

// ---------------- みんなで神経衰弱 ----------------

export const MEMORY_MIN = 2;
export const MEMORY_TURN_MS = 20_000;
export const MEMORY_SHOW_MS = 1_600;
export const MEMORY_SYMBOLS = ["犬", "猫", "鳥", "魚", "花", "星", "月", "山", "海", "雪", "火", "木"];

/** 8 pairs for up to 6 players, 12 pairs for more. */
export function startMemory(players: string[], now: number, rand: Rand): MemoryState {
  const pairs = players.length <= 6 ? 8 : 12;
  const symbols = shuffle(MEMORY_SYMBOLS, rand).slice(0, pairs);
  return {
    deck: shuffle([...symbols, ...symbols], rand),
    owner: {},
    flipped: [],
    order: shuffle(players, rand),
    turn: 0,
    stage: "pick",
    hideAt: 0,
    turnEndsAt: now + MEMORY_TURN_MS,
  };
}

export function memoryTurn(m: MemoryState): string {
  return m.order[m.turn % m.order.length];
}

/** After a miss is shown, hide the two cards and pass the turn. */
export function settleMemory(m: MemoryState, now: number) {
  if (m.stage !== "show") return;
  m.flipped = [];
  m.stage = "pick";
  m.turn++;
  m.turnEndsAt = now + MEMORY_TURN_MS;
}

export function flipMemory(m: MemoryState, index: number, now: number) {
  m.flipped.push(index);
  if (m.flipped.length < 2) return;
  const [a, b] = m.flipped;
  if (m.deck[a] === m.deck[b]) {
    const who = memoryTurn(m);
    m.owner[a] = who;
    m.owner[b] = who;
    m.flipped = [];
    m.turnEndsAt = now + MEMORY_TURN_MS; // a match: same player goes again
  } else {
    m.stage = "show";
    m.hideAt = now + MEMORY_SHOW_MS;
  }
}

export function memoryDone(m: MemoryState): boolean {
  return Object.keys(m.owner).length === m.deck.length;
}

export function memoryPairs(m: MemoryState, players: string[]): Record<string, number> {
  const c = Object.fromEntries(players.map((id) => [id, 0]));
  for (const id of Object.values(m.owner)) if (id in c) c[id] += 0.5;
  return c;
}
