// Logic for the seven games modelled on the TV show 「真剣遊戯！THEバトルSHOW」:
// バラバラ文字ならべ, 頭2文字リレー, 勝ち残り2択, 文字数しばりしりとり, おばけの仲間はずれ, ドボンあっち向いてホイ, 手札じゃんけん.
// They share one slot in the game state (`sk`), one message type and one set of hooks in room.ts.

import { freshFirst, type Seen } from "./fresh";
import { clearDraw, lawDraws, MORE_WORDS } from "./ghostAlt";
import { DROP_ONE, LAWS, LIMIT_GENRES, MOJI2_TOPICS, TAKU_THEMES, WORDS } from "./shinkenData";
import type { Hand, HoiDir, Mode, Team } from "./types";

type Rand = () => number;
export type TeamMap = Record<string, Team>;

export const SK_TYPES = ["gocha", "moji2", "taku2", "limit", "ghost", "kakehoi", "kakejan"] as const;
export type SkType = (typeof SK_TYPES)[number];

export interface SkConfig {
  mode: Mode;
  /** The one number that can be chosen; what it means depends on the game (see SK_CHOICES). */
  n: number;
  /** Seconds per question or per turn, for the games in SK_SECS. */
  secs?: number;
}

export const SK_MIN = 2;

/** 問題数, 1人の秒数, 周回数, 周回数, 問題数, 周回数, 回戦. The second one is preselected. */
export const SK_CHOICES: Record<SkType, { label: string; suffix: string; choices: number[]; initial: number }> = {
  gocha: { label: "問題数", suffix: "問", choices: [3, 6, 9], initial: 6 },
  moji2: { label: "1人の持ち時間", suffix: "秒", choices: [4, 5, 7], initial: 5 },
  taku2: { label: "最大の周回数", suffix: "周", choices: [1, 3, 5], initial: 3 },
  limit: { label: "最大の周回数", suffix: "周", choices: [2, 4, 6], initial: 4 },
  ghost: { label: "問題数", suffix: "問", choices: [6, 10], initial: 10 },
  kakehoi: { label: "全員が指す回数", suffix: "回ずつ", choices: [1, 2, 3], initial: 1 },
  kakejan: { label: "勝負の回数", suffix: "回戦", choices: [5], initial: 5 },
};

/** The games whose time can be chosen as well. */
export const SK_SECS: Partial<Record<SkType, { label: string; choices: number[]; initial: number }>> = {
  limit: { label: "1人の制限時間", choices: [5, 10, 15, 20, 30], initial: 10 },
  ghost: { label: "1問の制限時間", choices: [25, 40, 60], initial: 25 },
};
export const skSecs = (type: SkType, config: SkConfig): number | undefined => config.secs ?? SK_SECS[type]?.initial;

function shuffled<T>(items: readonly T[], rand: Rand): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const pickOne = <T>(items: readonly T[], rand: Rand): T => items[Math.floor(rand() * items.length)];

/** What this room has already had, by list. */
export interface SkSeen {
  moji2?: Seen;
  taku2?: Seen;
  dropOne?: Seen;
  laws?: Seen;
  words?: ReadonlySet<string>;
}

interface Common {
  config: SkConfig;
  /** Set in チーム戦 only. */
  teams: TeamMap | null;
  /** Goes up whenever the screen moves on, so a late press can be told apart. */
  seq: number;
}

// ---------------- Survival (頭2文字リレー, 勝ち残り2択, 文字数しばりしりとり) ----------------

interface Survival extends Common {
  /** Turn order. In チーム戦 the two teams alternate. */
  order: string[];
  /** Knocked out: player → when (bigger is later). */
  out: Record<string, number>;
}

export function aliveOf(g: { order: string[]; out: Record<string, number> }): string[] {
  return g.order.filter((id) => g.out[id] === undefined);
}

/** A, B, A, B…, keeping the seat order inside each team. */
function alternate(order: string[], teams: TeamMap | null): string[] {
  if (!teams) return [...order];
  const first = teams[order[0]];
  const x = order.filter((id) => teams[id] === first);
  const y = order.filter((id) => teams[id] !== first);
  const out: string[] = [];
  for (let i = 0; i < Math.max(x.length, y.length); i++) out.push(...[x[i], y[i]].filter((id) => id !== undefined));
  return out;
}

/** One person, or one team, is left. With `oneLoss`, somebody is out. */
function survivalOver(g: Survival, oneLoss: boolean): boolean {
  const alive = aliveOf(g);
  if (oneLoss && alive.length < g.order.length) return true;
  return alive.length <= 1 || (g.teams !== null && new Set(alive.map((id) => g.teams![id])).size === 1);
}

/** 個人戦: everyone still in wins and whoever went out first loses. チーム戦: the team with more people left wins. */
function judgeSurvival(g: Survival, players: string[]) {
  const alive = aliveOf(g);
  if (alive.length === players.length) return { winners: [], losers: [] };
  if (g.teams) {
    const count = (t: Team) => alive.filter((id) => g.teams![id] === t).length;
    return judgeTeams(g.teams, players, count("A"), count("B"));
  }
  const first = Math.min(...Object.values(g.out));
  return { winners: alive, losers: players.filter((id) => g.out[id] === first) };
}

function judgeTeams(teams: TeamMap, players: string[], a: number, b: number) {
  const teamScores = [
    { team: "A" as Team, score: a },
    { team: "B" as Team, score: b },
  ];
  if (a === b) return { winners: [], losers: [], teamScores };
  const win: Team = a > b ? "A" : "B";
  return { winners: players.filter((id) => teams[id] === win), losers: players.filter((id) => teams[id] !== win), teamScores };
}

