import { useCallback, useEffect, useRef, useState } from "react";
import { applyPaint } from "../shared/paint";
import { addRecent, dropRecent, readRecent, type RecentRoom } from "../shared/recent";
import { ROOM_TTL_MS } from "../shared/room";
import { isGuarded, STEP_SETTLE_MS, stepOf } from "../shared/step";
import type { ClientMessage, ClockPing, RoomState, SentMessage, ServerMessage } from "../shared/types";
import { apiUrl, wsUrl } from "./api";
import { askClock, clockAnswer } from "./clock";
import { tiltLive } from "./tiltLive";

const PID_KEY = "nomikai:playerId";
const NAME_KEY = "nomikai:name";

export function getPlayerId(): string {
  let id = localStorage.getItem(PID_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(PID_KEY, id);
  }
  return id;
}

const RECENT_KEY = "nomikai:recentRooms";
/** Before 最近入った部屋 there was only one: { code, at }. */
const LAST_ROOM_KEY = "nomikai:lastRoom";

export function getRecentRooms(): RecentRoom[] {
  try {
    const stored = localStorage.getItem(RECENT_KEY);
    if (stored) return readRecent(JSON.parse(stored), Date.now());
    const last = JSON.parse(localStorage.getItem(LAST_ROOM_KEY) ?? "null") as { code: string; at: number } | null;
    return last ? readRecent([{ code: last.code, name: getSavedName(), expiresAt: last.at + ROOM_TTL_MS }], Date.now()) : [];
  } catch {
    return [];
  }
}

function setRecentRooms(list: RecentRoom[]) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
    localStorage.removeItem(LAST_ROOM_KEY);
  } catch {}
}

/** Remembers a room this phone is in, so the top page can offer a way back. */
export function saveRecentRoom(room: RecentRoom) {
  setRecentRooms(addRecent(getRecentRooms(), room));
}

export function forgetRecentRoom(code: string) {
  setRecentRooms(dropRecent(getRecentRooms(), code));
}

export function getSavedName(): string {
  return localStorage.getItem(NAME_KEY) ?? "";
}

export function saveName(name: string) {
  localStorage.setItem(NAME_KEY, name);
}

export type ConnStatus = "checking" | "connecting" | "open" | "reconnecting" | "missing" | "expired" | "replaced";

export function useRoom(code: string, name: string) {
  const [state, setState] = useState<RoomState | null>(null);
  const [status, setStatus] = useState<ConnStatus>("checking");
  const [error, setError] = useState<string | null>(null);
  const [full, setFull] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  // The step on screen and when it came up, for the buttons that anyone can press.
  const step = useRef({ at: "", since: 0 });
  const nameRef = useRef(name);
  nameRef.current = name;
  const playerId = getPlayerId();

  useEffect(() => {
    let stopped = false;
    let retry = 0;
    let timer: number | undefined;
    // Only the newest attempt counts. Waking the phone can start a second one while the first is still
    // checking the room; without this the two would push each other out as "別のタブ".
    let attempt = 0;

    const connect = async () => {
      const mine = ++attempt;
      const stale = () => stopped || mine !== attempt;
      try {
        const res = await fetch(apiUrl(`/api/rooms/${code}`));
        if (stale()) return;
        if (res.status === 404) {
          setStatus("missing");
          return;
        }
      } catch {
        // Offline: fall through and let the socket retry.
      }
      if (stale()) return;
      const ws = new WebSocket(wsUrl(`/api/rooms/${code}/ws?playerId=${playerId}`));
      wsRef.current = ws;
      ws.onopen = () => {
        retry = 0;
        setStatus("open");
        setClock(true);
        if (nameRef.current) ws.send(JSON.stringify({ type: "join", playerId, name: nameRef.current } satisfies ClientMessage));
      };
      ws.onmessage = (ev) => {
        if (stale()) return;
        const msg = JSON.parse(ev.data) as ServerMessage;
        if (msg.type === "state") {
          const at = stepOf(msg.state);
          if (at !== step.current.at) {
            const phase = at.split("/")[0];
            // Before each game, while the network has a quiet moment.
            if (step.current.at.split("/")[0] !== phase && (phase === "ready" || phase === "playing")) setClock();
            step.current = { at, since: Date.now() };
          }
          setState(msg.state);
        }
        else if (msg.type === "paint") {
          setState((s) => {
            const g = s?.game;
            if (!s || !g?.paint || g.paint.startAt !== msg.game) return s;
            const paint = structuredClone(g.paint);
            for (const c of msg.changes) applyPaint(paint, c);
            return { ...s, game: { ...g, paint } };
          });
        }
        else if (msg.type === "clock") clockAnswer(msg.t, msg.now);
        else if (msg.type === "tiltPos") tiltLive.set(msg.id, { x: msg.x, y: msg.y, wind: msg.wind });
        else if (msg.type === "error") {
          if (msg.full) setFull(true);
          else setError(msg.message);
        }
      };
      ws.onclose = (ev) => {
        if (wsRef.current === ws) wsRef.current = null;
        if (stale()) return;
        if (ev.code === 4000) return setStatus("replaced");
        if (ev.code === 4001) return setStatus("expired");
        setStatus("reconnecting");
        const delay = Math.min(8000, 500 * 2 ** retry++);
        timer = window.setTimeout(connect, delay);
      };
    };

    const setClock = (fresh = false) =>
      askClock((t) => {
        const ws = wsRef.current;
        if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "clock", t } satisfies ClockPing));
      }, fresh);

    setStatus("connecting");
    connect();

    // Phones often drop the socket when the screen sleeps; reconnect on wake.
    const onVisible = () => {
      if (document.visibilityState === "visible" && !wsRef.current && !stopped) {
        window.clearTimeout(timer);
        retry = 0;
        connect();
      } else if (document.visibilityState === "visible") setClock(true);
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      stopped = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      wsRef.current?.close();
    };
  }, [code, playerId]);

  // Join (or rename) once a name is set after the socket opened.
  useEffect(() => {
    const ws = wsRef.current;
    if (name && ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "join", playerId, name } satisfies ClientMessage));
    }
  }, [name, playerId]);

  useEffect(() => {
    if (!error) return;
    const t = window.setTimeout(() => setError(null), 3500);
    return () => window.clearTimeout(t);
  }, [error]);

  const send = useCallback((m: ClientMessage) => {
    const ws = wsRef.current;
    let msg: SentMessage = m;
    if (isGuarded(m)) {
      if (Date.now() - step.current.since < STEP_SETTLE_MS) return; // meant for the screen before
      msg = { ...m, at: step.current.at };
    }
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
    else if (msg.type !== "tiltPos") setError("接続が切れています。再接続中です");
  }, []);

  const retryJoin = useCallback(() => {
    setFull(false);
    send({ type: "join", playerId, name: nameRef.current });
  }, [send, playerId]);

  return { state, status, error, full, retryJoin, send, playerId };
}
