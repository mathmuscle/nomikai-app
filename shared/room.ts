// Pure room logic. The Durable Object calls `applyMessage` for every message
// and broadcasts the new state; keeping it pure makes it easy to test.

import { stalledBy } from "./offline";
import { leaveReveal } from "./reveal";
import { isGuarded, stepOf } from "./step";
import { judgeTiming, maxLosers, resolveTarget, TARGET_MAX } from "./timing";
import { DRAW_METHODS, drawForRest, drawWaiting, newDraw, showHand, startDraw, takeTicket, viewDraw } from "./draw";
import { ADDED_MAX, allPenalties, chosenPenalties, cleanPenalty, DRINK_PENALTY, PENALTY_COUNT_CHOICES, PENALTY_LEAD_MS, penaltyEndsAt, penaltySeconds, penaltyText, otherPenalties, penaltyPool, PER_LOSER_PUSHUPS, pickPenalty } from "./penalties";
import { quickSpec } from "./quick";
import { noteSeen, seenWords } from "./seen";
import {
  currentDrawer,
  stuckChain,
  GRACE_MS,
  hasPassed,
  judgeShiritori,
  lastDrawing,
  makeChains,
  MIN_PLAYERS as SHIRITORI_MIN,
  MINUTES_MAX,
  MINUTES_MIN,
  toHiragana,
  validWord,
} from "./shiritori";
import {
  bombExploded,
  bombTurn,
  BOMB_TILE_CHOICES,
  choose,
  countVotes,
  judgeBomb,
  judgeNg,
  judgeWolf,
  NG_MIN,
  NG_SECRET_MIN,
  ngCanCall,
  ngConfig,
  NG_UNDO_MS,
  ngOver,
  viewNg,
  startBomb,
  startNg,
  startSurvey,
  startWolf,
  SURVEY_MIN,
  SURVEY_QUESTION_CHOICES,
  tallyWolf,
  WOLF_MIN,
  WOLF_THREE_MIN,
  wolfConfig,
} from "./party";
import {
  KATAKANA_MIN,
  KATAKANA_SECOND_CHOICES,
  KATAKANA_SECONDS,
  KATAKANA_SETTLE_MS,
  katakanaBegin,
  katakanaCanJudge,
  katakanaMark,
  katakanaNext,
  katakanaOut,
  katakanaScores,
  katakanaSpeaker,
  katakanaUndo,
  startKatakana,
} from "./katakana";
import {
  CLAP_MIN,
  clapPractice,
  clapTap,
  ECHO_MIN,
  ECHO_TAPS_MIN,
  echoCopy,
  echoLeader,
  echoPreset,
  echoRhythm,
  judgeClap,
  judgeEcho,
  nextEcho,
  settleClap,
  startClap,
  startEcho,
  tickEcho,
} from "./rhythm";
import {
  alternateTeams,
  GESTURE_MIN,
  GESTURE_SECOND_CHOICES,
  gestureScores,
  judgeKokon,
  judgeNumber,
  judgeScores,
  judgeTeamScores,
  KOKON_MIN,
  KOKON_TOPICS,
  KOKON_SECOND_CHOICES,
  kokonTurn,
  nextTopic,
  NUMBER_MIN,
  NUMBER_MINUTE_CHOICES,
  QUIZ_MIN,
  QUIZ_COUNTDOWN_MS,
  QUIZ_QUESTION_CHOICES,
  scoreQuestion,
  startGesture,
  startKokon,
  startNumber,
  startQuiz,
  pickNumberTopic,
} from "./party2";
import {
  ANSWER_MAX,
  LIAR_MIN,
  MASH_MIN,
  MATCH_MIN,
  normalizeAnswer,
  pickTopic,
  PURPOSE_MAX,
  ROULETTE_COUNTDOWN_MS,
  ROULETTE_MIN,
  ROULETTE_PENALTY,
  scoreLiarRound,
  scoreMatchRound,
  startLiar,
  startMash,
  startMatch,
  startTel,
  STATEMENT_MAX,
  TEL_MIN,
  telCurrent,
  telKind,
  YAMANOTE_MIN,
  YUBI_MIN,
  MATCH_ROUND_CHOICES,
  MASH_SECOND_CHOICES,
  TEL_SECOND_CHOICES,
} from "./party3";
import {
  CHICKEN_END_MS,
  CHICKEN_MIN,
  fitKuji,
  judgeChicken,
  startChicken,
  HILO_MIN,
  hiloOver,
  JANKEN_MIN,
  HANDS,
  judgeHilo,
  jankenDone,
  jankenPickers,
  judgeJanken,
  judgeKuji,
  judgePoker,
  KUJI_MIN,
  nextHiloTurn,
  judgePittari,
  judgeStealth,
  judgeWarai,
  waraiListeners,
  startWarai,
  STEALTH_MAX_PICK,
  STEALTH_MIN,
  WARAI_MIN,
  pittariGroupOf,
  retryPittari,
  revealPittari,
  PITTARI_MAX_PICK,
  PITTARI_MIN,
  PITTARI_OFFLINE_PICK,
  POKER_SWAPS,
  startPittari,
  swapPoker,
  nextJankenRound,
  POKER_MIN,
  resolveHilo,
  resolveJanken,
  startHilo,
  startJanken,
  startKuji,
  startPoker,
} from "./party4";
import {
  afterChildRoll,
  afterParentRoll,
  BET_MAX,
  BET_MIN,
  CHINCHIRO_MIN,
  childrenOf,
  judgeChinchiro,
  nextChinchiroRound,
  parentOf,
  rollDice,
  settle,
  settled,
  startChinchiro,
} from "./chinchiro";
import {
  BINGO_MIN,
  BINGO_EMPTY_MS,
  BINGO_SKIP_MS,
  bingoCurrent,
  bingoOver,
  bingoWaiting,
  markBingo,
  nextBingo,
  DEFUSE_MIN,
  bingoReach,
  judgeBingo,
  judgeMaru,
  MARU_MIN,
  nextSugo,
  closeMaruQuestion,
  rollSugo,
  shuffle,
  startBingo,
  startDefuse,
  defuseBombOf,
  guessDefuse,
  judgeDefuse,
  pressDefuse,
  startMaru,
  startSugo,
  SUGO_MIN,
  judgeSugo,
  sugoOver,
  sugoTurn,
} from "./party7";
import {
  BABA_MIN,
  babaActive,
  babaLocked,
  babaTarget,
  callDoubt,
  DOUBT_MIN,
  doubtTurn,
  drawBaba,
  NANA_MIN,
  judgeNana,
  nanaOver,
  nanaPlayable,
  passDoubtWindow,
  passNana,
  playDoubt,
  playNana,
  startBaba,
  startDoubt,
  startNana,
} from "./cards";
import { canPlayDaifugo, DAIFUGO_MIN, daifugoActive, daifugoRanking, daifugoRules, dropLateDaifugo, forceDaifugo, passDaifugo, playDaifugo, startDaifugo, stepDaifugo } from "./daifugo";
import {
  ATO_MIN,
  ATO_QUESTION_CHOICES,
  DARUMA_GOAL,
  DARUMA_MIN,
  dropLateStack,
  dropStack,
  judgeStack,
  judgeStackRace,
  stackRaceDone,
  startStackRace,
  flipMemory,
  judgeDaruma,
  MEMORY_MIN,
  MEMORY_TURN_MS,
  memoryDone,
  memoryPairs,
  memoryTurn,
  revealAto,
  settleMemory,
  SLOT_MIN,
  SLOT_SPINS,
  SLOT_SYMBOLS,
  slotTotal,
  STACK_MIN,
  stackHolder,
  startAto,
  startDaruma,
  startMemory,
  startStack,
} from "./party6";
import { judgePaint, PAINT_MIN, PAINT_TEAM_CHOICES, paintOver, startPaint, tapPaint } from "./paint";
import {
  closeHikari,
  HIKARI_MIN,
  hikariAlive,
  hikariDone,
  judgeHikari,
  KIETA_MIN,
  KIETA_QUESTION_CHOICES,
  revealKieta,
  startHikari,
  startKieta,
  tapHikari,
  viewKieta,
} from "./kioku";
import {
  changeLadder,
  judgeLadderTeams,
  LADDER_MIN,
  LADDER_QUESTION_CHOICES,
  ladderSettled,
  revealLadder,
  startLadder,
  tickLadder,
  undoLadder,
  viewLadder,
} from "./ladder";
import {
  BANANA_MIN,
  judgeNumTouch,
  NUMTOUCH_MIN,
  NUMTOUCH_MISS_MS,
  revealStroop,
  startNumTouch,
  startStroop,
  STROOP_MIN,
  STROOP_QUESTION_CHOICES,
  dealKing,
  fillCommand,
  judgeTilt,
  tiltOver,
  judgeRelay,
  judgeApproxTeams,
  approxSides,
  NUMTOUCH_COUNT,
  pickBananaWord,
  startTiltPlay,
  TILT_MIN,
  APPROX_MIN,
  APPROX_QUESTION_CHOICES,
  KING_MIN,
  NYOKKI_MIN,
  passRelay,
  RELAY_MIN,
  rerollKing,
  validKingPicks,
  judgeUnubore,
  rankUnubore,
  revealApprox,
  startApprox,
  startUnubore,
  UNUBORE_MIN,
  unuboreOrder,
  startRelay,
} from "./party5";
import {
  HITOKOTO_MIN,
  HITOKOTO_ROUND_CHOICES,
  hitokotoActor,
  hitokotoTopic,
  nextHitokoto,
  revealHitokoto,
  startHitokoto,
  viewHitokoto,
  voteHitokoto,
} from "./hitokoto";
import {
  autoUmigame,
  judgeUmigame,
  LAST_NEST,
  moveUmigame,
  pickTurtle,
  rollUmigame,
  startUmigame,
  UMIGAME_MAX,
  UMIGAME_MIN,
  umigameActor,
  umigameOver,
  umigameTurn,
} from "./umigame";
import {
  actTraitor,
  judgeTraitor,
  nextTraitor,
  skipTraitor,
  startTraitor,
  swapMission,
  tickTraitor,
  TRAITOR_MIN,
  TRAITOR_MISSION_CHOICES,
  traitorView,
} from "./traitor";
import {
  claimMahjong,
  discardMahjong,
  handOf,
  MAHJONG_MIN,
  mahjongConfig,
  mahjongScores,
  nextMahjong,
  skipMahjong,
  startMahjong,
  tickMahjong,
  viewMahjong,
  winOnDraw,
} from "./mahjong";
import { HOI_DIRS, HOI_LAP_CHOICES, HOI_LAPS, HOI_MIN, revealHoi, startHoi } from "./hoi";
import { numberHolder, passNumbersOn, touchNumber } from "./teamplay";
import { canChooseOneLoss, endsAtOneLoss } from "./oneloss";
import { actSk, isSkType, judgeSk, SK_MIN, skConfig, startSk, tickSk, viewSk, type SkState, type TeamMap } from "./shinken";
import { addChair, applyPreset, CHAIRS_MAX, moveSeat, newSeats, removeChair, seatPerson, shuffleSeats, SEAT_SHUFFLE_MS, turnOrder, unseatPerson } from "./seats";
import type { AtoState, HoiState, ClientMessage, Game, GameSpec, LiarEntry, Penalty, PenaltyDraw, Player, RoomState, RouletteSpin, Seats, Team } from "./types";
import { cleanDareno, DARENO_MIN, DARENO_ROUND_CHOICES, darenoWaiting, nextDareno, openDareno, pickDareno, revealDareno, startDareno, swapDareno, viewDareno } from "./dareno";
import { DOTCHI_MIN, DOTCHI_ROUND_CHOICES, dotchiStar, nextDotchi, pickDotchi, revealDotchi, startDotchi, swapDotchi, viewDotchi } from "./dotchi";
import { AWAY_MS, MAX_PLAYERS, USUAL_MAX_PLAYERS } from "./types";
import { fitName, NAME_MAX, nameLength } from "./name";

export const ROOM_TTL_MS = 24 * 60 * 60 * 1000;

export class RoomError extends Error {}
export class RoomFullError extends RoomError {}

/** Notes who is connected right now, and since when the others have been away. */
export function markOnline(s: RoomState, online: Set<string>, now: number) {
  for (const p of s.players) {
    p.connected = online.has(p.id);
    if (p.connected) delete p.awaySince;
    else p.awaySince ??= now;
  }
}

/** Whether the current game or its result still needs this person. */
function isNeeded(s: RoomState, id: string): boolean {
  if (s.phase === "ready") return !!s.ready?.participants.includes(id);
  return (s.phase === "playing" || s.phase === "result") && !!s.game?.participants.includes(id);
}

/** Takes someone off the member list. Their stats stay, so they pick up where they left off if they come back. */
function removePlayer(s: RoomState, id: string) {
  s.players = s.players.filter((p) => p.id !== id);
  delete s.entries[id];
  if (s.seats) {
    unseatPerson(s.seats, id);
    s.seats.away = s.seats.away.filter((x) => x !== id);
  }
}

/** Frees the place of whoever has been away longest. Nobody the current game or its result still needs. */
function freePlace(s: RoomState, now: number): boolean {
  const gone = s.players
    .filter((p) => !p.connected && p.awaySince !== undefined && now - p.awaySince >= AWAY_MS && !isNeeded(s, p.id))
    .sort((a, b) => a.awaySince! - b.awaySince!)[0];
  if (!gone) return false;
  removePlayer(s, gone.id);
  return true;
}

export function newRoom(code: string, now: number): RoomState {
  return {
    code,
    createdAt: now,
    expiresAt: now + ROOM_TTL_MS,
    settings: { drinkMode: true },
    players: [],
    phase: "lobby",
    game: null,
    stats: {},
    gamesPlayed: 0,
    entries: {},
    pendingGame: null,
    ready: null,
  };
}

function findPlayer(state: RoomState, id: string): Player {
  const p = state.players.find((x) => x.id === id);
  if (!p) throw new RoomError("部屋に参加していません");
  return p;
}

function uniqueName(state: RoomState, id: string, name: string): string {
  const taken = new Set(state.players.filter((p) => p.id !== id).map((p) => p.name));
  if (!taken.has(name)) return name;
  for (let i = 2; ; i++) {
    const candidate = `${fitName(name, NAME_MAX - nameLength(`${i}`))}${i}`;
    if (!taken.has(candidate)) return candidate;
  }
}

export interface Context {
  now: number;
  rand: () => number;
}

/**
 * Applies one message from `playerId` and returns the new state.
 * Throws RoomError with a user-facing message when the action is not allowed.
 */
export function applyMessage(state: RoomState, playerId: string, msg: ClientMessage & { at?: string }, ctx: Context): RoomState {
  const next = applyOne(state, playerId, msg, ctx);
  if (next !== state) noteSeen(next);
  return next;
}

