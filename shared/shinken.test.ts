import { nextSk, skShown, skShownAt } from "./shinken";
import { describe, expect, it } from "vitest";
import { applyMessage, newRoom, publicView } from "./room";
import { allReadyToEnd } from "./testing";
import {
  aliveOf, ghostRight, ghostWords, gochaRight, janSideOf, kakehoiPickers, kakehoiRounds, limitWho, otherWord, moji2Turn, moji2Who, SK_CHOICES, SK_TYPES, skConfig, skDue, startSk, tickSk, taku2Right, taku2Who,
  type GhostState, type GochaState, type KakehoiState, type KakejanState, type LimitState, type Moji2State, type SkAct, type SkState, type SkType, type Taku2State,
} from "./shinken";
import { lawDraws, OTHER_WAYS, otherPairs } from "./ghostAlt";
import { DROP_ONE, LAWS, MOJI2_TOPICS, TAKU_THEMES, WORDS } from "./shinkenData";
import type { HoiDir, Mode, RoomState } from "./types";

let now = 1000;
/** A repeatable random. */
function seeded(seed: number) {
  let x = seed;
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return x / 2 ** 32;
  };
}
let rand = seeded(1);
const ctx = { get now() { return now; }, rand: () => rand() };
const IDS = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "l"];

function started(game: SkType, players: number, mode: Mode = "solo", n = SK_CHOICES[game].initial, seed = 1): RoomState {
  now = 1000;
  rand = seeded(seed);
  let s = newRoom("ABCD", 0);
  const ids = IDS.slice(0, players);
  for (const id of ids) s = applyMessage(s, id, { type: "join", playerId: id, name: id }, ctx);
  ids.forEach((id, i) => (s = applyMessage(s, id, { type: "setTeam", team: i % 2 ? "B" : "A" }, ctx)));
  s = applyMessage(s, "a", { type: "openEntry", sameGame: false }, ctx);
  s = applyMessage(s, "a", { type: "toSelect" }, ctx);
  s = applyMessage(s, "a", { type: "selectGame", game, config: { mode, n } }, ctx);
  return allReadyToEnd(s, ctx);
}
const sk = <T extends SkState>(s: RoomState) => s.game!.sk as T;
const act = (s: RoomState, id: string, a: SkAct, seq = s.game!.sk!.seq) => applyMessage(s, id, { type: "sk", seq, act: a }, ctx);
/** Whatever comes next: 次へ on what is on show, or else the timer runs out. */
function due(s: RoomState): RoomState {
  const g = s.game!.sk!;
  now = Math.max(now, skDue(g), skShownAt(g));
  if (skShown(g)) return applyMessage(s, "a", { type: "revealNext" }, ctx);
  return applyMessage(s, "a", { type: "roundTimeUp" }, ctx);
}
const len = (w: string) => [...w].length;

