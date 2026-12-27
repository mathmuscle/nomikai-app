// 罰ゲームをする人数をゲームごとに選び、負けた人が多いときはルーレット・くじ引き・じゃんけんで決める。
import { describe, expect, it } from "vitest";
import { botPlan } from "./bots";
import { JANKEN_ALL_MAX, manyCanLose, SPIN_FIRST_MS, SPIN_NEXT_MS, spinRevealAt } from "./draw";
import { applyMessage, newRoom, publicView } from "./room";
import { allReady } from "./testing";
import type { ClientMessage, DrawMethod, Hand, RoomState } from "./types";

let seed = 7;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const ctx = { now: 1000, rand };
const send = (s: RoomState, id: string, msg: ClientMessage) => applyMessage(s, id, msg, ctx);

function ready(n: number, game: "maru" | "mash" = "maru", s = newRoom("ABCD", 0)): RoomState {
  for (let i = 0; i < n; i++) s = send(s, `p${i}`, { type: "join", playerId: `p${i}`, name: `p${i}` });
  s = send(s, "p0", { type: "openEntry", sameGame: false });
  s = send(s, "p0", { type: "toSelect" });
  return send(s, "p0", game === "maru" ? { type: "selectGame", game, config: {} } : { type: "selectGame", game, config: { seconds: 10, mode: "solo" } });
}
/** ○×サバイバル where only p0 is right, so all the others lose. */
function lose(s: RoomState): RoomState {
  s = send(s, "p0", { type: "maruAnswer", value: s.game!.maru!.items[0].a });
  s.game!.maru!.endsAt = 0;
  s = send(s, "p0", { type: "roundTimeUp" });
  return send(s, "p0", { type: "closeRound" });
}
const lost = (n: number, count: number) => lose(allReady(send(ready(n), "p1", { type: "penaltyCount", count }), ctx));
const drawing = (n: number, count: number, method: DrawMethod) => send(lost(n, count), "p1", { type: "drawMethod", method });
const drawOf = (s: RoomState) => s.game!.result!.draw!;
const punished = (s: RoomState) => s.game!.result!.penalties.map((p) => p.playerId).sort();
const show = (s: RoomState, hands: Record<string, Hand>) => {
  const { round } = drawOf(s).janken!;
  return Object.entries(hands).reduce((r, [id, hand]) => send(r, id, { type: "drawHand", hand, round }), s);
};

describe("ゲームごとの罰ゲームの人数", () => {
  it("選んだゲームだけに効き、待合室で選んだ人数より優先される", () => {
    let s = send(ready(5), "p0", { type: "setSettings", settings: { penaltyCount: 3 } });
    s = send(s, "p1", { type: "penaltyCount", count: 1 });
    s = send(s, "p1", { type: "penaltyCount", count: 99 }); // not a choice
    expect(s.settings.penaltyCounts).toEqual({ maru: 1 });
    expect(drawOf(lose(allReady(s, ctx))).count).toBe(1);

    let other = send(ready(5), "p0", { type: "setSettings", settings: { penaltyCount: 3 } });
    other.settings.penaltyCounts = { mash: 1 };
    other = lose(allReady(other, ctx));
    expect(drawOf(other).count).toBe(3);
  });

  it("「全員」をこのゲームだけ選べば、待合室の人数より優先して全員", () => {
    const s = send(ready(5), "p0", { type: "setSettings", settings: { penaltyCount: 1 } });
    expect(punished(lose(allReady(send(s, "p0", { type: "penaltyCount", count: 0 }), ctx)))).toHaveLength(4);
  });

  it("負けた人が選んだ人数以下なら、決めずに全員が罰ゲーム", () => {
    const s = lost(4, 3);
    expect(s.game!.result!.draw).toBeUndefined();
    expect(punished(s)).toEqual(["p1", "p2", "p3"]);
  });

  it("次に同じゲームをしても人数はそのまま", () => {
    expect(drawOf(lose(send(lost(5, 2), "p0", { type: "replaySame" }))).count).toBe(2);
  });

  it("1人しか負けないゲームでは選ばせない", () => {
    expect(manyCanLose({ game: "bomb", config: { tiles: 9 } as never })).toBe(false);
    expect(manyCanLose({ game: "clap", config: {} } as never)).toBe(false);
    expect(manyCanLose({ game: "relay", config: { mode: "solo" } })).toBe(false);
    expect(manyCanLose({ game: "relay", config: { mode: "team" } })).toBe(true);
    expect(manyCanLose({ game: "maru", config: {} })).toBe(true);
  });
});

