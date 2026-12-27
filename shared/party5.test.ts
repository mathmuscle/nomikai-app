import { describe, expect, it } from "vitest";
import { applyMessage, newRoom, publicView } from "./room";
import { allReadyToEnd } from "./testing";
import { APPROX_QUESTIONS, APPROX_UNITS, KING_COMMANDS, fillCommand, kingSlots, makeStroopQuestion, relayTilt, TILT_LIMIT_MS, TILT_MIN_RADIUS, tiltRadius, turnWind } from "./party5";
import type { ClientMessage, GameSpec, RoomState } from "./types";

let now = 1000;
let r = 0.5;
const ctx = { get now() { return now; }, rand: () => r };
const send = (s: RoomState, id: string, msg: ClientMessage) => applyMessage(s, id, msg, ctx);

function started(names: string[], spec: GameSpec): RoomState {
  now = 1000;
  let s = newRoom("ABCD", 0);
  for (const n of names) s = send(s, n, { type: "join", playerId: n, name: n });
  s = send(s, names[0], { type: "openEntry", sameGame: false });
  s = send(s, names[0], { type: "toSelect" });
  return allReadyToEnd(send(s, names[0], { type: "selectGame", ...spec }), ctx);
}

const four = ["a", "b", "c", "d"];

describe("王様ゲーム", () => {
  it("deals 1..N to everyone but the king; each phone sees only its own number; only the king sees the draft", () => {
    let s = started(four, { game: "king", config: {} });
    const k = s.game!.king!;
    const others = four.filter((id) => id !== k.king);
    expect(Object.keys(k.numbers).sort()).toEqual(others.sort());
    expect(Object.values(k.numbers).sort()).toEqual([1, 2, 3]);
    const o = others[0];
    expect(publicView(s, o).game!.king!.numbers).toEqual({ [o]: k.numbers[o] });
    expect(publicView(s, o).game!.king!.draft).toBe("");
    expect(publicView(s, k.king).game!.king!.draft).toBe(k.draft);
    const picks = [3, 1].slice(0, kingSlots(k.draft));
    expect(() => send(s, o, { type: "kingAnnounce", picks })).toThrow();
    s = send(s, k.king, { type: "kingAnnounce", picks });
    expect(publicView(s, o).game!.king!.command).toBe(fillCommand(k.draft, picks));
    const before = s.game!.king!.king;
    s = send(s, o, { type: "kingNext" });
    expect(s.game!.king!.king).not.toBe(before);
    expect(s.game!.king!.round).toBe(2);
    expect(s.game!.king!.command).toBeNull();
    expect(KING_COMMANDS.length).toBeGreaterThanOrEqual(30);
  });

  it("the king names the numbers, in order; missing, repeated or unheld numbers are refused", () => {
    const s = started(four, { game: "king", config: {} });
    const k = s.game!.king!;
    k.draft = "{a}番が{b}番を全力でほめる";
    for (const picks of [[], [1], [1, 1], [1, 4], [0, 2], [1, 2, 3]]) {
      expect(() => send(s, k.king, { type: "kingAnnounce", picks })).toThrow("指名する番号");
    }
    expect(send(s, k.king, { type: "kingAnnounce", picks: [3, 1] }).game!.king!.command).toBe("3番が1番を全力でほめる");
    k.draft = "{a}番が変顔を5秒キープ";
    expect(() => send(s, k.king, { type: "kingAnnounce", picks: [1, 2] })).toThrow("指名する番号");
    expect(send(s, k.king, { type: "kingAnnounce", picks: [2] }).game!.king!.command).toBe("2番が変顔を5秒キープ");
  });
});

