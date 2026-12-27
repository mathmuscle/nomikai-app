// 終わり方: games where people drop out one by one can also end as soon as somebody has lost.

import type { GameSpec, GameType, RoomSettings } from "./types";

/** The games with this choice, and what each starts with until the room picks: true = 1人負けたら終わり. */
export const ONE_LOSS_DEFAULT: Partial<Record<GameType, boolean>> = {
  ngword: true,
  nana: true,
  clap: true,
  hikari: true,
  tilt: true,
  moji2: true,
  limit: true,
  // One wrong answer or hand usually comes at once here, so these would be over in a moment.
  maru: false,
  taku2: false,
  janken: false,
};

/** Whether the ending can be chosen: only when people play for themselves, and in ジャンケン大会 only when the first out loses. */
export function canChooseOneLoss(spec: GameSpec): boolean {
  if (ONE_LOSS_DEFAULT[spec.game] === undefined) return false;
  if (spec.game === "janken") return spec.config.rule === "win";
  const mode = (spec.config as { mode?: string }).mode;
  return mode === undefined || mode === "solo";
}

/** True when the game ends with the first loss. */
export function endsAtOneLoss(settings: RoomSettings, spec: GameSpec): boolean {
  return canChooseOneLoss(spec) && (settings.oneLoss?.[spec.game] ?? ONE_LOSS_DEFAULT[spec.game]!);
}