function judgePoints(scores: Record<string, number>, players: string[], teams: TeamMap | null) {
  const of = (id: string) => scores[id] ?? 0;
  if (teams) {
    const avg = (t: Team) => {
      const m = players.filter((id) => teams[id] === t);
      return m.length ? m.reduce((sum, id) => sum + of(id), 0) / m.length : 0;
    };
    const round = (x: number) => Math.round(x * 10) / 10;
    const [a, b] = [avg("A"), avg("B")];
    const judged = judgeTeams(teams, players, a, b);
    return { ...judged, teamScores: judged.teamScores.map((t) => ({ ...t, score: round(t.score) })) };
  }
  const max = Math.max(...players.map(of));
  const min = Math.min(...players.map(of));
  if (max === min) return { winners: [], losers: [] };
  return { winners: players.filter((id) => of(id) === max), losers: players.filter((id) => of(id) === min) };
}

const zeros = (ids: string[]): Record<string, number> => Object.fromEntries(ids.map((id) => [id, 0]));

// ---------------- 頭2文字リレー ----------------

export const MOJI2_LEAD_MS = 6_000;
export const MOJI2_OUT_MS = 5_000;

export interface Moji2State extends Survival {
  kind: "moji2";
  /** Topics still to come; hidden from phones. */
  deck: string[];
  topic: string;
  stage: "play" | "out";
  /** People still in, starting with whoever opens this topic. Turns run on the clock: `config.n` seconds each from startAt. */
  ring: string[];
  startAt: number;
  /** While stage is "out": who, and when the next topic comes. */
  lastOut: string | null;
  nextAt: number;
}

export function startMoji2(config: SkConfig, order: string[], teams: TeamMap | null, now: number, rand: Rand, seen?: Seen): Moji2State {
  const [topic, ...deck] = freshFirst(MOJI2_TOPICS, rand, seen);
  const ring = alternate(order, teams);
  return { kind: "moji2", config, teams, seq: 0, order: ring, out: {}, deck, topic, stage: "play", ring, startAt: now + MOJI2_LEAD_MS, lastOut: null, nextAt: 0 };
}

/** Which turn it is, counted from 0. Negative before the start. */
export function moji2Turn(g: Moji2State, now: number): number {
  return Math.floor((now - g.startAt) / (g.config.n * 1000));
}
export function moji2Who(g: Moji2State, turn: number): string | null {
  return turn < 0 ? null : (g.ring[turn % g.ring.length] ?? null);
}

function ringFrom(g: Moji2State, first: string): string[] {
  const i = g.order.indexOf(first);
  return [...g.order.slice(i), ...g.order.slice(0, i)].filter((id) => g.out[id] === undefined);
}

function moji2Out(g: Moji2State, id: string, turn: number, now: number) {
  // The person now, or the one just before (the press often comes a moment late).
  const at = moji2Turn(g, now);
  if (g.stage !== "play" || turn < 0 || turn > at + 1 || turn < at - 2 || moji2Who(g, turn) !== id) return;
  g.out[id] = Object.keys(g.out).length;
  g.lastOut = id;
  g.stage = "out";
  g.nextAt = now + MOJI2_OUT_MS;
  g.seq++;
}

function moji2Undo(g: Moji2State, now: number) {
  if (g.stage !== "out" || !g.lastOut) return;
  delete g.out[g.lastOut];
  moji2Restart(g, g.lastOut, now);
}

function moji2Restart(g: Moji2State, first: string, now: number) {
  g.ring = ringFrom(g, first);
  g.stage = "play";
  g.lastOut = null;
  g.nextAt = 0;
  g.startAt = now + MOJI2_LEAD_MS;
  g.seq++;
}

/** True when the game is over. */
function moji2Tick(g: Moji2State, now: number, rand: Rand, oneLoss: boolean): boolean {
  if (g.stage !== "out" || now < g.nextAt) return false;
  if (survivalOver(g, oneLoss)) return true;
  if (g.deck.length === 0) g.deck = shuffled(MOJI2_TOPICS, rand);
  g.topic = g.deck.shift()!;
  moji2Restart(g, g.lastOut!, now); // ringFrom skips them, so the next person opens
  return false;
}

// ---------------- Laps (勝ち残り2択, 文字数しばりしりとり) ----------------

/** After a lap: if everyone in it went out, they all come back, so nobody loses just by going first. */
function settleLap(g: Survival & { lapOrder: string[]; revived: boolean }) {
  g.revived = g.lapOrder.length > 0 && aliveOf(g).length === 0;
  if (g.revived) for (const id of g.lapOrder) delete g.out[id];
}

// ---------------- 勝ち残り2択 ----------------

export const TAKU2_LEAD_MS = 4_000;
export const TAKU2_ASK_MS = 6_000;
export const TAKU2_SHOW_MS = 2_500;
export const TAKU2_LAP_MS = 4_000;

export interface Taku2Option {
  name: string;
  /** Hidden from phones until the answer is shown. */
  value: number | null;
}

export interface Taku2State extends Survival {
  kind: "taku2";
  lap: number;
  lapOrder: string[];
  pos: number;
  revived: boolean;
  /** Index into TAKU_THEMES. */
  theme: number;
  /** Themes for the laps to come; hidden from phones. */
  themes: number[];
  used: number[];
  /** Which item was right last time: it stays on as one of the two. */
  champ: number;
  options: [Taku2Option, Taku2Option];
  picked: 0 | 1 | null;
  stage: "lead" | "ask" | "show" | "lap";
  endsAt: number;
}

export function startTaku2(config: SkConfig, order: string[], teams: TeamMap | null, now: number, rand: Rand, seen?: Seen): Taku2State {
  const none: Taku2Option = { name: "", value: null };
  const g: Taku2State = {
    kind: "taku2", config, teams, seq: 0, order: alternate(order, teams), out: {}, lap: -1, lapOrder: [], pos: 0, revived: false,
    theme: 0, themes: freshFirst(TAKU_THEMES.map((_, t) => t), rand, seen), used: [], champ: 0, options: [none, none], picked: null, stage: "lead", endsAt: 0,
  };
  taku2Lap(g, now, rand);
  return g;
}

