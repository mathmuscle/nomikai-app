// 13〜30人: only some games take that many, and big rounds stay short and readable.
import { describe, expect, it } from "vitest";
import { applyMessage, BIG_GROUP_PENALTIES, newRoom, publicView } from "./room";
import { CHAIRS_MAX, seatedPeople } from "./seats";
import { allReady } from "./testing";
import type { ClientMessage, GameSpec, Hand, RoomState } from "./types";

let seed = 1;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const ctx = { now: 1000, rand };
const send = (s: RoomState, id: string, msg: ClientMessage) => applyMessage(s, id, msg, ctx);
const people = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);

function select(n: number): RoomState {
  let s = newRoom("ABCD", 0);
  for (const id of people(n)) s = send(s, id, { type: "join", playerId: id, name: id });
  s = send(s, "p0", { type: "openEntry", sameGame: false });
  return send(s, "p0", { type: "toSelect" });
}
const start = (n: number, spec: GameSpec) => allReady(send(select(n), "p0", { type: "selectGame", ...spec }), ctx);
const oyaGame = (n: number, rule: "win" | "lose") => start(n, { game: "janken", config: { rule, oya: true } });
/** The 親 shows rock; the others show what `pick` says. */
function round(s: RoomState, pick: (i: number) => Hand): RoomState {
  const j = s.game!.janken!;
  s = send(s, j.oya!, { type: "jankenHand", hand: "rock" });
  j.alive.forEach((id, i) => (s = send(s, id, { type: "jankenHand", hand: pick(i) })));
  return s;
}

describe("大人数の部屋", () => {
  it("13人以上で遊べるのは大人数向けのゲームだけ", () => {
    const s = select(13);
    expect(() => send(s, "p0", { type: "selectGame", game: "stealth", config: {} })).toThrow("12人まで");
    expect(send(s, "p0", { type: "selectGame", game: "maru", config: {} }).phase).toBe("ready");
    expect(send(s, "p0", { type: "selectGame", game: "mash", config: { seconds: 10, mode: "solo" } }).phase).toBe("ready");
  });

  it("見学する人を決めて12人以下になれば、ほかのゲームも遊べる", () => {
    let s = select(13);
    s = send(s, "p0", { type: "openEntry", sameGame: false });
    s = send(s, "p12", { type: "entry", choice: "watch" });
    s = send(s, "p0", { type: "toSelect" });
    expect(send(s, "p0", { type: "selectGame", game: "stealth", config: {} }).phase).toBe("ready");
  });

  it("席に着けるのは16人までで、あふれた人は席なしになる", () => {
    let s = newRoom("ABCD", 0);
    for (const id of people(16)) s = send(s, id, { type: "join", playerId: id, name: id });
    s = send(s, "p0", { type: "openSeating" });
    s = send(s, "late", { type: "join", playerId: "late", name: "late" });
    expect(seatedPeople(s.seats!)).toHaveLength(CHAIRS_MAX);
    expect(s.seats!.away).toEqual(["late"]);
    expect(() => send(s, "p0", { type: "seatAway", playerId: "late", away: false })).toThrow("16人まで");
    s = send(s, "p0", { type: "seatAway", playerId: "p3", away: true });
    s = send(s, "p0", { type: "seatAway", playerId: "late", away: false });
    expect(seatedPeople(s.seats!)).toContain("late");
    expect(s.seats!.away).toEqual(["p3"]);
  });

  it("30人で席替えを開いても、席は16人分", () => {
    let s = newRoom("ABCD", 0);
    for (const id of people(30)) s = send(s, id, { type: "join", playerId: id, name: id });
    s = send(s, "p0", { type: "openSeating" });
    expect(s.seats!.at).toHaveLength(CHAIRS_MAX);
    expect(s.seats!.away).toHaveLength(14);
  });

  it("負けた人が多くても、罰ゲームは3人まで。12人以下なら全員", () => {
    for (const [n, count] of [[30, BIG_GROUP_PENALTIES], [12, 10]] as const) {
      let s = start(n, { game: "maru", config: {} });
      const right = s.game!.maru!.items[0].a;
      s = send(s, "p0", { type: "maruAnswer", value: right });
      s = send(s, "p1", { type: "maruAnswer", value: right });
      s.game!.maru!.endsAt = 0;
      s = send(s, "p0", { type: "roundTimeUp" });
      s = send(s, "p0", { type: "closeRound" });
      if (n > 12) s = send(s, "p0", { type: "drawMethod", method: "roulette" });
      const r = s.game!.result!;
      expect(r.losers).toHaveLength(n - 2);
      expect(r.penalties).toHaveLength(count);
      expect(r.penalties.every((p) => r.losers.includes(p.playerId))).toBe(true);
    }
  });
});

