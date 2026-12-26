import { describe, expect, it } from "vitest";
import { applyMessage, newRoom, publicView } from "./room";
import { allReady } from "./testing";
import { gestureScores, judgeScores, kokonTurn, NUMBER_TOPICS, QUIZ_BANK, QUIZ_COUNTDOWN_MS } from "./party2";
import type { ClientMessage, GameSpec, RoomState } from "./types";

let now = 1000;
const ctx = { get now() { return now; }, rand: () => 0.5 };
const send = (s: RoomState, id: string, msg: ClientMessage) => applyMessage(s, id, msg, ctx);

function started(names: string[], spec: GameSpec, teams?: Record<string, "A" | "B">): RoomState {
  let s = newRoom("ABCD", 0);
  for (const n of names) s = send(s, n, { type: "join", playerId: n, name: n });
  if (teams) for (const [id, t] of Object.entries(teams)) s = send(s, id, { type: "setTeam", team: t });
  s = send(s, names[0], { type: "openEntry", sameGame: false });
  s = send(s, names[0], { type: "toSelect" });
  return allReady(send(s, names[0], { type: "selectGame", ...spec }), ctx);
}

describe("価値観ナンバー", () => {
  it("has 80 different topics, each saying what 1 and 100 mean", () => {
    expect(NUMBER_TOPICS).toHaveLength(107);
    expect(new Set(NUMBER_TOPICS.map((t) => t.split("（")[0])).size).toBe(107);
    for (const t of NUMBER_TOPICS) expect(t).toMatch(/^[^（]+（1=[^、]+、100=[^）]+）$/);
  });

  it("hides others' numbers, and a perfect line means everyone wins", () => {
    let s = started(["a", "b", "c"], { game: "number", config: { minutes: 3 } });
    expect(s.game!.number!.stage).toBe("pick");
    expect(s.game!.number!.topicChoices).toHaveLength(3);
    s = send(s, "b", { type: "numberTopic", index: 1 });
    expect(s.game!.number!.topic).toBe(s.game!.number!.topicChoices![1]);
    expect(s.game!.number!.stage).toBe("talk");
    expect(() => send(s, "a", { type: "numberTopic", index: 0 })).toThrow();
    const nums = s.game!.number!.numbers;
    expect(new Set(Object.values(nums)).size).toBe(3);
    const v = publicView(s, "a").game!.number!;
    expect(v.numbers.a).toBe(nums.a);
    expect(v.numbers.b).toBeNull();
    expect(() => send(s, "a", { type: "numberOrder", order: ["a", "b", "c"] })).toThrow("並べ替え");
    s = send(s, "b", { type: "numberArrange" });
    expect(() => send(s, "a", { type: "numberOrder", order: ["a", "a", "b"] })).toThrow();
    const sorted = ["a", "b", "c"].sort((x, y) => nums[y]! - nums[x]!);
    s = send(s, "a", { type: "numberOrder", order: sorted });
    s = send(s, "c", { type: "numberSubmit" });
    expect(s.phase).toBe("result");
    expect(s.game!.result!.winners).toHaveLength(3);
    expect(s.game!.result!.losers).toEqual([]);
  });

  it("people out of place lose", () => {
    let s = started(["a", "b", "c"], { game: "number", config: { minutes: 5 } });
    s = send(s, "a", { type: "numberTopic", index: 0 });
    const nums = s.game!.number!.numbers;
    const sorted = ["a", "b", "c"].sort((x, y) => nums[y]! - nums[x]!);
    s = send(s, "a", { type: "numberArrange" });
    s = send(s, "a", { type: "numberOrder", order: [sorted[1], sorted[0], sorted[2]] });
    s = send(s, "a", { type: "numberSubmit" });
    expect(s.game!.result!.losers.sort()).toEqual([sorted[0], sorted[1]].sort());
    expect(s.game!.result!.winners).toEqual([sorted[2]]);
  });
});

describe("古今東西", () => {
  it("passes turns and whoever gets stuck loses", () => {
    let s = started(["a", "b", "c"], { game: "kokon", config: { seconds: 5 } });
    const k = s.game!.kokon!;
    expect(k.turnEndsAt).toBe(now + 5000);
    s = send(s, "a", { type: "kokonOk" });
    s = send(s, "b", { type: "kokonOk" });
    const stuck = kokonTurn(s.game!.kokon!);
    expect(stuck).toBe(k.order[2]);
    s = send(s, "c", { type: "kokonOut" });
    expect(s.game!.result!.losers).toEqual([stuck]);
    expect(s.game!.result!.winners).toHaveLength(2);
  });
});