function taku2Lap(g: Taku2State, now: number, rand: Rand) {
  g.lap++;
  g.lapOrder = aliveOf(g);
  g.pos = 0;
  const fits = (t: number) => TAKU_THEMES[t].items.length > g.lapOrder.length;
  let i = g.themes.findIndex(fits);
  if (i < 0) {
    g.themes = shuffled(TAKU_THEMES.map((_, t) => t).filter((t) => t !== g.theme), rand);
    i = g.themes.findIndex(fits);
  }
  g.theme = g.themes.splice(i, 1)[0];
  // Start near the bottom, so the champion can be beaten many times.
  const ranked = taku2Ranked(g.theme);
  g.champ = ranked[Math.floor(rand() * Math.ceil(ranked.length / 3))];
  g.used = [g.champ];
  g.stage = "lead";
  g.endsAt = now + TAKU2_LEAD_MS;
  g.seq++;
}

/** Item indexes from the least to the most right. */
function taku2Ranked(theme: number): number[] {
  const { items, want } = TAKU_THEMES[theme];
  const sign = want === "high" ? 1 : -1;
  return items.map((_, i) => i).sort((a, b) => sign * (items[a][1] - items[b][1]));
}

function taku2Ask(g: Taku2State, now: number, rand: Rand) {
  const { items } = TAKU_THEMES[g.theme];
  const ranked = taku2Ranked(g.theme);
  const at = ranked.indexOf(g.champ);
  const free = (list: number[]) => list.filter((i) => !g.used.includes(i));
  const above = free(ranked.slice(at + 1));
  const below = free(ranked.slice(0, at)).reverse();
  // A coin toss between a new winner and the same one again, always from close by.
  const side = (rand() < 0.6 && above.length) || !below.length ? above : below;
  const next = pickOne(side.slice(0, 3), rand);
  g.used.push(next);
  const pair = [g.champ, next].map((i) => ({ name: items[i][0], value: items[i][1] }));
  g.options = (rand() < 0.5 ? pair : pair.reverse()) as [Taku2Option, Taku2Option];
  g.picked = null;
  g.stage = "ask";
  g.endsAt = now + TAKU2_ASK_MS;
  g.seq++;
}

export function taku2Right(g: Taku2State): 0 | 1 {
  const [a, b] = g.options.map((o) => o.value ?? 0);
  return a > b === (TAKU_THEMES[g.theme].want === "high") ? 0 : 1;
}
export function taku2Who(g: Taku2State): string | null {
  return g.lapOrder[g.pos] ?? null;
}

function taku2Show(g: Taku2State, now: number) {
  const right = taku2Right(g);
  if (g.picked !== right) g.out[taku2Who(g)!] = g.lap;
  g.champ = TAKU_THEMES[g.theme].items.findIndex(([name]) => name === g.options[right].name);
  g.stage = "show";
  g.endsAt = now + TAKU2_SHOW_MS;
  g.seq++;
}

function taku2Tick(g: Taku2State, now: number, rand: Rand, oneLoss: boolean): boolean {
  if (now < g.endsAt) return false;
  if (g.stage === "lead") taku2Ask(g, now, rand);
  else if (g.stage === "ask") taku2Show(g, now);
  else if (g.stage === "show") {
    if (oneLoss && survivalOver(g, true)) return true;
    g.pos++;
    if (g.pos < g.lapOrder.length) taku2Ask(g, now, rand);
    else {
      settleLap(g);
      g.stage = "lap";
      g.endsAt = now + TAKU2_LAP_MS;
      g.seq++;
    }
  } else {
    if (survivalOver(g, oneLoss) || g.lap + 1 >= g.config.n) return true;
    taku2Lap(g, now, rand);
  }
  return false;
}

// ---------------- 文字数しばりしりとり ----------------

export const LIMIT_DRAW_MS = 7_000;
/** The clock shows 0 this long before the turn is lost, so that the others can still press 言えた. */
export const LIMIT_GRACE_MS = 2_000;
export const LIMIT_SHOW_MS = 3_500;
const NORMAL_CARDS = [2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 4, 5, 6];
const HARD_CARDS = [3, 3, 3, 4, 4, 4, 4, 5, 6, 7, 0, 0]; // 0: a genre card
const KANA = [..."あいうえおかきくけこさしすせそたちつてとなにのはひふへほまみむめもやゆよわ"];

export interface LimitCard {
  /** How many letters. null: any length, but the word must fit the genre. */
  len: number | null;
  genre: string | null;
}

export interface LimitState extends Survival {
  kind: "limit";
  lap: number;
  lapOrder: string[];
  pos: number;
  revived: boolean;
  cards: Record<string, LimitCard>;
  /** 7文字 answered: the next miss is forgiven. */
  shields: string[];
  /** The letter to start from: at the beginning of a lap and after someone goes out. null: go on from the last word. */
  kana: string | null;
  stage: "draw" | "turn" | "show" | "lap";
  /** What just happened, while stage is "show". */
  event: { id: string; kind: "out" | "shielded" | "shield" } | null;
  endsAt: number;
}

export function limitHard(g: LimitState): boolean {
  return g.lap >= g.config.n / 2;
}

export function startLimit(config: SkConfig, order: string[], teams: TeamMap | null, now: number, rand: Rand): LimitState {
  const g: LimitState = {
    kind: "limit", config, teams, seq: 0, order: alternate(order, teams), out: {}, lap: -1, lapOrder: [], pos: 0, revived: false,
    cards: {}, shields: [], kana: null, stage: "draw", event: null, endsAt: 0,
  };
  limitLap(g, now, rand);
  return g;
}

