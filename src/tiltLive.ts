import type { TiltPos } from "../shared/types";

/** 傾けバランス: the latest ball of each player being watched. Kept out of React because it changes many times a second. */
export const tiltLive = new Map<string, TiltPos>();
