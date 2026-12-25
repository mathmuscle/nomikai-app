import { describe, expect, it } from "vitest";
import { stalledBy } from "./offline";
import { applyMessage, MIN_PLAYERS_BY_GAME, newRoom, publicView, type Context } from "./room";
import { stepOf } from "./step";
import { allReady } from "./testing";
import type { ClientMessage, GameType, RoomState, SentMessage } from "./types";

const ids = ["a", "b", "c", "d"];
let seed = 1;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
let now = 1_000_000;
const ctx = (): Context => ({ now, rand });
const send = (s: RoomState, id: string, m: SentMessage) => applyMessage(s, id, m, ctx());

function start(game: string, config: object = {}): RoomState {
  let s = newRoom("ABCD", 0);
  for (const id of ids) s = send(s, id, { type: "join", playerId: id, name: id });
  ids.forEach((id, i) => (s = send(s, id, { type: "setTeam", team: i % 2 ? "B" : "A" })));
  s = send(s, "a", { type: "openSelect" });
  return allReady(send(s, "a", { type: "selectGame", game, config } as unknown as ClientMessage), ctx());
}
const offline = (s: RoomState, ...gone: string[]): RoomState => ({ ...s, players: s.players.map((p) => ({ ...p, connected: !gone.includes(p.id) })) });
const skip = (s: RoomState, by: string) => send(s, by, { type: "skipOffline" });

describe("two people pressing 次へ at once", () => {
  const twice = (s: RoomState, m: ClientMessage) => {
    const at = stepOf(s);
    return send(send(s, "a", { ...m, at }), "b", { ...m, at });
  };

  it("moves 匿名アンケート on by one question", () => {
    let s = start("survey", { questions: 5 });
    for (const id of ids) s = send(s, id, { type: "surveyVote", target: "a" });
    s = twice(s, { type: "surveyNext" });
    expect([s.game!.survey!.index, s.game!.survey!.revealed]).toEqual([1, false]);
  });

  it("moves 以心伝心 on by one question", () => {
    let s = start("match", { rounds: 5, mode: "solo" });
    for (const id of ids) s = send(s, id, { type: "matchAnswer", text: "いぬ" });
    s = twice(s, { type: "matchNext" });
    expect([s.game!.match!.index, s.game!.match!.revealed]).toEqual([1, false]);
  });

  it("moves the other games on once", () => {
    expect(twice(start("warai"), { type: "waraiNext" }).game!.warai!.index).toBe(1);
    expect(twice(start("kokon", { seconds: 8 }), { type: "kokonOk" }).game!.kokon!.count).toBe(1);
    expect(twice(start("gesture", { seconds: 60, mode: "solo" }), { type: "gestureEnd" }).game!.gesture!.current).toBe(1);
    const king = start("king");
    king.game!.king!.command = "1番が歌う";
    expect(twice(king, { type: "kingNext" }).game!.king!.round).toBe(king.game!.king!.round + 1);
  });

  it("still works for a page opened before this was added", () => {
    expect(send(start("warai"), "a", { type: "waraiNext" }).game!.warai!.index).toBe(1);
  });

  it("names the same step on every phone, in every game", () => {
    for (const game of Object.keys(MIN_PLAYERS_BY_GAME) as GameType[]) {
      if (game === "liar" || game === "tel") continue; // no longer offered
      const s = start(game, { mode: "solo" });
      for (const id of [...ids, null]) expect(stepOf(publicView(s, id)), game).toBe(stepOf(s));
    }
  });
});

