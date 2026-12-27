import { describe, expect, it } from "vitest";
import { applyMessage, newRoom, publicView, specOf } from "./room";
import { allReady } from "./testing";
import { SoloRoom } from "./solo";
import type { ClientMessage, NgMode, RoomState, Team } from "./types";

const ctx = { now: 1_000, rand: () => 0.5 };
const send = (s: RoomState, id: string, msg: ClientMessage) => applyMessage(s, id, msg, ctx);

/** a1, a2… choose team A and b1, b2… team B; w watches. Secret teams don't use that choice. */
function start(ids: string[], mode: NgMode): RoomState {
  let s = newRoom("ABCD", 0);
  for (const id of [...ids, "w"]) s = send(s, id, { type: "join", playerId: id, name: id });
  if (mode === "team") for (const id of ids) s = send(s, id, { type: "setTeam", team: id[0].toUpperCase() as Team, playerId: id });
  s = send(s, "w", { type: "openEntry", sameGame: false });
  s = send(s, "w", { type: "entry", choice: "watch" });
  s = send(s, ids[0], { type: "toSelect" });
  s = send(s, ids[0], { type: "selectGame", game: "ngword", config: { minutes: 5, mode } });
  return allReady(s, ctx);
}
const ng = (s: RoomState) => s.game!.ngword!;
const seen = (s: RoomState, id: string) => publicView(s, id).game!.ngword!;
const out = (s: RoomState, by: string, target: string) => send(s, by, { type: "ngOut", target });
const winners = (s: RoomState) => [...s.game!.result!.winners].sort();

describe("NGワードのチーム戦（公開）", () => {
  const four = ["a1", "a2", "b1", "b2"];

  it("見えるのは相手チームの言葉だけ", () => {
    const s = start(four, "team");
    expect(seen(s, "a1").words).toEqual({ a1: null, a2: null, b1: ng(s).words.b1, b2: ng(s).words.b2 });
    expect(seen(s, "w").words).toEqual(ng(s).words);
  });

  it("押すのも取り消すのも相手チームだけ。1チームが全員アウトで終わる", () => {
    let s = start(four, "team");
    expect(() => out(s, "a1", "a2")).toThrow("相手チーム");
    s = out(s, "b1", "a1");
    expect(() => send(s, "a2", { type: "ngUndo", target: "a1" })).toThrow("相手チーム");
    s = send(s, "b2", { type: "ngUndo", target: "a1" });
    expect(ng(s).out).toEqual([]);
    s = out(out(s, "a1", "b1"), "b1", "a1");
    expect(s.phase).toBe("playing");
    s = out(s, "a2", "b2");
    expect(s.phase).toBe("result");
    expect(winners(s)).toEqual(["a1", "a2"]);
    expect(s.game!.result!.losers).toEqual(["b1", "b2"]);
  });

  it("時間切れは残った割合で比べ、同じなら引き分け", () => {
    let s = start(["a1", "a2", "a3", "b1", "b2"], "team");
    s = out(out(s, "b1", "a1"), "a1", "b1");
    expect(winners(send(s, "a1", { type: "closeRound" }))).toEqual(["a1", "a2", "a3"]); // 2/3 : 1/2
    const even = send(start(["a1", "a2", "a3", "b1", "b2"], "team"), "a1", { type: "closeRound" });
    expect(even.game!.result).toMatchObject({ winners: [], losers: [] });
  });

  it("各チーム2人いないと始まらない", () => {
    expect(() => start(["a1", "a2", "b1"], "team")).toThrow("各チーム2人以上");
  });
});

describe("NGワードのチーム戦（秘密）", () => {
  const five = ["a", "b", "c", "d", "e"];

  it("人数がほぼ同じ2チームに分かれ、自分のチームだけわかる", () => {
    const s = start(five, "secret");
    const teams = ng(s).teams!;
    expect(five.filter((id) => teams[id] === "A")).toHaveLength(3);
    for (const id of five) {
      expect(seen(s, id).teams).toEqual({ [id]: teams[id] });
      expect(seen(s, id).words).toEqual({ ...ng(s).words, [id]: null });
    }
    expect(seen(s, "w").teams).toEqual({});
    expect(publicView(s).game!.ngword!.teams).toEqual({});
  });

  it("アウトの人のチームは全員に公開され、取り消しても公開のまま。仲間にも押せる", () => {
    let s = start(five, "secret");
    const teams = ng(s).teams!;
    const [x, mate] = five.filter((id) => teams[id] === "A");
    s = out(s, mate, x);
    for (const id of [...five, "w"]) expect(seen(s, id).teams![x]).toBe("A");
    s = send(s, mate, { type: "ngUndo", target: x });
    expect(ng(s).out).toEqual([]);
    expect(seen(s, "w").teams).toEqual({ [x]: "A" });
  });

  it("1チームが全員アウトで終わり、チームが全部わかる", () => {
    let s = start(five, "secret");
    const teams = ng(s).teams!;
    for (const id of five.filter((p) => teams[p] === "B")) s = out(s, "a", id);
    expect(s.phase).toBe("result");
    expect(winners(s)).toEqual(five.filter((id) => teams[id] === "A"));
    expect(seen(s, "w").teams).toEqual(teams);
  });

  it("3人では始まらない。同じゲームをもう一度でも設定は残る", () => {
    expect(() => start(["a", "b", "c"], "secret")).toThrow("4人以上");
    expect(specOf(start(five, "secret").game!)).toEqual({ game: "ngword", config: { minutes: 5, mode: "secret" } });
  });
});

it.each(["team", "secret"] as const)("ひとりで試す: %s が、断られる操作なしで結果まで進む", (mode) => {
  let now = 1_000_000;
  let seed = 7;
  const room = new SoloRoom("ナオト", 6, now, () => (seed = (seed * 16807) % 2147483647) / 2147483647);
  if (mode === "team") room.state.players.forEach((p, i) => (p.team = i % 2 ? "A" : "B"));
  room.send({ type: "selectGame", game: "ngword", config: { minutes: 15, mode } }, now);
  const errors: string[] = [];
  let ready = false;
  while (now < 1_000_000 + 60 * 60_000 && room.state.phase !== "result") {
    now += 500;
    for (const { error } of room.tick(now)) if (error) errors.push(error);
    if (room.state.phase === "ready" && !ready) {
      ready = true;
      room.send({ type: "readyOk" } as ClientMessage, now);
    }
  }
  expect(errors).toEqual([]);
  expect(room.state.phase).toBe("result");
});
