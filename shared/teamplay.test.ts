import { describe, expect, it } from "vitest";
import { tiltRadius } from "./party5";
import { applyMessage, newRoom, publicView } from "./room";
import { allReady } from "./testing";
import type { ClientMessage, GameSpec, RoomState, Team } from "./types";

let now = 1_000;
const ctx = () => ({ now, rand: () => 0.5 });
const send = (s: RoomState, id: string, msg: ClientMessage) => applyMessage(s, id, msg, ctx());

/** a1, a2… are in team A and b1, b2… in team B. */
function start(ids: string[], spec: GameSpec): RoomState {
  now = 1_000;
  let s = newRoom("ABCD", 0);
  for (const id of ids) s = send(s, id, { type: "join", playerId: id, name: id });
  for (const id of ids) s = send(s, id, { type: "setTeam", team: id[0].toUpperCase() as Team, playerId: id });
  s = send(s, ids[0], { type: "openSelect" });
  s = send(s, ids[0], { type: "selectGame", ...spec } as ClientMessage);
  return allReady(s, ctx());
}
const result = (s: RoomState) => ({ winners: [...s.game!.result!.winners].sort(), losers: [...s.game!.result!.losers].sort() });
const team = { mode: "team" as const };

describe("笑ったら負けのチーム戦", () => {
  it("交互に同じ回数ずつ読み、笑いは相手チームだけ数える", () => {
    let s = start(["a1", "a2", "a3", "b1", "b2"], { game: "warai", config: team });
    const { order } = s.game!.warai!;
    expect(order).toHaveLength(6);
    order.forEach((id, i) => i && expect(id[0]).not.toBe(order[i - 1][0]));
    expect(new Set(order).size).toBe(5);
    const reading = order[0][0];
    const [mate, rival] = reading === "a" ? ["a2", "b1"] : ["b2", "a1"];
    expect(() => send(s, "a1", { type: "waraiLaugh", target: mate, delta: 1 })).toThrow();
    s = send(s, "a1", { type: "waraiLaugh", target: rival, delta: 1 });
    for (let i = 0; i < 6; i++) s = send(s, "a1", { type: "waraiNext" });
    expect(result(s).losers.every((id) => id[0] === rival[0])).toBe(true);
    expect(result(s).winners.every((id) => id[0] === reading)).toBe(true);
  });

  it("人数が違うときは1人あたりで比べ、同じなら引き分け", () => {
    const play = (a: number, b: number) => {
      const s = start(["a1", "a2", "b1"], { game: "warai", config: team });
      s.game!.warai!.laughs = { a1: a, a2: 0, b1: b };
      let r = s;
      for (let i = 0; i < 4; i++) r = send(r, "a1", { type: "waraiNext" });
      return result(r);
    };
    expect(play(3, 2)).toEqual({ winners: ["a1", "a2"], losers: ["b1"] });
    expect(play(2, 1)).toEqual({ winners: [], losers: [] });
  });
});

describe("時限爆弾リレーのチーム戦", () => {
  it("人数が違っても必ず相手チームに渡り、爆発したチームが全員負け", () => {
    let s = start(["a1", "a2", "a3", "b1"], { game: "relay", config: team });
    const seen: string[] = [];
    for (let i = 0; i < 8; i++) {
      const h = s.game!.relay!.holder;
      seen.push(h);
      s = send(s, h, { type: "relayPass" });
      expect(s.game!.relay!.holder[0]).not.toBe(h[0]);
    }
    expect(new Set(seen).size).toBe(4);
    const loser = s.game!.relay!.holder[0];
    now = s.game!.relay!.explodesAt + 1;
    s = send(s, "a1", { type: "roundTimeUp" });
    expect(result(s).losers).toEqual(["a1", "a2", "a3", "b1"].filter((id) => id[0] === loser));
    expect(result(s).winners).toEqual(["a1", "a2", "a3", "b1"].filter((id) => id[0] !== loser));
  });
});

describe("だいたい当てクイズのチーム戦", () => {
  it("1人の入力がチームの答えになり、相手にはまだ見えず、近いチームだけ1点", () => {
    let s = start(["a1", "a2", "b1", "b2"], { game: "approx", config: { questions: 3, mode: "team" } });
    const { answer } = s.game!.approx!.items[0];
    s = send(s, "a1", { type: "approxAnswer", value: answer + 50 });
    s = send(s, "a2", { type: "approxAnswer", value: answer + 1 }); // changed by a teammate
    expect(s.game!.approx!.revealed).toBe(false);
    expect(publicView(s, "a1").game!.approx!.answers).toEqual({ A: answer + 1 });
    expect(publicView(s, "b1").game!.approx!.answers).toEqual({});
    expect(publicView(s, "b1").game!.approx!.decided).toEqual(["A"]);
    s = send(s, "b2", { type: "approxAnswer", value: answer + 9 });
    expect(s.game!.approx!.revealed).toBe(true);
    expect(s.game!.approx!.scores).toEqual({ A: 1, B: 0 });
    for (let q = 1; q < 3; q++) {
      s = send(s, "a1", { type: "approxNext" });
      expect(s.game!.approx!.answers).toEqual({});
      s = send(s, "b1", { type: "approxAnswer", value: 5 });
      s = send(s, "a1", { type: "approxAnswer", value: 5 }); // the same: nobody scores
    }
    s = send(s, "a1", { type: "approxNext" });
    expect(result(s)).toEqual({ winners: ["a1", "a2"], losers: ["b1", "b2"] });
  });

  it("締め切ると、答えていないチームには点が入らない", () => {
    let s = start(["a1", "b1"], { game: "approx", config: { questions: 3, mode: "team" } });
    s = send(s, "b1", { type: "approxAnswer", value: 1 });
    s = send(s, "b1", { type: "closeRound" });
    expect(s.game!.approx!.scores).toEqual({ A: 0, B: 1 });
  });
});

