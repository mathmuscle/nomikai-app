import { useCallback, useEffect, useRef, useState } from "react";
import type { ClientMessage, RoomState, ServerMessage } from "../shared/types";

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
  const wsRef = useRef<WebSocket | null>(null);
  const nameRef = useRef(name);
  nameRef.current = name;
  const playerId = getPlayerId();

  useEffect(() => {
    let stopped = false;
    let retry = 0;
    let timer: number | undefined;

    const connect = async () => {
      try {
        const res = await fetch(`/api/rooms/${code}`);
        if (res.status === 404) {
          setStatus("missing");
          return;
        }
      } catch {
        // Offline: fall through and let the socket retry.
      }
      if (stopped) return;
      const proto = location.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(`${proto}//${location.host}/api/rooms/${code}/ws?playerId=${playerId}`);
      wsRef.current = ws;
      ws.onopen = () => {
        retry = 0;
        setStatus("open");
        if (nameRef.current) ws.send(JSON.stringify({ type: "join", playerId, name: nameRef.current } satisfies ClientMessage));
      };
      ws.onmessage = (ev) => {
        const msg = JSON.parse(ev.data) as ServerMessage;
        if (msg.type === "state") setState(msg.state);
        else if (msg.type === "error") setError(msg.message);
      };
      ws.onclose = (ev) => {
        if (wsRef.current === ws) wsRef.current = null;
        if (stopped) return;
        if (ev.code === 4000) return setStatus("replaced");
        if (ev.code === 4001) return setStatus("expired");
        setStatus("reconnecting");
        const delay = Math.min(8000, 500 * 2 ** retry++);
        timer = window.setTimeout(connect, delay);
      };
    };

    setStatus("connecting");
    connect();

    // Phones often drop the socket when the screen sleeps; reconnect on wake.
    const onVisible = () => {
      if (document.visibilityState === "visible" && !wsRef.current && !stopped) {
        window.clearTimeout(timer);
        retry = 0;
        connect();
      }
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

  const send = useCallback((msg: ClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
    else setError("接続が切れています。再接続中です");
  }, []);

  return { state, status, error, send, playerId };
}
