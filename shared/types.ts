// Types shared by the browser app and the Cloudflare Worker.

import type { SeenLists } from "./seen";
import type { SkAct, SkConfig, SkState, SkType } from "./shinken";

export type Team = "A" | "B";

export interface Player {
  id: string;
  name: string;
  team: Team | null;
  connected: boolean;
  joinedAt: number;
  /** When their phone went offline. Not set while it is connected. */
  awaySince?: number;
}

export interface PlayerStats {
  played: number;
  wins: number;
  losses: number;
  /** How many times each game was played. Missing in rooms made before this was counted. */
  games?: Partial<Record<GameType, number>>;
}

export type GameType = "timing" | "shiritori" | "bomb" | "wordwolf" | "ngword" | "survey" | "number" | "kokon" | "gesture" | "katakana" | "hitokoto" | "quiz" | "match" | "mash" | "liar" | "tel" | "yamanote" | "yubi" | "roulette" | "hilo" | "kuji" | "janken" | "poker" | "chicken" | "pittari" | "warai" | "stealth" | "chinchiro" | "king" | "relay" | "nyokki" | "unubore" | "approx" | "tilt" | "banana" | "stroop" | "numtouch" | "stack" | "slot" | "daruma" | "ato" | "memory" | "bingo" | "maru" | "sugo" | "defuse" | "hoi" | "baba" | "nana" | "doubt" | "daifugo" | "umigame" | "traitor" | "mahjong" | "kieta" | "hikari" | "ladder" | "clap" | "echo" | "dotchi" | "dareno" | "paint" | SkType;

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
  /** Time limit for the whole chain (each team), 1-10 minutes. Players keep taking turns until it runs out. */
  minutes: number;
}

export interface ShiritoriTurn {
  playerId: string;
  /** Drawing as a data URL. Hidden from other phones until the right moment. */
  image: string | null;
  /** The secret answer (what the drawer drew). Hidden until the result. */
  word: string | null;
  /** True when the drawer ran out of time or was skipped. */
  missed: boolean;
  /** True when the drawer used their one pass. The turn holds no drawing and is never a break. */
  passed?: boolean;
}

export interface ShiritoriChain {
  team: Team | null;
  /** Drawing order (player ids). It repeats until the time runs out. */
  order: string[];
  startWord: string;
  turns: ShiritoriTurn[];
  /** When the current drawer started (ms). */
  turnStartedAt: number;
}

export interface ShiritoriState {
  config: ShiritoriConfig;
  chains: ShiritoriChain[];
  /** When the time limit ends (ms, server clock). */
  endsAt: number;
}

export type BreakReason = "mismatch" | "n" | "missed";

export interface ShiritoriBreak {
  chain: number;
  turn: number;
  reason: BreakReason;
}

// ---- ドキドキ爆弾 ----
export interface BombConfig {
  tiles: number;
}
export interface BombState {
  config: BombConfig;
  order: string[];
  /** Index of the bomb tile. Hidden from phones until it goes off. */
  bomb: number | null;
  opened: { tile: number; playerId: string }[];
}

// ---- ワードウルフ ----
export interface WolfConfig {
  talkMinutes: number;
  /** How many different words are dealt. 2 (when missing): the wolves share one. 3: two wolves, each with their own. */
  topics?: number;
}
export type WolfStage = "talk" | "vote" | "guess" | "done";
export interface WolfState {
  config: WolfConfig;
  stage: WolfStage;
  /** Each player's word. A phone sees only its own word until the end. */
  words: Record<string, string | null>;
  /** Wolf ids. Hidden until the end. */
  wolves: string[];
  majorityWord: string | null;
  /** The wolves' word. With three words, the first wolf's; `words` has them all. */
  minorityWord: string | null;
  talkEndsAt: number;
  votes: Record<string, string>;
  /** Who was voted out (null when the vote tied). */
  votedOut: string | null;
  wolfGuess: string | null;
}

// ---- NGワード ----
/** team: everyone knows the teams. secret: teams are drawn at the start and each phone knows only its own. */
export type NgMode = "solo" | "team" | "secret";
export interface NgConfig {
  minutes: number;
  mode?: NgMode;
}
export interface NgState {
  config: NgConfig;
  /** Each player's NG word. A phone never sees its own until the end, nor its team's when the teams are open. */
  words: Record<string, string | null>;
  out: { playerId: string; by: string; at: number }[];
  /** null: 個人戦. With secret teams a phone gets only its own team and the ones already shown. */
  teams?: Record<string, Team> | null;
  /** Secret teams: whose team everyone has seen. It stays shown when an アウト is taken back. */
  shown?: string[];
  endsAt: number;
  /** 1人負けたら終わり: someone is out, and the game ends then unless it is taken back. */
  closeAt?: number | null;
}

// ---- 匿名アンケート ----
export interface SurveyConfig {
  questions: number;
}
export interface SurveyState {
  config: SurveyConfig;
  questions: string[];
  index: number;
  /** Votes for the current question: voter → target. Only the count is shown until reveal. */
  votes: Record<string, string>;
  revealed: boolean;
  /** Results of finished questions: target → votes. */
  history: { question: string; counts: Record<string, number> }[];
}

// ---- 価値観ナンバー ----
export interface NumberConfig {
  minutes: number;
}
export interface NumberState {
  config: NumberConfig;
  topic: string;
  /** Each player's secret number (1-100). A phone sees only its own until the end. */
  numbers: Record<string, number | null>;
  /** pick: choosing one of 3 topics; the talk timer starts once a topic is chosen. */
  stage: "pick" | "talk" | "arrange" | "done";
  topicChoices?: string[];
  talkEndsAt: number;
  /** The order the group agreed on, largest first. Anyone can edit it. */
  order: string[];
}

// ---- 古今東西 ----
export interface KokonConfig {
  seconds: number;
}
export interface KokonState {
  config: KokonConfig;
  topic: string;
  order: string[];
  /** How many answers have been given; the current player is order[count % order.length]. */
  count: number;
  turnEndsAt: number;
  loser: string | null;
}

// ---- ジェスチャー当て ----
export interface GestureConfig {
  mode: Mode;
  seconds: number;
}
export interface GestureTurn {
  playerId: string;
  correct: string[];
  /** 個人戦: who guessed each of `correct`, in the same order. */
  guessedBy?: (string | null)[];
  passed: string[];
}
export interface GestureState {
  config: GestureConfig;
  order: string[];
  turns: GestureTurn[];
  /** Index into order of who is acting. */
  current: number;
  stage: "ready" | "acting";
  endsAt: number;
  /** The topic being acted now. Only the actor's phone sees it. */
  topic: string | null;
  deck: string[];
}

// ---- カタカナ禁止説明 ----
export interface KatakanaConfig {
  mode: Mode;
  seconds: number;
}
export interface KatakanaTurn {
  playerId: string;
  /** Guessed words, with who guessed each (個人戦). */
  correct: { topic: string; by: string | null }[];
  /** Words lost by saying a カタカナ word, with who caught it. */
  outs: { topic: string; by: string }[];
  passed: string[];
}
export interface KatakanaState {
  config: KatakanaConfig;
  order: string[];
  turns: KatakanaTurn[];
  /** Index into order of who is speaking. */
  current: number;
  stage: "ready" | "talking";
  endsAt: number;
  /** The word being described now. Only the speaker's phone sees it. */
  topic: string | null;
  topicAt: number;
  /** Goes up with every new word, so a tap meant for the word before is ignored. */
  seq: number;
  /** The アウト that brought up the current word. Whoever tapped it can still take it back. */
  lastOut: { topic: string; by: string } | null;
  deck: string[];
}

// ---- ひとこと演技当て ----
export interface HitokotoConfig {
  mode: Mode;
  /** How many times everyone acts. */
  rounds: number;
}
/** What one person acts. Everything is new for the next one, so nobody gains from having heard the others. */
export interface HitokotoTopic {
  /** The only words the actor may say. */
  phrase: string;
  feelings: string[];
  /** Index into feelings. -1 on phones that may not know it yet. */
  answer: number;
}
export interface HitokotoState {
  config: HitokotoConfig;
  order: string[];
  /** One for each turn. */
  topics: HitokotoTopic[];
  /** Counts on through all rounds. */
  turn: number;
  /** What each person chose, as an index into feelings. Until the reveal, -1 for everyone else's. */
  votes: Record<string, number>;
  revealed: boolean;
  scores: Record<string, number>;
  /** Turns that were played (not the skipped ones). */
  history: { actor: string; phrase: string; feeling: string; right: string[] }[];
}

