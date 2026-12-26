import { describe, expect, it } from "vitest";
import { applyMessage, newRoom, publicView } from "./room";
import { allReady } from "./testing";
import { bingoCurrent, MARU_QUESTIONS, makeBingoCard, startDefuse, startSugo, SUGO_GOAL } from "./party7";
import { babaActive, DOUBT_SCENE_MS, doubtHandSize, doubtLaps, doubtNext, dropPairs, nanaPlayable } from "./cards";
import { canPlayDaifugo, strength } from "./daifugo";
import type { ClientMessage, GameSpec, RoomState, Team } from "./types";

let now = 1000;
let r = 0.5;
const ctx = { get now() { return now; }, rand: () => r };
const send = (s: RoomState, id: string, msg: ClientMessage) => applyMessage(s, id, msg, ctx);
function started(names: string[], spec: GameSpec, teams: Record<string, Team> = {}): RoomState {
  now = 1000;
  let s = newRoom("ABCD", 0);
  for (const n of names) s = send(s, n, { type: "join", playerId: n, name: n });
  for (const [id, team] of Object.entries(teams)) s = send(s, id, { type: "setTeam", team });
  s = send(s, names[0], { type: "openEntry", sameGame: false });
  s = send(s, names[0], { type: "toSelect" });
  return allReady(send(s, names[0], { type: "selectGame", ...spec }), ctx);
}
const abcd = ["a", "b", "c", "d"];

describe("5×5ビンゴ", () => {
  it("players mark it themselves; the next number comes once everyone holding it has marked; ends when last place is decided", () => {
    const card = makeBingoCard(Math.random);
    expect(card[12]).toBe(0);
    expect(new Set(card).size).toBe(25);
    expect(card.every((n) => n >= 0 && n <= 50)).toBe(true);

    let s = started(["a", "b", "c"], { game: "bingo", config: {} });
    const b = s.game!.bingo!;
    // Fixed cards: a gets the top row first, then b; c never.
    b.cards.a = [1, 2, 3, 4, 5, ...Array.from({ length: 20 }, (_, i) => (i === 7 ? 0 : 30 + i))];
    b.cards.b = [6, 7, 8, 9, 10, ...Array.from({ length: 20 }, (_, i) => (i === 7 ? 0 : 50 - i))];
    b.cards.c = [11, 12, 13, 14, 15, ...Array.from({ length: 20 }, (_, i) => (i === 7 ? 0 : 16 + i))];
    b.cards.c[5] = 1; // c also holds 1
    b.order = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 20, 21];
    expect(Object.keys(publicView(s, "a").game!.bingo!.cards)).toEqual(["a"]);
    now = b.calledAt + 10;
    expect(bingoCurrent(s.game!.bingo!)).toBe(1);
    expect(() => send(s, "a", { type: "bingoMark", index: 1 })).toThrow(); // 2 not called yet
    s = send(s, "a", { type: "bingoMark", index: 0 });
    expect(s.game!.bingo!.called).toBe(1); // c still has to mark 1
    expect(publicView(s, "a").game!.bingo!.waiting).toBe(1);
    s = send(s, "c", { type: "bingoMark", index: 5 });
    expect(s.game!.bingo!.called).toBe(2);
    for (let i = 1; i < 5; i++) s = send(s, "a", { type: "bingoMark", index: i });
    expect(s.game!.bingo!.bingoAt.a).toBe(5);
    expect(publicView(s, "b").game!.bingo!.reaches).toEqual([]);
    for (let i = 0; i < 5; i++) s = send(s, "b", { type: "bingoMark", index: i });
    expect(s.phase).toBe("result");
    expect(s.game!.result!.winners).toEqual(["a"]);
    expect(s.game!.result!.losers).toEqual(["c"]);
  });

  it("moves on by itself when nobody holds the number, and can be ended early", () => {
    let s = started(["a", "b"], { game: "bingo", config: {} });
    const b = s.game!.bingo!;
    b.order = [99, ...b.order];
    now = b.calledAt + 500;
    s = send(s, "a", { type: "bingoNext" });
    expect(s.game!.bingo!.called).toBe(1); // too soon
    now = b.calledAt + 2000;
    s = send(s, "a", { type: "bingoNext" });
    expect(s.game!.bingo!.called).toBe(2);
    s = send(s, "a", { type: "closeRound" });
    expect(s.phase).toBe("result");
    expect(s.game!.result!.losers).toEqual([]);
  });
});

