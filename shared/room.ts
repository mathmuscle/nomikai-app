// Pure room logic. The Durable Object calls `applyMessage` for every message
// and broadcasts the new state; keeping it pure makes it easy to test.

import { judgeTiming, maxLosers, resolveTarget, TARGET_MAX } from "./timing";
import { CUSTOM_MAX, DRINK_PENALTY, pickPenalty } from "./penalties";
import {
  chainDone,
  currentDrawer,
  judgeShiritori,
  makeChains,
  MIN_PLAYERS as SHIRITORI_MIN,
  ROUND_CHOICES,
  SECONDS_CHOICES,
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
  ngAlive,
  NG_MIN,
  NG_MINUTE_CHOICES,
  startBomb,
  startNg,
  startSurvey,
  startWolf,
  SURVEY_MIN,
  SURVEY_QUESTION_CHOICES,
  tallyWolf,
  WOLF_MIN,
  WOLF_MINUTE_CHOICES,
} from "./party";
import type { ClientMessage, Game, GameSpec, Player, RoomState, Team } from "./types";
import { MAX_PLAYERS, NAME_MAX } from "./types";

export const ROOM_TTL_MS = 24 * 60 * 60 * 1000;

export class RoomError extends Error {}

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
  };
}

export function cleanName(name: string): string {
  const trimmed = (name ?? "").replace(/\s+/g, " ").trim();
  return Array.from(trimmed).slice(0, NAME_MAX).join("");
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
    const candidate = `${name}${i}`;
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
export function applyMessage(state: RoomState, playerId: string, msg: ClientMessage, ctx: Context): RoomState {
  const s: RoomState = structuredClone(state);

  switch (msg.type) {
    case "join": {
      const name = cleanName(msg.name);
      if (!name) throw new RoomError("ニックネームを入力してください");
      const existing = s.players.find((p) => p.id === playerId);
      if (existing) {
        existing.name = uniqueName(s, playerId, name);
        existing.connected = true;
        return s;
      }
      if (s.players.length >= MAX_PLAYERS) throw new RoomError(`この部屋は満員です（最大${MAX_PLAYERS}人）`);
      s.players.push({ id: playerId, name: uniqueName(s, playerId, name), team: null, connected: true, joinedAt: ctx.now });
      s.entries[playerId] ??= "join";
      s.stats[playerId] ??= { played: 0, wins: 0, losses: 0 };
      return s;
    }

    case "setName": {
      const p = findPlayer(s, playerId);
      const name = cleanName(msg.name);
      if (!name) throw new RoomError("ニックネームを入力してください");
      p.name = uniqueName(s, playerId, name);
      return s;
    }

    case "setTeam": {
      const p = findPlayer(s, playerId);
      if (s.phase === "playing") throw new RoomError("ゲーム中はチームを変えられません");
      p.team = msg.team === "A" || msg.team === "B" ? msg.team : null;
      return s;
    }

    case "shuffleTeams": {
      findPlayer(s, playerId);
      if (s.phase === "playing") throw new RoomError("ゲーム中はチームを変えられません");
      const ids = s.players.map((p) => p.id);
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
      return s;
    }

    case "openEntry": {
      findPlayer(s, playerId);
      if (s.phase === "playing") throw new RoomError("ゲーム中です");
      s.pendingGame = msg.sameGame && s.game ? specOf(s.game) : null;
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
      if (s.phase !== "entry") throw new RoomError("参加を受け付けていません");
      if (joinedPlayers(s).length < 2) throw new RoomError("参加者が2人以上必要です");
      s.pendingGame = null;
      s.phase = "select";
      return s;
    }

    case "selectGame": {
      findPlayer(s, playerId);
      if (s.phase !== "select") throw new RoomError("今はゲームを選べません");
      startGame(s, buildGame(msg), ctx);
      return s;
    }

    case "startGame": {
      findPlayer(s, playerId);
      if (s.phase !== "entry" || !s.pendingGame) throw new RoomError("先にゲームを選んでください");
      startGame(s, buildGame(s.pendingGame), ctx);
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
      const chain = g.shiritori.chains.find((c) => currentDrawer(c) === playerId);
      if (!chain) throw new RoomError("今はあなたの番ではありません");
      const image = typeof msg.image === "string" && msg.image.startsWith("data:image/") ? msg.image : null;
      if (image && image.length > 200_000) throw new RoomError("絵のデータが大きすぎます");
      const rawWord = (msg.word ?? "").trim();
      if (rawWord && !validWord(rawWord)) throw new RoomError("答えはひらがなかカタカナで入力してください");
      const word = rawWord ? toHiragana(rawWord) : null;
      chain.turns.push({ playerId, image, word, missed: !image || !word });
      chain.turnStartedAt = ctx.now;
      if (g.shiritori.chains.every(chainDone)) finishRound(s, ctx);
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
      if (msg.type === "ngUndo") {
        n.out = n.out.filter((o) => o.playerId !== msg.target);
        return s;
      }
      if (already) return s;
      n.out.push({ playerId: msg.target, by: playerId, at: ctx.now });
      if (ngAlive(n, g.participants).length <= 1) finishRound(s, ctx);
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

    case "closeRound": {
      findPlayer(s, playerId);
      const g = s.game;
      if (s.phase !== "playing" || !g) throw new RoomError("ゲーム中ではありません");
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
      if (g.survey) {
        finishRound(s, ctx);
        return s;
      }
      if (g.shiritori) {
        // Skip whoever is drawing now (for example, a phone that went offline).
        for (const chain of g.shiritori.chains) {
          const drawer = currentDrawer(chain);
          if (drawer) chain.turns.push({ playerId: drawer, image: null, word: null, missed: true });
          chain.turnStartedAt = ctx.now;
        }
        if (g.shiritori.chains.every(chainDone)) finishRound(s, ctx);
        return s;
      }
      finishRound(s, ctx);
      return s;
    }

    case "reroll": {
      const r = s.game?.result;
      if (s.phase !== "result" || !r) throw new RoomError("罰ゲームはありません");
      const pen = r.penalties.find((p) => p.playerId === playerId);
      if (!pen) throw new RoomError("あなたの罰ゲームはありません");
      if (pen.rerolled) throw new RoomError("引き直しは1回だけです");
      if (pen.kind !== "random") throw new RoomError("ランダムの罰ゲームだけ変更できます");
      pen.text = pickPenalty([pen.text], ctx.rand);
      pen.rerolled = true;
      return s;
    }

    case "penaltyDrink": {
      const pen = myPenalty(s, playerId);
      if (!s.settings.drinkMode) throw new RoomError("この部屋は「飲みなし」です");
      pen.text = DRINK_PENALTY;
      pen.kind = "drink";
      return s;
    }

    case "penaltyCustom": {
      const pen = myPenalty(s, playerId);
      const text = Array.from((msg.text ?? "").replace(/\s+/g, " ").trim()).slice(0, CUSTOM_MAX).join("");
      if (!text) throw new RoomError("罰ゲームの内容を入力してください");
      pen.text = text;
      pen.kind = "custom";
      return s;
    }

    case "toLobby": {
      findPlayer(s, playerId);
      if (s.phase === "playing") throw new RoomError("ゲーム中は戻れません。先に「締め切る」を押してください");
      s.phase = "lobby";
      s.pendingGame = null;
      return s;
    }
  }
  throw new RoomError("不明な操作です");
}

function playing(s: RoomState, type: Game["type"]): Game {
  const g = s.game;
  if (s.phase !== "playing" || !g || g.type !== type) throw new RoomError("ゲーム中ではありません");
  return g;
}

function requireParticipant(g: Game, playerId: string) {
  if (!g.participants.includes(playerId)) throw new RoomError("このゲームには参加していません");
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

function revealSurvey(g: Game) {
  const v = g.survey!;
  v.revealed = true;
  v.history.push({ question: v.questions[v.index], counts: countVotes(v.votes) });
}

/** Players who chose to play in the current participation check. */
export function joinedPlayers(s: RoomState): string[] {
  return s.players.filter((p) => s.entries[p.id] !== "watch").map((p) => p.id);
}

function specOf(g: Game): GameSpec {
  if (g.shiritori) return { game: "shiritori", config: g.shiritori.config };
  if (g.bomb) return { game: "bomb", config: g.bomb.config };
  if (g.wordwolf) return { game: "wordwolf", config: g.wordwolf.config };
  if (g.ngword) return { game: "ngword", config: g.ngword.config };
  if (g.survey) return { game: "survey", config: g.survey.config };
  return { game: "timing", config: g.config };
}

/** Minimum players for each game. */
export const MIN_PLAYERS_BY_GAME: Record<Game["type"], number> = {
  timing: 2,
  shiritori: SHIRITORI_MIN,
  bomb: 2,
  wordwolf: WOLF_MIN,
  ngword: NG_MIN,
  survey: SURVEY_MIN,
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
          secondsPerTurn: SECONDS_CHOICES.includes(c.secondsPerTurn) ? c.secondsPerTurn : 60,
          rounds: ROUND_CHOICES.includes(c.rounds) ? c.rounds : 1,
        },
        chains: [],
      },
    };
  }
  const solo = { ...base, config: { target: 0, loserCount: 1, mode: "solo" as const }, shiritori: null };
  // Placeholder states hold the config; startGame fills in the rest.
  if (spec.game === "bomb")
    return { ...solo, type: "bomb", bomb: { config: { tiles: choose(spec.config.tiles, BOMB_TILE_CHOICES, 16) }, order: [], bomb: null, opened: [] } };
  if (spec.game === "wordwolf")
    return { ...solo, type: "wordwolf", wordwolf: { ...startWolf({ talkMinutes: choose(spec.config.talkMinutes, WOLF_MINUTE_CHOICES, 3) }, [], 0, () => 0) } };
  if (spec.game === "ngword")
    return { ...solo, type: "ngword", ngword: { config: { minutes: choose(spec.config.minutes, NG_MINUTE_CHOICES, 10) }, words: {}, out: [], endsAt: 0 } };
  if (spec.game === "survey")
    return {
      ...solo,
      type: "survey",
      survey: { config: { questions: choose(spec.config.questions, SURVEY_QUESTION_CHOICES, 3) }, questions: [], index: 0, votes: {}, revealed: false, history: [] },
    };
  throw new RoomError("そのゲームはまだありません");
}

