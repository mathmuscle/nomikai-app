// Logic for 5×5ビンゴ, ○×サバイバル, 目つぶりお絵かき, 罰ゲームすごろく, 爆弾解除 and 一斉あっちむいてホイ.

import type { BingoState, DefuseState, HoiState, MaruState, MetsuState, SugoState } from "./types";

type Rand = () => number;

export function shuffle<T>(items: readonly T[], rand: Rand): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---------------- 5×5ビンゴ ----------------

export const BINGO_MIN = 2;
export const BINGO_MAX_NUMBER = 50;
export const BINGO_LEAD_MS = 3_000;
/** With nobody holding the number, phones move on after this long. */
export const BINGO_EMPTY_MS = 2_000;
/** Anyone can skip players who haven't marked after this long. */
export const BINGO_SKIP_MS = 15_000;

const LINES: number[][] = [
  ...[0, 1, 2, 3, 4].map((r) => [0, 1, 2, 3, 4].map((c) => r * 5 + c)),
  ...[0, 1, 2, 3, 4].map((c) => [0, 1, 2, 3, 4].map((r) => r * 5 + c)),
  [0, 6, 12, 18, 24],
  [4, 8, 12, 16, 20],
];

/** 0 = the free center. */
export function makeBingoCard(rand: Rand): number[] {
  const nums = shuffle(
    Array.from({ length: BINGO_MAX_NUMBER }, (_, i) => i + 1),
    rand,
  ).slice(0, 24);
  nums.splice(12, 0, 0);
  return nums;
}

export function bingoLines(card: number[], marked: Set<number>): number {
  return LINES.filter((l) => l.every((i) => card[i] === 0 || marked.has(card[i]))).length;
}

/** One cell short of a line. */
export function bingoReach(card: number[], marked: Set<number>): boolean {
  return LINES.some((l) => l.filter((i) => !(card[i] === 0 || marked.has(card[i]))).length === 1);
}

export function startBingo(players: string[], now: number, rand: Rand): BingoState {
  return {
    cards: Object.fromEntries(players.map((id) => [id, makeBingoCard(rand)])),
    order: shuffle(
      Array.from({ length: BINGO_MAX_NUMBER }, (_, i) => i + 1),
      rand,
    ),
    called: 1,
    calledAt: now + BINGO_LEAD_MS,
    marks: Object.fromEntries(players.map((id) => [id, []])),
    bingoAt: {},
  };
}

export function bingoCurrent(b: BingoState): number {
  return b.order[b.called - 1];
}

/** Players who hold the current number but haven't marked it yet. */
export function bingoWaiting(b: BingoState, players: string[]): string[] {
  const n = bingoCurrent(b);
  return players.filter((id) => b.cards[id]?.includes(n) && !b.marks[id]?.includes(n));
}

/** Marks a called number on the player's card; records the call count when they first get a line. */
export function markBingo(b: BingoState, id: string, n: number) {
  if (b.marks[id].includes(n)) return;
  b.marks[id].push(n);
  if (b.bingoAt[id] === undefined && bingoLines(b.cards[id], new Set(b.marks[id])) > 0) b.bingoAt[id] = b.called;
}

export function nextBingo(b: BingoState, now: number) {
  if (b.called < b.order.length) {
    b.called++;
    b.calledAt = now;
  }
}

/** Over once only one player (or nobody) is still without a bingo. */
export function bingoOver(b: BingoState, players: string[]): boolean {
  return players.filter((id) => b.bingoAt[id] === undefined).length <= 1;
}

/** Earliest bingo wins; whoever is left without one (or got it last) loses. */
export function judgeBingo(b: BingoState, players: string[]) {
  const at = (id: string) => b.bingoAt[id] ?? Infinity;
  const vals = players.map(at);
  const best = Math.min(...vals);
  const worst = Math.max(...vals);
  if (best === worst) return { winners: [], losers: [] };
  return { winners: players.filter((id) => at(id) === best), losers: players.filter((id) => at(id) === worst) };
}

// ---------------- ○×サバイバル ----------------

export const MARU_MIN = 2;
export const MARU_MAX_QUESTIONS = 15;
export const MARU_ANSWER_MS = 12_000;

