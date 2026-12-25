// 気になるゲーム: the games this phone has saved, in folders its owner names. Never sent to the room,
// but backed up on the server under a secret code (src/savedStore.ts and SavedList in worker/index.ts).

export const FOLDER_NAME_MAX = 12;
export const FOLDERS_MAX = 20;
const FIRST_FOLDER = "気になる";

export interface Folder {
  id: string;
  name: string;
  /** Game ids, in the order they were saved. */
  games: string[];
}
export interface Saved {
  folders: Folder[];
  /** The folder that was saved to last: the next new game goes there with one tap. */
  last: string;
}

export const EMPTY: Saved = { folders: [{ id: "first", name: FIRST_FOLDER, games: [] }], last: "first" };

/** Reads what the phone stored. Anything broken is left out rather than breaking the list. */
export function parseSaved(text: string | null): Saved {
  try {
    const v = JSON.parse(text ?? "null") as Partial<Saved> | null;
    if (!v || !Array.isArray(v.folders)) return EMPTY;
    const folders = v.folders
      .filter((f) => f && typeof f.id === "string" && typeof f.name === "string" && Array.isArray(f.games))
      .map((f) => ({ id: f.id, name: f.name, games: [...new Set(f.games.filter((g) => typeof g === "string"))] }));
    return { folders, last: typeof v.last === "string" ? v.last : "" };
  } catch {
    return EMPTY;
  }
}

export const isSaved = (s: Saved, game: string) => s.folders.some((f) => f.games.includes(game));

export function toggleGame(s: Saved, folder: string, game: string): Saved {
  const adding = !s.folders.find((f) => f.id === folder)?.games.includes(game);
  return {
    folders: s.folders.map((f) => (f.id !== folder ? f : { ...f, games: adding ? [...f.games, game] : f.games.filter((g) => g !== game) })),
    last: adding ? folder : s.last,
  };
}

/** One tap: into the folder used last. Makes a folder when every one was deleted. */
export function quickSave(s: Saved, game: string, newId: string): Saved {
  if (isSaved(s, game)) return s;
  const target = s.folders.find((f) => f.id === s.last) ?? s.folders[0];
  if (target) return toggleGame(s, target.id, game);
  return { folders: [{ id: newId, name: FIRST_FOLDER, games: [game] }], last: newId };
}

/** Why this name can't be used, or null when it can. `self` is the folder being renamed. */
export function nameProblem(s: Saved, name: string, self?: string): string | null {
  const n = name.trim();
  if (!n) return "フォルダの名前を入れてください";
  if (s.folders.some((f) => f.id !== self && f.name === n)) return "同じ名前のフォルダがあります";
  return null;
}

export function addFolder(s: Saved, id: string, name: string, game?: string): Saved {
  return { folders: [...s.folders, { id, name: name.trim(), games: game ? [game] : [] }], last: game ? id : s.last };
}
export function renameFolder(s: Saved, id: string, name: string): Saved {
  return { ...s, folders: s.folders.map((f) => (f.id === id ? { ...f, name: name.trim() } : f)) };
}
export function removeFolder(s: Saved, id: string): Saved {
  return { ...s, folders: s.folders.filter((f) => f.id !== id) };
}

export const hasGames = (s: Saved) => s.folders.some((f) => f.games.length > 0);
/** Nothing worth keeping yet: no games, and only the folder everyone starts with. */
export const isPristine = (s: Saved) => !hasGames(s) && s.folders.length === 1 && s.folders[0].name === FIRST_FOLDER;

/**
 * Puts two versions together without losing a saved game.
 * `sameList`: both grew from one list (this phone and its backup), so folders are matched by id.
 * Otherwise they are two people's or two phones' own lists, where only the names mean anything.
 */
export function mergeSaved(server: Saved, local: Saved, sameList: boolean, newId: () => string): Saved {
  const folders = server.folders.map((f) => ({ ...f }));
  for (const mine of local.folders) {
    const match = (sameList && folders.find((f) => f.id === mine.id)) || folders.find((f) => f.name === mine.name);
    if (match) {
      if (match.id === mine.id && sameList) match.name = mine.name;
      match.games = [...new Set([...match.games, ...mine.games])];
    } else if (sameList || mine.games.length) {
      folders.push(folders.some((f) => f.id === mine.id) ? { ...mine, id: newId() } : { ...mine });
    }
  }
  return { folders, last: folders.some((f) => f.id === local.last) && sameList ? local.last : server.last };
}

/** What the server is willing to keep, or null when it isn't a list from this app. */
export function cleanSaved(v: unknown): Saved | null {
  if (!v || typeof v !== "object" || !Array.isArray((v as Saved).folders)) return null;
  const s = parseSaved(JSON.stringify(v));
  // Merging two phones can go past FOLDERS_MAX, so the server allows more than the screen does.
  if (s.folders.length > FOLDERS_MAX * 5) return null;
  const ok = s.folders.every(
    (f) => f.id.length <= 64 && f.name.length <= FOLDER_NAME_MAX && f.games.length <= 300 && f.games.every((g) => /^[a-z0-9]{1,24}$/i.test(g)),
  );
  return ok && s.last.length <= 64 ? s : null;
}

// The code that opens a backup: 12 letters and digits, without the ones that look alike.
export const CODE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const SAVE_CODE_RE = new RegExp(`^[${CODE_LETTERS}]{12}$`);

/** "abcd-efgh jkmn", full-width letters and so on become the plain code. null when it can't be one. */
export function readSaveCode(text: string): string | null {
  const code = text.normalize("NFKC").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return SAVE_CODE_RE.test(code) ? code : null;
}
export const showSaveCode = (code: string) => code.replace(/(.{4})(?=.)/g, "$1-");
