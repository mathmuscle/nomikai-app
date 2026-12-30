import { describe, expect, it } from "vitest";
import { applyPaint, judgePaint, PAINT_CELLS, PAINT_LATE_MS, paintAround, paintCells, paintOver, paintPause, paintScores, startPaint, tapPaint } from "./paint";
import { applyMessage, newRoom } from "./room";
import { allReady } from "./testing";
import type { ClientMessage, PaintChange, PaintState, RoomState } from "./types";

const T0 = 1_000_000;
const zero = () => 0;
/** A game whose teams are the ones given. Bombs are taken away unless asked for. */
function game(sides: Record<string, number>, bombs: PaintState["bombs"] = []): PaintState {
  const p = startPaint({ teams: Math.max(...Object.values(sides)) + 1 }, Object.keys(sides), T0, zero);
  return { ...p, sides, bombs };
}
const at = (p: PaintState, ms: number) => p.startAt + ms;

describe("チーム分けと盤", () => {
  it.each([[2, 2], [5, 2], [7, 3], [12, 4], [2, 4]])("%i人・%iチームは、人数の差が1人まで", (n, teams) => {
    const p = startPaint({ teams }, Array.from({ length: n }, (_, i) => `p${i}`), T0, Math.random);
    const sizes = Array.from({ length: p.teams }, (_, t) => Object.values(p.sides).filter((s) => s === t).length);
    expect(Math.min(...sizes)).toBeGreaterThan(0);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
  });

  it.each([2, 8, 12])("爆弾は必ず9マス塗れる所に、時間内に出る（%i人）", (n) => {
    const p = startPaint({ teams: 2 }, Array.from({ length: n }, (_, i) => `p${i}`), T0, Math.random);
    expect(p.bombs.length).toBeGreaterThan(5);
    expect(new Set(p.bombs.map((b) => b.cell)).size).toBe(p.bombs.length);
    for (const b of p.bombs) {
      expect(paintAround(b.cell)).toHaveLength(9);
      expect(b.at).toBeGreaterThan(p.startAt);
      expect(b.at).toBeLessThan(p.endsAt);
    }
  });

  it("人数が少ないチームは、合計で同じ数だけ塗れる", () => {
    const p = game({ a: 0, b: 0, c: 0, d: 1, e: 1 });
    expect(3 / paintPause(p, "a")).toBeCloseTo(2 / paintPause(p, "d"), 4);
  });
});

describe("塗る", () => {
  it("塗り返せる。続けて塗るには間が必要", () => {
    const p = game({ a: 0, b: 1 });
    expect(tapPaint(p, "a", 5, at(p, 100), at(p, 100))).not.toBeNull();
    expect(tapPaint(p, "a", 6, at(p, 200), at(p, 200))).toBeNull();
    expect(tapPaint(p, "b", 5, at(p, 300), at(p, 300))).not.toBeNull();
    expect(p.owner[5]).toBe(1);
    expect(p.owner[6]).toBe(-1);
    expect(tapPaint(p, "a", 6, at(p, 350), at(p, 350))).not.toBeNull();
  });

  it("始まる前・終わったあと・見学の人・盤の外は塗れない", () => {
    const p = game({ a: 0, b: 1 });
    expect(tapPaint(p, "a", 5, at(p, -1), at(p, 0))).toBeNull();
    expect(tapPaint(p, "a", 5, p.endsAt, p.endsAt)).toBeNull();
    expect(tapPaint(p, "watcher", 5, at(p, 100), at(p, 100))).toBeNull();
    for (const cell of [-1, PAINT_CELLS, 1.5, NaN, "3" as unknown as number]) expect(tapPaint(p, "a", cell, at(p, 100), at(p, 100))).toBeNull();
  });

  it("爆弾はまわりの9マス。先に取ったチームだけ", () => {
    const p = game({ a: 0, b: 1 }, [{ cell: 9, at: T0 + 6_000, by: null }]);
    expect(tapPaint(p, "a", 9, T0 + 5_500, T0 + 5_500)!.cells).toEqual([9]); // not there yet
    expect(tapPaint(p, "a", 9, T0 + 6_000, T0 + 6_000)!.cells).toEqual([0, 1, 2, 8, 9, 10, 16, 17, 18]);
    expect(tapPaint(p, "b", 9, T0 + 6_100, T0 + 6_100)!.cells).toEqual([9]);
    expect(paintCells(p)).toEqual([8, 1]);
  });

  it("20秒の時点の陣地が1点ずつ、終わりの陣地が2点ずつ", () => {
    const p = game({ a: 0, b: 1 });
    tapPaint(p, "a", 0, at(p, 0), at(p, 0));
    tapPaint(p, "a", 1, at(p, 1_000), at(p, 1_000));
    tapPaint(p, "b", 0, p.doubleAt, p.doubleAt);
    expect(paintCells(p, p.half.owner)).toEqual([2, 0]);
    expect(paintScores(p)).toEqual([4, 2]);
    // Tapped before half time and arriving after it: it still counts for the first half.
    tapPaint(p, "a", 2, p.doubleAt - 10, p.doubleAt + 400);
    expect(paintCells(p, p.half.owner)).toEqual([3, 0]);
    expect(paintScores(p)).toEqual([7, 2]);
  });
});

