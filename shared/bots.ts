// ひとりで試す: what the automatic players do. One entry per game, so a game added later needs one here too
// (bots.test.ts plays every game in the list to its end and fails when the bots can't).
//
// Bots look at the whole room, not at one phone's view. That is how they can be right "most of the time" in a quiz.
// They answer, vote and take their turns, but leave 次へ and 締め切る to the person testing, who may still be looking.

import { DOUBT_WINDOW_MS, babaActive, babaTarget, doubtTurn, nanaPlayable, rankOf } from "./cards";
import { BET_MAX, childrenOf, parentOf, settled } from "./chinchiro";
import { canPlayDaifugo, daifugoFoul, strength } from "./daifugo";
import { drawWaiting } from "./draw";
import { dotchiStar } from "./dotchi";
import { hitokotoActor, hitokotoTopic } from "./hitokoto";
import { HOI_DIRS } from "./hoi";
import { HIKARI_COLORS, hikariDone } from "./kioku";
import { ladderKey, ladderLetters, ladderStep, ladderWord } from "./ladder";
import { PAINT_CELLS, paintBombAt } from "./paint";
import { katakanaCanJudge, katakanaSpeaker } from "./katakana";
import { canDrawWin, canRiichi, handOf, waitsOf } from "./mahjong";
import { bombTurn, ngAlive, ngCanCall } from "./party";
import { kokonTurn } from "./party2";
import { HANDS, jankenPickers, pittariGroupOf, PITTARI_MAX_PICK, POKER_SWAPS, STEALTH_MAX_PICK, waraiListeners } from "./party4";
import { kingSlots } from "./party5";
import { DARUMA_GOAL, darumaGreen, memoryTurn, SLOT_SPINS, SLOT_SYMBOLS, stackHolder } from "./party6";
import { bingoCurrent, bingoWaiting, defuseBombOf, shuffle, sugoTurn } from "./party7";
import { ghostMs, janSideOf, kakehoiPickers, limitWho, moji2Turn, moji2Who, taku2Right, taku2Who, type SkAct, type SkState } from "./shinken";
import { connects, currentDrawer, lastDrawing, lastSound, START_WORDS } from "./shiritori";
import { clapBeats, CLAP_BEAT_MS, CLAP_PRACTICE_BEATS, clapPracticeEnd, echoLeader } from "./rhythm";
import { onReveal, revealAt } from "./reveal";
import { stepOf } from "./step";
import { numberHolder } from "./teamplay";
import { missionPlayer, SUM_MAX } from "./traitor";
import type { ClientMessage, DefuseBomb, Game, RoomState, ShiritoriChain, StackState, TraitorAct, TraitorState } from "./types";
import { umigameActor, umigameOver } from "./umigame";

type Rand = () => number;

export interface BotPlan {
  /** Names the situation. While it stays the same the bot keeps its appointment; when it changes it makes a new one. */
  key: string;
  /** How long the bot takes, in ms, counted from now or from `from` when that is later. */
  wait: [number, number];
  from?: number;
  /** Decided at the last moment. null: do nothing this time, and think again. */
  msg: () => ClientMessage | null;
}

export interface BotContext {
  now: number;
  rand: Rand;
  /** Whose screen the person testing is looking at. Bots leave what this person shares with others alone. */
  viewer: string;
}

/** Bots join in on a shared bomb this long before it goes off, in case the person testing is stuck. */
const DEFUSE_HELP_MS = 60_000;

/** Answers that could pass for almost any topic of これ誰の話？. */
const DARENO_WORDS = ["カレー", "カメラ", "ねこ", "北海道", "自転車", "寝坊", "ギター", "お笑い", "キャンプ", "プリン", "めがね", "温泉", "すべり台", "料理", "鼻歌", "サウナ"];
const WORDS = ["りんご", "いちご", "カレー", "ラーメン", "ねこ", "いぬ", "うみ", "おすし"];

/** A steady "random" number for the same people and step, 0 to 1. */
function hash(text: string): number {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h ^= h >>> 15;
  h = Math.imul(h, 2246822507);
  return ((h ^ (h >>> 13)) >>> 0) / 2 ** 32;
}

