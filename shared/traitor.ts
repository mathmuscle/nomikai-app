// 裏切り者は誰だ！: everyone works together on short missions while the traitor quietly spoils them,
// then the group votes on who it was.

import { freshFirst, pickFresh, type Seen } from "./fresh";
import { fullDeck, rankOf } from "./cards";
import { APPROX_QUESTIONS, makeStroopQuestion } from "./party5";
import { NUMBER_TOPICS } from "./party2";
import { countVotes } from "./party";
import { dropLateStack, dropStack, stackHeight, stackHolder, startStack } from "./party6";
import { defuseBlown, guessDefuse, pressDefuse, shuffle, startDefuse } from "./party7";
import { currentDrawer, findBreaks, lastDrawing, START_WORDS, toHiragana, validWord } from "./shiritori";
import { POSE_TOPICS, TRAITOR_MATCH } from "./traitorTopics";
import type { MissionKind, MissionResult, TraitorAct, TraitorConfig, TraitorMission, TraitorState } from "./types";

type Rand = () => number;
type M<K extends MissionKind> = Extract<TraitorMission, { kind: K }>;

export const TRAITOR_MIN = 4;
export const TRAITOR_MISSION_CHOICES = [3, 5];
/** Points the others get for finding a traitor. */
export const TRAITOR_TALK_MS = 120_000;
/** Time for the phones' last messages to arrive after a deadline. */
const LATE_MS = 2_500;
const LEAD_MS = 3_000;

const STOP_TURN_MS = 20_000;
const STOP_MISS_MS = 3_000;
const POSE_MS = 60_000;
const SUM_MS = 30_000;
export const SUM_TRIES = 3;
export const SUM_MAX = 10;
const SUM_MISSING = 5;
const MATCH_MS = 20_000;
export const MATCH_QUESTIONS = 3;
export const MATCH_GOAL = 2;
const MEMORY_PAIRS = 8;
const MEMORY_TURN_MS = 15_000;
const MEMORY_SHOW_MS = 1_600;
export const TOUCH_COUNT = 24;
const TOUCH_MS = 48_000;
export const TOUCH_MISS_MS = 2_000;
export const DRAW_MAX = 6;
const DRAW_MS = 45_000;
const NUMBER_MS = 150_000;
const MASH_MS = 10_000;
const MASH_EACH = 70;
const AVERAGE_MS = 45_000;
export const AVERAGE_WITHIN = 0.3;
const COUNT_MS = 30_000;
export const COUNT_TRIES = 3;
/** Two presses closer than this count as pressed together. */
export const COUNT_CLASH_MS = 500;
const COLOR_MS = 3_500;
const COLOR_GAP_MS = 1_500;
const TILT_BEGIN_MS = 20_000;
export const TILT_HOLD_MS = 8_000;
/** The relay starts with the wind and circle of this far into 傾けバランス, so it isn't too easy. */
export const TILT_HEAD_START_MS = 4_000;

const some = <T>(items: readonly T[], rand: Rand): T => items[Math.floor(rand() * items.length)];
const sec = (ms: number) => (ms / 1000).toFixed(2);
const sumOf = (picks: Record<string, number>) => Object.values(picks).reduce((a, b) => a + b, 0);
const chosen = (items: unknown[], index: number) => Number.isInteger(index) && index >= 0 && index < items.length;
const known = (id: string, table: object) => Object.hasOwn(table, id);

export function traitorsFor(players: number): number {
  return players >= 8 ? 2 : 1;
}

// How strict each mission is, by number of players.
export const stopLimit = (n: number) => n * 400;
export const posersFor = (n: number) => (n <= 5 ? 2 : 3);
export const poseNeeded = (n: number) => {
  const guessers = n - posersFor(n);
  return guessers - Math.floor(guessers / 4);
};
export const sumWithin = (n: number) => (n <= 5 ? 1 : n <= 8 ? 2 : 3);
export const stackGoal = (n: number) => Math.max(8, n);
export const matchNeeded = (n: number) => Math.ceil(n * 0.6);
const memoryLimit = 6;
export const drawersFor = (n: number) => Math.min(DRAW_MAX, n);
export const numberWithin = (n: number) => Math.floor(n / 3);
export const mashGoal = (n: number) => n * MASH_EACH;
export const colorTotal = (n: number) => n * 2;
/** Mistakes the relays forgive. */
export const slipsAllowed = (n: number) => (n >= 8 ? 2 : 1);

export interface MissionInfo {
  name: string;
  how: string[];
  goal: (n: number) => string;
  /** Shown only on a traitor's phone. */
  trick: string;
}

