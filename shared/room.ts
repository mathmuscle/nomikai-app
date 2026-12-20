// Pure room logic. The Durable Object calls `applyMessage` for every message
// and broadcasts the new state; keeping it pure makes it easy to test.

import { judgeTiming, maxLosers, resolveTarget, TARGET_MAX } from "./timing";
import { pickPenalty } from "./penalties";
import type { ClientMessage, Game, Player, RoomState, Team } from "./types";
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

    case "selectGame": {
      findPlayer(s, playerId);
      if (s.phase === "playing") throw new RoomError("ゲーム中です");
      if (msg.game !== "timing") throw new RoomError("そのゲームはまだありません");
      const c = msg.config;
      const target = Number.isFinite(c.target) ? Math.round(c.target) : 0;
      const game: Game = {
        type: "timing",
        config: {
          target: target >= 1 && target <= TARGET_MAX ? target : 0,
          loserCount: Math.max(1, Math.round(c.loserCount) || 1),
          mode: c.mode === "team" ? "team" : "solo",
        },
        targetSec: null,
        entries: {},
        participants: [],
        records: {},
        result: null,
        startedAt: null,
      };
      s.game = game;
      s.phase = "entry";
      return s;
    }

    case "entry": {
      findPlayer(s, playerId);
      if (s.phase !== "entry" || !s.game) throw new RoomError("参加を受け付けていません");
      s.game.entries[playerId] = msg.choice === "watch" ? "watch" : "join";
      return s;
    }

    case "startGame": {
      findPlayer(s, playerId);
      const g = s.game;
      if (s.phase !== "entry" || !g) throw new RoomError("参加を受け付けていません");
      const present = new Set(s.players.map((p) => p.id));
      const joined = Object.entries(g.entries)
        .filter(([id, c]) => c === "join" && present.has(id))
        .map(([id]) => id);
      if (joined.length < 2) throw new RoomError("参加者が2人以上必要です");
      if (g.config.mode === "team") {
        const teamOf = (id: string): Team | null => findPlayer(s, id).team;
        if (joined.some((id) => teamOf(id) === null)) throw new RoomError("チーム戦では、参加者全員がチームAかBに入ってください");
        if (!joined.some((id) => teamOf(id) === "A") || !joined.some((id) => teamOf(id) === "B"))
          throw new RoomError("チームAとチームBに1人以上ずつ必要です");
      }
      g.config.loserCount = Math.min(g.config.loserCount, maxLosers(joined.length));
      g.participants = joined;
      g.targetSec = resolveTarget(g.config, ctx.rand);
      g.records = {};
      g.result = null;
      g.startedAt = ctx.now;
      s.phase = "playing";
      return s;
    }

    case "timingSubmit": {
      const g = s.game;
      if (s.phase !== "playing" || !g) throw new RoomError("ゲーム中ではありません");
      if (!g.participants.includes(playerId)) throw new RoomError("このゲームには参加していません");
      if (g.records[playerId]) return s; // first record wins
      const ms = Math.round(Number(msg.elapsedMs));
      if (!Number.isFinite(ms) || ms < 0 || ms > 10 * 60 * 1000) throw new RoomError("記録が不正です");
      g.records[playerId] = { elapsedMs: ms };
      if (g.participants.every((id) => g.records[id])) finishRound(s, ctx);
      return s;
    }

    case "closeRound": {
      findPlayer(s, playerId);
      if (s.phase !== "playing" || !s.game) throw new RoomError("ゲーム中ではありません");
      finishRound(s, ctx);
      return s;
    }

    case "reroll": {
      const r = s.game?.result;
      if (s.phase !== "result" || !r) throw new RoomError("罰ゲームはありません");
      const pen = r.penalties.find((p) => p.playerId === playerId);
      if (!pen) throw new RoomError("あなたの罰ゲームはありません");
      if (pen.rerolled) throw new RoomError("引き直しは1回だけです");
      pen.text = pickPenalty(s.settings.drinkMode, [pen.text], ctx.rand);
      pen.rerolled = true;
      return s;
    }

    case "toLobby": {
      findPlayer(s, playerId);
      if (s.phase === "playing") throw new RoomError("ゲーム中は戻れません。先に「締め切る」を押してください");
      s.phase = "lobby";
      s.game = null;
      return s;
    }
  }
  throw new RoomError("不明な操作です");
}

/** Judges the round, assigns penalties and updates today's stats. */
function finishRound(s: RoomState, ctx: Context) {
  const g = s.game!;
  const judged = judgeTiming(g.config, g.participants, g.records, g.targetSec ?? 0, s.players);
  const used: string[] = [];
  const penalties = judged.losers.map((id) => {
    const text = pickPenalty(s.settings.drinkMode, used, ctx.rand);
    used.push(text);
    return { playerId: id, text, rerolled: false };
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
