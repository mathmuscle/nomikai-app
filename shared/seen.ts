// Remembers which topics, questions and 罰ゲーム a room has had, so the next game can avoid them (fresh.ts).
// When adding a game with a list of topics: add the list to LISTS, what is on the screen to shownIn, and pass
// s.seen?.<list> to the function that picks from it.

import { DOTCHI_QUESTIONS, DARENO_TOPICS } from "./talkTopics";
import { HITOKOTO_PHRASES } from "./hitokotoTopics";
import { KATAKANA_TOPICS } from "./katakana";
import { NG_WORDS, SURVEY_QUESTIONS, WOLF_GROUPS } from "./party";
import { GESTURE_TOPICS, KOKON_TOPICS, NUMBER_TOPICS, QUIZ_BANK } from "./party2";
import { MATCH_TOPICS } from "./party3";
import { WARAI_LINES } from "./party4";
import { APPROX_QUESTIONS, BANANA_WORDS, KING_COMMANDS } from "./party5";
import { MARU_QUESTIONS, SUGO_TASKS } from "./party7";
import { PENALTIES, penaltyText } from "./penalties";
import { DROP_ONE, LAWS, MOJI2_TOPICS, TAKU_THEMES, WORDS } from "./shinkenData";
import { START_WORDS } from "./shiritori";
import { POSE_TOPICS, TRAITOR_MATCH } from "./traitorTopics";
import type { Game, RoomState } from "./types";

/** How each entry of each list is recognised in the game. */
const LISTS = {
  wolf: WOLF_GROUPS.map((g) => g.join()),
  ng: NG_WORDS,
  survey: SURVEY_QUESTIONS,
  number: NUMBER_TOPICS,
  kokon: KOKON_TOPICS,
  gesture: GESTURE_TOPICS,
  katakana: KATAKANA_TOPICS,
  hitokoto: HITOKOTO_PHRASES,
  dotchi: DOTCHI_QUESTIONS.map(([q]) => q),
  dareno: DARENO_TOPICS,
  quiz: QUIZ_BANK.map(([q]) => q),
  match: MATCH_TOPICS,
  warai: WARAI_LINES,
  king: KING_COMMANDS,
  banana: BANANA_WORDS,
  approx: APPROX_QUESTIONS.map((x) => x.q),
  maru: MARU_QUESTIONS.map((x) => x.q),
  sugo: SUGO_TASKS,
  moji2: MOJI2_TOPICS,
  taku2: TAKU_THEMES.map((t) => t.q),
  dropOne: DROP_ONE.map(([from]) => from),
  laws: LAWS.map(([rule]) => rule),
  words: Object.values(WORDS).flat(),
  start: START_WORDS,
  pose: POSE_TOPICS.map((x) => [...x].sort().join()),
  traitorMatch: TRAITOR_MATCH.map((x) => x.q),
  penalty: PENALTIES,
} satisfies Record<string, readonly string[]>;

export type ListName = keyof typeof LISTS;
export type SeenLists = Partial<Record<ListName, number[]>>;

