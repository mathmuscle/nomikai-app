// 気になるゲーム: the games this phone has saved, in folders its owner names. Never sent to the room.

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
