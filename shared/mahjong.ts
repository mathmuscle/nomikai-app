// ミニ麻雀: five tiles in hand, three colours of 1〜9, and two sets of three win.
// With 6 people or more, two or three share a hand.

import { shuffle } from "./party7";
import type { MahjongConfig, MahjongDiscard, MahjongHand, MahjongState, MahjongWin } from "./types";

type Rand = () => number;

export const MAHJONG_MIN = 2;
/** How often the 親 goes round everyone. 0: a single round. */
export const MAHJONG_LAP_CHOICES = [1, 2, 0] as const;
/** Everyone has their own hand up to this many people. It is also the most hands there can be. */
export const HANDS_MAX = 5;
export const HAND_SIZE = 5;
/** How many of each tile there are. */
export const COPIES = 4;
/** How many tiles can be drawn before the round ends with no winner: this many for each hand, and in all. */
export const DRAWS_EACH_MAX = 18;
export const DRAWS_MAX = 50;
/** A リーチ hand throws its drawn tile away by itself, after everyone has had time to see it come. */
export const AUTO_MS = 1_800;
/** Time for one turn. People who share a hand get longer, to talk it over. */
export const TURN_MS = 15_000;
export const SHARED_TURN_MS = 30_000;
/** Extra for the first turn of a round, when the tiles have only just been dealt. */
export const FIRST_TURN_MS = 5_000;
/** Someone who can win on a discard is given this long; then the win is taken for them. */
export const CLAIM_MS = 15_000;

export const COLORS = ["r", "b", "g"] as const;
export type TileColor = (typeof COLORS)[number];
export const COLOR_NAME: Record<TileColor, string> = { r: "赤", b: "青", g: "緑" };

export const colorOf = (t: string) => t[0] as TileColor;
export const numOf = (t: string) => Number(t[1]);
export const tileName = (t: string) => `${COLOR_NAME[colorOf(t)]}${numOf(t)}`;
/** Every different tile: "r1"〜"g9". */
export const KINDS: string[] = COLORS.flatMap((c) => [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `${c}${n}`));

export function sortTiles(tiles: string[]): string[] {
  return [...tiles].sort((a, b) => KINDS.indexOf(a) - KINDS.indexOf(b));
}

function without(tiles: string[], ...gone: string[]): string[] {
  const left = [...tiles];
  for (const t of gone) left.splice(left.indexOf(t), 1);
  return left;
}

function isSet(three: string[]): boolean {
  const [a, b, c] = sortTiles(three);
  if (a === b && b === c) return true;
  return colorOf(a) === colorOf(c) && colorOf(a) === colorOf(b) && numOf(b) === numOf(a) + 1 && numOf(c) === numOf(a) + 2;
}

/** Every way to split six tiles into two sets of three. Empty when it isn't a win. */
export function splits(six: string[]): [string[], string[]][] {
  if (six.length !== HAND_SIZE + 1) return [];
  const [first, ...rest] = sortTiles(six);
  const found = new Map<string, [string[], string[]]>();
  for (let i = 0; i < rest.length; i++)
    for (let j = i + 1; j < rest.length; j++) {
      const one = [first, rest[i], rest[j]];
      const two = rest.filter((_, k) => k !== i && k !== j);
      if (isSet(one) && isSet(two)) found.set(one.join(), [one, two]);
    }
  return [...found.values()];
}

export function canWin(six: string[]): boolean {
  return splits(six).length > 0;
}

/** The tiles that would complete these five. */
export function waitsOf(five: string[]): string[] {
  return KINDS.filter((t) => five.filter((x) => x === t).length < COPIES && canWin([...five, t]));
}

// ---------------- 点数 ----------------

export const BASE_POINTS = 10;
/** What declaring リーチ costs. The next winner takes it. */
export const STICK_POINTS = 10;
/** What a win by the 親 is multiplied by. */
export const DEALER_RATE = 1.5;

interface Winning {
  sets: [string[], string[]];
  tiles: string[];
  riichi: boolean;
  lucky: string;
}

const isTriple = (set: string[]) => set[0] === set[2];

/**
 * The bonuses, in the order shown. `count` is how many times a win earns it.
 * To add or drop one, change this list only: the rules text and the screens are made from it.
 */