/** What people have been shown in this game so far. Topics still to come are left out. */
function shownIn(g: Game): [ListName, string[]][] {
  const out: [ListName, string[]][] = [];
  const add = (list: ListName, ...texts: (string | null | undefined)[]) => out.push([list, texts.filter((t) => !!t) as string[]]);
  if (g.wordwolf) {
    const { majorityWord, minorityWord } = g.wordwolf;
    add("wolf", WOLF_GROUPS.find((w: (string | null)[]) => w.includes(majorityWord) && w.includes(minorityWord))?.join());
  }
  if (g.ngword) add("ng", ...Object.values(g.ngword.words));
  if (g.survey) add("survey", ...g.survey.questions.slice(0, g.survey.index + 1));
  if (g.unubore) add("survey", ...g.unubore.topicChoices);
  if (g.number) add("number", ...(g.number.topicChoices ?? []));
  add("kokon", g.kokon?.topic, g.yamanote?.topic, g.relay?.topic);
  if (g.gesture) add("gesture", ...g.gesture.turns.flatMap((t) => [...t.correct, ...t.passed]), g.gesture.topic);
  if (g.katakana) add("katakana", ...g.katakana.turns.flatMap((t) => [...t.correct.map((x) => x.topic), ...t.outs.map((x) => x.topic), ...t.passed]), g.katakana.topic);
  if (g.hitokoto) add("hitokoto", ...g.hitokoto.rounds.slice(0, Math.floor(g.hitokoto.turn / g.hitokoto.order.length) + 1).map((r) => r.phrase));
  if (g.dotchi) add("dotchi", ...g.dotchi.questions.slice(0, g.dotchi.at + 1).map((x) => x.q));
  if (g.dareno) add("dareno", ...g.dareno.topics.slice(0, g.dareno.at + 1));
  if (g.quiz) add("quiz", ...g.quiz.questions.slice(0, g.quiz.index + 1).map((x) => x.q));
  if (g.match) add("match", ...g.match.topics.slice(0, g.match.index + 1));
  if (g.warai) add("warai", ...g.warai.lines.slice(0, g.warai.index + 1));
  if (g.king) add("king", g.king.draft);
  if (g.banana) add("banana", g.banana.word);
  if (g.approx) add("approx", ...g.approx.items.slice(0, g.approx.index + 1).map((x) => x.q));
  if (g.maru) add("maru", ...g.maru.items.slice(0, g.maru.index + 1).map((x) => x.q));
  if (g.sugo) add("sugo", ...(g.sugo.squares ?? []));
  if (g.shiritori) add("start", ...g.shiritori.chains.map((c) => c.startWord));
  if (g.sk?.kind === "moji2") add("moji2", g.sk.topic);
  if (g.sk?.kind === "taku2") add("taku2", TAKU_THEMES[g.sk.theme].q);
  if (g.sk?.kind === "gocha") {
    const qs = g.sk.qs.slice(0, g.sk.index + 1);
    add("words", ...qs.filter((q) => !q.from).map((q) => q.word));
    add("dropOne", ...qs.map((q) => q.from));
  }
  if (g.sk?.kind === "ghost") {
    const qs = g.sk.qs.slice(0, g.sk.index + 1);
    add("words", ...qs.filter((q) => q.type === "word").map((q) => q.note));
    add("laws", ...qs.filter((q) => q.type === "law").map((q) => q.note));
  }
  const m = g.traitor?.mission;
  if (m?.kind === "pose") add("pose", [...m.choices].sort().join());
  if (m?.kind === "match") add("traitorMatch", ...m.questions.slice(0, m.index + 1).map((x) => x.q));
  if (m?.kind === "number") add("number", m.topic);
  if (m?.kind === "average") add("approx", m.q);
  if (m?.kind === "draw") add("start", m.chain.startWord);

  const penalties = [...(g.result?.penalties ?? []), ...(g.roulette?.spins.flatMap((x) => x.penalty ?? []) ?? [])];
  const losers = g.result?.penalties.length ?? 1;
  if (penalties.length) add("penalty", ...PENALTIES.filter((p) => penalties.some((x) => x.kind === "random" && x.text === penaltyText(p, losers))));
  return out;
}

/** Notes what the current game has shown. Called after every message, so a game that is stopped halfway counts too. */
export function noteSeen(s: RoomState) {
  if (!s.game) return;
  for (const [list, texts] of shownIn(s.game)) {
    const now = new Set(texts.map((t) => (LISTS[list] as readonly string[]).indexOf(t)).filter((i) => i >= 0));
    if (now.size === 0) continue;
    s.seen ??= {};
    s.seen[list] = [...(s.seen[list] ?? []).filter((i) => !now.has(i)), ...now];
  }
}

/** Words that have come up, for the games that pick them by genre. */
export function seenWords(s: RoomState): Set<string> {
  return new Set((s.seen?.words ?? []).map((i) => LISTS.words[i]));
}