/** Checks the player count and teams, then starts the game with everyone who chose to play. */
function startGame(s: RoomState, g: Game, ctx: Context) {
  const joined = joinedPlayers(s);
  const minPlayers = MIN_PLAYERS_BY_GAME[g.type] ?? 2;
  if (joined.length < minPlayers) throw new RoomError(`このゲームは参加者が${minPlayers}人以上必要です`);
  if (g.config.mode === "team") {
    const teamOf = (id: string): Team | null => findPlayer(s, id).team;
    if (joined.some((id) => teamOf(id) === null)) throw new RoomError("チーム戦では、参加者全員がチームAかBに入ってください");
    if (!joined.some((id) => teamOf(id) === "A") || !joined.some((id) => teamOf(id) === "B"))
      throw new RoomError("チームAとチームBに1人以上ずつ必要です");
    if (g.type === "shiritori" && ["A", "B"].some((t) => joined.filter((id) => teamOf(id) === t).length < 2))
      throw new RoomError("絵しりとりのチーム戦は、各チーム2人以上必要です");
  }
  g.config.loserCount = Math.min(g.config.loserCount, maxLosers(joined.length));
  g.participants = joined;
  g.targetSec = g.type === "timing" ? resolveTarget(g.config, ctx.rand) : null;
  if (g.shiritori) g.shiritori.chains = makeChains(g.shiritori.config, joined, s.players, ctx.now, ctx.rand);
  if (g.bomb) g.bomb = startBomb(g.bomb.config, joined, ctx.rand);
  if (g.wordwolf) g.wordwolf = startWolf(g.wordwolf.config, joined, ctx.now, ctx.rand);
  if (g.ngword) g.ngword = startNg(g.ngword.config, joined, ctx.now, ctx.rand);
  if (g.survey) g.survey = startSurvey(g.survey.config, ctx.rand);
  g.startedAt = ctx.now;
  s.game = g;
  s.pendingGame = null;
  s.phase = "playing";
}