describe("罰ゲームをする人を決める", () => {
  it("決め方が選ばれるまで罰ゲームは出ない。先に選んだ人の決め方になる", () => {
    let s = lost(5, 1);
    expect(s.game!.result!.penalties).toEqual([]);
    s = send(s, "p2", { type: "drawMethod", method: "kuji" });
    s = send(s, "p3", { type: "drawMethod", method: "roulette" });
    expect(drawOf(s).method).toBe("kuji");
  });

  it("ルーレットは負けた人から人数分を選び、1人ずつ間をあけて出す", () => {
    const s = drawing(6, 3, "roulette");
    expect(new Set(punished(s)).size).toBe(3);
    expect(punished(s)).not.toContain("p0");
    expect([0, 1, 2].map((i) => spinRevealAt(drawOf(s), i) - ctx.now)).toEqual([0, 1, 2].map((i) => SPIN_FIRST_MS + i * SPIN_NEXT_MS));
  });

  it("くじ引きは全員が引くと決まる。それまでハズレの場所は誰にも見えない", () => {
    let s = drawing(5, 2, "kuji");
    const { hits } = drawOf(s).tickets!;
    s = send(s, "p0", { type: "drawTicket", card: 0 }); // didn't lose
    s = send(s, "p1", { type: "drawTicket", card: 0 });
    s = send(s, "p1", { type: "drawTicket", card: 1 }); // one each
    expect(drawOf(s).tickets!.picks).toEqual({ p1: 0 });
    expect(() => send(s, "p2", { type: "drawTicket", card: 0 })).toThrow("先に引かれました");
    expect(publicView(s, "p1").game!.result!.draw!.tickets!.hits).toEqual([]);
    s = ["p2", "p3", "p4"].reduce((r, id, i) => send(r, id, { type: "drawTicket", card: i + 1 }), s);
    expect(punished(s)).toEqual(hits.map((i) => `p${i + 1}`).sort());
    expect(publicView(s, "p1").game!.result!.draw!.tickets!.hits).toEqual(hits);
  });

  it("じゃんけんは負けた人が多すぎれば負けた人だけで続ける。あいこはやり直し", () => {
    let s = drawing(5, 1, "janken");
    s = show(s, { p1: "rock", p2: "rock", p3: "rock", p4: "rock" });
    expect(drawOf(s).janken!.alive).toHaveLength(4);
    s = show(s, { p1: "rock", p2: "rock", p3: "scissors", p4: "scissors" });
    expect(drawOf(s).janken!.alive).toEqual(["p3", "p4"]);
    s = show(s, { p3: "paper", p4: "scissors" });
    expect(punished(s)).toEqual(["p3"]);
  });

  it("じゃんけんで負けた人が足りなければ、残りの人数をほかの人で決める", () => {
    let s = drawing(5, 2, "janken");
    s = show(s, { p1: "scissors", p2: "rock", p3: "rock", p4: "rock" });
    expect(drawOf(s).picked).toEqual(["p1"]);
    expect(drawOf(s).janken!.alive).toEqual(["p2", "p3", "p4"]);
    s = show(s, { p2: "rock", p3: "paper", p4: "paper" });
    expect(punished(s)).toEqual(["p1", "p2"]);
  });

  it("ほかの人の手は全員が出すまで見えず、前の回の連打は次の回に入らない", () => {
    let s = drawing(4, 1, "janken");
    s = show(s, { p1: "rock" });
    s = send(s, "p1", { type: "drawHand", hand: "paper", round: 1 }); // can't change
    expect(publicView(s, "p1").game!.result!.draw!.janken!.hands).toEqual({ p1: "rock" });
    expect(publicView(s, "p2").game!.result!.draw!.janken!.hands).toEqual({ p1: null });
    s = show(s, { p2: "rock", p3: "rock" });
    s = send(s, "p3", { type: "drawHand", hand: "rock", round: 1 });
    expect(drawOf(s).janken!.hands).toEqual({});
  });

  it.each([1, 2, 5])("大人数のじゃんけんもアプリの手との勝負で早く%i人に決まる", (count) => {
    for (let i = 0; i < 20; i++) {
      let s = drawing(30, count, "janken");
      for (let round = 0; drawOf(s).doneAt === null; round++) {
        expect(round).toBeLessThan(60);
        const many = drawOf(s).janken!.alive.length > JANKEN_ALL_MAX;
        s = send(s, "p0", { type: "drawRest" });
        expect(drawOf(s).janken!.last!.app !== null).toBe(many);
      }
      expect(new Set(punished(s)).size).toBe(count);
      expect(punished(s)).not.toContain("p0");
    }
  });

  it("まだの人の分を自動で決められる", () => {
    let s = drawing(5, 1, "kuji");
    s = send(s, "p1", { type: "drawTicket", card: 2 });
    s = send(s, "p0", { type: "drawRest" });
    expect(drawOf(s).tickets!.picks.p1).toBe(2);
    expect(punished(s)).toHaveLength(1);
  });

  it("見学の人は決め方を選べない", () => {
    const s = send(lost(4, 1), "x", { type: "join", playerId: "x", name: "x" });
    expect(() => send(s, "x", { type: "drawMethod", method: "kuji" })).toThrow();
  });

  it.each(["kuji", "janken"] as const)("ひとりで試すの自動の人も%sに参加する", (method) => {
    let s = drawing(5, 1, method);
    for (let i = 0; drawOf(s).doneAt === null; i++) {
      expect(i).toBeLessThan(500);
      for (const p of s.players) {
        const msg = botPlan(s, p.id, { ...ctx, viewer: "p0" })?.msg();
        if (msg) s = send(s, p.id, msg);
      }
    }
    expect(punished(s)).toHaveLength(1);
  });
});
