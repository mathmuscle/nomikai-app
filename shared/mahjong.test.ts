import { describe, expect, it } from "vitest";
import {
  canClaim,
  canWin,
  CLAIM_MS,
  claimMahjong,
  discardMahjong,
  KINDS,
  mahjongConfig,
  mahjongScores,
  nextMahjong,
  roundsOf,
  scoreWin,
  shareHands,
  startMahjong,
  tickMahjong,
  viewMahjong,
  waitsOf,
  winOnDraw,
} from "./mahjong";
import { applyMessage, newRoom, publicView, type Context } from "./room";
import { stalledBy } from "./offline";
import { stepOf } from "./step";
import { allReady } from "./testing";
import type { MahjongState, RoomState, SentMessage } from "./types";

const t = (s: string) => s.split(" ");
const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const names = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);

/** Hands as given, with p0 about to throw away from `tiles + drawn`. */
function set(hands: string[], drawn: string, config = {}): MahjongState {
  const m = startMahjong(mahjongConfig({ riichi: true, ...config }), names(hands.length), 0, seeded(5));
  hands.forEach((h, i) => (m.hands[i].tiles = t(h)));
  m.drawn = drawn;
  m.lucky = "g9";
  return m;
}
const JUNK = "r1 r4 b7 g2 g5";

describe("上がりの形", () => {
  it.each([
    ["r3 r4 r5 b7 b7 b7", true],
    ["r3 r4 r5 r5 r6 r7", true],
    ["r3 r3 r4 r4 r5 r5", true],
    ["r3 r3 r3 r3 r4 r5", true],
    ["r8 r9 r1 b7 b7 b7", false], // 9 と 1 はつながらない
    ["r3 b4 g5 b7 b7 b7", false], // 色がちがう続き番号
    ["r3 b3 g3 b7 b7 b7", false], // 色がちがう同じ数字
    ["r3 r4 r5 b7 b7", false],
  ])("%s → %s", (tiles, win) => expect(canWin(t(tiles))).toBe(win));

  it("待ちの牌が全部わかる。4枚とも持っている牌は待ちにならない", () => {
    expect(waitsOf(t("r3 r4 r5 b4 b5"))).toEqual(["b3", "b6"]);
    expect(waitsOf(t("r3 r4 r5 b7 b7"))).toEqual(["b7"]);
    expect(waitsOf(t("r3 r3 r3 r4 r5"))).toEqual(["r3", "r6"]);
    expect(waitsOf(t("r3 r3 r3 r3 r4"))).not.toContain("r3");
    expect(waitsOf(t(JUNK))).toEqual([]);
  });
});

describe("点数", () => {
  const score = (tiles: string, riichi = false, lucky = "g9") => {
    const w = scoreWin(t(tiles), riichi, lucky);
    return [w.points, w.bonuses.map((b) => b.name)];
  };
  it("ボーナス", () => {
    expect(score("r3 r4 r5 b7 b7 b7")).toEqual([10, []]);
    expect(score("r3 r4 r5 b7 b7 b7", true)).toEqual([20, ["リーチ"]]);
    expect(score("r3 r4 r5 b7 b7 b7", false, "b7")).toEqual([40, ["ラッキー牌"]]);
    expect(score("r3 r4 r5 b3 b4 b5")).toEqual([30, ["色ちがい"]]);
    expect(score("r3 r4 r5 r7 r8 r9")).toEqual([40, ["一色"]]);
    expect(score("r3 r3 r3 b7 b7 b7")).toEqual([60, ["ゾロゾロ"]]);
  });
  it("同じ色の同じ並び2組は、色ちがいではなく一色", () => expect(score("r3 r3 r4 r4 r5 r5")).toEqual([40, ["一色"]]));
});