describe("問題", () => {
  it("there are more than 100 for each game", () => {
    const words = Object.values(WORDS).flat();
    expect(words.filter((w) => len(w) >= 5).length + DROP_ONE.length).toBeGreaterThan(100);
    expect(words.filter((w) => len(w) <= 4).length).toBeGreaterThan(100);
    expect(LAWS.length).toBeGreaterThan(100);
    expect(MOJI2_TOPICS.length).toBeGreaterThan(100);
    expect(TAKU_THEMES.flatMap((t) => t.items).length).toBeGreaterThan(100);
    for (const list of [MOJI2_TOPICS, LAWS.map((l) => l[0]), DROP_ONE.map((d) => d[1])]) expect(new Set(list).size).toBe(list.length);
  });

  it("words are 3 to 6 hiragana, and no two of a genre use the same letters", () => {
    for (const words of Object.values(WORDS)) {
      for (const w of words) expect(w).toMatch(/^[ぁ-んー]{3,6}$/);
      expect(new Set(words.map((w) => [...w].sort().join(""))).size).toBe(words.length);
    }
  });

  it("one letter out of the first word makes the second", () => {
    for (const [from, word] of DROP_ONE) {
      const rest = [...from];
      for (const k of word) {
        expect(rest, `${from} ${word}`).toContain(k);
        rest.splice(rest.indexOf(k), 1);
      }
      expect(rest, from).toHaveLength(1);
    }
  });

  it("each rule has 4 that follow it and 2 that don't", () => {
    for (const [rule, yes, no] of LAWS) {
      expect(new Set(yes).size, rule).toBeGreaterThanOrEqual(4);
      expect(new Set(no).size, rule).toBeGreaterThanOrEqual(2);
      expect(yes.filter((x) => no.includes(x)), rule).toEqual([]);
    }
  });

  it("each rule can be shown so that no other pair stands out", () => {
    for (const law of LAWS) {
      const clear = lawDraws(law).filter((d) => otherPairs(law[0], [...d.good, ...d.bad], d.bad) !== null);
      expect(clear.length, law[0]).toBeGreaterThanOrEqual(2);
    }
  });

  it("the other ways to sort a rule's words use those words", () => {
    expect(Object.keys(OTHER_WAYS).sort()).toEqual(LAWS.map((l) => l[0]).sort());
    for (const [rule, yes, no] of LAWS)
      for (const x of OTHER_WAYS[rule].split(/[;,]/)) expect([...yes, ...no], `${rule} ${x}`).toContain(x);
  });

  it("spots another pair that stands out", () => {
    // 「緑色のもの」, but also: two animals and four vegetables.
    expect(otherPairs("緑色のもの", ["ピーマン", "キュウリ", "カエル", "枝豆", "トマト", "カラス"], ["トマト", "カラス"])).toBeNull();
  });

  it("no two items of a theme are equal", () => {
    for (const t of TAKU_THEMES) {
      expect(t.items.every(([, v]) => Number.isFinite(v)), t.q).toBe(true);
      expect(new Set(t.items.map(([, v]) => v)).size, t.q).toBe(t.items.length);
    }
  });
});

describe("どのゲームも最後まで進む", () => {
  const DIRS: HoiDir[] = ["up", "down", "left", "right"];
  /** Everyone presses something sensible at random; the timers do the rest. */
  function play(s: RoomState, press: boolean): RoomState {
    for (let i = 0; i < 3000 && s.phase === "playing"; i++) {
      const g = s.game!.sk!;
      if (press)
        for (const id of s.game!.participants) {
          if (s.phase !== "playing") break;
          const h = s.game!.sk!;
          if (h.kind === "taku2" && h.stage === "ask") s = act(s, id, { act: "takuPick", side: rand() < 0.7 ? taku2Right(h) : 0 });
          if (h.kind === "limit" && h.stage === "turn") s = act(s, id, { act: "limit", ok: rand() < 0.8 });
          if (h.kind === "kakehoi") s = act(s, id, { act: "face", dir: DIRS[Math.floor(rand() * 4)] });
          if (h.kind === "kakejan") s = act(s, id, h.stage === "extra" ? { act: "janExtra", hand: "rock" } : { act: "janPick", index: 0 });
          if (h.kind === "ghost" && h.stage === "play") {
            now = Math.max(now, h.startAt + 100);
            s = act(s, id, { act: "ghost", picks: rand() < 0.5 ? h.qs[h.index].odd : [0, 1] });
          }
        }
      if (s.phase !== "playing") break;
      if (g.kind === "moji2" && g.stage === "play") {
        now = g.startAt + g.config.n * 1000 * Math.floor(rand() * 9) + 10;
        const turn = moji2Turn(g, now);
        s = act(s, "a", { act: "mojiOut", id: moji2Who(g, turn)!, turn });
      } else s = due(s);
    }
    return s;
  }

  for (const game of SK_TYPES)
    for (const mode of ["solo", "team"] as const)
      it.each([2, 3, 5, 12])(`${game} ${mode} %i人`, (players) => {
        for (let seed = 1; seed <= 6; seed++) {
          const s = play(started(game, players, mode, undefined, seed), seed % 2 === 0);
          expect(s.phase).toBe("result");
          const { winners, losers } = s.game!.result!;
          expect(winners.filter((id) => losers.includes(id))).toEqual([]);
          expect(winners.length === 0).toBe(losers.length === 0);
          expect(s.stats.a.games![game]).toBe(1);
        }
      });
});