// ---- あの人はどっち？ ----
export interface DotchiConfig {
  /** How many times everyone is the one being guessed. */
  rounds: number;
}
export interface DotchiState {
  config: DotchiConfig;
  order: string[];
  questions: { q: string; choices: [string, string] }[];
  /** The question showing now. Moves on with every turn and every swap. */
  at: number;
  /** Counts on through all rounds. */
  turn: number;
  /** The person being guessed has already had another question this turn. */
  swapped: boolean;
  /** 0 or 1: their own answer for the person being guessed, a guess for the others. Until the reveal, -1 for everyone else's. */
  picks: Record<string, number>;
  revealed: boolean;
  scores: Record<string, number>;
  /** Turns that were played (not the skipped ones). */
  history: { star: string; q: string; answer: string; right: string[] }[];
}

// ---- これ誰の話？ ----
export interface DarenoConfig {
  /** How many topics. */
  rounds: number;
}
export interface DarenoItem {
  text: string;
  /** More than one when people wrote the same. Before the reveal, phones get only their own person here. */
  authors: string[];
}
export interface DarenoState {
  config: DarenoConfig;
  topics: string[];
  /** The topic showing now. Moves on with every round and every swap. */
  at: number;
  round: number;
  /** This round has already had another topic. */
  swapped: boolean;
  stage: "write" | "guess";
  /** Others' answers are "" on the phones. */
  answers: Record<string, string>;
  /** People rewriting their answer: the writing doesn't close on them. */
  editing: string[];
  /** The answers of this round, in the order they come up. */
  items: DarenoItem[];
  index: number;
  /** Whose answers haven't come up yet, this one included: the names to choose from. */
  left: string[];
  /** Who each person thinks it was. The writer's is only for show. Until the reveal, "" for everyone else's. */
  picks: Record<string, string>;
  revealed: boolean;
  scores: Record<string, number>;
  /** right: null when it was the last one left and nobody had to guess. */
  history: { topic: string; text: string; authors: string[]; right: string[] | null }[];
}

// ---- 早押しクイズ ----
export interface QuizConfig {
  mode: Mode;
  questions: number;
}
export interface QuizQuestion {
  q: string;
  choices: string[];
  /** Index of the right choice. Hidden until the question is revealed. */
  answer: number | null;
}
export interface QuizState {
  config: QuizConfig;
  questions: QuizQuestion[];
  index: number;
  /** When the question appears. From the 2nd question on, 3 seconds after 次の問題へ. */
  askedAt: number;
  /** This question's answers: player → choice and time taken. Others' choices hidden until reveal. */
  answers: Record<string, { choice: number; ms: number }>;
  revealed: boolean;
  scores: Record<string, number>;
  /** Everyone's answers to each closed question, for the review at the end. */
  history: Record<string, { choice: number; ms: number }>[];
}

// ---- 以心伝心 ----
export interface MatchConfig {
  mode: Mode;
  rounds: number;
}
export interface MatchState {
  config: MatchConfig;
  topics: string[];
  index: number;
  /** This round's answers (normalized). Others' are hidden until reveal. */
  answers: Record<string, string>;
  /** Players rewriting an answer they already sent. The round stays open for them. Missing in rooms saved before this existed. */
  editing?: string[];
  revealed: boolean;
  scores: Record<string, number>;
  /** Finished rounds: topic and each player's answer. */
  history: { topic: string; answers: Record<string, string> }[];
}

// ---- 連打バトル ----
export interface MashConfig {
  mode: Mode;
  seconds: number;
}
export interface MashState {
  config: MashConfig;
  /** Tapping starts after a 3-second countdown. */
  startsAt: number;
  endsAt: number;
  counts: Record<string, number>;
}

// ---- ウソつき自己紹介 ----
export interface LiarConfig {
  statements: number;
}
export interface LiarEntry {
  statements: string[];
  /** Index of the lie. -1 when hidden. */
  lie: number;
}
export interface LiarState {
  config: LiarConfig;
  stage: "write" | "vote" | "reveal";
  entries: Record<string, LiarEntry | null>;
  order: string[];
  /** Whose statements are being guessed (index into order). */
  index: number;
  votes: Record<string, number>;
  scores: Record<string, number>;
}

// ---- お絵かき伝言ゲーム ----
export interface TelConfig {
  seconds: number;
}
export interface TelStep {
  playerId: string;
  kind: "draw" | "guess";
  image: string | null;
  word: string | null;
}
export interface TelState {
  config: TelConfig;
  /** The first topic. Only the first drawer sees it until the end. */
  topic: string | null;
  order: string[];
  steps: TelStep[];
  turnStartedAt: number;
}

// ---- 山手線ゲーム ----
export interface YamanoteConfig {
  dummy?: number;
}
export interface YamanoteState {
  config: YamanoteConfig;
  topic: string;
  count: number;
  losers?: string[];
}

// ---- 指スマ ----
export interface YubiConfig {
  dummy?: number;
}
export interface YubiState {
  config: YubiConfig;
  winners: string[];
  losers: string[];
}

// ---- ルーレット指名 ----
export interface RouletteConfig {
  dummy?: number;
}
export interface RouletteSpin {
  playerId: string;
  purpose: string;
  /** What the person has to do, when the purpose is 罰ゲーム. They can change it until the next spin. */
  penalty?: Penalty;
  /** When the name is shown (after the 5-second countdown). */
  revealAt: number;
}
export interface RouletteState {
  config: RouletteConfig;
  spins: RouletteSpin[];
}

// ---- ハイ＆ロー ----
export type HiloGuess = "high" | "low";
export interface HiloTurn {
  playerId: string;
  from: number;
  to: number;
  guess: HiloGuess | null;
  out: boolean;
}
export interface HiloState {
  /** The number the player whose turn it is guesses against (the previous player's, or a new one after an A or a K). */
  current: number;
  /** Hidden from phones. */
  deck: number[];
  /** Turns played so far, counting from 1. */
  round: number;
  alive: string[];
  /** Whose turn it is. */
  turn: string;
  stage: "guess" | "reveal";
  endsAt: number;
  history: HiloTurn[];
  /** Turn on which each knocked-out player dropped. */
  outRound: Record<string, number>;
}

// ---- くじ引き ----
export interface KujiConfig {
  hits: number;
  misses: number;
}
export type KujiCard = "hit" | "miss" | "safe";
export interface KujiState {
  config: KujiConfig;
  /** One card per player, laid out face down. Phones see only the card they drew (null for the rest). */
  deck: (KujiCard | null)[];
  /** Which card each player drew (first come, first served). */
  picks: Record<string, number>;
}

// ---- ジャンケン大会 ----
export type Hand = "rock" | "scissors" | "paper";
export interface JankenConfig {
  /** win = 勝ち残り, lose = 負け残り, rank = 順位決め (winners and losers keep playing within their group) */
  rule: "win" | "lose" | "rank";
  /** 親 対 全員: everyone plays against one person's hand. Not for 順位決め. */
  oya?: boolean;
}
export interface JankenState {
  config: JankenConfig;
  /** 親 対 全員: the one everybody plays against. Never in `alive`, and neither wins nor loses. */
  oya?: string;
  alive: string[];
  hands: Record<string, Hand>;
  stage: "pick" | "reveal";
  round: number;
  endsAt: number;
  /** groups: 順位決め only, the groups that played this round. */
  history: { hands: Record<string, Hand>; out: string[]; groups?: string[][] }[];
  outRound: Record<string, number>;
  /** 順位決め: players grouped by place, best first. A group of one has its place settled. */
  groups?: string[][];
  /** Phones only: who still has to choose. */
  waiting?: string[];
}

// ---- インディアンポーカー ----
export interface PokerState {
  /** Each phone gets only its own number while playing (0 for the others). */
  cards: Record<string, number>;
  /** Times each player swapped their number (up to 2). */
  swaps: Record<string, number>;
  /** Players who pressed 勝負. */
  ready: string[];
}

// ---- ぴったり合計 ----
export interface PittariConfig {
  mode: Mode;
}
export interface PittariGroup {
  /** null for 全員. */
  team: Team | null;
  members: string[];
  target: number;
  /** This try's secret numbers (1〜10). Phones see only their own until revealed. */
  picks: Record<string, number>;
  revealed: boolean;
  /** Hit the target exactly. */
  done: boolean;
  tries: { picks: Record<string, number>; sum: number }[];
  /** Phones only: who has chosen this try. */
  decided?: string[];
}
export interface PittariState {
  config: PittariConfig;
  groups: PittariGroup[];
  /** Players caught talking (they lose). */
  talkers: string[];
}

// ---- 笑ったら負け ----
/** Settings of games whose only choice is 個人戦 or チーム戦. Missing means 個人戦. */
export interface ModeConfig {
  mode?: Mode;
}

/** One side of a チーム戦, in turn order. */
export interface TeamMembers {
  team: Team;
  members: string[];
}

export interface WaraiState {
  /** チーム戦: who is on which side. The teams take turns reading, and only the other team may laugh. */
  teams?: Record<string, Team> | null;
  /** Reading order; everyone reads once (in チーム戦 a smaller team goes round again). */
  order: string[];
  index: number;
  /** Lines in the order they come up. Phones see only the reader's current line (to the reader). */
  lines: string[];
  /** How many times each player laughed. */
  laughs: Record<string, number>;
}

