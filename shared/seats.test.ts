import { describe, expect, it } from "vitest";
import { applyMessage, newRoom } from "./room";
import { addChair, applyPreset, clockwise, moveSeat, newSeats, removeChair, seatedPeople, seatPerson, shuffleSeats, turnOrder, unseatPerson, type SeatPreset } from "./seats";
import { allReady } from "./testing";
import type { ClientMessage, GameSpec, Player, RoomState, Seats } from "./types";

const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);
const players = (n: number): Player[] => ids(n).map((id) => ({ id, name: id, team: null, connected: true, joinedAt: 0 }));
const sound = (s: Seats) => {
  if (s.shape === "table") expect(s.sides.reduce((a, b) => a + b, 0)).toBe(s.at.length);
  const people = seatedPeople(s);
  expect(new Set(people).size).toBe(people.length);
};
function seeded(seed: number) {
  return () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
}
const isRotation = (a: string[], ring: string[]) => {
  const k = ring.indexOf(a[0]);
  expect(a).toEqual([...ring.slice(k), ...ring.slice(0, k)]);
};

describe("席の配置", () => {
  it.each(["face", "square", "line", "round"] as SeatPreset[])("%s は2〜12人の全員に席がある", (preset) => {
    for (let n = 2; n <= 12; n++) {
      const s = newSeats(players(n));
      applyPreset(s, preset);
      sound(s);
      expect(s.at).toEqual(ids(n));
    }
  });

  it("四角く囲むと、4つの辺にほぼ均等に座る", () => {
    for (let n = 4; n <= 12; n++) {
      const s = newSeats(players(n));
      applyPreset(s, "square");
      expect(Math.max(...s.sides) - Math.min(...s.sides)).toBeLessThanOrEqual(1);
    }
  });

  it("接続が切れている人は、最初は席に入れない", () => {
    const p = players(3);
    p[1].connected = false;
    const s = newSeats(p);
    expect(s.at).toEqual(["p0", "p2"]);
    expect(s.away).toEqual(["p1"]);
  });

  it("いすを増やしても減らしても、座っている人は消えない", () => {
    for (let side = 0; side < 4; side++) {
      const s = newSeats(players(6));
      applyPreset(s, "square");
      expect(removeChair(s, side)).toBe(false); // no empty chair to move to
      expect(addChair(s, side)).toBe(true);
      sound(s);
      expect(removeChair(s, (side + 1) % 4)).toBe(true);
      sound(s);
      expect(seatedPeople(s).sort()).toEqual(ids(6));
    }
  });

  it("人を外すといすも減り、戻すとまた席ができる", () => {
    const s = newSeats(players(5));
    unseatPerson(s, "p2");
    sound(s);
    expect(s.at).toEqual(["p0", "p1", "p3", "p4"]);
    seatPerson(s, "p2");
    sound(s);
    expect(seatedPeople(s).sort()).toEqual(ids(5));
    expect(s.away).toEqual([]);
    for (const id of ids(5)) unseatPerson(s, id);
    for (const id of ids(5)) seatPerson(s, id);
    sound(s);
    expect(seatedPeople(s).length).toBe(5);
  });

  it("移動先に人がいれば入れ替わる", () => {
    const s = newSeats(players(4));
    moveSeat(s, "p0", 2);
    expect(s.at).toEqual(["p2", "p1", "p0", "p3"]);
  });

  it("席替えでは必ず全員が違う席になる", () => {
    for (let n = 2; n <= 12; n++)
      for (let seed = 1; seed <= 30; seed++) {
        const s = newSeats(players(n));
        if (seed % 2) addChair(s, 1);
        const before = [...s.at];
        shuffleSeats(s, 1, seeded(seed));
        sound(s);
        expect(seatedPeople(s).sort()).toEqual(ids(n).sort());
        s.at.forEach((id, i) => id && expect(id).not.toBe(before[i]));
      }
    const stuck = newSeats(players(4));
    shuffleSeats(stuck, 1, () => 0.999); // this "random" never moves anyone
    expect(stuck.at).toEqual(["p1", "p2", "p3", "p0"]);
  });
});

describe("順番", () => {
  it("空席と参加しない人を飛ばして時計回り、席のない人は最後", () => {
    const s = newSeats(players(5));
    s.at = ["p3", null, "p1", "p4", "p0", "p2"];
    expect(clockwise(s, ["p0", "p1", "p2", "p3"])).toEqual(["p3", "p1", "p0", "p2"]);
    expect(clockwise(s, ["x", "p1", "p3"])).toEqual(["p3", "p1", "x"]);
    isRotation(turnOrder(s, ["p0", "p1", "p2"], () => 0.5), ["p1", "p0", "p2"]);
  });
});