describe("頭2文字リレー", () => {
  it("turns go round on the clock, and a miss takes that person out until the next topic", () => {
    let s = started("moji2", 3);
    const g = sk<Moji2State>(s);
    now = g.startAt + 5_000 + 100; // the second turn
    const second = moji2Who(g, moji2Turn(g, now))!;
    expect(second).toBe(g.ring[1]);
    s = act(s, "a", { act: "mojiOut", id: second, turn: 1 });
    expect(aliveOf(sk<Moji2State>(s))).toEqual([g.ring[0], g.ring[2]]);
    // Someone else pressing at the same moment changes nothing.
    s = act(s, "b", { act: "mojiOut", id: g.ring[0], turn: 0 }, g.seq);
    expect(aliveOf(sk<Moji2State>(s))).toHaveLength(2);
    s = due(s);
    expect(sk<Moji2State>(s)).toMatchObject({ stage: "play", ring: [g.ring[2], g.ring[0]] });
    expect(sk<Moji2State>(s).topic).not.toBe(g.topic);
  });

  it("a late press can still name the person before, but not someone further back; a wrong press can be undone", () => {
    let s = started("moji2", 5);
    const g = sk<Moji2State>(s);
    now = g.startAt + 4 * 5_000 + 100;
    expect(aliveOf(sk<Moji2State>(act(s, "a", { act: "mojiOut", id: g.ring[0], turn: 0 })))).toHaveLength(5);
    s = act(s, "a", { act: "mojiOut", id: g.ring[3], turn: 3 });
    expect(sk<Moji2State>(s).lastOut).toBe(g.ring[3]);
    s = act(s, "a", { act: "mojiUndo" });
    expect(aliveOf(sk<Moji2State>(s))).toHaveLength(5);
    expect(sk<Moji2State>(s).ring[0]).toBe(g.ring[3]);
  });

  it("in チーム戦 the teams alternate and it ends when one team is gone", () => {
    let s = started("moji2", 4, "team");
    const g = sk<Moji2State>(s);
    const team = (id: string) => g.teams![id];
    expect(team(g.ring[0])).not.toBe(team(g.ring[1]));
    expect(team(g.ring[1])).not.toBe(team(g.ring[2]));
    for (let k = 0; k < 2; k++) {
      const h = sk<Moji2State>(s);
      const turn = h.ring.findIndex((id) => team(id) === "A");
      now = h.startAt + turn * 5_000 + 10;
      s = due(act(s, "a", { act: "mojiOut", id: h.ring[turn], turn }));
    }
    expect(s.phase).toBe("result");
    expect(s.game!.result!.winners.map(team)).toEqual(["B", "B"]);
  });
});

describe("勝ち残り2択", () => {
  it("hides the values until the answer, and the right one stays on", () => {
    let s = due(started("taku2", 3));
    const g = sk<Taku2State>(s);
    expect(g.stage).toBe("ask");
    const seen = sk<Taku2State>(publicView(s, "a"));
    expect(seen.options.map((o) => o.value)).toEqual([null, null]);
    expect(seen.themes).toEqual([]);
    const who = taku2Who(g)!;
    const right = taku2Right(g);
    s = act(s, IDS.slice(0, 3).find((id) => id !== who)!, { act: "takuPick", side: right });
    expect(sk<Taku2State>(s).stage).toBe("ask");
    s = act(s, who, { act: "takuPick", side: right });
    expect(sk<Taku2State>(s).out).toEqual({});
    s = due(s);
    expect(sk<Taku2State>(s).options.map((o) => o.name)).toContain(g.options[right].name);
  });

  it("if everyone misses, everyone comes back", () => {
    let s = started("taku2", 2);
    while (sk<Taku2State>(s).stage !== "lap") s = due(s);
    expect(sk<Taku2State>(s)).toMatchObject({ revived: true, out: {} });
    s = due(s);
    expect(sk<Taku2State>(s).lap).toBe(1);
  });

  it("the last one left wins and whoever went out first loses", () => {
    let s = started("taku2", 2, "solo", 5);
    while (s.phase === "playing") {
      const g = sk<Taku2State>(s);
      s = g.stage === "ask" && taku2Who(g) === "b" ? act(s, "b", { act: "takuPick", side: taku2Right(g) }) : due(s);
    }
    expect(s.game!.result).toMatchObject({ winners: ["b"], losers: ["a"] });
  });
});

