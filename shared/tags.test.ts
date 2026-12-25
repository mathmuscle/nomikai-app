import { describe, expect, it } from "vitest";
import { GAMES } from "../src/games";
import { ALL_TAGS, hasOwnTags, searchGames, tagsOf } from "../src/tags";

const listed = GAMES.filter((g) => g.available);
const ids = (q: string) => (searchGames(q) ?? []).map((g) => g.id);

describe("ハッシュタグ", () => {
  it.each(listed.map((g) => [g.name, g]))("%s にタグがある（src/tags.ts の TAGS）", (_name, g) => {
    expect(hasOwnTags(g.id)).toBe(true);
    expect(new Set(tagsOf(g)).size).toBe(tagsOf(g).length);
  });

  it.each(ALL_TAGS)("#%s を押すと、そのタグのゲームだけが出る", (tag) => {
    expect(ids(`#${tag}`).sort()).toEqual(listed.filter((g) => tagsOf(g).includes(tag)).map((g) => g.id).sort());
  });
});

describe("検索", () => {
  it.each(listed.map((g) => [g.name, g.id]))("「%s」で本人が一番上に出る", (name, id) => {
    expect(ids(name)[0]).toBe(id);
  });

  it.each([
    ["ばばぬき", "baba"],
    ["ババヌキ", "baba"],
    ["だいふ", "daifugo"],
    ["大貧民", "daifugo"],
    ["じゃんけん", "janken"],
    ["ｎｇ", "ngword"],
    ["しんけいすいじゃく", "memory"],
    ["しちならべ", "nana"],
    ["ばばb", "baba"],
    ["○×", "maru"],
    ["人狼", "wordwolf"],
    ["まーじゃん", "mahjong"],
  ])("「%s」で見つかる", (q, id) => {
    expect(ids(q)).toContain(id);
  });

  it("タグは読みがなや途中まででも、#なしでも見つかる", () => {
    expect(ids("#とらん").sort()).toEqual(ids("#トランプ").sort());
    expect(ids("＃トランプ").sort()).toEqual(ids("#トランプ").sort());
    expect(ids("おえかき")).toContain("shiritori");
  });

  it("2つ書くと、両方に合うものだけになる", () => {
    const both = ["baba", "daifugo", "doubt", "memory", "nana"];
    expect(ids("#トランプ #定番").sort()).toEqual(both);
    expect(ids("#トランプ#定番").sort()).toEqual(both);
  });

  it("何も書いていなければ検索しない。合うものがなければ0件", () => {
    for (const q of ["", "  ", "#", "！", "b", "ｂ"]) expect(searchGames(q)).toBeNull();
    expect(ids("ぬぬぬぬ")).toEqual([]);
  });
});