function applyOne(state: RoomState, playerId: string, msg: ClientMessage & { at?: string }, ctx: Context): RoomState {
  // Two people pressed 次へ at once: the room has already moved on for the second one.
  if (msg.at !== undefined && isGuarded(msg) && msg.at !== stepOf(state)) return state;
  const s: RoomState = structuredClone(state);

  switch (msg.type) {
    case "join": {
      const name = fitName(msg.name);
      if (!name) throw new RoomError("ニックネームを入力してください");
      const existing = s.players.find((p) => p.id === playerId);
      if (existing) {
        // Reconnecting under the same name changes nothing, even one from before names were this short.
        if (fitName(existing.name) !== name) existing.name = uniqueName(s, playerId, name);
        existing.connected = true;
        return s;
      }
      if (s.players.length >= MAX_PLAYERS && !freePlace(s, ctx.now)) throw new RoomFullError(`この部屋は満員です（最大${MAX_PLAYERS}人）`);
      s.players.push({ id: playerId, name: uniqueName(s, playerId, name), team: null, connected: true, joinedAt: ctx.now });
      s.entries[playerId] ??= "join";
      s.stats[playerId] ??= { played: 0, wins: 0, losses: 0 };
      if (s.seats) seatPerson(s.seats, playerId);
      return s;
    }

    case "leaveRoom": {
      findPlayer(s, playerId);
      if (isNeeded(s, playerId)) throw new RoomError("ゲームに参加中です。終わってから、参加確認か待合室で部屋を出てください");
      removePlayer(s, playerId);
      return s;
    }

    case "setName": {
      const p = findPlayer(s, playerId);
      const name = fitName(msg.name);
      if (!name) throw new RoomError("ニックネームを入力してください");
      p.name = uniqueName(s, playerId, name);
      return s;
    }

    case "setTeam": {
      findPlayer(s, playerId);
      const p = findPlayer(s, msg.playerId ?? playerId);
      if (s.phase === "playing" || s.phase === "ready") throw new RoomError("ゲーム中はチームを変えられません");
      p.team = msg.team === "A" || msg.team === "B" ? msg.team : null;
      return s;
    }

    case "shuffleTeams": {
      findPlayer(s, playerId);
      if (s.phase === "playing" || s.phase === "ready") throw new RoomError("ゲーム中はチームを変えられません");
      // Only the people playing next are split; in the lobby that is everyone not watching.
      const ids = joinedPlayers(s);
      for (let i = ids.length - 1; i > 0; i--) {
        const j = Math.floor(ctx.rand() * (i + 1));
        [ids[i], ids[j]] = [ids[j], ids[i]];
      }
      ids.forEach((id, i) => {
        findPlayer(s, id).team = i % 2 === 0 ? "A" : "B";
      });
      return s;
    }

    case "setSettings": {
      findPlayer(s, playerId);
      if (typeof msg.settings.drinkMode === "boolean") s.settings.drinkMode = msg.settings.drinkMode;
      if (PENALTY_COUNT_CHOICES.includes(msg.settings.penaltyCount!)) s.settings.penaltyCount = msg.settings.penaltyCount;
      return s;
    }

    case "usePenalties": {
      findPlayer(s, playerId);
      usePenalties(s, msg.texts, msg.on);
      return s;
    }

    case "addPenalty": {
      findPlayer(s, playerId);
      const text = cleanPenalty(msg.text);
      if (!text) throw new RoomError("罰ゲームの内容を入力してください");
      const added = s.settings.penaltyAdded ?? [];
      if (!allPenalties(s.settings).includes(text)) {
        if (added.length >= ADDED_MAX) throw new RoomError(`追加できるのは${ADDED_MAX}個までです`);
        s.settings.penaltyAdded = [...added, text];
      }
      usePenalties(s, [text], true); // one that was already there is put in
      return s;
    }

    case "removePenalty": {
      findPlayer(s, playerId);
      s.settings.penaltyAdded = (s.settings.penaltyAdded ?? []).filter((p) => p !== msg.text);
      usePenalties(s, [], true); // forgets that it was left out
      return s;
    }

    case "openEntry": {
      findPlayer(s, playerId);
      if (s.phase === "playing") throw new RoomError("ゲーム中です");
      s.pendingGame = msg.sameGame && s.game ? specOf(s.game) : null;
      s.ready = null;
      benchOffline(s);
      s.phase = "entry";
      return s;
    }

    case "entry": {
      findPlayer(s, playerId);
      if (s.phase !== "entry") throw new RoomError("参加を受け付けていません");
      s.entries[playerId] = msg.choice === "watch" ? "watch" : "join";
      return s;
    }

    case "toSelect": {
      findPlayer(s, playerId);
      if (s.phase !== "entry" && s.phase !== "ready") throw new RoomError("参加を受け付けていません");
      if (joinedPlayers(s).length < 2) throw new RoomError("参加者が2人以上必要です");
      s.pendingGame = null;
      s.ready = null;
      s.pick = null;
      s.phase = "select";
      return s;
    }

    case "openSelect": {
      findPlayer(s, playerId);
      if (s.phase === "playing") throw new RoomError("ゲーム中です");
      if (msg.game !== undefined && !Object.hasOwn(MIN_PLAYERS_BY_GAME, msg.game)) throw new RoomError("不明なゲームです");
      // A late tap on おまかせ must not call off a game someone has chosen, or restart a draw that is still running.
      if (msg.omakase && (s.phase !== "select" || (s.pick?.omakase && ctx.now < s.pick.at + OMAKASE_MS))) return s;
      if (s.phase === "lobby" || s.phase === "result" || s.phase === "seating") benchOffline(s);
      if (joinedPlayers(s).length < 2) throw new RoomError("参加者が2人以上必要です");
      s.pendingGame = null;
      s.ready = null;
      s.phase = "select";
      s.pick = msg.game ? { game: msg.game, at: ctx.now, ...(msg.omakase && { omakase: true }) } : null;
      return s;
    }

    case "openSeating": {
      findPlayer(s, playerId);
      if (s.phase === "playing") throw new RoomError("ゲーム中です");
      if (s.phase === "seating") return s;
      s.pendingGame = null;
      s.ready = null;
      s.pick = null;
      s.seats ??= newSeats(s.players);
      s.phase = "seating";
      return s;
    }

    case "seatPreset": {
      const seats = seating(s, playerId);
      if (!["face", "square", "line", "round"].includes(msg.preset)) throw new RoomError("不明な並べ方です");
      applyPreset(seats, msg.preset);
      return s;
    }

    case "seatChair": {
      const seats = seating(s, playerId);
      if (![0, 1, 2, 3].includes(msg.side)) throw new RoomError("不明な席です");
      if (msg.add && !addChair(seats, msg.side)) throw new RoomError("これ以上いすを増やせません");
      if (!msg.add && !removeChair(seats, msg.side)) throw new RoomError("空いている席がないので減らせません");
      return s;
    }

    case "seatMove": {
      moveSeat(seating(s, playerId), msg.playerId, msg.to);
      return s;
    }

    case "seatAway": {
      const seats = seating(s, playerId);
      findPlayer(s, msg.playerId);
      if (msg.away) unseatPerson(seats, msg.playerId);
      else if (!seatPerson(seats, msg.playerId)) throw new RoomError(`席に着けるのは${CHAIRS_MAX}人までです`);
      return s;
    }

    case "seatShuffle": {
      const seats = seating(s, playerId);
      if (seats.last && ctx.now < seats.last.at + SEAT_SHUFFLE_MS) return s; // two people tapped at once
      if (seats.at.filter((id) => id !== null).length < 2) throw new RoomError("席替えは2人以上でできます");
      shuffleSeats(seats, ctx.now, ctx.rand);
      return s;
    }

    case "seatClear": {
      seating(s, playerId);
      s.seats = null;
      s.phase = "lobby";
      return s;
    }

    case "selectGame": {
      findPlayer(s, playerId);
      if (s.phase !== "select") throw new RoomError("今はゲームを選べません");
      askReady(s, buildGame(msg));
      return s;
    }

    case "startGame": {
      findPlayer(s, playerId);
      if (s.phase !== "entry" || !s.pendingGame) throw new RoomError("先にゲームを選んでください");
      askReady(s, buildGame(s.pendingGame));
      return s;
    }

    case "readyOk": {
      findPlayer(s, playerId);
      if (s.phase !== "ready" || !s.ready || !s.pendingGame) return s; // a late tap after the game started
      if (!s.ready.participants.includes(playerId)) throw new RoomError("今回は見学です");
      if (!s.ready.ok.includes(playerId)) s.ready.ok.push(playerId);
      if (s.ready.participants.every((id) => s.ready!.ok.includes(id))) {
        startGame(s, buildGame(s.pendingGame), s.ready.participants, ctx);
      }
      return s;
    }

    case "readySkip": {
      findPlayer(s, playerId);
      if (s.phase !== "ready" || !s.ready || !s.pendingGame) return s; // someone else tapped it first
      const { participants, ok } = s.ready;
      const missing = participants.filter((id) => !ok.includes(id));
      if (missing.some((id) => findPlayer(s, id).connected)) throw new RoomError("まだ準備OKを押していない人がいます");
      for (const id of missing) s.entries[id] = "watch";
      startGame(s, buildGame(s.pendingGame), participants.filter((id) => ok.includes(id)), ctx);
      return s;
    }

    case "timingSubmit": {
      const g = s.game;
      if (s.phase !== "playing" || !g || g.type !== "timing") throw new RoomError("ゲーム中ではありません");
      if (!g.participants.includes(playerId)) throw new RoomError("このゲームには参加していません");
      if (g.records[playerId]) return s; // first record wins
      const ms = Math.round(Number(msg.elapsedMs));
      if (!Number.isFinite(ms) || ms < 0 || ms > 10 * 60 * 1000) throw new RoomError("記録が不正です");
      g.records[playerId] = { elapsedMs: ms };
      if (g.participants.every((id) => g.records[id])) finishRound(s, ctx);
      return s;
    }

    case "shiritoriSubmit": {
      const g = s.game;
      if (s.phase !== "playing" || !g?.shiritori) throw new RoomError("ゲーム中ではありません");
      if (ctx.now > g.shiritori.endsAt + GRACE_MS) {
        finishRound(s, ctx); // too late: time is up, so this drawing doesn't count
        return s;
      }
      const chain = g.shiritori.chains.find((c) => currentDrawer(c) === playerId);
      if (!chain) throw new RoomError("今はあなたの番ではありません");
      const image = typeof msg.image === "string" && msg.image.startsWith("data:image/") ? msg.image : null;
      if (image && image.length > 200_000) throw new RoomError("絵のデータが大きすぎます");
      const rawWord = (msg.word ?? "").trim();
      if (!rawWord) throw new RoomError("描いたものの名前を書いてください");
      if (!validWord(rawWord)) throw new RoomError("答えはひらがなかカタカナで入力してください");
      const word = toHiragana(rawWord);
      chain.turns.push({ playerId, image, word, missed: !image });
      chain.turnStartedAt = ctx.now;
      return s;
    }

    case "shiritoriPass": {
      const g = playing(s, "shiritori");
      if (ctx.now >= g.shiritori!.endsAt) return state; // time is up: nothing left to pass
      const chain = g.shiritori!.chains.find((c) => currentDrawer(c) === playerId);
      if (!chain) throw new RoomError("今はあなたの番ではありません");
      if (hasPassed(chain, playerId)) throw new RoomError("パスは1人1回までです");
      chain.turns.push({ playerId, image: null, word: null, missed: false, passed: true });
      chain.turnStartedAt = ctx.now;
      return s;
    }

    case "shiritoriTimeUp": {
      const g = s.game;
      // Several phones send this; only the first one after the time limit does anything.
      if (s.phase !== "playing" || !g?.shiritori || ctx.now < g.shiritori.endsAt) return state;
      finishRound(s, ctx);
      return s;
    }

    case "bombOpen": {
      const g = playing(s, "bomb");
      const b = g.bomb!;
      if (bombTurn(b) !== playerId) throw new RoomError("今はあなたの番ではありません");
      const tile = Math.round(Number(msg.tile));
      if (!(tile >= 0 && tile < b.config.tiles) || b.opened.some((o) => o.tile === tile)) throw new RoomError("そのマスは選べません");
      b.opened.push({ tile, playerId });
      if (bombExploded(b)) finishRound(s, ctx);
      return s;
    }

    case "wolfStartVote": {
      const g = playing(s, "wordwolf");
      requireParticipant(g, playerId);
      if (g.wordwolf!.stage === "talk") g.wordwolf!.stage = "vote";
      return s;
    }

    case "wolfVote": {
      const g = playing(s, "wordwolf");
      const w = g.wordwolf!;
      requireParticipant(g, playerId);
      if (w.stage !== "vote") throw new RoomError("今は投票できません");
      if (msg.target === playerId || !g.participants.includes(msg.target)) throw new RoomError("その人には投票できません");
      w.votes[playerId] = msg.target;
      if (g.participants.every((id) => w.votes[id])) closeWolfVote(s, ctx);
      return s;
    }

    case "wolfGuess": {
      const g = playing(s, "wordwolf");
      const w = g.wordwolf!;
      if (w.stage !== "guess") throw new RoomError("今は答えられません");
      if (!w.wolves.includes(playerId)) throw new RoomError("ウルフだけが答えられます");
      w.wolfGuess = Array.from((msg.word ?? "").trim()).slice(0, 20).join("");
      w.stage = "done";
      finishRound(s, ctx);
      return s;
    }

    case "ngOut":
    case "ngUndo": {
      const g = playing(s, "ngword");
      const n = g.ngword!;
      requireParticipant(g, playerId);
      if (!g.participants.includes(msg.target)) throw new RoomError("その人はゲームに参加していません");
      const already = n.out.some((o) => o.playerId === msg.target);
      if (!ngCanCall(n, playerId, msg.target)) throw new RoomError("押せるのは相手チームの人だけです");
      if (msg.type === "ngUndo") {
        n.out = n.out.filter((o) => o.playerId !== msg.target);
        n.closeAt = null;
        return s;
      }
      if (already || n.closeAt) return s; // the first one out has lost
      n.out.push({ playerId: msg.target, by: playerId, at: ctx.now });
      if (n.config.mode === "secret") n.shown = [...new Set([...(n.shown ?? []), msg.target])];
      if (g.oneLoss) n.closeAt = ctx.now + NG_UNDO_MS;
      else if (ngOver(n, g.participants)) finishRound(s, ctx);
      return s;
    }

    case "surveyVote": {
      const g = playing(s, "survey");
      const v = g.survey!;
      requireParticipant(g, playerId);
      if (v.revealed) throw new RoomError("この質問の投票は締め切りました");
      if (!g.participants.includes(msg.target)) throw new RoomError("その人には投票できません");
      v.votes[playerId] = msg.target;
      if (g.participants.every((id) => v.votes[id])) revealSurvey(g);
      return s;
    }

    case "surveyNext": {
      const g = playing(s, "survey");
      const v = g.survey!;
      requireParticipant(g, playerId);
      if (!v.revealed) {
        revealSurvey(g);
        return s;
      }
      if (v.index + 1 >= v.questions.length) {
        finishRound(s, ctx);
        return s;
      }
      v.index++;
      v.votes = {};
      v.revealed = false;
      return s;
    }

    case "numberArrange": {
      const g = playing(s, "number");
      requireParticipant(g, playerId);
      if (g.number!.stage === "talk") g.number!.stage = "arrange";
      return s;
    }

    case "numberOrder": {
      const g = playing(s, "number");
      const n = g.number!;
      requireParticipant(g, playerId);
      if (n.stage !== "arrange") throw new RoomError("今は並べ替えできません");
      const order = Array.isArray(msg.order) ? msg.order : [];
      if (order.length !== g.participants.length || new Set(order).size !== order.length || !order.every((id) => g.participants.includes(id)))
        throw new RoomError("並び順が正しくありません");
      n.order = order;
      return s;
    }

    case "numberSubmit": {
      const g = playing(s, "number");
      requireParticipant(g, playerId);
      if (g.number!.stage !== "arrange") throw new RoomError("先に並べ替えに進んでください");
      g.number!.stage = "done";
      finishRound(s, ctx);
      return s;
    }

    case "kokonOk": {
      const g = playing(s, "kokon");
      const k = g.kokon!;
      requireParticipant(g, playerId);
      k.count++;
      k.turnEndsAt = ctx.now + k.config.seconds * 1000;
      return s;
    }

    case "kokonOut": {
      const g = playing(s, "kokon");
      requireParticipant(g, playerId);
      g.kokon!.loser = kokonTurn(g.kokon!);
      finishRound(s, ctx);
      return s;
    }

    case "gestureStart": {
      const g = playing(s, "gesture");
      const ge = g.gesture!;
      if (ge.order[ge.current] !== playerId) throw new RoomError("今はあなたの番ではありません");
      if (ge.stage !== "ready") return s;
      ge.stage = "acting";
      ge.endsAt = ctx.now + ge.config.seconds * 1000;
      ge.turns.push({ playerId, correct: [], passed: [] });
      ge.topic = nextTopic(ge);
      return s;
    }

    case "gestureMark": {
      const g = playing(s, "gesture");
      const ge = g.gesture!;
      if (ge.order[ge.current] !== playerId || ge.stage !== "acting") throw new RoomError("今はあなたの番ではありません");
      const turn = ge.turns[ge.turns.length - 1];
      if (ge.topic) {
        if (msg.result === "correct") {
          turn.correct.push(ge.topic);
          const by = ge.config.mode === "solo" && msg.by !== playerId && g.participants.includes(msg.by ?? "") ? msg.by! : null;
          (turn.guessedBy ??= []).push(by);
        } else turn.passed.push(ge.topic);
      }
      ge.topic = nextTopic(ge);
      return s;
    }

    case "gestureEnd": {
      const g = playing(s, "gesture");
      const ge = g.gesture!;
      requireParticipant(g, playerId);
      // Skipping someone who hasn't started counts as a turn with no points.
      if (ge.stage === "ready") ge.turns.push({ playerId: ge.order[ge.current], correct: [], passed: [] });
      ge.current++;
      ge.stage = "ready";
      ge.topic = null;
      if (ge.current >= ge.order.length) finishRound(s, ctx);
      return s;
    }

    case "katakanaStart": {
      const k = playing(s, "katakana").katakana!;
      if (katakanaSpeaker(k) !== playerId) throw new RoomError("今はあなたの番ではありません");
      if (k.stage === "ready") katakanaBegin(k, ctx.now);
      return s;
    }

    case "katakanaMark": {
      const g = playing(s, "katakana");
      const k = g.katakana!;
      if (katakanaSpeaker(k) !== playerId || k.stage !== "talking") throw new RoomError("今はあなたの番ではありません");
      if (msg.seq !== k.seq) return s; // someone tapped アウト first
      const by = k.config.mode === "solo" && msg.by !== playerId && g.participants.includes(msg.by ?? "") ? msg.by! : null;
      katakanaMark(k, msg.result === "correct" ? "correct" : "pass", by, ctx.now);
      return s;
    }

    case "katakanaOut": {
      const g = playing(s, "katakana");
      const k = g.katakana!;
      if (!katakanaCanJudge(k, playerId, g.participants, s.players)) throw new RoomError("今は「アウト」を押せません");
      // Several people often tap at once; only the first counts.
      if (k.stage !== "talking" || msg.seq !== k.seq || ctx.now >= k.endsAt || ctx.now - k.topicAt < KATAKANA_SETTLE_MS) return s;
      katakanaOut(k, playerId, ctx.now);
      return s;
    }

    case "katakanaUndo": {
      const k = playing(s, "katakana").katakana!;
      if (k.stage === "talking" && msg.seq === k.seq && k.lastOut?.by === playerId) katakanaUndo(k);
      return s;
    }

    case "katakanaEnd": {
      const g = playing(s, "katakana");
      requireParticipant(g, playerId);
      if (katakanaNext(g.katakana!)) finishRound(s, ctx);
      return s;
    }

    case "hitokotoVote": {
      const g = playing(s, "hitokoto");
      const h = g.hitokoto!;
      requireParticipant(g, playerId);
      if (msg.turn !== h.turn || h.revealed) return s; // crossed with the reveal or the next turn
      if (hitokotoActor(h) === playerId) throw new RoomError("演じる人は選べません");
      if (!Number.isInteger(msg.choice) || !hitokotoTopic(h).feelings[msg.choice]) throw new RoomError("選び直してください");
      voteHitokoto(h, playerId, msg.choice);
      return s;
    }

    case "hitokotoNext": {
      const g = playing(s, "hitokoto");
      requireParticipant(g, playerId);
      if (!g.hitokoto!.revealed) return s;
      if (!nextHitokoto(g.hitokoto!)) finishRound(s, ctx);
      return s;
    }

    case "dotchiPick": {
      const g = playing(s, "dotchi");
      const d = g.dotchi!;
      requireParticipant(g, playerId);
      if (msg.no !== d.at || d.revealed) return s; // crossed with the reveal or another question
      if (msg.choice !== 0 && msg.choice !== 1) throw new RoomError("選び直してください");
      pickDotchi(d, playerId, msg.choice);
      return s;
    }

    case "dotchiSwap": {
      const d = playing(s, "dotchi").dotchi!;
      if (msg.no !== d.at || d.revealed) return s;
      if (dotchiStar(d) !== playerId) throw new RoomError("質問を変えられるのは主役だけです");
      swapDotchi(d);
      return s;
    }

    case "dotchiNext": {
      const g = playing(s, "dotchi");
      requireParticipant(g, playerId);
      if (!g.dotchi!.revealed) return s;
      if (!nextDotchi(g.dotchi!)) finishRound(s, ctx);
      return s;
    }

    case "darenoAnswer": {
      const g = playing(s, "dareno");
      const d = g.dareno!;
      requireParticipant(g, playerId);
      if (msg.no !== d.at || d.stage !== "write") throw new RoomError("このお題は締め切りました");
      const text = cleanDareno(msg.text);
      if (!text) throw new RoomError("答えを入力してください");
      d.answers[playerId] = text;
      d.editing = d.editing.filter((id) => id !== playerId);
      if (darenoWaiting(d).length === 0) closeDareno(s, ctx);
      return s;
    }

    case "darenoEdit": {
      const g = playing(s, "dareno");
      const d = g.dareno!;
      requireParticipant(g, playerId);
      if (d.stage !== "write") throw new RoomError("このお題は締め切りました");
      if (!d.answers[playerId]) return s;
      d.editing = d.editing.filter((id) => id !== playerId);
      if (msg.on) d.editing.push(playerId);
      else if (darenoWaiting(d).length === 0) closeDareno(s, ctx); // kept the old answer
      return s;
    }

    case "darenoSwap": {
      const g = playing(s, "dareno");
      const d = g.dareno!;
      requireParticipant(g, playerId);
      if (msg.no === d.at && d.stage === "write") swapDareno(d);
      return s;
    }

    case "darenoPick": {
      const g = playing(s, "dareno");
      const d = g.dareno!;
      requireParticipant(g, playerId);
      if (msg.no !== d.at || d.stage !== "guess" || msg.index !== d.index || d.revealed) return s; // crossed with the reveal
      if (msg.who === playerId || !d.left.includes(msg.who)) throw new RoomError("選び直してください");
      pickDareno(d, playerId, msg.who);
      return s;
    }

    case "darenoNext": {
      const g = playing(s, "dareno");
      requireParticipant(g, playerId);
      if (!g.dareno!.revealed) return s;
      if (!nextDareno(g.dareno!)) finishRound(s, ctx);
      return s;
    }

    case "quizAnswer": {
      const g = playing(s, "quiz");
      const q = g.quiz!;
      requireParticipant(g, playerId);
      if (q.revealed) throw new RoomError("この問題は締め切りました");
      if (ctx.now < q.askedAt) throw new RoomError("まだ始まっていません");
      if (q.answers[playerId]) return s; // first answer counts
      const choice = Math.round(Number(msg.choice));
      if (!(choice >= 0 && choice < q.questions[q.index].choices.length)) throw new RoomError("答えが正しくありません");
      q.answers[playerId] = { choice, ms: Math.max(0, ctx.now - q.askedAt) };
      if (g.participants.every((id) => q.answers[id])) revealQuiz(g);
      return s;
    }

    case "quizNext": {
      const g = playing(s, "quiz");
      const q = g.quiz!;
      requireParticipant(g, playerId);
      if (ctx.now < q.askedAt) return s; // someone else already tapped 次の問題へ
      if (!q.revealed) {
        revealQuiz(g);
        return s;
      }
      if (q.index + 1 >= q.questions.length) {
        finishRound(s, ctx);
        return s;
      }
      q.index++;
      q.answers = {};
      q.revealed = false;
      q.askedAt = ctx.now + QUIZ_COUNTDOWN_MS;
      return s;
    }

    case "matchAnswer": {
      const g = playing(s, "match");
      const m = g.match!;
      requireParticipant(g, playerId);
      if (m.revealed) throw new RoomError("この問題は締め切りました");
      const text = normalizeAnswer(msg.text);
      if (!text) throw new RoomError("答えを入力してください");
      m.answers[playerId] = text;
      m.editing = (m.editing ?? []).filter((id) => id !== playerId);
      revealMatchIfDone(s, g);
      return s;
    }

    case "matchEdit": {
      const g = playing(s, "match");
      const m = g.match!;
      requireParticipant(g, playerId);
      if (m.revealed) throw new RoomError("この問題は締め切りました");
      if (!m.answers[playerId]) return s;
      m.editing = (m.editing ?? []).filter((id) => id !== playerId);
      if (msg.on) m.editing.push(playerId);
      else revealMatchIfDone(s, g); // kept the old answer
      return s;
    }

    case "matchNext": {
      const g = playing(s, "match");
      const m = g.match!;
      requireParticipant(g, playerId);
      if (!m.revealed) {
        if (matchEditors(s, g).length > 0) throw new RoomError("答えを書き直している人がいます");
        revealMatch(g);
        return s;
      }
      if (m.index + 1 >= m.topics.length) {
        finishRound(s, ctx);
        return s;
      }
      m.index++;
      m.answers = {};
      m.revealed = false;
      return s;
    }

    case "mashSubmit": {
      const g = playing(s, "mash");
      const m = g.mash!;
      requireParticipant(g, playerId);
      if (m.counts[playerId] !== undefined) return s;
      const count = Math.round(Number(msg.count));
      m.counts[playerId] = Number.isFinite(count) ? Math.max(0, count) : 0;
      if (g.participants.every((id) => m.counts[id] !== undefined)) finishRound(s, ctx);
      return s;
    }

    case "liarWrite": {
      const g = playing(s, "liar");
      const l = g.liar!;
      requireParticipant(g, playerId);
      if (l.stage !== "write") throw new RoomError("もう書き込みは締め切りました");
      const statements = (Array.isArray(msg.statements) ? msg.statements : []).map((t) =>
        Array.from(String(t ?? "").replace(/\s+/g, " ").trim()).slice(0, STATEMENT_MAX).join(""),
      );
      if (statements.length !== l.config.statements || statements.some((t) => !t)) throw new RoomError("3つとも書いてください");
      const lie = Math.round(Number(msg.lie));
      if (!(lie >= 0 && lie < statements.length)) throw new RoomError("どれがウソか選んでください");
      l.entries[playerId] = { statements, lie };
      if (g.participants.every((id) => l.entries[id])) startLiarVote(s, ctx);
      return s;
    }

    case "liarVote": {
      const g = playing(s, "liar");
      const l = g.liar!;
      requireParticipant(g, playerId);
      if (l.stage !== "vote") throw new RoomError("今は投票できません");
      const speaker = l.order[l.index];
      if (playerId === speaker) throw new RoomError("自分の話には投票できません");
      const choice = Math.round(Number(msg.choice));
      if (!(choice >= 0 && choice < l.config.statements)) throw new RoomError("選び直してください");
      l.votes[playerId] = choice;
      if (g.participants.filter((id) => id !== speaker).every((id) => l.votes[id] !== undefined)) revealLiar(g);
      return s;
    }

    case "liarNext": {
      const g = playing(s, "liar");
      requireParticipant(g, playerId);
      advanceLiar(s, ctx);
      return s;
    }

    case "telSubmit": {
      const g = playing(s, "tel");
      const t = g.tel!;
      if (telCurrent(t) !== playerId) throw new RoomError("今はあなたの番ではありません");
      const kind = telKind(t);
      let image: string | null = null;
      let word: string | null = null;
      if (kind === "draw") {
        image = typeof msg.image === "string" && msg.image.startsWith("data:image/") ? msg.image : null;
        if (image && image.length > 200_000) throw new RoomError("絵のデータが大きすぎます");
      } else {
        word = Array.from((msg.word ?? "").replace(/\s+/g, " ").trim()).slice(0, ANSWER_MAX).join("") || null;
      }
      t.steps.push({ playerId, kind, image, word });
      t.turnStartedAt = ctx.now;
      if (!telCurrent(t)) finishRound(s, ctx);
      return s;
    }

    case "yamanoteNext": {
      const g = playing(s, "yamanote");
      requireParticipant(g, playerId);
      g.yamanote!.topic = pickTopic(ctx.rand, g.yamanote!.topic, s.seen?.kokon);
      g.yamanote!.count++;
      return s;
    }

    case "yamanoteResult": {
      const g = playing(s, "yamanote");
      requireParticipant(g, playerId);
      const losers = [...new Set((Array.isArray(msg.losers) ? msg.losers : []).filter((id) => g.participants.includes(id)))];
      if (losers.length === 0) throw new RoomError("負けた人を選んでください");
      g.yamanote!.losers = losers;
      finishRound(s, ctx);
      return s;
    }

    case "yubiResult": {
      const g = playing(s, "yubi");
      requireParticipant(g, playerId);
      const winners = (Array.isArray(msg.winners) ? msg.winners : []).filter((id) => g.participants.includes(id));
      const losers = (Array.isArray(msg.losers) ? msg.losers : []).filter((id) => g.participants.includes(id) && !winners.includes(id));
      if (winners.length + losers.length === 0) throw new RoomError("勝った人か負けた人を選んでください");
      g.yubi!.winners = [...new Set(winners)];
      g.yubi!.losers = [...new Set(losers)];
      finishRound(s, ctx);
      return s;
    }

    case "rouletteSpin": {
      const g = playing(s, "roulette");
      const r = g.roulette!;
      requireParticipant(g, playerId);
      const last = r.spins[r.spins.length - 1];
      if (last && ctx.now < last.revealAt) throw new RoomError("カウントダウン中です");
      // Avoid picking the same person twice in a row when possible.
      const pool = g.participants.length > 1 && last ? g.participants.filter((id) => id !== last.playerId) : g.participants;
      const purpose = Array.from((msg.purpose ?? "").trim()).slice(0, PURPOSE_MAX).join("") || "指名";
      const spin: RouletteSpin = { playerId: pool[Math.floor(ctx.rand() * pool.length)], purpose, revealAt: ctx.now + ROULETTE_COUNTDOWN_MS };
      if (purpose === ROULETTE_PENALTY) {
        // The one counted by losers makes no sense for a single person.
        spin.penalty = { playerId: spin.playerId, text: penaltyText(pickPenalty(penaltyPool(s.settings), [PER_LOSER_PUSHUPS], ctx.rand), 1), kind: "random", rerolled: false };
      }
      r.spins.push(spin);
      return s;
    }

    case "hiloGuess": {
      const g = playing(s, "hilo");
      const h = g.hilo!;
      if (h.turn !== playerId) throw new RoomError("今はあなたの番ではありません");
      if (h.stage !== "guess") throw new RoomError("今は選べません");
      if (msg.guess !== "high" && msg.guess !== "low") throw new RoomError("選び直してください");
      resolveHilo(h, msg.guess, ctx.rand);
      return s;
    }

    case "hiloNext": {
      const g = playing(s, "hilo");
      requireParticipant(g, playerId);
      const h = g.hilo!;
      if (h.stage !== "reveal") return s;
      if (hiloOver(h)) finishRound(s, ctx);
      else nextHiloTurn(h, ctx.now, ctx.rand);
      return s;
    }

    case "roundTimeUp": {
      const g = s.game;
      if (s.phase !== "playing" || !g) return s;
      if (g.sk) tickSk(g.sk, ctx.now, ctx.rand);
      if (g.ngword?.closeAt && ctx.now >= g.ngword.closeAt) finishRound(s, ctx);
      if (g.hilo && g.hilo.stage === "guess" && ctx.now >= g.hilo.endsAt) resolveHilo(g.hilo, null, ctx.rand);
      if (g.janken && g.janken.stage === "pick" && ctx.now >= g.janken.endsAt) resolveJanken(g.janken, ctx.rand);
      if (g.chicken && ctx.now >= g.chicken.startsAt + CHICKEN_END_MS) finishRound(s, ctx);
      if (g.relay && ctx.now >= g.relay.explodesAt) finishRound(s, ctx);
      if (g.tilt && g.tilt.stage === "play" && ctx.now >= g.tilt.endsAt) finishRound(s, ctx);
      if (g.numtouch && ctx.now >= g.numtouch.endsAt) finishRound(s, ctx);
      if (g.paint && paintOver(g.paint, ctx.now)) finishRound(s, ctx);
      if (g.daruma && ctx.now >= g.daruma.endsAt) finishRound(s, ctx);
      // Once an answer is on show, the game goes on by revealNext only.
      const answering = (q: { revealed: boolean; endsAt: number } | null | undefined) => !!q && !q.revealed && ctx.now >= q.endsAt;
      if (answering(g.maru)) closeMaruQuestion(g.maru!, g.participants);
      if (answering(g.kieta)) revealKieta(g.kieta!);
      if (g.ladder) tickLadder(g.ladder, ctx.now);
      if (answering(g.hikari)) closeHikari(g.hikari!, g.participants);
      if (answering(g.hoi)) revealHoi(g.hoi!, ctx.now, ctx.rand);
      if (answering(g.ato)) revealAto(g.ato!);
      if (answering(g.stroop)) revealStroop(g.stroop!);
      if (g.defuse && ctx.now >= g.defuse.endsAt) finishRound(s, ctx);
      if (g.mahjong) tickMahjong(g.mahjong, ctx.now);
      if (g.clap && settleClap(g.clap, s.players, ctx.now)) finishRound(s, ctx);
      if (g.echo) tickEcho(g.echo, g.participants, s.players, ctx.now);
      if (g.traitor) tickTraitor(g.traitor, ctx.now, ctx.rand);
      if (g.doubt && g.doubt.play && ctx.now >= g.doubt.windowEndsAt) {
        passDoubtWindow(g.doubt);
        if (g.doubt.over) finishRound(s, ctx);
      }
      if (g.daifugo && dropLateDaifugo(g.daifugo, ctx.now) && daifugoActive(g.daifugo).length <= 1) finishRound(s, ctx);
      if (g.stack && dropLateStack(g.stack, ctx.now)) finishRound(s, ctx);
      if (g.stackRace) {
        for (const { tower } of g.stackRace.towers) if (!stackRaceDone(g.stackRace)) dropLateStack(tower, ctx.now);
        if (stackRaceDone(g.stackRace)) finishRound(s, ctx);
      }
      if (g.memory) {
        const m = g.memory;
        if (m.stage === "show" && ctx.now >= m.hideAt) settleMemory(m, ctx.now);
        else if (m.stage === "pick" && ctx.now >= m.turnEndsAt) {
          m.flipped = [];
          m.turn++;
          m.turnEndsAt = ctx.now + MEMORY_TURN_MS;
        }
      }
      return s;
    }

    case "revealNext": {
      const g = s.game;
      if (s.phase !== "playing" || !g) return s; // a late press after the game ended
      requireParticipant(g, playerId);
      if (leaveReveal(g, ctx.now, ctx.rand)) finishRound(s, ctx);
      return s;
    }

    case "clapPractice": {
      if (s.phase !== "playing") return s;
      const g = playing(s, "clap");
      requireParticipant(g, playerId);
      const taps = Array.isArray(msg.taps) ? msg.taps.slice(0, 60).map(Number).filter(Number.isFinite) : [];
      clapPractice(g.clap!, playerId, taps, ctx.now);
      return s;
    }

    case "clapTap": {
      if (s.phase !== "playing") return s; // a late tap after the round ended
      const g = playing(s, "clap");
      requireParticipant(g, playerId);
      clapTap(g.clap!, playerId, msg.run, msg.ms);
      if (g.clap!.stage === "run" && settleClap(g.clap!, s.players, ctx.now)) finishRound(s, ctx);
      return s;
    }

    case "echoRhythm": {
      const e = playing(s, "echo").echo!;
      if (e.stage !== "make") return s;
      if (echoLeader(e) !== playerId) throw new RoomError("今はあなたの番ではありません");
      if (!echoRhythm(e, msg.taps, ctx.now)) throw new RoomError(`${ECHO_TAPS_MIN}回以上たたいてください`);
      return s;
    }

    case "echoCopy": {
      if (s.phase !== "playing") return s;
      const g = playing(s, "echo");
      requireParticipant(g, playerId);
      if (msg.round === g.echo!.index) echoCopy(g.echo!, playerId, msg.taps, g.participants);
      return s;
    }

    case "echoSkip": {
      const g = playing(s, "echo");
      requireParticipant(g, playerId);
      if (g.echo!.stage === "make") echoPreset(g.echo!, ctx.now, ctx.rand);
      return s;
    }

    case "echoNext": {
      const g = playing(s, "echo");
      requireParticipant(g, playerId);
      if (g.echo!.stage === "reveal" && !nextEcho(g.echo!)) finishRound(s, ctx);
      return s;
    }

    case "chickenStop": {
      const g = playing(s, "chicken");
      requireParticipant(g, playerId);
      const c = g.chicken!;
      if (ctx.now < c.startsAt) throw new RoomError("まだ始まっていません");
      if (c.stops[playerId] !== undefined) return s;
      if (ctx.now >= c.startsAt + CHICKEN_END_MS) {
        finishRound(s, ctx);
        return s;
      }
      c.stops[playerId] = ctx.now - c.startsAt;
      if (g.participants.every((id) => c.stops[id] !== undefined)) finishRound(s, ctx);
      return s;
    }

    case "kujiPick": {
      const g = playing(s, "kuji");
      requireParticipant(g, playerId);
      const k = g.kuji!;
      if (k.picks[playerId] !== undefined) throw new RoomError("もう引きました");
      const card = Math.round(Number(msg.card));
      if (!(card >= 0 && card < k.deck.length)) throw new RoomError("引き直してください");
      if (Object.values(k.picks).includes(card)) throw new RoomError("そのくじは先に引かれました");
      k.picks[playerId] = card;
      if (g.participants.every((id) => k.picks[id] !== undefined)) finishRound(s, ctx);
      return s;
    }

    case "jankenHand": {
      const g = playing(s, "janken");
      const j = g.janken!;
      if (!jankenPickers(j).includes(playerId)) throw new RoomError("もう抜けています");
      if (j.stage !== "pick") throw new RoomError("今は選べません");
      if (!HANDS.includes(msg.hand)) throw new RoomError("選び直してください");
      j.hands[playerId] = msg.hand;
      if (jankenPickers(j).every((id) => j.hands[id])) resolveJanken(j, ctx.rand);
      return s;
    }

    case "jankenNext": {
      const g = playing(s, "janken");
      requireParticipant(g, playerId);
      const j = g.janken!;
      if (j.stage !== "reveal") return s;
      if (jankenDone(j, g.oneLoss)) finishRound(s, ctx);
      else nextJankenRound(j, ctx.now);
      return s;
    }

    case "pokerSwap": {
      const g = playing(s, "poker");
      requireParticipant(g, playerId);
      const p = g.poker!;
      if (p.ready.includes(playerId)) throw new RoomError("もう勝負を選びました");
      if ((p.swaps[playerId] ?? 0) >= POKER_SWAPS) throw new RoomError(`交換は${POKER_SWAPS}回までです`);
      swapPoker(p, playerId, ctx.rand);
      return s;
    }

    case "pokerReady": {
      const g = playing(s, "poker");
      requireParticipant(g, playerId);
      const p = g.poker!;
      if (!p.ready.includes(playerId)) p.ready.push(playerId);
      if (g.participants.every((id) => p.ready.includes(id))) finishRound(s, ctx);
      return s;
    }

    case "pittariPick": {
      const g = playing(s, "pittari");
      const gr = pittariGroupOf(g.pittari!, playerId);
      if (!gr) throw new RoomError("このゲームには参加していません");
      if (gr.done || gr.revealed) throw new RoomError("今は選べません");
      const v = Math.round(Number(msg.value));
      if (!(v >= 1 && v <= PITTARI_MAX_PICK)) throw new RoomError(`1〜${PITTARI_MAX_PICK}から選んでください`);
      gr.picks[playerId] = v;
      return s;
    }

    case "pittariReveal": {
      const g = playing(s, "pittari");
      const p = g.pittari!;
      const gr = pittariGroupOf(p, playerId);
      if (!gr) throw new RoomError("このゲームには参加していません");
      if (gr.done || gr.revealed) return s;
      if (!gr.members.every((id) => gr.picks[id] !== undefined)) throw new RoomError("まだ選んでいない人がいます");
      revealPittari(gr);
      if (p.groups.every((x) => x.done)) finishRound(s, ctx);
      return s;
    }

    case "pittariRetry": {
      const g = playing(s, "pittari");
      const gr = pittariGroupOf(g.pittari!, playerId);
      if (!gr) throw new RoomError("このゲームには参加していません");
      if (gr.revealed && !gr.done) retryPittari(gr);
      return s;
    }

    case "pittariTalk": {
      const g = playing(s, "pittari");
      requireParticipant(g, playerId);
      const p = g.pittari!;
      if (!g.participants.includes(msg.target)) throw new RoomError("選び直してください");
      p.talkers = p.talkers.includes(msg.target) ? p.talkers.filter((id) => id !== msg.target) : [...p.talkers, msg.target];
      return s;
    }

    case "waraiLaugh": {
      const g = playing(s, "warai");
      requireParticipant(g, playerId);
      const w = g.warai!;
      if (!waraiListeners(w, g.participants).includes(msg.target)) throw new RoomError("選び直してください");
      w.laughs[msg.target] = Math.max(0, (w.laughs[msg.target] ?? 0) + (msg.delta === -1 ? -1 : 1));
      return s;
    }

    case "waraiNext": {
      const g = playing(s, "warai");
      requireParticipant(g, playerId);
      const w = g.warai!;
      w.index++;
      if (w.index >= w.order.length) finishRound(s, ctx);
      return s;
    }

    case "stealthPick": {
      const g = playing(s, "stealth");
      requireParticipant(g, playerId);
      const v = Math.round(Number(msg.value));
      if (!(v >= 1 && v <= STEALTH_MAX_PICK)) throw new RoomError(`1〜${STEALTH_MAX_PICK}から選んでください`);
      g.stealth!.picks[playerId] = v;
      if (g.participants.every((id) => g.stealth!.picks[id] !== undefined)) finishRound(s, ctx);
      return s;
    }

    case "chinchiroBet": {
      const g = playing(s, "chinchiro");
      requireParticipant(g, playerId);
      const c = g.chinchiro!;
      if (c.stage !== "bet") throw new RoomError("今は賭けられません");
      if (playerId === parentOf(c)) throw new RoomError("親は賭けません");
      const bet = Math.round(Number(msg.bet));
      if (!(bet >= BET_MIN && bet <= BET_MAX)) throw new RoomError(`賭け点は${BET_MIN}〜${BET_MAX}点です`);
      c.bets[playerId] = bet;
      if (childrenOf(c, g.participants).every((id) => c.bets[id] !== undefined)) c.stage = "children";
      return s;
    }

    case "chinchiroRoll": {
      const g = playing(s, "chinchiro");
      requireParticipant(g, playerId);
      const c = g.chinchiro!;
      const parent = parentOf(c);
      if (c.stage === "parent" && playerId === parent) {
        (c.rolls[parent] ??= []).push(rollDice(ctx.rand));
        afterParentRoll(c, g.participants);
        return s;
      }
      if (c.stage === "children" && playerId !== parent) {
        const mine = (c.rolls[playerId] ??= []);
        if (settled(mine)) throw new RoomError("もう振り終わりました");
        mine.push(rollDice(ctx.rand));
        afterChildRoll(c, g.participants);
        return s;
      }
      throw new RoomError("今はあなたが振る番ではありません");
    }

    case "chinchiroNext": {
      const g = playing(s, "chinchiro");
      requireParticipant(g, playerId);
      const c = g.chinchiro!;
      if (c.stage !== "settle") return s;
      if (!nextChinchiroRound(c)) finishRound(s, ctx);
      return s;
    }

    case "kingReroll": {
      const g = playing(s, "king");
      const k = g.king!;
      if (k.king !== playerId) throw new RoomError("命令を出せるのは王様だけです");
      if (k.command) throw new RoomError("もう命令を出しました");
      rerollKing(k, ctx.rand, s.seen?.king);
      return s;
    }

    case "kingAnnounce": {
      const g = playing(s, "king");
      const k = g.king!;
      if (k.king !== playerId) throw new RoomError("命令を出せるのは王様だけです");
      if (k.command) return s;
      const picks = msg.picks ?? [];
      if (!validKingPicks(k, picks)) throw new RoomError("指名する番号を選んでください");
      k.command = fillCommand(k.draft, picks);
      return s;
    }

    case "kingNext": {
      const g = playing(s, "king");
      requireParticipant(g, playerId);
      dealKing(g.king!, g.participants, ctx.rand, s.seen?.king);
      return s;
    }

    case "relayPass": {
      if (s.phase !== "playing") return s; // a late tap after the round ended
      const g = playing(s, "relay");
      const r = g.relay!;
      if (ctx.now >= r.explodesAt) {
        finishRound(s, ctx);
        return s;
      }
      if (r.holder !== playerId) throw new RoomError("爆弾を持っていません");
      passRelay(r);
      r.topic = r.passes % 4 === 0 ? KOKON_TOPICS[Math.floor(ctx.rand() * KOKON_TOPICS.length)] : r.topic;
      return s;
    }

    case "nyokkiResult": {
      const g = playing(s, "nyokki");
      requireParticipant(g, playerId);
      const losers = [...new Set((Array.isArray(msg.losers) ? msg.losers : []).filter((id) => g.participants.includes(id)))];
      if (losers.length === 0) throw new RoomError("負けた人を選んでください");
      g.nyokki!.losers = losers;
      finishRound(s, ctx);
      return s;
    }

    case "unuboreTopic": {
      const g = playing(s, "unubore");
      const u = g.unubore!;
      if (u.stage !== "topic") return s;
      if (u.chooser !== playerId) throw new RoomError("お題を選ぶのは指名された人です");
      const t = u.topicChoices[msg.index];
      if (!t) throw new RoomError("お題を選び直してください");
      u.topic = t;
      u.stage = "vote";
      return s;
    }

    case "unuboreSubmit": {
      const g = playing(s, "unubore");
      requireParticipant(g, playerId);
      const u = g.unubore!;
      if (u.stage !== "vote") throw new RoomError("今は投票できません");
      const ranks = Array.isArray(msg.ranks) ? msg.ranks : [];
      const ok =
        ranks.length === u.picks &&
        new Set(ranks).size === ranks.length &&
        ranks.every((id) => g.participants.includes(id) && id !== playerId);
      if (!ok) throw new RoomError(`自分以外から${u.picks}人を選んでください`);
      const guess = Math.round(Number(msg.guess));
      if (!(guess >= 1 && guess <= g.participants.length)) throw new RoomError("予想の順位を選んでください");
      u.votes[playerId] = ranks;
      u.guesses[playerId] = guess;
      if (g.participants.every((id) => u.votes[id])) rankUnubore(u, g.participants);
      return s;
    }

    case "unuboreReveal": {
      const g = playing(s, "unubore");
      requireParticipant(g, playerId);
      const u = g.unubore!;
      if (u.stage === "reveal" && u.revealed < g.participants.length) u.revealed++;
      return s;
    }

    case "approxAnswer": {
      const g = playing(s, "approx");
      requireParticipant(g, playerId);
      const a = g.approx!;
      if (a.revealed) return s;
      const v = Number(msg.value);
      if (!Number.isFinite(v) || v < 0 || v > 1e12) throw new RoomError("数字を入れ直してください");
      // チーム戦: the first answer is the team's, and anyone in it may change it until the other team has answered too.
      const side = a.teams ? a.teams[playerId] : playerId;
      a.answers[side] = v;
      if (a.teams) a.by = { ...a.by, [side]: playerId };
      if (approxSides(a, g.participants).every((id) => a.answers[id] !== undefined)) revealApprox(a, g.participants);
      return s;
    }

    case "approxNext": {
      const g = playing(s, "approx");
      requireParticipant(g, playerId);
      const a = g.approx!;
      if (!a.revealed) return s;
      if (a.index + 1 >= a.items.length) finishRound(s, ctx);
      else {
        a.index++;
        a.answers = {};
        a.by = {};
        a.revealed = false;
      }
      return s;
    }

    case "tiltReady":
    case "tiltGo": {
      const g = playing(s, "tilt");
      requireParticipant(g, playerId);
      const t = g.tilt!;
      if (t.stage !== "ready") return s;
      if (!t.ready.includes(playerId)) t.ready.push(playerId);
      if (msg.type === "tiltGo" || g.participants.every((id) => t.ready.includes(id))) startTiltPlay(t, ctx.now);
      return s;
    }

    case "tiltFall": {
      if (s.phase !== "playing") return s; // a late tap after the round ended
      const g = playing(s, "tilt");
      requireParticipant(g, playerId);
      const t = g.tilt!;
      if (t.stage !== "play" || ctx.now < t.startAt) return s;
      if (t.falls.some((f) => f.id === playerId)) return s;
      t.falls.push({ id: playerId, ms: Math.min(ctx.now, t.endsAt) - t.startAt });
      if (ctx.now >= t.endsAt || tiltOver(t, g.participants, g.oneLoss)) finishRound(s, ctx);
      return s;
    }

    case "stroopAnswer": {
      if (s.phase !== "playing") return s; // a late tap after the round ended
      const g = playing(s, "stroop");
      requireParticipant(g, playerId);
      const st = g.stroop!;
      if (st.revealed || ctx.now < st.showAt || st.answers[playerId]) return s;
      if (!st.q.choices.includes(msg.choice)) throw new RoomError("選び直してください");
      st.answers[playerId] = { choice: msg.choice, ms: ctx.now - st.showAt };
      if (g.participants.every((id) => st.answers[id])) revealStroop(st);
      return s;
    }

    case "kietaAnswer": {
      if (s.phase !== "playing") return s; // a late tap after the round ended
      const g = playing(s, "kieta");
      requireParticipant(g, playerId);
      const k = g.kieta!;
      if (k.revealed || ctx.now < k.askAt || k.answers[playerId]) return s;
      if (!k.q.choices.includes(msg.choice)) throw new RoomError("選び直してください");
      k.answers[playerId] = { choice: msg.choice, ms: ctx.now - k.askAt };
      if (g.participants.every((id) => k.answers[id])) revealKieta(k);
      return s;
    }

    case "ladderChange":
    case "ladderUndo": {
      if (s.phase !== "playing") return s;
      const g = playing(s, "ladder");
      requireParticipant(g, playerId);
      const l = g.ladder!;
      if (msg.index !== l.index) return s; // meant for the question before
      if (ctx.now >= l.endsAt) tickLadder(l, ctx.now);
      else if (msg.type === "ladderUndo") undoLadder(l, playerId, msg.from);
      else changeLadder(l, playerId, msg, ctx.now, (id) => s.players.find((p) => p.id === id)?.connected ?? false);
      if (ladderSettled(l)) revealLadder(l);
      return s;
    }

    case "hikariTap": {
      if (s.phase !== "playing") return s;
      const g = playing(s, "hikari");
      requireParticipant(g, playerId);
      const h = g.hikari!;
      if (msg.index !== h.index || h.revealed) return s; // meant for the round before
      tapHikari(h, playerId, msg.taps);
      if (hikariAlive(h, g.participants).every((id) => hikariDone(h, id))) closeHikari(h, g.participants);
      return s;
    }

    // Real rooms take a shorter way (see worker/index.ts); this one is for ひとりで試す.
    case "paintTap": {
      if (s.phase === "playing" && s.game?.paint) tapPaint(s.game.paint, playerId, msg.cell, msg.t, ctx.now);
      return s;
    }

    case "numtouchDone": {
      if (s.phase !== "playing") return s; // a late tap after the round ended
      const g = playing(s, "numtouch");
      requireParticipant(g, playerId);
      const n = g.numtouch!;
      if (n.teams || ctx.now < n.startAt || n.times[playerId] !== undefined) return s;
      if (ctx.now <= n.endsAt) {
        const misses = Number.isInteger(msg.misses) && msg.misses > 0 ? msg.misses : 0;
        n.misses[playerId] = misses;
        n.times[playerId] = ctx.now - n.startAt + misses * NUMTOUCH_MISS_MS;
      }
      if (ctx.now > n.endsAt || g.participants.every((id) => n.times[id] !== undefined)) finishRound(s, ctx);
      return s;
    }

    case "numtouchTap": {
      if (s.phase !== "playing") return s; // a late tap after the round ended
      const g = playing(s, "numtouch");
      requireParticipant(g, playerId);
      const n = g.numtouch!;
      const team = n.teams?.find((t) => t.members.includes(playerId));
      if (!team || ctx.now < n.startAt) return s;
      if (ctx.now <= n.endsAt) touchNumber(team, playerId, Number(msg.value), NUMTOUCH_COUNT, ctx.now);
      if (ctx.now > n.endsAt || team.doneAt !== null) finishRound(s, ctx);
      return s;
    }

    case "stackDrop": {
      if (s.phase !== "playing") return s;
      const g = playing(s, "stack");
      const st = g.stack ?? g.stackRace!.towers.find((t) => t.tower.order.includes(playerId))?.tower;
      if (!st) throw new RoomError("このゲームには参加していません");
      if (st.collapsed) return s;
      if (stackHolder(st) !== playerId) throw new RoomError("あなたの番ではありません");
      if (ctx.now < st.turnStartAt) return s;
      const x = Number(msg.x);
      if (!Number.isFinite(x)) throw new RoomError("もう一度タップしてください");
      const collapsed = dropStack(st, x, ctx.now);
      if (g.stackRace ? stackRaceDone(g.stackRace) : collapsed) finishRound(s, ctx);
      return s;
    }

    case "slotResult": {
      if (s.phase !== "playing") return s;
      const g = playing(s, "slot");
      requireParticipant(g, playerId);
      const sl = g.slot!;
      const reels = Array.isArray(msg.reels) ? msg.reels : [];
      if (reels.length !== 3 || !reels.every((r) => SLOT_SYMBOLS.includes(r))) throw new RoomError("もう一度回してください");
      const mine = (sl.spins[playerId] ??= []);
      if (mine.length >= SLOT_SPINS) return s;
      mine.push(reels);
      if (g.participants.every((id) => (sl.spins[id]?.length ?? 0) >= SLOT_SPINS)) finishRound(s, ctx);
      return s;
    }

    case "darumaProgress":
    case "darumaDone": {
      if (s.phase !== "playing") return s;
      const g = playing(s, "daruma");
      requireParticipant(g, playerId);
      const d = g.daruma!;
      if (ctx.now < d.startAt || d.finished[playerId] !== undefined) return s;
      if (msg.type === "darumaDone") {
        d.progress[playerId] = DARUMA_GOAL;
        d.finished[playerId] = Math.min(ctx.now, d.endsAt) - d.startAt;
      } else {
        d.progress[playerId] = Math.max(0, Math.min(DARUMA_GOAL - 0.01, Number(msg.progress) || 0));
        d.resets[playerId] = Math.max(0, Math.round(Number(msg.resets) || 0));
      }
      if (ctx.now >= d.endsAt || g.participants.every((id) => d.finished[id] !== undefined)) finishRound(s, ctx);
      return s;
    }

    case "atoAnswer": {
      if (s.phase !== "playing") return s;
      const g = playing(s, "ato");
      requireParticipant(g, playerId);
      const a = g.ato!;
      if (a.revealed || ctx.now < a.showAt || a.answers[playerId]) return s;
      if (!["rock", "scissors", "paper"].includes(msg.hand)) throw new RoomError("選び直してください");
      a.answers[playerId] = { hand: msg.hand, ms: ctx.now - a.showAt };
      if (g.participants.every((id) => a.answers[id])) revealAto(a);
      return s;
    }

    case "memoryFlip": {
      if (s.phase !== "playing") return s;
      const g = playing(s, "memory");
      const m = g.memory!;
      if (m.stage === "show") {
        if (ctx.now < m.hideAt) return s;
        settleMemory(m, ctx.now);
      }
      if (memoryTurn(m) !== playerId) throw new RoomError("あなたの番ではありません");
      const i = Math.round(Number(msg.index));
      if (!(i >= 0 && i < m.deck.length) || m.owner[i] !== undefined || m.flipped.includes(i)) return s;
      flipMemory(m, i, ctx.now);
      if (memoryDone(m)) finishRound(s, ctx);
      return s;
    }

    case "bingoMark": {
      if (s.phase !== "playing") return s;
      const g = playing(s, "bingo");
      requireParticipant(g, playerId);
      const b = g.bingo!;
      if (ctx.now < b.calledAt) return s;
      const n = b.cards[playerId]?.[Math.round(Number(msg.index))];
      if (!n) return s;
      if (!b.order.slice(0, b.called).includes(n)) throw new RoomError("その数字はまだ出ていません");
      markBingo(b, playerId, n);
      if (bingoOver(b, g.participants)) finishRound(s, ctx);
      else if (bingoWaiting(b, g.participants).length === 0) nextBingo(b, ctx.now);
      return s;
    }

    case "bingoNext": {
      if (s.phase !== "playing") return s;
      const g = playing(s, "bingo");
      requireParticipant(g, playerId);
      const b = g.bingo!;
      const waiting = bingoWaiting(b, g.participants).length;
      const since = ctx.now - b.calledAt;
      // Moves on when nobody holds the number, or when someone hasn't marked for a long while.
      if ((waiting === 0 && since >= BINGO_EMPTY_MS - 300) || since >= BINGO_SKIP_MS) nextBingo(b, ctx.now);
      return s;
    }

    case "maruAnswer": {
      if (s.phase !== "playing") return s;
      const g = playing(s, "maru");
      requireParticipant(g, playerId);
      const m = g.maru!;
      if (m.revealed || ctx.now >= m.endsAt || m.out[playerId] !== undefined) return s;
      m.answers[playerId] = !!msg.value;
      return s;
    }

    case "sugoRoll": {
      const g = playing(s, "sugo");
      const su = g.sugo!;
      if (su.stage !== "roll") return s;
      if (sugoTurn(su) !== playerId) throw new RoomError("あなたの番ではありません");
      rollSugo(su, ctx.rand);
      return s;
    }

    case "sugoDone": {
      const g = playing(s, "sugo");
      requireParticipant(g, playerId);
      const su = g.sugo!;
      if (su.stage !== "task") return s;
      if (sugoOver(su)) finishRound(s, ctx);
      else nextSugo(su);
      return s;
    }

    case "umigamePick": {
      const g = playing(s, "umigame");
      const u = g.umigame!;
      if (msg.step !== u.step) return s; // a double tap, or someone already moved things along
      if (umigameTurn(u) !== playerId) throw new RoomError("あなたの番ではありません");
      if (!pickTurtle(u, msg.turtle)) throw new RoomError("そのカメは選べません");
      return s;
    }

    case "umigameRoll":
    case "umigameStop": {
      const g = playing(s, "umigame");
      const u = g.umigame!;
      if (msg.step !== u.step || !u.active) return s;
      if (umigameActor(u) !== playerId) throw new RoomError("今はあなたが決める番ではありません");
      if (msg.type === "umigameRoll") rollUmigame(u, ctx.rand);
      else if (u.dice.length === 0) throw new RoomError("先にサイコロを振ってください");
      else moveUmigame(u);
      return s;
    }

    case "umigameAuto": {
      const g = playing(s, "umigame");
      requireParticipant(g, playerId);
      const u = g.umigame!;
      if (msg.step !== u.step || umigameOver(u)) return s;
      autoUmigame(u, ctx.rand);
      return s;
    }

    case "umigameFinish": {
      if (s.phase !== "playing") return s; // someone else tapped it first
      const g = playing(s, "umigame");
      requireParticipant(g, playerId);
      if (!umigameOver(g.umigame!)) throw new RoomError("まだレースの途中です");
      finishRound(s, ctx);
      return s;
    }

    case "traitorNext":
    case "traitorSwap": {
      const g = playing(s, "traitor");
      requireParticipant(g, playerId);
      if (msg.type === "traitorNext") nextTraitor(g.traitor!, ctx.now, ctx.rand, s.seen);
      else swapMission(g.traitor!, ctx.rand);
      if (g.traitor!.stage === "done") finishRound(s, ctx); // enough missions succeeded: no vote
      return s;
    }

    case "traitorAct": {
      const g = playing(s, "traitor");
      requireParticipant(g, playerId);
      actTraitor(g.traitor!, playerId, msg.step, msg.act, ctx.now, ctx.rand);
      if (g.traitor!.stage === "done") finishRound(s, ctx);
      return s;
    }

    case "defuseKey": {
      if (s.phase !== "playing") return s;
      const g = playing(s, "defuse");
      requireParticipant(g, playerId);
      const bomb = defuseBombOf(g.defuse!, playerId);
      if (bomb) pressDefuse(bomb, playerId, String(msg.key ?? ""));
      return s;
    }

    case "defuseGuess": {
      if (s.phase !== "playing") return s;
      const g = playing(s, "defuse");
      requireParticipant(g, playerId);
      const bomb = defuseBombOf(g.defuse!, playerId);
      if (bomb && guessDefuse(bomb, playerId, String(msg.code ?? ""))) finishRound(s, ctx);
      return s;
    }

    case "sk": {
      const g = s.game;
      if (s.phase !== "playing" || !g?.sk) return s;
      requireParticipant(g, playerId);
      actSk(g.sk, playerId, g.participants, msg.seq, msg.act, ctx.now, ctx.rand);
      return s;
    }

    case "hoiAnswer": {
      if (s.phase !== "playing") return s;
      const g = playing(s, "hoi");
      requireParticipant(g, playerId);
      const h = g.hoi!;
      if (h.revealed) return s;
      if (!HOI_DIRS.includes(msg.dir)) throw new RoomError("方向を選び直してください");
      h.answers[playerId] = msg.dir;
      if (h.order.every((id) => h.answers[id])) revealHoi(h, ctx.now, ctx.rand);
      return s;
    }

    case "babaAim":
    case "babaDraw": {
      if (s.phase !== "playing") return s;
      const g = playing(s, "baba");
      const b = g.baba!;
      if (b.turn !== playerId || babaActive(b).length <= 1) throw new RoomError("あなたの番ではありません");
      if (ctx.now < b.showUntil) throw new RoomError("少し待ってから引いてください");
      if (msg.index === null) {
        b.aim = null;
        return s;
      }
      const target = babaTarget(b);
      const i = Math.round(Number(msg.index));
      if (!(i >= 0 && i < b.hands[target].length)) throw new RoomError("カードを選び直してください");
      if (msg.type === "babaAim") {
        b.aim = i;
        return s;
      }
      // Drawing takes two steps, so the other player sees which card is wanted.
      if (b.aim !== i) throw new RoomError("カードを選び直してください");
      drawBaba(b, i, ctx.now, ctx.rand);
      return s;
    }

    // Sent by the phones once the last draw has been shown.
    case "babaEnd": {
      if (s.phase !== "playing" || !s.game?.baba) return s;
      const b = s.game.baba;
      if (babaActive(b).length <= 1 && ctx.now >= b.showUntil) finishRound(s, ctx);
      return s;
    }

    case "babaShuffle": {
      const g = playing(s, "baba");
      const b = g.baba!;
      if (babaLocked(b, playerId)) throw new RoomError("カードを選ばれている間は並べ替えできません");
      if (!b.hands[playerId]) return s;
      b.hands[playerId] = shuffle(b.hands[playerId], ctx.rand);
      return s;
    }

    case "babaSwap": {
      const g = playing(s, "baba");
      const b = g.baba!;
      if (babaLocked(b, playerId)) throw new RoomError("カードを選ばれている間は並べ替えできません");
      const hand = b.hands[playerId] ?? [];
      const i = hand.indexOf(msg.a);
      const j = hand.indexOf(msg.b);
      if (i < 0 || j < 0 || i === j) return s;
      [hand[i], hand[j]] = [hand[j], hand[i]];
      return s;
    }

    case "nanaPlay":
    case "nanaPass": {
      if (s.phase !== "playing") return s;
      const g = playing(s, "nana");
      const n = g.nana!;
      if (n.turn !== playerId) throw new RoomError("あなたの番ではありません");
      if (msg.type === "nanaPlay") {
        if (!n.hands[playerId].includes(msg.card) || !nanaPlayable(n.board, msg.card)) throw new RoomError("そのカードは出せません");
        playNana(n, playerId, msg.card);
      } else passNana(n, playerId);
      if (nanaOver(n, g.oneLoss)) finishRound(s, ctx);
      return s;
    }

    case "doubtPlay": {
      if (s.phase !== "playing") return s;
      const g = playing(s, "doubt");
      const d = g.doubt!;
      if (d.play && ctx.now >= d.windowEndsAt) {
        passDoubtWindow(d);
        if (d.over) {
          finishRound(s, ctx);
          return s;
        }
      }
      if (d.play) throw new RoomError("ダウトの受付中です");
      if (d.over || d.showing) throw new RoomError("ダウトの結果を発表中です");
      if (doubtTurn(d) !== playerId) throw new RoomError("あなたの番ではありません");
      const cards = Array.isArray(msg.cards) ? [...new Set(msg.cards)] : [];
      if (cards.length < 1 || cards.length > 4 || !cards.every((c) => d.hands[playerId].includes(c))) throw new RoomError("1〜4枚選んでください");
      playDoubt(d, playerId, cards, ctx.now);
      return s;
    }

    case "doubtCall": {
      if (s.phase !== "playing") return s;
      const g = playing(s, "doubt");
      requireParticipant(g, playerId);
      const d = g.doubt!;
      if (!d.play || ctx.now >= d.windowEndsAt || d.play.id === playerId) return s;
      callDoubt(d, playerId, ctx.now);
      return s;
    }

    case "doubtPass": {
      if (s.phase !== "playing") return s;
      const g = playing(s, "doubt");
      requireParticipant(g, playerId);
      const d = g.doubt!;
      if (!d.play || d.play.id === playerId || d.passed.includes(playerId)) return s;
      d.passed.push(playerId);
      if (d.passed.length < d.order.length - 1) return s;
      passDoubtWindow(d);
      if (d.over) finishRound(s, ctx);
      return s;
    }

    case "daifugoPlay":
    case "daifugoPass":
    case "daifugoStep": {
      if (s.phase !== "playing") return s;
      const g = playing(s, "daifugo");
      const f = g.daifugo!;
      if (f.turn !== playerId) throw new RoomError("あなたの番ではありません");
      if (msg.type === "daifugoStep") {
        const list = <T,>(v: T[] | undefined) => (Array.isArray(v) ? v : []);
        if (!f.step) return s; // time ran out just before the tap
        if (!stepDaifugo(f, { cards: list(msg.cards), ranks: list(msg.ranks) }, ctx.now)) throw new RoomError("それは選べません");
      } else if (f.step) {
        throw new RoomError("先にカードの効果を決めてください");
      } else if (msg.type === "daifugoPlay") {
        const cards = Array.isArray(msg.cards) ? [...new Set(msg.cards)] : [];
        if (!cards.every((c) => f.hands[playerId].includes(c)) || !canPlayDaifugo(f, cards)) throw new RoomError("そのカードは出せません");
        playDaifugo(f, playerId, cards, ctx.now);
      } else {
        if (!f.field) throw new RoomError("場が空のときはパスできません");
        passDaifugo(f, playerId, ctx.now);
      }
      if (daifugoActive(f).length <= 1) finishRound(s, ctx);
      return s;
    }

    case "mahjongDiscard":
    case "mahjongWin":
    case "mahjongClaim": {
      if (s.phase !== "playing") return s;
      const m = playing(s, "mahjong").mahjong!;
      const hand = handOf(m, playerId);
      if (hand < 0) throw new RoomError("このゲームには参加していません");
      if (msg.seq !== m.seq) return s; // a teammate, or the time limit, got there first
      if (msg.type === "mahjongClaim") {
        if (!claimMahjong(m, hand, msg.take === true, ctx.now)) throw new RoomError("この牌では上がれません");
        return s;
      }
      if (m.turn !== hand) throw new RoomError("あなたの番ではありません");
      if (msg.type === "mahjongWin") {
        if (!winOnDraw(m)) throw new RoomError("まだ上がれません");
      } else if (!discardMahjong(m, msg.tile, msg.riichi === true, ctx.now)) throw new RoomError("その牌は捨てられません");
      return s;
    }

    case "mahjongNext": {
      if (s.phase !== "playing") return s;
      const g = playing(s, "mahjong");
      requireParticipant(g, playerId);
      if (g.mahjong!.stage !== "end") return s;
      if (!nextMahjong(g.mahjong!, ctx.now, ctx.rand)) finishRound(s, ctx);
      return s;
    }

    case "bananaNext": {
      const g = playing(s, "banana");
      requireParticipant(g, playerId);
      const b = g.banana!;
      b.word = pickBananaWord(b.word, ctx.rand, s.seen?.banana);
      b.round++;
      return s;
    }

    case "bananaResult": {
      const g = playing(s, "banana");
      requireParticipant(g, playerId);
      const losers = [...new Set((Array.isArray(msg.losers) ? msg.losers : []).filter((id) => g.participants.includes(id)))];
      if (losers.length === 0) throw new RoomError("負けた人を選んでください");
      g.banana!.losers = losers;
      finishRound(s, ctx);
      return s;
    }

    case "numberTopic": {
      const g = playing(s, "number");
      requireParticipant(g, playerId);
      if (!pickNumberTopic(g.number!, Math.round(Number(msg.index)), ctx.now)) throw new RoomError("もうお題は決まっています");
      return s;
    }

    case "replaySame": {
      findPlayer(s, playerId);
      if (s.phase !== "result" || !s.game) throw new RoomError("結果画面ではありません");
      const spec = specOf(s.game);
      benchOffline(s);
      const before = [...s.game.participants].sort().join(",");
      const now = [...joinedPlayers(s)].sort().join(",");
      if (before === now) {
        startGame(s, buildGame(spec), joinedPlayers(s), ctx);
      } else {
        // Someone joined or left: confirm who plays first.
        s.pendingGame = spec;
        s.phase = "entry";
      }
      return s;
    }

    case "quickGame": {
      findPlayer(s, playerId);
      if (s.phase !== "result") throw new RoomError("結果画面ではありません");
      if (!Object.hasOwn(MIN_PLAYERS_BY_GAME, msg.game)) throw new RoomError("不明なゲームです");
      benchOffline(s);
      askReady(s, buildGame(quickSpec(msg.game, joinedPlayers(s).length)));
      return s;
    }

    case "abortGame": {
      findPlayer(s, playerId);
      if (s.phase !== "playing") throw new RoomError("ゲーム中ではありません");
      s.game = null;
      s.pendingGame = null;
      benchOffline(s);
      s.phase = "entry";
      return s;
    }

    case "skipOffline": {
      findPlayer(s, playerId);
      const ids = stalledBy(s);
      if (ids.length > 0) playForOffline(s, ids, ctx); // empty: they came back, or someone else tapped it first
      return s;
    }

    case "closeRound": {
      findPlayer(s, playerId);
      const g = s.game;
      if (s.phase !== "playing" || !g) throw new RoomError("ゲーム中ではありません");
      requireParticipant(g, playerId);
      if (g.traitor) return s; // every mission has its own time limit
      if (g.bomb) {
        // Open a tile for whoever's turn it is (for example, a phone that went offline).
        const b = g.bomb;
        const free = Array.from({ length: b.config.tiles }, (_, i) => i).filter((i) => !b.opened.some((o) => o.tile === i));
        b.opened.push({ tile: free[Math.floor(ctx.rand() * free.length)], playerId: bombTurn(b) });
        if (bombExploded(b)) finishRound(s, ctx);
        return s;
      }
      if (g.wordwolf) {
        const w = g.wordwolf;
        if (w.stage === "talk") w.stage = "vote";
        else if (w.stage === "vote") closeWolfVote(s, ctx);
        else finishRound(s, ctx);
        return s;
      }
      if (g.number?.stage === "pick") {
        pickNumberTopic(g.number, 0, ctx.now);
        return s;
      }
      if (g.number?.stage === "talk") {
        g.number.stage = "arrange";
        return s;
      }
      if (g.hitokoto) {
        const h = g.hitokoto;
        if (h.revealed) return s;
        // Without a single choice there was nothing to guess: the turn is passed over.
        if (Object.keys(h.votes).length > 0) revealHitokoto(h);
        else if (!nextHitokoto(h)) finishRound(s, ctx);
        return s;
      }
      if (g.dotchi) {
        const d = g.dotchi;
        if (d.revealed) return s;
        // Without the star's answer there is nothing to reveal: the turn is passed over.
        if (d.picks[dotchiStar(d)] !== undefined) revealDotchi(d);
        else if (!nextDotchi(d)) finishRound(s, ctx);
        return s;
      }
      if (g.dareno) {
        const d = g.dareno;
        if (d.revealed) return s;
        if (d.stage === "guess") revealDareno(d);
        else if (d.editing.some((id) => findPlayer(s, id).connected)) throw new RoomError("答えを書き直している人がいます");
        else closeDareno(s, ctx);
        return s;
      }
      if (g.kokon) g.kokon.loser = kokonTurn(g.kokon);
      if (g.liar && g.liar.stage !== "reveal") {
        if (g.liar.stage === "write") startLiarVote(s, ctx);
        else revealLiar(g);
        return s;
      }
      if (g.tel) {
        // Skip whoever is up (for example, a phone that went offline).
        const t = g.tel;
        const who = telCurrent(t);
        if (who) t.steps.push({ playerId: who, kind: telKind(t), image: null, word: null });
        t.turnStartedAt = ctx.now;
        if (!telCurrent(t)) finishRound(s, ctx);
        return s;
      }
      if (g.chinchiro && g.chinchiro.stage !== "settle") {
        // Move things along for phones that went quiet: bet 1, roll for them.
        const c = g.chinchiro;
        const kids = childrenOf(c, g.participants);
        if (c.stage === "bet") {
          for (const id of kids) c.bets[id] ??= BET_MIN;
          c.stage = "children";
        } else if (c.stage === "parent") {
          const r = (c.rolls[parentOf(c)] ??= []);
          while (!settled(r)) r.push(rollDice(ctx.rand));
          afterParentRoll(c, g.participants);
        } else {
          for (const id of kids) {
            const r = (c.rolls[id] ??= []);
            while (!settled(r)) r.push(rollDice(ctx.rand));
          }
          afterChildRoll(c, g.participants);
        }
        return s;
      }
      if (g.chinchiro) {
        if (!nextChinchiroRound(g.chinchiro)) finishRound(s, ctx);
        return s;
      }
      if (g.hilo?.stage === "guess") {
        resolveHilo(g.hilo, null, ctx.rand);
        return s;
      }
      if (g.janken?.stage === "pick") {
        resolveJanken(g.janken, ctx.rand);
        return s;
      }
      if (g.kuji) {
        // Open everyone's card (for example, a phone that went offline).
        // Give everyone who hasn't drawn a remaining card.
        const k = g.kuji;
        for (const id of g.participants) {
          if (k.picks[id] !== undefined) continue;
          const free = k.deck.map((_, i) => i).filter((i) => !Object.values(k.picks).includes(i));
          k.picks[id] = free[0];
        }
        finishRound(s, ctx);
        return s;
      }
      if (g.unubore && g.unubore.stage === "vote" && Object.keys(g.unubore.votes).length > 0) {
        rankUnubore(g.unubore, g.participants);
        return s;
      }
      if (g.approx && !g.approx.revealed) {
        revealApprox(g.approx, g.participants);
        return s;
      }
      if (g.ladder && !g.ladder.revealed) {
        revealLadder(g.ladder);
        return s;
      }
      if (g.ladder || g.hilo || g.janken || g.poker || g.chicken || g.pittari || g.warai || g.stealth || g.king || g.relay || g.nyokki || g.unubore || g.approx || g.tilt || g.banana || g.stroop || g.numtouch || g.stack || g.stackRace || g.slot || g.daruma || g.ato || g.memory || g.bingo || g.maru || g.kieta || g.hikari || g.sugo || g.defuse || g.hoi || g.baba || g.nana || g.doubt || g.daifugo || g.sk || g.mahjong) {
        finishRound(s, ctx);
        return s;
      }
      if (g.survey || g.number || g.kokon || g.gesture || g.katakana || g.quiz || g.match || g.mash || g.liar || g.yamanote || g.yubi || g.roulette) {
        finishRound(s, ctx);
        return s;
      }
      if (g.shiritori) {
        if (ctx.now >= g.shiritori.endsAt) {
          finishRound(s, ctx);
          return s;
        }
        // Skip whoever is drawing now (for example, a phone that went offline). The other team keeps drawing.
        const chain = stuckChain(g.shiritori, s.players);
        const drawer = chain && currentDrawer(chain);
        if (drawer) {
          chain.turns.push({ playerId: drawer, image: null, word: null, missed: true });
          chain.turnStartedAt = ctx.now;
        }
        return s;
      }
      finishRound(s, ctx);
      return s;
    }

    case "reroll": {
      const pen = myPenalty(s, playerId, ctx.now);
      if (pen.rerolled) throw new RoomError("引き直しは1回だけです");
      if (pen.kind !== "random") throw new RoomError("ランダムの罰ゲームだけ変更できます");
      const losers = s.game?.result?.penalties.length ?? 0;
      const others = otherPenalties(s.settings, pen.text, losers);
      if (!others.length) throw new RoomError("この部屋で使う罰ゲームは、ほかにありません");
      pen.text = penaltyText(pickPenalty(others, [], ctx.rand), losers || 1);
      delete pen.timerAt;
      pen.rerolled = true;
      return s;
    }

    case "penaltyTimer": {
      findPlayer(s, playerId);
      // On a result, or the one the roulette has just given.
      const last = s.phase === "playing" ? s.game?.roulette?.spins.at(-1) : undefined;
      const pen = s.phase === "result" ? s.game?.result?.penalties.find((p) => p.playerId === msg.playerId) : last && ctx.now >= last.revealAt ? last.penalty : undefined;
      if (!pen || pen.playerId !== msg.playerId || penaltySeconds(pen) === null) return s; // it has been changed for another one
      if (pen.timerAt !== undefined && ctx.now < penaltyEndsAt(pen)) return s; // someone else pressed first
      pen.timerAt = ctx.now + PENALTY_LEAD_MS;
      return s;
    }

    case "penaltyCount": {
      findPlayer(s, playerId);
      if (s.phase !== "ready" || !s.pendingGame) return s; // a late tap after the game started
      if (PENALTY_COUNT_CHOICES.includes(msg.count)) s.settings.penaltyCounts = { ...s.settings.penaltyCounts, [s.pendingGame.game]: msg.count };
      return s;
    }

    case "oneLoss": {
      findPlayer(s, playerId);
      if (s.phase !== "ready" || !s.pendingGame) return s; // a late tap after the game started
      if (typeof msg.on === "boolean" && canChooseOneLoss(s.pendingGame)) s.settings.oneLoss = { ...s.settings.oneLoss, [s.pendingGame.game]: msg.on };
      return s;
    }

    case "drawMethod": {
      const draw = openDraw(s, playerId);
      if (draw.method || !DRAW_METHODS.includes(msg.method)) return s; // someone else chose first
      startDraw(draw, msg.method, ctx.now, ctx.rand);
      settleDraw(s, ctx);
      return s;
    }

    case "drawTicket": {
      const draw = openDraw(s, playerId);
      if (!draw.tickets || !drawWaiting(draw).includes(playerId)) return s;
      const card = Math.round(Number(msg.card));
      if (!(card >= 0 && card < draw.from.length)) throw new RoomError("引き直してください");
      if (Object.values(draw.tickets.picks).includes(card)) throw new RoomError("そのくじは先に引かれました");
      takeTicket(draw, playerId, card, ctx.now);
      settleDraw(s, ctx);
      return s;
    }

    case "drawHand": {
      const draw = openDraw(s, playerId);
      // A second tap may arrive when the next round has already begun.
      if (!draw.janken || msg.round !== draw.janken.round || !drawWaiting(draw).includes(playerId)) return s;
      if (!HANDS.includes(msg.hand)) throw new RoomError("手を選んでください");
      showHand(draw, playerId, msg.hand, ctx.now, ctx.rand);
      settleDraw(s, ctx);
      return s;
    }

    case "drawRest": {
      const draw = openDraw(s, playerId);
      if (drawWaiting(draw).length === 0) return s;
      drawForRest(draw, ctx.now, ctx.rand);
      settleDraw(s, ctx);
      return s;
    }

    case "penaltyDrink": {
      const pen = myPenalty(s, playerId, ctx.now);
      if (!s.settings.drinkMode) throw new RoomError("この部屋は「飲みなし」です");
      pen.text = DRINK_PENALTY;
      pen.kind = "drink";
      delete pen.timerAt;
      return s;
    }

    case "penaltyCustom": {
      const pen = myPenalty(s, playerId, ctx.now);
      const text = cleanPenalty(msg.text);
      if (!text) throw new RoomError("罰ゲームの内容を入力してください");
      pen.text = text;
      pen.kind = "custom";
      delete pen.timerAt;
      return s;
    }

    case "toLobby": {
      findPlayer(s, playerId);
      if (s.phase === "playing") throw new RoomError("ゲーム中は戻れません。先に「締め切る」を押してください");
      s.phase = "lobby";
      s.pendingGame = null;
      s.ready = null;
      return s;
    }
  }
  throw new RoomError("不明な操作です");
}