// ---- ステルス数字 ----
export interface StealthState {
  /** Secret numbers (1〜10). Phones see only their own until the result. */
  picks: Record<string, number>;
  /** Phones only: who has chosen. */
  decided?: string[];
}

// ---- チンチロ ----
export interface Hand3 {
  kind: "pinzoro" | "zorome" | "shigoro" | "me" | "none" | "hifumi";
  /** ゾロ目: the number. 目: the odd die. */
  value: number;
}
export interface ChinchiroRound {
  parent: string;
  bets: Record<string, number>;
  rolls: Record<string, number[][]>;
  /** Points each player gained or lost this round. */
  deltas: Record<string, number>;
}
export interface ChinchiroState {
  /** Who is the parent in each round (everyone once; twice round with 2〜3 players). */
  parents: string[];
  round: number;
  /** bet: children set bets. children: children roll. parent: parent rolls last. settle: points moved. */
  stage: "bet" | "children" | "parent" | "settle";
  bets: Record<string, number>;
  /** Each player's rolls this round (up to 3, until a hand comes up). */
  rolls: Record<string, number[][]>;
  scores: Record<string, number>;
  history: ChinchiroRound[];
}

// ---- 王様ゲーム ----
export interface KingState {
  round: number;
  king: string;
  /** Everyone but the king gets a secret number. Phones see only their own. */
  numbers: Record<string, number>;
  /** The suggested command with {a} / {b} where the king's picks go; only the king sees it until announced. */
  draft: string;
  /** The command the king announced this round. */
  command: string | null;
}

// ---- 時限爆弾リレー ----
export interface RelayState {
  /** チーム戦: the bomb goes back and forth between the teams. The team listed first starts. */
  teams?: TeamMembers[] | null;
  order: string[];
  holder: string;
  topic: string;
  passes: number;
  startedAt: number;
  /** Hidden from phones until the result. */
  explodesAt: number;
}

// ---- たけのこニョッキ ----
export interface NyokkiState {
  losers: string[];
}

// ---- 傾けバランス ----
/** Ball position (the edge of the full-size circle is 1) and the direction the wind blows toward, in radians. */
export interface TiltPos {
  x: number;
  y: number;
  wind: number;
}
export interface TiltState {
  /** チーム戦: who is on which side. */
  teams?: Record<string, Team> | null;
  /** ready: everyone taps 準備OK (and allows the tilt sensor). play: countdown then balancing. */
  stage: "ready" | "play";
  ready: string[];
  startAt: number;
  endsAt: number;
  /** In falling order; ms = how long they held on. */
  falls: { id: string; ms: number }[];
}

// ---- マジカルバナナ ----
export interface BananaState {
  word: string;
  round: number;
  losers: string[];
}

// ---- 色だまし ----
export interface StroopQuestion {
  /** Color ids: the word shown, the ink it's drawn in (the answer), and 4 buttons. */
  word: string;
  ink: string;
  choices: string[];
}
export interface StroopState {
  config: { questions: number };
  index: number;
  /** Phones show it from showAt. */
  q: StroopQuestion;
  showAt: number;
  endsAt: number;
  /** ms = time from showAt. Others' choices are hidden until revealed. */
  answers: Record<string, { choice: string; ms: number }>;
  revealed: boolean;
  scores: Record<string, number>;
}

// ---- 手拍子リレー ----
/** away: the phone had lost its connection, which is nobody's mistake. */
export interface ClapOut {
  id: string;
  why: "early" | "late" | "miss" | "foul" | "away";
  /** early and late: by how much. */
  ms?: number;
}
export interface ClapState {
  /** practice: everyone claps on every beat, which shows how late each phone and person is. */
  stage: "practice" | "run" | "out";
  /** Server time of the first beat of this stage. */
  startAt: number;
  order: string[];
  /** Still in, in turn order from whoever starts this run. */
  alive: string[];
  /** ms to take away from each person's taps. null: practised too little to tell. */
  lags: Record<string, number | null>;
  run: number;
  /** Decides where the light turns round (see clapBeats). */
  seed: number;
  /** Beat number → how far off the tap was. */
  hits: Record<number, number>;
  /** Taps on someone else's turn. */
  fouls: { id: string; beat: number }[];
  /** Beats before this one are settled. */
  judged: number;
  outs: ClapOut[];
}

// ---- まねっこリズム ----
export interface EchoConfig {
  rounds: number;
}
export interface EchoState {
  config: EchoConfig;
  /** Who makes the rhythm, in turn. */
  order: string[];
  index: number;
  /** copy: the rhythm is played at listenAt, then everyone copies it from copyAt. */
  stage: "make" | "copy" | "reveal";
  /** ms from the first tap. */
  pattern: number[];
  listenAt: number;
  copyAt: number;
  endsAt: number;
  /** lined: their taps moved to where they fit the pattern best. ms: how far off per tap. */
  copies: Record<string, { ms: number; lined: number[] }>;
  history: { leader: string; scores: Record<string, number> }[];
}

// ---- 数字タッチ ----
/** チーム戦: 1〜20 are dealt out among the team, and they touch them in order together. */
export interface NumTouchTeam extends TeamMembers {
  /** Everyone's numbers, in the order they show on that phone. */
  hands: Record<string, number[]>;
  next: number;
  misses: number;
  /** After a wrong number nobody in the team can touch until then. */
  lockedUntil: number;
  doneAt: number | null;
}

export interface NumTouchState {
  teams?: NumTouchTeam[] | null;
  /** Same shuffled 1〜20 on every phone. */
  layout: number[];
  startAt: number;
  endsAt: number;
  /** ms from startAt to touching the last number, plus a second for every miss. */
  times: Record<string, number>;
  /** Wrong numbers touched by everyone who has finished. */
  misses: Record<string, number>;
}

// ---- スマホ積み木 ----
export interface StackConfig {
  mode: Mode;
  /** チーム戦 only. true: each team builds its own tower and the higher one wins. false: one tower, teams alternating. */
  race?: boolean;
}
export interface StackState {
  order: string[];
  /** チーム戦: who drops for each team, in turn order. The team listed first starts. null in 個人戦. */
  teams?: { team: Team; members: string[] }[] | null;
  /** Turn count; stackHolder() says whose turn it is. */
  turn: number;
  /** Bottom first. x and w are out of 100. */
  blocks: { x: number; w: number; by: string; perfect?: boolean }[];
  turnStartAt: number;
  turnEndsAt: number;
  /** One back-and-forth of the moving block, in ms. Shorter as the tower grows. */
  periodMs: number;
  collapsed: { id: string; x: number } | null;
}
/** チーム戦 with a tower per team: both build at the same time. */
export interface StackRaceState {
  towers: { team: Team; tower: StackState }[];
}

// ---- スロット勝負 ----
export interface SlotState {
  /** Each player's finished spins (3 reels each). */
  spins: Record<string, string[][]>;
}

// ---- だるまさんストップ ----
export interface DarumaState {
  startAt: number;
  endsAt: number;
  /** ms after startAt when the light flips; green first. */
  switches: number[];
  progress: Record<string, number>;
  resets: Record<string, number>;
  /** ms from startAt to reaching the goal. */
  finished: Record<string, number>;
}

// ---- 後出しジャンケン ----
export interface AtoState {
  config: { questions: number };
  index: number;
  q: { hand: Hand; order: "win" | "lose" | "draw"; answer: Hand };
  showAt: number;
  endsAt: number;
  answers: Record<string, { hand: Hand; ms: number }>;
  revealed: boolean;
  scores: Record<string, number>;
}

// ---- みんなで神経衰弱 ----
export interface MemoryState {
  /** Cards like "S1" (see cards.ts). Phones only see faces that are up or taken; the rest are "". */
  deck: string[];
  /** card index → who took it. */
  owner: Record<number, string>;
  /** Up to 2 cards face up this turn. */
  flipped: number[];
  order: string[];
  turn: number;
  /** show: a miss is on screen until hideAt. */
  stage: "pick" | "show";
  hideAt: number;
  turnEndsAt: number;
}

// ---- 5×5ビンゴ ----
export interface BingoState {
  /** 25 cells, 0 = free center. Phones see only their own card. */
  cards: Record<string, number[]>;
  /** Call order; the first `called` numbers have been called. */
  order: number[];
  called: number;
  calledAt: number;
  /** Numbers each player has marked themselves. */
  marks: Record<string, number[]>;
  /** Call count when each player got their first line. */
  bingoAt: Record<string, number>;
  /** Phones only: how many still have to mark the current number, and who is one short of a line. */
  waiting?: number;
  reaches?: string[];
}

