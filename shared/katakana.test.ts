import { describe, expect, it } from "vitest";
import { KATAKANA_SETTLE_MS, katakanaScores, katakanaSecondsFor } from "./katakana";
import { applyMessage, newRoom, publicView } from "./room";
import { allReady } from "./testing";
import type { ClientMessage, RoomState } from "./types";

let now = 1000;
const ctx = { get now() { return now; }, rand: () => 0.5 };
const send = (s: RoomState, id: string, msg: ClientMessage) => applyMessage(s, id, msg, ctx);
const kata = (s: RoomState) => s.game!.katakana!;
/** Lets the new word be described for a while. */
const talk = () => (now += KATAKANA_SETTLE_MS);

function started(names: string[], teams?: Record<string, "A" | "B">): RoomState {
  now = 1000;
  let s = newRoom("ABCD", 0);
  for (const n of [...names, "watcher"]) s = send(s, n, { type: "join", playerId: n, name: n });
  if (teams) for (const [id, t] of Object.entries(teams)) s = send(s, id, { type: "setTeam", team: t });
  s = send(s, names[0], { type: "openEntry", sameGame: false });
  s = send(s, "watcher", { type: "entry", choice: "watch" });
  s = send(s, names[0], { type: "toSelect" });
  return allReady(send(s, names[0], { type: "selectGame", game: "katakana", config: { seconds: 45, mode: teams ? "team" : "solo" } }), ctx);
}

describe("カタカナ禁止説明", () => {
  it("お題は説明する人にだけ見える", () => {
    let s = started(["a", "b", "c"]);
    const [x, y] = kata(s).order;
    expect(() => send(s, y, { type: "katakanaStart" })).toThrow("番ではありません");
    s = send(s, x, { type: "katakanaStart" });
    expect(kata(publicView(s, x)).topic).toBeTruthy();
    for (const other of [y, "watcher"]) {
      expect(kata(publicView(s, other)).topic).toBeNull();
      expect(kata(publicView(s, other)).deck).toEqual([]);
    }
  });

  it("正解は2人に1点ずつ、アウトは説明した人が1点減って次のお題へ", () => {
    let s = started(["a", "b", "c"]);
    const [x, y, z] = kata(s).order;
    s = send(s, x, { type: "katakanaStart" });
    s = send(s, x, { type: "katakanaMark", result: "correct", by: y, seq: kata(s).seq });
    const word = kata(s).topic;
    talk();
    s = send(s, z, { type: "katakanaOut", seq: kata(s).seq });
    expect(kata(s).topic).not.toBe(word);
    expect(kata(s).lastOut).toEqual({ topic: word, by: z });
    expect(katakanaScores(kata(s))).toEqual({ [x]: 0, [y]: 1 });
    talk();
    s = send(s, y, { type: "katakanaOut", seq: kata(s).seq });
    for (let i = 0; i < 3; i++) s = send(s, "a", { type: "katakanaEnd" });
    expect(s.phase).toBe("result");
    expect(s.game!.result).toMatchObject({ winners: [y], losers: [x] });
  });

  it("何人が同時に押しても、アウトは1回だけ", () => {
    let s = started(["a", "b", "c"]);
    const [x, y, z] = kata(s).order;
    s = send(s, x, { type: "katakanaStart" });
    talk();
    const seq = kata(s).seq;
    s = send(s, y, { type: "katakanaOut", seq });
    s = send(s, z, { type: "katakanaOut", seq }); // meant for the same word
    s = send(s, y, { type: "katakanaOut", seq: kata(s).seq }); // a double tap
    s = send(s, x, { type: "katakanaMark", result: "correct", by: y, seq }); // the word is already gone
    expect(kata(s).turns[0]).toMatchObject({ correct: [], outs: [{ by: y }] });
    expect(kata(s).turns[0].outs).toHaveLength(1);
  });

  it("説明する人・見学者・時間切れのあとは、アウトにできない", () => {
    let s = started(["a", "b", "c"]);
    const [x, y] = kata(s).order;
    s = send(s, x, { type: "katakanaStart" });
    talk();
    const out: ClientMessage = { type: "katakanaOut", seq: kata(s).seq };
    expect(() => send(s, x, out)).toThrow("アウト");
    expect(() => send(s, "watcher", out)).toThrow("アウト");
    now = kata(s).endsAt;
    expect(kata(send(s, y, out)).turns[0].outs).toEqual([]);
  });

  it("まちがえたアウトは、押した人だけが次のお題の間に取り消せる", () => {
    let s = started(["a", "b", "c"]);
    const [x, y, z] = kata(s).order;
    s = send(s, x, { type: "katakanaStart" });
    talk();
    s = send(s, y, { type: "katakanaOut", seq: kata(s).seq });
    const undo: ClientMessage = { type: "katakanaUndo", seq: kata(s).seq };
    expect(kata(send(s, z, undo)).turns[0].outs).toHaveLength(1);
    expect(kata(send(s, y, undo)).turns[0].outs).toEqual([]);
    expect(kata(send(send(s, y, undo), y, undo)).turns[0].outs).toEqual([]);
    s = send(s, x, { type: "katakanaMark", result: "pass", seq: kata(s).seq });
    expect(kata(send(s, y, undo)).turns[0].outs).toHaveLength(1);
  });

  it("チーム戦は交互に説明し、アウトは相手チームだけが押せる", () => {
    const teams = { a: "A", b: "A", c: "B", d: "B" } as const;
    let s = started(["a", "b", "c", "d"], teams);
    const order = kata(s).order as (keyof typeof teams)[];
    expect(order.map((id) => teams[id])).toEqual(["A", "B", "A", "B"]);
    s = send(s, order[0], { type: "katakanaStart" });
    talk();
    expect(() => send(s, order[2], { type: "katakanaOut", seq: kata(s).seq })).toThrow("アウト");
    s = send(s, order[1], { type: "katakanaOut", seq: kata(s).seq });
    for (let i = 0; i < 4; i++) s = send(s, "a", { type: "katakanaEnd" });
    expect(s.game!.result!.losers.sort()).toEqual(["a", "b"]);
    expect(s.game!.result!.winners.sort()).toEqual(["c", "d"]);
  });
});

describe("カタカナ禁止説明：人数と持ち時間", () => {
  it("人数が多いほど、最初の持ち時間が短い", () => {
    expect([3, 6, 7, 9, 10, 12].map(katakanaSecondsFor)).toEqual([45, 45, 30, 30, 20, 20]);
  });
});
