// The settings a game starts with when nobody chooses any: the same ones that come selected in ゲーム選び.

import { darenoRoundsFor } from "./dareno";
import { dotchiRoundsFor } from "./dotchi";
import { hitokotoRoundsFor } from "./hitokoto";
import { hoiLapsFor } from "./hoi";
import { katakanaSecondsFor } from "./katakana";
import { OYA_FROM } from "./party4";
import { paintTeamsFor } from "./paint";
import type { GameSpec, GameType } from "./types";

/** Only what differs from the fallbacks in room.ts. */
const CONFIG: Partial<Record<GameType, (players: number) => object>> = {
  kuji: () => ({ hits: 1, misses: 1 }),
  janken: (n) => ({ rule: "lose", oya: n >= OYA_FROM }),
  hoi: (n) => ({ laps: hoiLapsFor(n) }),
  dotchi: (n) => ({ rounds: dotchiRoundsFor(n) }),
  dareno: (n) => ({ rounds: darenoRoundsFor(n) }),
  hitokoto: (n) => ({ rounds: hitokotoRoundsFor(n) }),
  katakana: (n) => ({ seconds: katakanaSecondsFor(n) }),
  paint: (n) => ({ teams: paintTeamsFor(n) }),
  daifugo: () => ({ joker: true }),
};

export function quickSpec(game: GameType, players: number): GameSpec {
  return { game, config: CONFIG[game]?.(players) ?? {} } as GameSpec;
}