describe("通信の遅れ", () => {
  it("同じマスは、届いた順ではなくタップした順で決まる", () => {
    const p = game({ slow: 0, fast: 1 });
    // fast taps first and arrives first; slow taps 50 ms later and arrives 400 ms late.
    tapPaint(p, "fast", 5, at(p, 1_000), at(p, 1_020));
    tapPaint(p, "slow", 5, at(p, 1_050), at(p, 1_450));
    expect(p.owner[5]).toBe(0);
    // slow taps first, but fast's later tap arrives before it.
    tapPaint(p, "fast", 6, at(p, 2_050), at(p, 2_070));
    tapPaint(p, "slow", 6, at(p, 2_000), at(p, 2_400));
    expect(p.owner[6]).toBe(1);
  });

  it("時間内のタップは、終わったあとに届いても数える。古すぎる時刻や未来の時刻は直す", () => {
    const p = game({ a: 0, b: 1 });
    expect(tapPaint(p, "a", 5, p.endsAt - 1, p.endsAt + 500)).not.toBeNull();
    expect(paintOver(p, p.endsAt + 500)).toBe(false);
    expect(paintOver(p, p.endsAt + PAINT_LATE_MS)).toBe(true);
    expect(tapPaint(p, "b", 6, 0, at(p, 5_000))!.at).toBe(at(p, 5_000) - PAINT_LATE_MS);
    expect(tapPaint(p, "b", 7, Infinity, at(p, 9_000))!.at).toBe(at(p, 9_000));
    expect(tapPaint(p, "b", 7, at(p, 99_000), at(p, 12_000))!.at).toBe(at(p, 12_000));
  });

  it("変化を二重に、順番を変えて受け取っても、同じ盤になる", () => {
    const p = startPaint({ teams: 3 }, ["a", "b", "c"], T0, Math.random);
    const phone = structuredClone(p);
    const changes: PaintChange[] = [];
    for (let t = p.startAt; t < p.endsAt; t += 97) {
      const id = ["a", "b", "c"][Math.floor(Math.random() * 3)];
      const c = tapPaint(p, id, Math.floor(Math.random() * PAINT_CELLS), t, t);
      if (c) changes.push(c);
    }
    for (const c of [...changes].reverse()) applyPaint(phone, c);
    for (const c of changes) applyPaint(phone, c);
    expect(phone.owner).toEqual(p.owner);
    expect(phone.when).toEqual(p.when);
    expect(phone.half).toEqual(p.half);
    expect(phone.bombs).toEqual(p.bombs);
  });

  it("実力が同じなら、回線が遅いチームも不利にならない", () => {
    // Everybody taps random cells at the same pace; team 1's taps take 250–600 ms to arrive, team 0's 20–80 ms.
    let slow = 0;
    let total = 0;
    for (let n = 0; n < 200; n++) {
      const p = startPaint({ teams: 2 }, ["a", "b", "c", "d"], T0, Math.random);
      const taps = Object.keys(p.sides).flatMap((id) => {
        const list: { id: string; cell: number; at: number; arrives: number }[] = [];
        let arrived = 0; // one connection delivers in order
        for (let t = p.startAt + Math.random() * 300; t < p.endsAt; t += 300 + Math.random() * 200) {
          arrived = Math.max(arrived, t + (p.sides[id] === 1 ? 250 + Math.random() * 350 : 20 + Math.random() * 60));
          list.push({ id, cell: Math.floor(Math.random() * PAINT_CELLS), at: t, arrives: arrived });
        }
        return list;
      });
      for (const t of taps.sort((x, y) => x.arrives - y.arrives)) tapPaint(p, t.id, t.cell, t.at, t.arrives);
      const [fast, late] = paintScores(p);
      slow += late;
      total += fast + late;
    }
    expect(slow / total).toBeGreaterThan(0.47);
    expect(slow / total).toBeLessThan(0.53);
  });
});

describe("勝ち負け", () => {
  it("3チームなら、真ん中は勝ちでも負けでもない。全部同じなら引き分け", () => {
    const p = game({ a: 0, b: 1, c: 2, d: 0 });
    expect(judgePaint(p, ["a", "b", "c", "d"])).toEqual({ winners: [], losers: [] });
    p.owner.fill(0, 0, 10).fill(1, 10, 15).fill(2, 15, 17);
    expect(judgePaint(p, ["a", "b", "c", "d"])).toEqual({ winners: ["a", "d"], losers: ["c"] });
  });

  it("部屋で始めてから結果まで", () => {
    let now = T0;
    const ctx = () => ({ now, rand: Math.random });
    let s: RoomState = newRoom("ABCD", now);
    const send = (id: string, m: ClientMessage) => (s = applyMessage(s, id, m, ctx()));
    for (const id of ["a", "b", "c"]) send(id, { type: "join", playerId: id, name: id });
    send("a", { type: "openEntry", sameGame: false });
    for (const id of ["a", "b", "c"]) send(id, { type: "entry", choice: "join" });
    send("a", { type: "toSelect" });
    send("a", { type: "selectGame", game: "paint", config: { teams: 9 } }); // not a choice: 2 teams
    s = allReady(s, ctx());
    const p = () => s.game!.paint!;
    expect(p().teams).toBe(2);
    now = p().startAt + 10;
    send("a", { type: "paintTap", cell: 0, t: now });
    now = p().endsAt;
    send("b", { type: "roundTimeUp" });
    expect(s.phase).toBe("playing");
    now += PAINT_LATE_MS;
    send("b", { type: "roundTimeUp" });
    expect(s.phase).toBe("result");
    expect(s.game!.result!.winners).toContain("a");
  });
});