describe("時限爆弾リレー", () => {
  it("only the holder can pass; whoever holds it when it explodes loses", () => {
    let s = started(["a", "b", "c"], { game: "relay", config: {} });
    const rl = s.game!.relay!;
    expect(publicView(s, "a").game!.relay!.explodesAt).toBe(0);
    const first = rl.holder;
    const notHolder = rl.order.find((id) => id !== first)!;
    expect(() => send(s, notHolder, { type: "relayPass" })).toThrow();
    s = send(s, first, { type: "relayPass" });
    const second = s.game!.relay!.holder;
    expect(second).toBe(rl.order[1]);
    s = send(s, "a", { type: "roundTimeUp" });
    expect(s.phase).toBe("playing");
    now = s.game!.relay!.explodesAt + 1;
    s = send(s, "a", { type: "roundTimeUp" });
    expect(s.phase).toBe("result");
    expect(s.game!.result!.losers).toEqual([second]);
    expect(s.game!.result!.winners.length).toBe(2);
  });
});

describe("たけのこニョッキ・マジカルバナナ", () => {
  it("records the losers that were entered", () => {
    let s = started(four, { game: "nyokki", config: {} });
    expect(() => send(s, "a", { type: "nyokkiResult", losers: [] })).toThrow();
    s = send(s, "a", { type: "nyokkiResult", losers: ["b", "c", "zz"] });
    expect(s.game!.result!.losers).toEqual(["b", "c"]);

    let b = started(["a", "b", "c"], { game: "banana", config: {} });
    const w = b.game!.banana!.word;
    b = send(b, "a", { type: "bananaNext" });
    expect(b.game!.banana!.word).not.toBe(w);
    b = send(b, "c", { type: "bananaResult", losers: ["a"] });
    expect(b.game!.result!.losers).toEqual(["a"]);
  });
});

describe("自己評価ランキング", () => {
  it("chooser picks a topic; points 3-2-1 rank everyone; ties share a range; most overconfident loses", () => {
    const five = ["a", "b", "c", "d", "e"];
    let s = started(five, { game: "unubore", config: {} });
    const u = s.game!.unubore!;
    expect(u.picks).toBe(3);
    const other = five.find((id) => id !== u.chooser)!;
    expect(() => send(s, other, { type: "unuboreTopic", index: 1 })).toThrow();
    s = send(s, u.chooser, { type: "unuboreTopic", index: 1 });
    expect(s.game!.unubore!.topic).toBe(u.topicChoices[1]);
    expect(() => send(s, "a", { type: "unuboreSubmit", ranks: ["a", "b", "c"], guess: 1 })).toThrow(); // self
    expect(() => send(s, "a", { type: "unuboreSubmit", ranks: ["b", "b", "c"], guess: 1 })).toThrow(); // duplicate
    s = send(s, "a", { type: "unuboreSubmit", ranks: ["b", "c", "d"], guess: 1 }); // a: actual 4th
    s = send(s, "c", { type: "unuboreSubmit", ranks: ["b", "a", "d"], guess: 2 });
    expect(publicView(s, "b").game!.unubore!.votes).toEqual({});
    expect(publicView(s, "b").game!.unubore!.decided!.sort()).toEqual(["a", "c"]);
    s = send(s, "d", { type: "unuboreSubmit", ranks: ["b", "c", "e"], guess: 5 });
    s = send(s, "e", { type: "unuboreSubmit", ranks: ["c", "a", "b"], guess: 5 });
    s = send(s, "b", { type: "unuboreSubmit", ranks: ["c", "a", "d"], guess: 1 });
    const r = s.game!.unubore!;
    expect(r.stage).toBe("reveal");
    expect(r.points).toEqual({ a: 6, b: 10, c: 10, d: 3, e: 1 });
    expect([r.lo.b, r.hi.b]).toEqual([1, 2]);
    expect([r.lo.c, r.hi.c]).toEqual([1, 2]);
    expect(r.lo.a).toBe(3);
    // a guessed 1, is 3rd: 2 too high → loser. b guessed 1 within 1〜2: exact. c guessed 2: exact. d guessed 5, is 4th: modest.
    for (let i = 0; i < 5; i++) s = send(s, "a", { type: "unuboreReveal" });
    expect(s.game!.unubore!.revealed).toBe(5);
    s = send(s, "a", { type: "closeRound" });
    expect(s.phase).toBe("result");
    expect(s.game!.result!.losers).toEqual(["a"]);
    expect(s.game!.result!.winners.sort()).toEqual(["b", "c", "e"]);
  });

  it("asks for a top 5 with 7 or more", () => {
    const s = started(["a", "b", "c", "d", "e", "f", "g"], { game: "unubore", config: {} });
    expect(s.game!.unubore!.picks).toBe(5);
  });
});