export const BONUSES: { id: string; name: string; points: number; how: string; count: (w: Winning) => number }[] = [
  { id: "riichi", name: "リーチ", points: 10, how: "リーチを宣言してから上がる", count: (w) => Number(w.riichi) },
  { id: "lucky", name: "ラッキー牌", points: 10, how: "毎回1種類決まる当たりの牌を、上がりの6枚に入れる（1枚ごと）", count: (w) => w.tiles.filter((t) => t === w.lucky).length },
  {
    id: "colors",
    name: "色ちがい",
    points: 20,
    how: "色だけ違う同じ並びを2組（赤345と青345など）",
    count: ({ sets: [a, b] }) => Number(!isTriple(a) && !isTriple(b) && numOf(a[0]) === numOf(b[0]) && colorOf(a[0]) !== colorOf(b[0])),
  },
  { id: "flush", name: "一色", points: 30, how: "6枚とも同じ色", count: (w) => Number(w.tiles.every((t) => colorOf(t) === colorOf(w.tiles[0]))) },
  { id: "triples", name: "ゾロゾロ", points: 50, how: "2組とも同じ牌3枚", count: (w) => Number(w.sets.every(isTriple)) },
];

/** The bonuses in this game. リーチ is left out when the group plays without it. */
export function bonusesFor(config: MahjongConfig) {
  return BONUSES.filter((b) => b.id !== "riichi" || config.riichi);
}

/** What six winning tiles are worth, split the way that scores most. */
export function scoreWin(tiles: string[], riichi: boolean, lucky: string): Pick<MahjongWin, "sets" | "bonuses" | "points"> {
  const ways = splits(tiles).map((sets) => {
    const bonuses = BONUSES.map((b) => ({ name: b.name, points: b.points * b.count({ sets, tiles, riichi, lucky }) })).filter((b) => b.points > 0);
    return { sets, bonuses, points: bonuses.reduce((sum, b) => sum + b.points, BASE_POINTS) };
  });
  return ways.reduce((best, w) => (w.points > best.points ? w : best));
}

// ---------------- 進行 ----------------

/** Who shares a hand: neighbours in turn order, in twos and threes once there are too many for a hand each. */
export function shareHands(order: string[]): string[][] {
  if (order.length <= HANDS_MAX) return order.map((id) => [id]);
  const n = Math.min(HANDS_MAX, Math.floor(order.length / 2));
  let at = 0;
  return Array.from({ length: n }, (_, i) => {
    const size = Math.floor(order.length / n) + (i < order.length % n ? 1 : 0);
    return order.slice(at, (at += size));
  });
}

export function mahjongConfig(c: Partial<MahjongConfig> | null | undefined): MahjongConfig {
  const laps = c?.laps;
  return { laps: laps === 0 || laps === 2 ? laps : 1, riichi: c?.riichi !== false, safe: c?.safe !== false };
}

export function roundsOf(m: MahjongState): number {
  return m.config.laps === 0 ? 1 : m.config.laps * m.hands.length;
}

/** The 親, who draws first this round. */
export function dealerOf(m: MahjongState): number {
  return m.round % m.hands.length;
}

/** The 親 earns more only when everyone gets to be it equally often. */
export function dealerRate(config: MahjongConfig): number {
  return config.laps === 0 ? 1 : DEALER_RATE;
}

export function startMahjong(config: MahjongConfig, order: string[], now: number, rand: Rand): MahjongState {
  const m: MahjongState = {
    config,
    hands: shareHands(order).map((members) => ({ members, tiles: [], discards: [], riichi: false, paid: false, score: 0 })),
    round: 0,
    turn: 0,
    stage: "turn",
    drawn: null,
    wall: [],
    sticks: 0,
    lucky: "",
    claims: {},
    endsAt: 0,
    seq: 0,
    end: null,
  };
  if (order.length > 0) deal(m, now, rand);
  return m;
}

function deal(m: MahjongState, now: number, rand: Rand) {
  const tiles = shuffle(KINDS.flatMap((t) => Array<string>(COPIES).fill(t)), rand);
  m.lucky = KINDS[Math.floor(rand() * KINDS.length)];
  for (const h of m.hands) {
    h.tiles = sortTiles(tiles.splice(0, HAND_SIZE));
    h.discards = [];
    h.riichi = false;
    h.paid = false;
  }
  m.wall = tiles.slice(0, m.hands.length * Math.min(DRAWS_EACH_MAX, Math.floor(DRAWS_MAX / m.hands.length)));
  m.end = null;
  m.turn = dealerOf(m);
  draw(m, now);
}

