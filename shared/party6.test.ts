import { describe, expect, it } from "vitest";
import { applyMessage, newRoom, publicView } from "./room";
import { allReady } from "./testing";
import { atoAnswer, darumaGreen, slotScore, stackHolder, stackX } from "./party6";
import type { ClientMessage, GameSpec, RoomState, StackConfig } from "./types";

let now = 1000;
let r = 0.5;
const ctx = { get now() { return now; }, rand: () => r };
const send = (s: RoomState, id: string, msg: ClientMessage) => applyMessage(s, id, msg, ctx);

function started(names: string[], spec: GameSpec): RoomState {
  now = 1000;
  let s = newRoom("ABCD", 0);
  for (const n of names) s = send(s, n, { type: "join", playerId: n, name: n });
  s = send(s, names[0], { type: "openEntry", sameGame: false });
  s = send(s, names[0], { type: "toSelect" });
  return allReady(send(s, names[0], { type: "selectGame", ...spec }), ctx);
}

/** 5人: A = a,b,c / B = d,e */
function startedTeams(config: StackConfig): RoomState {
  now = 1000;
  let s = newRoom("ABCD", 0);
  for (const n of ["a", "b", "c", "d", "e"]) {
    s = send(s, n, { type: "join", playerId: n, name: n });
    s = send(s, n, { type: "setTeam", team: n < "d" ? "A" : "B" });
  }
  s = send(s, "a", { type: "openEntry", sameGame: false });
  s = send(s, "a", { type: "toSelect" });
  return allReady(send(s, "a", { type: "selectGame", game: "stack", config }), ctx);
}

