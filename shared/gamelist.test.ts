import { describe, expect, it } from "vitest";
import { GAMES, KINDS, kindOf } from "../src/games";
import { listRules } from "../src/rules";

describe("ゲーム一覧", () => {
  const listed = GAMES.filter((g) => g.available);

  it.each(listed.map((g) => [g.name, g.id]))("%s のルールが出る", (_name, id) => {
    const sections = listRules(id);
    expect(sections.length).toBeGreaterThan(0);
    for (const { lines } of sections) {
      expect(lines.length).toBeGreaterThan(0);
      expect(lines.join("")).not.toMatch(/undefined|NaN/);
    }
  });

  it("全ゲームがどれかのタイプに入る", () => {
    const kinds = KINDS.map((k) => k.id);
    for (const g of listed) expect(kinds).toContain(kindOf(g.id));
  });
});