describe("文字数しばりしりとり", () => {
  it("anyone can judge, time running out is a miss, and two presses count once", () => {
    let s = due(started("limit", 3));
    const g = sk<LimitState>(s);
    s = act(s, "a", { act: "limit", ok: true });
    s = act(s, "b", { act: "limit", ok: true }, g.seq);
    expect(sk<LimitState>(s)).toMatchObject({ pos: 1, kana: null, stage: "turn" });
    const who = limitWho(sk<LimitState>(s))!;
    now = sk<LimitState>(s).endsAt;
    s = applyMessage(s, "a", { type: "roundTimeUp" }, ctx);
    expect(sk<LimitState>(s).stage).toBe("turn"); // still time to press 言えた
    s = due(s);
    expect(sk<LimitState>(s).event).toEqual({ id: who, kind: "out" });
    expect(sk<LimitState>(s).kana).not.toBeNull();
  });

  it("7文字 forgives the next miss, in teams too, and brings nobody back", () => {
    const s = due(started("limit", 4, "team"));
    const g = sk<LimitState>(s);
    const who = limitWho(g)!;
    const mate = g.order.find((id) => id !== who && g.teams![id] === g.teams![who])!;
    g.cards[who] = { len: 7, genre: null };
    g.out[mate] = 0;
    g.lapOrder = g.lapOrder.filter((id) => id !== mate);
    const after = sk<LimitState>(act(s, who, { act: "limit", ok: true }));
    expect(after).toMatchObject({ event: { id: who, kind: "shield" }, shields: [who] });
    expect(aliveOf(after)).not.toContain(mate);
  });

  it("a shield is used up instead of going out", () => {
    let s = due(started("limit", 3));
    const who = limitWho(sk<LimitState>(s))!;
    sk<LimitState>(s).shields = [who];
    s = act(s, "a", { act: "limit", ok: false });
    expect(sk<LimitState>(s)).toMatchObject({ shields: [], out: {}, event: { id: who, kind: "shielded" } });
  });
});

describe("文字数しばりしりとりの制限時間", () => {
  it("falls back to 10 seconds when it is missing or not one of the choices", () => {
    expect(skConfig("limit", { n: 4, mode: "solo" }).secs).toBe(10);
    expect(skConfig("limit", { n: 4, mode: "solo", secs: 1 }).secs).toBe(10);
  });

  it("every turn lasts as long as chosen", () => {
    for (const secs of [5, 10, 15, 20, 30]) {
      const g = startSk("limit", skConfig("limit", { n: 4, mode: "solo", secs }), ["a", "b", "c"], null, 0, seeded(1)) as LimitState;
      const start = g.endsAt;
      tickSk(g, start, seeded(1));
      expect(g).toMatchObject({ stage: "turn", endsAt: start + secs * 1000 });
      tickSk(g, g.endsAt, seeded(1));
      expect(g.stage).toBe("turn"); // still time to press 言えた
      tickSk(g, skDue(g), seeded(1));
      expect(g.event).toMatchObject({ kind: "out" });
    }
  });
});

describe("バラバラ文字ならべ", () => {
  it("makes solvable questions of three kinds and hides the answer", () => {
    for (let seed = 1; seed < 40; seed++) {
      const s = started("gocha", 2, "solo", 9, seed);
      const { qs } = sk<GochaState>(s);
      expect(qs.map((q) => q.level)).toEqual([0, 0, 0, 1, 1, 1, 2, 2, 2]);
      expect(new Set(qs.map((q) => q.word)).size).toBe(9);
      for (const q of qs) {
        const free = q.tiles.map((k, i) => ({ k, i }));
        const picks = [...q.word].map((k) => free.splice(free.findIndex((x) => x.k === k), 1)[0].i);
        expect(gochaRight(q, picks)).toBe(true);
        expect(free).toHaveLength(q.level === 0 ? 0 : 1);
        expect(q.tiles.join("")).not.toBe(q.word);
      }
      const seen = sk<GochaState>(publicView(s, "a")).qs;
      expect(seen).toHaveLength(1);
      expect(seen[0].word).toBe("");
    }
  });

  it("a wrong word can be tried again; the fastest right one gets 2 points", () => {
    let s = started("gocha", 2);
    const g = sk<GochaState>(s);
    const q = g.qs[0];
    const used = new Set<number>();
    const picks = [...q.word].map((k) => {
      const i = q.tiles.findIndex((x, j) => x === k && !used.has(j));
      used.add(i);
      return i;
    });
    s = act(s, "a", { act: "gocha", picks });
    expect(sk<GochaState>(s).answers).toEqual({}); // not started yet
    now = g.startAt + 1000;
    s = act(s, "a", { act: "gocha", picks: [...picks].reverse() });
    s = act(s, "b", { act: "gocha", picks });
    now += 1000;
    s = act(s, "a", { act: "gocha", picks });
    expect(sk<GochaState>(s)).toMatchObject({ stage: "show", scores: { a: 1, b: 2 } });
  });
});