describe("○×サバイバル", () => {
  /** Everyone still in answers (true = correctly, null = not at all), then the time runs out. */
  function question(s: RoomState, answers: Record<string, boolean | null>): RoomState {
    const m = s.game!.maru!;
    const right = m.items[m.index].a;
    for (const [id, ok] of Object.entries(answers)) if (ok !== null) s = send(s, id, { type: "maruAnswer", value: ok ? right : !right });
    now = s.game!.maru!.endsAt;
    return send(s, "a", { type: "roundTimeUp" });
  }
  function next(s: RoomState): RoomState {
    now = s.game!.maru!.endsAt;
    return send(s, "a", { type: "roundTimeUp" });
  }

  it("a wrong answer, or none, knocks you out at once; the last one left wins and the first one out loses", () => {
    let s = started(abcd, { game: "maru", config: {} });
    s = question(s, { a: true, b: false, c: true, d: true });
    expect(s.game!.maru!.revealed).toBe(true);
    expect(s.game!.maru!.out).toEqual({ b: 0 });
    s = next(s);
    expect(s.game!.maru!.index).toBe(1);
    expect(s.game!.maru!.revealed).toBe(false);
    s = send(s, "b", { type: "maruAnswer", value: true }); // already out
    expect(s.game!.maru!.answers).toEqual({});
    s = question(s, { a: true, c: null, d: false });
    expect(s.game!.maru!.out).toEqual({ b: 0, c: 1, d: 1 });
    expect(s.phase).toBe("playing"); // the last answer is shown before the result
    s = next(s);
    expect(s.phase).toBe("result");
    expect(s.game!.result!.winners).toEqual(["a"]);
    expect(s.game!.result!.losers).toEqual(["b"]);
  });

  it("everyone sees who is on which side, and can change until the time is up", () => {
    let s = started(["a", "b", "c"], { game: "maru", config: {} });
    for (const id of ["a", "b", "c"]) s = send(s, id, { type: "maruAnswer", value: true });
    expect(s.game!.maru!.revealed).toBe(false); // everyone has answered, but they can still waver
    s = send(s, "a", { type: "maruAnswer", value: false });
    const v = publicView(s, "b").game!.maru!;
    expect(v.answers).toEqual({ a: false, b: true, c: true });
    expect(v.items[0].note).toBe(""); // the answer itself stays secret
    now = s.game!.maru!.endsAt;
    s = send(s, "a", { type: "maruAnswer", value: true }); // too late
    expect(s.game!.maru!.answers.a).toBe(false);
    s = send(s, "a", { type: "roundTimeUp" });
    expect(publicView(s, "b").game!.maru!.items[0].note).not.toBe("");
    expect(publicView(s, "b").game!.maru!.items[1].note).toBe("");
  });

  it("nobody is out when everyone left is wrong together; survivors share the win after the last question", () => {
    let s = started(["a", "b", "c"], { game: "maru", config: {} });
    s = next(question(s, { a: false, b: false, c: false }));
    expect(s.game!.maru!.out).toEqual({});
    s = next(question(s, { a: true, b: true, c: false }));
    while (s.phase === "playing") s = next(question(s, { a: false, b: false }));
    expect(s.game!.maru!.history.length).toBe(15);
    expect(s.game!.result!.winners).toEqual(["a", "b"]);
    expect(s.game!.result!.losers).toEqual(["c"]);
  });

  it("ending early before anyone is out leaves no winner or loser", () => {
    const s = send(started(["a", "b"], { game: "maru", config: {} }), "a", { type: "closeRound" });
    expect(s.game!.result!.winners).toEqual([]);
    expect(s.game!.result!.losers).toEqual([]);
  });
});

