// 絵しりとり: each person draws something that starts with the last sound of the previous
// drawing's answer, seeing only the previous drawing. Answers are revealed at the end.

import type { Player, ShiritoriBreak, ShiritoriChain, ShiritoriConfig, Team } from "./types";

export const MIN_PLAYERS = 4;
export const SECONDS_CHOICES = [30, 60, 90];
export const ROUND_CHOICES = [1, 2];
export const WORD_MAX = 20;

export const START_WORDS = ["しりとり", "りんご", "ねこ", "すいか", "たぬき", "さくら", "かめ", "うさぎ", "めがね", "とけい", "いちご", "からす"];

const SMALL: Record<string, string> = { ぁ: "あ", ぃ: "い", ぅ: "う", ぇ: "え", ぉ: "お", っ: "つ", ゃ: "や", ゅ: "ゆ", ょ: "よ", ゎ: "わ" };

/** Hiragana with katakana converted. Returns null if the word has anything but kana and ー. */
export function toHiragana(word: string): string | null {
  const w = (word ?? "").trim().replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
  if (!w || !/^[\u3041-\u3096ー]+$/.test(w)) return null;
  return w;
}

/** Removes dakuten/handakuten so が matches か and ぱ matches は. */
function plain(c: string): string {
  return c.normalize("NFD").replace(/[\u3099\u309a]/g, "").normalize("NFC");
}

/** The sound the next word must start with (ignores ー, small kana become large). */
export function lastSound(word: string): string | null {
  const w = toHiragana(word);
  if (!w) return null;
  const chars = Array.from(w).filter((c) => c !== "ー");
  const last = chars[chars.length - 1];
  return last ? (SMALL[last] ?? last) : null;
}

export function firstSound(word: string): string | null {
  const w = toHiragana(word);
  if (!w) return null;
  const first = Array.from(w).find((c) => c !== "ー");
  return first ?? null;
}

/** True when `next` correctly follows `prev` (dakuten differences are allowed). */
export function connects(prev: string, next: string): boolean {
  const a = lastSound(prev);
  const b = firstSound(next);
  return a !== null && b !== null && plain(a) === plain(b);
}

export function validWord(word: string): boolean {
  const w = toHiragana(word);
  return w !== null && Array.from(w).length <= WORD_MAX;
}

function shuffle<T>(items: T[], rand: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Builds the chains: one for solo, one per team for team mode. */
export function makeChains(
  config: ShiritoriConfig,
  participants: string[],
  players: Player[],
  now: number,
  rand: () => number,
): ShiritoriChain[] {
  const teamOf = new Map(players.map((p) => [p.id, p.team]));
  const groups: { team: Team | null; ids: string[] }[] =
    config.mode === "team"
      ? (["A", "B"] as Team[]).map((team) => ({ team, ids: participants.filter((id) => teamOf.get(id) === team) }))
      : [{ team: null, ids: participants }];
  const start = START_WORDS[Math.floor(rand() * START_WORDS.length)];
  return groups.map(({ team, ids }) => {
    const once = shuffle(ids, rand);
    const order = Array.from({ length: config.rounds }, () => once).flat();
    return { team, order, startWord: start, turns: [], turnStartedAt: now };
  });
}

export function currentDrawer(chain: ShiritoriChain): string | null {
  return chain.turns.length < chain.order.length ? chain.order[chain.turns.length] : null;
}

export function chainDone(chain: ShiritoriChain): boolean {
  return chain.turns.length >= chain.order.length;
}

/** Finds every break: a word that does not follow the previous one, a word ending in ん, or a missed turn. */
export function findBreaks(chains: ShiritoriChain[]): ShiritoriBreak[] {
  const breaks: ShiritoriBreak[] = [];
  chains.forEach((chain, c) => {
    let prev = chain.startWord;
    chain.turns.forEach((turn, t) => {
      if (turn.missed || !turn.word) {
        breaks.push({ chain: c, turn: t, reason: "missed" });
        return; // the next drawer is judged against the last real word
      }
      if (!connects(prev, turn.word)) breaks.push({ chain: c, turn: t, reason: "mismatch" });
      else if (lastSound(turn.word) === "ん") breaks.push({ chain: c, turn: t, reason: "n" });
      prev = turn.word;
    });
  });
  return breaks;
}

/**
 * Judges a finished game.
 * Solo: whoever broke the chain loses (wrong start sound, ending in ん, or no drawing); if nobody did, everyone wins.
 * Team: the team with more connected links wins, all its members win and the others lose.
 */
export function judgeShiritori(chains: ShiritoriChain[], participants: string[]) {
  const breaks = findBreaks(chains);
  if (chains.length === 2 && chains.every((c) => c.team)) {
    const teamLinks = chains.map((chain, c) => ({
      team: chain.team as Team,
      ok: chain.turns.length - breaks.filter((b) => b.chain === c).length,
      total: chain.turns.length,
    }));
    const rate = (x: { ok: number; total: number }) => (x.total ? x.ok / x.total : 0);
    const [a, b] = teamLinks;
    const members = (c: number) => [...new Set(chains[c].order)];
    if (rate(a) === rate(b)) return { breaks, teamLinks, winners: [] as string[], losers: [] as string[] };
    const win = rate(a) > rate(b) ? 0 : 1;
    return { breaks, teamLinks, winners: members(win), losers: members(1 - win) };
  }
  const losers = [...new Set(breaks.map((b) => chains[b.chain].turns[b.turn].playerId))];
  const winners = losers.length ? participants.filter((id) => !losers.includes(id)) : [...participants];
  return { breaks, winners, losers };
}
