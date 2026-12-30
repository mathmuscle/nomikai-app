import { describe, expect, it } from "vitest";
import { GAMES, maxPlayersOf } from "../src/games";
import { MAX_PLAYERS_BY_GAME, MIN_PLAYERS_BY_GAME } from "./room";
import { SK_CHOICES, isSkType } from "./shinken";
import { SOLO_ME, SoloRoom } from "./solo";
import type { GameSpec, GameType } from "./types";

const HOUR = 60 * 60_000;

/** The same numbers every run. */
function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** Settings are filled in by the room when they are missing. */
const CONFIG: Partial<Record<GameType, object>> = {
  timing: { target: 5, loserCount: 1, mode: "solo" },
  kuji: { hits: 1, misses: 1 },
  janken: { rule: "win" },
  umigame: { length: "short" },
};
const spec = (game: GameType, extra: object = {}) =>
  ({ game, config: { mode: "solo", ...(isSkType(game) ? { n: SK_CHOICES[game].choices[0] } : {}), ...CONFIG[game], ...extra } }) as GameSpec;

class Table {
  now = 1_000_000;
  room: SoloRoom;
  errors: string[] = [];
  /** How many moves each bot made. */
  moves: Record<string, number> = {};

  constructor(people: number, seed: number) {
    this.room = new SoloRoom("ナオト", people, this.now, seeded(seed));
  }
  press(msg: Parameters<SoloRoom["send"]>[0]) {
    this.room.send(msg, this.now);
  }
  /** Runs until `done` or the time is up, doing what the open phone does by itself when a timer runs out. */
  run(ms: number, done: () => boolean) {
    const end = this.now + ms;
    for (let i = 0; this.now < end && !done(); i++) {
      this.now += 200;
      for (const { id, msg, error } of this.room.tick(this.now)) {
        this.moves[id] = (this.moves[id] ?? 0) + 1;
        if (error) this.errors.push(`${msg.type}: ${error}`);
      }
      if (i % 5 || this.room.state.phase !== "playing") continue;
      const g = this.room.state.game!;
      const due = g.shiritori ? this.now > g.shiritori.endsAt + 2_500 : true;
      if (due) this.press({ type: g.shiritori ? "shiritoriTimeUp" : g.baba ? "babaEnd" : "roundTimeUp" });
    }
  }
  /** Watches a whole game. */
  watch(s: GameSpec) {
    this.press({ type: "openEntry", sameGame: false });
    this.press({ type: "entry", choice: "watch" });
    this.press({ type: "toSelect" });
    if ((s.config as { mode?: string }).mode === "team") this.press({ type: "shuffleTeams" });
    this.press({ type: "selectGame", ...s });
    this.run(HOUR, () => this.room.state.phase === "result");
  }
}

const list = GAMES.filter((g) => g.available).map((g) => g.id as GameType);
/** Goes on until the group has had enough. */
const ENDLESS = new Set<GameType>(["roulette", "king"]);

describe("ひとりで試す：見ているだけで最後まで進む", () => {
  const sizes = (id: GameType) => [...new Set([MIN_PLAYERS_BY_GAME[id], Math.max(4, MIN_PLAYERS_BY_GAME[id]), Math.min(12, maxPlayersOf(id))])];
  const cases = list.filter((id) => !ENDLESS.has(id)).flatMap((id) => sizes(id).map((n): [GameType, number] => [id, n]));
  it.each(cases)("%s（%i人）", (id, n) => {
    const t = new Table(n + 1, n * 31 + list.indexOf(id));
    t.watch(spec(id));
    expect(t.errors).toEqual([]);
    expect(t.room.state.phase).toBe("result");
    expect(t.room.state.game!.participants).toHaveLength(n);
  });

  const teams: [GameType, object][] = [
    ["timing", { target: 3 }], ["shiritori", { minutes: 1 }], ["gesture", {}], ["katakana", {}], ["quiz", {}], ["match", {}], ["mash", {}], ["pittari", {}], ["defuse", {}],
    ["stack", {}], ["stack", { race: true }], ["gocha", {}], ["moji2", {}], ["taku2", {}], ["limit", {}], ["ghost", {}], ["kakehoi", {}], ["kakejan", {}],
    ["warai", {}], ["relay", {}], ["approx", {}], ["tilt", {}], ["numtouch", {}], ["ladder", {}],
  ];
  it.each(teams)("チーム戦の %s %o", (id, extra) => {
    const t = new Table(7, 5);
    t.watch(spec(id, { mode: "team", ...extra }));
    expect(t.errors).toEqual([]);
    expect(t.room.state.phase).toBe("result");
  });

  it.each([["janken", { oya: true }], ["maru", {}], ["quiz", {}], ["mash", {}]] as [GameType, object][])("%s は29人でも進む", (id, extra) => {
    expect(MAX_PLAYERS_BY_GAME[id]).toBe(30);
    const t = new Table(30, 9);
    t.watch(spec(id, extra));
    expect(t.errors).toEqual([]);
    expect(t.room.state.phase).toBe("result");
  });

  it.each([2, 3, 4])("塗り合いバトルの%iチーム", (teams) => {
    const t = new Table(8, 3);
    t.watch(spec("paint", { teams }));
    expect(t.errors).toEqual([]);
    expect(t.room.state.phase).toBe("result");
    expect(t.room.state.game!.paint!.teams).toBe(teams);
    expect(t.room.state.game!.paint!.owner.filter((o) => o >= 0).length).toBeGreaterThan(40);
  });

  it.each([1, 2, 3, 4, 5, 6])("裏切り者は誰だ！ の全ミッション（%i回目）", (seed) => {
    const t = new Table(7, seed);
    t.watch(spec("traitor", { missions: 5 }));
    expect(t.errors).toEqual([]);
    expect(t.room.state.phase).toBe("result");
  });

  it.each([...ENDLESS])("終わりのない %s は回り続ける", (id) => {
    const t = new Table(6, 3);
    t.watch(spec(id));
    expect(t.errors).toEqual([]);
    expect(t.room.state.phase).toBe("playing");
    const g = t.room.state.game!;
    expect(g.king?.round ?? g.roulette?.spins.length).toBeGreaterThan(5);
  });
});

