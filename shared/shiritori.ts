// 絵しりとり: each person draws something that starts with the last sound of the previous
// drawing's answer, seeing only the previous drawing. Answers are revealed at the end.

import { pickFresh, type Seen } from "./fresh";
import type { Player, ShiritoriBreak, ShiritoriChain, ShiritoriConfig, ShiritoriTurn, Team } from "./types";

export const MIN_PLAYERS = 4;
export const MINUTES_MIN = 1;
export const MINUTES_MAX = 10;
/** A last drawing sent within this long after the time is up still counts. */
export const GRACE_MS = 5000;
export const WORD_MAX = 20;

export const START_WORDS = [
  "しりとり", "りんご", "ねこ", "すいか", "たぬき", "さくら", "かめ", "うさぎ", "めがね", "とけい", "いちご", "からす",
  "いす", "くじら", "たいこ", "ひまわり", "つくえ", "さかな", "くるま", "ぼうし", "はさみ", "とまと", "おにぎり", "ゆきだるま",
  "ひこうき", "にわとり", "あひる", "かさ", "たこ", "うま", "きつね", "いか", "くつ", "すべりだい", "てぶくろ", "いぬ",
  "ぶた", "ひよこ", "かに", "くま", "らくだ", "りす", "からあげ", "すずめ", "ふくろう", "はと", "ちょうちょ", "とんぼ",
  "かぶとむし", "せみ", "てんとうむし", "かたつむり", "いるか", "たい", "まぐろ", "えび", "ばなな", "ぶどう", "もも", "なし",
  "さくらんぼ", "とうもろこし", "なす", "きゅうり", "かぼちゃ", "じゃがいも", "たまねぎ", "すし", "たこやき", "やきとり", "めだまやき", "ほっとけーき",
  "どーなつ", "ちーず", "けーき", "あいす", "ちょこれーと", "じてんしゃ", "ふね", "ばす", "ろけっと", "ぴあの", "ぎたー", "らっぱ",
  "てれび", "すまほ", "いえ", "おしろ", "がっこう", "やま", "うみ", "つき", "ほし", "くも", "にじ", "たいよう",
  "はな", "たけのこ", "きのこ", "かぎ", "とんかち", "えんぴつ", "けしごむ", "ゆびわ", "てがみ", "おばけ", "にんじゃ", "おに",
  "かっぱ", "ゆうれい",
];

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

/** Builds the chains: one for solo, one per team for team mode. */
export function makeChains(
  config: ShiritoriConfig,
  participants: string[],
  players: Player[],
  now: number,
  rand: () => number,
  seen?: Seen,
): ShiritoriChain[] {
  const teamOf = new Map(players.map((p) => [p.id, p.team]));
  const groups: { team: Team | null; ids: string[] }[] =
    config.mode === "team"
      ? (["A", "B"] as Team[]).map((team) => ({ team, ids: participants.filter((id) => teamOf.get(id) === team) }))
      : [{ team: null, ids: participants }];
  const start = pickFresh(START_WORDS, rand, seen);
  return groups.map(({ team, ids }) => {
    return { team, order: ids, startWord: start, turns: [], turnStartedAt: now };
  });
}

export function currentDrawer(chain: ShiritoriChain): string | null {
  return chain.order.length ? chain.order[chain.turns.length % chain.order.length] : null;
}

/** The one drawing the others may have to skip: someone offline first, otherwise whoever has been at it the longest. */
export function stuckChain(sh: { chains: ShiritoriChain[] }, players: Player[]): ShiritoriChain | null {
  const offline = (c: ShiritoriChain) => !players.find((p) => p.id === currentDrawer(c))?.connected;
  const up = sh.chains.filter((c) => currentDrawer(c)).sort((a, b) => Number(offline(b)) - Number(offline(a)) || a.turnStartedAt - b.turnStartedAt);
  return up[0] ?? null;
}

/** Everyone may pass once per game. */
export function hasPassed(chain: ShiritoriChain, playerId: string): boolean {
  return chain.turns.some((t) => t.passed && t.playerId === playerId);
}

/** The turns that were not passed. */
export function drawnTurns(chain: ShiritoriChain): ShiritoriTurn[] {
  return chain.turns.filter((t) => !t.passed);
}

/** The turn the current drawer has to follow (passes are skipped over), or null at the start. */
export function lastDrawing(chain: ShiritoriChain): ShiritoriTurn | null {
  return drawnTurns(chain).at(-1) ?? null;
}

/** Finds every break: a word that does not follow the previous one, a word ending in ん, or a missed turn. */
export function findBreaks(chains: ShiritoriChain[]): ShiritoriBreak[] {
  const breaks: ShiritoriBreak[] = [];
  chains.forEach((chain, c) => {
    let prev = chain.startWord;
    chain.turns.forEach((turn, t) => {
      if (turn.passed) return;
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
 * Team: the team with more connected drawings wins, all its members win and the others lose.
 */
export function judgeShiritori(chains: ShiritoriChain[], participants: string[]) {
  const breaks = findBreaks(chains);
  if (chains.length === 2 && chains.every((c) => c.team)) {
    const teamLinks = chains.map((chain, c) => {
      const total = drawnTurns(chain).length;
      return { team: chain.team as Team, ok: total - breaks.filter((b) => b.chain === c).length, total };
    });
    // Within the same time limit, the team that connected more drawings wins.
    const [a, b] = teamLinks;
    const members = (c: number) => [...new Set(chains[c].order)];
    if (a.ok === b.ok) return { breaks, teamLinks, winners: [] as string[], losers: [] as string[] };
    const win = a.ok > b.ok ? 0 : 1;
    return { breaks, teamLinks, winners: members(win), losers: members(1 - win) };
  }
  const losers = [...new Set(breaks.map((b) => chains[b.chain].turns[b.turn].playerId))];
  const winners = losers.length ? participants.filter((id) => !losers.includes(id)) : [...participants];
  return { breaks, winners, losers };
}