// ---- ○×サバイバル ----
export interface MaruState {
  items: { q: string; a: boolean; note: string }[];
  index: number;
  /** Everyone sees these live, so they can watch each other waver. */
  answers: Record<string, boolean>;
  /** The answer to the current question is on show. */
  revealed: boolean;
  /** End of the answering time. */
  endsAt: number;
  /** Player → index of the question that knocked them out. */
  out: Record<string, number>;
  /** Everyone's answers to each question asked. */
  history: Record<string, boolean>[];
}

// ---- 消えたのはどれ？ ----
export interface KietaQuestion {
  /** Names of the pictures, in the order they lie on the screen. */
  before: string[];
  /** The same without one, in a new order. */
  after: string[];
  /** The answer. "" on phones until it is shown. */
  missing: string;
  choices: string[];
}
export interface KietaState {
  config: { questions: number };
  index: number;
  q: KietaQuestion;
  /** The pictures show from lookAt to hideAt; the question starts at askAt. */
  lookAt: number;
  hideAt: number;
  askAt: number;
  endsAt: number;
  /** ms = time from askAt. Others' choices are hidden until revealed. */
  answers: Record<string, { choice: string; ms: number }>;
  revealed: boolean;
  scores: Record<string, number>;
}

// ---- 1文字チェンジ ----
export interface LadderPuzzle {
  start: string;
  goal: string;
  /** One shortest way, start and goal included. Until the answer is shown, phones get "" for each word (but the hint). */
  path: string[];
  /** The letters to choose from. */
  letters: string[];
}
export interface LadderState {
  config: { mode: Mode; questions: number };
  puzzles: LadderPuzzle[];
  index: number;
  /** チーム戦: hands = the letters each member can put in. */
  teams: (TeamMembers & { hands: Record<string, string[]> })[] | null;
  askAt: number;
  hintAt: number;
  endsAt: number;
  hinted: boolean;
  revealed: boolean;
  /** Everything below is kept per person, or per team ("A", "B") in チーム戦. */
  /** The words so far, from the start on. */
  trails: Record<string, string[]>;
  /** The last try that is not a word. `count` goes up with each. */
  misses: Record<string, { word: string; by: string; count: number }>;
  /** ms from askAt to reaching the goal. */
  doneAt: Record<string, number>;
  scores: Record<string, number>;
}

// ---- 塗り合いバトル ----
export interface PaintState {
  config: { teams: number };
  /** Teams in this game: the chosen number, or fewer when there aren't enough people. */
  teams: number;
  /** Player → team, from 0. Drawn at the start of every game. */
  sides: Record<string, number>;
  startAt: number;
  /** 前半 ends here: the cells held at this moment count once, those held at endsAt twice. */
  doubleAt: number;
  endsAt: number;
  /** Team of each cell, row by row. -1: nobody's. */
  owner: number[];
  /** When each cell was last painted (server time). */
  when: number[];
  /** The board as it was at doubleAt, kept apart because taps from before then can still arrive after it. */
  half: { owner: number[]; when: number[] };
  /** All of them from the start; each lies on its cell from `at` until a team (`by`) takes it. */
  bombs: { cell: number; at: number; by: number | null }[];
  /** When each player last painted. */
  last: Record<string, number>;
}
/** What one tap did. */
export interface PaintChange {
  side: number;
  at: number;
  cells: number[];
  /** Index of the bomb it set off. */
  bomb?: number;
}

// ---- 光った順タッチ ----
export interface HikariState {
  /** Round, from 0. */
  index: number;
  /** Panels (0〜3) in the order they light up. New every round. */
  order: number[];
  showAt: number;
  /** All have lit up: people tap from here to endsAt. */
  tapAt: number;
  /** End of the tapping time. */
  endsAt: number;
  /** What each person has tapped in this round, up to their first mistake. */
  taps: Record<string, number[]>;
  revealed: boolean;
  /** Nobody got the whole order in the round on show, so whoever got furthest stayed. */
  close: boolean;
  /** Player → index of the round that knocked them out. */
  out: Record<string, number>;
}

// ---- 罰ゲームすごろく ----
export interface SugoState {
  /** This game's board, スタート to ゴール！. Missing in rooms made before boards were random. */
  squares?: string[];
  order: string[];
  turn: number;
  pos: Record<string, number>;
  skip: Record<string, boolean>;
  goals: string[];
  last: { id: string; die: number; square: string; moved: number | null } | null;
  /** roll: waiting for the die. task: doing the square's task. */
  stage: "roll" | "task";
}

// ---- 爆弾解除 ----
export interface DefuseConfig {
  mode: Mode;
}
export interface DefuseBomb {
  /** null in 全員で協力. */
  team: Team | null;
  members: string[];
  /** Hidden from phones until the end. */
  code: string;
  /** Each phone sees only its own hints. */
  hints: Record<string, string[]>;
  /** The number being typed. All members type into the same one, and every phone sees it. */
  draft: string;
  /** Who touched the draft last. */
  draftBy: string | null;
  guesses: { id: string; code: string; hit: number }[];
  solved: boolean;
}
export interface DefuseState {
  /** One shared bomb, or one per team with its own code and hints. */
  bombs: DefuseBomb[];
  endsAt: number;
}

// ---- 一斉あっちむいてホイ ----
export type HoiDir = "up" | "down" | "left" | "right";
export interface HoiState {
  /** laps = how many times each player points. */
  config: { laps: number };
  /** Who points when, going round and round. */
  order: string[];
  /** Counts every ホイ in the game. */
  turn: number;
  /** Others' picks are hidden until revealed. */
  answers: Record<string, HoiDir>;
  /** Who hasn't picked yet. Filled in for each phone only. */
  waiting?: string[];
  revealed: boolean;
  /** Time limit for picking. */
  endsAt: number;
  /** When the phones show 「ホイ！」 after everyone has picked. */
  showAt: number;
  /** Hit by this ホイ. */
  outs: string[];
  /** How often each player faced the pointed way. The most hits lose. */
  hits: Record<string, number>;
}

// ---- ババ抜き ----
export interface BabaState {
  order: string[];
  /** Each phone sees its own hand; others show as blanks, except to players who have gone out. */
  hands: Record<string, string[]>;
  /** Who draws next, from the player before them: everyone draws first, then is drawn from. */
  turn: string;
  /** The card (position in the target's hand) the drawer has lifted. Everyone sees it. */
  aim: number | null;
  finished: string[];
  /** How many cards have been drawn; phones play the draw scene each time it goes up. */
  draws: number;
  /** The next draw (or the end of the game) waits until the draw scene is over. */
  showUntil: number;
  /**
   * The latest draw. `card` is blank for everyone but the two players involved and those who have
   * gone out, unless it made a pair (pairs are thrown away face up). `match` is the drawer's own card it paired with.
   * `index` / `of`: which card from the left it was, out of how many.
   */
  last: { from: string; to: string; card: string; match: string | null; out: string[]; index: number; of: number } | null;
}

// ---- 七並べ ----
export interface NanaState {
  order: string[];
  hands: Record<string, string[]>;
  board: string[];
  turn: string;
  passes: Record<string, number>;
  finished: string[];
  busted: string[];
  last: { id: string; card: string | null; busted?: boolean } | null;
}

// ---- ダウト ----
export interface DoubtState {
  order: string[];
  hands: Record<string, string[]>;
  turn: number;
  /** The rank the current player must claim (1〜13). */
  expect: number;
  pile: string[];
  /** The face-down play waiting for a ダウト. */
  play: { id: string; cards: string[]; claim: number } | null;
  windowEndsAt: number;
  lastDoubt: { doubter: string; player: string; lie: boolean; taker: string; cards: string[]; count: number } | null;
  /** How many times ダウト has been called, so phones can tell a new call from the last one. */
  calls: number;
  /** The cards of a ダウト are on show until someone presses 次へ. Missing in rooms made before that. */
  showing?: boolean;
  /** 次へ can't be pressed before this: the cards have to open first. */
  showUntil: number;
  /** The latest plays, newest first. `doubter` is null when nobody called. Holds nothing secret. */
  log: DoubtLog[];
  /** Who let the current play through (スルー). Once everyone else has, the next turn starts at once. */
  passed: string[];
  /** The game ends after this many turns each. */
  laps: number;
  /** Someone ran out of cards, or the last turn is over. */
  over: boolean;
  winner: string | null;
}
export interface DoubtLog {
  player: string;
  claim: number;
  count: number;
  doubter: string | null;
  lie: boolean;
  taker: string | null;
  took: number;
}

