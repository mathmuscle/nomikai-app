import { DurableObject } from "cloudflare:workers";
import { upgradeOldHoi } from "../shared/hoi";
import { applyMessage, dropRemovedGame, markOnline, newRoom, publicView, RoomError, RoomFullError } from "../shared/room";
import { relayTilt } from "../shared/party5";
import { tapPaint } from "../shared/paint";
import { stalledBy } from "../shared/offline";
import { handleKeep } from "../shared/keep";
import { cleanSaved, CODE_LETTERS, readSaveCode, type Saved } from "../shared/saved";
import type { ClockPing, PaintChange, SentMessage, RoomState, ServerMessage } from "../shared/types";

interface Env {
  ROOM: DurableObjectNamespace<Room>;
  SAVED: DurableObjectNamespace<SavedList>;
  ASSETS: Fetcher;
}

/** 塗り合いバトル: how often the taps are passed on to every phone, and how often the board is saved. */
const PAINT_FLUSH_MS = 60;
const PAINT_SAVE_MS = 2_000;

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 4;
const CODE_RE = new RegExp(`^[${CODE_CHARS}]{${CODE_LENGTH}}$`);
const PLAYER_ID_RE = /^[A-Za-z0-9-]{8,64}$/;

function randomCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH));
  return Array.from(bytes, (b) => CODE_CHARS[b % CODE_CHARS.length]).join("");
}

// The page may be served from Cloudflare Pages (another origin), so the API allows cross-origin calls.
// No cookies or credentials are used, so any origin is safe.
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, PUT, OPTIONS",
  "access-control-allow-headers": "content-type",
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", ...CORS } });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/api/") && request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS });
    }

    if (url.pathname === "/api/rooms" && request.method === "POST") {
      for (let attempt = 0; attempt < 8; attempt++) {
        const code = randomCode();
        const stub = env.ROOM.get(env.ROOM.idFromName(code));
        if (await stub.init(code)) return json({ code }, 201);
      }
      return json({ error: "部屋を作れませんでした。もう一度お試しください" }, 503);
    }

    const m = url.pathname.match(/^\/api\/rooms\/([A-Za-z0-9]+)(\/ws)?$/);
    if (m) {
      const code = m[1].toUpperCase();
      if (!CODE_RE.test(code)) return json({ error: "部屋コードが正しくありません" }, 404);
      const stub = env.ROOM.get(env.ROOM.idFromName(code));
      if (m[2]) return stub.fetch(request);
      return (await stub.exists()) ? json({ code }) : json({ error: "部屋が見つかりません" }, 404);
    }

    if (url.pathname === "/keep") return handleKeep(request);
    if (url.pathname === "/api/saved" || url.pathname.startsWith("/api/saved/")) return savedApi(request, url, env);

    if (url.pathname.startsWith("/api/")) return json({ error: "not found" }, 404);
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;

const SAVED_BYTES_MAX = 64 * 1024;

/** The backups of 気になるゲーム. Whoever has the code can read and change the list, so the code is long and random. */
async function savedApi(request: Request, url: URL, env: Env): Promise<Response> {
  const notFound = () => json({ error: "コードが見つかりません" }, 404);
  let input: { base?: unknown; saved: Saved } | null = null;
  if (request.method === "POST" || request.method === "PUT") {
    const text = await request.text();
    if (text.length > SAVED_BYTES_MAX) return json({ error: "too large" }, 413);
    try {
      const body = JSON.parse(text) as { base?: unknown; saved?: unknown };
      const saved = cleanSaved(body.saved);
      if (saved) input = { base: body.base, saved };
    } catch {}
    if (!input) return json({ error: "bad list" }, 400);
  }

  if (url.pathname === "/api/saved") {
    if (request.method !== "POST" || !input) return json({ error: "not found" }, 404);
    const bytes = crypto.getRandomValues(new Uint8Array(12));
    const code = Array.from(bytes, (b) => CODE_LETTERS[b % CODE_LETTERS.length]).join("");
    const made = await env.SAVED.get(env.SAVED.idFromName(code)).create(input.saved);
    return made ? json({ code, rev: 1 }, 201) : json({ error: "もう一度お試しください" }, 503);
  }

  const code = readSaveCode(url.pathname.slice("/api/saved/".length));
  if (!code) return notFound();
  const list = env.SAVED.get(env.SAVED.idFromName(code));
  if (request.method === "GET") {
    const found = await list.read();
    return found ? json(found) : notFound();
  }
  if (request.method === "PUT" && input) {
    const rev = await list.replace(Number(input.base), input.saved);
    if (rev === null) return notFound();
    return rev === false ? json({ error: "changed" }, 409) : json({ rev });
  }
  return json({ error: "not found" }, 404);
}

interface Attachment {
  playerId: string;
}