describe("スマホ積み木", () => {
  it("trims the overhang, keeps a perfect drop, and the one who misses collapses it", () => {
    let s = started(["a", "b"], { game: "stack", config: { mode: "solo" } });
    const st = s.game!.stack!;
    expect(stackX(0, 60, 2000)).toBe(0);
    expect(stackX(1000, 60, 2000)).toBe(40);
    const first = stackHolder(st);
    const second = st.order.find((id) => id !== first)!;
    now = st.turnStartAt + 10;
    expect(() => send(s, second, { type: "stackDrop", x: 20 })).toThrow();
    s = send(s, first, { type: "stackDrop", x: 30 }); // 30..90 on 20..80 → 30..80
    expect(s.game!.stack!.blocks.at(-1)).toMatchObject({ x: 30, w: 50 });
    now = s.game!.stack!.turnStartAt + 10;
    s = send(s, second, { type: "stackDrop", x: 31 }); // perfect
    expect(s.game!.stack!.blocks.at(-1)).toMatchObject({ x: 30, w: 50, perfect: true });
    now = s.game!.stack!.turnStartAt + 10;
    s = send(s, first, { type: "stackDrop", x: 0 }); // 0..50 on 30..80 → 30..50
    now = s.game!.stack!.turnStartAt + 10;
    s = send(s, second, { type: "stackDrop", x: 80 }); // 80..100 on 30..50: miss
    expect(s.phase).toBe("result");
    expect(s.game!.result!.losers).toEqual([second]);
  });

  it("チーム戦: teams alternate on one tower, uneven teams included, and the collapser's whole team loses", () => {
    const teams = { a: "A", b: "A", c: "A", d: "B", e: "B" } as const;
    let s = startedTeams({ mode: "team" });
    const holders: string[] = [];
    for (let i = 0; i < 12; i++) {
      const st = s.game!.stack!;
      holders.push(stackHolder(st));
      now = st.turnStartAt + 10;
      s = send(s, stackHolder(st), { type: "stackDrop", x: 20 });
    }
    const team = (id: string) => teams[id as keyof typeof teams];
    holders.forEach((id, i) => i > 0 && expect(team(id)).not.toBe(team(holders[i - 1])));
    const count = (id: string) => holders.filter((h) => h === id).length;
    expect(["a", "b", "c", "d", "e"].map(count)).toEqual([2, 2, 2, 3, 3]);

    // Trim to a sliver, then miss it.
    now = s.game!.stack!.turnStartAt + 10;
    s = send(s, stackHolder(s.game!.stack!), { type: "stackDrop", x: 0 }); // 0..60 on 20..80 → 20..60
    now = s.game!.stack!.turnStartAt + 10;
    const loser = stackHolder(s.game!.stack!);
    s = send(s, loser, { type: "stackDrop", x: 60 }); // 60..100 on 20..60: miss
    expect(s.phase).toBe("result");
    const members = (same: boolean) => Object.keys(teams).filter((id) => (team(id) === team(loser)) === same);
    expect([...s.game!.result!.losers].sort()).toEqual(members(true));
    expect([...s.game!.result!.winners].sort()).toEqual(members(false));
  });

  describe("チームごとに別のタワー", () => {
    const tower = (s: RoomState, i: number) => s.game!.stackRace!.towers[i].tower;
    const drop = (s: RoomState, i: number, x: number) => {
      now = Math.max(now, tower(s, i).turnStartAt + 10);
      return send(s, stackHolder(tower(s, i)), { type: "stackDrop", x });
    };
    /** Trims to 20..60, then misses: one more block, then the collapse. */
    const collapse = (s: RoomState, i: number) => drop(drop(s, i, 0), i, 60);

    it("teams build independently; it ends as soon as the standing tower is higher", () => {
      let s = startedTeams({ mode: "team", race: true });
      expect(tower(s, 0).order.slice().sort()).toEqual(["a", "b", "c"]);
      expect(tower(s, 1).order.slice().sort()).toEqual(["d", "e"]);
      s = drop(s, 0, 20);
      s = collapse(s, 0); // A: 2段
      expect(s.phase).toBe("playing");
      s = drop(s, 1, 20);
      s = drop(s, 1, 20); // B: 2段, level, so still going
      expect(s.phase).toBe("playing");
      s = drop(s, 1, 20);
      expect(s.phase).toBe("result");
      expect([...s.game!.result!.winners].sort()).toEqual(["d", "e"]);
      expect([...s.game!.result!.losers].sort()).toEqual(["a", "b", "c"]);
      // 同じゲームを続ける keeps the same way of playing.
      s = send(s, "a", { type: "openEntry", sameGame: true });
      expect(s.pendingGame).toEqual({ game: "stack", config: { mode: "team", race: true } });
    });

    it("a lower second collapse loses, and the same height is a draw", () => {
      let s = startedTeams({ mode: "team", race: true });
      s = collapse(drop(s, 0, 20), 0); // 2段
      s = collapse(s, 1); // 1段
      expect([...s.game!.result!.winners].sort()).toEqual(["a", "b", "c"]);
      s = startedTeams({ mode: "team", race: true });
      s = collapse(collapse(s, 0), 1);
      expect(s.phase).toBe("result");
      expect(s.game!.result).toMatchObject({ winners: [], losers: [] });
    });

    it("a player who doesn't tap has their block dropped when time runs out", () => {
      let s = startedTeams({ mode: "team", race: true });
      s = drop(s, 0, 20);
      const before = tower(s, 0).turn;
      now = tower(s, 1).turnEndsAt;
      s = send(s, "a", { type: "roundTimeUp" });
      expect(tower(s, 1).turn === 1 || tower(s, 1).collapsed).toBeTruthy();
      expect(tower(s, 0).turn).toBe(before);
    });
  });

  it("チーム戦 needs both teams, and rooms saved before it existed still play as 個人戦", () => {
    expect(() => started(["a", "b"], { game: "stack", config: { mode: "team" } })).toThrow();
    const s = started(["a", "b"], { game: "stack", config: {} } as unknown as GameSpec);
    expect(s.game!.config.mode).toBe("solo");
    expect(s.game!.stack!.teams).toBeNull();
  });
});

describe("スロット勝負", () => {
  it("scores reels; lowest total after 3 spins each loses", () => {
    expect(slotScore(["7", "7", "7"])).toBe(100);
    expect(slotScore(["7", "BAR", "7"])).toBe(10);
    expect(slotScore(["ベル", "ベル", "スイカ"])).toBe(5);
    expect(slotScore(["チェリー", "BAR", "7"])).toBe(2);
    let s = started(["a", "b"], { game: "slot", config: {} });
    expect(() => send(s, "a", { type: "slotResult", reels: ["x", "7", "7"] })).toThrow();
    for (let i = 0; i < 3; i++) {
      s = send(s, "a", { type: "slotResult", reels: ["7", "7", "7"] });
      s = send(s, "b", { type: "slotResult", reels: ["7", "BAR", "ベル"] });
    }
    expect(s.phase).toBe("result");
    expect(s.game!.result!.winners).toEqual(["a"]);
    expect(s.game!.result!.losers).toEqual(["b"]);
  });
});