/** Fewest cards wins and most cards loses (nobody loses on a full tie). Stopped halfway, nobody wins. */
function doubtJudge(d: NonNullable<Game["doubt"]>, players: string[]) {
  const left = (id: string) => d.hands[id]?.length ?? 0;
  const counts = players.map(left);
  const max = Math.max(...counts);
  const min = Math.min(...counts);
  return {
    winners: d.over ? players.filter((id) => left(id) === min) : [],
    losers: d.over && max === min ? [] : players.filter((id) => left(id) === max),
  };
}

/** The chart, while the 席替え screen is open. */
function seating(s: RoomState, playerId: string): Seats {
  findPlayer(s, playerId);
  if (s.phase !== "seating" || !s.seats) throw new RoomError("席替えの画面ではありません");
  return s.seats;
}

function playing(s: RoomState, type: Game["type"]): Game {
  const g = s.game;
  if (s.phase !== "playing" || !g || g.type !== type) throw new RoomError("ゲーム中ではありません");
  return g;
}

function requireParticipant(g: Game, playerId: string) {
  if (!g.participants.includes(playerId)) throw new RoomError("このゲームには参加していません");
}

/** Plays for people whose phones are offline, or goes on without them, so the others can continue. */
function playForOffline(s: RoomState, ids: string[], ctx: Context) {
  const g = s.game!;
  const [id] = ids;
  if (g.baba) {
    if (ctx.now < g.baba.showUntil) throw new RoomError("少し待ってから押してください");
    drawBaba(g.baba, Math.floor(ctx.rand() * g.baba.hands[babaTarget(g.baba)].length), ctx.now, ctx.rand);
    return; // the phones end the game once the last draw has been shown
  }
  if (g.nana) {
    passNana(g.nana, id);
    if (nanaOver(g.nana, g.oneLoss)) finishRound(s, ctx);
    return;
  }
  if (g.doubt) {
    const hand = g.doubt.hands[id];
    playDoubt(g.doubt, id, [hand[Math.floor(ctx.rand() * hand.length)]], ctx.now);
    return;
  }
  if (g.daifugo) {
    forceDaifugo(g.daifugo, ctx.now);
    if (daifugoActive(g.daifugo).length <= 1) finishRound(s, ctx);
    return;
  }
  if (g.mahjong) return skipMahjong(g.mahjong, ids, ctx.now);
  if (g.sugo) {
    // Rolled for them, without the square's task, so they still move towards the goal.
    rollSugo(g.sugo, ctx.rand);
    if (sugoOver(g.sugo)) finishRound(s, ctx);
    else nextSugo(g.sugo);
    return;
  }
  if (g.king) return dealKing(g.king, g.participants, ctx.rand, s.seen?.king);
  if (g.hitokoto) {
    if (!ids.includes(hitokotoActor(g.hitokoto))) revealHitokoto(g.hitokoto);
    else if (!nextHitokoto(g.hitokoto)) finishRound(s, ctx);
    return;
  }
  if (g.dotchi) {
    if (g.dotchi.picks[dotchiStar(g.dotchi)] !== undefined) revealDotchi(g.dotchi);
    else if (!nextDotchi(g.dotchi)) finishRound(s, ctx);
    return;
  }
  if (g.dareno) {
    if (g.dareno.stage === "write") closeDareno(s, ctx);
    else revealDareno(g.dareno);
    return;
  }
  if (g.traitor) {
    skipTraitor(g.traitor, ids);
    if (g.traitor.stage === "done") finishRound(s, ctx);
    return;
  }
  if (g.unubore) {
    g.unubore.topic = g.unubore.topicChoices[0];
    g.unubore.stage = "vote";
    return;
  }
  if (g.numtouch) {
    const online = (p: string) => findPlayer(s, p).connected;
    for (const t of g.numtouch.teams ?? []) {
      const away = numberHolder(t);
      if (!away || !ids.includes(away)) continue;
      const here = t.members.filter(online);
      if (here.length > 0) passNumbersOn(t, away, here);
      else touchNumber(t, away, t.next, NUMTOUCH_COUNT, Math.max(ctx.now, t.lockedUntil));
      if (t.doneAt !== null) return finishRound(s, ctx);
    }
    return;
  }
  if (g.echo) return echoPreset(g.echo, ctx.now, ctx.rand);
  if (g.kuji) {
    const k = g.kuji;
    for (const p of ids) k.picks[p] = k.deck.findIndex((_, i) => !Object.values(k.picks).includes(i));
    return finishRound(s, ctx);
  }
  if (g.pittari) {
    for (const p of ids) pittariGroupOf(g.pittari, p)!.picks[p] = PITTARI_OFFLINE_PICK;
    return;
  }
  if (g.chinchiro) {
    const c = g.chinchiro;
    if (c.stage === "bet") {
      for (const p of ids) c.bets[p] = BET_MIN;
      c.stage = "children";
      return;
    }
    for (const p of ids) {
      const r = (c.rolls[p] ??= []);
      while (!settled(r)) r.push(rollDice(ctx.rand));
    }
    if (c.stage === "parent") afterParentRoll(c, g.participants);
    else afterChildRoll(c, g.participants);
    return;
  }
  // スロット勝負, インディアンポーカー, ステルス数字: they sit this one out, so it isn't counted as a loss.
  g.participants = g.participants.filter((p) => !ids.includes(p));
  finishRound(s, ctx);
}