/** Every mission. Taking one out of here takes it out of the game. */
export const MISSIONS: Record<MissionKind, MissionInfo> = {
  stop: {
    name: "全員でぴったり",
    how: ["1人ずつ順番に、目標の秒数でタイマーを止めます", "計測中の時間は本人にも見えません"],
    goal: (n) => `全員のズレの合計が${sec(stopLimit(n))}秒以内なら成功`,
    trick: "1秒くらいズラせば、かなり苦しくなります",
  },
  pose: {
    name: "ポーズ伝達",
    how: ["ポーズ役のスマホにだけお題が出ます。声を出さずにポーズで伝えます", "ほかの人は相談なしで、6つの中から選びます"],
    goal: (n) => {
      const guessers = n - posersFor(n);
      return poseNeeded(n) === guessers ? `答える${guessers}人全員が正解なら成功` : `答える${guessers}人のうち${poseNeeded(n)}人以上が正解なら成功`;
    },
    trick: "まぎらわしいポーズや、似た答えを選ぶのが自然です",
  },
  defuse: {
    name: "爆弾解除",
    how: ["1人ずつ違うヒントを口で伝え合い、4けたのコードを当てます", "誰がどのヒントを持っていたかは、最後まで発表されません"],
    goal: () => "3分以内、3回まちがえる前に解除できれば成功",
    trick: "自分のヒントはウソを伝えてもバレません",
  },
  sum: {
    name: "ぴったり合計",
    how: ["相談なしで、全員が1〜10をこっそり選びます", `チャンスは${SUM_TRIES}回。1回ごとに合計だけが発表されます`],
    goal: (n) => `合計が目標から±${sumWithin(n)}以内になれば成功`,
    trick: "合計が足りないときに小さい数を。最後に全員の数字が発表されます",
  },
  stack: {
    name: "積み木リレー",
    how: ["1人ずつ順番に、動くブロックをタップで落とします", "はみ出した分は削れて細くなります"],
    goal: (n) => `崩さずに${stackGoal(n)}段積めれば成功`,
    trick: "崩さなくても、大きく削るだけで次の人が苦しみます",
  },
  match: {
    name: "以心伝心",
    how: [`相談なしで、同じ問題に全員が答えます。全部で${MATCH_QUESTIONS}問`, "みんなが選びそうな答えをねらいます"],
    goal: (n) => `${matchNeeded(n)}人以上がそろう問題が${MATCH_GOAL}問あれば成功`,
    trick: "2番目に人気がありそうな答えなら疑われにくいです",
  },
  memory: {
    name: "神経衰弱リレー",
    how: ["1人2枚ずつ順番にめくって、同じ数字をそろえます", "相談OK。覚えているカードを教え合います"],
    goal: () => `はずれが${memoryLimit}回以内のうちに、${MEMORY_PAIRS}組全部そろえば成功`,
    trick: "「忘れた」で1回はずすか、うその場所を教えます",
  },
  touch: {
    name: "数字タッチリレー",
    how: [`1から${TOUCH_COUNT}まで、1人1つずつ交代でタッチします`, `まちがえると残り時間が${TOUCH_MISS_MS / 1000}秒減ります`],
    goal: () => `${TOUCH_MS / 1000}秒以内に${TOUCH_COUNT}まで押せれば成功`,
    trick: "見つからないふりで、数秒だけ遅らせます",
  },
  draw: {
    name: "絵しりとりリレー",
    how: ["前の人の絵だけを見て、しりとりになる絵を描きます。1人45秒", "声に出すのは禁止。描いたものの名前は最後に発表されます"],
    goal: (n) => `${drawersFor(n)}人が描いて、つながらない所が1つまでなら成功`,
    trick: "何にでも見える絵を描くと、次の人がまちがえます",
  },
  number: {
    name: "価値観ナンバー",
    how: ["1〜100の秘密の数字を、お題に合うもので例えて伝え合います。数字は言えません", "全員で大きい順に並べます"],
    goal: (n) => `大小が逆の組み合わせが${numberWithin(n)}組までなら成功`,
    trick: "自分の数字を、20〜30ずらした例えで伝えます",
  },
  mash: {
    name: "連打チャレンジ",
    how: ["全員同時に10秒間、画面を連打します"],
    goal: (n) => `全員の合計が${mashGoal(n)}回以上なら成功`,
    trick: "一生けんめいな顔で、少しだけ遅く。回数は後で発表されます",
  },
  average: {
    name: "みんなの平均クイズ",
    how: ["数を当てる問題に、相談なしで全員が答えます"],
    goal: () => `全員の平均が、正解から${AVERAGE_WITHIN * 100}%以内なら成功`,
    trick: "ありえそうな範囲で、大きめの数を答えます",
  },
  count: {
    name: "かぶらずカウント",
    how: ["相談や合図は禁止。1から順に、1人1回ずつボタンを押します", `同時に押したら最初から。チャンスは${COUNT_TRIES}回`],
    goal: (n) => `かぶらずに${n}まで数えられれば成功`,
    trick: "誰かが押しそうな瞬間に、合わせて押します",
  },
  stroop: {
    name: "色だましリレー",
    how: ["1人ずつ順番に、文字の「色」を答えます。読み方にだまされないように", "答える時間は3秒ほど"],
    goal: (n) => `${colorTotal(n)}問で、まちがいが${slipsAllowed(n)}回までなら成功`,
    trick: "書いてある文字のほうを押すと、うっかりに見えます",
  },
  tilt: {
    name: "傾けバランスリレー",
    how: [`1人ずつ順番に、スマホを傾けて玉を円の中に${TILT_HOLD_MS / 1000}秒間保ちます`],
    goal: (n) => `落とした人が${slipsAllowed(n)}人までなら成功`,
    trick: "風に負けたふりをして落とします",
  },
};

