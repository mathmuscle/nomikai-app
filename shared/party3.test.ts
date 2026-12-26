import { describe, expect, it } from "vitest";
import { applyMessage, newRoom, publicView } from "./room";
import { allReady } from "./testing";
import { PENALTIES, PER_LOSER_PUSHUPS } from "./penalties";
import { normalizeAnswer, telCurrent } from "./party3";
import type { ClientMessage, GameSpec, RoomState } from "./types";

let now = 1000;
const ctx = { get now() { return now; }, rand: () => 0.5 };
const send = (s: RoomState, id: string, msg: ClientMessage) => applyMessage(s, id, msg, ctx);

function started(names: string[], spec: GameSpec): RoomState {
  now = 1000;
  let s = newRoom("ABCD", 0);
  for (const n of names) s = send(s, n, { type: "join", playerId: n, name: n });
  s = send(s, names[0], { type: "openEntry", sameGame: false });
  s = send(s, names[0], { type: "toSelect" });
  return allReady(send(s, names[0], { type: "selectGame", ...spec }), ctx);
}

describe("以心伝心", () => {
  it("hides answers until reveal and scores matching answers", () => {
    let s = started(["a", "b", "c"], { game: "match", config: { mode: "solo", rounds: 3 } });
    s = send(s, "a", { type: "matchAnswer", text: "リンゴ" });
    expect(publicView(s, "b").game!.match!.answers.a).toBe("");
    s = send(s, "b", { type: "matchAnswer", text: " りんご " });
    s = send(s, "c", { type: "matchAnswer", text: "いちご" });
    expect(s.game!.match!.revealed).toBe(true);
    expect(s.game!.match!.scores).toEqual({ a: 1, b: 1, c: 0 });
    s = send(s, "a", { type: "closeRound" });
    expect(s.game!.result!.winners.sort()).toEqual(["a", "b"]);
    expect(s.game!.result!.losers).toEqual(["c"]);
    expect(normalizeAnswer("ＡＢＣ　リンゴ")).toBe("abcりんご");
  });

  const threeRounds: GameSpec = { game: "match", config: { mode: "solo", rounds: 3 } };

  it("stays open while someone rewrites an answer", () => {
    let s = started(["a", "b", "c"], threeRounds);
    s = send(s, "a", { type: "matchAnswer", text: "りんご" });
    s = send(s, "a", { type: "matchEdit", on: true });
    s = send(s, "b", { type: "matchAnswer", text: "いちご" });
    s = send(s, "c", { type: "matchAnswer", text: "いちご" });
    expect(s.game!.match!.revealed).toBe(false);
    expect(() => send(s, "b", { type: "matchNext" })).toThrow("書き直している");
    const kept = send(s, "a", { type: "matchEdit", on: false });
    expect(kept.game!.match!.history[0].answers.a).toBe("りんご");
    s = send(s, "a", { type: "matchAnswer", text: "いちご" });
    expect(s.game!.match!.revealed).toBe(true);
    expect(s.game!.match!.scores).toEqual({ a: 2, b: 2, c: 2 });
  });

  it("does not wait for a rewriter whose phone went offline", () => {
    let s = started(["a", "b", "c"], threeRounds);
    s = send(s, "a", { type: "matchAnswer", text: "りんご" });
    s = send(s, "a", { type: "matchEdit", on: true });
    s.players.find((p) => p.id === "a")!.connected = false;
    s = send(s, "b", { type: "matchNext" });
    expect(s.game!.match!.revealed).toBe(true);
    expect(s.game!.match!.history[0].answers.a).toBe("りんご");
  });

  it("offers 10 rounds, all with different topics", () => {
    const s = started(["a", "b", "c"], { game: "match", config: { mode: "solo", rounds: 10 } });
    expect(new Set(s.game!.match!.topics).size).toBe(10);
  });
});

describe("連打バトル", () => {
  it("counts after a countdown, keeps every tap, most taps wins", () => {
    let s = started(["a", "b"], { game: "mash", config: { mode: "solo", seconds: 10 } });
    expect(s.game!.mash!.startsAt).toBe(4000);
    expect(s.game!.mash!.endsAt).toBe(14000);
    s = send(s, "a", { type: "mashSubmit", count: 9999 });
    s = send(s, "b", { type: "mashSubmit", count: 40 });
    expect(s.game!.mash!.counts.a).toBe(9999);
    expect(s.game!.result!.winners).toEqual(["a"]);
    expect(s.game!.result!.losers).toEqual(["b"]);
  });

  it("treats broken counts as zero", () => {
    let s = started(["a", "b", "c"], { game: "mash", config: { mode: "solo", seconds: 10 } });
    s = send(s, "a", { type: "mashSubmit", count: Infinity });
    s = send(s, "b", { type: "mashSubmit", count: -5 });
    s = send(s, "c", { type: "mashSubmit", count: 30 });
    expect(s.game!.mash!.counts).toEqual({ a: 0, b: 0, c: 30 });
  });
});