describe("進行", () => {
  it("自分で引いて上がると、ほかの全員から。親は1.5倍", () => {
    const m = set(["r3 r4 r5 b7 b7", JUNK, JUNK], "b7");
    expect(winOnDraw(m)).toBe(true);
    expect(m.hands.map((h) => h.score)).toEqual([30, -15, -15]);
  });

  it("人の捨て牌で上がると、捨てた人が全員分を1人で払う", () => {
    const m = set([JUNK, "r3 r4 r5 b7 b7", JUNK], "b7");
    expect(discardMahjong(m, "b7", false, 0)).toBe(true);
    expect([m.stage, m.claims]).toEqual(["claim", { 1: null }]);
    claimMahjong(m, 1, true, 0);
    expect(m.hands.map((h) => h.score)).toEqual([-20, 20, 0]);
  });

  it("2人同時に上がれる。全員の返事を待つ", () => {
    const m = set([JUNK, "r3 r4 r5 b7 b7", "g3 g4 g5 b7 b7"], "b7");
    discardMahjong(m, "b7", false, 0);
    claimMahjong(m, 1, true, 0);
    expect(m.stage).toBe("claim");
    claimMahjong(m, 2, true, 0);
    expect(m.hands.map((h) => h.score)).toEqual([-40, 20, 20]);
  });

  it("見送ると次の人の番。返事がなければ時間で上がりになる", () => {
    const m = set([JUNK, "r3 r4 r5 b7 b7", JUNK], "b7");
    discardMahjong(m, "b7", false, 0);
    const late = structuredClone(m);
    claimMahjong(m, 1, false, 0);
    expect([m.stage, m.turn]).toEqual(["turn", 1]);
    tickMahjong(late, CLAIM_MS - 1);
    expect(late.stage).toBe("claim");
    tickMahjong(late, CLAIM_MS);
    expect(late.end!.wins[0].hand).toBe(1);
  });

  it("自分が捨てた牌では人から上がれない（ルールを外せば上がれる）", () => {
    for (const safe of [true, false]) {
      const m = set([JUNK, "r3 r4 r5 b7 b7", JUNK], "b7", { safe });
      m.hands[1].discards = [{ tile: "b7" }];
      expect(canClaim(m, 1, "b7")).toBe(!safe);
    }
  });

  it("リーチは、あと1枚になるときだけ。そのあとは引いた牌しか捨てられない", () => {
    const m = set(["r3 r4 r5 b7 b7", JUNK], "g1");
    expect(discardMahjong(m, "r3", true, 0)).toBe(false);
    expect(discardMahjong(m, "g1", true, 0)).toBe(true);
    expect(m.hands[0].riichi).toBe(true);
    Object.assign(m, { turn: 0, stage: "turn", drawn: "g2" });
    expect(discardMahjong(m, "r3", false, 0)).toBe(false);
    const none = set(["r3 r4 r5 b7 b7", JUNK], "g1", { riichi: false });
    expect(discardMahjong(none, "g1", true, 0)).toBe(false);
  });

  it("リーチ棒は10点。次に上がった人がまとめてもらい、引き分けなら次の回に残る", () => {
    const m = set(["r3 r4 r5 b7 b7", JUNK, JUNK], "g1");
    discardMahjong(m, "g1", true, 0);
    expect([m.sticks, m.hands[0].score]).toEqual([1, -10]);
    m.wall = [];
    discardMahjong(m, m.drawn!, false, 0);
    expect(m.end).toEqual({ wins: [], from: null, delta: [-10, 0, 0] });
    nextMahjong(m, 0, seeded(3));
    expect([m.sticks, m.hands[0].paid]).toEqual([1, false]);
    m.hands[1].tiles = t("r3 r4 r5 b7 b7");
    Object.assign(m, { turn: 1, stage: "turn", drawn: "b7", lucky: "g9" });
    winOnDraw(m);
    // 親の15点×2人分と、棒の10点
    expect([m.sticks, m.end!.wins[0].sticks, m.end!.delta]).toEqual([0, 10, [-15, 40, -15]]);
    expect(m.hands.map((h) => h.score)).toEqual([-25, 40, -15]);
  });

  it("リーチした牌で上がられたら、棒は出さない。2人上がりの棒は、捨てた人の次に近い人へ", () => {
    const m = set(["r3 r4 r5 g7 g7", "r3 r4 r5 b7 b7", "g3 g4 g5 b7 b7"], "b7");
    m.sticks = 2;
    discardMahjong(m, "b7", true, 0);
    claimMahjong(m, 2, true, 0);
    claimMahjong(m, 1, true, 0);
    expect(m.hands[0]).toMatchObject({ paid: false, score: -40 });
    expect(m.end!.wins.map((w) => [w.hand, w.sticks])).toEqual([[1, 20], [2, 0]]);
  });

  it("リーチした人の番は、見せてから自動で捨てる", () => {
    const m = set([JUNK, "r3 r4 r5 b7 b7"], "g1");
    m.hands[1].riichi = true;
    m.wall[0] = "g1";
    discardMahjong(m, "g1", false, 0);
    expect([m.stage, m.turn]).toEqual(["auto", 1]);
    tickMahjong(m, m.endsAt);
    expect(m.hands[1].discards).toEqual([{ tile: "g1" }]);
  });

  it("時間切れは引いた牌を捨てる。上がれるときは上がる", () => {
    const m = set([JUNK, JUNK], "g9");
    tickMahjong(m, m.endsAt);
    expect(m.hands[0].discards).toEqual([{ tile: "g9" }]);
    const win = set(["r3 r4 r5 b7 b7", JUNK], "b7");
    tickMahjong(win, win.endsAt);
    expect(win.end!.wins).toHaveLength(1);
  });

  it("牌がなくなったら引き分けで、点は動かない", () => {
    const m = set([JUNK, JUNK], "g9");
    m.wall = [];
    discardMahjong(m, "g9", false, 0);
    expect(m.end).toEqual({ wins: [], from: null, delta: [0, 0] });
  });

  it("親は1回ごとに交代し、全員が同じ回数やる。1回だけなら1.5倍はない", () => {
    for (const [laps, rounds] of [[0, 1], [1, 4], [2, 8]]) {
      const m = startMahjong(mahjongConfig({ laps: laps as 0 | 1 | 2 }), names(4), 0, seeded(3));
      const first = [m.turn];
      while (nextMahjong(m, 0, seeded(9))) first.push(m.turn);
      expect(roundsOf(m)).toBe(rounds);
      expect(first).toEqual(Array.from({ length: rounds }, (_, i) => i % 4));
    }
    const once = set(["r3 r4 r5 b7 b7", JUNK], "b7", { laps: 0 });
    winOnDraw(once);
    expect(once.hands[0].score).toBe(10);
  });
});