export interface MahjongConfig {
  /** How often the 親 goes round everyone, or 0 for a single round. */
  laps: 0 | 1 | 2;
  /** リーチ can be declared. */
  riichi: boolean;
  /** Nobody can win on a tile like one they threw away themselves, so those are safe to throw. */
  safe: boolean;
}
export interface MahjongDiscard {
  tile: string;
  /** リーチ was declared with this one. */
  riichi?: boolean;
}
export interface MahjongHand {
  /** One person, or the two or three who share this hand. */
  members: string[];
  /** The five tiles in hand. Tiles are "r1"〜"g9" (red, blue, green), "" when hidden from this phone. */
  tiles: string[];
  discards: MahjongDiscard[];
  riichi: boolean;
  /** Has put down a リーチ棒 this round. */
  paid: boolean;
  score: number;
}
export interface MahjongWin {
  hand: number;
  /** The tile that completed it. */
  tile: string;
  sets: [string[], string[]];
  bonuses: { name: string; points: number }[];
  /** From each other hand: the points for winning, the bonuses, and the 親's extra. */
  points: number;
  /** Won as the 親, with its extra points. */
  dealer: boolean;
  /** Points from the リーチ棒 on the table, taken on top of `points`. */
  sticks: number;
}
/** ミニ麻雀. Hands are named by their place in `hands`, which is the turn order. */
export interface MahjongState {
  config: MahjongConfig;
  hands: MahjongHand[];
  round: number;
  turn: number;
  /** auto: a リーチ hand's tile is about to be thrown away. claim: someone can win on the last discard. */
  stage: "turn" | "auto" | "claim" | "end";
  drawn: string | null;
  wall: string[];
  /** リーチ棒 on the table for the next winner. They stay when a round has none. */
  sticks: number;
  /** This round's ラッキー牌. */
  lucky: string;
  /** The hands that can win on the last discard: null until they answer. */
  claims: Record<number, boolean | null>;
  /** When this stage runs out of time; 0 once the round is over. */
  endsAt: number;
  /** Goes up with every step. */
  seq: number;
  /** How the round ended, with everything each hand won and paid in it. No wins when the tiles ran out. */
  end: { wins: MahjongWin[]; from: number | null; delta: number[] } | null;
}

// ---- 大富豪 ----
/** Local rules, each on or off for one game. */
export interface DaifugoRules {
  /** 革命: four or more of a number turn the strength upside down for the rest of the game. */
  revolution: boolean;
  /** 8切り: an 8 clears the field and its player leads. */
  eight: boolean;
  /** 階段: three or more in a row of one suit. */
  stairs: boolean;
  /** しばり: the same suits twice in a row lock the field to those suits. */
  lock: boolean;
  /** Jバック: a J turns the strength upside down until the field clears. */
  jback: boolean;
  /** ジョーカー: one joker, strongest alone and standing in for any card. */
  joker: boolean;
  /** スペ3返し: the 3 of spades beats a joker played alone, and clears the field. */
  spade3: boolean;
  /** 5スキップ: each 5 skips one player. */
  skip5: boolean;
  /** 7渡し: hand the next player up to as many cards as 7s played. */
  give7: boolean;
  /** 10捨て: throw away up to as many cards as 10s played. */
  drop10: boolean;
  /** Qボンバー: name as many numbers as Qs played; everyone throws those cards away. */
  bombQ: boolean;
  /** 反則あがり: going out on the strongest number, an 8 (with 8切り) or the joker means last place. */
  foul: boolean;
  /** 都落ち: last game's 大富豪 drops to 大貧民 as soon as someone else goes out first. */
  fall: boolean;
  /** カード交換: from the second game with the same people. */
  swap: boolean;
  /** 制限時間: 30 seconds a turn. */
  timer: boolean;
}
export type DaifugoStepKind = "give" | "drop" | "bomb";
export interface DaifugoState {
  /** Missing in rooms saved before the rules could be chosen. */
  rules?: DaifugoRules;
  order: string[];
  hands: Record<string, string[]>;
  turn: string;
  /** `low` is the strength of a 階段's weakest card. */
  field: { cards: string[]; by: string; low?: number } | null;
  passed: string[];
  finished: string[];
  /** Out by 反則あがり or 都落ち, last place first. */
  bottom?: { id: string; why: "foul" | "fall" }[];
  /** `notes` names what the play set off, such as 革命. */
  last: { id: string; cards: string[] | null; notes?: string[] } | null;
  revolution?: boolean;
  jback?: boolean;
  /** Suits the field is locked to. */
  lock?: string[] | null;
  /** Last game's 大富豪, when the same people play again. */
  king?: string | null;
  /** Cards that changed hands (カード交換, 7渡し) and the turn it happened on. Each phone gets only its own. */
  swaps?: { from: string; to: string; cards: string[]; at: number }[];
  /** What the player still has to choose before the turn moves on: the first of `queue`, then the rest. */
  step?: { queue: { kind: DaifugoStepKind; n: number }[]; cut: boolean; skip: number } | null;
  /** Turns taken so far. */
  turns?: number;
  /** 0 without a time limit. */
  turnEndsAt?: number;
}

// ---- ウミガメの島 ----
export interface UmigameConfig {
  /** short = 短縮版, full = 通常版. Only the number of egg cards differs. */
  length: "short" | "full";
}
export interface UmigameMove {
  player: string;
  /** The turtle that moved and its riders, bottom first. */
  carried: string[];
  from: number;
  to: number;
  steps: number;
  dice: number[];
  /** Went over 7: back to the raft. */
  bust: boolean;
  egg: { owner: string; value: number } | null;
}
export interface UmigameState {
  config: UmigameConfig;
  order: string[];
  turn: number;
  turtles: { id: string; owner: string }[];
  /** Turtles on each space, bottom first. 0 is the raft, 1〜21 go round the island. */
  board: string[][];
  /** The current player's turtles still to move this turn. */
  todo: string[];
  /** The turtle being moved. null: the player has to choose one. */
  active: string | null;
  dice: number[];
  /** The next egg card comes first, the 7-egg nest last. Phones see only the next one (0 for the rest). Empty: the race is over. */
  deck: number[];
  /** Each player's egg cards. Phones see only their own until the result. */
  eggs: Record<string, number[]>;
  /** Counts every action, so a double tap or a late one is ignored. */
  step: number;
  moves: number;
  last: UmigameMove | null;
}

// ---- 裏切り者は誰だ！ ----
export interface TraitorConfig {
  /** How many missions are played: 3 or 5. */
  missions: number;
}
export type MissionKind =
  | "stop" | "pose" | "defuse" | "sum" | "stack" | "match" | "memory" | "touch" | "draw" | "number" | "mash" | "average" | "count" | "stroop" | "tilt";
/** The mission being played. `endsAt` is when the server moves it along by itself. */
export type TraitorMission =
  | { kind: "stop"; endsAt: number; target: number; turn: number; /** ms away from the target. */ diffs: Record<string, number> }
  /** Only the posers' phones get the answer (−1 for the rest). */
  | { kind: "pose"; endsAt: number; posers: string[]; choices: string[]; answer: number; picks: Record<string, number>; decided?: string[] }
  | { kind: "defuse"; endsAt: number; bomb: DefuseBomb }
  /** `sums` is public; who chose what (`log`) comes out in the report. */
  | { kind: "sum"; endsAt: number; target: number; picks: Record<string, number>; sums: number[]; log: Record<string, number>[]; decided?: string[] }
  | { kind: "stack"; endsAt: number; goal: number; tower: StackState }
  /** `best` is how many people agreed on each question so far. */
  | { kind: "match"; endsAt: number; questions: { q: string; choices: string[] }[]; index: number; picks: Record<string, number>; best: number[]; log: Record<string, number>[]; decided?: string[] }
  | { kind: "memory"; endsAt: number; deck: string[]; open: number[]; flipped: number[]; turn: number; showing: boolean; misses: string[]; limit: number }
  | { kind: "touch"; startAt: number; endsAt: number; layout: number[]; next: number; lastAt: number; spent: Record<string, number>; misses: Record<string, number> }
  | { kind: "draw"; endsAt: number; chain: ShiritoriChain }
  | { kind: "number"; endsAt: number; topic: string; numbers: Record<string, number>; order: string[]; ok: string[] }
  | { kind: "mash"; startAt: number; endsAt: number; goal: number; counts: Record<string, number> }
  | { kind: "average"; endsAt: number; q: string; unit: string; answer: number; picks: Record<string, number>; decided?: string[] }
  /** `clash` names the two who pressed together in the try before this one. */
  | { kind: "count"; startAt: number; endsAt: number; pressed: { id: string; at: number }[]; tries: number; clash: string[] | null }
  | { kind: "stroop"; showAt: number; endsAt: number; q: StroopQuestion; turn: number; total: number; misses: string[]; last: { id: string; ok: boolean } | null }
  /** `startAt` is 0 until the person whose turn it is taps はじめる. */
  | { kind: "tilt"; startAt: number; endsAt: number; turn: number; falls: string[] };