describe("people whose phones are offline", () => {
  const TURN_GAMES = ["baba", "nana", "doubt", "daifugo", "sugo"] as const;
  it.each(TURN_GAMES)("%s: the turn moves on", (game) => {
    const s = start(game);
    now += 60_000;
    const g = s.game!;
    const turn = { baba: g.baba?.turn, nana: g.nana?.turn, daifugo: g.daifugo?.turn, doubt: g.doubt?.order[0], sugo: g.sugo?.order[0] }[game]!;
    const other = ids.find((id) => id !== turn)!;
    expect(stalledBy(s)).toEqual([]);
    const gone = offline(s, turn);
    expect(stalledBy(gone)).toEqual([turn]);
    const after = skip(gone, other);
    expect(stalledBy(after)).toEqual([]);
    expect(stepOf(after)).not.toBe(stepOf(gone));
  });

  it.each(TURN_GAMES)("%s: ends even when everyone but one keeps being skipped", (game) => {
    let s = offline(start(game), "a", "b", "c", "d");
    for (let i = 0; i < 2000 && s.phase === "playing"; i++) {
      now += 10_000;
      if (stalledBy(s).length) s = skip(s, "a");
      else if (s.game!.baba) s = send(s, "a", { type: "babaEnd" });
      else s = send(s, "a", { type: "roundTimeUp" });
    }
    expect(s.phase).toBe("result");
  });

  it("does nothing while someone still here has not finished", () => {
    let s = offline(start("stealth"), "d");
    expect(stalledBy(s)).toEqual([]);
    expect(skip(s, "a").phase).toBe("playing");
    for (const [i, id] of ["a", "b", "c"].entries()) s = send(s, id, { type: "stealthPick", value: i + 1 });
    expect(stalledBy(s)).toEqual(["d"]);
  });

  it("does not count a loss for the missing person in ステルス数字, インディアンポーカー and スロット勝負", () => {
    let stealth = offline(start("stealth"), "d");
    let poker = offline(start("poker"), "d");
    let slot = offline(start("slot"), "d");
    for (const [i, id] of ["a", "b", "c"].entries()) {
      stealth = send(stealth, id, { type: "stealthPick", value: i + 1 });
      poker = send(poker, id, { type: "pokerReady" });
      for (let k = 0; k < 3; k++) slot = send(slot, id, { type: "slotResult", reels: ["7", "7", "7"] });
    }
    for (const s of [stealth, poker, slot]) {
      const r = skip(s, "a");
      expect(r.phase).toBe("result");
      expect(r.game!.participants).toEqual(["a", "b", "c"]);
      expect(r.stats.d.played).toBe(0);
    }
  });

  it("is not offered when only one person would be left", () => {
    let s = offline(start("stealth"), "b", "c", "d");
    s = send(s, "a", { type: "stealthPick", value: 3 });
    expect(stalledBy(s)).toEqual([]);
  });

  it("draws the leftover くじ, and counts 5 in ぴったり合計", () => {
    let kuji = offline(start("kuji", { hits: 1, misses: 1 }), "d");
    for (const [i, id] of ["a", "b", "c"].entries()) kuji = send(kuji, id, { type: "kujiPick", card: i });
    kuji = skip(kuji, "a");
    expect(kuji.phase).toBe("result");
    expect(kuji.game!.kuji!.picks.d).toBe(3);

    let pt = offline(start("pittari", { mode: "solo" }), "d");
    for (const id of ["a", "b", "c"]) pt = send(pt, id, { type: "pittariPick", value: 4 });
    pt = send(skip(pt, "a"), "a", { type: "pittariReveal" });
    expect(pt.game!.pittari!.groups[0].tries[0].sum).toBe(17);
  });

  it("plays チンチロ through for a missing person, as child and parent", () => {
    let s = offline(start("chinchiro"), "d");
    for (let i = 0; i < 300 && s.phase === "playing"; i++) {
      const c = s.game!.chinchiro!;
      const parent = c.parents[c.round];
      if (stalledBy(s).length) s = skip(s, "a");
      else if (c.stage === "settle") s = send(s, "a", { type: "chinchiroNext" });
      else
        for (const id of ["a", "b", "c"]) {
          try {
            s = c.stage === "bet" ? (id === parent ? s : send(s, id, { type: "chinchiroBet", bet: 2 })) : send(s, id, { type: "chinchiroRoll" });
          } catch {} // not their roll
        }
    }
    expect(s.phase).toBe("result");
  });

  it("deals a new king and picks a topic when the chooser is gone", () => {
    const king = start("king");
    const gone = offline(king, king.game!.king!.king);
    const next = skip(gone, ids.find((id) => id !== king.game!.king!.king)!);
    expect(next.game!.king!.round).toBe(king.game!.king!.round + 1);
    const un = start("unubore");
    const by = ids.find((id) => id !== un.game!.unubore!.chooser)!;
    expect(skip(offline(un, un.game!.unubore!.chooser), by).game!.unubore!.stage).toBe("vote");
  });
});