describe("ウソつき自己紹介", () => {
  const w = (s: RoomState, id: string, lie = 1) => send(s, id, { type: "liarWrite", statements: ["x", "y", "z"], lie });
  it("hides lies, scores voters and the speaker", () => {
    let s = started(["a", "b", "c"], { game: "liar", config: { statements: 3 } });
    expect(() => send(s, "a", { type: "liarWrite", statements: ["x", "", "z"], lie: 0 })).toThrow("3つとも");
    s = w(s, "a");
    expect(publicView(s, "b").game!.liar!.entries.a).toEqual({ statements: [], lie: -1 });
    s = w(s, "b");
    s = w(s, "c");
    const l = s.game!.liar!;
    expect(l.stage).toBe("vote");
    const speaker = l.order[0];
    const voters = ["a", "b", "c"].filter((x) => x !== speaker);
    expect(publicView(s, voters[0]).game!.liar!.entries[speaker]!.lie).toBe(-1);
    expect(publicView(s, voters[0]).game!.liar!.entries[speaker]!.statements).toHaveLength(3);
    expect(() => send(s, speaker, { type: "liarVote", choice: 0 })).toThrow("自分");
    s = send(s, voters[0], { type: "liarVote", choice: 1 }); // right
    s = send(s, voters[1], { type: "liarVote", choice: 0 }); // fooled
    expect(s.game!.liar!.stage).toBe("reveal");
    expect(s.game!.liar!.scores[voters[0]]).toBe(1);
    expect(s.game!.liar!.scores[speaker]).toBe(1);
    s = send(s, "a", { type: "liarNext" });
    expect(s.game!.liar!.index).toBe(1);
    s = send(s, "a", { type: "closeRound" }); // reveal
    s = send(s, "a", { type: "liarNext" });
    s = send(s, "a", { type: "liarNext" }); // vote → reveal for the 3rd
    s = send(s, "a", { type: "liarNext" }); // finish
    expect(s.phase).toBe("result");
  });

  it("can start with only those who wrote", () => {
    let s = started(["a", "b", "c"], { game: "liar", config: { statements: 3 } });
    s = w(s, "a");
    s = send(s, "b", { type: "closeRound" });
    expect(s.game!.liar!.order).toEqual(["a"]);
    expect(s.game!.liar!.stage).toBe("vote");
  });
});

describe("お絵かき伝言ゲーム", () => {
  it("alternates draw and guess, hides everything but the step before yours", () => {
    let s = started(["a", "b", "c", "d"], { game: "tel", config: { seconds: 60 } });
    const t = s.game!.tel!;
    const [p0, p1, p2, p3] = t.order;
    expect(publicView(s, p0).game!.tel!.topic).toBe(t.topic);
    expect(publicView(s, p1).game!.tel!.topic).toBeNull();
    s = send(s, p0, { type: "telSubmit", image: "data:image/png;base64,AA" });
    expect(publicView(s, p1).game!.tel!.steps[0].image).toBe("data:image/png;base64,AA");
    expect(publicView(s, p2).game!.tel!.steps[0].image).toBeNull();
    expect(() => send(s, p2, { type: "telSubmit", word: "x" })).toThrow("番ではありません");
    s = send(s, p1, { type: "telSubmit", word: "ぞう" });
    s = send(s, p2, { type: "telSubmit", image: "data:image/png;base64,BB" });
    s = send(s, p3, { type: "telSubmit", word: "マンモス" });
    expect(telCurrent(s.game!.tel!)).toBeNull();
    expect(s.phase).toBe("result");
    expect(s.game!.result!.winners).toEqual([]);
    expect(s.game!.tel!.steps.map((x) => x.kind)).toEqual(["draw", "guess", "draw", "guess"]);
  });
});