function limitLap(g: LimitState, now: number, rand: Rand) {
  g.lap++;
  g.lapOrder = aliveOf(g);
  g.pos = 0;
  const deck = shuffled(limitHard(g) ? HARD_CARDS : NORMAL_CARDS, rand);
  const genres = shuffled(LIMIT_GENRES, rand);
  g.cards = Object.fromEntries(g.lapOrder.map((id, i) => [id, deck[i % deck.length] ? { len: deck[i % deck.length], genre: null } : { len: null, genre: genres[i % genres.length] }]));
  g.kana = pickOne(KANA, rand);
  g.event = null;
  g.stage = "draw";
  g.endsAt = now + LIMIT_DRAW_MS;
  g.seq++;
}

export function limitWho(g: LimitState): string | null {
  return g.lapOrder[g.pos] ?? null;
}

function limitTurn(g: LimitState, now: number) {
  g.stage = "turn";
  g.event = null;
  g.endsAt = now + skSecs("limit", g.config)! * 1000;
  g.seq++;
}

function limitNext(g: LimitState, now: number) {
  g.pos++;
  if (g.pos < g.lapOrder.length) return limitTurn(g, now);
  settleLap(g);
  g.stage = "lap";
  g.endsAt = now + TAKU2_LAP_MS;
  g.seq++;
}

function limitAnswer(g: LimitState, ok: boolean, now: number, rand: Rand) {
  if (g.stage !== "turn") return;
  const id = limitWho(g)!;
  if (ok) {
    g.kana = null;
    if (g.cards[id].len !== 7) return limitNext(g, now);
    // 7文字: the next miss is forgiven.
    if (!g.shields.includes(id)) g.shields.push(id);
    g.event = { id, kind: "shield" };
  } else {
    g.kana = pickOne(KANA, rand);
    if (g.shields.includes(id)) {
      g.shields = g.shields.filter((x) => x !== id);
      g.event = { id, kind: "shielded" };
    } else {
      g.out[id] = g.lap;
      g.event = { id, kind: "out" };
    }
  }
  g.stage = "show";
  g.endsAt = now + LIMIT_SHOW_MS;
  g.seq++;
}

function limitTick(g: LimitState, now: number, rand: Rand, oneLoss: boolean): boolean {
  if (g.stage === "turn") {
    if (now >= g.endsAt + LIMIT_GRACE_MS) limitAnswer(g, false, now, rand);
    return false;
  }
  if (now < g.endsAt) return false;
  if (g.stage === "draw") limitTurn(g, now);
  else if (g.stage === "show") {
    if (oneLoss && survivalOver(g, true)) return true;
    limitNext(g, now);
  } else {
    if (survivalOver(g, oneLoss) || g.lap + 1 >= g.config.n) return true;
    limitLap(g, now, rand);
  }
  return false;
}

// ---------------- Questions for everyone at once (バラバラ文字ならべ, おばけの仲間はずれ) ----------------

export const RACE_LEAD_MS = 2_500;
export const RACE_SHOW_MS = 5_000;

interface Race extends Common {
  index: number;
  stage: "play" | "show";
  /** When the question appears. */
  startAt: number;
  endsAt: number;
  /** This question's answers. Others' are hidden until they are shown. */
  answers: Record<string, { ok: boolean; ms: number }>;
  scores: Record<string, number>;
}

/** Everyone who is right gets 1 point, and the fastest of them 1 more. */
export function raceFastest(answers: Race["answers"]): string | null {
  const right = Object.entries(answers).filter(([, a]) => a.ok);
  return right.sort((a, b) => a[1].ms - b[1].ms)[0]?.[0] ?? null;
}

function raceShow(g: Race, now: number) {
  const fastest = raceFastest(g.answers);
  for (const [id, a] of Object.entries(g.answers)) if (a.ok) g.scores[id] = (g.scores[id] ?? 0) + (id === fastest ? 2 : 1);
  g.stage = "show";
  g.endsAt = now + RACE_SHOW_MS;
  g.seq++;
}

function raceTick(g: Race, count: number, timeFor: (index: number) => number, now: number): boolean {
  if (now < g.endsAt) return false;
  if (g.stage === "play") {
    raceShow(g, now);
    return false;
  }
  if (g.index + 1 >= count) return true;
  g.index++;
  g.answers = {};
  g.stage = "play";
  g.startAt = now + RACE_LEAD_MS;
  g.endsAt = g.startAt + timeFor(g.index);
  g.seq++;
  return false;
}

// ---------------- バラバラ文字ならべ ----------------

/** Normal, with one letter too many, and 「one letter out, another word」. Longer than on TV, since the letters are tapped. */
export const GOCHA_MS = [20_000, 25_000, 35_000];
export const GOCHA_HINT_MS = 7_000;

export interface GochaQ {
  level: 0 | 1 | 2;
  hint: string;
  tiles: string[];
  /** Hidden until shown; phones only get its length. */
  word: string;
  len: number;
  /** The first letter, shown when time is running out. */
  head: string;
  /** Hardest level: the word to start from. */
  from: string | null;
}

export interface GochaState extends Race {
  kind: "gocha";
  qs: GochaQ[];
}

/** A genre and one of its words, not in `used`. Words this room has not had yet (`old`) come first. */
function pickWord(fits: (word: string) => boolean, used: string[], old: ReadonlySet<string>, rand: Rand): { hint: string; word: string } {
  const free = Object.entries(WORDS).map(([hint, words]) => ({ hint, words: words.filter((w) => fits(w) && !used.includes(w)) }));
  const unseen = free.map(({ hint, words }) => ({ hint, words: words.filter((w) => !old.has(w)) }));
  const genres = [unseen, free].map((list) => list.filter((g) => g.words.length > 0)).find((list) => list.length > 0)!;
  const { hint, words } = pickOne(genres, rand);
  return { hint, word: pickOne(words, rand) };
}

