// Keeps the saved games on this phone.
import { useSyncExternalStore } from "react";
import { EMPTY, parseSaved, type Saved } from "../shared/saved";

const KEY = "nomikai:savedGames";

let current: Saved | null = null;
/** False once the phone refused to store something, as private browsing can. */
let stored = true;
const listeners = new Set<() => void>();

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

export function updateSaved(change: (s: Saved) => Saved) {
  current = change(read());
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
    stored = true;
  } catch {
    stored = false;
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  // The app open in another tab saved something.
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY && e.key !== null) return;
    current = null;
    listener();
  };
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export const useSaved = () => useSyncExternalStore(subscribe, read);
export const canStore = () => stored;
export const newFolderId = () => crypto.randomUUID();