describe("だいたい当てクイズ", () => {
  it("closest +1, farthest -1; reveals when everyone answered", () => {
    let s = started(["a", "b", "c"], { game: "approx", config: { questions: 3 } });
    const ap = s.game!.approx!;
    expect(ap.items.length).toBe(3);
    const ans = ap.items[0].answer;
    s = send(s, "a", { type: "approxAnswer", value: ans + 1 });
    s = send(s, "b", { type: "approxAnswer", value: ans + 100 });
    expect(publicView(s, "c").game!.approx!.answers).toEqual({});
    expect(publicView(s, "c").game!.approx!.items[0].answer).toBe(-1);
    s = send(s, "c", { type: "approxAnswer", value: ans - 50 });
    expect(s.game!.approx!.revealed).toBe(true);
    expect(s.game!.approx!.scores).toEqual({ a: 1, b: -1, c: 0 });
    s = send(s, "a", { type: "approxNext" });
    s = send(s, "a", { type: "approxAnswer", value: 1 });
    s = send(s, "a", { type: "closeRound" }); // reveal early: b and c had no answer → farthest
    expect(s.game!.approx!.scores).toEqual({ a: 2, b: -2, c: -1 });
    s = send(s, "a", { type: "approxNext" });
    s = send(s, "a", { type: "closeRound" });
    s = send(s, "a", { type: "approxNext" });
    expect(s.phase).toBe("result");
    // Every question, with everyone's answers, stays for the review.
    const end = publicView(s, "b").game!.approx!;
    expect(end.history).toEqual([{ a: ans + 1, b: ans + 100, c: ans - 50 }, { a: 1 }, {}]);
    expect(end.items.map((it) => it.answer)).toEqual(ap.items.map((it) => it.answer));
    expect(s.game!.result!.winners).toEqual(["a"]);
    expect(s.game!.result!.losers).toEqual(["b"]);
  });
});

describe("だいたい当てクイズの問題", () => {
  it("has 100+ different questions with usable answers", () => {
    expect(APPROX_QUESTIONS.length).toBeGreaterThanOrEqual(100);
    expect(new Set(APPROX_QUESTIONS.map((x) => x.q)).size).toBe(APPROX_QUESTIONS.length);
    for (const x of APPROX_QUESTIONS) expect(x.answer).toBeGreaterThan(0);
    // Units written in letters need their name in APPROX_UNITS.
    for (const x of APPROX_QUESTIONS) if (/[a-z]/i.test(x.unit)) expect(APPROX_UNITS).toHaveProperty([x.unit]);
  });
});