describe("ひとりで試す：自分も遊ぶ", () => {
  const play = (id: GameType, people: number, extra: object = {}) => {
    const t = new Table(people, 4);
    t.press({ type: "selectGame", ...spec(id, extra) });
    t.press({ type: "readyOk" });
    t.run(10_000, () => t.room.state.phase === "playing");
    expect(t.room.state.phase).toBe("playing");
    return t;
  };

  it("bots never act for the person testing, and leave 次へ to them", () => {
    const t = play("quiz", 4);
    t.run(5 * 60_000, () => false);
    const q = t.room.state.game!.quiz!;
    expect(Object.keys(q.answers)).toHaveLength(3);
    expect(q.answers[SOLO_ME]).toBeUndefined();
    t.press({ type: "quizAnswer", choice: 0 });
    expect(t.room.state.game!.quiz!.revealed).toBe(true);
    t.run(5 * 60_000, () => false);
    expect(t.room.state.game!.quiz!.index).toBe(0);
    expect(t.moves[SOLO_ME]).toBeUndefined();
  });

  it("the person whose screen is showing is played by hand, everyone else by bots", () => {
    const t = play("janken", 3);
    t.run(6_000, () => Object.keys(t.room.state.game!.janken!.hands).length === 2);
    expect(t.room.state.game!.janken!.hands[SOLO_ME]).toBeUndefined();
    t.room.look("solo-bot-1");
    expect(t.room.view().game!.janken!.hands).toHaveProperty("solo-bot-1");
    t.run(6_000, () => t.room.state.game!.janken!.stage === "reveal");
    expect(t.moves[SOLO_ME]).toBe(1);
  });

  it("bots help with a shared bomb only near the end", () => {
    const t = play("defuse", 4);
    const typed = () => t.room.state.game!.defuse!.bombs[0].draft !== "";
    t.run(100_000, typed);
    expect(typed()).toBe(false);
    t.run(60_000, typed);
    expect(typed()).toBe(true);
  });
});

describe("ひとりで試す：人数", () => {
  it("goes up and down between games, and never below two or above the room's limit", () => {
    const t = new Table(4, 1);
    expect(t.room.state.phase).toBe("select");
    expect(new Set(t.room.state.players.map((p) => p.name)).size).toBe(4);
    t.press({ type: "openSeating" });
    t.room.look("solo-bot-3");
    t.room.setPeople(2, t.now);
    expect(t.room.state.players.map((p) => p.id)).toEqual([SOLO_ME, "solo-bot-1"]);
    expect(t.room.viewer).toBe(SOLO_ME);
    expect([...t.room.state.seats!.at, ...t.room.state.seats!.away]).not.toContain("solo-bot-3");
    t.room.setPeople(99, t.now);
    expect(new Set(t.room.state.players.map((p) => p.name)).size).toBe(30);
    t.room.setPeople(0, t.now);
    expect(t.room.state.players).toHaveLength(2);
  });

  it("stays as it is during a game", () => {
    const t = new Table(3, 1);
    t.press({ type: "selectGame", ...spec("bomb") });
    t.room.setPeople(5, t.now);
    expect(t.room.state.players).toHaveLength(3);
  });
});
