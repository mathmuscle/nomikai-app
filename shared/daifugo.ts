// 大富豪, with local rules that can each be turned on for a game.

import { deal, fullDeck, JOKER, nextActive, rankLabel, rankOf, sortHand, suitOf } from "./cards";
import { shuffle } from "./party7";
import type { DaifugoRules, DaifugoState, DaifugoStepKind } from "./types";

type Rand = () => number;

export const DAIFUGO_MIN = 3;
export const DAIFUGO_TURN_MS = 30_000;

export const DAIFUGO_RULE_KEYS = ["revolution", "eight", "stairs", "lock", "jback", "joker", "spade3", "skip5", "give7", "drop10", "bombQ", "foul", "fall", "swap", "timer"] as const satisfies readonly (keyof DaifugoRules)[];

/** Every rule as a plain on or off. Anything not clearly on is off. */
export function daifugoRules(c: Partial<DaifugoRules> | null | undefined): DaifugoRules {
  const rules = Object.fromEntries(DAIFUGO_RULE_KEYS.map((k) => [k, c?.[k] === true])) as unknown as DaifugoRules;
  return { ...rules, spade3: rules.spade3 && rules.joker }; // there is nothing to beat without a joker
}

const JOKER_STRENGTH = 13;

/** 3 is weakest, then 4 … K, A, 2, and the joker is strongest. */
export function strength(c: string): number {
  return c === JOKER ? JOKER_STRENGTH : (rankOf(c) + 10) % 13;
}

/** True while weak numbers beat strong ones. 革命 and Jバック together cancel out. */
export function daifugoReversed(f: DaifugoState): boolean {
  return !!f.revolution !== !!f.jback;
}

export function daifugoOut(f: DaifugoState): string[] {
  return [...f.finished, ...(f.bottom ?? []).map((b) => b.id)];
}

export function daifugoActive(f: DaifugoState): string[] {
  const out = daifugoOut(f);
  return f.order.filter((id) => !out.includes(id));
}

/** What some cards are when played together: the same number, or a 階段 whose weakest card has strength `low`. */
type Meld = { run: false; power: number } | { run: true; low: number };

function meldOf(cards: string[], stairs: boolean, reversed: boolean): Meld | null {
  if (cards.length === 0) return null;
  const real = cards.filter((c) => c !== JOKER);
  if (real.length === 0) return { run: false, power: JOKER_STRENGTH };
  if (real.every((c) => rankOf(c) === rankOf(real[0]))) return { run: false, power: strength(real[0]) };
  if (!stairs || cards.length < 3 || !real.every((c) => suitOf(c) === suitOf(real[0]))) return null;
  const powers = real.map(strength);
  const low = Math.min(...powers);
  const high = Math.max(...powers);
  if (high - low >= cards.length) return null;
  // A joker that isn't filling a gap goes on whichever end makes the 階段 stronger, if there is room.
  const spare = high - low + 1 < cards.length;
  const below = spare && low > 0 && (reversed || high === JOKER_STRENGTH - 1);
  return { run: true, low: below ? low - 1 : low };
}

function isSpade3Return(f: DaifugoState, cards: string[]): boolean {
  return !!f.rules?.spade3 && cards.length === 1 && cards[0] === "S3" && f.field?.cards.length === 1 && f.field.cards[0] === JOKER;
}

/** The number each played card counts as, so a joker sets off the effect of the card it stands in for. */
function ranksPlayed(cards: string[], meld: Meld): number[] {
  const rank = (power: number) => ((power + 2) % 13) + 1;
  if (meld.run) return cards.map((_, i) => rank(meld.low + i));
  return meld.power === JOKER_STRENGTH ? [] : cards.map(() => rank(meld.power));
}

