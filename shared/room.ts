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

    case "closeRound": {
      findPlayer(s, playerId);
      const g = s.game;
      if (s.phase !== "playing" || !g) throw new RoomError("ゲーム中ではありません");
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

/** Players who chose to play in the current participation check. */
export function joinedPlayers(s: RoomState): string[] {
  return s.players.filter((p) => s.entries[p.id] !== "watch").map((p) => p.id);
}

function specOf(g: Game): GameSpec {
  return g.shiritori ? { game: "shiritori", config: g.shiritori.config } : { game: "timing", config: g.config };
}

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
  throw new RoomError("そのゲームはまだありません");
}

/** Checks the player count and teams, then starts the game with everyone who chose to play. */
function startGame(s: RoomState, g: Game, ctx: Context) {
  const joined = joinedPlayers(s);
  const minPlayers = g.type === "shiritori" ? SHIRITORI_MIN : 2;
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
 * What phones may see. During 絵しりとり, answers stay secret and only the latest drawing
 * of each chain is sent (the next drawer needs it); everything is revealed in the result.
 */
export function publicView(state: RoomState): RoomState {
  const g = state.game;
  if (state.phase !== "playing" || !g?.shiritori) return state;
  return {
    ...state,
    game: {
      ...g,
      shiritori: {
        ...g.shiritori,
        chains: g.shiritori.chains.map((c) => ({
          ...c,
          turns: c.turns.map((t, i) => ({ ...t, word: null, image: i === c.turns.length - 1 ? t.image : null })),
        })),
      },
    },
  };
}
