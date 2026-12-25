// Keeps the saved games on this phone, with a backup on the server.
// The phone's copy is what the screen shows, so everything works offline; sync() brings the two together.
import { useSyncExternalStore } from "react";
import { EMPTY, hasGames, isPristine, mergeSaved, parseSaved, readSaveCode, type Saved } from "../shared/saved";
import { apiUrl } from "./api";

const KEY = "nomikai:savedGames";
const BACKUP_KEY = "nomikai:savedBackup";

interface Backup {
  code: string;
  /** The server's version this phone last saw. 0: none yet, so the lists on the two sides are unrelated. */
  rev: number;
  /** This phone has changes the server hasn't got. */
  dirty: boolean;
}

let current: Saved | null = null;
/** False once the phone refused to store something, as private browsing can. */
let stored = true;
/** Used only where the phone can't store anything. */
let backupInMemory: Backup | null = null;
let failed = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

function read(): Saved {
  if (!current) {
    try {
      current = parseSaved(localStorage.getItem(KEY));
    } catch {
      current = EMPTY;
      stored = false;
    }
  }
  return current;
}

function write(saved: Saved) {
  current = saved;
  try {
    localStorage.setItem(KEY, JSON.stringify(saved));
    stored = true;
  } catch {
    stored = false;
  }
}

/** Read afresh each time: another tab may have changed it. */
function readBackup(): Backup | null {
  if (!stored) return backupInMemory;
  try {
    const v = JSON.parse(localStorage.getItem(BACKUP_KEY) ?? "null") as Backup | null;
    return v && readSaveCode(v.code) ? v : null;
  } catch {
    return backupInMemory;
  }
}

function writeBackup(b: Backup | null) {
  backupInMemory = b;
  try {
    if (b) localStorage.setItem(BACKUP_KEY, JSON.stringify(b));
    else localStorage.removeItem(BACKUP_KEY);
  } catch {}
}

export const newFolderId = () => crypto.randomUUID();

export function updateSaved(change: (s: Saved) => Saved) {
  write(change(read()));
  const b = readBackup();
  if (b) writeBackup({ ...b, dirty: true });
  notify();
  clearTimeout(timer);
  timer = setTimeout(sync, 600);
}
let timer: ReturnType<typeof setTimeout> | undefined;

async function call(path: string, method = "GET", body?: unknown) {
  const res = await fetch(path, {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10_000),
  });
  if (res.status >= 500) throw new Error(`${res.status}`);
  return { status: res.status, data: await res.json().catch(() => null) };
}

let cookieFor: string | null = null;
/** Safari may delete all of the above; the cookie from /keep then still knows the code. */
async function rememberCode(code: string) {
  if (cookieFor === code) return;
  const { status } = await call("/keep", "POST", { code });
  if (status === 200) cookieFor = code;
}

let running = false;
let again = false;

/** Brings this phone and the server together. Safe to call at any time; offline, the next call catches up. */
export async function sync() {
  if (running) {
    again = true;
    return;
  }
  running = true;
  try {
    do {
      again = false;
      await syncOnce();
    } while (again);
    failed = false;
  } catch {
    failed = true;
  } finally {
    running = false;
    notify();
  }
}

async function syncOnce() {
  if (!readBackup()) {
    const { data } = await call("/keep");
    const code = readSaveCode(String(data?.code ?? ""));
    if (code) {
      writeBackup({ code, rev: 0, dirty: hasGames(read()) });
    } else {
      const sent = read();
      if (isPristine(sent)) return;
      const made = await call(apiUrl("/api/saved"), "POST", { saved: sent });
      if (made.status !== 201) throw new Error("not created");
      writeBackup({ code: made.data.code, rev: made.data.rev, dirty: read() !== sent });
    }
    notify();
  }
  const { code } = readBackup()!;
  const got = await call(apiUrl(`/api/saved/${code}`));
  if (got.status === 404) {
    // The server lost it. Start a new backup from this phone, unless the cookie is all there is.
    if (readBackup()?.rev) {
      const sent = read();
      const made = await call(apiUrl("/api/saved"), "POST", { saved: sent });
      if (made.status !== 201) throw new Error("not created");
      writeBackup({ code: made.data.code, rev: made.data.rev, dirty: read() !== sent });
      await rememberCode(made.data.code);
      return;
    }
    throw new Error("no backup");
  }
  if (got.status !== 200) throw new Error("not read");
  await rememberCode(code);

  // Nothing below waits before the phone's copy is settled, so no tap in between is lost.
  const b = readBackup();
  if (!b || b.code !== code) {
    again = true;
    return;
  }
  const server = parseSaved(JSON.stringify(got.data.saved));
  const rev = got.data.rev as number;
  if (!b.dirty) {
    if (b.rev !== rev) {
      write(server);
      writeBackup({ code, rev, dirty: false });
      notify();
    }
    return;
  }
  if (b.rev !== rev) {
    write(mergeSaved(server, read(), b.rev > 0, newFolderId));
    writeBackup({ code, rev, dirty: true });
    notify();
  }
  const sent = read();
  const put = await call(apiUrl(`/api/saved/${code}`), "PUT", { base: rev, saved: sent });
  if (put.status === 409) {
    again = true;
    return;
  }
  if (put.status !== 200) throw new Error("not written");
  const same = read() === sent;
  if (readBackup()?.code === code) writeBackup({ code, rev: put.data.rev, dirty: !same });
  if (!same) again = true;
}

/** Joins the list behind a code from another phone, keeping what this phone already had. Returns why it failed, or null. */
export async function joinBackup(text: string): Promise<string | null> {
  const code = readSaveCode(text);
  if (!code) return "コードは英数字12文字です";
  if (code === readBackup()?.code) return "このスマホのコードです";
  try {
    const { status } = await call(apiUrl(`/api/saved/${code}`));
    if (status !== 200) return "このコードは見つかりませんでした";
  } catch {
    return "通信できませんでした。もう一度お試しください";
  }
  writeBackup({ code, rev: 0, dirty: hasGames(read()) });
  await sync();
  return null;
}

let started = false;
function subscribe(listener: () => void) {
  // The app open in another tab saved something.
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY && e.key !== null) return;
    current = null;
    listener();
  };
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  if (!started) {
    started = true;
    void sync();
    window.addEventListener("online", () => void sync());
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") void sync();
    });
  }
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export const useSaved = () => useSyncExternalStore(subscribe, read);
export const canStore = () => stored;
/** The code that brings this list back on any phone. null until something is saved. */
export const useBackupCode = () => useSyncExternalStore(subscribe, () => readBackup()?.code ?? null);
/** True while the last try to reach the server went wrong. */
export const useBackupFailed = () => useSyncExternalStore(subscribe, () => failed);
