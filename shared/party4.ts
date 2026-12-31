// Logic for ハイ＆ロー, くじ引き, ジャンケン大会 and インディアンポーカー.

import { freshFirst, type Seen } from "./fresh";
import { SUITS } from "./cards";
import type { TeamMap } from "./shinken";
import { alternateTurn, higherTeam, judgeTeamWin, splitTeams } from "./teamplay";
import type { ChickenState, Hand, HiloGuess, HiloState, PittariConfig, PittariGroup, PittariState, Team, WaraiState, JankenConfig, JankenState, KujiCard, KujiConfig, KujiState, PokerState } from "./types";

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
export const HILO_SECONDS = 15;
/** After this many turns without a wrong guess it is a draw. */
export const HILO_MAX_TURNS = 40;

function newDeck(rand: Rand): number[] {
  return shuffle(
    Array.from({ length: 52 }, (_, i) => (i % 13) + 1),
    rand,
  );
}

/** Takes a middle-ish card, one that leaves the guess open. */
function drawMiddle(deck: number[]): number | undefined {
  const i = deck.findIndex((n) => n >= 4 && n <= 10);
  return i < 0 ? undefined : deck.splice(i, 1)[0];
}

/** Players take turns. Each guesses whether the next number is higher or lower than the previous one. */
export function startHilo(players: string[], now: number, rand: Rand): HiloState {
  const order = [...players];
  const deck = newDeck(rand);
  return { current: drawMiddle(deck)!, deck, round: 1, alive: order, turn: order[0] ?? "", stage: "guess", endsAt: now + HILO_SECONDS * 1000, history: [], outRound: {} };
}

/** Draws the next number (never the same as the previous one) for the player whose turn it is. Wrong (or no guess) is out. */
export function resolveHilo(h: HiloState, guess: HiloGuess | null, rand: Rand) {
  const from = h.current;
  // Never the same number as before, so every guess is right or wrong.
  let i = h.deck.findIndex((n) => n !== from);
  if (i < 0) {
    h.deck = newDeck(rand);
    i = h.deck.findIndex((n) => n !== from);
  }
  const [to] = h.deck.splice(i, 1);
  const right = to > from ? "high" : "low";
  const out = to !== from && guess !== right;
  h.history.push({ playerId: h.turn, from, to, guess, out });
  if (out) h.outRound[h.turn] = h.round;
  h.current = to;
  h.stage = "reveal";
}

/**
 * Every card put down so far in order, with suits ("S7"): the first one, those drawn, and those laid after an A or a K. Only numbers are dealt, so the suit is
 * picked here: the same on every phone, and no card comes up twice before its four suits are used.
 */
export function hiloCards(h: Pick<HiloState, "current" | "history">): string[] {
  const numbers: number[] = [];
  const lay = (n: number) => numbers.at(-1) !== n && numbers.push(n);
  for (const t of h.history) {
    lay(t.from);
    lay(t.to);
  }
  lay(h.current);
  const seen: Record<number, number> = {};
  return numbers.map((n) => {
    const nth = seen[n] ?? 0;
    seen[n] = nth + 1;
    return `${SUITS[(n * 3 + nth) % 4]}${n}`;
  });
}

/** The first wrong guess ends it, so nobody is left watching. */
export function hiloOver(h: HiloState): boolean {
  return Object.keys(h.outRound).length > 0 || h.round >= HILO_MAX_TURNS;
}

/** The next player's turn. After an A or a K they could not guess wrong, so they get a new card. */
export function nextHiloTurn(h: HiloState, now: number, rand: Rand) {
  if (h.current === 1 || h.current === 13) {
    let card = drawMiddle(h.deck);
    if (card === undefined) {
      h.deck = newDeck(rand);
      card = drawMiddle(h.deck)!;
    }
    h.current = card;
  }
  h.turn = h.alive[(h.alive.indexOf(h.turn) + 1) % h.alive.length];
  h.round++;
  h.stage = "guess";
  h.endsAt = now + HILO_SECONDS * 1000;
}

