import { describe, expect, it } from "vitest";
import { GAMES } from "../src/games";
import { pointsFor, rulesFor } from "../src/rules";
import type { GameSpec } from "./types";

/** Every setting the rules text looks at, so one config fits all games. */
const settings = (mode: "solo" | "team") => ({
  mode, missions: 3, race: mode === "team", loserCount: 1, hits: 1, misses: 1, rule: "win", length: "full", laps: 1, riichi: true, safe: true, revolution: true, eight: true,
});

describe("始める前の要点", () => {
  const specs = GAMES.filter((g) => g.available).flatMap((g) => (["solo", "team"] as const).map((mode) => [g.id, mode] as const));
  it.each(specs)("%s（%s）: ルールが5行以上なら要点は3行", (game, mode) => {
    const spec = { game, config: settings(mode) } as unknown as GameSpec;
    const points = pointsFor(spec);
    const full = rulesFor(spec, 5);
    if (full.length > 4) expect(points).toHaveLength(3);
    if (points) expect(points.join("").length).toBeLessThan(full.join("").length);
  });

  it("大富豪は、今回使うローカルルールの名前を要点に出す", () => {
    expect(pointsFor({ game: "daifugo", config: { revolution: true, eight: true } })!.at(-1)).toContain("革命・8切り");
    expect(pointsFor({ game: "daifugo", config: {} })!.at(-1)).toBe("今回はローカルルールなし");
  });
});