/** Only statements with a settled answer. */
export const MARU_QUESTIONS: { q: string; a: boolean; note: string }[] = [
  { q: "パンダのしっぽは白い", a: true, note: "黒いイラストが多いけど、本物は白いです" },
  { q: "タコの心臓は3つある", a: true, note: "心臓が3つあります" },
  { q: "富士山は静岡県と山梨県にまたがっている", a: true, note: "2つの県にまたがっています" },
  { q: "トマトは野菜ではなく果物に分類されることがある", a: true, note: "植物学では果実です" },
  { q: "ペンギンは北極にもいる", a: false, note: "野生のペンギンは南半球だけ" },
  { q: "カタツムリには歯がある", a: true, note: "歯舌（しぜつ）という細かい歯がたくさんあります" },
  { q: "日本の国会議事堂は大阪にある", a: false, note: "東京都千代田区です" },
  { q: "金星は太陽系で一番熱い惑星", a: true, note: "厚い大気で水星より熱いです" },
  { q: "クジラは魚の仲間", a: false, note: "哺乳類です" },
  { q: "1年で一番昼が長い日は夏至", a: true, note: "北半球では夏至です" },
  { q: "虹の色は日本では7色とされることが多い", a: true, note: "国によって数え方が違います" },
  { q: "コアラはクマの仲間", a: false, note: "有袋類です" },
  { q: "東京スカイツリーは東京タワーより低い", a: false, note: "スカイツリー634m、東京タワー333m" },
  { q: "イルカは眠るとき脳を半分ずつ休ませる", a: true, note: "半球睡眠といいます" },
  { q: "日本で一番大きい湖は琵琶湖", a: true, note: "滋賀県の琵琶湖です" },
  { q: "ダチョウは飛べる", a: false, note: "飛べないけど走るのは速いです" },
  { q: "月は地球の周りを回っている", a: true, note: "約27日で1周します" },
  { q: "カバの汗は赤っぽい色に見える", a: true, note: "皮膚を守る赤っぽい液を出します" },
  { q: "サッカーは1チーム12人で試合をする", a: false, note: "11人です" },
  { q: "雷の光と音は同時に届く", a: false, note: "光の方が速いので音が遅れます" },
  { q: "日本の都道府県で一番面積が小さいのは香川県", a: true, note: "香川県です" },
  { q: "蚊は人の血を吸うのはメスだけ", a: true, note: "産卵のためにメスだけが吸います" },
  { q: "オリンピックの五輪の色に緑は入っていない", a: false, note: "青・黄・黒・緑・赤です" },
  { q: "キリンの首の骨の数は人間と同じ7個", a: true, note: "どちらも7個です" },
  { q: "水は100℃で凍る", a: false, note: "1気圧では0℃で凍り、100℃で沸騰します" },
  { q: "将棋の駒で一番多いのは歩", a: true, note: "1人9枚あります" },
  { q: "うるう年は4年に1回ある", a: true, note: "基本は4年に1回です（例外の年もあります）" },
];

export function startMaru(players: string[], now: number, rand: Rand): MaruState {
  return {
    items: shuffle(MARU_QUESTIONS, rand).slice(0, MARU_MAX_QUESTIONS),
    index: 0,
    answers: {},
    revealed: false,
    endsAt: now + MARU_ANSWER_MS,
    miss: Object.fromEntries(players.map((id) => [id, 0])),
    history: [],
  };
}

/** Closes the current question without telling anyone. No answer counts as wrong. Returns true when the game is over. */
export function closeMaruQuestion(m: MaruState, players: string[], now: number): boolean {
  const right = m.items[m.index].a;
  for (const id of players) if (m.answers[id] !== right) m.miss[id] = (m.miss[id] ?? 0) + 1;
  m.history.push({ ...m.answers });
  if (maruOver(m, players)) {
    m.revealed = true;
    return true;
  }
  m.index++;
  m.answers = {};
  m.endsAt = now + MARU_ANSWER_MS;
  return false;
}

export function maruOver(m: MaruState, players: string[]): boolean {
  return m.index + 1 >= m.items.length || players.every((id) => (m.miss[id] ?? 0) >= 1);
}

export function judgeMaru(m: MaruState, players: string[]) {
  const vals = players.map((id) => m.miss[id] ?? 0);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  if (min === max) return { winners: [], losers: [] };
  return { winners: players.filter((id) => (m.miss[id] ?? 0) === min), losers: players.filter((id) => (m.miss[id] ?? 0) === max) };
}

// ---------------- 目つぶりお絵かき ----------------