describe("○×サバイバルの問題", () => {
  it("has 160+ different statements, neither side dominating", () => {
    expect(MARU_QUESTIONS.length).toBeGreaterThanOrEqual(160);
    expect(new Set(MARU_QUESTIONS.map((x) => x.q)).size).toBe(MARU_QUESTIONS.length);
    // Every statement must be plainly true or false.
    for (const x of MARU_QUESTIONS) expect(x.q).not.toMatch(/(こと|もの)が多い|ことがある|ことも|とされ|といわれ|と言われ|くらい|ほとんど|らしい|約/);
    const yes = MARU_QUESTIONS.filter((x) => x.a).length / MARU_QUESTIONS.length;
    expect(yes).toBeGreaterThan(0.4);
    expect(yes).toBeLessThan(0.6);
  });
});

describe("目つぶりお絵かき", () => {
  it("each sees only own topic; guesses decide; the least guessed loses", () => {
    let s = started(["a", "b", "c"], { game: "metsu", config: {} });
    const m = s.game!.metsu!;
    expect(Object.keys(publicView(s, "a").game!.metsu!.topic)).toEqual(["a"]);
    for (const id of ["a", "b", "c"]) expect(m.choices[id]).toContain(m.topic[id]);
    s = send(s, "a", { type: "metsuImage", image: "data:a" });
    expect(publicView(s, "b").game!.metsu!.images).toEqual({});
    s = send(s, "b", { type: "metsuImage", image: "data:b" });
    s = send(s, "c", { type: "metsuImage", image: "data:c" });
    expect(s.game!.metsu!.stage).toBe("guess");
    const wrong = (id: string) => m.choices[id].find((t) => t !== m.topic[id])!;
    s = send(s, "a", { type: "metsuGuess", guesses: { b: m.topic.b, c: m.topic.c } });
    s = send(s, "b", { type: "metsuGuess", guesses: { a: m.topic.a, c: m.topic.c } });
    s = send(s, "c", { type: "metsuGuess", guesses: { a: m.topic.a, b: wrong("b") } });
    expect(s.phase).toBe("result");
    expect(s.game!.result!.losers).toEqual(["b"]);
  });

  it("someone who drew nothing needs no guess and can't score by luck", () => {
    let s = started(["a", "b", "c"], { game: "metsu", config: {} });
    const m = s.game!.metsu!;
    s = send(s, "a", { type: "metsuImage", image: "data:a" });
    s = send(s, "b", { type: "metsuImage", image: "data:b" });
    now = m.endsAt + 1;
    s = send(s, "b", { type: "roundTimeUp" });
    expect(s.game!.metsu!.stage).toBe("guess");
    expect(() => send(s, "a", { type: "metsuGuess", guesses: { c: m.topic.c } })).toThrow("全員の絵");
    s = send(s, "a", { type: "metsuGuess", guesses: { b: m.topic.b, c: m.topic.c } }); // an older page still sends c
    s = send(s, "b", { type: "metsuGuess", guesses: { a: m.topic.a } });
    s = send(s, "c", { type: "metsuGuess", guesses: { a: m.topic.a, b: m.topic.b } });
    expect(s.game!.result!.winners).toEqual(["a", "b"]);
    expect(s.game!.result!.losers).toEqual(["c"]);
  });
});