describe("おばけの仲間はずれ", () => {
  it("half rules, half words with only one answer, all hidden", () => {
    for (let seed = 1; seed < 40; seed++) {
      const s = started("ghost", 2, "solo", 10, seed);
      const { qs } = sk<GhostState>(s);
      expect(qs.filter((q) => q.type === "law")).toHaveLength(5);
      for (const q of qs) {
        expect(q.odd).toHaveLength(2);
        expect(ghostRight(q, q.odd)).toBe(true);
        if (q.type === "word") {
          expect([...ghostWords(q)]).toEqual([q.note]);
          expect(otherWord(q)).toBe(false);
        } else {
          expect(q.ghosts).toHaveLength(6);
          expect(otherPairs(q.note, q.ghosts, q.odd.map((i) => q.ghosts[i]))).not.toBeNull();
        }
      }
      expect(sk<GhostState>(publicView(s, "a")).qs).toMatchObject([{ odd: [], note: "" }]);
    }
  });

  it("uses the chosen seconds for every question, and 25 when none or an odd one is sent", () => {
    expect(skConfig("ghost", { n: 10, mode: "solo" }).secs).toBe(25);
    expect(skConfig("ghost", { n: 10, mode: "solo", secs: 1 }).secs).toBe(25);
    expect(skConfig("gocha", { n: 6, mode: "solo", secs: 60 })).toEqual({ n: 6, mode: "solo" });
    for (const secs of [25, 40, 60]) {
      const config = skConfig("ghost", { n: 6, mode: "solo", secs });
      const g = startSk("ghost", config, ["a", "b"], null, 0, seeded(1)) as GhostState;
      expect(g.endsAt - g.startAt).toBe(secs * 1000);
      tickSk(g, g.endsAt, seeded(1));
      nextSk(g, g.endsAt + 60_000, seeded(1));
      expect(g).toMatchObject({ index: 1, stage: "play" });
      expect(g.endsAt - g.startAt).toBe(secs * 1000);
    }
  });

  it("only one try each", () => {
    let s = started("ghost", 2);
    const g = sk<GhostState>(s);
    now = g.startAt + 500;
    const wrong = [0, 1, 2, 3, 4, 5].filter((i) => !g.qs[0].odd.includes(i)).slice(0, 2);
    s = act(s, "a", { act: "ghost", picks: wrong });
    s = act(s, "a", { act: "ghost", picks: g.qs[0].odd });
    expect(sk<GhostState>(s).answers.a.ok).toBe(false);
    s = act(s, "b", { act: "ghost", picks: g.qs[0].odd });
    expect(sk<GhostState>(s)).toMatchObject({ stage: "show", scores: { a: 0, b: 2 } });
  });
});