function closeWolfVote(s: RoomState, ctx: Context) {
  const w = s.game!.wordwolf!;
  w.votedOut = tallyWolf(w.votes);
  if (w.votedOut && w.wolves.includes(w.votedOut)) {
    w.stage = "guess"; // the caught wolf gets one chance to guess the citizens' word
    return;
  }
  w.stage = "done";
  finishRound(s, ctx);
}

/** The answers so far come up. When nobody has answered, the topic is passed over. */
function closeDareno(s: RoomState, ctx: Context) {
  const d = s.game!.dareno!;
  if (!openDareno(d, ctx.rand) && !nextDareno(d)) finishRound(s, ctx);
}

/** Who is rewriting right now. A phone that went offline mid-edit does not hold up the round. */
function matchEditors(s: RoomState, g: Game): string[] {
  return (g.match!.editing ?? []).filter((id) => findPlayer(s, id).connected);
}

function revealMatchIfDone(s: RoomState, g: Game) {
  if (g.participants.every((id) => g.match!.answers[id]) && matchEditors(s, g).length === 0) revealMatch(g);
}

function revealMatch(g: Game) {
  const m = g.match!;
  m.editing = [];
  m.revealed = true;
  scoreMatchRound(m);
  m.history.push({ topic: m.topics[m.index], answers: { ...m.answers } });
}