describe("組分け", () => {
  it.each([[2, "1,1"], [5, "1,1,1,1,1"], [6, "2,2,2"], [7, "3,2,2"], [8, "2,2,2,2"], [9, "3,2,2,2"], [10, "2,2,2,2,2"], [11, "3,2,2,2,2"], [12, "3,3,2,2,2"]])("%i人 → %s", (n, sizes) => {
    const hands = shareHands(names(n as number));
    expect(hands.map((h) => h.length).join()).toBe(sizes);
    expect(hands.flat()).toEqual(names(n as number));
  });
});

describe("見えるもの", () => {
  it("ほかの人の手牌・引いた牌・山・上がれるかどうかは見えない。組の人は同じものが見える", () => {
    const m = startMahjong(mahjongConfig({}), names(6), 0, seeded(5));
    for (const id of ["p0", "p1"]) {
      const v = viewMahjong(m, id);
      expect(v.hands[0].tiles).toEqual(m.hands[0].tiles);
      expect(v.drawn).toBe(m.drawn);
    }
    for (const id of ["p2", "watcher", null]) {
      const v = viewMahjong(m, id);
      expect(v.hands[0].tiles.join("")).toBe("");
      expect(v.drawn).toBe("");
      expect(v.wall.join("")).toBe("");
    }
    m.stage = "claim";
    m.claims = { 1: null };
    expect(viewMahjong(m, "p0").claims).toEqual({});
    expect(viewMahjong(m, "p2").claims).toEqual({ 1: null });
  });
});

