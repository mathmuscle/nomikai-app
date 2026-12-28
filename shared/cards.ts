// Card games: ババ抜き, 七並べ and ダウト (大富豪 is in daifugo.ts). Cards are "S1"〜"C13" (suit + rank) and "JK".
// Each phone sees only its own hand; publicView blanks the rest.

import type { BabaState, DoubtLog, DoubtState, NanaState } from "./types";
import { shuffle } from "./party7";

type Rand = () => number;

export const SUITS = ["S", "H", "D", "C"] as const;
export const JOKER = "JK";
export const SUIT_MARK: Record<string, string> = { S: "♠", H: "♥", D: "♦", C: "♣" };
const RANK_LABEL = ["", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];

export function rankLabel(r: number): string {
  return RANK_LABEL[r] ?? "";
}

export function fullDeck(joker = false): string[] {
  const d = SUITS.flatMap((s) => Array.from({ length: 13 }, (_, i) => `${s}${i + 1}`));
  return joker ? [...d, JOKER] : d;
}

export function rankOf(c: string): number {
  return c === JOKER ? 0 : Number(c.slice(1));
}
export function suitOf(c: string): string {
  return c === JOKER ? "" : c[0];
}

export function deal(deck: string[], players: string[]): Record<string, string[]> {
  const hands: Record<string, string[]> = Object.fromEntries(players.map((id) => [id, []]));
  if (players.length === 0) return hands;
  deck.forEach((c, i) => hands[players[i % players.length]].push(c));
  return hands;
}

/** Sorts a hand by rank then suit, for showing. 大富豪 passes its own strength order. */
export function sortHand(hand: string[], strength: (c: string) => number = rankOf): string[] {
  return [...hand].sort((a, b) => strength(a) - strength(b) || SUITS.indexOf(suitOf(a) as never) - SUITS.indexOf(suitOf(b) as never));
}

export function nextActive(order: string[], from: string, out: string[]): string {
  const i = order.indexOf(from);
  for (let k = 1; k <= order.length; k++) {
    const id = order[(i + k) % order.length];
    if (!out.includes(id)) return id;
  }
  return from;
}

// ---------------- ババ抜き ----------------

export const BABA_MIN = 3;
export const BABA_MAX = 8;
/** The draw scene: the card slides over face down, then opens. */
export const BABA_SLIDE_MS = 1200;

/** Length of the whole draw scene. Pairs and going out get a little longer to read. */
export function babaSceneMs(last: NonNullable<BabaState["last"]>): number {
  return last.match || last.out.length > 0 ? 3800 : 3000;
}

/** Drops pairs of the same rank. The joker never pairs. */
export function dropPairs(hand: string[]): string[] {
  const out: string[] = [];
  for (const c of hand) {
    const j = out.findIndex((x) => x !== JOKER && c !== JOKER && rankOf(x) === rankOf(c));
    if (j >= 0) out.splice(j, 1);
    else out.push(c);
  }
  return out;
}

export function startBaba(players: string[], rand: Rand): BabaState {
  const order = [...players];
  const hands = deal(shuffle(fullDeck(true), rand), order);
  for (const id of order) hands[id] = shuffle(dropPairs(hands[id]), rand);
  const finished = order.filter((id) => hands[id].length === 0);
  const turn = order.find((id) => !finished.includes(id)) ?? order[0];
  return { order, hands, turn, finished, aim: null, draws: 0, showUntil: 0, last: null };
}

export function babaTarget(b: BabaState): string {
  return nextActive([...b.order].reverse(), b.turn, b.finished);
}

/** While one of their cards is lifted, whoever is being drawn from can't touch their hand. */
export function babaLocked(b: BabaState, id: string): boolean {
  return b.aim != null && id === babaTarget(b);
}

export function babaActive(b: BabaState): string[] {
  return b.order.filter((id) => !b.finished.includes(id));
}