function gochaQ(level: 0 | 1, used: string[], old: ReadonlySet<string>, rand: Rand): GochaQ {
  const { hint, word } = pickWord((w) => [...w].length >= 5, used, old, rand);
  const letters = [...word];
  const extra = level === 1 ? [pickOne(KANA.filter((k) => !letters.includes(k)), rand)] : [];
  let tiles = shuffled([...letters, ...extra], rand);
  // Never already in order.
  if (tiles.join("").includes(word)) tiles = [...tiles].reverse();
  used.push(word);
  return { level, hint, tiles, word, len: letters.length, head: letters[0], from: null };
}

export function startGocha(config: SkConfig, players: string[], teams: TeamMap | null, now: number, rand: Rand, seen: SkSeen = {}): GochaState {
  const each = Math.floor(config.n / 3);
  const used: string[] = [];
  const old = seen.words ?? new Set<string>();
  const qs: GochaQ[] = [
    ...Array.from({ length: each }, () => gochaQ(0, used, old, rand)),
    ...Array.from({ length: each }, () => gochaQ(1, used, old, rand)),
    ...freshFirst(DROP_ONE, rand, seen.dropOne)
      .slice(0, each)
      .map(([from, word, hint]): GochaQ => ({ level: 2, hint, tiles: [...from], word, len: [...word].length, head: [...word][0], from })),
  ];
  const startAt = now + RACE_LEAD_MS + 1_000;
  return { kind: "gocha", config, teams, seq: 0, qs, index: 0, stage: "play", startAt, endsAt: startAt + GOCHA_MS[0], answers: {}, scores: zeros(players) };
}

/** Any word of the same genre made of these letters counts, not only the one we had in mind. */
export function gochaRight(q: GochaQ, picks: number[]): boolean {
  if (new Set(picks).size !== picks.length || picks.some((i) => q.tiles[i] === undefined)) return false;
  const said = picks.map((i) => q.tiles[i]);
  return said.join("") === q.word || (said.length === q.len && (WORDS[q.hint] ?? []).includes(said.join("")));
}

// ---------------- おばけの仲間はずれ ----------------

export const ghostMs = (config: SkConfig) => skSecs("ghost", config)! * 1000;

export interface GhostQ {
  type: "law" | "word";
  /** 「言葉」 only: the genre. */
  hint: string | null;
  ghosts: string[];
  /** The two to knock down. Hidden until shown. */
  odd: number[];
  /** The rule, or the word that is left. Hidden until shown. */
  note: string;
}

export interface GhostState extends Race {
  kind: "ghost";
  qs: GhostQ[];
}

function lawQ(law: (typeof LAWS)[number], rand: Rand): GhostQ {
  const { good, bad } = clearDraw(law[0], shuffled(lawDraws(law), rand));
  const ghosts = shuffled([...good, ...bad], rand);
  return { type: "law", hint: null, ghosts, odd: ghosts.flatMap((x, i) => (bad.includes(x) ? [i] : [])), note: law[0] };
}

const without = (ghosts: string[], odd: number[]) => ghosts.filter((_, i) => !odd.includes(i)).join("");

/** Every word of the genre that is left when two of these are knocked down. */
export function ghostWords(q: { hint: string | null; ghosts: string[] }): Set<string> {
  const found = new Set<string>();
  const words = WORDS[q.hint ?? ""] ?? [];
  for (let i = 0; i < q.ghosts.length; i++)
    for (let j = i + 1; j < q.ghosts.length; j++) {
      const w = without(q.ghosts, [i, j]);
      if (words.includes(w)) found.add(w);
    }
  return found;
}

const ALL_WORDS = new Set([...Object.values(WORDS).flat(), ...MORE_WORDS]);

/** Is any other word left when two are knocked down, whatever its genre? */
export function otherWord(q: { ghosts: string[]; note: string }): boolean {
  return q.ghosts.some((_, i) => q.ghosts.some((__, j) => j > i && without(q.ghosts, [i, j]) !== q.note && ALL_WORDS.has(without(q.ghosts, [i, j]))));
}

function wordQ(used: string[], old: ReadonlySet<string>, rand: Rand): GhostQ {
  for (;;) {
    const { hint, word } = pickWord((w) => [...w].length <= 4, used, old, rand);
    const letters = [...word].map((k) => ({ k, odd: false }));
    for (const k of shuffled(KANA.filter((x) => !word.includes(x)), rand).slice(0, 2)) letters.splice(Math.floor(rand() * (letters.length + 1)), 0, { k, odd: true });
    const q: GhostQ = { type: "word", hint, ghosts: letters.map((x) => x.k), odd: letters.flatMap((x, i) => (x.odd ? [i] : [])), note: word };
    if (ghostWords(q).size !== 1 || otherWord(q)) continue;
    used.push(word);
    return q;
  }
}

export function startGhost(config: SkConfig, players: string[], teams: TeamMap | null, now: number, rand: Rand, seen: SkSeen = {}): GhostState {
  const half = Math.floor(config.n / 2);
  const used: string[] = [];
  const old = seen.words ?? new Set<string>();
  const qs = [
    ...freshFirst(LAWS, rand, seen.laws).slice(0, half).map((l) => lawQ(l, rand)),
    ...Array.from({ length: half }, () => wordQ(used, old, rand)),
  ];
  const startAt = now + RACE_LEAD_MS + 1_000;
  return { kind: "ghost", config, teams, seq: 0, qs, index: 0, stage: "play", startAt, endsAt: startAt + ghostMs(config), answers: {}, scores: zeros(players) };
}

export function ghostRight(q: GhostQ, picks: number[]): boolean {
  if (new Set(picks).size !== 2) return false;
  if (q.type === "word") return without(q.ghosts, picks) === q.note;
  return picks.every((i) => q.odd.includes(i));
}

// ---------------- ドボンあっち向いてホイ ----------------

export const KAKEHOI_POINTS: Record<HoiDir, number> = { up: 50, right: 100, down: 10, left: 30 };
export const KAKEHOI_PICK_MS = 15_000;
export const KAKEHOI_LEAD_MS = 1_800;
export const KAKEHOI_SHOW_MS = 5_000;
const DIRS: readonly HoiDir[] = ["up", "right", "down", "left"];