export const METSU_MIN = 3;
export const METSU_DRAW_MS = 25_000;
export const METSU_TOPICS = ["家", "木", "魚", "傘", "太陽", "花", "車", "雪だるま", "ケーキ", "時計", "船", "ねこ"];

export function startMetsu(players: string[], now: number, rand: Rand): MetsuState {
  const topics = shuffle(METSU_TOPICS, rand);
  const topic = Object.fromEntries(players.map((id, i) => [id, topics[i % topics.length]]));
  const choices = Object.fromEntries(
    players.map((id) => {
      const others = shuffle(
        METSU_TOPICS.filter((t) => t !== topic[id]),
        rand,
      ).slice(0, 3);
      return [id, shuffle([topic[id], ...others], rand)];
    }),
  );
  return { stage: "draw", topic, choices, images: {}, guesses: {}, endsAt: now + METSU_DRAW_MS + 4_000 };
}

export function metsuCorrect(m: MetsuState, players: string[]): Record<string, number> {
  const c = Object.fromEntries(players.map((id) => [id, 0]));
  for (const g of Object.values(m.guesses)) for (const [artist, t] of Object.entries(g)) if (artist in c && m.topic[artist] === t) c[artist]++;
  return c;
}

// ---------------- 罰ゲームすごろく ----------------

export const SUGO_MIN = 2;
export const SUGO_GOAL = 18;

/** Light tasks anyone can do, drinking or not. Some squares move you instead. */
export const SUGO_SQUARES: string[] = [
  "スタート",
  "右隣の人とハイタッチ",
  "10秒間変顔",
  "好きな食べ物を3つ言う",
  "2マス進む",
  "左隣の人のいいところを1つ言う",
  "動物のモノマネ",
  "最近あった小さな幸せを話す",
  "1回休み",
  "全員と握手",
  "子どもの頃の夢を発表",
  "3マス戻る",
  "好きな芸能人を発表",
  "決めポーズで5秒止まる",
  "次の乾杯の音頭をとる",
  "早口言葉「生麦生米生卵」を3回",
  "2マス戻る",
  "今日の感想を一言",
  "ゴール！",
];

export function squareMove(text: string): number {
  const m = text.match(/^(\d)マス(進む|戻る)$/);
  if (!m) return 0;
  return m[2] === "進む" ? Number(m[1]) : -Number(m[1]);
}

export function startSugo(players: string[], rand: Rand): SugoState {
  return { order: shuffle(players, rand), turn: 0, pos: Object.fromEntries(players.map((id) => [id, 0])), skip: {}, goals: [], last: null, stage: "roll" };
}

export function sugoTurn(s: SugoState): string {
  return s.order[s.turn % s.order.length];
}

/** Moves to the next player still playing, skipping 1回休み once. */
export function nextSugo(s: SugoState) {
  for (let i = 0; i < s.order.length * 2; i++) {
    s.turn++;
    const id = sugoTurn(s);
    if (s.goals.includes(id)) continue;
    if (s.skip[id]) {
      s.skip[id] = false;
      continue;
    }
    break;
  }
  s.stage = "roll";
}

export function rollSugo(s: SugoState, rand: Rand) {
  const id = sugoTurn(s);
  const die = 1 + Math.floor(rand() * 6);
  let at = Math.min(SUGO_GOAL, s.pos[id] + die);
  const square = SUGO_SQUARES[at];
  const move = squareMove(square);
  let moved: number | null = null;
  if (move) {
    at = Math.max(0, Math.min(SUGO_GOAL, at + move));
    moved = at;
  }
  if (square === "1回休み") s.skip[id] = true;
  s.pos[id] = at;
  if (at >= SUGO_GOAL && !s.goals.includes(id)) s.goals.push(id);
  s.last = { id, die, square, moved };
  s.stage = "task";
}

export function sugoOver(s: SugoState): boolean {
  return s.goals.length >= s.order.length - 1;
}

// ---------------- 爆弾解除 ----------------

export const DEFUSE_MIN = 3;
export const DEFUSE_MS = 180_000;
export const DEFUSE_TRIES = 3;

type Hint = { text: string; ok: (c: number[]) => boolean };