describe("ドボンあっち向いてホイ", () => {
  const face = (s: RoomState, dirs: Record<string, HoiDir>) => Object.entries(dirs).reduce((r, [id, dir]) => act(r, id, { act: "face", dir }), s);

  it("points by direction, and ドボン takes away everything saved up", () => {
    let s = started("kakehoi", 3);
    const total: Record<string, number> = { a: 0, b: 0, c: 0 };
    for (let round = 0; round < 2; round++) {
      const g = sk<KakehoiState>(s);
      const { pointer, faces } = g.rounds[g.round];
      s = face(s, { [faces[0]]: "right", [pointer]: "left" });
      expect(sk<KakehoiState>(publicView(s, faces[1])).picks).toEqual({});
      s = face(s, { [faces[1]]: "left" });
      total[faces[0]] += 100;
      total[faces[1]] = 0;
      expect(sk<KakehoiState>(s).dobon).toEqual([faces[1]]);
      expect(sk<KakehoiState>(s).scores).toEqual(total);
      s = due(s);
    }
  });

  it("everyone points equally often, and in teams everybody gets to play", () => {
    for (const n of [2, 3, 4, 7]) {
      const ids = IDS.slice(0, n);
      const rounds = kakehoiRounds(ids, null, 1);
      expect(rounds.length).toBeGreaterThanOrEqual(4);
      for (const id of ids) expect(rounds.filter((r) => r.pointer === id)).toHaveLength(rounds.length / n);
    }
    const teams = { a: "A", b: "B", c: "A", d: "B", e: "A" } as const;
    const rounds = kakehoiRounds(["a", "b", "c", "d", "e"], teams, 1);
    expect(new Set(rounds.flatMap((r) => [r.pointer, ...r.faces])).size).toBe(5);
    for (const r of rounds) expect(teams[r.pointer as "a"]).not.toBe(teams[r.faces[0] as "a"]);
  });

  it("teams save up points together", () => {
    let s = started("kakehoi", 4, "team");
    const g = sk<KakehoiState>(s);
    const [pointer, facer] = kakehoiPickers(g);
    s = face(s, { [pointer]: "up", [facer]: "right" });
    expect(sk<KakehoiState>(s).scores[g.teams![facer]]).toBe(100);
  });
});

describe("手札じゃんけん", () => {
  it("deals three cards each, adds one of your choice and 強制あいこ, and hides them from the other side", () => {
    let s = started("kakejan", 2);
    const dealt = sk<KakejanState>(s).groups[0].sides.flatMap((x) => x.dealt);
    expect([...dealt].sort()).toEqual(["paper", "paper", "rock", "rock", "scissors", "scissors"]);
    s = act(s, "a", { act: "janExtra", hand: "rock" });
    expect(janSideOf(sk<KakejanState>(publicView(s, "b")), "a")).toMatchObject({ dealt: [], extra: null, decided: true });
    s = act(s, "b", { act: "janExtra", hand: "paper" });
    const a = janSideOf(sk<KakejanState>(s), "a")!;
    expect(a.hand.slice(3)).toEqual(["rock", "draw"]);
    expect(janSideOf(sk<KakejanState>(publicView(s, "b")), "a")!.hand).toEqual(["", "", "", "", ""]);
    // Someone just watching sees everything.
    expect(janSideOf(sk<KakejanState>(publicView(s, "zz")), "a")!.hand).toEqual(a.hand);
  });

  it("counts wins, and 強制あいこ always draws", () => {
    let s = started("kakejan", 2);
    s = act(act(s, "a", { act: "janExtra", hand: "rock" }), "b", { act: "janExtra", hand: "scissors" });
    s = act(act(s, "a", { act: "janPick", index: 3 }), "b", { act: "janPick", index: 3 });
    expect(janSideOf(sk<KakejanState>(s), "a")).toMatchObject({ wins: 1, played: ["rock"] });
    s = due(s);
    s = act(act(s, "a", { act: "janPick", index: 3 }), "b", { act: "janPick", index: 0 });
    expect(sk<KakejanState>(s).groups[0].sides.map((x) => x.wins).reduce((x, y) => x + y)).toBe(1);
  });

  it("an odd number of players makes one group of three; a team shares one hand", () => {
    expect(sk<KakejanState>(started("kakejan", 5)).groups.map((g) => g.sides.length)).toEqual([2, 3]);
    let s = started("kakejan", 5, "team");
    expect(sk<KakejanState>(s).groups).toHaveLength(1);
    s = act(s, "a", { act: "janExtra", hand: "rock" });
    s = act(s, "c", { act: "janExtra", hand: "paper" }); // the teammate was first
    expect(janSideOf(sk<KakejanState>(s), "c")!.extra).toBe("rock");
    expect(janSideOf(sk<KakejanState>(publicView(s, "e")), "e")!.dealt).toHaveLength(3);
  });
});
