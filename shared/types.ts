// Types shared by the browser app and the Cloudflare Worker.

export type Team = "A" | "B";

export interface Player {
  id: string;
  name: string;
  team: Team | null;
  connected: boolean;
  joinedAt: number;
}

export interface PlayerStats {
  played: number;
  wins: number;
  losses: number;
}

export type GameType = "timing";

export type Mode = "solo" | "team";

export interface TimingConfig {
  /** Target seconds, 1-30. 0 means "random" (picked when the game starts). */
  target: number;
  /** How many people lose in solo mode. */
  loserCount: number;
  mode: Mode;
}

export interface TimingRecord {
  elapsedMs: number;
}

export interface TimingResultRow {
  playerId: string;
  /** null when the player never stopped the timer. */
  elapsedMs: number | null;
  /** Absolute distance from the target in ms. null when not recorded. */
  diffMs: number | null;
  rank: number;
}

export interface TeamResultRow {
  team: Team;
  /** Average distance from the target in ms over the team's recorded players. */
  avgDiffMs: number | null;
}

export interface Penalty {
  playerId: string;
  text: string;
  rerolled: boolean;
}

export interface GameResult {
  rows: TimingResultRow[];
  teams?: TeamResultRow[];
  winners: string[];
  losers: string[];
  penalties: Penalty[];
}

export type EntryChoice = "join" | "watch";

export interface Game {
  type: GameType;
  config: TimingConfig;
  /** Resolved target seconds once the game starts. */
  targetSec: number | null;
  entries: Record<string, EntryChoice>;
  participants: string[];
  records: Record<string, TimingRecord>;
  result: GameResult | null;
  startedAt: number | null;
}

export type Phase = "lobby" | "entry" | "playing" | "result";

export interface RoomSettings {
  /** When false, penalties never involve drinking. */
  drinkMode: boolean;
}

export interface RoomState {
  code: string;
  createdAt: number;
  expiresAt: number;
  settings: RoomSettings;
  players: Player[];
  phase: Phase;
  game: Game | null;
  stats: Record<string, PlayerStats>;
  gamesPlayed: number;
}

// ---- Messages ----

export type ClientMessage =
  | { type: "join"; playerId: string; name: string }
  | { type: "setName"; name: string }
  | { type: "setTeam"; team: Team | null }
  | { type: "shuffleTeams" }
  | { type: "setSettings"; settings: Partial<RoomSettings> }
  | { type: "selectGame"; game: GameType; config: TimingConfig }
  | { type: "entry"; choice: EntryChoice }
  | { type: "startGame" }
  | { type: "timingSubmit"; elapsedMs: number }
  | { type: "closeRound" }
  | { type: "reroll" }
  | { type: "toLobby" };

export type ServerMessage =
  | { type: "state"; state: RoomState }
  | { type: "error"; message: string };

export const MAX_PLAYERS = 12;
export const NAME_MAX = 12;
