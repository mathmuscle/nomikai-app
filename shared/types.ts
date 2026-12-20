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

export type GameType = "timing" | "shiritori";

export type Mode = "solo" | "team";

export interface TimingConfig {
  /** Target seconds, 1-30. 0 means "random" (picked when the game starts). */
  target: number;
  /** How many people lose in solo mode. */
  loserCount: number;
  mode: Mode;
}

export interface ShiritoriConfig {
  mode: Mode;
  /** Seconds each person has to draw. */
  secondsPerTurn: number;
  /** How many times each person draws. */
  rounds: number;
}

export interface ShiritoriTurn {
  playerId: string;
  /** Drawing as a data URL. Hidden from other phones until the right moment. */
  image: string | null;
  /** The secret answer (what the drawer drew). Hidden until the result. */
  word: string | null;
  /** True when the drawer ran out of time or was skipped. */
  missed: boolean;
}

export interface ShiritoriChain {
  team: Team | null;
  /** Drawing order (player ids, repeated for each round). */
  order: string[];
  startWord: string;
  turns: ShiritoriTurn[];
  /** When the current drawer started (ms). */
  turnStartedAt: number;
}

export interface ShiritoriState {
  config: ShiritoriConfig;
  chains: ShiritoriChain[];
}

export type BreakReason = "mismatch" | "n" | "missed";

export interface ShiritoriBreak {
  chain: number;
  turn: number;
  reason: BreakReason;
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

export type PenaltyKind = "random" | "drink" | "custom";

export interface Penalty {
  playerId: string;
  text: string;
  kind: PenaltyKind;
  rerolled: boolean;
}

export interface GameResult {
  rows: TimingResultRow[];
  teams?: TeamResultRow[];
  /** 絵しりとり: where each chain broke. */
  breaks?: ShiritoriBreak[];
  /** 絵しりとり (team): connected links per team. */
  teamLinks?: { team: Team; ok: number; total: number }[];
  winners: string[];
  losers: string[];
  penalties: Penalty[];
}

export type EntryChoice = "join" | "watch";

export interface Game {
  type: GameType;
  /** 時間ぴったりゲーム settings (also holds the mode for every game). */
  config: TimingConfig;
  shiritori: ShiritoriState | null;
  /** Resolved target seconds once the game starts. */
  targetSec: number | null;
  participants: string[];
  records: Record<string, TimingRecord>;
  result: GameResult | null;
  startedAt: number | null;
}

/** 待合室 → 参加確認 → ゲーム選び → ゲーム → 結果 (→ 参加確認 again). */
export type Phase = "lobby" | "entry" | "select" | "playing" | "result";

export type GameSpec = { game: "timing"; config: TimingConfig } | { game: "shiritori"; config: ShiritoriConfig };

export interface RoomSettings {
  /** When true, a loser may choose to drink instead of the penalty. */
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
  /** Who plays in the next game. Kept between rounds so people only change it when they want to. */
  entries: Record<string, EntryChoice>;
  /** Set when the group chose "同じゲームを続ける": starts right after the participation check. */
  pendingGame: GameSpec | null;
}

// ---- Messages ----

export type ClientMessage =
  | { type: "join"; playerId: string; name: string }
  | { type: "setName"; name: string }
  | { type: "setTeam"; team: Team | null }
  | { type: "shuffleTeams" }
  | { type: "setSettings"; settings: Partial<RoomSettings> }
  | { type: "selectGame"; game: "timing"; config: TimingConfig }
  | { type: "selectGame"; game: "shiritori"; config: ShiritoriConfig }
  | { type: "openEntry"; sameGame: boolean }
  | { type: "entry"; choice: EntryChoice }
  | { type: "toSelect" }
  | { type: "startGame" }
  | { type: "timingSubmit"; elapsedMs: number }
  | { type: "closeRound" }
  | { type: "shiritoriSubmit"; image: string; word: string }
  | { type: "reroll" }
  | { type: "penaltyDrink" }
  | { type: "penaltyCustom"; text: string }
  | { type: "toLobby" };

export type ServerMessage =
  | { type: "state"; state: RoomState }
  | { type: "error"; message: string };

export const MAX_PLAYERS = 12;
export const NAME_MAX = 12;