export const MISSION_KINDS = Object.keys(MISSIONS) as MissionKind[];

export function startTraitor(config: TraitorConfig, order: string[], rand: Rand, avoid: MissionKind[] = []): TraitorState {
  const mixed = shuffle(MISSION_KINDS, rand);
  const missions = [...mixed.filter((k) => !avoid.includes(k)), ...mixed.filter((k) => avoid.includes(k))].slice(0, config.missions);
  const traitorCount = traitorsFor(order.length);
  return {
    config,
    order: [...order],
    traitors: shuffle(order, rand).slice(0, traitorCount),
    traitorCount,
    stage: "role",
    step: 0,
    ok: [],
    missions,
    index: 0,
    mission: null,
    results: [],
    talkEndsAt: 0,
    votes: {},
    runoff: null,
    votedOut: null,
  };
}

/** Whose turn a relay is on. Each mission starts one person further round. */
export function relayPlayer(t: TraitorState, turn: number): string {
  return t.order[(t.index + turn) % t.order.length];
}

/** Whose turn it is in the current mission; null when everyone acts at once. */
export function missionPlayer(t: TraitorState): string | null {
  const m = t.mission;
  if (!m || t.stage !== "play") return null;
  switch (m.kind) {
    case "stop":
    case "memory":
    case "stroop":
    case "tilt":
      return relayPlayer(t, m.turn);
    case "touch":
      return relayPlayer(t, m.next - 1);
    case "stack":
      return stackHolder(m.tower);
    case "draw":
      return currentDrawer(m.chain);
    default:
      return null;
  }
}

/** When phones should ask the server to move the mission along. */
export function missionDue(m: TraitorMission): number {
  return m.kind === "stack" ? m.tower.turnEndsAt : m.kind === "mash" || m.kind === "draw" ? m.endsAt + LATE_MS : m.endsAt;
}

/** What this room has already had, by list. */
type TraitorSeen = Partial<Record<"pose" | "traitorMatch" | "start" | "number" | "approx", Seen>>;

function makeMission(t: TraitorState, kind: MissionKind, now: number, rand: Rand, seen: TraitorSeen): TraitorMission {
  const n = t.order.length;
  const order = t.order.map((_, i) => relayPlayer(t, i));
  switch (kind) {
    case "stop":
      return { kind, endsAt: now + STOP_TURN_MS, target: 4 + Math.floor(rand() * 4), turn: 0, diffs: {} };
    case "pose": {
      const choices = shuffle(pickFresh(POSE_TOPICS, rand, seen.pose), rand);
      return { kind, endsAt: now + POSE_MS, posers: shuffle(t.order, rand).slice(0, posersFor(n)), choices, answer: Math.floor(rand() * choices.length), picks: {} };
    }
    case "defuse": {
      const d = startDefuse(t.order, now, rand);
      return { kind, endsAt: d.endsAt, bomb: d.bombs[0] };
    }
    case "sum":
      return { kind, endsAt: now + SUM_MS, target: n * 4 + Math.floor(rand() * (n * 3 + 1)), picks: {}, sums: [], log: [] };
    case "stack":
      return { kind, endsAt: 0, goal: stackGoal(n), tower: slowTower(startStack(order, now, rand)) };
    case "match":
      return { kind, endsAt: now + MATCH_MS, questions: freshFirst(TRAITOR_MATCH, rand, seen.traitorMatch).slice(0, MATCH_QUESTIONS), index: 0, picks: {}, best: [], log: [] };
    case "memory": {
      const ranks = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], rand).slice(0, MEMORY_PAIRS);
      const deck = shuffle(ranks.flatMap((r) => fullDeck().filter((c) => rankOf(c) === r).slice(0, 2)), rand);
      return { kind, endsAt: now + MEMORY_TURN_MS, deck, open: [], flipped: [], turn: 0, showing: false, misses: [], limit: memoryLimit };
    }
    case "touch": {
      const startAt = now + LEAD_MS;
      const layout = shuffle(Array.from({ length: TOUCH_COUNT }, (_, i) => i + 1), rand);
      return { kind, startAt, endsAt: startAt + TOUCH_MS, layout, next: 1, lastAt: startAt, spent: {}, misses: {} };
    }
    case "draw":
      return {
        kind,
        endsAt: now + DRAW_MS,
        chain: { team: null, order: order.slice(0, drawersFor(n)), startWord: pickFresh(START_WORDS, rand, seen.start), turns: [], turnStartedAt: now },
      };
    case "number": {
      const numbers = shuffle(Array.from({ length: 100 }, (_, i) => i + 1), rand);
      return {
        kind,
        endsAt: now + NUMBER_MS,
        topic: pickFresh(NUMBER_TOPICS, rand, seen.number),
        numbers: Object.fromEntries(t.order.map((id, i) => [id, numbers[i]])),
        order: shuffle(t.order, rand),
        ok: [],
      };
    }
    case "mash":
      return { kind, startAt: now + LEAD_MS, endsAt: now + LEAD_MS + MASH_MS, goal: mashGoal(n), counts: {} };
    case "average": {
      // An average of years is always close, so those are left out.
      const { q, unit, answer } = pickFresh(APPROX_QUESTIONS, rand, seen.approx, (x) => x.unit === "年");
      return { kind, endsAt: now + AVERAGE_MS, q, unit, answer, picks: {} };
    }
    case "count":
      return { kind, startAt: now + LEAD_MS, endsAt: now + LEAD_MS + COUNT_MS, pressed: [], tries: 0, clash: null };
    case "stroop":
      return { kind, showAt: now + LEAD_MS, endsAt: now + LEAD_MS + COLOR_MS, q: makeStroopQuestion(rand), turn: 0, total: colorTotal(n), misses: [], last: null };
    case "tilt":
      return { kind, startAt: 0, endsAt: now + TILT_BEGIN_MS, turn: 0, falls: [] };
  }
}