export interface KakehoiState extends Common {
  kind: "kakehoi";
  round: number;
  /** One per round. 個人戦: one pointer against everyone else. チーム戦: one against one, the teams taking turns to point. */
  rounds: { pointer: string; faces: string[] }[];
  picks: Record<string, HoiDir>;
  /** Filled in for the phones while picks are hidden. */
  waiting?: string[];
  revealed: boolean;
  endsAt: number;
  showAt: number;
  nextAt: number;
  /** Points won so far, by player, or by team ("A" / "B") in チーム戦. ドボン brings them back to 0. */
  scores: Record<string, number>;
  /** This round: what each face gained, or lost by ドボン (negative, or 0 if there was nothing to lose). */
  change: Record<string, number>;
  dobon: string[];
}

export function kakehoiRounds(players: string[], teams: TeamMap | null, n: number): KakehoiState["rounds"] {
  if (!teams) {
    // At least 4 rounds, everyone pointing equally often.
    const laps = Math.max(n, Math.ceil(4 / players.length));
    return Array.from({ length: laps * players.length }, (_, i) => {
      const pointer = players[i % players.length];
      return { pointer, faces: players.filter((id) => id !== pointer) };
    });
  }
  const first = teams[players[0]];
  const x = players.filter((id) => teams[id] === first);
  const y = players.filter((id) => teams[id] !== first);
  const pairs = Math.max(2, Math.max(x.length, y.length)) * n;
  return Array.from({ length: pairs * 2 }, (_, i) => {
    const k = Math.floor(i / 2);
    // Shifted by half a turn, so that people both point and face where the team is big enough.
    const [p, f] = i % 2 === 0 ? [x, y] : [y, x];
    return { pointer: p[k % p.length], faces: [f[(k + Math.floor(f.length / 2)) % f.length]] };
  });
}

export function startKakehoi(config: SkConfig, order: string[], teams: TeamMap | null, now: number): KakehoiState {
  const rounds = kakehoiRounds(order, teams, config.n);
  return {
    kind: "kakehoi", config, teams, seq: 0, round: 0, rounds, picks: {}, revealed: false, endsAt: now + KAKEHOI_PICK_MS, showAt: 0, nextAt: 0,
    scores: teams ? { A: 0, B: 0 } : zeros(order), change: {}, dobon: [],
  };
}

export function kakehoiPickers(g: KakehoiState): string[] {
  const r = g.rounds[g.round];
  return r ? [r.pointer, ...r.faces] : [];
}

function kakehoiReveal(g: KakehoiState, now: number, rand: Rand) {
  const { pointer, faces } = g.rounds[g.round];
  for (const id of [pointer, ...faces]) g.picks[id] ??= pickOne(DIRS, rand);
  g.change = {};
  g.dobon = [];
  for (const id of faces) {
    const key = g.teams ? g.teams[id] : id;
    if (g.picks[id] === g.picks[pointer]) {
      g.dobon.push(id);
      g.change[id] = -(g.scores[key] ?? 0);
    } else g.change[id] = KAKEHOI_POINTS[g.picks[id]];
    g.scores[key] = (g.scores[key] ?? 0) + g.change[id];
  }
  g.revealed = true;
  g.showAt = now + KAKEHOI_LEAD_MS;
  g.nextAt = g.showAt + KAKEHOI_SHOW_MS;
  g.seq++;
}

function kakehoiTick(g: KakehoiState, now: number, rand: Rand): boolean {
  if (!g.revealed) {
    if (now >= g.endsAt) kakehoiReveal(g, now, rand);
    return false;
  }
  if (now < g.nextAt) return false;
  if (g.round + 1 >= g.rounds.length) return true;
  g.round++;
  g.picks = {};
  g.change = {};
  g.dobon = [];
  g.revealed = false;
  g.showAt = 0;
  g.nextAt = 0;
  g.endsAt = now + KAKEHOI_PICK_MS;
  g.seq++;
  return false;
}

// ---------------- 手札じゃんけん ----------------

export const KAKEJAN_ROUNDS = 5;
export const KAKEJAN_PICK_MS = 25_000;
export const KAKEJAN_LEAD_MS = 1_500;
export const KAKEJAN_SHOW_MS = 5_000;
/** 強制あいこ always draws, whatever the other card is. */
export type JanCard = Hand | "draw";
const HANDS: readonly Hand[] = ["rock", "scissors", "paper"];
const BEATS: Record<Hand, Hand> = { rock: "scissors", scissors: "paper", paper: "rock" };

export interface JanSide {
  /** One person, or a whole team that talks it over. */
  members: string[];
  /** The three cards dealt at random. */
  dealt: Hand[];
  /** The card this side adds. */
  extra: Hand | null;
  /** Cards not played yet. "" = hidden from this phone. */
  hand: (JanCard | "")[];
  pick: number | null;
  /** For the phones, while the pick is hidden. */
  decided?: boolean;
  played: JanCard[];
  wins: number;
}

export interface KakejanState extends Common {
  kind: "kakejan";
  /** 個人戦: pairs, and one group of three when the number is odd. チーム戦: one group, A against B. */
  groups: { sides: JanSide[] }[];
  stage: "extra" | "pick" | "show";
  round: number;
  endsAt: number;
  showAt: number;
}