function startLiarVote(s: RoomState, ctx: Context) {
  const l = s.game!.liar!;
  l.order = l.order.filter((id) => l.entries[id]);
  if (l.order.length === 0) {
    finishRound(s, ctx);
    return;
  }
  l.stage = "vote";
  l.index = 0;
  l.votes = {};
}

function revealLiar(g: Game) {
  const l = g.liar!;
  l.stage = "reveal";
  scoreLiarRound(l);
}

function advanceLiar(s: RoomState, ctx: Context) {
  const l = s.game!.liar!;
  if (l.stage === "write") return startLiarVote(s, ctx);
  if (l.stage === "vote") return revealLiar(s.game!);
  if (l.index + 1 >= l.order.length) return finishRound(s, ctx);
  l.index++;
  l.votes = {};
  l.stage = "vote";
}

function revealQuiz(g: Game) {
  const q = g.quiz!;
  q.revealed = true;
  scoreQuestion(q);
  (q.history ??= []).push(q.answers); // rooms saved before the review existed have no history
}

function revealSurvey(g: Game) {
  const v = g.survey!;
  v.revealed = true;
  v.history.push({ question: v.questions[v.index], counts: countVotes(v.votes) });
}

/** Players who chose to play in the current participation check. */
/** Players whose phone is not connected (went home, battery died) sit the next game out; they can tap 参加する again. */
function benchOffline(s: RoomState) {
  for (const p of s.players) if (!p.connected) s.entries[p.id] = "watch";
}