export function handOf(m: MahjongState, id: string | null): number {
  return m.hands.findIndex((h) => id !== null && h.members.includes(id));
}

/** Whether the hand whose turn it is has just drawn a winning tile. */
export function canDrawWin(m: MahjongState): boolean {
  return m.stage === "turn" && m.drawn !== null && canWin([...m.hands[m.turn].tiles, m.drawn]);
}

/** How long the stage the game is at lasts. */
export function stageMs(m: MahjongState): number {
  if (m.stage === "auto") return AUTO_MS;
  if (m.stage === "claim") return CLAIM_MS;
  if (m.stage === "end") return 0;
  const first = m.hands.every((h) => h.discards.length === 0);
  return (m.hands[m.turn].members.length > 1 ? SHARED_TURN_MS : TURN_MS) + (first ? FIRST_TURN_MS : 0);
}

function draw(m: MahjongState, now: number) {
  m.seq++;
  m.claims = {};
  m.endsAt = 0;
  if (m.wall.length === 0) {
    m.stage = "end";
    m.drawn = null;
    m.end = { wins: [], from: null, delta: sticksPaid(m) };
    return;
  }
  m.drawn = m.wall.shift()!;
  m.stage = "turn";
  if (m.hands[m.turn].riichi && !canDrawWin(m)) m.stage = "auto";
  m.endsAt = now + stageMs(m);
}

/** Whether a hand may win on someone else's discard. */
export function canClaim(m: MahjongState, hand: number, tile: string): boolean {
  const h = m.hands[hand];
  if (m.config.safe && h.discards.some((d) => d.tile === tile)) return false;
  return canWin([...h.tiles, tile]);
}

/** Whether リーチ can be declared with this tile: it leaves the hand one short of winning, with tiles left to draw. */
export function canRiichi(m: MahjongState, tile: string): boolean {
  const h = m.hands[m.turn];
  if (!m.config.riichi || h.riichi || m.drawn === null || m.wall.length === 0) return false;
  return waitsOf(without([...h.tiles, m.drawn], tile)).length > 0;
}

/** Throws a tile away for the hand whose turn it is. False when that isn't allowed. */
export function discardMahjong(m: MahjongState, tile: string, riichi: boolean, now: number): boolean {
  const h = m.hands[m.turn];
  if ((m.stage !== "turn" && m.stage !== "auto") || m.drawn === null) return false;
  const all = [...h.tiles, m.drawn];
  if (!all.includes(tile) || (h.riichi && tile !== m.drawn) || (riichi && !canRiichi(m, tile))) return false;
  h.tiles = sortTiles(without(all, tile));
  h.riichi ||= riichi;
  const thrown: MahjongDiscard = riichi ? { tile, riichi } : { tile };
  h.discards.push(thrown);
  m.drawn = null;
  const claimers = m.hands.map((_, i) => i).filter((i) => i !== m.turn && canClaim(m, i, tile));
  if (claimers.length === 0) {
    nextTurn(m, now);
    return true;
  }
  m.seq++;
  m.stage = "claim";
  m.claims = Object.fromEntries(claimers.map((i) => [i, null]));
  m.endsAt = now + stageMs(m);
  return true;
}

function nextTurn(m: MahjongState, now: number) {
  // The リーチ棒 is put down only once nobody has won on the tile リーチ was declared with.
  const h = m.hands[m.turn];
  if (h.discards.at(-1)?.riichi) {
    h.paid = true;
    h.score -= STICK_POINTS;
    m.sticks++;
  }
  m.turn = (m.turn + 1) % m.hands.length;
  draw(m, now);
}

export function winOnDraw(m: MahjongState): boolean {
  if (!canDrawWin(m)) return false;
  endRound(m, [m.turn], m.drawn!, null);
  return true;
}

/** Answers for a hand that can win on the last discard. Everyone who can is waited for, and they can win together. */
export function claimMahjong(m: MahjongState, hand: number, take: boolean, now: number): boolean {
  if (m.stage !== "claim" || m.claims[hand] !== null) return false;
  m.claims[hand] = take;
  const answers = Object.entries(m.claims);
  if (answers.some(([, a]) => a === null)) return true;
  const winners = answers.filter(([, a]) => a).map(([i]) => Number(i));
  if (winners.length === 0) nextTurn(m, now);
  else endRound(m, winners, m.hands[m.turn].discards.at(-1)!.tile, m.turn);
  return true;
}