export function startKakejan(config: SkConfig, players: string[], teams: TeamMap | null, now: number, rand: Rand): KakejanState {
  const mix = shuffled(players, rand);
  const sets: string[][][] = [];
  if (teams) sets.push((["A", "B"] as Team[]).map((t) => players.filter((id) => teams[id] === t)));
  else {
    while (mix.length > 3 || mix.length === 2) sets.push(mix.splice(0, 2).map((id) => [id]));
    if (mix.length) sets.push(mix.splice(0).map((id) => [id]));
  }
  const groups = sets.map((sides) => {
    // As many of each hand as there are sides, so three cards each.
    const deck = shuffled(HANDS.flatMap((h) => sides.map(() => h)), rand);
    return { sides: sides.map((members): JanSide => ({ members, dealt: deck.splice(0, 3), extra: null, hand: [], pick: null, played: [], wins: 0 })) };
  });
  return { kind: "kakejan", config, teams, seq: 0, groups, stage: "extra", round: 0, endsAt: now + KAKEJAN_PICK_MS, showAt: 0 };
}

export function janSideOf(g: KakejanState, id: string): JanSide | null {
  return g.groups.flatMap((x) => x.sides).find((s) => s.members.includes(id)) ?? null;
}
const allSides = (g: KakejanState) => g.groups.flatMap((x) => x.sides);

const beats = (a: JanCard | undefined, b: JanCard | undefined) => !!a && !!b && a !== "draw" && b !== "draw" && BEATS[a] === b;
/** How many of the other sides this one beat in a round. */
export function janWins(group: { sides: JanSide[] }, side: JanSide, round: number): number {
  return group.sides.filter((o) => o !== side && beats(side.played[round], o.played[round])).length;
}

function kakejanDeal(g: KakejanState, now: number, rand: Rand) {
  for (const s of allSides(g)) {
    s.extra ??= pickOne(HANDS, rand);
    s.hand = [...s.dealt, s.extra, "draw"];
  }
  g.stage = "pick";
  g.endsAt = now + KAKEJAN_PICK_MS;
  g.seq++;
}

function kakejanShow(g: KakejanState, now: number, rand: Rand) {
  for (const s of allSides(g)) {
    const i = s.pick ?? Math.floor(rand() * s.hand.length);
    s.played.push(s.hand.splice(i, 1)[0] as JanCard);
    s.pick = null;
  }
  for (const group of g.groups) for (const s of group.sides) s.wins += janWins(group, s, g.round);
  g.stage = "show";
  g.showAt = now + KAKEJAN_LEAD_MS;
  g.endsAt = g.showAt + KAKEJAN_SHOW_MS;
  g.seq++;
}

function kakejanTick(g: KakejanState, now: number, rand: Rand): boolean {
  if (now < g.endsAt) return false;
  if (g.stage === "extra") kakejanDeal(g, now, rand);
  else if (g.stage === "pick") kakejanShow(g, now, rand);
  else {
    if (g.round + 1 >= KAKEJAN_ROUNDS) return true;
    g.round++;
    g.stage = "pick";
    g.endsAt = now + KAKEJAN_PICK_MS;
    g.seq++;
  }
  return false;
}

/** In each group the most wins win and the fewest lose; a tie is a draw. */
function judgeKakejan(g: KakejanState, players: string[]) {
  if (g.teams) return judgeTeams(g.teams, players, g.groups[0].sides[0].wins, g.groups[0].sides[1].wins);
  const winners: string[] = [];
  const losers: string[] = [];
  for (const { sides } of g.groups) {
    const max = Math.max(...sides.map((s) => s.wins));
    const min = Math.min(...sides.map((s) => s.wins));
    if (max === min) continue;
    for (const s of sides) {
      if (s.wins === max) winners.push(...s.members);
      else if (s.wins === min) losers.push(...s.members);
    }
  }
  return { winners, losers };
}

// ---------------- Shared entry points, used by room.ts ----------------

export type SkState = Moji2State | Taku2State | LimitState | GochaState | GhostState | KakehoiState | KakejanState;

export type SkAct =
  /** 頭2文字リレー: this person's turn was a miss. */
  | { act: "mojiOut"; id: string; turn: number }
  | { act: "mojiUndo" }
  | { act: "takuPick"; side: 0 | 1 }
  /** 文字数しばりしりとり: anyone judges whoever's turn it is. */
  | { act: "limit"; ok: boolean }
  | { act: "gocha"; picks: number[] }
  | { act: "ghost"; picks: number[] }
  | { act: "face"; dir: HoiDir }
  | { act: "janExtra"; hand: Hand }
  | { act: "janPick"; index: number };

export function isSkType(type: string): type is SkType {
  return (SK_TYPES as readonly string[]).includes(type);
}

export function skConfig(type: SkType, config: Partial<SkConfig> | undefined): SkConfig {
  const { choices, initial } = SK_CHOICES[type];
  const n = Number(config?.n);
  const base: SkConfig = { mode: config?.mode === "team" ? "team" : "solo", n: choices.includes(n) ? n : initial };
  const time = SK_SECS[type];
  if (!time) return base;
  const secs = Number(config?.secs);
  return { ...base, secs: time.choices.includes(secs) ? secs : time.initial };
}

/** `order` is the turn order, which follows the seating chart. */
export function startSk(kind: SkType, config: SkConfig, order: string[], teams: TeamMap | null, now: number, rand: Rand, seen: SkSeen = {}): SkState {
  switch (kind) {
    case "gocha":
      return startGocha(config, order, teams, now, rand, seen);
    case "moji2":
      return startMoji2(config, order, teams, now, rand, seen.moji2);
    case "taku2":
      return startTaku2(config, order, teams, now, rand, seen.taku2);
    case "limit":
      return startLimit(config, order, teams, now, rand);
    case "ghost":
      return startGhost(config, order, teams, now, rand, seen);
    case "kakehoi":
      return startKakehoi(config, order, teams, now);
    case "kakejan":
      return startKakejan(config, order, teams, now, rand);
  }
}