describe("ジェスチャー当て", () => {
  it("only the actor sees the topic, and the most correct answers wins", () => {
    let s = started(["a", "b", "c"], { game: "gesture", config: { mode: "solo", seconds: 45 } });
    const [x, y, z] = s.game!.gesture!.order;
    expect(() => send(s, y, { type: "gestureStart" })).toThrow("番ではありません");
    s = send(s, x, { type: "gestureStart" });
    expect(publicView(s, x).game!.gesture!.topic).toBeTruthy();
    expect(publicView(s, y).game!.gesture!.topic).toBeNull();
    expect(publicView(s, y).game!.gesture!.deck).toEqual([]);
    s = send(s, x, { type: "gestureMark", result: "correct", by: y });
    s = send(s, x, { type: "gestureMark", result: "correct", by: x }); // nobody gets a point for their own
    s = send(s, x, { type: "gestureMark", result: "pass" });
    s = send(s, y, { type: "gestureEnd" });
    s = send(s, y, { type: "gestureStart" });
    s = send(s, y, { type: "gestureMark", result: "correct" });
    s = send(s, y, { type: "gestureEnd" });
    s = send(s, x, { type: "gestureEnd" }); // skip z
    expect(s.phase).toBe("result");
    const turnX = s.game!.gesture!.turns[0];
    expect(turnX.correct).toHaveLength(2);
    expect(turnX.guessedBy).toEqual([y, null]);
    expect(turnX.passed).toHaveLength(1);
    expect(gestureScores(s.game!.gesture!)).toEqual({ [x]: 2, [y]: 2, [z]: 0 });
    expect(s.game!.result!.winners.sort()).toEqual([x, y].sort());
    expect(s.game!.result!.losers).toEqual([z]);
  });

  it("team mode alternates teams and compares averages", () => {
    let s = started(["a", "b", "c", "d"], { game: "gesture", config: { mode: "team", seconds: 60 } }, { a: "A", b: "A", c: "B", d: "B" });
    const order = s.game!.gesture!.order;
    const teamOf = (id: string) => s.players.find((p) => p.id === id)!.team;
    expect(order.map(teamOf)).toEqual(["A", "B", "A", "B"]);
    s = send(s, order[0], { type: "gestureStart" });
    s = send(s, order[0], { type: "gestureMark", result: "correct", by: order[2] }); // no extra point in teams
    for (let i = 0; i < 4; i++) s = send(s, "a", { type: "gestureEnd" });
    expect(s.game!.result!.teamScores).toEqual([
      { team: "A", score: 0.5 },
      { team: "B", score: 0 },
    ]);
    expect(s.game!.result!.winners.sort()).toEqual(["a", "b"]);
  });
});

describe("早押しクイズ", () => {
  it("hides the answer, scores right answers and the fastest", () => {
    now = 1000;
    let s = started(["a", "b", "c"], { game: "quiz", config: { mode: "solo", questions: 5 } });
    const q = s.game!.quiz!;
    expect(q.questions).toHaveLength(5);
    const v = publicView(s, "a").game!.quiz!;
    expect(v.questions).toHaveLength(1);
    expect(v.questions[0].answer).toBeNull();
    const right = q.questions[0].answer!;
    const wrong = (right + 1) % 4;
    now = 3000;
    s = send(s, "b", { type: "quizAnswer", choice: right });
    expect(publicView(s, "a").game!.quiz!.answers.b.choice).toBe(-1);
    now = 4000;
    s = send(s, "a", { type: "quizAnswer", choice: right });
    s = send(s, "a", { type: "quizAnswer", choice: wrong }); // ignored
    s = send(s, "c", { type: "quizAnswer", choice: wrong });
    expect(s.game!.quiz!.revealed).toBe(true);
    expect(s.game!.quiz!.scores).toEqual({ a: 1, b: 2, c: 0 });
    expect(publicView(s, "c").game!.quiz!.questions[0].answer).toBe(right);
    expect(s.game!.quiz!.history).toEqual([{ b: { choice: right, ms: 2000 }, a: { choice: right, ms: 3000 }, c: { choice: wrong, ms: 3000 } }]);
    s = send(s, "a", { type: "closeRound" });
    expect(s.game!.result!.winners).toEqual(["b"]);
    expect(s.game!.result!.losers).toEqual(["c"]);
  });

  it("counts down 3 seconds before the next question", () => {
    now = 1000;
    let s = started(["a", "b"], { game: "quiz", config: { mode: "solo", questions: 5 } });
    expect(s.game!.quiz!.askedAt).toBe(1000); // the first question has no countdown
    s = send(s, "a", { type: "quizNext" }); // show the answer
    now = 10000;
    s = send(s, "a", { type: "quizNext" });
    expect(QUIZ_COUNTDOWN_MS).toBe(3000);
    expect(s.game!.quiz!.askedAt).toBe(13000);

    // During the countdown nobody can answer, and a second tap on 次の問題へ does nothing.
    now = 12999;
    expect(() => send(s, "a", { type: "quizAnswer", choice: 0 })).toThrow();
    s = send(s, "b", { type: "quizNext" });
    expect(s.game!.quiz!.index).toBe(1);
    expect(s.game!.quiz!.revealed).toBe(false);

    // The answer time is measured from the end of the countdown.
    now = 14500;
    s = send(s, "a", { type: "quizAnswer", choice: 0 });
    expect(s.game!.quiz!.answers.a.ms).toBe(1500);
  });

  it("keeps every closed question for the review, including unanswered ones", () => {
    now = 1000;
    let s = started(["a", "b"], { game: "quiz", config: { mode: "solo", questions: 5 } });
    s = send(s, "a", { type: "quizAnswer", choice: 0 });
    s = send(s, "a", { type: "quizNext" }); // close with b unanswered
    s = send(s, "a", { type: "quizNext" });
    expect(s.game!.quiz!.history).toHaveLength(1);
    expect(Object.keys(s.game!.quiz!.history[0])).toEqual(["a"]);
    s = send(s, "a", { type: "closeRound" }); // question 2 was never closed, so it is not reviewed
    expect(s.game!.quiz!.history).toHaveLength(1);
    expect(publicView(s, "b").game!.quiz!.questions[0].answer).not.toBeNull();
  });

  it("everyone tied means no winners or losers; every question has 4 different choices", () => {
    expect(judgeScores({ a: 1, b: 1 }, ["a", "b"])).toEqual({ winners: [], losers: [] });
    for (const [, ...choices] of QUIZ_BANK) expect(new Set(choices).size).toBe(4);
    expect(new Set(QUIZ_BANK.map(([q]) => q)).size).toBe(QUIZ_BANK.length);
    expect(QUIZ_BANK.length).toBeGreaterThanOrEqual(140);
  });
});
