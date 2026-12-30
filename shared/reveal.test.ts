import { describe, expect, it } from "vitest";
import { GAMES } from "../src/games";
import { applyMessage, MIN_PLAYERS_BY_GAME, publicView } from "./room";
import { isSkType, SK_CHOICES } from "./shinken";
import { onReveal, revealLast } from "./reveal";
import { SOLO_ME, SoloRoom } from "./solo";
import { stepOf } from "./step";
import type { Game, GameSpec, GameType, RoomState } from "./types";

const HOUR = 60 * 60_000;

function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** Games that used to go on by themselves, and what their answer or result screens look like. */
const SHOWS: [GameType, string, (g: Game) => boolean][] = [
  ["maru", "正解", (g) => g.maru!.revealed],
  ["kieta", "正解", (g) => g.kieta!.revealed],
  ["ladder", "正解", (g) => g.ladder!.revealed],
  ["hikari", "正解", (g) => g.hikari!.revealed],
  ["stroop", "正解", (g) => g.stroop!.revealed],
  ["ato", "正解", (g) => g.ato!.revealed],
  ["hoi", "ホイの結果", (g) => g.hoi!.revealed],
  ["gocha", "正解", (g) => g.sk!.kind === "gocha" && g.sk!.stage === "show"],
  ["ghost", "正解", (g) => g.sk!.kind === "ghost" && g.sk!.stage === "show"],
  ["taku2", "正解", (g) => g.sk!.kind === "taku2" && g.sk!.stage === "show"],
  ["taku2", "1周の結果", (g) => g.sk!.kind === "taku2" && g.sk!.stage === "lap"],
  ["limit", "脱落", (g) => g.sk!.kind === "limit" && g.sk!.stage === "show"],
  ["limit", "1周の結果", (g) => g.sk!.kind === "limit" && g.sk!.stage === "lap"],
  ["moji2", "脱落", (g) => g.sk!.kind === "moji2" && g.sk!.stage === "out"],
  ["kakehoi", "ホイの結果", (g) => g.sk!.kind === "kakehoi" && g.sk!.revealed],
  ["kakejan", "勝負の結果", (g) => g.sk!.kind === "kakejan" && g.sk!.stage === "show"],
  ["clap", "脱落", (g) => g.clap!.stage === "out"],
  ["doubt", "ダウトの結果", (g) => g.doubt!.calls > 0 && !g.doubt!.play],
];

/** Lets bots play while the person testing watches, up to the first such screen. */
function shown(game: GameType, onShow: (g: Game) => boolean): { s: RoomState; now: number } {
  for (let seed = 1; seed < 20; seed++) {
    let now = 1_000_000;
    const room = new SoloRoom("ナオト", Math.max(4, MIN_PLAYERS_BY_GAME[game]) + 1, now, seeded(seed));
    const press = (msg: Parameters<SoloRoom["send"]>[0]) => room.send(msg, now);
    press({ type: "openEntry", sameGame: false });
    press({ type: "entry", choice: "watch" });
    press({ type: "toSelect" });
    press({ type: "selectGame", ...({ game, config: { mode: "solo", ...(isSkType(game) ? { n: SK_CHOICES[game].choices[0] } : {}) } } as GameSpec) });
    press({ type: "oneLoss", on: false });
    for (const end = now + HOUR; now < end && room.state.phase !== "result"; ) {
      now += 200;
      room.tick(now);
      if (room.state.phase === "playing") press({ type: "roundTimeUp" });
      if (room.state.phase === "playing" && onShow(room.state.game!)) return { s: room.state, now };
    }
  }
  throw new Error(`${game}: never shown`);
}

describe("答え合わせのあとは、ボタンを押すまで進まない", () => {
  it.each(SHOWS)("%s（%s）", (game, _what, onShow) => {
    const { s, now } = shown(game, onShow);
    const later = { now: now + HOUR, rand: seeded(5) };
    const at = stepOf(s);
    const [a, b] = s.game!.participants;
    // However long it takes, the screen stays.
    const waited = applyMessage(s, a, { type: "roundTimeUp" }, later);
    expect(waited).toEqual(s);
    // Phones and server name the step alike, or presses would be lost.
    expect(onReveal(s.game!)).toBe(true);
    for (const id of [a, b, SOLO_ME]) {
      const view = publicView(s, id);
      expect(stepOf(view)).toBe(at);
      expect(onReveal(view.game!)).toBe(true);
      expect(revealLast(view.game!)).toBe(revealLast(s.game!));
    }
    // Someone who is only watching can't move the others on.
    expect(() => applyMessage(s, SOLO_ME, { type: "revealNext", at }, later)).toThrow("参加していません");
    const next = applyMessage(s, a, { type: "revealNext", at }, later);
    expect(stepOf(next)).not.toBe(at);
    // Two people pressing at once go on only once.
    expect(applyMessage(next, b, { type: "revealNext", at }, later)).toBe(next);
  });

  it.each(["hoi", "kakehoi", "kakejan", "doubt"] as GameType[])("%s は、結果が見える前に押しても進まない", (game) => {
    const { s, now } = shown(game, SHOWS.find(([id]) => id === game)![2]);
    expect(applyMessage(s, s.game!.participants[0], { type: "revealNext" }, { now, rand: seeded(5) })).toEqual(s);
  });

  it("答え合わせでない画面では何も起きない", () => {
    const { s, now } = shown("kieta", (g) => !g.kieta!.revealed);
    expect(applyMessage(s, s.game!.participants[0], { type: "revealNext" }, { now, rand: seeded(5) })).toEqual(s);
  });

  it("対象のゲームはどれも一覧にある", () => {
    for (const [id] of SHOWS) expect(GAMES.some((g) => g.id === id && g.available), id).toBe(true);
  });
});