describe("傾けバランスのチーム戦", () => {
  const begin = () => {
    const s = send(start(["a1", "a2", "b1", "b2"], { game: "tilt", config: team }), "a1", { type: "tiltGo" });
    now = s.game!.tilt!.startAt + 5_000;
    expect(tiltRadius(5_000)).toBe(1);
    return s;
  };
  it("片方のチームが全員落ちるまで続く", () => {
    let s = begin();
    s = send(s, "a1", { type: "tiltFall" });
    s = send(s, "b1", { type: "tiltFall" });
    expect(s.phase).toBe("playing");
    s = send(s, "b2", { type: "tiltFall" });
    expect(result(s)).toEqual({ winners: ["a1", "a2"], losers: ["b1", "b2"] });
  });
  it("時間切れは残った人数で決まり、同じなら引き分け", () => {
    let s = send(begin(), "a1", { type: "tiltFall" });
    const tie = send(s, "b1", { type: "tiltFall" });
    now = s.game!.tilt!.endsAt;
    s = send(s, "a1", { type: "roundTimeUp" });
    expect(result(s).winners).toEqual(["b1", "b2"]);
    expect(result(send(tie, "a1", { type: "roundTimeUp" }))).toEqual({ winners: [], losers: [] });
  });
});

describe("数字タッチのチーム戦", () => {
  const ids = ["a1", "a2", "a3", "b1", "b2"];
  const begin = () => {
    const s = start(ids, { game: "numtouch", config: team });
    now = s.game!.numtouch!.startAt;
    return s;
  };
  const side = (s: RoomState, t: Team) => s.game!.numtouch!.teams!.find((x) => x.team === t)!;
  const holder = (s: RoomState, t: Team) => side(s, t).members.find((id) => side(s, t).hands[id].includes(side(s, t).next))!;

  it("各チームに1〜20が1つずつ配られ、先に全部押したチームの勝ち", () => {
    let s = begin();
    for (const t of ["A", "B"] as Team[]) expect(Object.values(side(s, t).hands).flat().sort((x, y) => x - y)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    for (let k = 1; k <= 20; k++) {
      expect(s.phase).toBe("playing");
      now += 500;
      s = send(s, holder(s, "B"), { type: "numtouchTap", value: k });
    }
    expect(result(s)).toEqual({ winners: ["b1", "b2"], losers: ["a1", "a2", "a3"] });
  });

  it("間違えるとチーム全員が1秒押せず、相手には影響しない", () => {
    let s = begin();
    const h = holder(s, "A");
    const wrong = side(s, "A").hands[h].find((k) => k !== 1)!;
    s = send(s, h, { type: "numtouchTap", value: wrong });
    s = send(s, h, { type: "numtouchTap", value: 1 });
    expect(side(s, "A")).toMatchObject({ next: 1, misses: 1 });
    s = send(s, holder(s, "B"), { type: "numtouchTap", value: 1 });
    expect(side(s, "B").next).toBe(2);
    now += 1_000;
    s = send(s, h, { type: "numtouchTap", value: 1 });
    expect(side(s, "A").next).toBe(2);
  });

  it("人の数字は押せず、時間切れは進んだチームの勝ち", () => {
    let s = begin();
    const h = holder(s, "A");
    s = send(s, side(s, "A").members.find((id) => id !== h)!, { type: "numtouchTap", value: 1 });
    expect(side(s, "A")).toMatchObject({ next: 1, misses: 0 });
    s = send(s, h, { type: "numtouchTap", value: 1 });
    now = s.game!.numtouch!.endsAt;
    s = send(s, "b1", { type: "roundTimeUp" });
    expect(result(s).winners).toEqual(["a1", "a2", "a3"]);
  });

  it("接続が切れた人の残りの数字は、チームの仲間に移る", () => {
    let s = begin();
    const h = holder(s, "A");
    s.players.find((p) => p.id === h)!.connected = false;
    s = send(s, "b1", { type: "skipOffline" });
    expect(side(s, "A").hands[h]).toEqual([]);
    expect(holder(s, "A")).not.toBe(h);
    expect(Object.values(side(s, "A").hands).flat()).toHaveLength(20);
  });

  it("各チーム2人以上必要", () => {
    expect(() => start(["a1", "b1", "b2"], { game: "numtouch", config: team })).toThrow("各チーム2人以上");
  });
});
