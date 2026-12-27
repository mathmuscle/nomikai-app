// Helpers used only by tests.
import { applyMessage, type Context } from "./room";
import type { RoomState } from "./types";

/** Everyone taps 準備OK, so the chosen game starts. */
export function allReady(s: RoomState, ctx: Context): RoomState {
  return s.ready!.participants.reduce((r, id) => applyMessage(r, id, { type: "readyOk" }, ctx), s);
}

/** The same, playing on to the last person (最後まで続ける) where that can be chosen. */
export function allReadyToEnd(s: RoomState, ctx: Context): RoomState {
  return allReady(applyMessage(s, s.ready!.participants[0], { type: "oneLoss", on: false }, ctx), ctx);
}