describe("爆弾解除", () => {
  const type = (s: RoomState, id: string, code: string) => [...code].reduce((x, key) => send(x, id, { type: "defuseKey", key }), s);
  const wrongFor = (code: string) => (code === "1234" ? "5678" : "1234");
  const startTeams = () => started(abcd, { game: "defuse", config: { mode: "team" } }, { a: "A", b: "A", c: "B", d: "B" });

  it("hints narrow 4 different digits down to one code; each player gets at least one hint", () => {
    for (let k = 0; k < 20; k++) {
      const [d] = startDefuse(["a", "b", "c"], 0, Math.random).bombs;
      expect(new Set(d.code).size).toBe(4);
      for (const id of ["a", "b", "c"]) expect(d.hints[id].length).toBeGreaterThan(0);
    }
  });

  it("everyone types into one number that every phone sees, and solving it wins for all", () => {
    let s = started(["a", "b", "c"], { game: "defuse", config: { mode: "solo" } });
    const { code } = s.game!.defuse!.bombs[0];
    s = type(s, "a", "12");
    s = send(s, "b", { type: "defuseKey", key: "2" }); // already used
    s = send(s, "b", { type: "defuseKey", key: "3" });
    const seen = publicView(s, "c").game!.defuse!.bombs[0];
    expect(seen).toMatchObject({ draft: "123", draftBy: "b", code: "" });
    expect(Object.keys(seen.hints)).toEqual(["c"]);
    s = send(s, "c", { type: "defuseKey", key: "back" });
    expect(s.game!.defuse!.bombs[0].draft).toBe("12");
    s = send(s, "c", { type: "defuseKey", key: "clear" });

    const wrong = wrongFor(code);
    s = type(s, "a", wrong);
    s = send(s, "a", { type: "defuseGuess", code: wrong });
    s = send(s, "b", { type: "defuseGuess", code: wrong }); // pressed at the same moment: no second try used
    expect(s.game!.defuse!.bombs[0].guesses.length).toBe(1);
    s = type(s, "b", code);
    s = send(s, "c", { type: "defuseGuess", code });
    expect(s.game!.result!.winners.length).toBe(3);
  });

  it("チーム戦: each team has its own number, visible to the other team, and the first to solve wins", () => {
    let s = startTeams();
    const [a, b] = s.game!.defuse!.bombs;
    expect([a.members, b.members]).toEqual([["a", "b"], ["c", "d"]]);
    s = type(s, "a", "12");
    s = type(s, "c", b.code);
    const seen = publicView(s, "a").game!.defuse!.bombs;
    expect(seen.map((x) => x.draft)).toEqual(["12", b.code]);
    expect(seen.map((x) => Object.keys(x.hints))).toEqual([["a"], []]);
    expect(seen.map((x) => x.code)).toEqual(["", ""]);
    s = send(s, "d", { type: "defuseGuess", code: b.code });
    expect(s.game!.result).toMatchObject({ winners: ["c", "d"], losers: ["a", "b"] });
  });

  it("チーム戦: three misses lose at once, and running out of time loses for both", () => {
    let s = startTeams();
    const wrong = wrongFor(s.game!.defuse!.bombs[0].code);
    for (let i = 0; i < 3; i++) s = send(type(s, "a", wrong), "b", { type: "defuseGuess", code: wrong });
    expect(s.game!.result).toMatchObject({ winners: ["c", "d"], losers: ["a", "b"] });

    s = startTeams();
    now = s.game!.defuse!.endsAt;
    s = send(s, "a", { type: "roundTimeUp" });
    expect(s.game!.result).toMatchObject({ winners: [], losers: ["a", "b", "c", "d"] });
  });
});

describe("すごろく", () => {
  it("each game gets its own board: 14 different tasks, the moving squares stay put", () => {
    const a = startSugo(["a", "b"], Math.random).squares!;
    expect(a).toHaveLength(SUGO_GOAL + 1);
    expect([a[0], a[4], a[8], a[11], a[16], a[18]]).toEqual(["スタート", "2マス進む", "1回休み", "3マス戻る", "2マス戻る", "ゴール！"]);
    expect(new Set(a).size).toBe(a.length);
    expect(startSugo(["a", "b"], () => 0).squares).not.toEqual(startSugo(["a", "b"], () => 0.9).squares);
  });

  it("rolls, does the task, and the last one not at the goal loses", () => {
    let s = started(["a", "b"], { game: "sugo", config: {} });
    for (let i = 0; i < 200 && s.phase === "playing"; i++) {
      r = (i * 0.37) % 1;
      const turn = s.game!.sugo!.order[s.game!.sugo!.turn % 2];
      s = send(s, turn, { type: "sugoRoll" });
      s = send(s, "a", { type: "sugoDone" });
    }
    r = 0.5;
    expect(s.phase).toBe("result");
    expect(s.game!.result!.winners.length).toBe(1);
    expect(s.game!.result!.losers.length).toBe(1);
  });
});