function myPenalty(s: RoomState, playerId: string) {
  const r = s.game?.result;
  if (s.phase !== "result" || !r) throw new RoomError("罰ゲームはありません");
  const pen = r.penalties.find((p) => p.playerId === playerId);
  if (!pen) throw new RoomError("あなたの罰ゲームはありません");
  return pen;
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
            : judgeTiming(g.config, g.participants, g.records, g.targetSec ?? 0, s.players);
  const used: string[] = [];
  const penalties = judged.losers.map((id) => {
    const text = pickPenalty(used, ctx.rand);
    used.push(text);
    return { playerId: id, text, kind: "random" as const, rerolled: false };
  });
  g.result = { ...judged, penalties };
  for (const id of g.participants) {
    const st = (s.stats[id] ??= { played: 0, wins: 0, losses: 0 });
    st.played++;
    if (judged.winners.includes(id)) st.wins++;
    if (judged.losers.includes(id)) st.losses++;
  }
  s.gamesPlayed++;
  s.phase = "result";
}

/**
 * What one phone may see. Secrets stay hidden until the result:
 * 絵しりとり answers and older drawings, the bomb's tile, other players' ワードウルフ words
 * and who the wolf is, your own NGワード, and who voted for whom in 匿名アンケート (never shown).
 */
export function publicView(state: RoomState, viewerId: string | null = null): RoomState {
  const g = state.game;
  if (!g) return state;
  const playingNow = state.phase === "playing";
  let game: Game = g;
  if (playingNow && g.shiritori) {
    game = {
      ...g,
      shiritori: {
        ...g.shiritori,
        chains: g.shiritori.chains.map((c) => ({
          ...c,
          turns: c.turns.map((t, i) => ({ ...t, word: null, image: i === c.turns.length - 1 ? t.image : null })),
        })),
      },
    };
  }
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
  if (playingNow && g.ngword) {
    const words: Record<string, string | null> = { ...g.ngword.words };
    if (viewerId && viewerId in words) words[viewerId] = null;
    game = { ...g, ngword: { ...g.ngword, words } };
  }
  if (g.survey) game = { ...g, survey: { ...g.survey, votes: maskVotes(g.survey.votes, viewerId) } };
  return game === g ? state : { ...state, game };
}

/** Keeps who has voted, but hides every choice except the viewer's own. */
function maskVotes(votes: Record<string, string>, viewerId: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [voter, target] of Object.entries(votes)) out[voter] = voter === viewerId ? target : "";
  return out;
}