export interface MissionResult {
  kind: MissionKind;
  ok: boolean;
  note: string;
  /** What each person did, for the discussion. */
  rows: { id: string; text: string; bad?: boolean }[];
}
export interface TraitorState {
  config: TraitorConfig;
  /** Turn order for the relay missions. */
  order: string[];
  /** Phones see it only when they are one themselves, until the result. */
  traitors: string[];
  traitorCount: number;
  stage: "role" | "brief" | "play" | "report" | "talk" | "vote" | "done";
  /** Goes up whenever the screen moves on, so a late tap is ignored. */
  step: number;
  /** Who has checked their role. */
  ok: string[];
  missions: MissionKind[];
  index: number;
  mission: TraitorMission | null;
  results: MissionResult[];
  talkEndsAt: number;
  votes: Record<string, string>;
  /** The people tied in the first vote, during the second. */
  runoff: string[] | null;
  votedOut: string | null;
}
export type TraitorAct =
  | { do: "ok" }
  | { do: "vote"; target: string }
  | { do: "stop"; ms: number }
  /** A choice, a card, a number on the board, or an amount. */
  | { do: "pick"; value: number }
  | { do: "color"; color: string }
  | { do: "drop"; x: number }
  | { do: "key"; key: string }
  | { do: "code"; code: string }
  | { do: "draw"; image: string; word: string }
  | { do: "order"; order: string[] }
  | { do: "tap" }
  | { do: "begin" }
  | { do: "fall" };

// ---- 自己評価ランキング ----
export interface UnuboreState {
  /** topic: the chooser picks 1 of 3. vote: top picks + own place guess. reveal: announced from the bottom. */
  stage: "topic" | "vote" | "reveal";
  chooser: string;
  topicChoices: string[];
  topic: string;
  /** How many places each person votes for (3, or 5 with 7+ players). */
  picks: number;
  /** voter → their top picks in order. Never shown. */
  votes: Record<string, string[]>;
  /** Own place guess (1 = top). Hidden until the reveal. */
  guesses: Record<string, number>;
  points: Record<string, number>;
  /** Place range: tied players share lo〜hi. */
  lo: Record<string, number>;
  hi: Record<string, number>;
  /** How many have been announced, lowest place first. */
  revealed: number;
  /** Phones only: who has voted. */
  decided?: string[];
}

// ---- だいたい当てクイズ ----
export interface ApproxState {
  config: { questions: number };
  /** チーム戦: who is on which side. answers, scores and history then go by team ("A", "B") instead of by person. */
  teams?: Record<string, Team> | null;
  /** チーム戦: who sent in each team's answer. */
  by?: Record<string, string>;
  /** The current answer is hidden (−1) until revealed. */
  items: { q: string; unit: string; answer: number }[];
  index: number;
  answers: Record<string, number>;
  revealed: boolean;
  scores: Record<string, number>;
  /** Everyone's answer to each question revealed so far, for the review at the end. Missing in games started before it existed. */
  history?: Record<string, number>[];
  /** Phones only: who has answered. */
  decided?: string[];
}

// ---- チキンレース ----
export interface ChickenState {
  /** When the number starts climbing (after a 3-second countdown). */
  startsAt: number;
  /** When the hidden limit is reached (the number keeps climbing past it). Phones see 0 until the result. */
  bustAt: number;
  /** The limit is somewhere between these numbers. Everyone sees this from the start. Missing in rooms from before it existed. */
  range?: [number, number];
  /** Milliseconds after startsAt when each player stopped. */
  stops: Record<string, number>;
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
  /** For one with a time (30秒): when the countdown on every phone starts. */
  timerAt?: number;
}

export type DrawMethod = "roulette" | "kuji" | "janken";

/** How the people with a 罰ゲーム are chosen from the losers (see draw.ts). */
export interface PenaltyDraw {
  /** How many get a 罰ゲーム. */
  count: number;
  from: string[];
  /** null: nobody has chosen how to decide yet. */
  method: DrawMethod | null;
  picked: string[];
  /** When everyone picked is known. */
  doneAt: number | null;
  /** くじ引き: one lot each. Phones get no `hits` until all are taken. */
  tickets?: { hits: number[]; picks: Record<string, number> };
  janken?: {
    round: number;
    alive: string[];
    /** Phones get null for what someone else has already shown. */
    hands: Record<string, Hand | null>;
    /** The round before. `app`: the hand everyone played against. No losers: あいこ. */
    last: { alive: string[]; hands: Record<string, Hand>; app: Hand | null; losers: string[] } | null;
  };
}

export interface GameResult {
  rows: TimingResultRow[];
  teams?: TeamResultRow[];
  /** 絵しりとり: where each chain broke. */
  breaks?: ShiritoriBreak[];
  /** 絵しりとり (team): connected links per team. */
  teamLinks?: { team: Team; ok: number; total: number }[];
  /** ジェスチャー当て / 早押しクイズ (team): average score per team. */
  teamScores?: { team: Team; score: number }[];
  winners: string[];
  losers: string[];
  /** Empty until `draw`, if there is one, has decided who gets them. */
  penalties: Penalty[];
  draw?: PenaltyDraw;
}

export type EntryChoice = "join" | "watch";

export interface Game {
  type: GameType;
  /** Ends as soon as somebody has lost (see oneloss.ts). */
  oneLoss?: boolean;
  /** 時間ぴったりゲーム settings (also holds the mode for every game). */
  config: TimingConfig;
  shiritori: ShiritoriState | null;
  bomb?: BombState | null;
  wordwolf?: WolfState | null;
  ngword?: NgState | null;
  survey?: SurveyState | null;
  number?: NumberState | null;
  kokon?: KokonState | null;
  gesture?: GestureState | null;
  katakana?: KatakanaState | null;
  hitokoto?: HitokotoState | null;
  dotchi?: DotchiState | null;
  dareno?: DarenoState | null;
  quiz?: QuizState | null;
  match?: MatchState | null;
  mash?: MashState | null;
  liar?: LiarState | null;
  tel?: TelState | null;
  yamanote?: YamanoteState | null;
  yubi?: YubiState | null;
  roulette?: RouletteState | null;
  hilo?: HiloState | null;
  kuji?: KujiState | null;
  janken?: JankenState | null;
  poker?: PokerState | null;
  chicken?: ChickenState | null;
  pittari?: PittariState | null;
  warai?: WaraiState | null;
  stealth?: StealthState | null;
  chinchiro?: ChinchiroState | null;
  king?: KingState | null;
  relay?: RelayState | null;
  nyokki?: NyokkiState | null;
  unubore?: UnuboreState | null;
  approx?: ApproxState | null;
  tilt?: TiltState | null;
  banana?: BananaState | null;
  stroop?: StroopState | null;
  numtouch?: NumTouchState | null;
  clap?: ClapState | null;
  echo?: EchoState | null;
  stack?: StackState | null;
  stackRace?: StackRaceState | null;
  slot?: SlotState | null;
  daruma?: DarumaState | null;
  ato?: AtoState | null;
  memory?: MemoryState | null;
  bingo?: BingoState | null;
  maru?: MaruState | null;
  kieta?: KietaState | null;
  hikari?: HikariState | null;
  ladder?: LadderState | null;
  paint?: PaintState | null;
  sugo?: SugoState | null;
  defuse?: DefuseState | null;
  hoi?: HoiState | null;
  baba?: BabaState | null;
  nana?: NanaState | null;
  doubt?: DoubtState | null;
  daifugo?: DaifugoState | null;
  umigame?: UmigameState | null;
  /** The seven 真剣遊戯 games (shinken.ts). */
  sk?: SkState | null;
  traitor?: TraitorState | null;
  mahjong?: MahjongState | null;
  /** Resolved target seconds once the game starts. */
  targetSec: number | null;
  participants: string[];
  records: Record<string, TimingRecord>;
  result: GameResult | null;
  startedAt: number | null;
}

/** 待合室 → 参加確認 → ゲーム選び → 準備OK → ゲーム → 結果 (→ 参加確認 again). */
export type Phase = "lobby" | "entry" | "select" | "ready" | "playing" | "result" | "seating";

/** 準備OK: the rules are on screen and the game starts once every participant has tapped OK. */
export interface ReadyState {
  /** Who plays. Fixed when the game is chosen; people who join the room later wait for the next game. */
  participants: string[];
  /** Participants who have tapped 準備OK. */
  ok: string[];
}