/** The relay tower keeps a gentler speed than スマホ積み木, because everyone has to get it to the goal. */
function slowTower<T extends { blocks: unknown[]; periodMs: number }>(tower: T): T {
  tower.periodMs = Math.max(1_600, 2_400 - (tower.blocks.length - 1) * 80);
  return tower;
}

function report(t: TraitorState, ok: boolean, note: string, rows: MissionResult["rows"]) {
  t.results.push({ kind: t.mission!.kind, ok, note, rows });
  t.stage = "report";
  t.step++;
}

const rowsOf = (t: TraitorState, text: (id: string) => string, bad?: (id: string) => boolean): MissionResult["rows"] =>
  t.order.map((id) => ({ id, text: text(id), ...(bad?.(id) ? { bad: true } : {}) }));

// ---- Moving through the game ----

/** 次へ, whatever that means on the current screen. */
export function nextTraitor(t: TraitorState, now: number, rand: Rand, seen: TraitorSeen = {}) {
  if (t.stage === "brief") {
    t.mission = makeMission(t, t.missions[t.index], now, rand, seen);
    t.stage = "play";
  } else if (t.stage === "report") {
    const side = missionsWonBy(t);
    t.mission = null;
    if (side === "friends") t.stage = "done";
    else if (!side && t.index + 1 < t.missions.length) {
      t.index++;
      t.stage = "brief";
    } else {
      t.stage = "talk";
      t.talkEndsAt = now + TRAITOR_TALK_MS;
    }
  } else if (t.stage === "talk") {
    t.stage = "vote";
  } else return;
  t.step++;
}

/** Another mission instead of the one about to start (someone's phone can't do it, or nobody feels like it). */
export function swapMission(t: TraitorState, rand: Rand) {
  if (t.stage !== "brief") return;
  t.missions[t.index] = some(MISSION_KINDS.filter((k) => !t.missions.includes(k)), rand);
  t.step++;
}

function beginBrief(t: TraitorState) {
  t.stage = "brief";
  t.step++;
}

/** Who the group is waiting for. The missions have their own time limits. */
export function traitorWaiting(t: TraitorState): string[] {
  if (t.stage === "role") return t.order.filter((id) => !t.ok.includes(id));
  if (t.stage === "vote") return t.order.filter((id) => !known(id, t.votes));
  return [];
}

/** Goes on without these people, whose phones are offline. */
export function skipTraitor(t: TraitorState, ids: string[]) {
  if (t.stage === "role") {
    t.ok.push(...ids);
    if (traitorWaiting(t).length === 0) beginBrief(t);
  } else if (t.stage === "vote") closeVote(t);
}

/** The most votes names one person. A tie is voted on once more; still tied, the traitor gets away. */
function closeVote(t: TraitorState) {
  const counts = Object.entries(countVotes(t.votes));
  const max = Math.max(0, ...counts.map(([, n]) => n));
  const top = counts.filter(([, n]) => n === max).map(([id]) => id);
  if (top.length > 1 && !t.runoff) {
    t.runoff = top;
    t.votes = {};
  } else {
    t.votedOut = top.length === 1 ? top[0] : null;
    t.stage = "done";
  }
  t.step++;
}

export interface TraitorOutcome {
  caught: boolean;
  /** Enough missions succeeded: the friends win without a vote. */
  cleared: boolean;
  friendsWin: boolean;
}

/** How many missions decide it, for either side: more than half. */
export function missionsNeeded(missions: number): number {
  return Math.floor(missions / 2) + 1;
}

/** Which side the missions have gone to, or null while both still have a chance. */
export function missionsWonBy(t: TraitorState): "friends" | "traitors" | null {
  const need = missionsNeeded(t.missions.length);
  const good = t.results.filter((r) => r.ok).length;
  return good >= need ? "friends" : t.results.length - good >= need ? "traitors" : null;
}

/**
 * The traitors have to do both: spoil enough missions, and stay hidden in the vote.
 * The missions stop as soon as either side has enough, so there is never one that doesn't matter.
 */
export function traitorOutcome(t: TraitorState): TraitorOutcome {
  const caught = t.votedOut !== null && t.traitors.includes(t.votedOut);
  const cleared = missionsWonBy(t) === "friends";
  return { caught, cleared, friendsWin: caught || cleared };
}

