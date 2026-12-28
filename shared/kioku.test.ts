import { describe, expect, it } from "vitest";
import { applyMessage, newRoom, publicView } from "./room";
import { allReadyToEnd } from "./testing";
import { HIKARI_MAX, KIETA_PICTURES, kietaSize, makeKietaQuestion } from "./kioku";
import type { ClientMessage, GameSpec, RoomState } from "./types";

let now = 1000;
const ctx = { get now() { return now; }, rand: Math.random };
const send = (s: RoomState, id: string, msg: ClientMessage) => applyMessage(s, id, msg, ctx);
const wait = (s: RoomState, until: number) => {
  now = until;
  return send(s, "a", { type: "roundTimeUp" });
};

function started(names: string[], spec: GameSpec): RoomState {
  now = 1000;
  let s = newRoom("ABCD", 0);
  for (const n of names) s = send(s, n, { type: "join", playerId: n, name: n });
  s = send(s, names[0], { type: "openEntry", sameGame: false });
  s = send(s, names[0], { type: "toSelect" });
  return allReadyToEnd(send(s, names[0], { type: "selectGame", ...spec }), ctx);
}

describe("消えたのはどれ？", () => {
  const spec: GameSpec = { game: "kieta", config: { questions: 5 } };

  it("絵の名前に重複がない", () => {
    expect(new Set(KIETA_PICTURES).size).toBe(KIETA_PICTURES.length);
  });

  it("絵は9個から12個、16個と増える", () => {
    expect([0, 1, 2, 3, 4].map((i) => kietaSize(i, 5))).toEqual([9, 9, 12, 16, 16]);
  });

  it.each([9, 12, 16])("%i個: 1つだけ消え、間違いの選択肢は画面のどこにもなかった絵", (size) => {
    for (let i = 0; i < 100; i++) {
      const q = makeKietaQuestion(size, Math.random);
      expect(new Set(q.before).size).toBe(size);
      expect([...q.after, q.missing].sort()).toEqual([...q.before].sort());
      expect(new Set(q.choices).size).toBe(4);
      expect(q.choices.filter((c) => q.before.includes(c))).toEqual([q.missing]);
    }
  });

  it("一番早い正解2点、ほかの正解1点、間違いは0点。答えは全員がそろうまで見えない", () => {
    let s = started(["a", "b", "c"], spec);
    const { missing, choices } = s.game!.kieta!.q;
    s = send(s, "a", { type: "kietaAnswer", choice: missing }); // still looking: ignored
    expect(s.game!.kieta!.answers).toEqual({});
    now = s.game!.kieta!.askAt + 500;
    s = send(s, "b", { type: "kietaAnswer", choice: missing });
    now += 100;
    s = send(s, "a", { type: "kietaAnswer", choice: missing });
    s = send(s, "a", { type: "kietaAnswer", choice: choices.find((c) => c !== missing)! }); // only once
    const seen = publicView(s, "c").game!.kieta!;
    expect(seen.q.missing).toBe("");
    expect(seen.answers.a.choice).toBe("");
    s = send(s, "c", { type: "kietaAnswer", choice: choices.find((c) => c !== missing)! });
    expect(s.game!.kieta!.revealed).toBe(true);
    expect(s.game!.kieta!.scores).toEqual({ a: 1, b: 2, c: 0 });
    expect(publicView(s, "c").game!.kieta!.q.missing).toBe(missing);
  });

  it("誰も答えなくても時間で進み、最後の問題のあと結果になる", () => {
    let s = started(["a", "b"], spec);
    for (let i = 0; i < 5; i++) {
      expect(s.game!.kieta!.index).toBe(i);
      s = wait(s, s.game!.kieta!.endsAt);
      expect(s.game!.kieta!.revealed).toBe(true);
      s = send(s, "a", { type: "revealNext" });
    }
    expect(s.phase).toBe("result");
    expect(s.game!.result!.losers).toEqual([]);
  });
});

describe("光った順タッチ", () => {
  const spec: GameSpec = { game: "hikari", config: {} };
  const H = (s: RoomState) => s.game!.hikari!;
  /** Taps the first `n` right and then, unless that is all, a wrong one. */
  const upTo = (s: RoomState, n: number) => {
    const order = H(s).order;
    return n >= order.length ? order : [...order.slice(0, n), (order[n] + 1) % 4];
  };
  const tap = (s: RoomState, id: string, taps: number[]) => send(s, id, { type: "hikariTap", index: H(s).index, taps });

  it("間違えた人だけ脱落し、次は1つ長くなる。最初に脱落した人の負け", () => {
    let s = started(["a", "b", "c"], spec);
    expect(H(s).order).toHaveLength(3);
    now = H(s).tapAt;
    s = tap(s, "a", upTo(s, 3));
    s = tap(s, "b", upTo(s, 3));
    expect(H(s).revealed).toBe(false);
    s = tap(s, "c", upTo(s, 2));
    expect(H(s).revealed).toBe(true);
    expect(H(s).out).toEqual({ c: 0 });
    s = send(s, "a", { type: "revealNext" });
    expect(H(s).order).toHaveLength(4);
    now = H(s).tapAt;
    s = tap(s, "c", upTo(s, 4)); // already out: ignored
    expect(H(s).taps).toEqual({});
    s = tap(s, "a", upTo(s, 4));
    s = tap(s, "b", upTo(s, 0));
    s = send(s, "a", { type: "revealNext" });
    expect(s.phase).toBe("result");
    expect(s.game!.result!.winners).toEqual(["a"]);
    expect(s.game!.result!.losers).toEqual(["c"]);
  });

  it("1つずつ押しても、途中が届かなくても、まとめて届く。間違えたあとは変えられない", () => {
    let s = started(["a", "b"], spec);
    now = H(s).tapAt;
    const order = H(s).order;
    s = tap(s, "a", order.slice(0, 1));
    s = tap(s, "a", order); // the second one was lost on the way
    expect(H(s).taps.a).toEqual(order);
    const wrong = upTo(s, 1);
    s = tap(s, "b", [...wrong, order[2]]);
    expect(H(s).taps.b).toEqual(wrong);
    expect(H(s).revealed).toBe(true);
  });

  it("前の回あてのタップと、変な値は無視する", () => {
    let s = started(["a", "b"], spec);
    now = H(s).tapAt;
    s = send(s, "a", { type: "hikariTap", index: 5, taps: H(s).order });
    s = tap(s, "a", [9]);
    s = tap(s, "a", "x" as unknown as number[]);
    expect(H(s).taps).toEqual({});
  });

  it("残り全員が間違えたら、一番先まで押せた人だけ残る", () => {
    let s = started(["a", "b", "c"], spec);
    now = H(s).tapAt;
    s = tap(s, "a", upTo(s, 2));
    s = tap(s, "b", upTo(s, 1));
    s = wait(s, H(s).endsAt); // c never tapped
    expect(H(s).close).toBe(true);
    expect(H(s).out).toEqual({ b: 0, c: 0 });
    s = send(s, "a", { type: "revealNext" });
    expect(s.game!.result!.winners).toEqual(["a"]);
  });

  it("同じ所で間違えたら誰も脱落せず、12個までいったら終わる", () => {
    let s = started(["a", "b"], spec);
    for (let n = 3; n <= HIKARI_MAX; n++) {
      expect(H(s).order).toHaveLength(n);
      s = wait(s, H(s).endsAt);
      expect(H(s).out).toEqual({});
      s = send(s, "a", { type: "revealNext" });
    }
    expect(s.phase).toBe("result");
    expect(s.game!.result!.losers).toEqual([]);
  });
});
