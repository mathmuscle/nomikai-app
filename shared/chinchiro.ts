// チンチロ: dice rules, payouts and round flow.

import type { ChinchiroState, Hand3 } from "./types";

type Rand = () => number;

export const CHINCHIRO_MIN = 2;
export const BET_MIN = 1;
export const BET_MAX = 10;
export const MAX_ROLLS = 3;

function shuffle<T>(items: readonly T[], rand: Rand): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Reads three dice. */
export function handOf(dice: number[]): Hand3 {
  const d = [...dice].sort((a, b) => a - b);
  if (d[0] === 1 && d[1] === 1 && d[2] === 1) return { kind: "pinzoro", value: 1 };
  if (d[0] === d[1] && d[1] === d[2]) return { kind: "zorome", value: d[0] };
  if (d[0] === 4 && d[1] === 5 && d[2] === 6) return { kind: "shigoro", value: 0 };
  if (d[0] === 1 && d[1] === 2 && d[2] === 3) return { kind: "hifumi", value: 0 };
  if (d[0] === d[1]) return { kind: "me", value: d[2] };
  if (d[1] === d[2]) return { kind: "me", value: d[0] };
  return { kind: "none", value: 0 };
}

export const HAND_NAME: Record<Hand3["kind"], string> = {
  pinzoro: "ピンゾロ",
  zorome: "ゾロ目",
  shigoro: "シゴロ",
  me: "目",
  none: "役なし",
  hifumi: "ヒフミ",
};

export function handLabel(h: Hand3): string {
  if (h.kind === "zorome") return `${h.value}のゾロ目`;
  if (h.kind === "me") return `${h.value}の目`;
  return HAND_NAME[h.kind];
}

/** Payout multiplier of a winning hand. */
export function multOf(h: Hand3): number {
  return h.kind === "pinzoro" ? 5 : h.kind === "zorome" ? 3 : h.kind === "shigoro" ? 2 : 1;
}

/** Strength for comparing two hands. The parent wins when they are the same. */
export function strength(h: Hand3): number {
  switch (h.kind) {
    case "pinzoro":
      return 1000;
    case "zorome":
      return 500 + h.value;
    case "shigoro":
      return 400;
    case "me":
      return 100 + h.value;
    case "none":
      return 0;
    case "hifumi":
      return -100;
  }
}

/** Points the winner takes: bet × the winner's multiplier, or ×2 when the loser rolled ヒフミ (whichever is bigger). */
export function payout(bet: number, winner: Hand3, loser: Hand3): number {
  return bet * Math.max(multOf(winner), loser.kind === "hifumi" ? 2 : 1);
}

/** Rolls until a hand comes up (ヒフミ counts), up to 3 times. */
export function settled(rolls: number[][]): boolean {
  if (rolls.length >= MAX_ROLLS) return true;
  const last = rolls[rolls.length - 1];
  return !!last && handOf(last).kind !== "none";
}

export function finalHand(rolls: number[][]): Hand3 {
  const last = rolls[rolls.length - 1];
  return last ? handOf(last) : { kind: "none", value: 0 };
}

export function rollDice(rand: Rand): number[] {
  return [0, 0, 0].map(() => 1 + Math.floor(rand() * 6));
}

/** Everyone is the parent once, in random order; twice round with 2〜3 players. */
export function startChinchiro(players: string[], rand: Rand): ChinchiroState {
  const laps = players.length <= 3 ? 2 : 1;
  const once = shuffle(players, rand);
  const parents = Array.from({ length: laps }, () => once).flat();
  return { parents, round: 0, stage: "bet", bets: {}, rolls: {}, scores: Object.fromEntries(players.map((id) => [id, 0])), history: [] };
}

export function parentOf(c: ChinchiroState): string {
  return c.parents[c.round];
}

export function childrenOf(c: ChinchiroState, players: string[]): string[] {
  return players.filter((id) => id !== parentOf(c));
}

/** After a child's roll: once every child is done, the parent rolls last. */
export function afterChildRoll(c: ChinchiroState, players: string[]) {
  if (childrenOf(c, players).every((id) => settled(c.rolls[id] ?? []))) c.stage = "parent";
}

/** After the parent's roll: once the parent is done, the round settles. */
export function afterParentRoll(c: ChinchiroState, players: string[]) {
  if (settled(c.rolls[parentOf(c)] ?? [])) settle(c, players);
}

/** Moves points for the round: parent against each child, one on one. */
export function settle(c: ChinchiroState, players: string[]) {
  const parent = parentOf(c);
  const ph = finalHand(c.rolls[parent] ?? []);
  const deltas: Record<string, number> = Object.fromEntries(players.map((id) => [id, 0]));
  for (const child of childrenOf(c, players)) {
    const bet = c.bets[child] ?? BET_MIN;
    const ch = finalHand(c.rolls[child] ?? []);
    const diff = strength(ch) - strength(ph);
    // Positive: the child wins. The same hand goes to the parent.
    const amount = diff > 0 ? payout(bet, ch, ph) : -payout(bet, ph, ch);
    deltas[child] += amount;
    deltas[parent] -= amount;
  }
  for (const id of players) c.scores[id] = (c.scores[id] ?? 0) + deltas[id];
  c.history.push({ parent, bets: { ...c.bets }, rolls: structuredClone(c.rolls), deltas });
  c.stage = "settle";
}

export function nextChinchiroRound(c: ChinchiroState): boolean {
  if (c.round + 1 >= c.parents.length) return false;
  c.round++;
  c.stage = "bet";
  c.bets = {};
  c.rolls = {};
  return true;
}

/** Most points wins, fewest loses (ties included). Everyone level: no winner or loser. */
export function judgeChinchiro(c: ChinchiroState, players: string[]) {
  const pts = players.map((id) => c.scores[id] ?? 0);
  const hi = Math.max(...pts);
  const lo = Math.min(...pts);
  if (hi === lo) return { winners: [], losers: [] };
  return { winners: players.filter((id) => c.scores[id] === hi), losers: players.filter((id) => c.scores[id] === lo) };
}

/** How many throws of each player have finished rolling on this phone's screen. */
export interface LandedRolls {
  round: number;
  counts: Record<string, number>;
}

/** Players whose newest throw is still rolling on this phone's screen. */
export function rollingIds(c: ChinchiroState, landed: LandedRolls): string[] {
  const counts = landed.round === c.round ? landed.counts : {};
  return Object.keys(c.rolls).filter((id) => c.rolls[id].length > (counts[id] ?? 0));
}

/** The stage to draw: the screen moves on only after the dice stop, so nothing is given away early. */
export function stageOnScreen(c: ChinchiroState, rolling: string[]): ChinchiroState["stage"] {
  if (c.stage === "bet" || rolling.length === 0) return c.stage;
  return rolling.some((id) => id !== parentOf(c)) ? "children" : "parent";
}