export function judgeTraitor(t: TraitorState, players: string[]) {
  if (t.stage !== "done") return { winners: [], losers: [] };
  const { friendsWin } = traitorOutcome(t);
  const wins = (id: string) => t.traitors.includes(id) !== friendsWin;
  return { winners: players.filter(wins), losers: players.filter((id) => !wins(id)) };
}

// ---- Playing ----

export function actTraitor(t: TraitorState, id: string, step: number, act: TraitorAct, now: number, rand: Rand) {
  if (step !== t.step || !t.order.includes(id)) return; // meant for the screen before
  if (t.stage === "role") {
    if (act.do === "ok" && !t.ok.includes(id)) t.ok.push(id);
    if (traitorWaiting(t).length === 0) beginBrief(t);
    return;
  }
  if (t.stage === "vote") {
    if (act.do !== "vote" || act.target === id || !(t.runoff ?? t.order).includes(act.target)) return;
    t.votes[id] = act.target;
    if (traitorWaiting(t).length === 0) closeVote(t);
    return;
  }
  if (t.stage === "play") play(t, t.mission!, id, act, now, rand);
}

function play(t: TraitorState, m: TraitorMission, id: string, act: TraitorAct, now: number, rand: Rand) {
  const turn = missionPlayer(t);
  if (turn !== null && turn !== id) return;
  switch (m.kind) {
    case "stop":
      if (act.do === "stop" && Number.isFinite(act.ms)) stopAt(t, m, Math.min(STOP_MISS_MS, Math.abs(Math.round(act.ms) - m.target * 1000)), now);
      return;
    case "pose":
      if (act.do !== "pick" || m.posers.includes(id) || !chosen(m.choices, act.value)) return;
      m.picks[id] = act.value;
      if (Object.keys(m.picks).length === t.order.length - m.posers.length) endPose(t, m);
      return;
    case "defuse":
      if (act.do === "key") pressDefuse(m.bomb, id, act.key);
      if (act.do === "code" && typeof act.code === "string" && guessDefuse(m.bomb, id, act.code)) endDefuse(t, m);
      return;
    case "sum":
      if (act.do !== "pick" || !Number.isInteger(act.value) || act.value < 1 || act.value > SUM_MAX) return;
      m.picks[id] = act.value;
      if (Object.keys(m.picks).length === t.order.length) closeSum(t, m, now);
      return;
    case "stack": {
      if (act.do !== "drop" || !Number.isFinite(act.x) || now < m.tower.turnStartAt) return;
      afterDrop(t, m, dropStack(m.tower, act.x, now));
      return;
    }
    case "match":
      if (act.do !== "pick" || !chosen(m.questions[m.index].choices, act.value)) return;
      m.picks[id] = act.value;
      if (Object.keys(m.picks).length === t.order.length) closeMatch(t, m, now);
      return;
    case "memory":
      if (act.do === "pick" && chosen(m.deck, act.value)) flip(t, m, act.value, now);
      return;
    case "touch":
      if (act.do === "pick") touch(t, m, id, act.value, now);
      return;
    case "draw": {
      if (act.do !== "draw" || typeof act.word !== "string" || !validWord(act.word)) return;
      const image = typeof act.image === "string" && act.image.startsWith("data:image/") && act.image.length <= 200_000 ? act.image : null;
      drawn(t, m, id, image, toHiragana(act.word), now);
      return;
    }
    case "number":
      if (act.do === "order") {
        const ids = Array.isArray(act.order) ? act.order : [];
        if (ids.length !== t.order.length || !t.order.every((p) => ids.includes(p))) return;
        m.order = ids;
        m.ok = []; // everyone looks at the new order again
      }
      if (act.do === "ok") {
        m.ok = m.ok.includes(id) ? m.ok.filter((p) => p !== id) : [...m.ok, id];
        if (m.ok.length > t.order.length / 2) endNumber(t, m);
      }
      return;
    case "mash":
      if (act.do !== "pick" || !Number.isFinite(act.value) || now < m.endsAt - 1_000 || known(id, m.counts)) return;
      m.counts[id] = Math.max(0, Math.round(act.value));
      if (Object.keys(m.counts).length === t.order.length) endMash(t, m);
      return;
    case "average":
      if (act.do !== "pick" || !Number.isFinite(act.value) || act.value < 0) return;
      m.picks[id] = act.value;
      if (Object.keys(m.picks).length === t.order.length) endAverage(t, m);
      return;
    case "count":
      if (act.do === "tap") press(t, m, id, now);
      return;
    case "stroop":
      if (act.do === "color" && now >= m.showAt && m.q.choices.includes(act.color)) color(t, m, act.color === m.q.ink, now, rand);
      return;
    case "tilt":
      if (act.do === "begin" && !m.startAt) {
        m.startAt = now + LEAD_MS;
        m.endsAt = m.startAt + TILT_HOLD_MS;
      }
      if (act.do === "fall" && m.startAt && now >= m.startAt) balanced(t, m, false, now);
      return;
  }
}