export type GameSpec =
  | { game: "timing"; config: TimingConfig }
  | { game: "shiritori"; config: ShiritoriConfig }
  | { game: "bomb"; config: BombConfig }
  | { game: "wordwolf"; config: WolfConfig }
  | { game: "ngword"; config: NgConfig }
  | { game: "survey"; config: SurveyConfig }
  | { game: "number"; config: NumberConfig }
  | { game: "kokon"; config: KokonConfig }
  | { game: "gesture"; config: GestureConfig }
  | { game: "katakana"; config: KatakanaConfig }
  | { game: "hitokoto"; config: HitokotoConfig }
  | { game: "dotchi"; config: DotchiConfig }
  | { game: "dareno"; config: DarenoConfig }
  | { game: "quiz"; config: QuizConfig }
  | { game: "match"; config: MatchConfig }
  | { game: "mash"; config: MashConfig }
  | { game: "liar"; config: LiarConfig }
  | { game: "tel"; config: TelConfig }
  | { game: "yamanote"; config: YamanoteConfig }
  | { game: "yubi"; config: YubiConfig }
  | { game: "roulette"; config: RouletteConfig }
  | { game: "hilo"; config: Record<string, never> }
  | { game: "kuji"; config: KujiConfig }
  | { game: "janken"; config: JankenConfig }
  | { game: "poker"; config: Record<string, never> }
  | { game: "chicken"; config: Record<string, never> }
  | { game: "pittari"; config: PittariConfig }
  | { game: "warai"; config: ModeConfig }
  | { game: "stealth"; config: Record<string, never> }
  | { game: "chinchiro"; config: Record<string, never> }
  | { game: "king"; config: Record<string, never> }
  | { game: "relay"; config: ModeConfig }
  | { game: "nyokki"; config: Record<string, never> }
  | { game: "unubore"; config: Record<string, never> }
  | { game: "approx"; config: { questions: number } & ModeConfig }
  | { game: "tilt"; config: ModeConfig }
  | { game: "banana"; config: Record<string, never> }
  | { game: "stroop"; config: { questions: number } }
  | { game: "clap"; config: Record<string, never> }
  | { game: "echo"; config: EchoConfig }
  | { game: "numtouch"; config: ModeConfig }
  | { game: "stack"; config: StackConfig }
  | { game: "slot"; config: Record<string, never> }
  | { game: "daruma"; config: Record<string, never> }
  | { game: "ato"; config: { questions: number } }
  | { game: "memory"; config: Record<string, never> }
  | { game: "bingo"; config: Record<string, never> }
  | { game: "maru"; config: Record<string, never> }
  | { game: "kieta"; config: { questions: number } }
  | { game: "ladder"; config: { questions: number; mode?: Mode } }
  | { game: "hikari"; config: Record<string, never> }
  | { game: "paint"; config: { teams: number } }
  | { game: "sugo"; config: Record<string, never> }
  | { game: "defuse"; config: DefuseConfig }
  | { game: "hoi"; config: { laps: number } }
  | { game: "baba"; config: Record<string, never> }
  | { game: "nana"; config: Record<string, never> }
  | { game: "doubt"; config: Record<string, never> }
  | { game: "daifugo"; config: Partial<DaifugoRules> }
  | { game: "umigame"; config: UmigameConfig }
  | { game: SkType; config: SkConfig }
  | { game: "traitor"; config: TraitorConfig }
  | { game: "mahjong"; config: MahjongConfig };

export interface RoomSettings {
  /** When true, a loser may choose to drink instead of the penalty. */
  drinkMode: boolean;
  /** 罰ゲーム this room leaves out (see chosenPenalties). Missing: all are in. */
  penaltyOff?: string[];
  /** 罰ゲーム people in this room added themselves. */
  penaltyAdded?: string[];
  /** Only in rooms made before penaltyOff: false left 体を動かす罰ゲーム out. */
  exercise?: boolean;
  /** How many of the losers get a 罰ゲーム, drawn by lot. 0 or missing: all of them. */
  penaltyCount?: number;
  /** The same, chosen for one game. Comes before penaltyCount. */
  penaltyCounts?: Partial<Record<GameType, number>>;
  /** 終わり方, chosen for one game: true ends it with the first loss (see oneloss.ts). */
  oneLoss?: Partial<Record<GameType, boolean>>;
}

/** Chairs on [top, right, bottom, left] of the table, seen from above. */
export type SeatSides = [number, number, number, number];

export interface Seats {
  shape: "table" | "round";
  /** Not used for a round table. */
  sides: SeatSides;
  /** Who sits where, clockwise seen from above: top (left to right), right (downwards), bottom (right to left), left (upwards). */
  at: (string | null)[];
  /** In the room but not at the table. */
  away: string[];
  /** The latest 席替え: when it was, and the chart before it. */
  last: { at: number; before: (string | null)[] } | null;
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
  /** Filled in when sending to the phones: people whose offline phones are holding up the game. */
  stalled?: string[];
  /** Who plays in the next game. Kept between rounds so people only change it when they want to. */
  entries: Record<string, EntryChoice>;
  /** The next game: set while waiting for 準備OK, and in the participation check when the group chose "同じゲームを続ける". */
  pendingGame: GameSpec | null;
  /** Set only while phase is "ready". */
  ready: ReadyState | null;
  /** The game someone chose in ゲーム一覧, while the group is on ゲーム選び. `at` tells two choices apart. */
  pick?: { game: GameType; at: number; omakase?: boolean } | null;
  /** The seating chart. While there is one, turn games go clockwise around it. */
  seats?: Seats | null;
  /** Topics and 罰ゲーム that have come up in this room, so they come again only after all the others. Never sent to phones. */
  seen?: SeenLists;
}

// ---- Messages ----