describe("傾けバランス", () => {
  it("starts when everyone is ready; first to drop loses; last one standing wins", () => {
    let s = started(["a", "b", "c"], { game: "tilt", config: {} });
    s = send(s, "a", { type: "tiltReady" });
    s = send(s, "b", { type: "tiltReady" });
    expect(s.game!.tilt!.stage).toBe("ready");
    s = send(s, "c", { type: "tiltReady" });
    const t = s.game!.tilt!;
    expect(t.stage).toBe("play");
    s = send(s, "b", { type: "tiltFall" }); // during the countdown: ignored
    expect(s.game!.tilt!.falls).toEqual([]);
    now = t.startAt + 5000;
    s = send(s, "b", { type: "tiltFall" });
    now += 3000;
    s = send(s, "a", { type: "tiltFall" });
    expect(s.phase).toBe("result");
    expect(s.game!.result!.losers).toEqual(["b"]);
    expect(s.game!.result!.winners).toEqual(["c"]);
    expect(s.game!.tilt!.falls[0].ms).toBe(5000);
  });

  it("can start without everyone, and ends at the time limit", () => {
    let s = started(["a", "b", "c"], { game: "tilt", config: {} });
    s = send(s, "a", { type: "tiltGo" });
    const t = s.game!.tilt!;
    expect(t.stage).toBe("play");
    now = t.startAt + 1000;
    s = send(s, "c", { type: "tiltFall" });
    now = t.endsAt + 1;
    s = send(s, "a", { type: "roundTimeUp" });
    expect(s.phase).toBe("result");
    expect(s.game!.result!.losers).toEqual(["c"]);
    expect(s.game!.result!.winners.sort()).toEqual(["a", "b"]);
  });
});

describe("傾けバランス: 観戦と円の大きさ", () => {
  it("shows a ball only to those who aren't balancing, and only while its owner still is", () => {
    let s = started(["a", "b", "c", "d"], { game: "tilt", config: {} });
    const pos = { x: 0.5, y: -3, wind: 1 };
    expect(relayTilt(s, "a", pos)).toBeNull(); // not started yet
    s = send(s, "a", { type: "tiltGo" });
    now = s.game!.tilt!.startAt + 1000;
    expect(relayTilt(s, "a", pos)!.to).toEqual([]);
    s = send(s, "b", { type: "tiltFall" });
    s = send(s, "late", { type: "join", playerId: "late", name: "late" });
    expect(relayTilt(s, "a", pos)).toEqual({ to: ["b", "late"], pos: { x: 0.5, y: -1, wind: 1 } });
    expect(relayTilt(s, "b", pos)).toBeNull();
    expect(relayTilt(s, "late", pos)).toBeNull();
    expect(relayTilt(s, "a", { ...pos, x: "1" as unknown as number })).toBeNull();
    s = send(s, "c", { type: "tiltFall" });
    s = send(s, "d", { type: "tiltFall" });
    expect(s.phase).toBe("result");
    expect(relayTilt(s, "a", pos)).toBeNull();
  });

  it("swings the wind at least 60 degrees every few seconds, faster toward the end, never jumping", () => {
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const w = { angle: 1, target: 1, nextAt: 0 };
    const turns: number[] = [];
    for (let ms = 0; ms <= TILT_LIMIT_MS; ms += 20) {
      const { angle, target } = w;
      turnWind(w, ms, 0.02, rand);
      expect(Math.abs(w.angle - angle)).toBeLessThanOrEqual(0.051);
      if (w.target !== target) {
        turns.push(ms);
        const swing = Math.abs(w.target - angle);
        expect(swing).toBeGreaterThan(Math.PI / 3 - 0.001);
        expect(swing).toBeLessThan(Math.PI + 0.001);
      }
    }
    expect(turns[0]).toBeGreaterThanOrEqual(3000);
    expect(turns.filter((t) => t > 30_000).length).toBeGreaterThan(turns.filter((t) => t <= 30_000).length);
    expect(turns.length).toBeGreaterThan(14);
  });

  it("shrinks the circle from full size to the minimum by the time limit", () => {
    expect(tiltRadius(-1000)).toBe(1);
    expect(tiltRadius(5000)).toBe(1);
    expect(tiltRadius(30_000)).toBeLessThan(tiltRadius(20_000));
    expect(tiltRadius(TILT_LIMIT_MS)).toBeCloseTo(TILT_MIN_RADIUS);
    expect(tiltRadius(TILT_LIMIT_MS + 9999)).toBeCloseTo(TILT_MIN_RADIUS);
  });
});