/** What a bot "draws": the word itself, so that one person can follow the game. */
export function botDrawing(word: string): string {
  const text = word.replace(/[<>&]/g, "");
  const size = Math.min(80, Math.floor(280 / Math.max(1, [...text].length)));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 320 320"><rect width="320" height="320" fill="#fff"/><rect x="14" y="14" width="292" height="292" rx="24" fill="none" stroke="#1e1e24" stroke-width="5" stroke-dasharray="14 10"/><text x="160" y="170" font-size="${size}" font-family="sans-serif" font-weight="bold" text-anchor="middle" fill="#1e1e24">${text}</text><text x="160" y="240" font-size="24" font-family="sans-serif" text-anchor="middle" fill="#5c5a63">の絵（自動）</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** What this bot will do next, or null while there is nothing for it to do. */
export function botPlan(s: RoomState, id: string, ctx: BotContext): BotPlan | null {
  if (s.phase === "ready") {
    if (!s.ready?.participants.includes(id) || s.ready.ok.includes(id)) return null;
    return { key: "ready", wait: [300, 1_500], msg: () => ({ type: "readyOk" }) };
  }
  if (s.phase === "result") return drawPlan(s, id, ctx.rand);
  const g = s.phase === "playing" ? s.game : null;
  if (!g || !g.participants.includes(id)) return null;
  const plan = playPlan(s, g, id, ctx);
  return plan && { ...plan, key: `${g.startedAt}/${plan.key}` };
}

/** 罰ゲームをする人を決める: takes a lot or shows a hand. How to decide is left to the person testing. */
function drawPlan(s: RoomState, id: string, rand: Rand): BotPlan | null {
  const d = s.game?.result?.draw;
  if (!d || !drawWaiting(d).includes(id)) return null;
  const { tickets, janken } = d;
  if (tickets) {
    const free = d.from.map((_, i) => i).filter((i) => !Object.values(tickets.picks).includes(i));
    return { key: `ticket/${s.gamesPlayed}`, wait: [1_000, 5_000], msg: () => ({ type: "drawTicket", card: free[Math.floor(rand() * free.length)] }) };
  }
  const round = janken!.round;
  return { key: `hand/${s.gamesPlayed}/${round}`, wait: [1_500, 4_500], msg: () => ({ type: "drawHand", hand: HANDS[Math.floor(rand() * 3)], round }) };
}

function playPlan(s: RoomState, g: Game, id: string, ctx: BotContext): BotPlan | null {
  const { now, rand, viewer } = ctx;
  const one = <T>(items: readonly T[]): T => items[Math.floor(rand() * items.length)];
  const chance = (p: number) => rand() < p;
  const spread = (width: number) => (rand() + rand() - 1) * width;
  const others = g.participants.filter((p) => p !== id);
  const plan = (key: string | number, wait: [number, number], msg: () => ClientMessage | null, from?: number): BotPlan => ({ key: String(key), wait, msg, from });

  if (g.type === "timing") {
    if (g.records[id]) return null;
    const target = (g.targetSec ?? 0) * 1000;
    return plan("timing", [target + 1_500, target + 4_500], () => ({ type: "timingSubmit", elapsedMs: Math.max(0, Math.round(target + spread(1_500))) }));
  }
  if (g.shiritori) {
    const chain = g.shiritori.chains.find((c) => currentDrawer(c) === id);
    if (!chain || now >= g.shiritori.endsAt) return null;
    return plan(chain.turns.length, [4_000, 8_000], () => ({ type: "shiritoriSubmit", ...drawNext(chain, rand) }));
  }
  if (g.bomb) {
    const b = g.bomb;
    if (bombTurn(b) !== id) return null;
    const free = range(b.config.tiles).filter((t) => !b.opened.some((o) => o.tile === t));
    return plan(b.opened.length, [1_500, 3_500], () => ({ type: "bombOpen", tile: one(free) }));
  }
  if (g.wordwolf) {
    const w = g.wordwolf;
    if (w.stage === "vote" && !w.votes[id]) return plan("vote", [2_000, 6_000], () => ({ type: "wolfVote", target: one(others) }));
    if (w.stage === "guess" && w.wolves.includes(id))
      return plan("guess", [4_000, 7_000], () => ({ type: "wolfGuess", word: (chance(0.5) ? w.majorityWord : w.minorityWord) ?? "りんご" }));
    return null;
  }
  if (g.ngword) {
    const n = g.participants.length;
    const targets = ngAlive(g.ngword, g.participants).filter((p) => p !== id && ngCanCall(g.ngword!, id, p));
    return plan(g.ngword.out.length, [8_000 * n, 25_000 * n], () => (targets.length ? { type: "ngOut", target: one(targets) } : null));
  }
  if (g.survey) {
    if (g.survey.revealed || g.survey.votes[id]) return null;
    return plan(g.survey.index, [2_000, 6_000], () => ({ type: "surveyVote", target: one(g.participants) }));
  }
  if (g.kokon) {
    if (kokonTurn(g.kokon) !== id) return null;
    return plan(g.kokon.count, [1_500, Math.min(4_500, g.kokon.config.seconds * 1000 - 500)], () => ({ type: chance(0.08) ? "kokonOut" : "kokonOk" }));
  }
  if (g.gesture) {
    const ge = g.gesture;
    if (ge.order[ge.current] !== id) return null;
    if (ge.stage === "ready") return plan(`start${ge.current}`, [1_500, 3_000], () => ({ type: "gestureStart" }));
    if (now >= ge.endsAt) return plan(`end${ge.current}`, [200, 600], () => ({ type: "gestureEnd" }));
    return plan(`act${ge.current}`, [3_000, 7_000], () => (chance(0.75) ? { type: "gestureMark", result: "correct", by: one(others) } : { type: "gestureMark", result: "pass" }));
  }
  if (g.katakana) {
    const k = g.katakana;
    if (katakanaSpeaker(k) !== id) {
      if (k.stage !== "talking" || !katakanaCanJudge(k, id, g.participants, s.players)) return null;
      // One plan per turn, so the whole group catches someone about once in a turn or two.
      const secs = k.config.seconds * 1000;
      return plan(`out${k.current}`, [4_000, secs * Math.max(1.5, others.length / 1.5)], () => ({ type: "katakanaOut", seq: k.seq }));
    }
    if (k.stage === "ready") return plan(`start${k.current}`, [1_500, 3_000], () => ({ type: "katakanaStart" }));
    if (now >= k.endsAt) return plan(`end${k.current}`, [200, 600], () => ({ type: "katakanaEnd" }));
    return plan(`word${k.seq}`, [4_000, 9_000], () => (chance(0.8) ? { type: "katakanaMark", result: "correct", by: one(others), seq: k.seq } : { type: "katakanaMark", result: "pass", seq: k.seq }));
  }

  if (g.hitokoto) {
    const h = g.hitokoto;
    if (h.revealed || hitokotoActor(h) === id || h.votes[id] !== undefined) return null;
    return plan(h.turn, [4_000, 9_000], () => ({ type: "hitokotoVote", turn: h.turn, choice: chance(0.45) ? hitokotoTopic(h).answer : Math.floor(rand() * hitokotoTopic(h).feelings.length) }));
  }
  if (g.dotchi) {
    const d = g.dotchi;
    if (d.revealed || d.picks[id] !== undefined) return null;
    return plan(d.at, dotchiStar(d) === id ? [2_000, 5_000] : [2_500, 7_000], () => ({ type: "dotchiPick", no: d.at, choice: chance(0.5) ? 0 : 1 }));
  }
  if (g.dareno) {
    const d = g.dareno;
    if (d.stage === "write") {
      if (d.answers[id]) return null;
      return plan(d.at, [3_000, 9_000], () => ({ type: "darenoAnswer", no: d.at, text: one(DARENO_WORDS) }));
    }
    const names = d.left.filter((p) => p !== id);
    if (d.revealed || d.picks[id] !== undefined || names.length === 0) return null;
    return plan(`${d.at}/${d.index}`, [2_500, 7_000], () => ({ type: "darenoPick", no: d.at, index: d.index, who: one(names) }));
  }
  if (g.quiz) {
    const q = g.quiz;
    if (q.revealed || q.answers[id]) return null;
    const { answer, choices } = q.questions[q.index];
    return plan(q.index, [1_500, 7_000], () => ({ type: "quizAnswer", choice: chance(0.5) ? answer! : Math.floor(rand() * choices.length) }), q.askedAt);
  }
  if (g.match) {
    if (g.match.revealed || g.match.answers[id]) return null;
    return plan(g.match.index, [2_500, 8_000], () => ({ type: "matchAnswer", text: chance(0.4) ? WORDS[0] : one(WORDS) }));
  }
  if (g.mash) {
    const m = g.mash;
    if (m.counts[id] !== undefined) return null;
    return plan("mash", [200, 900], () => ({ type: "mashSubmit", count: Math.round(m.config.seconds * (5 + rand() * 4)) }), m.endsAt);
  }
  if (g.hilo) {
    const h = g.hilo;
    if (h.stage !== "guess" || h.turn !== id) return null;
    return plan(h.round, [1_500, 4_000], () => ({ type: "hiloGuess", guess: chance(0.15) === h.current <= 50 ? "low" : "high" }));
  }
  if (g.kuji) {
    const k = g.kuji;
    if (k.picks[id] !== undefined) return null;
    const free = k.deck.map((_, i) => i).filter((i) => !Object.values(k.picks).includes(i));
    return plan("kuji", [1_500, 7_000], () => ({ type: "kujiPick", card: one(free) }));
  }
  if (g.janken) {
    const j = g.janken;
    if (j.stage !== "pick" || j.hands[id] || !jankenPickers(j).includes(id)) return null;
    return plan(j.round, [1_000, 4_500], () => ({ type: "jankenHand", hand: one(HANDS) }));
  }
  if (g.poker) {
    const p = g.poker;
    if (p.ready.includes(id)) return null;
    const swaps = p.swaps[id] ?? 0;
    return plan(swaps, [2_000, 6_000], () => ({ type: swaps < POKER_SWAPS && chance(0.35) ? "pokerSwap" : "pokerReady" }));
  }
  if (g.chicken) {
    const c = g.chicken;
    if (c.stops[id] !== undefined) return null;
    const limit = c.bustAt - c.startsAt;
    return plan("chicken", [limit * 0.4, limit * 1.05], () => ({ type: "chickenStop" }), c.startsAt);
  }
  if (g.pittari) {
    const gr = pittariGroupOf(g.pittari, id);
    if (!gr || gr.done) return null;
    const alone = !gr.members.includes(viewer);
    if (gr.revealed) return alone && gr.members[0] === id ? plan(`retry${gr.tries.length}`, [3_000, 5_000], () => ({ type: "pittariRetry" })) : null;
    if (gr.picks[id] === undefined)
      return plan(`pick${gr.tries.length}`, [1_500, 6_000], () => ({ type: "pittariPick", value: clamp(Math.round(gr.target / gr.members.length + spread(2.5)), 1, PITTARI_MAX_PICK) }));
    const ready = gr.members.every((p) => gr.picks[p] !== undefined);
    return alone && ready && gr.members[0] === id ? plan(`open${gr.tries.length}`, [1_500, 3_000], () => ({ type: "pittariReveal" })) : null;
  }
  if (g.warai) {
    // Now and then a bot owns up to a laugh, at most once for each line.
    const w = g.warai;
    // チーム戦: only at lines the other team read, and only while it is their turn to hold out.
    if (!waraiListeners(w, g.participants).includes(id)) return null;
    const heard = (i: number) => !w.teams || w.teams[w.order[i]] !== w.teams[id];
    const due = range(w.index + 1).filter((i) => heard(i) && hash(`${id}/${i}/${g.startedAt}`) < 0.3).length;
    if ((w.laughs[id] ?? 0) >= due) return null;
    return plan(w.index, [3_000, 9_000], () => ({ type: "waraiLaugh", target: id, delta: 1 }));
  }
  if (g.stealth) {
    if (g.stealth.picks[id] !== undefined) return null;
    return plan("stealth", [1_500, 7_000], () => ({ type: "stealthPick", value: 1 + Math.floor(rand() * STEALTH_MAX_PICK) }));
  }
  if (g.chinchiro) {
    const c = g.chinchiro;
    const parent = parentOf(c) === id;
    const child = childrenOf(c, g.participants).includes(id);
    if (c.stage === "bet" && child && c.bets[id] === undefined)
      return plan(`bet${c.round}`, [1_000, 4_000], () => ({ type: "chinchiroBet", bet: 1 + Math.floor(rand() * BET_MAX) }));
    const mine = c.rolls[id] ?? [];
    if (((c.stage === "children" && child) || (c.stage === "parent" && parent)) && !settled(mine))
      return plan(`roll${c.round}/${mine.length}`, [2_500, 4_500], () => ({ type: "chinchiroRoll" }));
    return null;
  }
  if (g.king) {
    const k = g.king;
    if (k.king !== id || k.command) return null;
    return plan(k.round, [3_000, 6_000], () => ({ type: "kingAnnounce", picks: shuffle(Object.values(k.numbers), rand).slice(0, kingSlots(k.draft)) }));
  }
  if (g.relay) {
    if (g.relay.holder !== id) return null;
    return plan(g.relay.passes, [1_500, 5_000], () => ({ type: "relayPass" }));
  }
  if (g.unubore) {
    const u = g.unubore;
    if (u.stage === "topic" && u.chooser === id) return plan("topic", [2_000, 4_000], () => ({ type: "unuboreTopic", index: Math.floor(rand() * u.topicChoices.length) }));
    if (u.stage !== "vote" || u.votes[id]) return null;
    return plan("vote", [3_000, 9_000], () => ({ type: "unuboreSubmit", ranks: shuffle(others, rand).slice(0, u.picks), guess: 1 + Math.floor(rand() * g.participants.length) }));
  }
  if (g.approx) {
    const a = g.approx;
    if (a.revealed || a.answers[a.teams ? a.teams[id] : id] !== undefined) return null;
    // The person testing answers for their own team.
    if (a.teams && a.teams[id] === a.teams[viewer]) return null;
    return plan(a.index, [3_000, 9_000], () => ({ type: "approxAnswer", value: Math.round(a.items[a.index].answer * (0.6 + rand() * 0.9)) }));
  }
  if (g.tilt) {
    const t = g.tilt;
    if (t.stage === "ready") return t.ready.includes(id) ? null : plan("ready", [500, 2_500], () => ({ type: "tiltReady" }));
    if (t.falls.some((f) => f.id === id)) return null;
    return plan("fall", [8_000, 55_000], () => ({ type: "tiltFall" }), t.startAt);
  }
  if (g.stroop) {
    const st = g.stroop;
    if (st.revealed || st.answers[id]) return null;
    return plan(st.index, [700, 2_400], () => ({ type: "stroopAnswer", choice: chance(0.8) ? st.q.ink : one(st.q.choices) }), st.showAt);
  }
  if (g.clap) {
    const c = g.clap;
    // The room looks at the time inside the message, so bots may send it a little after the beat.
    if (c.stage === "practice") {
      if (c.lags[id] !== undefined) return null;
      const taps = () => range(CLAP_PRACTICE_BEATS).map((i) => c.startAt + i * CLAP_BEAT_MS + spread(60));
      return plan("practice", [0, 300], () => ({ type: "clapPractice", taps: taps() }), clapPracticeEnd(c));
    }
    if (c.stage !== "run") return null;
    const beats = clapBeats(c);
    const k = beats.findIndex((b, i) => i >= c.judged && b.who === id && c.hits[i] === undefined);
    if (k < 0) return null;
    return plan(`${c.run}/${k}`, [0, 0], () => ({ type: "clapTap", run: c.run, ms: beats[k].at + (c.lags[id] ?? 0) + spread(chance(0.94) ? 90 : 280) }), beats[k].at + 100);
  }
  if (g.echo) {
    const e = g.echo;
    if (e.stage === "make") {
      if (echoLeader(e) !== id) return null;
      const steps = range(3 + Math.floor(rand() * 4)).map(() => one([250, 250, 500, 500, 750]));
      return plan(`make${e.index}`, [3_000, 5_000], () => ({ type: "echoRhythm", taps: steps.reduce((t, ms) => [...t, t[t.length - 1] + ms], [0]) }));
    }
    if (e.stage !== "copy" || e.copies[id]) return null;
    const length = e.pattern[e.pattern.length - 1];
    const taps = () => e.pattern.filter(() => chance(0.95)).map((t) => t + spread(130));
    return plan(`copy${e.index}`, [length + 300, length + 2_000], () => ({ type: "echoCopy", round: e.index, taps: taps() }), e.copyAt);
  }
  if (g.paint) {
    const p = g.paint;
    if (now >= p.endsAt) return null;
    return plan("paint", [500, 1_200], () => {
      const cells = range(PAINT_CELLS);
      const bombs = cells.filter((c) => paintBombAt(p, c, now) >= 0);
      const open = cells.filter((c) => p.owner[c] !== p.sides[id]);
      const pool = bombs.length > 0 && chance(0.4) ? bombs : open;
      return pool.length > 0 ? { type: "paintTap", cell: one(pool), t: now } : null;
    }, p.startAt);
  }
  if (g.numtouch?.teams) {
    const t = g.numtouch.teams.find((x) => x.members.includes(id));
    if (!t || numberHolder(t) !== id) return null;
    return plan(`${t.next}/${t.misses}`, [900, 3_000], () => ({ type: "numtouchTap", value: t.next }), Math.max(g.numtouch.startAt, t.lockedUntil));
  }
  if (g.numtouch) {
    if (g.numtouch.times[id] !== undefined) return null;
    return plan("numtouch", [14_000, 32_000], () => ({ type: "numtouchDone", misses: Math.floor(rand() * 3) }), g.numtouch.startAt);
  }
  if (g.stack || g.stackRace) {
    const st = g.stack ?? g.stackRace!.towers.find((t) => t.tower.order.includes(id))?.tower;
    if (!st || st.collapsed || stackHolder(st) !== id) return null;
    return plan(st.turn, [700, 3_500], () => ({ type: "stackDrop", x: dropX(st, spread(12)) }), st.turnStartAt);
  }
  if (g.slot) {
    const spins = g.slot.spins[id]?.length ?? 0;
    if (spins >= SLOT_SPINS) return null;
    return plan(spins, [3_000, 6_000], () => ({ type: "slotResult", reels: [one(SLOT_SYMBOLS), one(SLOT_SYMBOLS), one(SLOT_SYMBOLS)] }));
  }
  if (g.daruma) {
    const d = g.daruma;
    if (d.finished[id] !== undefined || now >= d.endsAt) return null;
    const at = d.progress[id] ?? 0;
    const resets = d.resets[id] ?? 0;
    const step = () => {
      if (!darumaGreen(d.switches, now - d.startAt)) return chance(0.03) && at > 0 ? { type: "darumaProgress" as const, progress: 0, resets: resets + 1 } : null;
      const next = at + 4 + rand() * 6;
      return next >= DARUMA_GOAL ? { type: "darumaDone" as const } : { type: "darumaProgress" as const, progress: next, resets };
    };
    return plan("daruma", [600, 1_200], step, d.startAt);
  }
  if (g.ato) {
    const a = g.ato;
    if (a.revealed || a.answers[id]) return null;
    return plan(a.index, [700, 2_400], () => ({ type: "atoAnswer", hand: chance(0.7) ? a.q.answer : one(HANDS) }), a.showAt);
  }
  if (g.memory) {
    const m = g.memory;
    if (memoryTurn(m) !== id || m.stage !== "pick") return null;
    const closed = m.deck.map((_, i) => i).filter((i) => m.owner[i] === undefined && !m.flipped.includes(i));
    return plan(`${m.turn}/${m.flipped.length}`, [900, 2_000], () => ({ type: "memoryFlip", index: flipNext(m.deck, closed, m.flipped, 0.4, rand) }));
  }
  if (g.bingo) {
    const b = g.bingo;
    if (!bingoWaiting(b, g.participants).includes(id)) return null;
    return plan(b.called, [900, 3_000], () => ({ type: "bingoMark", index: b.cards[id].indexOf(bingoCurrent(b)) }), b.calledAt);
  }
  if (g.maru) {
    const m = g.maru;
    if (m.revealed || m.out[id] !== undefined || m.answers[id] !== undefined) return null;
    return plan(m.index, [1_000, 6_000], () => ({ type: "maruAnswer", value: chance(0.75) === m.items[m.index].a }));
  }
  if (g.kieta) {
    const k = g.kieta;
    if (k.revealed || k.answers[id]) return null;
    return plan(k.index, [1_200, 5_000], () => ({ type: "kietaAnswer", choice: chance(0.65) ? k.q.missing : one(k.q.choices) }), k.askAt);
  }
  if (g.ladder) {
    const l = g.ladder;
    const key = ladderKey(l, id);
    if (l.revealed || !key || l.doneAt[key] !== undefined) return null;
    const { goal, letters } = l.puzzles[l.index];
    const from = ladderWord(l, key);
    const next = ladderStep(from, goal, letters);
    const step = `${l.index}/${l.trails[key].join()}`;
    if (!next) return plan(step, [1_500, 4_000], () => ({ type: "ladderUndo", index: l.index, from }), l.askAt);
    const place = [0, 1, 2].find((i) => next[i] !== from[i])!;
    // In a team only whoever has the letter can put it in.
    if (!ladderLetters(l, id, (p) => s.players.find((x) => x.id === p)?.connected ?? false).includes(next[place])) return null;
    return plan(step, [4_000, 15_000], () => ({ type: "ladderChange", index: l.index, from, place, letter: next[place] }), l.askAt);
  }
  if (g.hikari) {
    const h = g.hikari;
    if (h.revealed || h.out[id] !== undefined || hikariDone(h, id)) return null;
    const length = h.order.length;
    return plan(h.index, [length * 350, length * 800], () => {
      const taps = [...h.order];
      const at = Math.floor(rand() * length);
      // The longer the order, the more of them slip.
      if (!chance(Math.max(0.2, 1.3 - length * 0.12))) taps[at] = (taps[at] + 1) % HIKARI_COLORS;
      return { type: "hikariTap", index: h.index, taps };
    }, h.tapAt);
  }
  if (g.sugo) {
    const su = g.sugo;
    if (sugoTurn(su) !== id) return null;
    if (su.stage === "roll") return plan(`roll${su.turn}`, [1_200, 2_500], () => ({ type: "sugoRoll" }));
    return plan(`done${su.turn}`, [4_000, 6_000], () => ({ type: "sugoDone" }));
  }
  if (g.defuse) {
    const bomb = defuseBombOf(g.defuse, id);
    const press = bomb && defusePress(bomb, id, viewer, rand);
    if (!press) return null;
    const from = bomb.members.includes(viewer) ? g.defuse.endsAt - DEFUSE_HELP_MS : (g.startedAt ?? 0) + 15_000;
    return plan(`${bomb.guesses.length}/${bomb.draft}`, [2_000, 5_000], () => {
      const p = press();
      return "key" in p ? { type: "defuseKey", key: p.key } : { type: "defuseGuess", code: p.code };
    }, from);
  }
  if (g.hoi) {
    if (g.hoi.revealed || g.hoi.answers[id]) return null;
    return plan(g.hoi.turn, [1_000, 4_500], () => ({ type: "hoiAnswer", dir: one(HOI_DIRS) }));
  }
  if (g.baba) {
    const b = g.baba;
    if (b.turn !== id || babaActive(b).length <= 1) return null;
    const cards = b.hands[babaTarget(b)].length;
    const aim = b.aim;
    if (aim === null) return plan(`aim${b.draws}`, [900, 2_000], () => ({ type: "babaAim", index: Math.floor(rand() * cards) }), b.showUntil);
    return plan(`draw${b.draws}`, [900, 2_500], () => ({ type: "babaDraw", index: aim }), b.showUntil);
  }
  if (g.nana) {
    const n = g.nana;
    if (n.turn !== id) return null;
    const can = n.hands[id].filter((c) => nanaPlayable(n.board, c));
    return plan(`${n.board.length}/${n.passes[id]}`, [1_200, 3_000], () => (can.length ? { type: "nanaPlay", card: one(can) } : { type: "nanaPass" }));
  }
  if (g.doubt) {
    const d = g.doubt;
    if (d.over || d.showing) return null;
    if (d.play) {
      if (d.play.id === id || d.passed.includes(id) || now >= d.windowEndsAt) return null;
      return plan(`doubt${d.turn}`, [800, DOUBT_WINDOW_MS - 1_500], () => ({ type: chance(0.1) ? "doubtCall" : "doubtPass" }));
    }
    if (doubtTurn(d) !== id) return null;
    const honest = d.hands[id].filter((c) => rankOf(c) === d.expect);
    return plan(`play${d.turn}`, [1_200, 3_000], () => ({ type: "doubtPlay", cards: honest.length ? honest : [one(d.hands[id])] }));
  }
  if (g.daifugo) {
    const f = g.daifugo;
    if (f.turn !== id) return null;
    return plan(`${f.turns}/${f.step?.queue.length ?? 0}`, [1_200, 3_000], () => daifugoMove(f, id, one));
  }
  if (g.umigame) {
    const u = g.umigame;
    if (umigameOver(u) || umigameActor(u) !== id) return null;
    const total = u.dice.reduce((a, b) => a + b, 0);
    return plan(u.step, [1_800, 3_200], () => {
      if (!u.active) return { type: "umigamePick", turtle: one(u.todo), step: u.step };
      return { type: total <= 3 ? "umigameRoll" : "umigameStop", step: u.step };
    });
  }
  if (g.mahjong) {
    const m = g.mahjong;
    const hand = handOf(m, id);
    const { members } = m.hands[hand];
    // A shared hand is played by one of them, and left to the person testing when they are in it.
    if (members.includes(viewer) || members[0] !== id) return null;
    if (m.stage === "claim" && m.claims[hand] === null) return plan(m.seq, [1_000, 2_500], () => ({ type: "mahjongClaim", seq: m.seq, take: true }));
    if (m.stage !== "turn" || m.turn !== hand) return null;
    return plan(m.seq, [1_500, 4_000], () => {
      if (canDrawWin(m)) return { type: "mahjongWin", seq: m.seq };
      const tile = worstTile([...m.hands[hand].tiles, m.drawn!], rand);
      if (m.hands[hand].riichi) return { type: "mahjongDiscard", seq: m.seq, tile: m.drawn!, riichi: false };
      return { type: "mahjongDiscard", seq: m.seq, tile, riichi: canRiichi(m, tile) && chance(0.6) };
    });
  }
  if (g.sk) {
    const sk = g.sk;
    const p = skPlan(sk, id, ctx);
    return p && plan(`${sk.seq}/${p.key ?? ""}`, p.wait, () => ({ type: "sk", seq: sk.seq, act: p.act() }), p.from);
  }
  if (g.traitor) {
    const t = g.traitor;
    const p = traitorPlan(t, id, ctx);
    return p && plan(`${t.step}/${p.key ?? ""}`, p.wait, () => ({ type: "traitorAct", step: t.step, act: p.act() }), p.from);
  }
  // Decided out loud and entered by hand: 価値観ナンバー, 山手線ゲーム, 指スマ, たけのこニョッキ, マジカルバナナ, ルーレット指名.
  return null;
}

// ---------------- Pieces shared by several games ----------------

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

/** A word that follows the last one if we know any, drawn as text. */
function drawNext(chain: ShiritoriChain, rand: Rand): { word: string; image: string } {
  const before = lastDrawing(chain)?.word ?? chain.startWord;
  const fits = START_WORDS.filter((w) => connects(before, w) && lastSound(w) !== "ん");
  const pool = fits.length ? fits : START_WORDS;
  const word = pool[Math.floor(rand() * pool.length)];
  return { word, image: botDrawing(word) };
}

/** Near the middle of the block below. Narrow towers fall sooner or later. */
function dropX(st: StackState, miss: number): number {
  return st.blocks[st.blocks.length - 1].x + miss;
}

/** The second card is the right one `skill` of the time. */
function flipNext(deck: string[], closed: number[], flipped: number[], skill: number, rand: Rand): number {
  if (flipped.length === 1 && rand() < skill) {
    const pair = closed.find((i) => rankOf(deck[i]) === rankOf(deck[flipped[0]]));
    if (pair !== undefined) return pair;
  }
  return closed[Math.floor(rand() * closed.length)];
}

/** One bot does the typing for its bomb: the right digit nine times out of ten. */
function defusePress(bomb: DefuseBomb, id: string, viewer: string, rand: Rand): (() => { key: string } | { code: string }) | null {
  if (bomb.solved || bomb.members.find((m) => m !== viewer) !== id) return null;
  const { draft, code } = bomb;
  if (draft.length === 4) return () => ({ code: draft });
  return () => {
    const free = [..."0123456789"].filter((d) => !draft.includes(d));
    const right = code[draft.length];
    return { key: free.includes(right) && rand() < 0.9 ? right : free[Math.floor(rand() * free.length)] };
  };
}

function daifugoMove(f: NonNullable<Game["daifugo"]>, id: string, one: <T>(items: readonly T[]) => T): ClientMessage {
  const weakFirst = [...f.hands[id]].sort((a, b) => strength(a) - strength(b));
  const step = f.step?.queue[0];
  if (step?.kind === "bomb") return { type: "daifugoStep", ranks: [one(range(13)) + 1] };
  if (step) return { type: "daifugoStep", cards: weakFirst.slice(0, step.n) };
  // Every way to play cards of one number, weakest first and as many as possible.
  const same = [...new Set(weakFirst.map(rankOf))].map((r) => weakFirst.filter((c) => rankOf(c) === r));
  const melds = same.flatMap((cards) => cards.map((_, i) => cards.slice(i)));
  const can = melds.filter((cards) => canPlayDaifugo(f, cards));
  const leavesFoul = (cards: string[]) => cards.length === weakFirst.length && daifugoFoul(f, cards);
  const cards = can.find((c) => !leavesFoul(c)) ?? (f.field ? undefined : can[0]);
  return cards ? { type: "daifugoPlay", cards } : { type: "daifugoPass" };
}

/** The tile whose loss leaves the hand closest to winning. */
function worstTile(six: string[], rand: Rand): string {
  const near = (five: string[]) =>
    five.reduce((sum, a, i) => sum + five.filter((b, j) => j > i && a[0] === b[0] && Math.abs(Number(a.slice(1)) - Number(b.slice(1))) <= 2).length, 0);
  const score = (tile: string) => {
    const five = [...six];
    five.splice(five.indexOf(tile), 1);
    return waitsOf(five).length * 100 + near(five) + rand() * 0.5;
  };
  return [...new Set(six)].map((tile) => ({ tile, n: score(tile) })).sort((a, b) => b.n - a.n)[0].tile;
}

interface PartPlan<T> {
  key?: string | number;
  wait: [number, number];
  from?: number;
  act: () => T;
}

// ---------------- 真剣遊戯 ----------------

function skPlan(g: SkState, id: string, { now, rand, viewer }: BotContext): PartPlan<SkAct> | null {
  const right = (p: number) => rand() < p;
  switch (g.kind) {
    case "moji2": {
      if (g.stage !== "play") return null;
      // Turns go by on the clock, so a bot only speaks up when it is out.
      const turn = moji2Turn(g, now);
      if (moji2Who(g, turn) !== id || hash(`${id}/${g.seq}/${turn}/${g.startAt}`) >= 0.1) return null;
      return { key: turn, wait: [1_000, g.config.n * 1000 - 500], act: () => ({ act: "mojiOut", id, turn }) };
    }
    case "taku2":
      if (g.stage !== "ask" || taku2Who(g) !== id) return null;
      return { wait: [1_200, 4_000], act: () => ({ act: "takuPick", side: right(0.75) ? taku2Right(g) : taku2Right(g) === 0 ? 1 : 0 }) };
    case "limit":
      if (g.stage !== "turn" || limitWho(g) !== id) return null;
      return { wait: [2_500, 6_000], act: () => ({ act: "limit", ok: right(0.85) }) };
    case "gocha": {
      if (g.stage !== "play" || g.answers[id]) return null;
      const q = g.qs[g.index];
      const picks = () => {
        const used: number[] = [];
        for (const k of q.word) used.push(q.tiles.findIndex((x, i) => x === k && !used.includes(i)));
        return used;
      };
      // Sometimes later than the time limit: then this bot simply didn't get it.
      return { wait: [5_000, 28_000], from: g.startAt, act: () => ({ act: "gocha", picks: picks() }) };
    }
    case "ghost": {
      if (g.stage !== "play" || g.answers[id]) return null;
      const { odd, ghosts } = g.qs[g.index];
      return {
        wait: [5_000, ghostMs(g.config) * 0.9],
        from: g.startAt,
        act: () => ({ act: "ghost", picks: right(0.7) ? odd : shuffle(range(ghosts.length), rand).slice(0, 2) }),
      };
    }
    case "kakehoi":
      if (g.revealed || g.picks[id] || !kakehoiPickers(g).includes(id)) return null;
      return { wait: [1_500, 6_000], act: () => ({ act: "face", dir: HOI_DIRS[Math.floor(rand() * HOI_DIRS.length)] }) };
    case "kakejan": {
      const side = janSideOf(g, id);
      if (!side || side.members.includes(viewer) || side.members[0] !== id) return null;
      if (g.stage === "extra" && side.extra === null) return { wait: [2_000, 6_000], act: () => ({ act: "janExtra", hand: HANDS[Math.floor(rand() * HANDS.length)] }) };
      if (g.stage === "pick" && side.pick === null) return { wait: [2_000, 7_000], act: () => ({ act: "janPick", index: Math.floor(rand() * side.hand.length) }) };
      return null;
    }
  }
}

// ---------------- 裏切り者は誰だ！ ----------------

function traitorPlan(t: TraitorState, id: string, { now, rand, viewer }: BotContext): PartPlan<TraitorAct> | null {
  const spread = (width: number) => (rand() + rand() - 1) * width;
  if (t.stage === "role") return t.ok.includes(id) ? null : { wait: [800, 2_500], act: () => ({ do: "ok" }) };
  if (t.stage === "vote") {
    if (t.votes[id]) return null;
    const names = (t.runoff ?? t.order).filter((p) => p !== id);
    return names.length ? { wait: [2_000, 6_000], act: () => ({ do: "vote", target: names[Math.floor(rand() * names.length)] }) } : null;
  }
  const m = t.mission;
  if (t.stage !== "play" || !m) return null;
  const turn = missionPlayer(t);
  if (turn !== null && turn !== id) return null;
  // A traitor does a little worse at everything.
  const bad = t.traitors.includes(id);
  const skill = (friend: number, traitor: number) => rand() < (bad ? traitor : friend);
  switch (m.kind) {
    case "stop": {
      const target = m.target * 1000;
      return { wait: [target + 1_000, target + 3_000], act: () => ({ do: "stop", ms: Math.round(target + spread(bad ? 1_600 : 600)) }) };
    }
    case "pose":
      if (m.posers.includes(id) || m.picks[id] !== undefined) return null;
      return { wait: [6_000, 15_000], act: () => ({ do: "pick", value: skill(0.9, 0.3) ? m.answer : Math.floor(rand() * m.choices.length) }) };
    case "defuse": {
      const press = defusePress(m.bomb, id, viewer, rand);
      if (!press) return null;
      const from = m.bomb.members.includes(viewer) ? m.endsAt - DEFUSE_HELP_MS : undefined;
      return {
        key: `${m.bomb.guesses.length}/${m.bomb.draft}`,
        wait: [2_000, 5_000],
        from,
        act: () => {
          const p = press();
          return "key" in p ? { do: "key", key: p.key } : { do: "code", code: p.code };
        },
      };
    }
    case "sum":
      if (m.picks[id] !== undefined) return null;
      return { wait: [2_000, 7_000], act: () => ({ do: "pick", value: clamp(Math.round(m.target / t.order.length + spread(2)), 1, SUM_MAX) }) };
    case "stack":
      return { key: m.tower.turn, wait: [700, 3_500], from: m.tower.turnStartAt, act: () => ({ do: "drop", x: dropX(m.tower, spread(bad ? 14 : 7)) }) };
    case "match":
      if (m.picks[id] !== undefined) return null;
      return { wait: [2_000, 7_000], act: () => ({ do: "pick", value: skill(0.8, 0.4) ? 0 : Math.floor(rand() * m.questions[m.index].choices.length) }) };
    case "memory": {
      if (m.showing) return null;
      const closed = m.deck.map((_, i) => i).filter((i) => !m.open.includes(i) && !m.flipped.includes(i));
      return { key: `${m.turn}/${m.flipped.length}`, wait: [900, 2_500], act: () => ({ do: "pick", value: flipNext(m.deck, closed, m.flipped, bad ? 0.3 : 0.65, rand) }) };
    }
    case "touch":
      return { key: m.next, wait: bad ? [1_200, 3_000] : [700, 2_000], from: m.startAt, act: () => ({ do: "pick", value: m.next }) };
    case "draw":
      return { key: m.chain.turns.length, wait: [4_000, 8_000], act: () => ({ do: "draw", ...drawNext(m.chain, rand) }) };
    case "number": {
      // More than half saying OK ends it, so bots wait for the person testing, or for the last minute.
      if (m.ok.includes(id)) return null;
      const wait = t.order.includes(viewer) && !m.ok.includes(viewer);
      return { wait: [1_500, 6_000], from: wait ? m.endsAt - 30_000 : now, act: () => ({ do: "ok" }) };
    }
    case "mash":
      if (m.counts[id] !== undefined) return null;
      return { wait: [200, 900], from: m.endsAt, act: () => ({ do: "pick", value: Math.round((bad ? 50 : 65) + rand() * 25) }) };
    case "average":
      if (m.picks[id] !== undefined) return null;
      return { wait: [4_000, 12_000], act: () => ({ do: "pick", value: Math.round(m.answer * (bad ? 1.5 + rand() : 0.6 + rand() * 0.8)) }) };
    case "count":
      if (m.pressed.some((p) => p.id === id)) return null;
      return { key: m.tries, wait: [1_000, 14_000], from: m.startAt, act: () => ({ do: "tap" }) };
    case "stroop":
      return { key: m.turn, wait: [700, 2_200], from: m.showAt, act: () => ({ do: "color", color: skill(0.95, 0.6) ? m.q.ink : m.q.word }) };
    case "tilt":
      if (!m.startAt) return { key: `begin${m.turn}`, wait: [1_000, 2_500], act: () => ({ do: "begin" }) };
      // Later than the end of the turn means that this bot kept its balance.
      return { key: `fall${m.turn}`, wait: [3_000, bad ? 14_000 : 45_000], from: m.startAt, act: () => ({ do: "fall" }) };
  }
}

// ---------------- 次へ, when the person testing is only watching ----------------

/**
 * Buttons that move everyone on belong to the players. When the person testing sits out, a bot has to press them.
 * null: the game goes on by itself, or is waiting for someone's turn.
 */
export function movePlan(s: RoomState, { now, rand }: BotContext): BotPlan | null {
  const g = s.phase === "playing" ? s.game : null;
  if (!g) return null;
  const move = moveOn(g, now, rand);
  return move && { key: `move/${stepOf(s)}/${move.key ?? ""}`, wait: move.wait ?? [5_000, 7_000], from: move.from, msg: () => move.msg };
}

function moveOn(g: Game, now: number, rand: Rand): { msg: ClientMessage; key?: string | number; wait?: [number, number]; from?: number } | null {
  const talk: [number, number] = [8_000, 12_000];
  const losers = [g.participants[Math.floor(rand() * g.participants.length)]];
  if (g.wordwolf) return g.wordwolf.stage === "talk" ? { msg: { type: "wolfStartVote" }, wait: talk } : null;
  if (g.survey) return g.survey.revealed ? { msg: { type: "surveyNext" } } : null;
  if (g.number) {
    if (g.number.stage === "pick") return { msg: { type: "numberTopic", index: 0 } };
    if (g.number.stage === "talk") return { msg: { type: "numberArrange" }, wait: talk };
    return g.number.stage === "arrange" ? { msg: { type: "numberSubmit" }, wait: talk } : null;
  }
  if (g.dotchi) return g.dotchi.revealed ? { msg: { type: "dotchiNext" }, wait: talk } : null;
  if (g.dareno) return g.dareno.revealed ? { msg: { type: "darenoNext" }, wait: talk } : null;
  if (g.quiz) return g.quiz.revealed ? { msg: { type: "quizNext" } } : null;
  if (g.hitokoto) return g.hitokoto.revealed ? { msg: { type: "hitokotoNext" } } : null;
  if (g.match) return g.match.revealed ? { msg: { type: "matchNext" } } : null;
  if (g.hilo) return g.hilo.stage === "reveal" ? { msg: { type: "hiloNext" }, key: g.hilo.round, wait: [3_000, 4_000] } : null;
  if (g.janken) return g.janken.stage === "reveal" ? { msg: { type: "jankenNext" }, key: g.janken.round } : null;
  if (g.warai) return { msg: { type: "waraiNext" }, wait: talk };
  if (g.chinchiro) return g.chinchiro.stage === "settle" ? { msg: { type: "chinchiroNext" } } : null;
  if (g.king) return g.king.command ? { msg: { type: "kingNext" }, wait: talk } : null;
  if (g.unubore) {
    if (g.unubore.stage !== "reveal") return null;
    return { msg: { type: g.unubore.revealed < g.participants.length ? "unuboreReveal" : "closeRound" }, wait: [3_000, 4_000] };
  }
  if (g.approx) return g.approx.revealed ? { msg: { type: "approxNext" } } : null;
  if (g.bingo) return bingoWaiting(g.bingo, g.participants).length ? null : { msg: { type: "bingoNext" }, key: g.bingo.called, wait: [3_000, 4_000], from: g.bingo.calledAt };
  if (g.umigame) return umigameOver(g.umigame) ? { msg: { type: "umigameFinish" } } : null;
  if (g.traitor) return ["brief", "report", "talk"].includes(g.traitor.stage) ? { msg: { type: "traitorNext" }, wait: g.traitor.stage === "talk" ? talk : [5_000, 7_000] } : null;
  if (g.mahjong) return g.mahjong.stage === "end" ? { msg: { type: "mahjongNext" }, wait: talk } : null;
  if (g.echo) return g.echo.stage === "reveal" ? { msg: { type: "echoNext" } } : null;
  if (onReveal(g)) return { msg: { type: "revealNext" }, wait: [3_500, 5_000], from: revealAt(g) };
  if (g.yamanote) return { msg: { type: "yamanoteResult", losers }, wait: talk };
  if (g.yubi) return { msg: { type: "yubiResult", winners: [], losers }, wait: talk };
  if (g.nyokki) return { msg: { type: "nyokkiResult", losers }, wait: talk };
  if (g.banana) return { msg: { type: "bananaResult", losers }, wait: talk };
  if (g.roulette) {
    const last = g.roulette.spins.at(-1);
    return { msg: { type: "rouletteSpin", purpose: "" }, key: g.roulette.spins.length, from: last?.revealAt ?? now };
  }
  return null;
}
