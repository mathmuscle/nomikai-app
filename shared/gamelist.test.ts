import { describe, expect, it } from "vitest";
import { fitsBest, GAMES, KINDS, kindOf, recommend, suggest } from "../src/games";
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

describe("今のおすすめ", () => {
  const none = () => 0;

  it.each([2, 3, 5, 8, 12])("%i人で遊べる全ゲームが、重複なく1回ずつ出る", (players) => {
    const sets = suggest(players, "ABCD:0", none);
    const ids = sets.flat().map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort()).toEqual(recommend(null, players, null).map((g) => g.id).sort());
    for (const set of sets.slice(0, -1)) expect(set).toHaveLength(3);
  });

  it.each([2, 5, 10, 12])("%i人の最初の3つは、おすすめ人数に合い、タイプが違う", (players) => {
    const [first] = suggest(players, "ABCD:0", none);
    expect(first.every((g) => fitsBest(g.id, players))).toBe(true);
    expect(new Set(first.map((g) => kindOf(g.id))).size).toBe(3);
  });

  it("どのスマホでも同じで、1ゲーム終わると変わる", () => {
    const ids = (seed: string) => suggest(5, seed, none)[0].map((g) => g.id);
    expect(ids("ABCD:0")).toEqual(ids("ABCD:0"));
    expect(ids("ABCD:0")).not.toEqual(ids("ABCD:1"));
  });

  it("遊んだゲームは後ろに回る", () => {
    const top = suggest(5, "ABCD:0", none)[0][0].id;
    const after = suggest(5, "ABCD:0", (id) => (id === top ? 1 : 0));
    expect(after[0].map((g) => g.id)).not.toContain(top);
  });

  it("時間を選ばなければ全部、選べばその時間で終わるゲームだけ", () => {
    expect(recommend(3, 5, null).every((g) => g.minMinutes <= 3)).toBe(true);
    expect(recommend(null, 5, null).length).toBeGreaterThan(recommend(3, 5, null).length);
  });
});