export function drawBaba(b: BabaState, index: number, now: number, rand: Rand) {
  const from = babaTarget(b);
  const to = b.turn;
  const of = b.hands[from].length;
  const [card] = b.hands[from].splice(index, 1);
  const pairAt = card === JOKER ? -1 : b.hands[to].findIndex((x) => x !== JOKER && rankOf(x) === rankOf(card));
  let match: string | null = null;
  if (pairAt >= 0) {
    match = b.hands[to][pairAt];
    b.hands[to].splice(pairAt, 1);
  } else {
    b.hands[to].splice(Math.floor(rand() * (b.hands[to].length + 1)), 0, card);
  }
  const out = [from, to].filter((id) => b.hands[id].length === 0 && !b.finished.includes(id));
  b.finished.push(...out);
  b.last = { from, to, card, match, out, index, of };
  b.aim = null;
  b.draws = (b.draws ?? 0) + 1;
  // A bit shorter than the scene on the phones, so a tap right after it is never refused.
  b.showUntil = now + babaSceneMs(b.last) - 500;
  if (babaActive(b).length > 1) b.turn = nextActive(b.order, to, b.finished);
}

// ---------------- 七並べ ----------------

export const NANA_MIN = 3;
export const NANA_MAX = 8;
export const NANA_PASSES = 3;

export function startNana(players: string[], rand: Rand): NanaState {
  const order = [...players];
  const hands = deal(shuffle(fullDeck(), rand), order);
  const board: string[] = [];
  let first = order[0];
  for (const id of order) {
    const sevens = hands[id].filter((c) => rankOf(c) === 7);
    if (sevens.includes("D7")) first = id;
    board.push(...sevens);
    hands[id] = hands[id].filter((c) => rankOf(c) !== 7);
  }
  const finished = order.filter((id) => hands[id].length === 0);
  // The one who had ♦7 starts; then turns go in order.
  const turn = finished.includes(first) ? nextActive(order, first, finished) : first;
  return { order, hands, board, turn, passes: Object.fromEntries(order.map((id) => [id, 0])), finished, busted: [], last: null };
}

export function nanaPlayable(board: string[], c: string): boolean {
  if (board.includes(c)) return false;
  const s = suitOf(c);
  const r = rankOf(c);
  return board.includes(`${s}${r - 1}`) || board.includes(`${s}${r + 1}`);
}

export function nanaOut(n: NanaState): string[] {
  return [...n.finished, ...n.busted];
}

export function nanaActive(n: NanaState): string[] {
  return n.order.filter((id) => !nanaOut(n).includes(id));
}

export function playNana(n: NanaState, id: string, card: string) {
  n.hands[id] = n.hands[id].filter((c) => c !== card);
  n.board.push(card);
  n.last = { id, card };
  if (n.hands[id].length === 0) n.finished.push(id);
  n.turn = nextActive(n.order, id, nanaOut(n));
}

/** A 4th pass puts you out: your cards go on the board. */
export function passNana(n: NanaState, id: string) {
  if (n.passes[id] >= NANA_PASSES) {
    n.board.push(...n.hands[id]);
    n.hands[id] = [];
    n.busted.push(id);
    n.last = { id, card: null, busted: true };
  } else {
    n.passes[id]++;
    n.last = { id, card: null };
  }
  n.turn = nextActive(n.order, id, nanaOut(n));
}

/** `oneLoss`: the first to go bust ends it. */
export function nanaOver(n: NanaState, oneLoss = false): boolean {
  return nanaActive(n).length <= 1 || (oneLoss && n.busted.length > 0);
}

/** Ended by going bust, everyone else wins. Otherwise the first to finish wins and the last place loses. */
export function judgeNana(n: NanaState, oneLoss = false): { winners: string[]; losers: string[] } {
  if (oneLoss && n.busted.length > 0) return { winners: n.order.filter((id) => !n.busted.includes(id)), losers: [...n.busted] };
  const ranking = nanaRanking(n);
  return { winners: ranking.slice(0, 1), losers: ranking.slice(-1) };
}

/** Best first: finished in order, then whoever is still holding cards, then the busted (earliest busted last). */
export function nanaRanking(n: NanaState): string[] {
  return [...n.finished, ...nanaActive(n), ...[...n.busted].reverse()];
}

// ---------------- ダウト ----------------