export type ClientMessage =
  | { type: "join"; playerId: string; name: string }
  /** Takes your own name off the room. Nobody can do this to someone else. */
  | { type: "leaveRoom" }
  | { type: "setName"; name: string }
  /** Sets your own team, or someone else's when playerId is given (from the game setup screen). */
  | { type: "setTeam"; team: Team | null; playerId?: string }
  | { type: "shuffleTeams" }
  | { type: "setSettings"; settings: Partial<RoomSettings> }
  /** Puts these 罰ゲーム in or out, leaving the others, so two people can choose at once. */
  | { type: "usePenalties"; texts: string[]; on: boolean }
  | { type: "addPenalty"; text: string }
  /** Only one that was added. */
  | { type: "removePenalty"; text: string }
  | ({ type: "selectGame" } & GameSpec)
  | { type: "openEntry"; sameGame: boolean }
  | { type: "entry"; choice: EntryChoice }
  | { type: "toSelect" }
  /** Straight to ゲーム選び from any screen but a running game (a game was chosen in ゲーム一覧). */
  /** `omakase`: the game was drawn by おまかせ, and every phone plays the draw. */
  | { type: "openSelect"; game?: GameType; omakase?: boolean }
  /** 席替えチェンジ！: shows the seating chart on every phone. */
  | { type: "openSeating" }
  | { type: "seatPreset"; preset: "face" | "square" | "line" | "round" }
  /** One chair more or fewer on a side: 0 top, 1 right, 2 bottom, 3 left. */
  | { type: "seatChair"; side: number; add: boolean }
  | { type: "seatMove"; playerId: string; to: number }
  | { type: "seatAway"; playerId: string; away: boolean }
  | { type: "seatShuffle" }
  /** Forgets the chart, so turn order is random again. */
  | { type: "seatClear" }
  | { type: "startGame" }
  | { type: "readyOk" }
  /** Starts without the people whose phones are offline, once everyone else is OK. */
  | { type: "readySkip" }
  | { type: "timingSubmit"; elapsedMs: number }
  | { type: "closeRound" }
  | { type: "abortGame" }
  | { type: "replaySame" }
  /** Straight from the result to the rules of a suggested game, with its usual settings. */
  | { type: "quickGame"; game: GameType }
  /** Starts the countdown of someone's 罰ゲーム on every phone. */
  | { type: "penaltyTimer"; playerId: string }
  | { type: "shiritoriSubmit"; image: string; word: string }
  | { type: "shiritoriPass" }
  /** Sent by phones when the 絵しりとり timer has run out; ignored if it hasn't. */
  | { type: "shiritoriTimeUp" }
  | { type: "bombOpen"; tile: number }
  | { type: "wolfStartVote" }
  | { type: "wolfVote"; target: string }
  | { type: "wolfGuess"; word: string }
  | { type: "ngOut"; target: string }
  | { type: "ngUndo"; target: string }
  | { type: "surveyVote"; target: string }
  | { type: "surveyNext" }
  | { type: "numberArrange" }
  | { type: "numberOrder"; order: string[] }
  | { type: "numberSubmit" }
  | { type: "kokonOk" }
  | { type: "kokonOut" }
  | { type: "gestureStart" }
  | { type: "gestureMark"; result: "correct" | "pass"; by?: string }
  | { type: "gestureEnd" }
  | { type: "katakanaStart" }
  | { type: "katakanaMark"; result: "correct" | "pass"; by?: string; seq: number }
  | { type: "katakanaOut"; seq: number }
  | { type: "katakanaUndo"; seq: number }
  | { type: "katakanaEnd" }
  /** `turn`: the turn the phone was showing. A choice can be changed until everyone has chosen. */
  | { type: "hitokotoVote"; turn: number; choice: number }
  | { type: "hitokotoNext" }
  | { type: "dotchiPick"; no: number; choice: number }
  | { type: "dotchiSwap"; no: number }
  | { type: "dotchiNext" }
  | { type: "darenoAnswer"; no: number; text: string }
  | { type: "darenoEdit"; on: boolean }
  | { type: "darenoSwap"; no: number }
  | { type: "darenoPick"; no: number; index: number; who: string }
  | { type: "darenoNext" }
  | { type: "quizAnswer"; choice: number }
  | { type: "quizNext" }
  | { type: "matchAnswer"; text: string }
  | { type: "matchEdit"; on: boolean }
  | { type: "matchNext" }
  | { type: "mashSubmit"; count: number }
  | { type: "liarWrite"; statements: string[]; lie: number }
  | { type: "liarVote"; choice: number }
  | { type: "liarNext" }
  | { type: "telSubmit"; image?: string; word?: string }
  | { type: "yamanoteNext" }
  | { type: "yubiResult"; winners: string[]; losers: string[] }
  | { type: "yamanoteResult"; losers: string[] }
  | { type: "rouletteSpin"; purpose: string }
  | { type: "hiloGuess"; guess: HiloGuess }
  | { type: "hiloNext" }
  /** Sent by phones when a ハイ＆ロー, ジャンケン or チキンレース timer has run out; ignored if it hasn't. */
  | { type: "roundTimeUp" }
  | { type: "kujiPick"; card: number }
  | { type: "jankenHand"; hand: Hand }
  | { type: "jankenNext" }
  | { type: "pokerSwap" }
  | { type: "pokerReady" }
  | { type: "pittariPick"; value: number }
  | { type: "pittariReveal" }
  | { type: "pittariRetry" }
  /** 笑ったら負け: count one more laugh (delta 1) or take one back (delta -1). */
  | { type: "waraiLaugh"; target: string; delta: 1 | -1 }
  | { type: "waraiNext" }
  | { type: "stealthPick"; value: number }
  | { type: "chinchiroBet"; bet: number }
  | { type: "chinchiroRoll" }
  | { type: "chinchiroNext" }
  | { type: "kingReroll" }
  | { type: "kingAnnounce"; picks: number[] }
  | { type: "kingNext" }
  | { type: "relayPass" }
  | { type: "nyokkiResult"; losers: string[] }
  | { type: "unuboreTopic"; index: number }
  | { type: "unuboreSubmit"; ranks: string[]; guess: number }
  | { type: "unuboreReveal" }
  | { type: "approxAnswer"; value: number }
  | { type: "approxNext" }
  | { type: "tiltReady" }
  | { type: "tiltGo" }
  | { type: "tiltFall" }
  /** Where the ball is, for those watching. Passed straight on by the server, never stored. */
  | ({ type: "tiltPos" } & TiltPos)
  | { type: "bananaNext" }
  | { type: "stroopAnswer"; choice: string }
  | { type: "kietaAnswer"; choice: string }
  /** `from`: the word on the screen when it was tapped. */
  | { type: "ladderChange"; index: number; from: string; place: number; letter: string }
  | { type: "ladderUndo"; index: number; from: string }
  /** Everything tapped in this round so far. */
  | { type: "hikariTap"; index: number; taps: number[] }
  /** t: when it was tapped, on the server's clock. */
  | { type: "paintTap"; cell: number; t: number }
  | { type: "numtouchDone"; misses: number }
  /** チーム戦: one touch. */
  | { type: "numtouchTap"; value: number }
  | { type: "stackDrop"; x: number }
  | { type: "slotResult"; reels: string[] }
  | { type: "darumaProgress"; progress: number; resets: number }
  | { type: "darumaDone" }
  | { type: "atoAnswer"; hand: Hand }
  | { type: "memoryFlip"; index: number }
  | { type: "bingoMark"; index: number }
  | { type: "bingoNext" }
  | { type: "maruAnswer"; value: boolean }
  | { type: "sugoRoll" }
  | { type: "sugoDone" }
  /** One press on the shared keypad: a digit, or erasing the last digit or all of them. */
  | { type: "defuseKey"; key: string }
  /** `code` is the number the sender saw, so a press that crosses with someone else's edit doesn't use up a try. */
  | { type: "defuseGuess"; code: string }
  | { type: "hoiAnswer"; dir: HoiDir }
  | { type: "babaDraw"; index: number }
  | { type: "babaShuffle" }
  /** The drawer lifts a card (to tease) before drawing it, or puts it back (null). */
  | { type: "babaAim"; index: number | null }
  /** Swaps two cards in your own hand. */
  | { type: "babaSwap"; a: string; b: string }
  | { type: "babaEnd" }
  | { type: "nanaPlay"; card: string }
  | { type: "nanaPass" }
  | { type: "doubtPlay"; cards: string[] }
  | { type: "doubtCall" }
  | { type: "doubtPass" }
  | { type: "daifugoPlay"; cards: string[] }
  | { type: "daifugoPass" }
  /** Answers 7渡し and 10捨て with cards, Qボンバー with ranks (1〜13). */
  | { type: "daifugoStep"; cards?: string[]; ranks?: number[] }
  | { type: "umigamePick"; turtle: string; step: number }
  | { type: "umigameRoll"; step: number }
  | { type: "umigameStop"; step: number }
  /** Plays one step for someone whose phone went quiet. */
  | { type: "umigameAuto"; step: number }
  | { type: "umigameFinish" }
  /** A press in one of the 真剣遊戯 games. `seq` is the step the phone was showing. */
  | { type: "sk"; seq: number; act: SkAct }
  /** 裏切り者は誰だ！: on to the next screen (starts a mission, leaves a report, opens the vote). Anyone can press it. */
  | { type: "traitorNext" }
  /** Another mission instead of the one about to start. */
  | { type: "traitorSwap" }
  | { type: "traitorAct"; step: number; act: TraitorAct }
  /** ミニ麻雀. `seq` is the step the phone was showing, so a press that crosses with a teammate's is ignored. */
  | { type: "mahjongDiscard"; seq: number; tile: string; riichi: boolean }
  /** Wins on the tile just drawn. */
  | { type: "mahjongWin"; seq: number }
  /** Wins on someone else's discard, or lets it go. */
  | { type: "mahjongClaim"; seq: number; take: boolean }
  | { type: "mahjongNext" }
  | { type: "bananaResult"; losers: string[] }
  /** Marks (or unmarks) someone who talked. */
  | { type: "pittariTalk"; target: string }
  | { type: "numberTopic"; index: number }
  | { type: "chickenStop" }
  /** Server times of the taps on the practice beat. */
  | { type: "clapPractice"; taps: number[] }
  /** `ms`: server time of the tap, by the phone's own clock. */
  | { type: "clapTap"; run: number; ms: number }
  /** Taps in ms, counted from anywhere: only the gaps matter. */
  | { type: "echoRhythm"; taps: number[] }
  | { type: "echoCopy"; round: number; taps: number[] }
  /** Uses a ready-made rhythm, when the person who should make one doesn't. */
  | { type: "echoSkip" }
  | { type: "echoNext" }
  /** 次へ on a shown answer or result (reveal.ts). */
  | { type: "revealNext" }
  | { type: "reroll" }
  /** How many get a 罰ゲーム in the game about to start. */
  | { type: "penaltyCount"; count: number }
  /** 終わり方 of the game about to start. */
  | { type: "oneLoss"; on: boolean }
  | { type: "drawMethod"; method: DrawMethod }
  | { type: "drawTicket"; card: number }
  | { type: "drawHand"; hand: Hand; round: number }
  /** Goes on without waiting for those who haven't drawn yet. */
  | { type: "drawRest" }
  | { type: "penaltyDrink" }
  | { type: "penaltyCustom"; text: string }
  /** Moves on without the people whose offline phones are holding up the game. */
  | { type: "skipOffline" }
  | { type: "toLobby" };

/** `at`: the step the phone was showing, for the buttons that anyone can press (see step.ts). */
export type SentMessage = ClientMessage & { at?: string };

/** Sets a phone's clock by the server's. `t` comes back untouched, so the phone can tell how long the trip took. */
export type ClockPing = { type: "clock"; t: number };

export type ServerMessage =
  | (ClockPing & { now: number })
  | { type: "state"; state: RoomState }
  | ({ type: "tiltPos"; id: string } & TiltPos)
  /** 塗り合いバトル: the taps since the last one. game: startAt of the game they belong to. */
  | { type: "paint"; game: number; changes: PaintChange[] }
  /** `full`: they could not join because the room has no place left. */
  | { type: "error"; message: string; full?: boolean };

/** Most people in one room. */
export const MAX_PLAYERS = 30;
/** Most people in one game, unless the game is made for a big group (see MAX_PLAYERS_BY_GAME). */
export const USUAL_MAX_PLAYERS = 12;
/** In a full room, someone offline this long gives their place to a newcomer. A locked phone alone must not lose it. */
export const AWAY_MS = 3 * 60_000;
