import { describe, expect, it } from "vitest";
import { handleKeep } from "./keep";
import { addFolder, cleanSaved, EMPTY, isPristine, isSaved, mergeSaved, nameProblem, parseSaved, quickSave, readSaveCode, removeFolder, renameFolder, showSaveCode, toggleGame } from "./saved";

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

describe("サーバーの控え", () => {
  const id = () => "new";
  const base = addFolder(quickSave(EMPTY, "baba", "x"), "b", "家", "slot");

  it("同じリストどうしは、どちらの保存も残り、名前の変更も残る", () => {
    const server = toggleGame(base, "b", "nana");
    const local = renameFolder(toggleGame(base, "b", "kuji"), "b", "実家");
    expect(games(mergeSaved(server, local, true, id))).toEqual([["気になる", ["baba"]], ["実家", ["slot", "nana", "kuji"]]]);
  });

  it("別のスマホのリストは、フォルダの名前で合わせる", () => {
    const other = addFolder(renameFolder(quickSave(EMPTY, "hoi", "x"), "first", "2人用"), "c", "家", "daruma");
    const m = mergeSaved(base, other, false, id);
    expect(games(m)).toEqual([["気になる", ["baba"]], ["家", ["slot", "daruma"]], ["2人用", ["hoi"]]]);
    expect(new Set(m.folders.map((f) => f.id)).size).toBe(3);
  });

  it("変なデータは受け取らない", () => {
    expect(cleanSaved(base)).toEqual(base);
    for (const v of [null, 1, {}, { folders: [{ id: "a", name: "あ".repeat(13), games: [] }] }, { folders: [{ id: "a", name: "n", games: ["<b>"] }] }]) {
      expect(cleanSaved(v)).toBeNull();
    }
    expect(isPristine(EMPTY)).toBe(true);
    expect(isPristine(base)).toBe(false);
  });

  it("コードは小文字・全角・ハイフンつきでも読める", () => {
    expect(showSaveCode("ABCDEFGH2345")).toBe("ABCD-EFGH-2345");
    expect(readSaveCode("ａｂｃｄ-efgh 2345")).toBe("ABCDEFGH2345");
    expect(readSaveCode("ABCD")).toBeNull();
  });

  it("コードをクッキーに残し、次に開いたときに返す", async () => {
    const url = "https://example.com/keep";
    const post = (type: string) => handleKeep(new Request(url, { method: "POST", headers: { "content-type": type }, body: '{"code":"ABCDEFGH2345"}' }));
    const cookie = (await post("application/json")).headers.get("set-cookie")!;
    expect(cookie).toMatch(/HttpOnly.*Secure/);
    const back = await handleKeep(new Request(url, { headers: { cookie: `a=1; ${cookie.split(";")[0]}` } }));
    expect(await back.json()).toEqual({ code: "ABCDEFGH2345" });
    expect((await post("text/plain")).headers.get("set-cookie")).toBeNull();
    expect(await (await handleKeep(new Request(url))).json()).toEqual({ code: null });
  });
});