describe("罰ゲームをする人数", () => {
  it.each([[0, 4], [1, 1], [2, 2], [3, 3]])("%i を選ぶと、負けた4人のうち%i人", (penaltyCount, count) => {
    let s = start(5, { game: "maru", config: {} });
    s = send(s, "p0", { type: "setSettings", settings: { penaltyCount } });
    s = send(s, "p0", { type: "setSettings", settings: { penaltyCount: 9 } }); // not a choice
    s = send(s, "p0", { type: "maruAnswer", value: s.game!.maru!.items[0].a });
    s.game!.maru!.endsAt = 0;
    s = send(s, "p0", { type: "roundTimeUp" });
    s = send(s, "p0", { type: "closeRound" });
    if (penaltyCount) s = send(s, "p0", { type: "drawMethod", method: "roulette" });
    const r = s.game!.result!;
    expect(r.losers).toHaveLength(4);
    expect(r.penalties).toHaveLength(count);
    expect(r.penalties.every((p) => r.losers.includes(p.playerId))).toBe(true);
  });
});

describe("ジャンケン大会：親 対 全員", () => {
  it("勝ち残り：親に勝った人だけ残り、あいこと負けは抜ける。親は勝ち負けなし", () => {
    let s = oyaGame(30, "win");
    const { oya, alive } = s.game!.janken!;
    expect(alive).toHaveLength(29);
    expect(alive).not.toContain(oya);
    s = round(s, (i) => (i < 2 ? "paper" : i < 10 ? "rock" : "scissors"));
    expect(s.game!.janken!.alive).toEqual(alive.slice(0, 2));
    s = send(s, "p0", { type: "jankenNext" });
    s = round(s, (i) => (i === 0 ? "paper" : "rock"));
    s = send(s, "p0", { type: "jankenNext" });
    const r = s.game!.result!;
    expect(r.winners).toEqual([alive[0]]);
    expect(r.losers).toEqual(alive.slice(2));
    expect([...r.winners, ...r.losers]).not.toContain(oya);
  });

  it("負け残り：親に負けた人だけ残り、最後の1人が負け", () => {
    let s = oyaGame(4, "lose");
    const { alive } = s.game!.janken!;
    s = round(s, (i) => (["scissors", "rock", "paper"] as const)[i]);
    s = send(s, "p0", { type: "jankenNext" });
    expect(s.game!.result!.losers).toEqual([alive[0]]);
    expect(s.game!.result!.winners).toEqual(alive.slice(1));
  });

  it("誰も親に勝てなければ、同じ人でやり直し", () => {
    let s = oyaGame(5, "win");
    const { alive, oya } = s.game!.janken!;
    s = round(s, (i) => (i % 2 ? "rock" : "scissors"));
    expect(s.game!.janken!.history[0].out).toEqual([]);
    s = send(s, "p0", { type: "jankenNext" });
    expect(s.game!.janken!).toMatchObject({ alive, oya, stage: "pick", round: 2 });
  });

  it("親の手は公開まで見えず、親がまだなら待つ", () => {
    let s = oyaGame(3, "win");
    const { alive, oya } = s.game!.janken!;
    for (const id of alive) s = send(s, id, { type: "jankenHand", hand: "paper" });
    expect(s.game!.janken!.stage).toBe("pick");
    expect(publicView(s, alive[0]).game!.janken!.waiting).toEqual([oya]);
    s.game!.janken!.hands[oya!] = "rock";
    expect(publicView(s, alive[0]).game!.janken!.hands[oya!]).toBeUndefined();
  });

  it("30人でも数回で決まる", () => {
    const hands: Hand[] = ["rock", "scissors", "paper"];
    let total = 0;
    for (let t = 0; t < 30; t++) {
      let s = oyaGame(30, "win");
      while (s.phase === "playing") {
        const j = s.game!.janken!;
        for (const id of [j.oya!, ...j.alive]) s = send(s, id, { type: "jankenHand", hand: hands[Math.floor(rand() * 3)] });
        s = send(s, "p0", { type: "jankenNext" });
      }
      expect(s.game!.result!.winners).toHaveLength(1);
      total += s.game!.janken!.history.length;
    }
    expect(total / 30).toBeLessThan(7);
  });

  it("13人以上では「みんなで」を選べず、2人では「親 対 全員」を選べない", () => {
    expect(() => send(select(13), "p0", { type: "selectGame", game: "janken", config: { rule: "win" } })).toThrow("親 対 全員");
    expect(() => send(select(2), "p0", { type: "selectGame", game: "janken", config: { rule: "win", oya: true } })).toThrow("3人以上");
  });
});