describe("部屋での席替え", () => {
  const ctx = { now: 10_000, rand: seeded(7) };
  const send = (s: RoomState, msg: ClientMessage, now = ctx.now) => applyMessage(s, "p0", msg, { ...ctx, now });
  const room = (n: number) => ids(n).reduce((s, id) => applyMessage(s, id, { type: "join", playerId: id, name: id }, ctx), newRoom("ABCD", 0));

  const games: [GameSpec, (g: NonNullable<RoomState["game"]>) => string[]][] = [
    [{ game: "bomb", config: { tiles: 16 } }, (g) => g.bomb!.order],
    [{ game: "kokon", config: { seconds: 8 } }, (g) => g.kokon!.order],
    [{ game: "gesture", config: { seconds: 60, mode: "solo" } }, (g) => g.gesture!.order],
    [{ game: "shiritori", config: { minutes: 3, mode: "solo" } }, (g) => g.shiritori!.chains[0].order],
    [{ game: "hilo", config: {} }, (g) => g.hilo!.alive],
    [{ game: "warai", config: {} }, (g) => g.warai!.order],
    [{ game: "chinchiro", config: {} }, (g) => g.chinchiro!.parents],
    [{ game: "relay", config: {} }, (g) => g.relay!.order],
    [{ game: "memory", config: {} }, (g) => g.memory!.order],
    [{ game: "stack", config: { mode: "solo" } }, (g) => g.stack!.order],
    [{ game: "sugo", config: {} }, (g) => g.sugo!.order],
    [{ game: "umigame", config: { length: "short" } }, (g) => g.umigame!.order],
    [{ game: "baba", config: {} }, (g) => g.baba!.order],
    [{ game: "nana", config: {} }, (g) => g.nana!.order],
    [{ game: "doubt", config: {} }, (g) => g.doubt!.order],
    [{ game: "traitor", config: { missions: 3 } }, (g) => g.traitor!.order],
    [{ game: "daifugo", config: {} }, (g) => g.daifugo!.order],
    [{ game: "mahjong", config: { laps: 1, riichi: true, safe: true } }, (g) => g.mahjong!.hands.flatMap((h) => h.members)],
  ];

  it.each(games.map(([spec, order]) => [spec.game, spec, order] as const))("%s は席の時計回りで回る", (_name, spec, order) => {
    let s = send(room(5), { type: "openSeating" });
    s = send(s, { type: "seatShuffle" });
    const ring = s.seats!.at as string[];
    s = send(s, { type: "openSelect" });
    s = allReady(send(s, { type: "selectGame", ...spec } as ClientMessage), ctx);
    expect(s.phase).toBe("playing");
    isRotation(order(s.game!), ring);
  });

  it("チーム戦は、チームの中で時計回り", () => {
    let s = room(6);
    for (const [i, id] of ids(6).entries()) s = applyMessage(s, id, { type: "setTeam", team: i % 2 ? "A" : "B" }, ctx);
    s = send(send(s, { type: "openSeating" }), { type: "seatShuffle" });
    const ring = s.seats!.at as string[];
    s = send(s, { type: "openSelect" });
    s = allReady(send(s, { type: "selectGame", game: "shiritori", config: { mode: "team", minutes: 3 } }), ctx);
    for (const c of s.game!.shiritori!.chains) isRotation(c.order, ring.filter((id) => c.order.includes(id)));
  });

  it("あとから来た人にも席ができ、席はゲームのあとも残る", () => {
    let s = send(room(3), { type: "openSeating" });
    s = applyMessage(s, "late", { type: "join", playerId: "late", name: "late" }, ctx);
    expect(s.seats!.at).toContain("late");
    s = send(s, { type: "openSelect" });
    expect(s.seats).toBeTruthy();
  });

  it("2人が同時に押しても席替えは1回", () => {
    const once = send(send(room(4), { type: "openSeating" }), { type: "seatShuffle" });
    expect(send(once, { type: "seatShuffle" }, ctx.now + 100).seats).toEqual(once.seats);
    expect(send(once, { type: "seatShuffle" }, ctx.now + 5000).seats).not.toEqual(once.seats);
  });

  it("席を決めずに戻ると、席は消える", () => {
    const s = send(send(room(3), { type: "openSeating" }), { type: "seatClear" });
    expect([s.phase, s.seats]).toEqual(["lobby", null]);
  });

  it("席替えの画面でないときと、ゲーム中はできない", () => {
    let s = room(3);
    expect(() => send(s, { type: "seatShuffle" })).toThrow("席替えの画面ではありません");
    s = send(s, { type: "openSelect" });
    s = allReady(send(s, { type: "selectGame", game: "bomb", config: { tiles: 16 } }), ctx);
    expect(() => send(s, { type: "openSeating" })).toThrow("ゲーム中です");
  });
});