export function joinedPlayers(s: RoomState): string[] {
  return s.players.filter((p) => s.entries[p.id] !== "watch").map((p) => p.id);
}

/** The game with its settings, as it was chosen. */
export function specOf(g: Game): GameSpec {
  if (g.shiritori) return { game: "shiritori", config: g.shiritori.config };
  if (g.bomb) return { game: "bomb", config: g.bomb.config };
  if (g.wordwolf) return { game: "wordwolf", config: g.wordwolf.config };
  if (g.ngword) return { game: "ngword", config: g.ngword.config };
  if (g.survey) return { game: "survey", config: g.survey.config };
  if (g.number) return { game: "number", config: g.number.config };
  if (g.kokon) return { game: "kokon", config: g.kokon.config };
  if (g.gesture) return { game: "gesture", config: g.gesture.config };
  if (g.katakana) return { game: "katakana", config: g.katakana.config };
  if (g.hitokoto) return { game: "hitokoto", config: g.hitokoto.config };
  if (g.dotchi) return { game: "dotchi", config: g.dotchi.config };
  if (g.dareno) return { game: "dareno", config: g.dareno.config };
  if (g.quiz) return { game: "quiz", config: g.quiz.config };
  if (g.match) return { game: "match", config: g.match.config };
  if (g.mash) return { game: "mash", config: g.mash.config };
  if (g.liar) return { game: "liar", config: g.liar.config };
  if (g.tel) return { game: "tel", config: g.tel.config };
  if (g.yamanote) return { game: "yamanote", config: {} };
  if (g.yubi) return { game: "yubi", config: {} };
  if (g.roulette) return { game: "roulette", config: {} };
  if (g.hilo) return { game: "hilo", config: {} };
  if (g.kuji) return { game: "kuji", config: g.kuji.config };
  if (g.janken) return { game: "janken", config: g.janken.config };
  if (g.poker) return { game: "poker", config: {} };
  if (g.chicken) return { game: "chicken", config: {} };
  if (g.pittari) return { game: "pittari", config: g.pittari.config };
  if (g.warai) return { game: "warai", config: { mode: g.config.mode } };
  if (g.stealth) return { game: "stealth", config: {} };
  if (g.chinchiro) return { game: "chinchiro", config: {} };
  if (g.king) return { game: "king", config: {} };
  if (g.relay) return { game: "relay", config: { mode: g.config.mode } };
  if (g.nyokki) return { game: "nyokki", config: {} };
  if (g.unubore) return { game: "unubore", config: {} };
  if (g.approx) return { game: "approx", config: { ...g.approx.config, mode: g.config.mode } };
  if (g.tilt) return { game: "tilt", config: { mode: g.config.mode } };
  if (g.banana) return { game: "banana", config: {} };
  if (g.stroop) return { game: "stroop", config: g.stroop.config };
  if (g.clap) return { game: "clap", config: {} };
  if (g.echo) return { game: "echo", config: g.echo.config };
  if (g.numtouch) return { game: "numtouch", config: { mode: g.config.mode } };
  if (g.stack) return { game: "stack", config: { mode: g.config.mode } };
  if (g.stackRace) return { game: "stack", config: { mode: "team", race: true } };
  if (g.slot) return { game: "slot", config: {} };
  if (g.daruma) return { game: "daruma", config: {} };
  if (g.ato) return { game: "ato", config: g.ato.config };
  if (g.memory) return { game: "memory", config: {} };
  if (g.bingo) return { game: "bingo", config: {} };
  if (g.maru) return { game: "maru", config: {} };
  if (g.kieta) return { game: "kieta", config: g.kieta.config };
  if (g.hikari) return { game: "hikari", config: {} };
  if (g.ladder) return { game: "ladder", config: g.ladder.config };
  if (g.paint) return { game: "paint", config: g.paint.config };
  if (g.sugo) return { game: "sugo", config: {} };
  if (g.defuse) return { game: "defuse", config: { mode: g.config.mode } };
  if (g.hoi) return { game: "hoi", config: g.hoi.config };
  if (g.sk) return { game: g.sk.kind, config: g.sk.config };
  if (g.baba) return { game: "baba", config: {} };
  if (g.nana) return { game: "nana", config: {} };
  if (g.doubt) return { game: "doubt", config: {} };
  if (g.daifugo) return { game: "daifugo", config: daifugoRules(g.daifugo.rules) };
  if (g.umigame) return { game: "umigame", config: g.umigame.config };
  if (g.traitor) return { game: "traitor", config: g.traitor.config };
  if (g.mahjong) return { game: "mahjong", config: g.mahjong.config };
  return { game: "timing", config: g.config };
}

/**
 * Most players a game can take, where it isn't the usual 12: fewer for card games, and the whole room
 * for games that everyone plays at the same time.
 */
export const MAX_PLAYERS_BY_GAME: Partial<Record<Game["type"], number>> = {
  baba: 8, nana: 8, doubt: 8, daifugo: 6, umigame: UMIGAME_MAX,
  janken: MAX_PLAYERS, maru: MAX_PLAYERS, quiz: MAX_PLAYERS, mash: MAX_PLAYERS,
};

/** Most 罰ゲーム after a game with more than the usual 12 people. */
export const BIG_GROUP_PENALTIES = 3;

/** How long the names flash by before おまかせ shows its game. */
export const OMAKASE_MS = 2200;

/** Minimum players for each game. */
export const MIN_PLAYERS_BY_GAME: Record<Game["type"], number> = {
  timing: 2,
  shiritori: SHIRITORI_MIN,
  bomb: 2,
  wordwolf: WOLF_MIN,
  ngword: NG_MIN,
  survey: SURVEY_MIN,
  number: NUMBER_MIN,
  kokon: KOKON_MIN,
  gesture: GESTURE_MIN,
  katakana: KATAKANA_MIN,
  hitokoto: HITOKOTO_MIN,
  dotchi: DOTCHI_MIN,
  dareno: DARENO_MIN,
  quiz: QUIZ_MIN,
  match: MATCH_MIN,
  mash: MASH_MIN,
  liar: LIAR_MIN,
  tel: TEL_MIN,
  yamanote: YAMANOTE_MIN,
  yubi: YUBI_MIN,
  roulette: ROULETTE_MIN,
  hilo: HILO_MIN,
  kuji: KUJI_MIN,
  janken: JANKEN_MIN,
  poker: POKER_MIN,
  chicken: CHICKEN_MIN,
  pittari: PITTARI_MIN,
  warai: WARAI_MIN,
  stealth: STEALTH_MIN,
  chinchiro: CHINCHIRO_MIN,
  king: KING_MIN,
  relay: RELAY_MIN,
  nyokki: NYOKKI_MIN,
  unubore: UNUBORE_MIN,
  approx: APPROX_MIN,
  tilt: TILT_MIN,
  banana: BANANA_MIN,
  stroop: STROOP_MIN,
  clap: CLAP_MIN,
  echo: ECHO_MIN,
  numtouch: NUMTOUCH_MIN,
  stack: STACK_MIN,
  slot: SLOT_MIN,
  daruma: DARUMA_MIN,
  ato: ATO_MIN,
  memory: MEMORY_MIN,
  bingo: BINGO_MIN,
  maru: MARU_MIN,
  kieta: KIETA_MIN,
  hikari: HIKARI_MIN,
  ladder: LADDER_MIN,
  paint: PAINT_MIN,
  sugo: SUGO_MIN,
  defuse: DEFUSE_MIN,
  hoi: HOI_MIN,
  baba: BABA_MIN,
  nana: NANA_MIN,
  doubt: DOUBT_MIN,
  daifugo: DAIFUGO_MIN,
  umigame: UMIGAME_MIN,
  gocha: SK_MIN,
  moji2: SK_MIN,
  taku2: SK_MIN,
  limit: SK_MIN,
  ghost: SK_MIN,
  kakehoi: SK_MIN,
  kakejan: SK_MIN,
  traitor: TRAITOR_MIN,
  mahjong: MAHJONG_MIN,
};

function buildGame(spec: GameSpec): Game {
  const base = { targetSec: null, participants: [], records: {}, result: null, startedAt: null };
  if (spec.game === "timing") {
    const c = spec.config;
    const target = Number.isFinite(c.target) ? Math.round(c.target) : 0;
    return {
      ...base,
      type: "timing",
      config: {
        target: target >= 1 && target <= TARGET_MAX ? target : 0,
        loserCount: Math.max(1, Math.round(c.loserCount) || 1),
        mode: c.mode === "team" ? "team" : "solo",
      },
      shiritori: null,
    };
  }
  if (spec.game === "shiritori") {
    const c = spec.config;
    const mode = c.mode === "team" ? "team" : "solo";
    return {
      ...base,
      type: "shiritori",
      config: { target: 0, loserCount: 1, mode },
      shiritori: {
        config: {
          mode,
          minutes: Math.min(MINUTES_MAX, Math.max(MINUTES_MIN, Math.round(Number(c.minutes)) || 3)),
        },
        chains: [],
        endsAt: 0,
      },
    };
  }
  const solo = { ...base, config: { target: 0, loserCount: 1, mode: "solo" as const }, shiritori: null };
  const mode = (spec.config as { mode?: unknown }).mode === "team" ? ("team" as const) : ("solo" as const);
  const withMode = { ...solo, config: { ...solo.config, mode } };
  // Placeholder states hold the config; startGame fills in the rest.
  if (spec.game === "bomb")
    return { ...solo, type: "bomb", bomb: { config: { tiles: choose(spec.config.tiles, BOMB_TILE_CHOICES, 16) }, order: [], bomb: null, opened: [] } };
  if (spec.game === "wordwolf")
    return { ...solo, type: "wordwolf", wordwolf: { ...startWolf(wolfConfig(spec.config), [], 0, () => 0) } };
  if (spec.game === "ngword")
    return { ...withMode, type: "ngword", ngword: { config: ngConfig(spec.config), words: {}, out: [], endsAt: 0 } };
  if (spec.game === "survey")
    return {
      ...solo,
      type: "survey",
      survey: { config: { questions: choose(spec.config.questions, SURVEY_QUESTION_CHOICES, 3) }, questions: [], index: 0, votes: {}, revealed: false, history: [] },
    };
  if (spec.game === "liar")
    return { ...solo, type: "liar", liar: { config: { statements: 3 }, stage: "write", entries: {}, order: [], index: 0, votes: {}, scores: {} } };
  if (spec.game === "tel")
    return { ...solo, type: "tel", tel: { config: { seconds: choose(spec.config.seconds, TEL_SECOND_CHOICES, 60) }, topic: null, order: [], steps: [], turnStartedAt: 0 } };
  if (spec.game === "yamanote") return { ...solo, type: "yamanote", yamanote: { config: {}, topic: "", count: 0 } };
  if (spec.game === "yubi") return { ...solo, type: "yubi", yubi: { config: {}, winners: [], losers: [] } };
  if (spec.game === "roulette") return { ...solo, type: "roulette", roulette: { config: {}, spins: [] } };
  if (spec.game === "hilo") return { ...solo, type: "hilo", hilo: startHilo([], 0, () => 0) };
  if (spec.game === "kuji") return { ...solo, type: "kuji", kuji: { config: fitKuji(spec.config, USUAL_MAX_PLAYERS), deck: [], picks: {} } };
  if (spec.game === "janken") return { ...solo, type: "janken", janken: startJanken(spec.config, [], 0, () => 0) };
  if (spec.game === "bingo") return { ...solo, type: "bingo", bingo: startBingo([], 0, () => 0) };
  if (spec.game === "maru") return { ...solo, type: "maru", maru: startMaru(0, () => 0) };
  if (spec.game === "kieta") return { ...solo, type: "kieta", kieta: startKieta(choose(spec.config.questions, KIETA_QUESTION_CHOICES, 5), [], 0, () => 0) };
  if (spec.game === "hikari") return { ...solo, type: "hikari", hikari: startHikari(0, () => 0) };
  if (spec.game === "ladder")
    return { ...withMode, type: "ladder", ladder: startLadder({ mode, questions: choose(spec.config.questions, LADDER_QUESTION_CHOICES, 3) }, [], null, 0, () => 0) };
  if (spec.game === "sugo") return { ...solo, type: "sugo", sugo: startSugo([], () => 0) };
  if (spec.game === "hoi") return { ...solo, type: "hoi", hoi: startHoi(choose(spec.config.laps, HOI_LAP_CHOICES, HOI_LAPS), [], 0) };
  if (spec.game === "baba") return { ...solo, type: "baba", baba: { order: [], hands: {}, turn: "", finished: [], aim: null, draws: 0, showUntil: 0, last: null } };
  if (spec.game === "nana") return { ...solo, type: "nana", nana: { order: [], hands: {}, board: [], turn: "", passes: {}, finished: [], busted: [], last: null } };
  if (spec.game === "doubt") return { ...solo, type: "doubt", doubt: startDoubt([], () => 0) };
  if (spec.game === "daifugo") return { ...solo, type: "daifugo", daifugo: startDaifugo([], () => 0, daifugoRules(spec.config), 0) };
  if (spec.game === "mahjong") return { ...solo, type: "mahjong", mahjong: startMahjong(mahjongConfig(spec.config), [], 0, () => 0) };
  if (spec.game === "umigame")
    return { ...solo, type: "umigame", umigame: startUmigame({ length: spec.config.length === "full" ? "full" : "short" }, [], () => 0) };
  if (spec.game === "traitor")
    return { ...solo, type: "traitor", traitor: startTraitor({ missions: choose(spec.config.missions, TRAITOR_MISSION_CHOICES, 3) }, [], () => 0) };
  if (spec.game === "slot") return { ...solo, type: "slot", slot: { spins: {} } };
  if (spec.game === "daruma") return { ...solo, type: "daruma", daruma: startDaruma([], 0, () => 0) };
  if (spec.game === "ato") return { ...solo, type: "ato", ato: startAto(choose(spec.config.questions, ATO_QUESTION_CHOICES, 5), [], 0, () => 0) };
  if (spec.game === "memory") return { ...solo, type: "memory", memory: startMemory([], 0, () => 0) };
  if (spec.game === "stroop") return { ...solo, type: "stroop", stroop: startStroop(choose(spec.config.questions, STROOP_QUESTION_CHOICES, 5), [], 0, () => 0) };
  if (spec.game === "clap") return { ...solo, type: "clap", clap: startClap([], 0, () => 0) };
  if (spec.game === "echo") return { ...solo, type: "echo", echo: startEcho(spec.config, []) };
  if (spec.game === "paint") return { ...solo, type: "paint", paint: startPaint({ teams: choose(spec.config.teams, PAINT_TEAM_CHOICES, 2) }, [], 0, () => 0) };
  if (spec.game === "numtouch") return { ...withMode, type: "numtouch", numtouch: startNumTouch(0, () => 0) };
  if (spec.game === "tilt") return { ...withMode, type: "tilt", tilt: { stage: "ready", ready: [], startAt: 0, endsAt: 0, falls: [] } };
  if (spec.game === "banana") return { ...solo, type: "banana", banana: { word: "バナナ", round: 1, losers: [] } };
  if (spec.game === "king") return { ...solo, type: "king", king: { round: 0, king: "", numbers: {}, draft: "", command: null } };
  if (spec.game === "relay") return { ...withMode, type: "relay", relay: { order: [], holder: "", topic: "", passes: 0, startedAt: 0, explodesAt: 0 } };
  if (spec.game === "nyokki") return { ...solo, type: "nyokki", nyokki: { losers: [] } };
  if (spec.game === "unubore") return { ...solo, type: "unubore", unubore: startUnubore([], () => 0) };
  if (spec.game === "approx") return { ...withMode, type: "approx", approx: startApprox(choose(spec.config.questions, APPROX_QUESTION_CHOICES, 3), [], () => 0) };
  if (spec.game === "chinchiro")
    return { ...solo, type: "chinchiro", chinchiro: { parents: [], round: 0, stage: "bet", bets: {}, rolls: {}, scores: {}, history: [] } };
  if (spec.game === "warai") return { ...withMode, type: "warai", warai: { order: [], index: 0, lines: [], laughs: {} } };
  if (spec.game === "stealth") return { ...solo, type: "stealth", stealth: { picks: {} } };
  if (spec.game === "chicken") return { ...solo, type: "chicken", chicken: { startsAt: 0, bustAt: 0, stops: {} } };
  if (spec.game === "poker") return { ...solo, type: "poker", poker: { cards: {}, swaps: {}, ready: [] } };
  if (spec.game === "number")
    return { ...solo, type: "number", number: { config: { minutes: choose(spec.config.minutes, NUMBER_MINUTE_CHOICES, 3) }, topic: "", numbers: {}, stage: "talk", talkEndsAt: 0, order: [] } };
  if (spec.game === "kokon")
    return { ...solo, type: "kokon", kokon: { config: { seconds: choose(spec.config.seconds, KOKON_SECOND_CHOICES, 8) }, topic: "", order: [], count: 0, turnEndsAt: 0, loser: null } };
  if (isSkType(spec.game)) {
    const config = skConfig(spec.game, spec.config as Partial<SkState["config"]>);
    // Only the kind and the settings matter here; startGame deals the real one.
    return { ...base, type: spec.game, config: { target: 0, loserCount: 1, mode: config.mode }, shiritori: null, sk: { kind: spec.game, config } as SkState };
  }
  if (spec.game === "stack" && mode === "team" && spec.config.race === true) return { ...withMode, type: "stack", stackRace: { towers: [] } };
  if (spec.game === "stack") return { ...withMode, type: "stack", stack: startStack([], 0, () => 0) };
  if (spec.game === "defuse") return { ...withMode, type: "defuse", defuse: { bombs: [], endsAt: 0 } };
  if (spec.game === "pittari") return { ...withMode, type: "pittari", pittari: { config: { mode }, groups: [], talkers: [] } };
  if (spec.game === "dotchi")
    return { ...solo, type: "dotchi", dotchi: startDotchi({ rounds: choose(spec.config.rounds, DOTCHI_ROUND_CHOICES, 1) }, [], () => 0) };
  if (spec.game === "dareno")
    return { ...solo, type: "dareno", dareno: startDareno({ rounds: choose(spec.config.rounds, DARENO_ROUND_CHOICES, 1) }, [], () => 0) };
  if (spec.game === "hitokoto")
    return { ...withMode, type: "hitokoto", hitokoto: startHitokoto({ mode, rounds: choose(spec.config.rounds, HITOKOTO_ROUND_CHOICES, 1) }, [], () => 0) };
  if (spec.game === "gesture")
    return {
      ...withMode,
      type: "gesture",
      gesture: { config: { mode, seconds: choose(spec.config.seconds, GESTURE_SECOND_CHOICES, 60) }, order: [], turns: [], current: 0, stage: "ready", endsAt: 0, topic: null, deck: [] },
    };
  if (spec.game === "katakana")
    return {
      ...withMode,
      type: "katakana",
      katakana: startKatakana({ mode, seconds: choose(spec.config.seconds, KATAKANA_SECOND_CHOICES, KATAKANA_SECONDS) }, [], [], () => 0),
    };
  if (spec.game === "match")
    return {
      ...withMode,
      type: "match",
      match: { config: { mode, rounds: choose(spec.config.rounds, MATCH_ROUND_CHOICES, 3) }, topics: [], index: 0, answers: {}, revealed: false, scores: {}, history: [] },
    };
  if (spec.game === "mash")
    return { ...withMode, type: "mash", mash: { config: { mode, seconds: choose(spec.config.seconds, MASH_SECOND_CHOICES, 10) }, startsAt: 0, endsAt: 0, counts: {} } };
  if (spec.game === "quiz")
    return {
      ...withMode,
      type: "quiz",
      quiz: { config: { mode, questions: choose(spec.config.questions, QUIZ_QUESTION_CHOICES, 5) }, questions: [], index: 0, askedAt: 0, answers: {}, revealed: false, scores: {}, history: [] },
    };
  throw new RoomError("そのゲームはまだありません");
}

