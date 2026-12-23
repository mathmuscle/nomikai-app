// Helpers used only by tests.
import { applyMessage, type Context } from "./room";
import type { RoomState } from "./types";

/** Everyone taps 準備OK, so the chosen game starts. */
export function allReady(s: RoomState, ctx: Context): RoomState {
  return s.ready!.participants.reduce((r, id) => applyMessage(r, id, { type: "readyOk" }, ctx), s);
}