/** What this hand would win with `tile`, with the 親's extra. */
export function worth(m: MahjongState, hand: number, tiles: string[], tile: string, riichi: boolean): Omit<MahjongWin, "hand" | "tile" | "sticks"> {
  const scored = scoreWin([...tiles, tile], riichi, m.lucky);
  const rate = hand === dealerOf(m) ? dealerRate(m.config) : 1;
  return { ...scored, points: scored.points * rate, dealer: rate > 1 };
}

function sticksPaid(m: MahjongState): number[] {
  return m.hands.map((h) => (h.paid ? -STICK_POINTS : 0));
}

/** Each win is worth its points from every other hand; whoever threw the tile pays for all of them alone. The リーチ棒 go to the first winner in turn order. */
function endRound(m: MahjongState, winners: number[], tile: string, from: number | null) {
  const others = m.hands.length - 1;
  const delta = m.hands.map(() => 0);
  const n = m.hands.length;
  const order = [...winners].sort((a, b) => ((a - m.turn + n) % n) - ((b - m.turn + n) % n));
  const wins = order.map((hand, k): MahjongWin => {
    const h = m.hands[hand];
    const win = { hand, tile, ...worth(m, hand, h.tiles, tile, h.riichi), sticks: k === 0 ? m.sticks * STICK_POINTS : 0 };
    delta[hand] += win.points * others + win.sticks;
    if (from !== null) delta[from] -= win.points * others;
    else delta.forEach((_, i) => i !== hand && (delta[i] -= win.points));
    return win;
  });
  m.hands.forEach((h, i) => (h.score += delta[i]));
  m.sticks = 0;
  m.seq++;
  m.stage = "end";
  m.endsAt = 0;
  m.drawn = null;
  // What was put down this round has already left the scores.
  const paid = sticksPaid(m);
  m.end = { wins, from, delta: delta.map((d, i) => d + paid[i]) };
}

/** On to the next round. False when that was the last one. */
export function nextMahjong(m: MahjongState, now: number, rand: Rand): boolean {
  if (m.round + 1 >= roundsOf(m)) return false;
  m.round++;
  deal(m, now, rand);
  return true;
}

/** Does what the time limit says, once it is up. */
export function tickMahjong(m: MahjongState, now: number) {
  if (!m.endsAt || now < m.endsAt) return;
  if (m.stage === "auto") discardMahjong(m, m.drawn!, false, now);
  else if (m.stage === "turn" && !winOnDraw(m)) discardMahjong(m, m.drawn!, false, now);
  else if (m.stage === "claim") for (const i of Object.keys(m.claims)) claimMahjong(m, Number(i), true, now);
}

/** The people being waited for, one group for each hand. */
export function mahjongWaiting(m: MahjongState): string[][] {
  if (m.stage === "turn") return [m.hands[m.turn].members];
  if (m.stage === "claim") return Object.keys(m.claims).filter((i) => m.claims[Number(i)] === null).map((i) => m.hands[Number(i)].members);
  return [];
}

/** Plays for hands whose phones are all offline: wins if they can, otherwise throws away the tile just drawn. */
export function skipMahjong(m: MahjongState, ids: string[], now: number) {
  if (m.stage === "claim") {
    for (const i of Object.keys(m.claims).map(Number)) if (m.hands[i].members.some((id) => ids.includes(id))) claimMahjong(m, i, true, now);
  } else if (m.stage === "turn" && !winOnDraw(m)) discardMahjong(m, m.drawn!, false, now);
}

/** Every player's score: everyone who shares a hand has the same. */
export function mahjongScores(m: MahjongState): Record<string, number> {
  return Object.fromEntries(m.hands.flatMap((h) => h.members.map((id) => [id, h.score])));
}

/** What one phone may see: its own tiles, everyone's discards, and every hand once the round is over. */
export function viewMahjong(m: MahjongState, viewer: string | null): MahjongState {
  const mine = handOf(m, viewer);
  const hide = (h: MahjongHand, i: number) => (i === mine || m.stage === "end" ? h : { ...h, tiles: h.tiles.map(() => "") });
  return {
    ...m,
    hands: m.hands.map(hide),
    wall: m.wall.map(() => ""),
    drawn: m.drawn !== null && m.turn !== mine ? "" : m.drawn,
    claims: mine in m.claims ? { [mine]: m.claims[mine] } : {},
  };
}
