import { describe, expect, it } from "vitest";
import { addFolder, EMPTY, isSaved, nameProblem, parseSaved, quickSave, removeFolder, renameFolder, toggleGame } from "./saved";

const games = (s: typeof EMPTY) => s.folders.map((f) => [f.name, f.games]);

describe("気になるゲームの保存", () => {
  it("最初は「気になる」に1タップで入る", () => {
    expect(games(quickSave(EMPTY, "baba", "x"))).toEqual([["気になる", ["baba"]]]);
  });

  it("次の1タップは、最後に保存したフォルダに入る", () => {
    const s = quickSave(addFolder(EMPTY, "b", " 忘年会 ", "baba"), "slot", "x");
    expect(games(s)).toEqual([["気になる", []], ["忘年会", ["baba", "slot"]]]);
  });

  it("1つのゲームを複数のフォルダに入れ、片方だけ外せる", () => {
    let s = addFolder(quickSave(EMPTY, "baba", "x"), "b", "2人用", "baba");
    s = toggleGame(s, "first", "baba");
    expect(games(s)).toEqual([["気になる", []], ["2人用", ["baba"]]]);
    expect(isSaved(s, "baba")).toBe(true);
    expect(isSaved(toggleGame(s, "b", "baba"), "baba")).toBe(false);
  });

  it("フォルダを全部消しても、また保存できる", () => {
    const s = removeFolder(EMPTY, "first");
    expect(s.folders).toEqual([]);
    expect(parseSaved(JSON.stringify(s)).folders).toEqual([]);
    expect(games(quickSave(s, "baba", "x"))).toEqual([["気になる", ["baba"]]]);
  });

  it("空の名前と同じ名前は使えない。自分の名前のままは使える", () => {
    const s = renameFolder(addFolder(EMPTY, "b", "家"), "b", "お店");
    expect(nameProblem(s, "　 ")).not.toBeNull();
    expect(nameProblem(s, "お店 ")).not.toBeNull();
    expect(nameProblem(s, "お店", "b")).toBeNull();
    expect(nameProblem(s, "家")).toBeNull();
  });

  it("壊れたデータでも落ちない", () => {
    for (const t of [null, "", "{", "3", '{"folders":1}']) expect(parseSaved(t)).toEqual(EMPTY);
    expect(parseSaved('{"folders":[null,{"id":"a","name":"n","games":["x","x",1]}]}').folders).toEqual([{ id: "a", name: "n", games: ["x"] }]);
  });
});