export function canPlayDaifugo(f: DaifugoState, cards: string[]): boolean {
  const reversed = daifugoReversed(f);
  const stairs = !!f.rules?.stairs;
  const meld = meldOf(cards, stairs, reversed);
  if (!meld) return false;
  if (!f.field) return true;
  if (cards.length !== f.field.cards.length) return false;
  if (isSpade3Return(f, cards)) return true;
  if (f.lock && !cards.every((c) => c === JOKER || f.lock!.includes(suitOf(c)))) return false;
  const on = meldOf(f.field.cards, stairs, reversed);
  if (!on || on.run !== meld.run) return false;
  if (meld.run) {
    const low = f.field.low ?? (on as { low: number }).low;
    return reversed ? meld.low < low : meld.low > low;
  }
  const power = (on as { power: number }).power;
  if (power === JOKER_STRENGTH) return false;
  if (meld.power === JOKER_STRENGTH) return true;
  return reversed ? meld.power < power : meld.power > power;
}

/** Whether going out on these cards is a foul. */
export function daifugoFoul(f: DaifugoState, cards: string[]): boolean {
  if (!f.rules?.foul) return false;
  const strongest = f.revolution ? 3 : 2;
  return cards.some((c) => c === JOKER || rankOf(c) === strongest || (f.rules!.eight && rankOf(c) === 8));
}

/** Played cards in order, with a joker where it stands in a 階段. */
function laidOut(cards: string[], meld: Meld): string[] {
  const sorted = sortHand(cards, strength);
  if (!meld.run || !cards.includes(JOKER)) return sorted;
  return cards.map((_, i) => sorted.find((c) => c !== JOKER && strength(c) === meld.low + i) ?? JOKER);
}

/**
 * Deals and picks who starts. `before` is last game's ranking when the same people play again,
 * which カード交換 and 都落ち need.
 */
export function startDaifugo(players: string[], rand: Rand, rules: DaifugoRules, now: number, before: string[] | null = null): DaifugoState {
  const order = shuffle(players, rand);
  const hands = deal(shuffle(fullDeck(rules.joker), rand), order);
  const swaps: NonNullable<DaifugoState["swaps"]> = [];
  if (rules.swap && before) {
    const pairs = [{ rich: before[0], poor: before[before.length - 1], n: 2 }];
    if (before.length >= 4) pairs.push({ rich: before[1], poor: before[before.length - 2], n: 1 });
    for (const { rich, poor, n } of pairs) {
      const down = sortHand(hands[rich], strength).slice(0, n);
      const up = sortHand(hands[poor], strength).slice(-n);
      hands[rich] = [...hands[rich].filter((c) => !down.includes(c)), ...up];
      hands[poor] = [...hands[poor].filter((c) => !up.includes(c)), ...down];
      swaps.push({ from: poor, to: rich, cards: up, at: 0 }, { from: rich, to: poor, cards: down, at: 0 });
    }
  }
  return {
    rules,
    order,
    hands,
    turn: order.find((id) => hands[id].includes("D3")) ?? order[0] ?? "",
    field: null,
    passed: [],
    finished: [],
    bottom: [],
    last: null,
    revolution: false,
    jback: false,
    lock: null,
    king: before?.[0] ?? null,
    swaps,
    step: null,
    turns: 0,
    turnEndsAt: rules.timer ? now + DAIFUGO_TURN_MS : 0,
  };
}