function hintPool(code: number[], rand: Rand): Hint[] {
  const pos = ["1桁目", "2桁目", "3桁目", "4桁目"];
  const hints: Hint[] = [];
  for (let i = 0; i < 4; i++) {
    const d = code[i];
    hints.push({ text: `${pos[i]}は${d % 2 ? "奇数" : "偶数"}`, ok: (c) => c[i] % 2 === d % 2 });
    const t = 2 + Math.floor(rand() * 6);
    hints.push(d > t ? { text: `${pos[i]}は${t}より大きい`, ok: (c) => c[i] > t } : { text: `${pos[i]}は${t}以下`, ok: (c) => c[i] <= t });
    hints.push({ text: `${pos[i]}は${d}`, ok: (c) => c[i] === d });
    for (let j = i + 1; j < 4; j++) {
      const s = d + code[j];
      hints.push({ text: `${pos[i]}と${pos[j]}を足すと${s}`, ok: (c) => c[i] + c[j] === s });
      hints.push(
        d > code[j]
          ? { text: `${pos[i]}は${pos[j]}より大きい`, ok: (c) => c[i] > c[j] }
          : { text: `${pos[i]}は${pos[j]}より小さい`, ok: (c) => c[i] < c[j] },
      );
    }
  }
  const absent = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].filter((n) => !code.includes(n));
  const n = absent[Math.floor(rand() * absent.length)];
  hints.push({ text: `${n}は使われていない`, ok: (c) => !c.includes(n) });
  const has = code[Math.floor(rand() * 4)];
  hints.push({ text: `${has}がどこかに入っている`, ok: (c) => c.includes(has) });
  return hints;
}

function allCodes(): number[][] {
  const out: number[][] = [];
  for (let a = 0; a < 10; a++)
    for (let b = 0; b < 10; b++)
      for (let c = 0; c < 10; c++)
        for (let d = 0; d < 10; d++) if (new Set([a, b, c, d]).size === 4) out.push([a, b, c, d]);
  return out;
}

/** A code with 4 different digits, and hints that together leave only it. Exact-digit hints only as a last resort. */
export function startDefuse(players: string[], now: number, rand: Rand): DefuseState {
  const code = shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], rand).slice(0, 4);
  const pool = shuffle(hintPool(code, rand), rand).sort((a, b) => Number(/は\d$/.test(a.text)) - Number(/は\d$/.test(b.text)));
  let left = allCodes();
  const chosen: string[] = [];
  for (const h of pool) {
    if (left.length > 1) {
      const next = left.filter(h.ok);
      if (next.length < left.length) {
        left = next;
        chosen.push(h.text);
      }
    } else if (chosen.length < players.length) chosen.push(h.text);
    else break;
  }
  const order = shuffle(players, rand);
  const hints: Record<string, string[]> = Object.fromEntries(players.map((id) => [id, []]));
  chosen.forEach((t, i) => hints[order[i % order.length]].push(t));
  return { code: code.join(""), hints, guesses: [], endsAt: now + DEFUSE_MS + 3_000, solved: false };
}

// ---------------- 一斉あっちむいてホイ ----------------

export const HOI_MIN = 2;
export const HOI_ROUND_CHOICES = [5, 10];
export const HOI_LEAD_MS = 1_800;
export const HOI_ANSWER_MS = 1_500;
export const HOI_REVEAL_MS = 2_200;
export const HOI_DIRS = ["up", "down", "left", "right"] as const;

export function startHoi(rounds: number, players: string[], now: number, rand: Rand): HoiState {
  return {
    config: { rounds },
    index: 0,
    dir: HOI_DIRS[Math.floor(rand() * 4)],
    showAt: now + HOI_LEAD_MS,
    endsAt: now + HOI_LEAD_MS + HOI_ANSWER_MS,
    nextAt: 0,
    answers: {},
    revealed: false,
    fails: Object.fromEntries(players.map((id) => [id, 0])),
  };
}

/** Looking the same way as the arrow, or not looking in time, is a fail. */
export function revealHoi(h: HoiState, players: string[], now: number) {
  for (const id of players) {
    const a = h.answers[id];
    if (!a || a.dir === h.dir) h.fails[id] = (h.fails[id] ?? 0) + 1;
  }
  h.revealed = true;
  h.nextAt = now + HOI_REVEAL_MS;
}

export function nextHoi(h: HoiState, now: number, rand: Rand) {
  h.index++;
  h.dir = HOI_DIRS[Math.floor(rand() * 4)];
  h.showAt = now + HOI_LEAD_MS;
  h.endsAt = h.showAt + HOI_ANSWER_MS;
  h.answers = {};
  h.revealed = false;
  h.nextAt = 0;
}