describe("だるまさんストップ", () => {
  it("light schedule; first to the goal wins, furthest behind loses", () => {
    expect(darumaGreen([1000, 2500], 500)).toBe(true);
    expect(darumaGreen([1000, 2500], 1500)).toBe(false);
    expect(darumaGreen([1000, 2500], 3000)).toBe(true);
    let s = started(["a", "b", "c"], { game: "daruma", config: {} });
    const d = s.game!.daruma!;
    now = d.startAt + 5000;
    s = send(s, "b", { type: "darumaProgress", progress: 40, resets: 1 });
    s = send(s, "c", { type: "darumaProgress", progress: 70, resets: 0 });
    s = send(s, "a", { type: "darumaDone" });
    now = d.endsAt + 1;
    s = send(s, "a", { type: "roundTimeUp" });
    expect(s.phase).toBe("result");
    expect(s.game!.result!.winners).toEqual(["a"]);
    expect(s.game!.result!.losers).toEqual(["b"]);
  });
});

describe("後出しジャンケン", () => {
  it("knows the right hand; scores like a quick quiz", () => {
    expect(atoAnswer("rock", "win")).toBe("paper");
    expect(atoAnswer("rock", "lose")).toBe("scissors");
    expect(atoAnswer("rock", "draw")).toBe("rock");
    let s = started(["a", "b", "c"], { game: "ato", config: { questions: 5 } });
    const a = s.game!.ato!;
    const right = a.q.answer;
    const wrong = (["rock", "scissors", "paper"] as const).find((h) => h !== right)!;
    now = a.showAt + 300;
    s = send(s, "b", { type: "atoAnswer", hand: right });
    expect(publicView(s, "a").game!.ato!.answers.b.ms).toBe(-1);
    s = send(s, "a", { type: "atoAnswer", hand: right });
    s = send(s, "c", { type: "atoAnswer", hand: wrong });
    expect(s.game!.ato!.scores).toEqual({ a: 1, b: 2, c: -1 });
  });
});

describe("みんなで神経衰弱", () => {
  it("always lays out 48 different playing cards, A to Q in four suits", () => {
    for (const names of [["a", "b"], ["a", "b", "c", "d", "e", "f", "g", "h"]]) {
      const deck = started(names, { game: "memory", config: {} }).game!.memory!.deck;
      expect(deck).toHaveLength(48);
      expect(new Set(deck).size).toBe(48);
      expect(deck.filter((c) => /^[SHDC]([1-9]|1[0-2])$/.test(c))).toHaveLength(48);
    }
  });

  it("hides faces; a match goes again; a miss passes the turn; fewest pairs loses", () => {
    let s = started(["a", "b"], { game: "memory", config: {} });
    const m = s.game!.memory!;
    m.deck = ["S1", "H12", "D1", "C12"];
    m.order = ["a", "b"];
    expect(publicView(s, "a").game!.memory!.deck).toEqual(["", "", "", ""]);
    expect(() => send(s, "b", { type: "memoryFlip", index: 0 })).toThrow();
    s = send(s, "a", { type: "memoryFlip", index: 0 });
    expect(publicView(s, "b").game!.memory!.deck).toEqual(["S1", "", "", ""]);
    s = send(s, "a", { type: "memoryFlip", index: 1 }); // miss
    expect(s.game!.memory!.stage).toBe("show");
    now += 2000;
    s = send(s, "b", { type: "memoryFlip", index: 1 }); // hides the miss first, then b flips
    expect(s.game!.memory!.flipped).toEqual([1]);
    s = send(s, "b", { type: "memoryFlip", index: 3 }); // match
    expect(s.game!.memory!.owner).toEqual({ 1: "b", 3: "b" });
    s = send(s, "b", { type: "memoryFlip", index: 0 });
    s = send(s, "b", { type: "memoryFlip", index: 2 });
    expect(s.phase).toBe("result");
    expect(s.game!.result!.winners).toEqual(["b"]);
    expect(s.game!.result!.losers).toEqual(["a"]);
  });
});