export const DOUBT_MIN = 3;
export const DOUBT_MAX = 8;
export const DOUBT_WINDOW_MS = 6_000;
/** After a call: who called whom, then the cards open. The next player's turn comes when someone presses 次へ. */
export const DOUBT_OPEN_MS = 1_300;
/** Cards each at the start; the rest of the deck stays out of the game. */
export const DOUBT_HAND = 7;
/** Roughly how many turns a whole game may take, whatever the number of players. */
const DOUBT_TURNS = 30;

export function doubtHandSize(players: number): number {
  return Math.min(DOUBT_HAND, Math.floor(52 / Math.max(1, players)));
}
export function doubtLaps(players: number): number {
  return Math.min(8, Math.round(DOUBT_TURNS / Math.max(1, players)));
}
const DOUBT_LOG = 4;

export function startDoubt(players: string[], rand: Rand): DoubtState {
  const order = [...players];
  const cards = shuffle(fullDeck(), rand).slice(0, doubtHandSize(order.length) * order.length);
  return { order, hands: deal(cards, order), turn: 0, expect: 1, pile: [], play: null, windowEndsAt: 0, lastDoubt: null, calls: 0, showing: false, showUntil: 0, log: [], passed: [], laps: doubtLaps(order.length), over: false, winner: null };
}

export function doubtTurn(d: DoubtState): string {
  return d.order[d.turn % d.order.length];
}

export function playDoubt(d: DoubtState, id: string, cards: string[], now: number) {
  d.hands[id] = d.hands[id].filter((c) => !cards.includes(c));
  d.pile.push(...cards);
  d.play = { id, cards, claim: d.expect };
  d.windowEndsAt = now + DOUBT_WINDOW_MS;
  d.passed = [];
  d.lastDoubt = null;
}

/** Which turn each (1〜laps) is being played now. */
export function doubtLap(d: DoubtState): number {
  return Math.min(d.laps, Math.floor(d.turn / d.order.length) + 1);
}

/** On to the next player, or the end: this player is out of cards, or that was the last turn. */
function advanceDoubt(d: DoubtState, played: string) {
  if (d.hands[played].length === 0) {
    d.winner = played;
    d.over = true;
    return;
  }
  d.turn++;
  d.expect = (d.expect % 13) + 1;
  if (d.turn >= d.laps * d.order.length) d.over = true;
}

/** The number this player will have to claim on their next turn, and how many turns away it is (0 = now). */
export function doubtNext(d: DoubtState, id: string): { rank: number; away: number } {
  const n = d.order.length;
  let away = (d.order.indexOf(id) - (d.turn % n) + n) % n;
  if (away === 0 && d.play) away = n;
  return { rank: ((d.expect - 1 + away) % 13) + 1, away };
}

function logDoubt(d: DoubtState, entry: DoubtLog) {
  d.log = [entry, ...(d.log ?? [])].slice(0, DOUBT_LOG);
}

/** Ends the doubt window with nobody calling. */
export function passDoubtWindow(d: DoubtState) {
  const p = d.play!;
  logDoubt(d, { player: p.id, claim: p.claim, count: p.cards.length, doubter: null, lie: false, taker: null, took: 0 });
  d.play = null;
  advanceDoubt(d, p.id);
}

/** The cards of a ダウト have been seen: on to the next player. */
export function closeDoubtScene(d: DoubtState) {
  d.showing = false;
}

export function callDoubt(d: DoubtState, doubter: string, now: number) {
  const p = d.play!;
  const lie = p.cards.some((c) => rankOf(c) !== p.claim);
  const taker = lie ? p.id : doubter;
  d.hands[taker].push(...d.pile);
  d.lastDoubt = { doubter, player: p.id, lie, taker, cards: p.cards, count: d.pile.length };
  logDoubt(d, { player: p.id, claim: p.claim, count: p.cards.length, doubter, lie, taker, took: d.pile.length });
  d.calls = (d.calls ?? 0) + 1;
  d.showing = true;
  // A bit shorter than on the phones, so a tap right after the cards open is never ignored.
  d.showUntil = now + DOUBT_OPEN_MS - 500;
  d.pile = [];
  d.play = null;
  advanceDoubt(d, p.id);
}