/** A deadline has passed: moves the mission along without whoever it was waiting for. */
export function tickTraitor(t: TraitorState, now: number, rand: Rand) {
  const m = t.mission;
  if (t.stage !== "play" || !m || now < missionDue(m)) return;
  switch (m.kind) {
    case "stop":
      return stopAt(t, m, STOP_MISS_MS, now);
    case "pose":
      return endPose(t, m);
    case "defuse":
      return endDefuse(t, m);
    case "sum":
      return closeSum(t, m, now);
    case "stack":
      return afterDrop(t, m, dropLateStack(m.tower, now));
    case "match":
      return closeMatch(t, m, now);
    case "memory":
      return missed(t, m, now); // a miss has been shown, or nobody turned the cards in time
    case "touch":
      return endTouch(t, m, false);
    case "draw":
      return drawn(t, m, currentDrawer(m.chain)!, null, null, now);
    case "number":
      return endNumber(t, m);
    case "mash":
      return endMash(t, m);
    case "average":
      return endAverage(t, m);
    case "count":
      return recount(t, m, null, now);
    case "stroop":
      return color(t, m, false, now, rand);
    case "tilt":
      return balanced(t, m, m.startAt > 0, now);
  }
}

function stopAt(t: TraitorState, m: M<"stop">, diff: number, now: number) {
  m.diffs[relayPlayer(t, m.turn)] = diff;
  m.turn++;
  m.endsAt = now + STOP_TURN_MS;
  t.step++;
  if (m.turn < t.order.length) return;
  const total = sumOf(m.diffs);
  const limit = stopLimit(t.order.length);
  report(t, total <= limit, `ズレの合計 ${sec(total)}秒（${sec(limit)}秒以内で成功）`, rowsOf(t, (id) => (m.diffs[id] >= STOP_MISS_MS ? `${sec(STOP_MISS_MS)}秒以上` : `${sec(m.diffs[id])}秒ズレ`)));
}

function endPose(t: TraitorState, m: M<"pose">) {
  const right = Object.values(m.picks).filter((p) => p === m.answer).length;
  const need = poseNeeded(t.order.length);
  report(
    t,
    right >= need,
    `お題は「${m.choices[m.answer]}」。正解 ${right}人（${need}人以上で成功）`,
    rowsOf(
      t,
      (id) => (m.posers.includes(id) ? "ポーズ役" : m.choices[m.picks[id]] ?? "答えなし"),
      (id) => !m.posers.includes(id) && m.picks[id] !== m.answer,
    ),
  );
}

/** Nobody's hints are shown, so a traitor can lie about theirs. */
function endDefuse(t: TraitorState, m: M<"defuse">) {
  const why = m.bomb.solved ? "解除成功！" : defuseBlown(m.bomb) ? "3回まちがえて爆発…" : "時間切れで爆発…";
  report(t, m.bomb.solved, `${why}コードは ${m.bomb.code}`, m.bomb.guesses.map((g) => ({ id: g.id, text: `${g.code} を入力`, bad: g.code !== m.bomb.code })));
}

function closeSum(t: TraitorState, m: M<"sum">, now: number) {
  for (const id of t.order) m.picks[id] ??= SUM_MISSING;
  const total = sumOf(m.picks);
  m.sums.push(total);
  m.log.push(m.picks);
  m.picks = {};
  m.endsAt = now + SUM_MS;
  t.step++;
  const ok = Math.abs(total - m.target) <= sumWithin(t.order.length);
  if (ok || m.sums.length === SUM_TRIES) report(t, ok, `目標 ${m.target}、合計 ${m.sums.join(" → ")}`, rowsOf(t, (id) => m.log.map((p) => p[id]).join(" → ")));
}

function afterDrop(t: TraitorState, m: M<"stack">, fell: boolean) {
  const height = stackHeight(m.tower);
  slowTower(m.tower);
  t.step++;
  if (!fell && height < m.goal) return;
  // How much each person's drops cut off the tower.
  const cut: Record<string, number> = {};
  m.tower.blocks.forEach((b, i, all) => i > 0 && (cut[b.by] = (cut[b.by] ?? 0) + all[i - 1].w - b.w));
  report(
    t,
    !fell,
    fell ? `${height}段で崩れました（目標 ${m.goal}段）` : `${m.goal}段 積めました！`,
    rowsOf(
      t,
      (id) => (id === m.tower.collapsed?.id ? "ここで崩れた" : known(id, cut) ? `削れた幅 ${Math.round((cut[id] / 60) * 100)}%` : "出番なし"),
      (id) => id === m.tower.collapsed?.id,
    ),
  );
}

function closeMatch(t: TraitorState, m: M<"match">, now: number) {
  const counts = m.questions[m.index].choices.map((_, i) => Object.values(m.picks).filter((p) => p === i).length);
  m.best.push(Math.max(...counts));
  m.log.push(m.picks);
  m.picks = {};
  m.endsAt = now + MATCH_MS;
  m.index++;
  t.step++;
  if (m.index < m.questions.length) return;
  const need = matchNeeded(t.order.length);
  const hits = m.best.filter((n) => n >= need).length;
  report(
    t,
    hits >= MATCH_GOAL,
    `${m.best.map((n, i) => `${i + 1}問目 ${n}人`).join("、")}（${need}人以上が${MATCH_GOAL}問で成功）`,
    rowsOf(t, (id) => m.log.map((p, i) => m.questions[i].choices[p[id]] ?? "なし").join("・")),
  );
}