export function playDaifugo(f: DaifugoState, id: string, cards: string[], now: number) {
  const { rules } = f;
  const meld = meldOf(cards, !!rules?.stairs, daifugoReversed(f))!;
  const ranks = ranksPlayed(cards, meld);
  const count = (rank: number) => ranks.filter((r) => r === rank).length;
  const foul = daifugoFoul(f, cards);
  const spade3 = isSpade3Return(f, cards);
  const notes: string[] = [];
  const suits = (cs: string[]) => [...new Set(cs.map(suitOf))].sort().join("");
  if (rules?.lock && !f.lock && f.field && ![...f.field.cards, ...cards].includes(JOKER) && suits(f.field.cards) === suits(cards)) {
    f.lock = [...suits(cards)];
    notes.push("しばり");
  }
  f.hands[id] = f.hands[id].filter((c) => !cards.includes(c));
  f.field = { cards: laidOut(cards, meld), by: id, ...(meld.run ? { low: meld.low } : {}) };
  f.passed = [];
  f.last = { id, cards: f.field.cards, notes };
  if (rules?.revolution && !meld.run && cards.length >= 4) {
    f.revolution = !f.revolution;
    notes.push(f.revolution ? "革命" : "革命返し");
  }
  if (rules?.jback && !f.jback && count(11) > 0) {
    f.jback = true;
    notes.push("Jバック");
  }
  if (spade3) notes.push("スペ3返し");
  const eight = !!rules?.eight && count(8) > 0;
  if (eight) notes.push("8切り");
  const skip = rules?.skip5 ? count(5) : 0;
  if (skip) notes.push(`${skip}人スキップ`);
  const queue: { kind: DaifugoStepKind; n: number }[] = [];
  if (rules?.give7 && count(7)) queue.push({ kind: "give", n: count(7) });
  if (rules?.drop10 && count(10)) queue.push({ kind: "drop", n: count(10) });
  if (rules?.bombQ && count(12)) queue.push({ kind: "bomb", n: count(12) });
  f.step = { queue, cut: eight || spade3, skip };
  if (f.hands[id].length === 0) goOut(f, id, foul);
  nextStep(f, id, now);
}

/** Takes someone with an empty hand out of the game, to the top places or, after a foul, the bottom. */
function goOut(f: DaifugoState, id: string, foul: boolean) {
  const notes = (f.last!.notes ??= []);
  if (foul) {
    (f.bottom ??= []).push({ id, why: "foul" });
    notes.push("反則あがり");
    return;
  }
  f.finished.push(id);
  if (f.finished.length === 1 && f.rules?.fall && f.king && f.king !== id && dropKing(f, f.king)) notes.push("都落ち");
}

/** Waits for the player's next choice, or moves the turn on when there is none left (or they have gone out). */
function nextStep(f: DaifugoState, id: string, now: number) {
  const { queue, cut, skip } = f.step!;
  const active = daifugoActive(f);
  if (queue.length > 0 && active.includes(id) && active.length > 1) {
    startTurn(f, now);
    return;
  }
  f.step = null;
  if (active.length <= 1) return;
  const out = daifugoOut(f);
  if (cut) {
    clearField(f);
    f.turn = active.includes(id) ? id : nextActive(f.order, id, out);
    startTurn(f, now);
    return;
  }
  // Being skipped is the same as passing: they are back once someone else plays.
  let at = id;
  for (let i = 0; i < skip; i++) {
    at = nextActive(f.order, at, out);
    if (at === id || f.passed.includes(at)) break;
    f.passed.push(at);
  }
  advanceDaifugo(f, id, now);
}

/** Who gets the cards of a 7渡し. */
export function daifugoReceiver(f: DaifugoState): string {
  return nextActive(f.order, f.turn, daifugoOut(f));
}