/** Whoever guessed wrong loses and everyone else wins. */
export function judgeHilo(h: HiloState) {
  const losers = firstOut(h.outRound);
  if (losers.length === 0) return { winners: [], losers: [] };
  return { winners: h.alive.filter((id) => h.outRound[id] === undefined), losers };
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

/** One face-down card per player. */
export function startKuji(config: KujiConfig, players: string[], rand: Rand): KujiState {
  const c = fitKuji(config, players.length);
  const kinds: KujiCard[] = [
    ...Array<KujiCard>(c.hits).fill("hit"),
    ...Array<KujiCard>(c.misses).fill("miss"),
    ...Array<KujiCard>(players.length - c.hits - c.misses).fill("safe"),
  ];
  return { config: c, deck: shuffle(kinds, rand), picks: {} };
}

export function kujiCardOf(k: KujiState, id: string): KujiCard | null {
  const i = k.picks[id];
  return i === undefined ? null : k.deck[i];
}

export function judgeKuji(k: KujiState) {
  const ids = Object.keys(k.picks);
  return { winners: ids.filter((id) => kujiCardOf(k, id) === "hit"), losers: ids.filter((id) => kujiCardOf(k, id) === "miss") };
}

// ---------------- ジャンケン大会 ----------------

export const JANKEN_MIN = 2;
export const JANKEN_SECONDS = 10;
/** From this many people 「みんなで」 takes about ten あいこ to get anywhere, so 「親 対 全員」 comes chosen. */
export const OYA_FROM = 8;

export const HANDS: Hand[] = ["rock", "scissors", "paper"];
export const BEATS: Record<Hand, Hand> = { rock: "scissors", scissors: "paper", paper: "rock" };

/** Everyone who picks a hand this round. */
export function jankenPickers(j: JankenState): string[] {
  return j.oya ? [j.oya, ...j.alive] : j.alive;
}

export function startJanken(config: JankenConfig, players: string[], now: number, rand: Rand): JankenState {
  const rule = config.rule === "lose" || config.rule === "rank" ? config.rule : "win";
  const versus = !!config.oya && rule !== "rank";
  const oya = versus ? players[Math.floor(rand() * players.length)] : undefined;
  return {
    config: { rule, ...(versus ? { oya: true } : {}) },
    ...(oya ? { oya } : {}),
    alive: players.filter((id) => id !== oya),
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
 * 親 対 全員: only those who beat the 親 (勝ち残り) or lost to them (負け残り) stay; if that is nobody, everyone plays again.
 * 順位決め: every unsettled group plays at the same time; each splits into winners (higher places) and losers.
 */
export function resolveJanken(j: JankenState, rand: Rand) {
  for (const id of jankenPickers(j)) if (!j.hands[id]) j.hands[id] = HANDS[Math.floor(rand() * 3)];
  const split = (ids: string[]) => {
    const win = winningHands(ids.map((id) => j.hands[id]));
    const winners = ids.filter((id) => win.includes(j.hands[id]));
    return { win, winners, losers: ids.filter((id) => win.length > 0 && !winners.includes(id)) };
  };
  if (j.config.rule === "rank") {
    const playing = (j.groups ?? []).filter((gr) => gr.length > 1);
    const out: string[] = [];
    j.groups = (j.groups ?? []).flatMap((gr) => {
      if (gr.length <= 1) return [gr];
      const r = split(gr);
      out.push(...r.losers);
      return r.losers.length ? [r.winners, r.losers] : [gr];
    });
    j.history.push({ hands: { ...j.hands }, out, groups: playing });
  } else {
    let keep: string[];
    if (j.oya) {
      const against = j.hands[j.oya];
      keep = j.alive.filter((id) => (j.config.rule === "win" ? BEATS[j.hands[id]] === against : BEATS[against] === j.hands[id]));
    } else {
      const r = split(j.alive);
      keep = j.config.rule === "win" ? r.winners : r.losers;
    }
    if (keep.length === 0) keep = j.alive;
    const out = j.alive.filter((id) => !keep.includes(id));
    for (const id of out) j.outRound[id] = j.round;
    j.history.push({ hands: { ...j.hands }, out });
    j.alive = keep;
  }
  j.stage = "reveal";
}

/** 順位決め: everyone in a group that still has more than one person. */
function unsettled(j: JankenState): string[] {
  return (j.groups ?? []).filter((gr) => gr.length > 1).flat();
}

/** `oneLoss` (勝ち残り only): the first ones out end it. */
export function jankenDone(j: JankenState, oneLoss = false): boolean {
  if (oneLoss && Object.keys(j.outRound).length > 0) return true;
  return j.config.rule === "rank" ? unsettled(j).length === 0 : j.alive.length <= 1;
}

export function nextJankenRound(j: JankenState, now: number) {
  if (j.config.rule === "rank") j.alive = unsettled(j);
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
export const POKER_SWAPS = 2;

/** Everyone gets a different number from 1〜13. */
export function startPoker(players: string[], rand: Rand): PokerState {
  const nums = shuffle(
    Array.from({ length: 13 }, (_, i) => i + 1),
    rand,
  );
  return { cards: Object.fromEntries(players.map((id, i) => [id, nums[i]])), swaps: {}, ready: [] };
}

/** A new number nobody holds (any other number if all 13 are taken). */
export function swapPoker(p: PokerState, id: string, rand: Rand) {
  const held = new Set(Object.values(p.cards));
  let pool = Array.from({ length: 13 }, (_, i) => i + 1).filter((n) => !held.has(n));
  if (pool.length === 0) pool = Array.from({ length: 13 }, (_, i) => i + 1).filter((n) => n !== p.cards[id]);
  p.cards[id] = pool[Math.floor(rand() * pool.length)];
  p.swaps[id] = (p.swaps[id] ?? 0) + 1;
}

/** Everyone plays: the biggest number wins, the smallest loses. */
export function judgePoker(p: PokerState, players: string[]) {
  const nums = players.map((id) => p.cards[id]);
  const hi = Math.max(...nums);
  const lo = Math.min(...nums);
  if (hi === lo) return { winners: [], losers: [] };
  return { winners: players.filter((id) => p.cards[id] === hi), losers: players.filter((id) => p.cards[id] === lo) };
}

// ---------------- ぴったり合計 ----------------

export const PITTARI_MIN = 2;
export const PITTARI_MAX_PICK = 10;
/** Counted for someone whose phone is offline. The target can still be reached by the others. */
export const PITTARI_OFFLINE_PICK = 5;

/** A target that is reachable but not easy: between 3 and 7 per person on average. */
function pittariTarget(size: number, rand: Rand): number {
  return size * 3 + Math.floor(rand() * (size * 4 + 1));
}

/** 全員: one group. チーム戦: one group per team, each with its own target. */
export function startPittari(config: PittariConfig, players: string[], teamOf: (id: string) => Team | null, rand: Rand): PittariState {
  const mode = config.mode === "team" ? "team" : "solo";
  const groups: [Team | null, string[]][] =
    mode === "team"
      ? (["A", "B"] as Team[]).map((t) => [t, players.filter((id) => teamOf(id) === t)])
      : [[null, [...players]]];
  return {
    config: { mode },
    groups: groups.map(([team, members]) => ({ team, members, target: pittariTarget(members.length, rand), picks: {}, revealed: false, done: false, tries: [] })),
    talkers: [],
  };
}

export function pittariGroupOf(p: PittariState, id: string): PittariGroup | undefined {
  return p.groups.find((gr) => gr.members.includes(id));
}

export function pittariSum(picks: Record<string, number>): number {
  return Object.values(picks).reduce((a, b) => a + b, 0);
}

/** Shows this try's total. Exactly the target finishes the group. */
export function revealPittari(gr: PittariGroup) {
  const sum = pittariSum(gr.picks);
  gr.tries.push({ picks: { ...gr.picks }, sum });
  gr.revealed = true;
  if (sum === gr.target) gr.done = true;
}

export function retryPittari(gr: PittariGroup) {
  gr.picks = {};
  gr.revealed = false;
}

/**
 * 全員: nobody wins or loses, except that whoever talked loses.
 * チーム戦: the team with fewer tries wins (a tie is a draw); whoever talked loses either way.
 */
export function judgePittari(p: PittariState) {
  const talked = (id: string) => p.talkers.includes(id);
  if (p.config.mode !== "team") return { winners: [], losers: [...p.talkers] };
  const [a, b] = p.groups;
  const ta = a.done ? a.tries.length : Infinity;
  const tb = b.done ? b.tries.length : Infinity;
  if (ta === tb) return { winners: [], losers: [...p.talkers] };
  const [win, lose] = ta < tb ? [a, b] : [b, a];
  return {
    winners: win.members.filter((id) => !talked(id)),
    losers: [...new Set([...lose.members, ...p.talkers])],
  };
}

// ---------------- チキンレース ----------------

export const CHICKEN_MIN = 2;
export const CHICKEN_COUNTDOWN_MS = 3000;
/** The hidden limit comes somewhere between these times after the start. */
export const CHICKEN_LIMIT_MIN_MS = 4000;
export const CHICKEN_LIMIT_MAX_MS = 20000;
/** The number stops climbing here. Always the same, so it gives no hint about the limit. */
export const CHICKEN_END_MS = 25000;

/** The number shown after `ms` of climbing: slow at first, then faster (5秒で45, 10秒で140, 20秒で480). */
export function chickenValue(ms: number): number {
  const t = Math.max(0, ms) / 1000;
  return Math.floor(t * (t + 4));
}

/** Phones are told that the limit is somewhere in a range this wide. */
export const CHICKEN_RANGE = 100;

/** A range in round tens with the limit anywhere inside it, so its middle gives nothing away. */
export function chickenRange(limit: number, rand: Rand): [number, number] {
  const from = Math.max(0, Math.floor((limit - rand() * (CHICKEN_RANGE - 10)) / 10) * 10);
  return [from, from + CHICKEN_RANGE];
}

export function startChicken(now: number, rand: Rand): ChickenState {
  const startsAt = now + CHICKEN_COUNTDOWN_MS;
  const limitMs = CHICKEN_LIMIT_MIN_MS + Math.floor(rand() * (CHICKEN_LIMIT_MAX_MS - CHICKEN_LIMIT_MIN_MS));
  return { startsAt, bustAt: startsAt + limitMs, range: chickenRange(chickenValue(limitMs), rand), stops: {} };
}

/** How far a player's number is from the hidden limit: minus is below it, plus is over. Never stopping counts as stopping at the end. */
export function chickenDiff(c: ChickenState, id: string): number {
  return chickenValue(c.stops[id] ?? CHICKEN_END_MS) - chickenValue(c.bustAt - c.startsAt);
}

/** Closest to the limit wins and furthest loses, whether below or over it. */
export function judgeChicken(c: ChickenState, players: string[]) {
  const gap = (id: string) => Math.abs(chickenDiff(c, id));
  const gaps = players.map(gap);
  const best = Math.min(...gaps);
  const worst = Math.max(...gaps);
  if (best === worst) return { winners: [], losers: [] };
  return { winners: players.filter((id) => gap(id) === best), losers: players.filter((id) => gap(id) === worst) };
}

// ---------------- 笑ったら負け ----------------

export const WARAI_MIN = 3;

export const WARAI_LINES = [
  "わたくし、昨日から語尾が「ぴょん」になる病気にかかってしまったぴょん。",
  "（低い声で）ワシは300年生きた、伝説のハムスターじゃ。",
  "（全力のドヤ顔で）今日のこの瞬間のために、生まれてきました。",
  "（アナウンサー風に）速報です。今、目の前の人のおでこが光りました。",
  "（ささやき声で）冷蔵庫のプリン、食べたのは……わたしです。",
  "（演歌風に）♪ おつまみ〜 枝豆〜 しょっぱい夜〜",
  "（真剣に）この中に、宇宙人が一人だけいます。",
  "（赤ちゃん言葉で）ぼく、もうおとななので、ビールのめまちゅ。",
  "（武士風に）拙者、ハイボールを所望いたす。",
  "（ロボット風に）ワタシハ、カラアゲガ、ダイスキデス。",
  "（大げさに泣きながら）こんなに楽しい飲み会、初めてです……！",
  "（王様風に）ひかえおろう！ 余はこの店の常連であるぞ！",
  "（早口で）なまむぎなまごめなまたまご、となりの客はよく柿食う客だ。",
  "（ニュース風に）本日の天気、ところにより、唐揚げが降るでしょう。",
  "（キメ顔で）オレの瞳に、乾杯。",
  "（おばあちゃん風に）最近の若いもんは、スマホばっかりじゃのう。",
  "（ヒーロー風に）変身！ ……できませんでした。",
  "（そっと）実はわたし、昨日、カニと目が合いました。",
  "（実況風に）さあ、いま、箸が、枝豆に、伸びていくー！",
  "（ミュージカル風に）♪ あぁ〜 お会計は〜 割り勘で〜",
  "（ダンディに）ふっ……ウーロン茶で、酔えるのさ。",
  "（全力の笑顔で）にらめっこしましょ、笑うと負けよ、あっぷっぷ。",
  "（ヒソヒソ声で）となりの人、さっきからずっとこっちを見てる……。",
  "（先生風に）はい、そこ！ 今笑いそうになったでしょ！",
  "（CM風に）今なら、この枝豆が、なんと、もう一皿！",
  "（悪役風に）フハハハ！ 最後の唐揚げはいただいた！",
  "（アイドル風に）みんな〜！ 今日は来てくれてありがとう〜！",
  "（ナレーション風に）この時、彼はまだ知らなかった。終電がもう出ていることを。",
  "（落ち着いた声で）わたしの前世は、たぶん、焼き鳥のねぎまです。",
  "（ロックに）イェーイ！ 乾杯ぃぃぃ！",
  "（執事風に）お嬢様、お冷やをお持ちいたしました。",
  "（真顔で）ぱおーん。",
  "（校長先生風に）えー、みなさんが静かになるまで、3年かかりました。",
  "（刑事風に）犯人は……この中にいる。動機は、最後のポテトだ。",
  "（取り調べで泣き崩れながら）すみません……靴下、左右ちがいます……。",
  "（占い師風に）見えます……あなたは明日……朝、起きます。",
  "（高級レストラン風に）こちら、本日の、氷でございます。",
  "（通販番組風に）なんと今回、もう1個つけません！ お値段そのまま！",
  "（時代劇風に）この紋所が目に入らぬか！ ……あ、これ、スマホでした。",
  "（宇宙人風に）ワレワレハ、ワリカンヲ、シラナイ。",
  "（電車のアナウンス風に）次は〜、二次会〜、二次会〜。お忘れ物は、だいたいスマホです。",
  "（飛行機のアナウンス風に）ただいま当機は、完全に道に迷っております。",
  "（野球の実況風に）打ったー！ 大きい！ 大きい！ ……ハエでした。",
  "（競馬の実況風に）先頭はネギマ、続いてツクネ、おっと外からスナギモだー！",
  "（相撲の行司風に）ひが〜し〜、枝豆〜。に〜し〜、冷ややっこ〜。",
  "（怪談風に）その晩、ふと振り返ると……洗濯物が、干しっぱなしだったのです。",
  "（名探偵風に）謎はすべて解けた。……でも、うまく説明できません。",
  "（結婚式のスピーチ風に）新郎のたかしくんとは、さっき会いました。",
  "（プロポーズ風に）ぼくと……同じポイントカードを、作ってください。",
  "（別れ話風に）ごめん……ほかに、好きなドレッシングができたの。",
  "（遺言風に）わしの財産は……すべて……ポイントで……貯めてある……。",
  "（ヤンキー風に）おい、お前……ちゃんとハンカチ持ってんのかよ。",
  "（関西のおばちゃん風に）あめちゃん食べ。ほら、あめちゃん。あめちゃん。あめちゃん。",
  "（なぜか自信なさそうに）わたしは今、とても、ふつうです。",
  "（ささやき声で）さっきから、鼻毛が……あなたを、応援しています。",
  "（オペラ風に）♪ ティッシュが〜 ポケットに〜 はいったまま〜 洗濯〜",
  "（ラップ風に）YO！ 俺は長男！ 好きなのたくあん！ 帰りは終バス！ 以上です。",
  "（昔話風に）むかしむかし、おじいさんは山へ、おばあさんは、Wi-Fiを探しに。",
  "（天の声風に）そなたが落としたのは、金の箸か。それとも、割り箸か。",
  "（ゲームのナレーション風に）つよそうな おじさんが あらわれた！ おじさんは こちらを みていない！",
  "（AI風に）すみません、よくわかりません。でも、あなたのことは、好きです。",
  "（目覚まし時計風に）ピピピピ、ピピピピ、起きて。ねえ起きて。もういい、知らない。",
  "（ドキュメンタリー風に）彼の朝は早い。なぜなら、まだ寝ていないからだ。",
  "（卒業式風に）楽しかった、運動会。（一人で）うんどうかい。",
  "（ヒーローインタビュー風に）そうですね、カニカマは、カニではないと聞いて、頭が真っ白になりました。",
  "（猫になりきって）にゃーにゃー言ってますけど、中身は45歳です。",
  "（鳩になりきって）ポッポー。……見せもんじゃねえぞ。",
  "（社長風に）わが社の今年の目標は、「なんとなく、がんばる」です。",
  "（お医者さん風に）検査の結果ですが……とても、いい声です。",
  "（マナー講師風に）まず、お箸に、あいさつをします。こんにちは。",
  "（パン屋さん風に）メロンパン、焼きたてです。メロンは、入ってません。入ったことも、ありません。",
  "（舞台俳優風に）なぜだ！ なぜなんだ！ なぜ、ストローが2本あるんだー！",
  "（リポーター風に）見てください、この湯気！ ……メガネがくもって何も見えません！",
  "（ロボット掃除機になりきって）ウィーン。ゴン。ウィーン。ゴン。……帰りたい。",
  "（俳句風に）ふるいけや　かわずとびこむ　ぼくもいく。",
  "（忍者風に）拙者、今日で忍者をやめて、経理になるでござる。",
  "（やたらいい声で）トイレットペーパーは、ダブル派です。",
  "（母親風に）ごはんよー。ごはんよー。……カレーよ。",
  "（サンタ風に）ホッホッホ。住所を書いてくれないと、行けないんじゃよ。",
  "（真顔で）もけもけ。",
  "（真顔で3回）ところてん。ところてん。ところてん。",
  "（自信満々に）1たす1は……ちょっと待ってください。",
  "（天気予報風に）明日は、晴れときどき、おばあちゃん。",
  "（図書館の司書風に、小声で）お静かに……。いま、本が、寝たところです。",
  "（忍者風に）曲者！ ……あ、店員さんでしたか。お冷やください。",
  "（怪獣になりきって）ガオー。……すみません、道をおたずねしたいのですが。",
  "（料理番組風に）こちらに、3日間、にらみつけておいた大根がございます。",
  "（駅のアナウンス風に）黄色い線の内側で、ちょっとだけ、踊ってください。",
  "（感動の再会風に）母さん……！ ……あ、すみません、人ちがいでした。",
  "（エレベーターガール風に）上へまいります。気持ちだけ、まいります。",
  "（魔法使い風に）いでよ、ドラゴン！ ……今日は、お休みだそうです。",
  "（魚屋さん風に）らっしゃい！ このサンマ、さっきまで人見知りしてたよ！",
  "（刑事ドラマ風に）カツ丼、食うか。……おれも、食べたいんだ。",
  "（スポーツの監督風に）いいか、作戦はこうだ。まず、がんばる。以上だ。",
  "（探検隊風に）隊長！ ついに見つけました！ ……さっき落とした、わたしのボタンです。",
  "（留守番電話風に）ただいま、電話に出たくありません。ピーという音のあとに、あきらめてください。",
  "（美術館の音声ガイド風に）こちらは、作者が、うっかりこぼした、しょうゆです。",
  "（オウムになりきって）オハヨウ。オハヨウ。ヤチン、ハラッテ。",
  "（時代劇の町娘風に）あ〜れ〜。……もう一回、回していただけます？",
  "（カーナビ風に）目的地は、とっくに、通りすぎました。",
  "（占い番組風に）今日の最下位は、わたしです。ラッキーアイテムは、しゃもじ。",
  "（将軍風に）者ども、出陣じゃ！ ……その前に、トイレじゃ。",
  "（授業参観の子ども風に）ぼくのお父さんは、家では、ずっと、ゆかにいます。",
  "（セミになりきって）ミーンミンミンミン……。あ、すみません、夏が終わってました。",
  "（クイズ番組の司会者風に）問題です。……えー、問題を、忘れました。",
  "（ペットの犬になりきって）ご主人、その「待て」、いつまでですか。",
  "（真顔で、ゆっくり）ぷるん。ぷるん。……ぷるるん。",
  "（バスガイド風に）右手をごらんください。……わたしの、右手でございます。",
  "（寿司職人風に）へい、お待ち！ ……すみません、まだ、海でした。",
  "（魔王風に）よくぞここまで来た。……スリッパに、はきかえてくれ。",
  "（幼稚園の先生風に）はーい、社長さんたち、お昼寝の時間ですよ〜。",
  "（ラジオDJ風に）続いてのおたよりは、わたしから、わたしあてです。",
  "（国語の先生風に）ここで作者は、おなかがすいています。",
  "（マラソンの実況風に）先頭のランナー、いま、コンビニに入りました！",
  "（ゾンビになりきって）うぅ〜……。のどに、やさしい、お茶を……。",
  "（海賊風に）野郎ども、宝の地図だ！ ……あ、これ、レシートだ。",
  "（吸血鬼風に）おまえの血を……。すみません、トマトジュースで大丈夫です。",
  "（ペンギンになりきって）寒いところは、苦手です。",
  "（コアラになりきって）今日の予定は、寝ることと、寝ることです。",
  "（カニになりきって）前に進みたい気持ちは、あるんです。",
  "（冷蔵庫になりきって）……開けたなら、何か取ってください。",
  "（電子レンジになりきって）チン。……もう一度、チンさせてください。",
  "（自動ドアになりきって）ウィーン。……あなたには、開きません。",
  "（信号機になりきって）青です。黄色です。……飽きました。",
  "（エレベーターになりきって）ピンポーン。何も、ない階です。",
  "（扇風機になりきって）わ〜れ〜わ〜れ〜は〜。",
  "（おでんの大根風に）まだだ……まだ、しみてない……。",
  "（たこ焼き風に）中身は、熱いぜ。",
  "（わさび風に）わたしのこと、泣くほど好きなんですね。",
  "（金魚風に）ぱくぱく。……え？ なんて言いました？",
  "（ナマケモノになりきって、すごくゆっくり）い……そ……い……で……ま……す。",
  "（ハトになりきって）首が、勝手に、動くんです。",
  "（忍者の親方風に）おぬし、足音が……でかい。",
  "（剣の達人風に）また、つまらぬものを……切れませんでした。",
  "（お姫様風に）じい、わたくし、牛丼の、特盛が食べたいですわ。",
  "（宅配便の人風に）お届け物です。中身は……空気です。",
  "（美容師風に）今日は、どうなさいますか。……わたしは、帰りたいです。",
  "（スポーツ解説風に）いまのは、いい瞬きでしたねえ。",
  "（将棋の解説風に）これは……長考ですね。……あ、寝てますね。",
  "（気象予報士風に）あすは全国的に、あすでしょう。",
  "（英会話の先生風に）リピート・アフター・ミー。こ・ん・に・ゃ・く。",
  "（店内放送風に）迷子のお知らせです。40歳くらいの、お父さんが、お待ちです。",
  "（歌舞伎役者風に）あ、いよぉ〜〜、……つ、つった……。",
  "（映画の予告風に）この夏、ついに……おじいちゃんが、立つ。",
  "（宇宙飛行士風に）こちら船長。……鍵を、家に忘れました。",
  "（恋愛ドラマ風に）行かないで！ ……まだ、お会計が。",
  "（裁判官風に）判決を言いわたす。……おかわり、自由。",
  "（健康番組風に）朝起きて、夜寝る。これが、1日です。",
  "（雪だるまになりきって）暖房、つけないでください。",
  "（かかしになりきって）……そろそろ、座っても、いいですか。",
  "（招き猫になりきって）腕が……つりそうです。",
  "（お地蔵さんになりきって）……鼻が、かゆい。",
  "（恐竜になりきって）手が……届かない……。",
  "（真顔で）むぎゅ。",
  "（真顔で3回）ちくわ。ちくわ。ちくわぶ。",
  "（真顔で、ゆっくり）ぽんぽこりん。",
  "（全力の笑顔で）以上、特に、何もありませんでした！",
];

export function startWarai(players: string[], rand: Rand, teams: TeamMap | null = null, seen?: Seen): WaraiState {
  const lines = freshFirst(WARAI_LINES, rand, seen);
  const sides = teams && splitTeams(players, teams);
  // Both teams read equally often, so both have to hold out equally often.
  const order = sides
    ? Array.from({ length: 2 * Math.max(...sides.map((t) => t.members.length)) }, (_, i) => alternateTurn(sides, i))
    : [...players];
  return { teams, order, index: 0, lines, laughs: Object.fromEntries(players.map((id) => [id, 0])) };
}

export function waraiReader(w: WaraiState): string | null {
  return w.order[w.index] ?? null;
}

/** Whose laughs count now: everyone, or in チーム戦 the team that isn't reading. */
export function waraiListeners(w: WaraiState, players: string[]): string[] {
  const reader = waraiReader(w);
  return w.teams && reader ? players.filter((id) => w.teams![id] !== w.teams![reader]) : players;
}

/** Laughs of one team. Teams of different sizes are compared by laughs per person. */
export function waraiTeamLaughs(w: WaraiState, players: string[], team: Team): { total: number; each: number } {
  const members = players.filter((id) => w.teams![id] === team);
  const total = members.reduce((sum, id) => sum + (w.laughs[id] ?? 0), 0);
  return { total, each: total / Math.max(1, members.length) };
}

/** Whoever laughed most loses; anyone who never laughed wins (if somebody laughed). */
export function judgeWarai(w: WaraiState, players: string[]) {
  if (w.teams) {
    const each = (t: Team) => waraiTeamLaughs(w, players, t).each;
    return judgeTeamWin(w.teams, players, higherTeam(-each("A"), -each("B")));
  }
  const max = Math.max(0, ...players.map((id) => w.laughs[id] ?? 0));
  if (max === 0) return { winners: [], losers: [] };
  return {
    winners: players.filter((id) => (w.laughs[id] ?? 0) === 0),
    losers: players.filter((id) => (w.laughs[id] ?? 0) === max),
  };
}

// ---------------- ステルス数字 ----------------

export const STEALTH_MIN = 3;
export const STEALTH_MAX_PICK = 10;

/**
 * The biggest number nobody else picked wins. Anyone whose number was also picked by someone
 * else loses. If nobody collided, the smallest number loses.
 */
export function judgeStealth(picks: Record<string, number>, players: string[]) {
  const count = (n: number) => players.filter((id) => picks[id] === n).length;
  const unique = players.filter((id) => picks[id] !== undefined && count(picks[id]) === 1);
  const collided = players.filter((id) => !unique.includes(id));
  const best = unique.length ? Math.max(...unique.map((id) => picks[id])) : null;
  const winners = best === null ? [] : unique.filter((id) => picks[id] === best);
  if (collided.length) return { winners, losers: collided };
  const lo = Math.min(...unique.map((id) => picks[id]));
  return { winners, losers: unique.filter((id) => picks[id] === lo) };
}