/** One press by a player. `seq` is the screen it was made on; presses meant for an earlier one are ignored. */
export function actSk(g: SkState, playerId: string, players: string[], seq: number, a: SkAct, now: number, rand: Rand) {
  if (seq !== g.seq) return;
  if (g.kind === "moji2") {
    if (a.act === "mojiOut") moji2Out(g, a.id, a.turn, now);
    if (a.act === "mojiUndo") moji2Undo(g, now);
  } else if (g.kind === "taku2") {
    if (a.act !== "takuPick" || g.stage !== "ask" || taku2Who(g) !== playerId || (a.side !== 0 && a.side !== 1)) return;
    g.picked = a.side;
    taku2Show(g, now);
  } else if (g.kind === "limit") {
    if (a.act === "limit") limitAnswer(g, a.ok === true, now, rand);
  } else if (g.kind === "gocha" || g.kind === "ghost") {
    if ((a.act !== "gocha" && a.act !== "ghost") || a.act !== g.kind || g.stage !== "play" || g.answers[playerId]?.ok || !Array.isArray(a.picks)) return;
    if (now < g.startAt || now >= g.endsAt) return;
    const ms = now - g.startAt;
    if (g.kind === "gocha") {
      // A wrong word can be tried again until time is up.
      if (!gochaRight(g.qs[g.index], a.picks)) return;
      g.answers[playerId] = { ok: true, ms };
    } else {
      if (g.answers[playerId] || a.picks.length !== 2) return;
      g.answers[playerId] = { ok: ghostRight(g.qs[g.index], a.picks), ms };
    }
    if (players.every((id) => g.answers[id])) raceShow(g, now);
  } else if (g.kind === "kakehoi") {
    if (a.act !== "face" || g.revealed || !DIRS.includes(a.dir) || !kakehoiPickers(g).includes(playerId)) return;
    g.picks[playerId] = a.dir;
    if (kakehoiPickers(g).every((id) => g.picks[id])) kakehoiReveal(g, now, rand);
  } else {
    const side = janSideOf(g, playerId);
    if (!side) return;
    if (a.act === "janExtra" && g.stage === "extra" && side.extra === null && HANDS.includes(a.hand)) {
      side.extra = a.hand;
      if (allSides(g).every((s) => s.extra)) kakejanDeal(g, now, rand);
    } else if (a.act === "janPick" && g.stage === "pick" && side.pick === null && side.hand[a.index] !== undefined) {
      side.pick = a.index;
      if (allSides(g).every((s) => s.pick !== null)) kakejanShow(g, now, rand);
    }
  }
}

/** Moves on when a timer has run out. True when the game is over. */
export function tickSk(g: SkState, now: number, rand: Rand, oneLoss = false): boolean {
  switch (g.kind) {
    case "gocha":
      return raceTick(g, g.qs.length, (i) => GOCHA_MS[g.qs[i].level], now);
    case "ghost":
      return raceTick(g, g.qs.length, () => ghostMs(g.config), now);
    case "moji2":
      return moji2Tick(g, now, rand, oneLoss);
    case "taku2":
      return taku2Tick(g, now, rand, oneLoss);
    case "limit":
      return limitTick(g, now, rand, oneLoss);
    case "kakehoi":
      return kakehoiTick(g, now, rand);
    case "kakejan":
      return kakejanTick(g, now, rand);
  }
}

/** When phones should ask the server to move on. 0: nothing to wait for. */
export function skDue(g: SkState): number {
  if (g.kind === "moji2") return g.nextAt;
  if (g.kind === "limit" && g.stage === "turn") return g.endsAt + LIMIT_GRACE_MS;
  if (g.kind === "kakehoi" && g.revealed) return g.nextAt;
  return g.endsAt;
}

export function judgeSk(g: SkState, players: string[]) {
  switch (g.kind) {
    case "moji2":
    case "taku2":
    case "limit":
      return judgeSurvival(g, players);
    case "gocha":
    case "ghost":
      return judgePoints(g.scores, players, g.teams);
    case "kakehoi":
      return g.teams ? judgeTeams(g.teams, players, g.scores.A, g.scores.B) : judgePoints(g.scores, players, null);
    case "kakejan":
      return judgeKakejan(g, players);
  }
}

/** What one phone may see while playing. */
export function viewSk(g: SkState, viewer: string | null): SkState {
  switch (g.kind) {
    case "moji2":
      return { ...g, deck: [] };
    case "taku2":
      return { ...g, themes: [], options: g.stage === "ask" ? (g.options.map((o) => ({ ...o, value: null })) as Taku2State["options"]) : g.options };
    case "limit":
      return g;
    case "gocha": {
      const qs = g.qs.slice(0, g.index + 1).map((q, i) => (i === g.index && g.stage === "play" ? { ...q, word: "" } : q));
      return { ...g, qs };
    }
    case "ghost": {
      const qs = g.qs.slice(0, g.index + 1).map((q, i) => (i === g.index && g.stage === "play" ? { ...q, odd: [], note: "" } : q));
      if (g.stage === "show") return { ...g, qs };
      // Others can see that someone has answered, but not whether it was right.
      const answers = Object.fromEntries(Object.entries(g.answers).map(([id, x]) => [id, id === viewer ? x : { ok: false, ms: -1 }]));
      return { ...g, qs, answers };
    }
    case "kakehoi": {
      if (g.revealed) return g;
      const picks: KakehoiState["picks"] = viewer && g.picks[viewer] ? { [viewer]: g.picks[viewer] } : {};
      return { ...g, picks, waiting: kakehoiPickers(g).filter((id) => !g.picks[id]) };
    }
    case "kakejan": {
      // People watching see every hand, as the monitoring room does on TV.
      const player = viewer !== null && janSideOf(g, viewer) !== null;
      const groups = g.groups.map((group) => ({
        sides: group.sides.map((s): JanSide => {
          const decided = g.stage === "extra" ? s.extra !== null : s.pick !== null;
          if (!player || s.members.includes(viewer)) return { ...s, decided };
          return { ...s, dealt: [], extra: null, hand: s.hand.map(() => ""), pick: null, decided };
        }),
      }));
      return { ...g, groups };
    }
  }
}