/** Carries out the choice being waited for. False when the answer isn't allowed. */
export function stepDaifugo(f: DaifugoState, answer: { cards?: string[]; ranks?: number[] }, now: number): boolean {
  const step = f.step?.queue[0];
  if (!step) return false;
  const id = f.turn;
  const notes = (f.last!.notes ??= []);
  if (step.kind === "bomb") {
    const ranks = [...new Set(answer.ranks ?? [])].filter((r) => Number.isInteger(r) && r >= 1 && r <= 13);
    if (ranks.length > step.n) return false;
    f.step!.queue.shift();
    if (ranks.length > 0) notes.push(`Qボンバー「${ranks.map(rankLabel).join("・")}」`);
    // The bomber first, then in turn order, for anyone whose hand this empties.
    const from = f.order.indexOf(id);
    for (const p of [...f.order.slice(from), ...f.order.slice(0, from)]) {
      if (daifugoOut(f).includes(p)) continue;
      f.hands[p] = f.hands[p].filter((c) => c === JOKER || !ranks.includes(rankOf(c)));
      if (f.hands[p].length === 0) goOut(f, p, false);
    }
  } else {
    const cards = [...new Set(answer.cards ?? [])];
    if (cards.length > step.n || !cards.every((c) => f.hands[id].includes(c))) return false;
    f.step!.queue.shift();
    f.hands[id] = f.hands[id].filter((c) => !cards.includes(c));
    if (step.kind === "give" && cards.length > 0) {
      const to = daifugoReceiver(f);
      f.hands[to].push(...cards);
      f.swaps = [...(f.swaps ?? []), { from: id, to, cards, at: f.turns ?? 0 }];
      notes.push(`7渡し ${cards.length}枚`);
    } else if (cards.length > 0) {
      notes.push(`10捨て ${cards.length}枚`);
    }
    if (f.hands[id].length === 0) goOut(f, id, false);
  }
  nextStep(f, id, now);
  return true;
}

/** 都落ち: last game's 大富豪 goes straight to last place. False when they had already gone out by a foul. */
function dropKing(f: DaifugoState, king: string): boolean {
  const already = (f.bottom ?? []).some((b) => b.id === king);
  f.bottom = [{ id: king, why: "fall" }, ...(f.bottom ?? []).filter((b) => b.id !== king)];
  return !already;
}

export function passDaifugo(f: DaifugoState, id: string, now: number) {
  f.passed.push(id);
  f.last = { id, cards: null };
  advanceDaifugo(f, id, now);
}

/** Takes the turn of someone who ran out of time. */
export function dropLateDaifugo(f: DaifugoState, now: number): boolean {
  if (!f.turnEndsAt || now < f.turnEndsAt) return false;
  forceDaifugo(f, now);
  return true;
}

/** Takes the turn for whoever is up: nothing chosen, a pass, or their weakest card on an empty field. */
export function forceDaifugo(f: DaifugoState, now: number) {
  if (f.step) stepDaifugo(f, {}, now);
  else if (f.field) passDaifugo(f, f.turn, now);
  else playDaifugo(f, f.turn, sortHand(f.hands[f.turn], (c) => (c !== JOKER && f.revolution ? -strength(c) : strength(c))).slice(0, 1), now);
}

function clearField(f: DaifugoState) {
  f.field = null;
  f.passed = [];
  f.jback = false;
  f.lock = null;
}

function startTurn(f: DaifugoState, now: number) {
  f.turns = (f.turns ?? 0) + 1;
  f.turnEndsAt = f.rules?.timer ? now + DAIFUGO_TURN_MS : 0;
}

/** Next player; if everyone else has passed on the field, it clears and its owner (or the next one) leads. */
function advanceDaifugo(f: DaifugoState, from: string, now: number) {
  const active = daifugoActive(f);
  if (active.length <= 1) return;
  startTurn(f, now);
  const out = daifugoOut(f);
  if (f.field) {
    const waiting = active.filter((id) => id !== f.field!.by && !f.passed.includes(id));
    if (waiting.length === 0) {
      const owner = f.field.by;
      clearField(f);
      f.turn = active.includes(owner) ? owner : nextActive(f.order, owner, out);
      return;
    }
  }
  let next = nextActive(f.order, from, out);
  while (f.passed.includes(next) && next !== from) next = nextActive(f.order, next, out);
  f.turn = next;
}

export function daifugoRanking(f: DaifugoState): string[] {
  return [...f.finished, ...daifugoActive(f), ...(f.bottom ?? []).map((b) => b.id).reverse()];
}

export function daifugoTitle(place: number, total: number): string {
  if (place === 0) return "大富豪";
  if (place === total - 1) return "大貧民";
  if (place === 1 && total >= 4) return "富豪";
  if (place === total - 2 && total >= 4) return "貧民";
  return "平民";
}