describe("色だまし", () => {
  it("word and ink never match; first right answer 2 points, other right 1; moves on by itself", () => {
    let s = started(["a", "b", "c"], { game: "stroop", config: { questions: 5 } });
    for (let i = 0; i < 50; i++) {
      const q = makeStroopQuestion(Math.random);
      expect(q.word).not.toBe(q.ink);
      expect(q.choices).toContain(q.ink);
      expect(new Set(q.choices).size).toBe(4);
    }
    const st = s.game!.stroop!;
    const ink = st.q.ink;
    const wrong = st.q.choices.find((c) => c !== ink)!;
    s = send(s, "a", { type: "stroopAnswer", choice: ink }); // too early: ignored
    expect(s.game!.stroop!.answers).toEqual({});
    now = st.showAt + 400;
    s = send(s, "b", { type: "stroopAnswer", choice: ink });
    now += 100;
    s = send(s, "a", { type: "stroopAnswer", choice: ink });
    expect(publicView(s, "c").game!.stroop!.answers.a.choice).toBe("");
    s = send(s, "c", { type: "stroopAnswer", choice: wrong });
    expect(s.game!.stroop!.revealed).toBe(true);
    expect(s.game!.stroop!.scores).toEqual({ a: 1, b: 2, c: 0 });
    now = s.game!.stroop!.nextAt;
    s = send(s, "a", { type: "roundTimeUp" });
    expect(s.game!.stroop!.index).toBe(1);
    expect(s.game!.stroop!.answers).toEqual({});
    for (let i = 1; i < 5; i++) {
      now = s.game!.stroop!.endsAt;
      s = send(s, "a", { type: "roundTimeUp" }); // nobody answered: reveal
      now = s.game!.stroop!.nextAt;
      s = send(s, "a", { type: "roundTimeUp" });
    }
    expect(s.phase).toBe("result");
    expect(s.game!.result!.winners).toEqual(["b"]);
    expect(s.game!.result!.losers).toEqual(["c"]);
  });
});

describe("数字タッチ", () => {
  it("everyone sees the same 1〜20; fastest wins, slowest or unfinished loses", () => {
    let s = started(["a", "b", "c"], { game: "numtouch", config: {} });
    const n = s.game!.numtouch!;
    expect([...n.layout].sort((x, y) => x - y)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    now = n.startAt + 12000;
    s = send(s, "b", { type: "numtouchDone", misses: 0 });
    now = n.startAt + 15000;
    s = send(s, "a", { type: "numtouchDone", misses: 0 });
    expect(s.phase).toBe("playing");
    now = n.endsAt + 1;
    s = send(s, "a", { type: "roundTimeUp" });
    expect(s.phase).toBe("result");
    expect(s.game!.result!.winners).toEqual(["b"]);
    expect(s.game!.result!.losers).toEqual(["c"]);
  });
  it("adds a second to the time for every wrong number", () => {
    let s = started(["a", "b"], { game: "numtouch", config: {} });
    const n = s.game!.numtouch!;
    now = n.startAt + 12000;
    s = send(s, "a", { type: "numtouchDone", misses: 3 });
    now = n.startAt + 14000;
    s = send(s, "b", { type: "numtouchDone", misses: 0 });
    expect(s.game!.numtouch!.times).toEqual({ a: 15000, b: 14000 });
    expect(s.game!.numtouch!.misses).toEqual({ a: 3, b: 0 });
    expect(s.game!.result!.winners).toEqual(["b"]);
    expect(s.game!.result!.losers).toEqual(["a"]);
  });

  it("ignores a miss count that is not a sensible number", () => {
    let s = started(["a", "b"], { game: "numtouch", config: {} });
    now = s.game!.numtouch!.startAt + 12000;
    s = send(s, "a", { type: "numtouchDone", misses: -5 });
    expect(s.game!.numtouch!.times).toEqual({ a: 12000 });
  });
});
