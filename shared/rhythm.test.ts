import { describe, expect, it } from "vitest";
import { applyMessage, newRoom } from "./room";
import { CLAP_BEAT_MS, CLAP_PRACTICE_BEATS, clapBeats, clapDue, clapLag, clapPracticeEnd, echoAverages, echoLeader, echoScore } from "./rhythm";
import { allReadyToEnd } from "./testing";
import type { ClientMessage, GameSpec, RoomState } from "./types";

const seq = (seed = 0.31) => () => (seed = (seed * 9301 + 0.49297) % 1);

class Room {
  now = 1_000_000;
  rand = seq();
  s: RoomState = newRoom("ABCD", 0);
  constructor(readonly names: string[], spec: GameSpec) {
    for (const n of names) this.send(n, { type: "join", playerId: n, name: n });
    this.send(names[0], { type: "openEntry", sameGame: false });
    this.send(names[0], { type: "toSelect" });
    this.send(names[0], { type: "selectGame", ...spec });
    this.s = allReadyToEnd(this.s, { now: this.now, rand: this.rand });
  }
  send(id: string, msg: ClientMessage) {
    this.s = applyMessage(this.s, id, msg, { now: this.now, rand: this.rand });
  }
  get clap() {
    return this.s.game!.clap!;
  }
  get echo() {
    return this.s.game!.echo!;
  }
}

/** Everyone practises, each with their own steady delay. */
function practised(names: string[], lag: Record<string, number> = {}): Room {
  const r = new Room(names, { game: "clap", config: {} });
  const start = r.clap.startAt;
  r.now = clapPracticeEnd(r.clap);
  for (const n of names) r.send(n, { type: "clapPractice", taps: Array.from({ length: CLAP_PRACTICE_BEATS }, (_, i) => start + i * CLAP_BEAT_MS + (lag[n] ?? 0)) });
  return r;
}
/** The person whose beat it is taps `off` ms from it. The message arrives `trip` ms after the tap. */
function hit(r: Room, k: number, off = 0, trip = 80) {
  const b = clapBeats(r.clap)[k];
  r.now = Math.max(r.now, b.at + off + trip);
  r.send(b.who, { type: "clapTap", run: r.clap.run, ms: b.at + off });
}

describe("手拍子リレー：光の回り方", () => {
  const beats = (alive: string[], seed: number) => clapBeats({ alive, startAt: 0, run: 0, seed });
  it("最初の1周は席順。となりにしか動かず、逆回りとスピードアップがある", () => {
    const names = ["a", "b", "c", "d", "e"];
    const b = beats(names, 7);
    expect(b.slice(0, 5).map((x) => x.who)).toEqual(names);
    expect(b.some((x) => x.dir === -1)).toBe(true);
    for (let i = 1; i < b.length; i++) {
      const step = (names.indexOf(b[i].who) - names.indexOf(b[i - 1].who) + 5) % 5;
      expect(step).toBe(b[i - 1].dir === 1 ? 1 : 4);
      expect(b[i].at - b[i - 1].at).toBe(b[i - 1].ms);
      expect(b[i].ms).toBeLessThanOrEqual(b[i - 1].ms);
      expect(b[i].win).toBeLessThan(b[i].ms / 2);
    }
    expect(b.at(-1)!.ms).toBeLessThan(b[0].ms);
  });
  it("2人のときは、同じ人の「もう1回」がある", () => {
    const b = beats(["a", "b"], 3);
    const again = b.filter((x, i) => i > 0 && x.who === b[i - 1].who);
    expect(again.length).toBeGreaterThan(0);
    for (const [i, x] of b.entries()) if (i > 0) expect(x.who === b[i - 1].who).toBe(b[i - 1].flip);
  });
});

