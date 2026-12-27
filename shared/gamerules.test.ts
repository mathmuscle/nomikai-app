import { describe, expect, it } from "vitest";
import { applyMessage, newRoom, publicView, specOf } from "./room";
import { allReady } from "./testing";
import type { ClientMessage, GameSpec } from "./types";
import { rulesFor } from "../src/rules";

const ctx = { now: 1000, rand: () => 0.5 };

/** The rules a phone can show during the game, from what the server sends it. */
function rulesWhilePlaying(spec: GameSpec, viewer: string): { shown: string[]; before: string[] } {
  const names = ["a", "b", "c", "d"];
  let s = newRoom("ABCD", 0);
  const send = (id: string, msg: ClientMessage) => (s = applyMessage(s, id, msg, ctx));
  for (const n of names) send(n, { type: "join", playerId: n, name: n });
  send("d", { type: "openEntry", sameGame: false });
  send("d", { type: "entry", choice: "watch" });
  send("a", { type: "toSelect" });
  send("a", { type: "selectGame", ...spec });
  const before = rulesFor(s.pendingGame!, s.ready!.participants.length);
  s = allReady(s, ctx);
  expect(s.phase).toBe("playing");
  const game = publicView(s, viewer).game!;
  return { shown: rulesFor(specOf(game), game.participants.length), before };
}

describe("ゲーム中のルール", () => {
  const specs: GameSpec[] = [
    { game: "ngword", config: { minutes: 10 } },
    { game: "janken", config: { rule: "lose" } },
    { game: "kuji", config: { hits: 1, misses: 1 } },
    { game: "stack", config: { mode: "solo" } },
    { game: "umigame", config: { length: "full" } },
    { game: "daifugo", config: { revolution: true, eight: true } },
    { game: "mahjong", config: { laps: 0, riichi: false, safe: true } },
    { game: "approx", config: { questions: 3 } },
  ];
  it.each(specs.map((s) => [s.game, s] as const))("%s: 準備OKの画面と同じルールが、参加者にも見学者にも出る", (_game, spec) => {
    for (const viewer of ["b", "d"]) {
      const { shown, before } = rulesWhilePlaying(spec, viewer);
      expect(shown).toEqual(before);
    }
  });

  it.each(["warai", "relay", "approx", "tilt", "numtouch"] as const)("%s: チーム戦のルールが、ゲーム中も出る", (game) => {
    const names = ["a", "b", "c", "d"];
    let s = newRoom("ABCD", 0);
    for (const n of names) s = applyMessage(s, n, { type: "join", playerId: n, name: n }, ctx);
    names.forEach((n, i) => (s = applyMessage(s, n, { type: "setTeam", team: i % 2 ? "A" : "B", playerId: n }, ctx)));
    s = applyMessage(s, "a", { type: "openSelect" }, ctx);
    s = applyMessage(s, "a", { type: "selectGame", game, config: { questions: 3, mode: "team" } } as ClientMessage, ctx);
    const before = rulesFor(s.pendingGame!, 4);
    s = allReady(s, ctx);
    expect(rulesFor(specOf(publicView(s, "b").game!), 4)).toEqual(before);
    expect(before.join("")).toContain("チーム");
  });
});