function flip(t: TraitorState, m: M<"memory">, index: number, now: number) {
  if (m.showing || m.open.includes(index) || m.flipped.includes(index)) return;
  m.flipped.push(index);
  if (m.flipped.length < 2) return;
  const [a, b] = m.flipped;
  if (rankOf(m.deck[a]) !== rankOf(m.deck[b])) {
    m.showing = true;
    m.endsAt = now + MEMORY_SHOW_MS;
    return;
  }
  m.open.push(a, b);
  passMemory(t, m, now);
  if (m.open.length === m.deck.length) endMemory(t, m, true);
}

function passMemory(t: TraitorState, m: M<"memory">, now: number) {
  m.flipped = [];
  m.showing = false;
  m.turn++;
  m.endsAt = now + MEMORY_TURN_MS;
  t.step++;
}

function missed(t: TraitorState, m: M<"memory">, now: number) {
  m.misses.push(relayPlayer(t, m.turn));
  passMemory(t, m, now);
  if (m.misses.length > m.limit) endMemory(t, m, false);
}

function endMemory(t: TraitorState, m: M<"memory">, ok: boolean) {
  report(t, ok, `${m.open.length / 2}組そろって、はずれ ${m.misses.length}回（${m.limit}回以内で成功）`, rowsOf(t, (id) => `はずれ ${m.misses.filter((x) => x === id).length}回`));
}

function touch(t: TraitorState, m: M<"touch">, id: string, value: number, now: number) {
  if (now < m.startAt || !m.layout.includes(value) || value < m.next) return;
  if (value !== m.next) {
    m.misses[id] = (m.misses[id] ?? 0) + 1;
    m.endsAt -= TOUCH_MISS_MS;
    return;
  }
  m.spent[id] = (m.spent[id] ?? 0) + now - m.lastAt;
  m.lastAt = now;
  m.next++;
  t.step++;
  if (m.next > TOUCH_COUNT) endTouch(t, m, now <= m.endsAt);
}

function endTouch(t: TraitorState, m: M<"touch">, ok: boolean) {
  const turns = (id: string) => Array.from({ length: m.next - 1 }, (_, i) => relayPlayer(t, i)).filter((x) => x === id).length;
  report(
    t,
    ok,
    ok ? `残り${sec(Math.max(0, m.endsAt - m.lastAt))}秒でゴール！` : `${m.next - 1}まで押したところで時間切れ`,
    rowsOf(t, (id) => `${turns(id) ? `平均${sec((m.spent[id] ?? 0) / turns(id))}秒` : "押せず"}${m.misses[id] ? `・ミス${m.misses[id]}回` : ""}`),
  );
}

function drawn(t: TraitorState, m: M<"draw">, id: string, image: string | null, word: string | null, now: number) {
  m.chain.turns.push({ playerId: id, image, word, missed: !image });
  m.chain.turnStartedAt = now;
  m.endsAt = now + DRAW_MS;
  t.step++;
  if (m.chain.turns.length < m.chain.order.length) return;
  const breaks = findBreaks([m.chain]);
  report(
    t,
    breaks.length <= 1,
    `「${m.chain.startWord}」からスタート。つながらない所 ${breaks.length}つ（1つまでなら成功）`,
    m.chain.turns.map((turn, i) => ({ id: turn.playerId, text: turn.word && !turn.missed ? turn.word : "描けなかった", ...(breaks.some((b) => b.turn === i) ? { bad: true } : {}) })),
  );
}

/** Pairs standing the wrong way round. */
export function wrongPairs(order: string[], numbers: Record<string, number>): number {
  return order.reduce((sum, a, i) => sum + order.slice(i + 1).filter((b) => numbers[a] < numbers[b]).length, 0);
}

function endNumber(t: TraitorState, m: M<"number">) {
  const wrong = wrongPairs(m.order, m.numbers);
  const within = numberWithin(t.order.length);
  report(
    t,
    wrong <= within,
    `お題「${m.topic}」。大小が逆の組み合わせ ${wrong}組（${within}組までなら成功）`,
    m.order.map((id) => ({ id, text: String(m.numbers[id]) })),
  );
}

function endMash(t: TraitorState, m: M<"mash">) {
  const total = sumOf(m.counts);
  report(t, total >= m.goal, `合計 ${total}回（目標 ${m.goal}回）`, rowsOf(t, (id) => (known(id, m.counts) ? `${m.counts[id]}回` : "記録なし")));
}

function endAverage(t: TraitorState, m: M<"average">) {
  const count = Object.keys(m.picks).length;
  const avg = count ? sumOf(m.picks) / count : 0;
  const show = (v: number) => `${v.toLocaleString("ja-JP", { maximumFractionDigits: 1 })}${m.unit}`;
  report(
    t,
    count > 0 && Math.abs(avg - m.answer) <= m.answer * AVERAGE_WITHIN,
    `${m.q} 正解は${show(m.answer)}、みんなの平均は${count ? show(avg) : "なし"}`,
    rowsOf(t, (id) => (known(id, m.picks) ? show(m.picks[id]) : "答えなし")),
  );
}