describe("手拍子リレー：公平さ", () => {
  it("練習で、そのスマホの遅れがわかる。たたき忘れや1回の失敗には左右されない", () => {
    const at = (i: number, off: number) => i * CLAP_BEAT_MS + off;
    expect(clapLag(0, [at(2, 90), at(3, 95), at(4, 280), at(6, 100), at(7, 92)])).toBe(95);
    expect(clapLag(0, [at(2, 90), at(3, 95)])).toBeNull();
  });
  it("遅れが150msあるスマホの人も、いつも通りたたけば残る。差し引いたあとのズレで決まる", () => {
    const lag = { a: 0, b: 150, c: -40 };
    const r = practised(["a", "b", "c"], lag);
    expect(r.clap.lags).toEqual(lag);
    for (let k = 0; k < 9; k++) hit(r, k, lag[clapBeats(r.clap)[k].who as "a"] + 30);
    expect(r.clap).toMatchObject({ stage: "run", judged: 9 });
    expect(new Set(Object.values(r.clap.hits))).toEqual(new Set([30]));
  });
  it("通信が0.7秒遅れても、たたいた時刻で判定する", () => {
    const r = practised(["a", "b", "c"]);
    for (let k = 0; k < 6; k++) hit(r, k, 0, 700);
    expect(r.clap).toMatchObject({ stage: "run", judged: 6 });
  });
  it("練習を送らなかった人は、ほかの人の遅れの真ん中を使う", () => {
    const r = new Room(["a", "b", "c"], { game: "clap", config: {} });
    const start = r.clap.startAt;
    r.now = clapPracticeEnd(r.clap);
    for (const n of ["a", "b"]) r.send(n, { type: "clapPractice", taps: [2, 3, 4, 5].map((i) => start + i * CLAP_BEAT_MS + 60) });
    expect(r.clap.stage).toBe("practice");
    r.now = clapDue(r.clap, []);
    r.send("a", { type: "roundTimeUp" });
    expect(r.clap).toMatchObject({ stage: "run", lags: { a: 60, b: 60, c: 60 } });
  });
});

describe("手拍子リレー：脱落と勝ち負け", () => {
  it("遅すぎ・早すぎは脱落。最初に脱落した人の負け、残った人の勝ち", () => {
    const r = practised(["a", "b", "c"]);
    hit(r, 0);
    const first = clapBeats(r.clap)[1].who;
    hit(r, 1, 220);
    expect(r.clap).toMatchObject({ stage: "out", outs: [{ id: first, why: "late", ms: 220 }] });
    r.now = r.clap.until;
    r.send("a", { type: "roundTimeUp" });
    expect(r.clap).toMatchObject({ stage: "run", run: 1 });
    expect(r.clap.alive).not.toContain(first);
    const second = clapBeats(r.clap)[0].who;
    hit(r, 0, -200);
    expect(r.clap.outs[1]).toMatchObject({ id: second, why: "early" });
    r.now = r.clap.until;
    r.send("a", { type: "roundTimeUp" });
    expect(r.s.phase).toBe("result");
    expect(r.s.game!.result).toMatchObject({ losers: [first], winners: r.clap.alive });
  });
  it("たたき忘れは、通信の遅れを待ってから脱落。接続が切れた人は負けにしない", () => {
    const r = practised(["a", "b", "c"]);
    const b = clapBeats(r.clap)[0];
    r.now = b.at + b.win + 100;
    r.send("a", { type: "roundTimeUp" });
    expect(r.clap.stage).toBe("run");
    r.now = clapDue(r.clap, clapBeats(r.clap));
    r.s = { ...r.s, players: r.s.players.map((p) => ({ ...p, connected: p.id !== b.who })) };
    r.send(r.names.find((n) => n !== b.who)!, { type: "roundTimeUp" });
    expect(r.clap.outs).toEqual([{ id: b.who, why: "away" }]);
    r.now = r.clap.until;
    r.send("a", { type: "roundTimeUp" });
    const next = clapBeats(r.clap)[0].who;
    hit(r, 0, 250);
    r.now = r.clap.until;
    r.send("a", { type: "roundTimeUp" });
    expect(r.s.game!.result!.losers).toEqual([next]);
  });
  it("ほかの人の番でたたくと脱落。同じ拍の2度押しと、数え始めの手拍子は数えない", () => {
    const r = practised(["a", "b", "c", "d"]);
    const b = clapBeats(r.clap);
    r.send(b[0].who, { type: "clapTap", run: 0, ms: b[0].at - 2 * b[0].ms });
    hit(r, 0);
    r.send(b[0].who, { type: "clapTap", run: 0, ms: b[0].at + 90 });
    hit(r, 1);
    expect(r.clap).toMatchObject({ stage: "run", judged: 2 });
    r.send(b[0].who, { type: "clapTap", run: 0, ms: b[2].at });
    hit(r, 2);
    expect(r.clap.outs).toEqual([{ id: b[0].who, why: "foul" }]);
    r.send(b[1].who, { type: "clapTap", run: 0, ms: b[3].at }); // the run is already over
    expect(r.clap.outs).toHaveLength(1);
  });
});