/** One Durable Object per party room. Holds the room state and every phone's WebSocket. */
export class Room extends DurableObject<Env> {
  private state: RoomState | null = null;
  /** Taps not yet passed on. */
  private painted: PaintChange[] = [];
  private paintSavedAt = 0;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.state = (await ctx.storage.get<RoomState>("state")) ?? null;
      // Rooms saved before the participation-check flow existed.
      if (this.state) {
        this.state.entries ??= {};
        this.state.pendingGame ??= null;
        this.state.ready ??= null;
        upgradeOldHoi(this.state, Date.now());
        dropRemovedGame(this.state);
      }
    });
  }

  async init(code: string): Promise<boolean> {
    if (this.state) return false;
    this.state = newRoom(code, Date.now());
    await this.ctx.storage.put("state", this.state);
    await this.ctx.storage.setAlarm(this.state.expiresAt);
    return true;
  }

  async exists(): Promise<boolean> {
    return this.state !== null && Date.now() < this.state.expiresAt;
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade") !== "websocket") return new Response("expected websocket", { status: 426 });
    if (!(await this.exists())) return json({ error: "部屋が見つかりません" }, 404);
    const playerId = new URL(request.url).searchParams.get("playerId") ?? "";
    if (!PLAYER_ID_RE.test(playerId)) return json({ error: "bad player id" }, 400);

    // A phone that reconnects replaces its old socket.
    for (const old of this.ctx.getWebSockets(playerId)) {
      try {
        old.close(4000, "replaced");
      } catch {}
    }

    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    this.ctx.acceptWebSocket(server, [playerId]);
    server.serializeAttachment({ playerId } satisfies Attachment);
    server.send(JSON.stringify({ type: "state", state: this.view(playerId) } satisfies ServerMessage));
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    if (!this.state) return;
    const { playerId } = ws.deserializeAttachment() as Attachment;
    let msg: SentMessage | ClockPing;
    try {
      msg = JSON.parse(typeof raw === "string" ? raw : new TextDecoder().decode(raw));
    } catch {
      return;
    }
    if (msg.type === "clock") {
      ws.send(JSON.stringify({ type: "clock", t: msg.t, now: Date.now() } satisfies ServerMessage));
      return;
    }
    // Sent many times a second: pass it on without saving or resending the whole room.
    if (msg.type === "tiltPos") {
      const relay = relayTilt(this.state, playerId, msg);
      if (!relay) return;
      const out = JSON.stringify({ type: "tiltPos", id: playerId, ...relay.pos } satisfies ServerMessage);
      for (const id of relay.to) {
        for (const other of this.ctx.getWebSockets(id)) {
          try {
            other.send(out);
          } catch {}
        }
      }
      return;
    }
    // A dozen people tapping several times a second: only what changed goes out, a few taps at a time.
    if (msg.type === "paintTap") {
      const p = this.state.phase === "playing" ? this.state.game?.paint : null;
      const change = p && tapPaint(p, playerId, msg.cell, msg.t, Date.now());
      if (!change) return;
      if (this.painted.push(change) === 1) setTimeout(() => this.flushPaint(p.startAt), PAINT_FLUSH_MS);
      return;
    }
    // Let the room logic see who is connected right now (offline players sit the next game out).
    markOnline(this.state, this.onlineIds(), Date.now());
    try {
      this.state = applyMessage(this.state, playerId, msg, { now: Date.now(), rand: Math.random });
    } catch (e) {
      const message = e instanceof RoomError ? e.message : "エラーが起きました";
      if (!(e instanceof RoomError)) console.error(e);
      ws.send(JSON.stringify({ type: "error", message, ...(e instanceof RoomFullError && { full: true }) } satisfies ServerMessage));
      return;
    }
    await this.ctx.storage.put("state", this.state);
    this.broadcast();
  }

  private flushPaint(game: number) {
    const out = JSON.stringify({ type: "paint", game, changes: this.painted } satisfies ServerMessage);
    this.painted = [];
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(out);
      } catch {}
    }
    if (!this.state || Date.now() - this.paintSavedAt < PAINT_SAVE_MS) return;
    this.paintSavedAt = Date.now();
    this.ctx.waitUntil(this.ctx.storage.put("state", this.state));
  }

  async webSocketClose(ws: WebSocket) {
    try {
      ws.close();
    } catch {}
    await this.left(ws);
  }

  async webSocketError(ws: WebSocket) {
    await this.left(ws);
  }

  private async left(ws: WebSocket) {
    if (!this.state) return;
    markOnline(this.state, this.onlineIds(ws), Date.now());
    this.broadcast(ws);
    await this.ctx.storage.put("state", this.state);
  }

  async alarm() {
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.close(4001, "expired");
      } catch {}
    }
    this.state = null;
    await this.ctx.storage.deleteAll();
  }

  private onlineIds(closing?: WebSocket): Set<string> {
    const online = new Set<string>();
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === closing || ws.readyState !== WebSocket.READY_STATE_OPEN) continue;
      online.add((ws.deserializeAttachment() as Attachment).playerId);
    }
    return online;
  }

  /** The state with each player's live connection status filled in. */
  private view(viewerId: string, closing?: WebSocket): RoomState {
    const s = publicView(this.state!, viewerId);
    const online = this.onlineIds(closing);
    const players = s.players.map((p) => ({ ...p, connected: online.has(p.id) }));
    return { ...s, players, stalled: stalledBy({ ...this.state!, players }) };
  }

  private broadcast(closing?: WebSocket) {
    if (!this.state) return;
    // Each phone gets its own view, because some games show each player different secrets.
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === closing) continue;
      try {
        const { playerId } = ws.deserializeAttachment() as Attachment;
        ws.send(JSON.stringify({ type: "state", state: this.view(playerId, closing) } satisfies ServerMessage));
      } catch {}
    }
  }
}

interface Backup {
  saved: Saved;
  /** Goes up with every change, so a phone can tell that another one was faster. */
  rev: number;
}

/** One Durable Object per backup code. Kept for good: there is no alarm. */
export class SavedList extends DurableObject<Env> {
  async read(): Promise<Backup | null> {
    return (await this.ctx.storage.get<Backup>("backup")) ?? null;
  }

  async create(saved: Saved): Promise<boolean> {
    if (await this.read()) return false;
    await this.ctx.storage.put("backup", { saved, rev: 1 } satisfies Backup);
    return true;
  }

  /** The new rev, false when the list changed since `base`, null when there is no such list. */
  async replace(base: number, saved: Saved): Promise<number | false | null> {
    const now = await this.read();
    if (!now) return null;
    if (now.rev !== base) return false;
    await this.ctx.storage.put("backup", { saved, rev: base + 1 } satisfies Backup);
    return base + 1;
  }
}
