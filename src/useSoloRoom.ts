// ひとりで試す: the same shape as useRoom, but the room runs in this page instead of on the server.

import { useCallback, useEffect, useRef, useState } from "react";
import { RoomError } from "../shared/room";
import { SoloRoom } from "../shared/solo";
import { isGuarded, STEP_SETTLE_MS, stepOf } from "../shared/step";
import type { ClientMessage, RoomState } from "../shared/types";
import { resetClock } from "./clock";
import { tiltLive } from "./tiltLive";
import type { useRoom } from "./useRoom";

/** How often the bots get to look at the game. */
const TICK_MS = 150;

export function useSoloRoom(name: string, people: number) {
  const [solo] = useState(() => new SoloRoom(name, people, Date.now()));
  const [state, setState] = useState<RoomState>(() => solo.view());
  const [playerId, setPlayerId] = useState(solo.viewer);
  const [error, setError] = useState<string | null>(null);
  const step = useRef({ at: stepOf(state), since: 0 });

  const refresh = useCallback(() => {
    const view = solo.view();
    const at = stepOf(view);
    if (at !== step.current.at) step.current = { at, since: Date.now() };
    setState(view);
    setPlayerId(solo.viewer);
  }, [solo]);

  useEffect(resetClock, []);

  useEffect(() => {
    const t = window.setInterval(() => {
      const now = Date.now();
      if (solo.tick(now).length > 0) refresh();
      for (const { id, ...pos } of solo.balls(now)) tiltLive.set(id, pos);
    }, TICK_MS);
    return () => window.clearInterval(t);
  }, [solo, refresh]);

  useEffect(() => {
    if (!error) return;
    const t = window.setTimeout(() => setError(null), 3500);
    return () => window.clearTimeout(t);
  }, [error]);

  const send = useCallback(
    (msg: ClientMessage) => {
      if (msg.type === "tiltPos") return; // for people watching on other phones
      if (isGuarded(msg) && Date.now() - step.current.since < STEP_SETTLE_MS) return; // meant for the screen before
      try {
        solo.send(msg, Date.now());
      } catch (e) {
        if (!(e instanceof RoomError)) throw e;
        setError(e.message);
      }
      refresh();
    },
    [solo, refresh],
  );

  const room: ReturnType<typeof useRoom> = { state, status: "open", error, full: false, retryJoin: () => {}, send, playerId };
  return {
    room,
    canSetPeople: solo.canSetPeople(),
    setPeople: (n: number) => {
      solo.setPeople(n, Date.now());
      refresh();
    },
    look: (id: string) => {
      solo.look(id);
      refresh();
    },
  };
}