describe("山手線・指スマ・ルーレット", () => {
  it("山手線 shows a new topic each time and ends without winners", () => {
    let s = started(["a", "b"], { game: "yamanote", config: {} });
    const first = s.game!.yamanote!.topic;
    expect(first).toBeTruthy();
    s = send(s, "b", { type: "yamanoteNext" });
    expect(s.game!.yamanote!.topic).not.toBe(first);
    s = send(s, "a", { type: "closeRound" });
    expect(s.game!.result!.losers).toEqual([]);
  });

  it("山手線 records the losers entered at the end", () => {
    let s = started(["a", "b", "c"], { game: "yamanote", config: {} });
    expect(() => send(s, "a", { type: "yamanoteResult", losers: [] })).toThrow();
    s = send(s, "a", { type: "yamanoteResult", losers: ["b", "x"] });
    expect(s.game!.result!.losers).toEqual(["b"]);
    expect(s.game!.result!.winners).toEqual(["a", "c"]);
  });

  it("abortGame goes back to entry without recording a result", () => {
    let s = started(["a", "b"], { game: "yamanote", config: {} });
    const before = s.gamesPlayed;
    s = send(s, "b", { type: "abortGame" });
    expect(s.phase).toBe("entry");
    expect(s.game).toBeNull();
    expect(s.gamesPlayed).toBe(before);
  });

  it("replaySame starts the same game at once when the players are unchanged", () => {
    let s = started(["a", "b"], { game: "yubi", config: {} });
    s = send(s, "a", { type: "yubiResult", winners: ["a"], losers: ["b"] });
    s = send(s, "b", { type: "replaySame" });
    expect(s.phase).toBe("playing");
    expect(s.game!.type).toBe("yubi");
  });

  it("replaySame goes to entry when someone new has joined", () => {
    let s = started(["a", "b"], { game: "yubi", config: {} });
    s = send(s, "a", { type: "yubiResult", winners: ["a"], losers: ["b"] });
    s = send(s, "c", { type: "join", playerId: "c", name: "c" });
    s = send(s, "a", { type: "replaySame" });
    expect(s.phase).toBe("entry");
    expect(s.pendingGame?.game).toBe("yubi");
  });

  it("players whose phone is offline sit the next game out", () => {
    let s = started(["a", "b", "c"], { game: "yubi", config: {} });
    s = send(s, "a", { type: "yubiResult", winners: ["a"], losers: ["b"] });
    s.players.find((p) => p.id === "c")!.connected = false;
    s = send(s, "a", { type: "replaySame" });
    expect(s.phase).toBe("entry");
    expect(s.entries.c).toBe("watch");
    expect(s.entries.b).toBe("join");
  });

  it("指スマ records the entered winners and losers", () => {
    let s = started(["a", "b", "c"], { game: "yubi", config: {} });
    expect(() => send(s, "a", { type: "yubiResult", winners: [], losers: [] })).toThrow();
    s = send(s, "a", { type: "yubiResult", winners: ["a"], losers: ["c", "zz"] });
    expect(s.game!.result!.winners).toEqual(["a"]);
    expect(s.game!.result!.losers).toEqual(["c"]);
    expect(s.game!.result!.penalties).toHaveLength(1);
  });

  it("ルーレット picks someone after a 5-second countdown and can't be spun during it", () => {
    let s = started(["a", "b", "c"], { game: "roulette", config: {} });
    s = send(s, "a", { type: "rouletteSpin", purpose: "乾杯の音頭" });
    const spin = s.game!.roulette!.spins[0];
    expect(spin.revealAt).toBe(now + 5000);
    expect(["a", "b", "c"]).toContain(spin.playerId);
    expect(() => send(s, "a", { type: "rouletteSpin", purpose: "x" })).toThrow("カウントダウン");
    now += 5000;
    s = send(s, "a", { type: "rouletteSpin", purpose: "" });
    expect(s.game!.roulette!.spins[1].playerId).not.toBe(spin.playerId);
    expect(s.game!.roulette!.spins[1].purpose).toBe("指名");
  });

  it("ルーレットの「罰ゲーム」 also picks what to do, without repeating", () => {
    let s = started(["a", "b", "c"], { game: "roulette", config: {} });
    s = send(s, "a", { type: "rouletteSpin", purpose: "乾杯の音頭" });
    expect(s.game!.roulette!.spins[0].penalty).toBeUndefined();
    for (let i = 0; i < 10; i++) {
      now += 5000;
      s = send(s, "a", { type: "rouletteSpin", purpose: "罰ゲーム" });
    }
    const penalties = s.game!.roulette!.spins.slice(1).map((x) => x.penalty!.text);
    expect(penalties.every((p) => PENALTIES.includes(p) && p !== PER_LOSER_PUSHUPS)).toBe(true);
    expect(new Set(penalties).size).toBe(10);
  });

  it("ルーレットの「罰ゲーム」 can be changed by the person picked, just like after other games", () => {
    let s = started(["a", "b", "c"], { game: "roulette", config: {} });
    s = send(s, "a", { type: "rouletteSpin", purpose: "罰ゲーム" });
    const pen = () => s.game!.roulette!.spins.at(-1)!.penalty!;
    const me = pen().playerId;
    const first = pen().text;
    expect(() => send(s, me, { type: "reroll" })).toThrow("ありません"); // the name isn't out yet
    now += 5000;
    const other = ["a", "b", "c"].find((id) => id !== me)!;
    expect(() => send(s, other, { type: "penaltyCustom", text: "x" })).toThrow("あなたの");
    s = send(s, me, { type: "reroll" });
    expect(pen().text).not.toBe(first);
    expect(() => send(s, me, { type: "reroll" })).toThrow("1回だけ");
    s = send(s, me, { type: "penaltyDrink" });
    expect(pen()).toMatchObject({ text: "お酒を飲む", kind: "drink" });
    s = send(s, me, { type: "penaltyCustom", text: "一発ギャグ" });
    expect(pen()).toMatchObject({ text: "一発ギャグ", kind: "custom" });
    s = send(s, "a", { type: "rouletteSpin", purpose: "乾杯の音頭" });
    now += 5000;
    expect(() => send(s, me, { type: "penaltyDrink" })).toThrow("ありません");
  });
});