describe("トランプ", () => {
  it("rules for pairs, 七並べ and 大富豪 strength", () => {
    expect(dropPairs(["S1", "H1", "D2", "JK", "C1"])).toEqual(["D2", "JK", "C1"]);
    expect(nanaPlayable(["S7", "H7"], "S6")).toBe(true);
    expect(nanaPlayable(["S7", "H7"], "S5")).toBe(false);
    expect(strength("S2")).toBeGreaterThan(strength("S1"));
    expect(strength("S1")).toBeGreaterThan(strength("S13"));
    expect(strength("S3")).toBe(0);
    const f = { order: [], hands: {}, turn: "", field: { cards: ["S5", "H5"], by: "x" }, passed: [], finished: [], last: null };
    expect(canPlayDaifugo(f, ["S9", "D9"])).toBe(true);
    expect(canPlayDaifugo(f, ["S9"])).toBe(false);
    expect(canPlayDaifugo(f, ["S4", "D4"])).toBe(false);
  });

  it("ババ抜き: hands hidden, draws from the next player, the joker holder loses", () => {
    let s = started(["a", "b", "c"], { game: "baba", config: {} });
    const b = s.game!.baba!;
    const view = publicView(s, "a").game!.baba!;
    expect(view.hands.b.every((c) => c === "")).toBe(true);
    for (let i = 0; i < 500 && babaActive(s.game!.baba!).length > 1; i++) {
      now += 5000;
      const bb = s.game!.baba!;
      const alive = babaActive(bb);
      const target = alive[(alive.indexOf(bb.turn) + alive.length - 1) % alive.length]; // the player before
      const index = Math.floor(Math.random() * bb.hands[target].length);
      if (bb.last && !bb.last.out.includes(bb.last.to)) expect(target).toBe(bb.last.to); // whoever drew is drawn from next
      s = send(s, bb.turn, { type: "babaAim", index });
      s = send(s, bb.turn, { type: "babaDraw", index });
    }
    // The last draw is shown before the result.
    s = send(s, "a", { type: "babaEnd" });
    expect(s.phase).toBe("playing");
    now += 5000;
    s = send(s, "a", { type: "babaEnd" });
    expect(s.phase).toBe("result");
    const loser = s.game!.result!.losers[0];
    expect(s.game!.baba!.hands[loser]).toEqual(["JK"]);
    expect(b.order.length).toBe(3);
  });

  it("ババ抜き: only the two players see the drawn card, a thrown pair is public, and the next draw waits", () => {
    let s = started(["a", "b", "c"], { game: "baba", config: {} });
    const set = (hands: Record<string, string[]>) => Object.assign(s.game!.baba!, { order: ["a", "b", "c"], turn: "a", finished: [], hands });
    const lastFor = (id: string) => publicView(s, id).game!.baba!.last!;
    const draw = (id: string, index: number) => {
      s = send(s, id, { type: "babaAim", index });
      s = send(s, id, { type: "babaDraw", index });
    };
    set({ a: ["S1", "S2"], c: ["JK", "H2"], b: ["H1"] });
    draw("a", 0);
    expect(lastFor("a").card).toBe("JK");
    expect(lastFor("c").card).toBe("JK");
    expect(lastFor("b")).toEqual({ from: "c", to: "a", card: "", match: null, out: [], index: 0, of: 2 });
    expect(() => send(s, "b", { type: "babaAim", index: 0 })).toThrow();
    s = send(s, "a", { type: "babaEnd" });
    expect(s.phase).toBe("playing");
    now += 5000;

    set({ a: ["S1", "S2", "JK"], c: ["H2"], b: ["H1"] });
    draw("a", 0);
    expect(lastFor("b")).toEqual({ from: "c", to: "a", card: "H2", match: "S2", out: ["c"], index: 0, of: 1 });
    expect(s.game!.baba!.turn).toBe("b");

    // c has gone out: sees every hand and every draw. The others still see only their own.
    expect(publicView(s, "c").game!.baba!.hands).toEqual({ a: ["S1", "JK"], c: [], b: ["H1"] });
    expect(publicView(s, "b").game!.baba!.hands).toEqual({ a: ["", ""], c: [], b: ["H1"] });
    now += 5000;
    draw("b", 1);
    expect(lastFor("c").card).toBe("JK");
  });

  it("ババ抜き: the lifted card is public, and that hand can't be rearranged until it is put back", () => {
    let s = started(["a", "b", "c"], { game: "baba", config: {} });
    Object.assign(s.game!.baba!, { order: ["a", "b", "c"], turn: "a", finished: [], hands: { a: ["S1"], b: ["H1"], c: ["JK", "H2"] } });
    expect(() => send(s, "a", { type: "babaDraw", index: 0 })).toThrow(); // lift it first
    s = send(s, "a", { type: "babaAim", index: 0 });
    expect(publicView(s, "b").game!.baba!.aim).toBe(0);
    expect(() => send(s, "c", { type: "babaSwap", a: "JK", b: "H2" })).toThrow();
    expect(() => send(s, "c", { type: "babaShuffle" })).toThrow();
    s = send(s, "b", { type: "babaShuffle" }); // the others still can
    s = send(s, "a", { type: "babaAim", index: null }); // put back: c can hide it again
    s = send(s, "c", { type: "babaSwap", a: "JK", b: "H2" });
    expect(s.game!.baba!.hands.c).toEqual(["H2", "JK"]);
    expect(() => send(s, "a", { type: "babaDraw", index: 1 })).toThrow();
    s = send(s, "a", { type: "babaAim", index: 1 });
    s = send(s, "a", { type: "babaDraw", index: 1 });
    expect(s.game!.baba!.last).toMatchObject({ from: "c", to: "a", card: "JK" });
    now += 5000; // b now draws from a, so c is free again
    s = send(s, "a", { type: "babaEnd" });
    Object.assign(s.game!.baba!, { hands: { a: ["S1", "JK"], b: ["H1"], c: ["H2", "S5"] } });
    s = send(s, "c", { type: "babaSwap", a: "H2", b: "S5" });
    expect(s.game!.baba!.hands.c).toEqual(["S5", "H2"]);
  });

  it("大富豪 plays out to a ranking", () => {
    let s = started(abcd, { game: "daifugo", config: {} });
    for (let i = 0; i < 1000 && s.phase === "playing"; i++) {
      const f = s.game!.daifugo!;
      const hand = f.hands[f.turn];
      const single = [...hand].sort((x, y) => strength(x) - strength(y)).find((c) => canPlayDaifugo(f, [c]));
      const pairRank = hand.find((c) => hand.filter((x) => x.slice(1) === c.slice(1)).length >= 2);
      const pair = pairRank ? hand.filter((x) => x.slice(1) === pairRank.slice(1)).slice(0, 2) : null;
      if (f.field?.cards.length === 2 && pair && canPlayDaifugo(f, pair)) s = send(s, f.turn, { type: "daifugoPlay", cards: pair });
      else if ((!f.field || f.field.cards.length === 1) && single) s = send(s, f.turn, { type: "daifugoPlay", cards: [single] });
      else if (!f.field) s = send(s, f.turn, { type: "daifugoPlay", cards: [hand[0]] });
      else s = send(s, f.turn, { type: "daifugoPass" });
    }
    expect(s.phase).toBe("result");
    expect(s.game!.result!.winners.length).toBe(1);
    expect(s.game!.result!.losers.length).toBe(1);
  });

  it("七並べ plays out; ダウト catches a lie", () => {
    let s = started(abcd, { game: "nana", config: {} });
    for (let i = 0; i < 1000 && s.phase === "playing"; i++) {
      const n = s.game!.nana!;
      const c = n.hands[n.turn].find((x) => nanaPlayable(n.board, x));
      s = send(s, n.turn, c ? { type: "nanaPlay", card: c } : { type: "nanaPass" });
    }
    expect(s.phase).toBe("result");

    let d = started(["a", "b", "c"], { game: "doubt", config: {} });
    const dd = d.game!.doubt!;
    const p = dd.order[0];
    const lie = dd.hands[p].find((c) => Number(c.slice(1)) !== 1)!;
    d = send(d, p, { type: "doubtPlay", cards: [lie] });
    expect(publicView(d, "a").game!.doubt!.play!.cards).toEqual([""]);
    const other = dd.order[1];
    const before = d.game!.doubt!.hands[p].length;
    d = send(d, other, { type: "doubtCall" });
    expect(d.game!.doubt!.lastDoubt).toMatchObject({ lie: true, taker: p });
    expect(d.game!.doubt!.hands[p].length).toBe(before + 1);
    expect(d.game!.doubt!.expect).toBe(2);
  });

  it("ダウト: after a call the cards are shown first, then the next player plays; each phone knows its next number", () => {
    let s = started(["a", "b", "c"], { game: "doubt", config: {} });
    Object.assign(s.game!.doubt!, { order: ["a", "b", "c"], hands: { a: ["S1", "S5"], b: ["S2", "S3"], c: ["H3", "H4"] } });
    const next = (id: string) => doubtNext(s.game!.doubt!, id);
    expect([next("a"), next("b"), next("c")]).toEqual([{ rank: 1, away: 0 }, { rank: 2, away: 1 }, { rank: 3, away: 2 }]);
    s = send(s, "a", { type: "doubtPlay", cards: ["S5"] });
    expect(next("a")).toEqual({ rank: 4, away: 3 });
    s = send(s, "c", { type: "doubtCall" });
    expect(s.game!.doubt!.log[0]).toEqual({ player: "a", claim: 1, count: 1, doubter: "c", lie: true, taker: "a", took: 1 });
    expect(next("b")).toEqual({ rank: 2, away: 0 });
    expect(() => send(s, "b", { type: "doubtPlay", cards: ["S2"] })).toThrow();
    now += DOUBT_SCENE_MS;
    s = send(s, "b", { type: "doubtPlay", cards: ["S2"] });

    // Nobody calls: straight on to the next player, without saying whether it was true.
    now += 6000;
    s = send(s, "a", { type: "roundTimeUp" });
    expect(s.game!.doubt!.log[0]).toMatchObject({ player: "b", doubter: null, taker: null });
    s = send(s, "c", { type: "doubtPlay", cards: ["H3"] });
    expect(s.game!.doubt!.play!.id).toBe("c");
  });

  it("ダウト: 7 cards each, and スルー from everyone else moves on at once", () => {
    let s = started(["a", "b", "c"], { game: "doubt", config: {} });
    const d = () => s.game!.doubt!;
    expect(Object.values(d().hands).map((h) => h.length)).toEqual([7, 7, 7]);
    expect([3, 4, 5, 6, 7, 8].map(doubtLaps)).toEqual([8, 8, 6, 5, 4, 4]);
    expect(doubtHandSize(8)).toBe(6);
    const [p, x, y] = d().order;
    s = send(s, p, { type: "doubtPlay", cards: [d().hands[p][0]] });
    s = send(s, p, { type: "doubtPass" }); // not for the one who played
    s = send(s, x, { type: "doubtPass" });
    s = send(s, x, { type: "doubtPass" });
    expect(d().play).not.toBeNull();
    s = send(s, y, { type: "doubtPass" });
    expect(d().play).toBeNull();
    s = send(s, x, { type: "doubtPlay", cards: [d().hands[x][0]] });
    expect(d().passed).toEqual([]);
  });

  it("ダウト: ends after the last lap; fewest cards wins, most loses", () => {
    let s = started(["a", "b", "c"], { game: "doubt", config: {} });
    const d = () => s.game!.doubt!;
    Object.assign(d(), { order: ["a", "b", "c"], turn: d().laps * 3 - 1, expect: 1, pile: ["D9"], hands: { a: ["S2"], b: ["S3", "S4"], c: ["S5", "S6"] } });
    s = send(s, "c", { type: "doubtPlay", cards: ["S5"] });
    s = send(s, "a", { type: "doubtCall" });
    expect(d()).toMatchObject({ over: true, winner: null });
    expect(() => send(s, "a", { type: "doubtPlay", cards: ["S2"] })).toThrow();
    now += DOUBT_SCENE_MS;
    s = send(s, "a", { type: "roundTimeUp" });
    expect(s.game!.result).toMatchObject({ winners: ["a"], losers: ["c"] });
  });

  it("ダウト: a failed call on the last card is shown before the result", () => {
    let s = started(["a", "b", "c"], { game: "doubt", config: {} });
    Object.assign(s.game!.doubt!, { order: ["a", "b", "c"], hands: { a: ["S1"], b: ["S2", "S3"], c: ["H3", "H4"] } });
    s = send(s, "a", { type: "doubtPlay", cards: ["S1"] });
    s = send(s, "b", { type: "doubtCall" });
    s = send(s, "a", { type: "roundTimeUp" });
    expect(s.phase).toBe("playing");
    expect(() => send(s, "b", { type: "doubtPlay", cards: ["S2"] })).toThrow();
    now += DOUBT_SCENE_MS;
    s = send(s, "a", { type: "roundTimeUp" });
    expect(s.game!.result).toMatchObject({ winners: ["a"], losers: ["b"] });
  });
});