function press(t: TraitorState, m: M<"count">, id: string, now: number) {
  if (now < m.startAt || m.pressed.some((p) => p.id === id)) return;
  const before = m.pressed.at(-1);
  if (before && now - before.at < COUNT_CLASH_MS) return recount(t, m, [before.id, id], now);
  m.pressed.push({ id, at: now });
  if (m.pressed.length === t.order.length) endCount(t, m, true);
}

/** Pressed together, or nobody dared to press in time: back to 1. */
function recount(t: TraitorState, m: M<"count">, clash: string[] | null, now: number) {
  const reached = m.pressed.length;
  m.tries++;
  m.clash = clash;
  if (m.tries < COUNT_TRIES) {
    m.pressed = [];
    m.startAt = now + LEAD_MS + 1_000;
    m.endsAt = m.startAt + COUNT_MS;
    t.step++;
  } else endCount(t, m, false, reached);
}

function endCount(t: TraitorState, m: M<"count">, ok: boolean, reached = 0) {
  report(
    t,
    ok,
    ok ? `${m.tries + 1}回目で${t.order.length}まで数えられました！` : m.clash ? `最後は${reached + 1}で同時に押してしまいました` : `最後は${reached}まで数えて時間切れ`,
    rowsOf(
      t,
      (id) => (!ok && m.clash?.includes(id) ? "同時に押した" : m.pressed.some((p) => p.id === id) ? `${m.pressed.findIndex((p) => p.id === id) + 1}番目` : "押さなかった"),
      (id) => !ok && !!m.clash?.includes(id),
    ),
  );
}

function color(t: TraitorState, m: M<"stroop">, ok: boolean, now: number, rand: Rand) {
  const id = relayPlayer(t, m.turn);
  if (!ok) m.misses.push(id);
  m.last = { id, ok };
  m.turn++;
  m.q = makeStroopQuestion(rand);
  m.showAt = now + COLOR_GAP_MS;
  m.endsAt = m.showAt + COLOR_MS;
  t.step++;
  const allowed = slipsAllowed(t.order.length);
  if (m.misses.length <= allowed && m.turn < m.total) return;
  const good = m.misses.length <= allowed;
  report(
    t,
    good,
    `${m.turn}問やって、まちがい ${m.misses.length}回（${allowed}回までなら成功）`,
    rowsOf(t, (p) => `まちがい ${m.misses.filter((x) => x === p).length}回`, (p) => m.misses.includes(p)),
  );
}

function balanced(t: TraitorState, m: M<"tilt">, ok: boolean, now: number) {
  if (!ok) m.falls.push(relayPlayer(t, m.turn));
  m.turn++;
  m.startAt = 0;
  m.endsAt = now + TILT_BEGIN_MS;
  t.step++;
  const n = t.order.length;
  const good = m.falls.length <= slipsAllowed(n);
  if (good && m.turn < n) return;
  const played = Array.from({ length: m.turn }, (_, i) => relayPlayer(t, i));
  report(
    t,
    good,
    `落とした人 ${m.falls.length}人（${slipsAllowed(n)}人までなら成功）`,
    rowsOf(t, (id) => (m.falls.includes(id) ? "落とした" : played.includes(id) ? "耐えた" : "出番なし"), (id) => m.falls.includes(id)),
  );
}

// ---- What each phone sees ----

export function traitorView(t: TraitorState, viewerId: string | null): TraitorState {
  const me = viewerId ?? "";
  return {
    ...t,
    traitors: t.traitors.includes(me) ? t.traitors : [],
    votes: Object.fromEntries(Object.entries(t.votes).map(([voter, target]) => [voter, voter === me ? target : ""])),
    mission: t.mission && missionView(t.stage, t.mission, me),
  };
}

function missionView(stage: TraitorState["stage"], m: TraitorMission, me: string): TraitorMission | null {
  // The report has its own text; only the drawings are needed besides.
  if (stage !== "play") return m.kind === "draw" ? m : null;
  const own = <T>(all: Record<string, T>): Record<string, T> => (known(me, all) ? { [me]: all[me] } : {});
  switch (m.kind) {
    case "pose":
      return { ...m, answer: m.posers.includes(me) ? m.answer : -1, picks: own(m.picks), decided: Object.keys(m.picks) };
    case "defuse":
      return { ...m, bomb: { ...m.bomb, code: "", hints: own(m.bomb.hints) } };
    case "sum":
      return { ...m, picks: own(m.picks), log: [], decided: Object.keys(m.picks) };
    case "match":
      return { ...m, questions: m.questions.slice(0, m.index + 1), picks: own(m.picks), log: [], decided: Object.keys(m.picks) };
    case "memory":
      return { ...m, deck: m.deck.map((c, i) => (m.open.includes(i) || m.flipped.includes(i) ? c : "")) };
    case "draw": {
      const shown = lastDrawing(m.chain);
      return { ...m, chain: { ...m.chain, turns: m.chain.turns.map((x) => ({ ...x, word: null, image: x === shown ? x.image : null })) } };
    }
    case "number":
      return { ...m, numbers: own(m.numbers) };
    case "mash":
      return { ...m, counts: own(m.counts) };
    case "average":
      return { ...m, answer: -1, picks: own(m.picks), decided: Object.keys(m.picks) };
    default:
      return m;
  }
}