/**
 * Rooms saved while a game that has since been taken out of the app was chosen or running: back to the participation
 * check. Its count in 戦績 stays.
 */
export function dropRemovedGame(s: RoomState) {
  const removed = (game?: string) => game !== undefined && !Object.hasOwn(MIN_PLAYERS_BY_GAME, game);
  if (removed(s.pick?.game)) s.pick = null;
  if (removed(s.pendingGame?.game)) {
    s.pendingGame = null;
    s.ready = null;
    if (s.phase === "ready") s.phase = "entry";
  }
  if (removed(s.game?.type)) {
    s.game = null;
    if (s.phase === "playing" || s.phase === "result") s.phase = "entry";
  }
  // ひとこと演技当て saved in the middle of a game when it still had one topic for everyone.
  if (s.phase === "playing" && s.game?.hitokoto && !s.game.hitokoto.topics) {
    s.game = null;
    s.phase = "entry";
  }
}

/** Throws when this game can't be played with these people (too few, or teams not set). */
function checkPlayers(s: RoomState, g: Game, joined: string[]) {
  const minPlayers = MIN_PLAYERS_BY_GAME[g.type] ?? 2;
  if (joined.length < minPlayers) throw new RoomError(`このゲームは参加者が${minPlayers}人以上必要です`);
  const maxPlayers = MAX_PLAYERS_BY_GAME[g.type] ?? USUAL_MAX_PLAYERS;
  if (joined.length > maxPlayers) throw new RoomError(`このゲームは${maxPlayers}人までです。見学する人を決めてください`);
  if (g.janken?.config.oya && joined.length < 3) throw new RoomError("「親 対 全員」は参加者が3人以上必要です");
  // With this many hands all three kinds nearly always come out, so it would be あいこ forever.
  if (g.janken && !g.janken.config.oya && joined.length > USUAL_MAX_PLAYERS)
    throw new RoomError(`${USUAL_MAX_PLAYERS + 1}人以上のジャンケン大会は「親 対 全員」で遊べます`);
  if (g.wordwolf?.config.topics === 3 && joined.length < WOLF_THREE_MIN) throw new RoomError(`お題3つは参加者が${WOLF_THREE_MIN}人以上必要です`);
  if (g.ngword?.config.mode === "secret" && joined.length < NG_SECRET_MIN) throw new RoomError(`「チームは秘密」は参加者が${NG_SECRET_MIN}人以上必要です`);
  if (g.config.mode === "team") {
    const teamOf = (id: string): Team | null => findPlayer(s, id).team;
    if (joined.some((id) => teamOf(id) === null)) throw new RoomError("チーム戦では、参加者全員がチームAかBに入ってください");
    if (!joined.some((id) => teamOf(id) === "A") || !joined.some((id) => teamOf(id) === "B"))
      throw new RoomError("チームAとチームBに1人以上ずつ必要です");
    if ((g.type === "shiritori" || g.type === "pittari" || g.type === "defuse" || g.type === "numtouch" || g.type === "ladder" || g.type === "ngword") && ["A", "B"].some((t) => joined.filter((id) => teamOf(id) === t).length < 2))
      throw new RoomError("このゲームのチーム戦は、各チーム2人以上必要です");
  }
}

/** Shows the rules of the chosen game and waits for everyone who chose to play to tap 準備OK. */
function askReady(s: RoomState, g: Game) {
  const participants = joinedPlayers(s);
  checkPlayers(s, g, participants);
  s.pendingGame = specOf(g);
  s.ready = { participants, ok: [] };
  s.phase = "ready";
}

function startGame(s: RoomState, g: Game, joined: string[], ctx: Context) {
  checkPlayers(s, g, joined);
  g.config.loserCount = Math.min(g.config.loserCount, maxLosers(joined.length));
  g.participants = joined;
  // Games where people take turns get them in this order; g.participants stays in joining order.
  const order = turnOrder(s.seats, joined, ctx.rand);
  g.targetSec = g.type === "timing" ? resolveTarget(g.config, ctx.rand) : null;
  const teams = g.config.mode === "team" ? (Object.fromEntries(joined.map((id) => [id, findPlayer(s, id).team])) as TeamMap) : null;
  if (g.shiritori) {
    g.shiritori.chains = makeChains(g.shiritori.config, order, s.players, ctx.now, ctx.rand, s.seen?.start);
    g.shiritori.endsAt = ctx.now + g.shiritori.config.minutes * 60_000;
  }
  if (g.bomb) g.bomb = startBomb(g.bomb.config, order, ctx.rand);
  if (g.wordwolf) g.wordwolf = startWolf(g.wordwolf.config, joined, ctx.now, ctx.rand, s.seen?.wolf);
  if (g.ngword) g.ngword = startNg(g.ngword.config, joined, ctx.now, ctx.rand, teams, s.seen?.ng);
  if (g.survey) g.survey = startSurvey(g.survey.config, ctx.rand, s.seen?.survey);
  if (g.number) g.number = startNumber(g.number.config, joined, ctx.now, ctx.rand, s.seen?.number);
  if (g.kokon) g.kokon = startKokon(g.kokon.config, order, ctx.now, ctx.rand, s.seen?.kokon);
  if (g.gesture) g.gesture = startGesture(g.gesture.config, order, s.players, ctx.rand, s.seen?.gesture);
  if (g.katakana) g.katakana = startKatakana(g.katakana.config, order, s.players, ctx.rand, s.seen?.katakana);
  if (g.hitokoto) g.hitokoto = startHitokoto(g.hitokoto.config, g.config.mode === "team" ? alternateTeams(order, s.players) : order, ctx.rand, s.seen?.hitokoto);
  if (g.dotchi) g.dotchi = startDotchi(g.dotchi.config, order, ctx.rand, s.seen?.dotchi);
  if (g.dareno) g.dareno = startDareno(g.dareno.config, joined, ctx.rand, s.seen?.dareno);
  if (g.quiz) g.quiz = startQuiz(g.quiz.config, joined, ctx.now, ctx.rand, s.seen?.quiz);
  if (g.match) g.match = startMatch(g.match.config, joined, ctx.rand, s.seen?.match);
  if (g.mash) g.mash = startMash(g.mash.config, ctx.now);
  if (g.liar) g.liar = startLiar(order, ctx.rand);
  if (g.tel) g.tel = startTel(g.tel.config, order, ctx.now, ctx.rand);
  if (g.yamanote) g.yamanote = { config: {}, topic: pickTopic(ctx.rand, undefined, s.seen?.kokon), count: 1 };
  if (g.hilo) g.hilo = startHilo(order, ctx.now, ctx.rand);
  if (g.kuji) g.kuji = startKuji(g.kuji.config, joined, ctx.rand);
  if (g.janken) g.janken = startJanken(g.janken.config, joined, ctx.now, ctx.rand);
  if (g.poker) g.poker = startPoker(joined, ctx.rand);
  if (g.chicken) g.chicken = startChicken(ctx.now, ctx.rand);
  if (g.warai) g.warai = startWarai(order, ctx.rand, teams, s.seen?.warai);
  if (g.chinchiro) g.chinchiro = startChinchiro(order);
  if (g.king) dealKing(g.king, joined, ctx.rand, s.seen?.king);
  if (g.relay) g.relay = startRelay(order, ctx.now, ctx.rand, teams, s.seen?.kokon);
  if (g.bingo) g.bingo = startBingo(joined, ctx.now, ctx.rand);
  if (g.maru) g.maru = startMaru(ctx.now, ctx.rand, s.seen?.maru);
  if (g.kieta) g.kieta = startKieta(g.kieta.config.questions, joined, ctx.now, ctx.rand);
  if (g.ladder) g.ladder = startLadder(g.ladder.config, order, teams, ctx.now, ctx.rand, teams ? s.seen?.ladderTeam : s.seen?.ladder);
  if (g.hikari) g.hikari = startHikari(ctx.now, ctx.rand);
  if (g.sugo) g.sugo = startSugo(order, ctx.rand, s.seen?.sugo);
  if (g.defuse) g.defuse = startDefuse(joined, ctx.now, ctx.rand, g.config.mode === "team" ? (id) => findPlayer(s, id).team : undefined);
  if (g.hoi) g.hoi = startHoi(g.hoi.config.laps, order, ctx.now);
  if (g.sk) g.sk = startSk(g.sk.kind, g.sk.config, order, teams, ctx.now, ctx.rand, { ...s.seen, words: seenWords(s) });
  if (g.baba) g.baba = startBaba(order, ctx.rand);
  if (g.nana) g.nana = startNana(order, ctx.rand);
  if (g.doubt) g.doubt = startDoubt(order, ctx.rand);
  if (g.daifugo) {
    // s.game is still the game before this one: its places carry over when the same people play 大富豪 again.
    const before = s.game?.daifugo && s.game.result ? daifugoRanking(s.game.daifugo) : [];
    const same = before.length === joined.length && joined.every((id) => before.includes(id));
    g.daifugo = startDaifugo(order, ctx.rand, daifugoRules(g.daifugo.rules), ctx.now, same ? before : null);
  }
  if (g.mahjong) g.mahjong = startMahjong(g.mahjong.config, order, ctx.now, ctx.rand);
  if (g.umigame) g.umigame = startUmigame(g.umigame.config, order, ctx.rand);
  // s.game is still the game before this one: played twice in a row, the missions change.
  if (g.traitor) g.traitor = startTraitor(g.traitor.config, order, ctx.rand, s.game?.traitor?.missions);
  if (g.stack) g.stack = startStack(order, ctx.now, ctx.rand, g.config.mode === "team" ? (id) => findPlayer(s, id).team : undefined);
  if (g.stackRace) g.stackRace = startStackRace(order, ctx.now, ctx.rand, (id) => findPlayer(s, id).team);
  if (g.slot) g.slot = { spins: {} };
  if (g.daruma) g.daruma = startDaruma(joined, ctx.now, ctx.rand);
  if (g.ato) g.ato = startAto(g.ato.config.questions, joined, ctx.now, ctx.rand);
  if (g.memory) g.memory = startMemory(order, ctx.now, ctx.rand);
  if (g.tilt) g.tilt.teams = teams;
  if (g.stroop) g.stroop = startStroop(g.stroop.config.questions, joined, ctx.now, ctx.rand);
  if (g.clap) g.clap = startClap(order, ctx.now, ctx.rand);
  if (g.echo) g.echo = startEcho(g.echo.config, order);
  if (g.paint) g.paint = startPaint(g.paint.config, joined, ctx.now, ctx.rand);
  if (g.numtouch) g.numtouch = startNumTouch(ctx.now, ctx.rand, order, teams);
  if (g.banana) g.banana = { word: pickBananaWord("", ctx.rand, s.seen?.banana), round: 1, losers: [] };
  if (g.unubore) g.unubore = startUnubore(joined, ctx.rand, s.seen?.survey);
  if (g.approx) g.approx = startApprox(g.approx.config.questions, joined, ctx.rand, teams, s.seen?.approx);
  if (g.pittari) g.pittari = startPittari(g.pittari.config, joined, (id) => findPlayer(s, id).team, ctx.rand);
  g.oneLoss = endsAtOneLoss(s.settings, specOf(g));
  g.startedAt = ctx.now;
  s.game = g;
  s.pendingGame = null;
  s.ready = null;
  s.phase = "playing";
}

function judgeByScores(g: Game, s: RoomState) {
  const scores = g.gesture
    ? gestureScores(g.gesture)
    : g.katakana
      ? katakanaScores(g.katakana)
      : g.mash
      ? g.mash.counts
      : (g.hitokoto ?? g.dotchi ?? g.dareno ?? g.quiz ?? g.match ?? g.liar)!.scores;
  return g.config.mode === "team" ? judgeTeamScores(scores, g.participants, s.players) : judgeScores(scores, g.participants);
}

/** The 罰ゲーム this person may change: theirs on the result screen, or the one the roulette just gave them. */
function myPenalty(s: RoomState, playerId: string, now: number): Penalty {
  if (s.phase === "playing" && s.game?.roulette) {
    const last = s.game.roulette.spins.at(-1);
    if (last?.penalty?.playerId !== playerId || now < last.revealAt) throw new RoomError("あなたの罰ゲームはありません");
    return last.penalty;
  }
  const r = s.game?.result;
  if (s.phase !== "result" || !r) throw new RoomError("罰ゲームはありません");
  const pen = r.penalties.find((p) => p.playerId === playerId);
  if (!pen) throw new RoomError("あなたの罰ゲームはありません");
  return pen;
}

function usePenalties(s: RoomState, texts: string[], on: boolean) {
  const chosen = chosenPenalties(s.settings);
  // Kept as those left out, so a 罰ゲーム added to the app later is in.
  s.settings.penaltyOff = allPenalties(s.settings).filter((p) => (texts.includes(p) ? !on : !chosen.includes(p)));
  delete s.settings.exercise;
}

function givePenalties(s: RoomState, ids: string[], rand: () => number): Penalty[] {
  const used: string[] = [];
  return ids.map((id) => {
    const raw = pickPenalty(penaltyPool(s.settings), used, rand);
    used.push(raw);
    return { playerId: id, text: penaltyText(raw, ids.length), kind: "random", rerolled: false };
  });
}

/** The 罰ゲーム draw on the result screen, for the people who played. */
function openDraw(s: RoomState, playerId: string): PenaltyDraw {
  const draw = s.phase === "result" ? s.game?.result?.draw : undefined;
  if (!draw) throw new RoomError("罰ゲームをする人を決めるところではありません");
  requireParticipant(s.game!, playerId);
  return draw;
}

/** Hands out the 罰ゲーム once the draw has decided. */
function settleDraw(s: RoomState, ctx: Context) {
  const r = s.game!.result!;
  if (r.draw!.doneAt !== null) r.penalties = givePenalties(s, r.draw!.picked, ctx.rand);
}

