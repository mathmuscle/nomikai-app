// The server's clock on this phone, for games where a fraction of a second counts.
// Phone clocks can be seconds apart, so the phone asks the server for its time and keeps the answer that came back quickest.

const ASKS = 8;
const ASK_EVERY_MS = 150;

const own = () => Date.now() - performance.now();
/** Server time minus performance.now(). Until the server has answered, the phone's own clock stands in. */
let offset = own();
let bestTrip = Infinity;

/** Server time of a moment on the performance.now() scale, such as an event's timeStamp. */
export function serverTime(at: number): number {
  return at + offset;
}

export function serverNow(): number {
  return serverTime(performance.now());
}

/** When a tap happened. Its own time stamp doesn't include the wait for a busy page. */
export function tapTime(e: { timeStamp: number }): number {
  const now = performance.now();
  // Some old browsers count timeStamp from 1970.
  return serverTime(Math.abs(now - e.timeStamp) < 1_000 ? e.timeStamp : now);
}

/** ひとりで試す has no server: the room runs on this phone's clock. */
export function resetClock() {
  offset = own();
  bestTrip = Infinity;
}

/** Asks for the time a few times in a row. `fresh` forgets the earlier answers (the phone may have slept). */
export function askClock(ask: (t: number) => void, fresh = false) {
  if (fresh) bestTrip = Infinity;
  for (let i = 0; i < ASKS; i++) window.setTimeout(() => ask(performance.now()), i * ASK_EVERY_MS);
}

export function clockAnswer(t: number, now: number) {
  const back = performance.now();
  const trip = back - t;
  if (trip < 0 || trip >= bestTrip) return;
  bestTrip = trip;
  offset = now - (t + back) / 2;
}