describe("部屋で通して遊ぶ", () => {
  let now = 1_000_000;
  function room(n: number, seed: number, config: object = { riichi: true }) {
    const rand = seeded(seed);
    const ctx = (): Context => ({ now, rand });
    const send = (s: RoomState, id: string, m: SentMessage) => applyMessage(s, id, m, ctx());
    let s = newRoom("ABCD", 0);
    for (const id of names(n)) s = send(s, id, { type: "join", playerId: id, name: id });
    s = send(s, "p0", { type: "openSelect" });
    s = allReady(send(s, "p0", { type: "selectGame", game: "mahjong", config } as SentMessage), ctx());
    return { s, send, rand };
  }

  it.each([2, 3, 4, 5, 6, 7, 9, 12])("%i人で最後まで進み、点とリーチ棒の合計はいつも0", (n) => {
    const r = room(n, n + 40);
    const { send, rand } = r;
    let s = r.s;
    for (let i = 0; i < 5000 && s.phase === "playing"; i++) {
      const m = s.game!.mahjong!;
      const before = stepOf(s);
      expect(m.hands.reduce((sum, h) => sum + h.score, m.sticks * 10)).toBe(0);
      if (m.stage === "end") s = send(s, "p0", { type: "mahjongNext", at: stepOf(s) });
      else if (m.stage === "turn") {
        const h = m.hands[m.turn];
        const by = h.members[Math.floor(rand() * h.members.length)];
        const v = publicView(s, by).game!.mahjong!;
        const all = [...v.hands[m.turn].tiles, v.drawn!];
        if (canWin(all)) s = send(s, by, { type: "mahjongWin", seq: v.seq });
        else {
          // Keeps tiles near each other, so that hands do get finished.
          const near = (x: string) => all.filter((y) => y[0] === x[0] && Math.abs(Number(y[1]) - Number(x[1])) <= 2).length;
          const tile = h.riichi ? v.drawn! : ([...all].find((_, k) => waitsOf(all.filter((_, j) => j !== k)).length > 0) ?? [...all].sort((a, b) => near(a) - near(b))[0]);
          const ready = !h.riichi && waitsOf(all.filter((_, j) => j !== all.indexOf(tile))).length > 0;
          s = send(s, by, { type: "mahjongDiscard", seq: v.seq, tile, riichi: ready });
        }
      } else {
        now = m.endsAt;
        s = send(s, "p0", { type: "roundTimeUp" });
      }
      expect(stepOf(s)).not.toBe(before);
    }
    expect(s.phase).toBe("result");
    const { winners, losers } = s.game!.result!;
    const scores = mahjongScores(s.game!.mahjong!);
    expect(Object.keys(scores).sort()).toEqual(names(n).sort());
    if (winners.length) expect(scores[winners[0]]).toBeGreaterThan(scores[losers[0]]);
  });

  it("前の画面で押した操作や、組の人と同時の操作は無視される", () => {
    const { s, send } = room(6, 11);
    const m = s.game!.mahjong!;
    const [a, b] = m.hands[0].members;
    const after = send(s, a, { type: "mahjongDiscard", seq: m.seq, tile: m.drawn!, riichi: false });
    const twice = send(after, b, { type: "mahjongDiscard", seq: m.seq, tile: m.hands[0].tiles[0], riichi: false });
    expect(twice.game!.mahjong).toEqual(after.game!.mahjong);
    expect(() => send(s, m.hands[1].members[0], { type: "mahjongDiscard", seq: m.seq, tile: KINDS[0], riichi: false })).toThrow("あなたの番");
  });

  it("接続が切れた人の番は待たずに進める。組の1人でも残っていれば待つ", () => {
    const { s, send } = room(6, 12);
    const [a, b] = s.game!.mahjong!.hands[0].members;
    const gone = (...ids: string[]): RoomState => ({ ...s, players: s.players.map((p) => ({ ...p, connected: !ids.includes(p.id) })) });
    expect(stalledBy(gone(a))).toEqual([]);
    expect(stalledBy(gone(a, b)).sort()).toEqual([a, b].sort());
    const other = s.game!.mahjong!.hands[1].members[0];
    expect(send(gone(a, b), other, { type: "skipOffline" }).game!.mahjong!.turn).toBe(1);
  });
});