describe("まねっこリズム：ズレの測り方", () => {
  const model = [0, 500, 750, 1000];
  it("たたき始めが早くても遅くても、間隔が同じなら0", () => {
    expect(echoScore(model, model.map((t) => t + 1234))).toEqual({ ms: 0, lined: model });
  });
  it("ズレた分だけ増える", () => {
    const small = echoScore(model, [0, 520, 750, 1000]).ms;
    const big = echoScore(model, [0, 600, 750, 1100]).ms;
    expect(small).toBe(5);
    expect(big).toBe(50);
  });
  it("1回抜けても、1回多くても、残りは正しく比べる", () => {
    expect(echoScore(model, [0, 750, 1000]).ms).toBe(75);
    expect(echoScore(model, [0, 250, 500, 750, 1000]).ms).toBe(75);
  });
  it("何もしない人と、めちゃくちゃに連打した人は最低点", () => {
    expect(echoScore(model, []).ms).toBe(300);
    expect(echoScore(model, Array.from({ length: 30 }, (_, i) => i * 60)).ms).toBe(300);
  });
});

describe("まねっこリズム：進み方", () => {
  const start = (names: string[], rounds = 2) => new Room(names, { game: "echo", config: { rounds } });
  const copyAll = (r: Room, off: Record<string, number>) => {
    r.now = r.echo.copyAt + 3_000;
    for (const n of r.names) r.send(n, { type: "echoCopy", round: r.echo.index, taps: r.echo.pattern.map((t, i) => t + (i === 1 ? off[n] : 0)) });
  };
  it("作る人が順番に代わり、平均が一番小さい人の勝ち、大きい人の負け", () => {
    const r = start(["a", "b", "c"]);
    const first = echoLeader(r.echo);
    const other = r.names.find((n) => n !== first)!;
    expect(() => r.send(other, { type: "echoRhythm", taps: [0, 300, 600] })).toThrow("番ではありません");
    expect(() => r.send(first, { type: "echoRhythm", taps: [0, 300] })).toThrow("3回以上");
    r.send(first, { type: "echoRhythm", taps: [5000, 5400, 5600] });
    expect(r.echo).toMatchObject({ stage: "copy", pattern: [0, 400, 600] });
    copyAll(r, { a: 0, b: 60, c: 30 });
    expect(r.echo.stage).toBe("reveal");
    r.send("a", { type: "echoNext" });
    expect(echoLeader(r.echo)).not.toBe(first);
    r.send(echoLeader(r.echo), { type: "echoRhythm", taps: [0, 400, 600] });
    copyAll(r, { a: 0, b: 60, c: 30 });
    r.send("b", { type: "echoNext" });
    expect(r.s.phase).toBe("result");
    expect(r.s.game!.result).toMatchObject({ winners: ["a"], losers: ["b"] });
  });
  it("時間切れで締め切る。いるのに送らない人は最低点、接続が切れた人はその回を数えない", () => {
    const r = start(["a", "b", "c"]);
    r.send(echoLeader(r.echo), { type: "echoRhythm", taps: [0, 400, 600] });
    r.send("a", { type: "echoCopy", round: 0, taps: [0, 400, 600] });
    r.now = r.echo.endsAt;
    r.send("a", { type: "roundTimeUp" });
    expect(r.echo.stage).toBe("copy");
    r.now += 1_200;
    r.s = { ...r.s, players: r.s.players.map((p) => ({ ...p, connected: p.id !== "c" })) };
    r.send("a", { type: "roundTimeUp" });
    expect(r.echo.stage).toBe("reveal");
    expect(echoAverages(r.echo)).toEqual({ a: 0, b: 300 });
  });
  it("作る人がいないときは、おまかせのリズムで進める", () => {
    const r = start(["a", "b"]);
    r.send("a", { type: "echoSkip" });
    expect(r.echo.stage).toBe("copy");
    expect(r.echo.pattern.length).toBeGreaterThanOrEqual(3);
  });
});

describe("手拍子リレー：大人数", () => {
  const playOut = (names: string[]) => {
    const r = practised(names);
    while (r.s.phase === "playing") {
      hit(r, 0, 250);
      r.now = r.clap.until;
      r.send(names[0], { type: "roundTimeUp" });
    }
    return r;
  };
  it("7人以上は残り3人で終わり、3人とも勝ち。負けは最初の1人だけ", () => {
    const r = playOut(["a", "b", "c", "d", "e", "f", "g"]);
    expect(r.clap.outs).toHaveLength(4);
    expect(r.s.game!.result).toMatchObject({ winners: r.clap.alive, losers: [r.clap.outs[0].id] });
    expect(r.clap.alive).toHaveLength(3);
  });
  it("6人までは最後の1人まで", () => {
    expect(playOut(["a", "b", "c", "d", "e", "f"]).clap.alive).toHaveLength(1);
  });
});