/** Judges the round, assigns penalties and updates today's stats. */
function finishRound(s: RoomState, ctx: Context) {
  const g = s.game!;
  const judged = g.shiritori
    ? { rows: [], ...judgeShiritori(g.shiritori.chains, g.participants) }
    : g.bomb
      ? { rows: [], ...judgeBomb(g.bomb) }
      : g.wordwolf
        ? { rows: [], ...judgeWolf(g.wordwolf, g.participants) }
        : g.ngword
          ? { rows: [], ...judgeNg(g.ngword, g.participants) }
          : g.survey
            ? { rows: [], winners: [], losers: [] }
            : g.number
              ? { rows: [], ...judgeNumber(g.number, g.participants) }
              : g.kokon
                ? { rows: [], ...judgeKokon(g.kokon, g.participants) }
                : g.gesture || g.katakana || g.hitokoto || g.dotchi || g.dareno || g.quiz || g.match || g.mash || g.liar
                  ? { rows: [], ...judgeByScores(g, s) }
                  : g.hilo
                    ? { rows: [], ...judgeHilo(g.hilo) }
                    : g.kuji
                    ? { rows: [], ...judgeKuji(g.kuji) }
                    : g.janken
                    ? { rows: [], ...judgeJanken(g.janken) }
                    : g.poker
                    ? { rows: [], ...judgePoker(g.poker, g.participants) }
                    : g.chicken
                    ? { rows: [], ...judgeChicken(g.chicken, g.participants) }
                    : g.relay
                    ? { rows: [], ...judgeRelay(g.relay, g.participants) }
                    : g.bingo
                    ? { rows: [], ...judgeBingo(g.bingo, g.participants) }
                    : g.maru
                    ? { rows: [], ...judgeMaru(g.maru, g.participants) }
                    : g.ladder
                    ? { rows: [], ...(g.ladder.teams ? judgeLadderTeams(g.ladder, g.participants) : judgeScores(g.ladder.scores, g.participants)) }
                    : g.kieta
                    ? { rows: [], ...judgeScores(g.kieta.scores, g.participants) }
                    : g.hikari
                    ? { rows: [], ...judgeHikari(g.hikari, g.participants) }
                    : g.sugo
                    ? { rows: [], ...judgeSugo(g.sugo) }
                    : g.defuse
                    ? { rows: [], ...judgeDefuse(g.defuse) }
                    : g.hoi
                    ? { rows: [], ...judgeScores(Object.fromEntries(Object.entries(g.hoi.hits).map(([id, n]) => [id, -n])), g.participants) }
                    : g.sk
                    ? { rows: [], ...judgeSk(g.sk, g.participants) }
                    : g.baba
                    ? { rows: [], winners: g.baba.finished.slice(0, 1), losers: babaActive(g.baba) }
                    : g.nana
                    ? { rows: [], ...judgeNana(g.nana, g.oneLoss) }
                    : g.doubt
                    ? { rows: [], ...doubtJudge(g.doubt, g.participants) }
                    : g.daifugo
                    ? { rows: [], winners: daifugoRanking(g.daifugo).slice(0, 1), losers: daifugoRanking(g.daifugo).slice(-1) }
                    : g.mahjong
                    ? { rows: [], ...judgeScores(mahjongScores(g.mahjong), g.participants) }
                    : g.umigame
                    ? { rows: [], ...judgeUmigame(g.umigame, g.participants) }
                    : g.traitor
                    ? { rows: [], ...judgeTraitor(g.traitor, g.participants) }
                    : g.stack
                    ? { rows: [], ...judgeStack(g.stack) }
                    : g.stackRace
                    ? { rows: [], ...judgeStackRace(g.stackRace) }
                    : g.slot
                    ? { rows: [], ...judgeScores(Object.fromEntries(g.participants.map((id) => [id, slotTotal(g.slot!.spins[id])])), g.participants) }
                    : g.daruma
                    ? { rows: [], ...judgeDaruma(g.daruma, g.participants) }
                    : g.ato
                    ? { rows: [], ...judgeScores(g.ato.scores, g.participants) }
                    : g.memory
                    ? { rows: [], ...judgeScores(memoryPairs(g.memory, g.participants), g.participants) }
                    : g.stroop
                    ? { rows: [], ...judgeScores(g.stroop.scores, g.participants) }
                    : g.clap
                    ? { rows: [], ...judgeClap(g.clap) }
                    : g.echo
                    ? { rows: [], ...judgeEcho(g.echo) }
                    : g.paint
                    ? { rows: [], ...judgePaint(g.paint, g.participants) }
                    : g.numtouch
                    ? { rows: [], ...judgeNumTouch(g.numtouch, g.participants) }
                    : g.tilt
                    ? { rows: [], ...judgeTilt(g.tilt, g.participants) }
                    : g.banana
                    ? { rows: [], winners: [], losers: g.banana.losers }
                    : g.nyokki
                    ? { rows: [], winners: [], losers: g.nyokki.losers }
                    : g.unubore
                    ? { rows: [], ...(g.unubore.stage === "reveal" ? judgeUnubore(g.unubore, g.participants) : { winners: [], losers: [] }) }
                    : g.approx
                    ? { rows: [], ...(g.approx.teams ? judgeApproxTeams(g.approx, g.participants) : judgeScores(g.approx.scores, g.participants)) }
                    : g.king
                    ? { rows: [], winners: [], losers: [] }
                    : g.chinchiro
                    ? { rows: [], ...judgeChinchiro(g.chinchiro, g.participants) }
                    : g.warai
                    ? { rows: [], ...judgeWarai(g.warai, g.participants) }
                    : g.stealth
                    ? { rows: [], ...judgeStealth(g.stealth.picks, g.participants) }
                    : g.pittari
                    ? { rows: [], ...judgePittari(g.pittari) }
                    : g.yubi
                    ? { rows: [], winners: g.yubi.winners, losers: g.yubi.losers }
                    : g.yamanote?.losers?.length
                    ? { rows: [], winners: g.participants.filter((id) => !g.yamanote!.losers!.includes(id)), losers: g.yamanote.losers }
                    : g.tel || g.yamanote || g.roulette
                      ? { rows: [], winners: [], losers: [] }
                  : judgeTiming(g.config, g.participants, g.records, g.targetSec ?? 0, s.players);
  // The room can choose how many losers get a 罰ゲーム, for all games or for this one. In a big group a dozen people can lose at once, so 全員 means a few there.
  const chosen = s.settings.penaltyCounts?.[g.type] ?? s.settings.penaltyCount;
  const most = chosen || (g.participants.length > USUAL_MAX_PLAYERS ? BIG_GROUP_PENALTIES : Infinity);
  g.result =
    judged.losers.length > most
      ? { ...judged, penalties: [], draw: newDraw(judged.losers, most) }
      : { ...judged, penalties: givePenalties(s, judged.losers, ctx.rand) };
  for (const id of g.participants) {
    const st = (s.stats[id] ??= { played: 0, wins: 0, losses: 0 });
    st.played++;
    st.games ??= {};
    st.games[g.type] = (st.games[g.type] ?? 0) + 1;
    if (judged.winners.includes(id)) st.wins++;
    if (judged.losers.includes(id)) st.losses++;
  }
  s.gamesPlayed++;
  s.phase = "result";
}

/**
 * What one phone may see. Secrets stay hidden until the result:
 * 絵しりとり answers and older drawings, the bomb's tile, other players' ワードウルフ words
 * and who the wolf is, your own NGワード (and secret teams), and who voted for whom in 匿名アンケート (never shown).
 */
export function publicView(room: RoomState, viewerId: string | null = null): RoomState {
  // `seen` would give away the secret words of the game that is on.
  const { seen: _, ...state } = room;
  const g = state.game;
  if (!g) return state;
  const playingNow = state.phase === "playing";
  let game: Game = g;
  if (playingNow && g.shiritori) {
    game = {
      ...g,
      shiritori: {
        ...g.shiritori,
        chains: g.shiritori.chains.map((c) => {
          const shown = lastDrawing(c);
          return { ...c, turns: c.turns.map((t) => ({ ...t, word: null, image: t === shown ? t.image : null })) };
        }),
      },
    };
  }
  if (playingNow && g.umigame) {
    // Only the next egg card is face up (the last nest is always 7), and each phone sees only its own eggs.
    const u = g.umigame;
    const eggs = viewerId && u.eggs[viewerId] ? { [viewerId]: u.eggs[viewerId] } : {};
    game = { ...g, umigame: { ...u, eggs, deck: u.deck.map((v, i) => (i === 0 ? v : i === u.deck.length - 1 ? LAST_NEST : 0)) } };
  }
  if (playingNow && g.hitokoto) game = { ...g, hitokoto: viewHitokoto(g.hitokoto, viewerId) };
  if (playingNow && g.dotchi) game = { ...g, dotchi: viewDotchi(g.dotchi, viewerId) };
  if (playingNow && g.dareno) game = { ...g, dareno: viewDareno(g.dareno, viewerId) };
  if (playingNow && g.mahjong) game = { ...g, mahjong: viewMahjong(g.mahjong, viewerId) };
  if (playingNow && g.traitor) game = { ...g, traitor: traitorView(g.traitor, viewerId) };
  if (playingNow && g.bomb) game = { ...g, bomb: { ...g.bomb, bomb: null } };
  if (playingNow && g.wordwolf) {
    const w = g.wordwolf;
    const words: Record<string, string | null> = {};
    for (const id of Object.keys(w.words)) words[id] = id === viewerId ? w.words[id] : null;
    game = {
      ...g,
      wordwolf: {
        ...w,
        words,
        // Once a wolf is voted out, everyone knows who the wolves are.
        wolves: w.stage === "guess" ? w.wolves : [],
        majorityWord: null,
        minorityWord: null,
        votes: maskVotes(w.votes, viewerId),
      },
    };
  }
  if (playingNow && g.ngword) game = { ...g, ngword: viewNg(g.ngword, viewerId) };
  if (g.survey) game = { ...g, survey: { ...g.survey, votes: maskVotes(g.survey.votes, viewerId) } };
  if (playingNow && g.number) {
    const numbers: Record<string, number | null> = {};
    for (const id of Object.keys(g.number.numbers)) numbers[id] = id === viewerId ? g.number.numbers[id] : null;
    game = { ...g, number: { ...g.number, numbers } };
  }
  if (g.gesture) {
    const ge = g.gesture;
    const actor = ge.order[ge.current];
    game = { ...g, gesture: { ...ge, deck: [], topic: playingNow && actor !== viewerId ? null : ge.topic } };
  }
  if (g.katakana) {
    const k = g.katakana;
    game = { ...g, katakana: { ...k, deck: [], topic: playingNow && katakanaSpeaker(k) !== viewerId ? null : k.topic } };
  }
  if (playingNow && g.match && !g.match.revealed) {
    const answers: Record<string, string> = {};
    for (const [id, a] of Object.entries(g.match.answers)) answers[id] = id === viewerId ? a : "";
    game = { ...g, match: { ...g.match, answers } };
  }
  if (playingNow && g.liar) {
    const l = g.liar;
    const hidden = { statements: [] as string[], lie: -1 };
    const entries: Record<string, LiarEntry | null> = {};
    for (const [id, e] of Object.entries(l.entries)) {
      if (!e || id === viewerId) entries[id] = e;
      else if (l.stage === "write") entries[id] = hidden;
      else {
        const pos = l.order.indexOf(id);
        if (pos < 0 || pos > l.index) entries[id] = hidden;
        else if (pos === l.index && l.stage === "vote") entries[id] = { ...e, lie: -1 };
        else entries[id] = e;
      }
    }
    const votes: Record<string, number> = {};
    for (const [id, v] of Object.entries(l.votes)) votes[id] = l.stage === "reveal" || id === viewerId ? v : -1;
    game = { ...g, liar: { ...l, entries, votes } };
  }
  if (playingNow && g.tel) {
    const t = g.tel;
    const current = telCurrent(t);
    const last = t.steps.length - 1;
    game = {
      ...g,
      tel: {
        ...t,
        // The first drawer sees the topic; each player sees only the step just before theirs.
        topic: t.steps.length === 0 && viewerId === current ? t.topic : null,
        steps: t.steps.map((st, i) => (i === last && viewerId === current ? st : { ...st, image: null, word: null })),
      },
    };
  }
  if (playingNow && g.quiz) {
    const q = g.quiz;
    const answers: typeof q.answers = {};
    for (const [id, a] of Object.entries(q.answers)) answers[id] = q.revealed || id === viewerId ? a : { choice: -1, ms: a.ms };
    game = {
      ...g,
      quiz: {
        ...q,
        // Only questions asked so far, and the answer only once revealed.
        questions: q.questions.slice(0, q.index + 1).map((qq, i) => (i === q.index && !q.revealed ? { ...qq, answer: null } : qq)),
        answers,
      },
    };
  }
  if (playingNow && g.hilo) game = { ...game, hilo: { ...g.hilo, deck: [] } };
  if (playingNow && g.kuji) {
    const k = g.kuji;
    const mine = viewerId ? k.picks[viewerId] : undefined;
    game = { ...game, kuji: { ...k, deck: k.deck.map((c, i) => (i === mine ? c : null)) } };
  }
  if (playingNow && g.janken && g.janken.stage === "pick") {
    const j = g.janken;
    const hands: typeof j.hands = {};
    if (viewerId && j.hands[viewerId]) hands[viewerId] = j.hands[viewerId];
    game = { ...game, janken: { ...j, hands, waiting: jankenPickers(j).filter((id) => !j.hands[id]) } };
  }
  if (playingNow && g.poker) {
    const p = g.poker;
    const cards: Record<string, number> = {};
    for (const id of Object.keys(p.cards)) cards[id] = id === viewerId ? p.cards[id] : 0;
    game = { ...game, poker: { ...p, cards } };
  }
  if (playingNow && g.pittari) {
    const pt = g.pittari;
    const groups = pt.groups.map((gr) => {
      if (gr.revealed) return gr;
      const picks: Record<string, number> = {};
      if (viewerId && gr.picks[viewerId] !== undefined) picks[viewerId] = gr.picks[viewerId];
      return { ...gr, picks, decided: Object.keys(gr.picks) };
    });
    game = { ...game, pittari: { ...pt, groups } };
  }
  if (playingNow && g.king) {
    const k = g.king;
    const numbers: Record<string, number> = {};
    if (viewerId && k.numbers[viewerId] !== undefined) numbers[viewerId] = k.numbers[viewerId];
    game = { ...game, king: { ...k, numbers, draft: viewerId === k.king ? k.draft : "" } };
  }
  const blankHands = (hands: Record<string, string[]>) =>
    Object.fromEntries(Object.entries(hands).map(([id, h]) => [id, id === viewerId ? h : h.map(() => "")]));
  if (playingNow && g.bingo) {
    const b = g.bingo;
    const reaches = g.participants.filter((id) => b.bingoAt[id] === undefined && b.cards[id] && bingoReach(b.cards[id], new Set(b.marks[id])));
    game = {
      ...game,
      bingo: {
        ...b,
        cards: viewerId && b.cards[viewerId] ? { [viewerId]: b.cards[viewerId] } : {},
        marks: viewerId && b.marks[viewerId] ? { [viewerId]: b.marks[viewerId] } : {},
        waiting: bingoWaiting(b, g.participants).length,
        reaches,
      },
    };
  }
  if (playingNow && g.maru) {
    // What is right stays secret until the time is up.
    const m = g.maru;
    const shown = m.revealed ? m.index : m.index - 1;
    const items = m.items.map((it, i) => (i <= shown ? it : { ...it, a: false, note: "" }));
    game = { ...game, maru: { ...m, items } };
  }
  if (playingNow && g.defuse) {
    const d = g.defuse;
    const bombs = d.bombs.map((b) => ({ ...b, code: "", hints: viewerId && b.hints[viewerId] ? { [viewerId]: b.hints[viewerId] } : {} }));
    game = { ...game, defuse: { ...d, bombs } };
  }
  if (playingNow && g.hoi && !g.hoi.revealed) {
    const h = g.hoi;
    const answers: HoiState["answers"] = viewerId && h.answers[viewerId] ? { [viewerId]: h.answers[viewerId] } : {};
    game = { ...game, hoi: { ...h, answers, waiting: h.order.filter((id) => !h.answers[id]) } };
  }
  if (playingNow && g.sk) game = { ...game, sk: viewSk(g.sk, viewerId) };
  if (playingNow && g.baba) {
    const b = g.baba;
    // Whoever has gone out sees every hand and every draw.
    const out = viewerId !== null && b.finished.includes(viewerId);
    // Otherwise only the two players involved know which card moved, unless it was thrown away as a pair.
    const secret = !out && b.last && !b.last.match && viewerId !== b.last.from && viewerId !== b.last.to;
    const last = b.last && secret ? { ...b.last, card: "" } : b.last;
    game = { ...game, baba: { ...b, hands: out ? b.hands : blankHands(b.hands), last } };
  }
  if (playingNow && g.nana) game = { ...game, nana: { ...g.nana, hands: blankHands(g.nana.hands) } };
  if (playingNow && g.daifugo) {
    const f = g.daifugo;
    game = { ...game, daifugo: { ...f, hands: blankHands(f.hands), swaps: (f.swaps ?? []).filter((x) => x.from === viewerId || x.to === viewerId) } };
  }
  if (playingNow && g.doubt) {
    const d = g.doubt;
    game = { ...game, doubt: { ...d, hands: blankHands(d.hands), pile: d.pile.map(() => ""), play: d.play ? { ...d.play, cards: d.play.cards.map(() => "") } : null } };
  }
  if (playingNow && g.memory) {
    const m = g.memory;
    game = { ...game, memory: { ...m, deck: m.deck.map((c, i) => (m.owner[i] !== undefined || m.flipped.includes(i) ? c : "")) } };
  }
  if (playingNow && g.ato) {
    const a = g.ato;
    const answers: AtoState["answers"] = {};
    for (const [id, x] of Object.entries(a.answers)) answers[id] = a.revealed || id === viewerId ? x : { hand: "rock", ms: -1 };
    game = { ...game, ato: { ...a, answers } };
  }
  if (playingNow && g.stroop) {
    const st = g.stroop;
    const answers: Record<string, { choice: string; ms: number }> = {};
    for (const [id, a] of Object.entries(st.answers)) answers[id] = st.revealed || id === viewerId ? a : { choice: "", ms: 0 };
    game = { ...game, stroop: { ...st, answers } };
  }
  if (playingNow && g.ladder) game = { ...game, ladder: viewLadder(g.ladder, viewerId) };
  if (playingNow && g.kieta) game = { ...game, kieta: viewKieta(g.kieta, viewerId) };
  if (playingNow && g.relay) game = { ...game, relay: { ...g.relay, explodesAt: 0 } };
  if (g.unubore) {
    const u = g.unubore;
    // Who voted for whom is never shown. Guesses and places only as each is announced.
    const shown = new Set(u.stage === "reveal" ? unuboreOrder(u, g.participants).slice(0, state.phase === "playing" ? u.revealed : undefined) : []);
    const pick = <T,>(m: Record<string, T>) => Object.fromEntries(Object.entries(m).filter(([id]) => shown.has(id) || id === viewerId));
    game = {
      ...game,
      unubore: { ...u, votes: {}, guesses: pick(u.guesses), points: pick(u.points), lo: pick(u.lo), hi: pick(u.hi), decided: Object.keys(u.votes) },
    };
    if (u.stage === "reveal" && viewerId && !shown.has(viewerId)) {
      const un = game.unubore!;
      game = { ...game, unubore: { ...un, points: Object.fromEntries(Object.entries(un.points).filter(([id]) => id !== viewerId)), lo: Object.fromEntries(Object.entries(un.lo).filter(([id]) => id !== viewerId)), hi: Object.fromEntries(Object.entries(un.hi).filter(([id]) => id !== viewerId)) } };
    }
  }
  if (g.approx) {
    const a = g.approx;
    const answers = a.revealed || state.phase !== "playing" ? a.answers : Object.fromEntries(Object.entries(a.answers).filter(([id]) => id === (a.teams ? viewerId && a.teams[viewerId] : viewerId)));
    const items = a.items.map((it, i) => (i < a.index || (i === a.index && (a.revealed || state.phase !== "playing")) ? it : { ...it, answer: -1 }));
    game = { ...game, approx: { ...a, answers, items, decided: Object.keys(a.answers) } };
  }
  if (playingNow && g.warai) {
    const w = g.warai;
    const reader = w.order[w.index];
    // Only the reader sees the line, and only the current one.
    game = { ...game, warai: { ...w, lines: w.lines.map((l, i) => (i === w.index && reader === viewerId ? l : "")) } };
  }
  if (playingNow && g.stealth) {
    const st = g.stealth;
    const picks: Record<string, number> = {};
    if (viewerId && st.picks[viewerId] !== undefined) picks[viewerId] = st.picks[viewerId];
    game = { ...game, stealth: { picks, decided: Object.keys(st.picks) } };
  }
  if (playingNow && g.chicken) {
    // Nobody can tell whether the others have stopped.
    const own = viewerId ? g.chicken.stops[viewerId] : undefined;
    game = { ...game, chicken: { ...g.chicken, bustAt: 0, stops: own === undefined ? {} : { [viewerId!]: own } } };
  }
  if (state.phase === "result" && g.result?.draw) game = { ...game, result: { ...g.result, draw: viewDraw(g.result.draw, viewerId) } };
  return game === g ? state : { ...state, game };
}

/** Keeps who has voted, but hides every choice except the viewer's own. */
function maskVotes(votes: Record<string, string>, viewerId: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [voter, target] of Object.entries(votes)) out[voter] = voter === viewerId ? target : "";
  return out;
}
