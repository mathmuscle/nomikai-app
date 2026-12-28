import { describe, expect, it } from "vitest";
import { GAMES } from "../src/games";
import { listRules, pointsFor, rulesFor } from "../src/rules";
import { manyCanLose } from "./draw";
import { canChooseOneLoss, ONE_LOSS_DEFAULT } from "./oneloss";
import { NG_UNDO_MS } from "./party";
import { CLAP_BEAT_MS, CLAP_PRACTICE_BEATS, clapPracticeEnd } from "./rhythm";
import { applyMessage, newRoom } from "./room";
import { onReveal } from "./reveal";
import { limitWho, moji2Turn, moji2Who, skDue, taku2Right, taku2Who, type LimitState, type Moji2State, type Taku2State } from "./shinken";
import { allReady } from "./testing";
import type { ClientMessage, GameSpec, GameType, Hand, RoomState } from "./types";

const four = ["a", "b", "c", "d"];

class Room {
  now = 1_000_000;
  s: RoomState = newRoom("ABCD", 0);
  constructor(readonly spec: GameSpec, on?: boolean, team = false) {
    for (const n of four) this.send(n, { type: "join", playerId: n, name: n });
    if (team) four.forEach((n, i) => this.send(n, { type: "setTeam", team: i % 2 ? "B" : "A" }));
    this.send("a", { type: "openEntry", sameGame: false });
    this.send("a", { type: "toSelect" });
    this.send("a", { type: "selectGame", ...spec });
    if (on !== undefined) this.send("b", { type: "oneLoss", on });
    this.ready();
  }
  ready() {
    this.s = allReady(this.s, { now: this.now, rand: () => 0.4 });
  }
  send(id: string, msg: ClientMessage) {
    this.s = applyMessage(this.s, id, msg, { now: this.now, rand: () => 0.4 });
  }
  /** Whatever comes next at that time: 次へ on what is on show, or else a timer runs out. */
  tick(at: number) {
    this.now = Math.max(this.now, at);
    this.send("a", { type: onReveal(this.g) ? "revealNext" : "roundTimeUp" });
  }
  get g() {
    return this.s.game!;
  }
  /** Over, with this one person losing and everyone else winning. */
  lost(id: string) {
    expect(this.s.phase).toBe("result");
    expect(this.g.result!.losers).toEqual([id]);
    expect([...this.g.result!.winners].sort()).toEqual(four.filter((x) => x !== id));
  }
}

const plain = (game: GameType) => ({ game, config: {} }) as unknown as GameSpec;
const survival = (game: "moji2" | "taku2" | "limit") => ({ game, config: { mode: "solo", n: 5 } }) as unknown as GameSpec;

describe("1人負けたら終わり: 選び方", () => {
  it("最初の設定は、おすすめの7つだけ「1人負けたら終わり」", () => {
    const on = Object.entries(ONE_LOSS_DEFAULT).filter(([, v]) => v).map(([k]) => k);
    expect(on.sort()).toEqual(["clap", "hikari", "limit", "moji2", "nana", "ngword", "tilt"]);
    expect(new Room({ game: "ngword", config: { minutes: 10 } }).g.oneLoss).toBe(true);
    expect(new Room(plain("maru")).g.oneLoss).toBe(false);
  });

  it("選んだ設定は、部屋がゲームごとに覚える", () => {
    const r = new Room(plain("hikari"), false);
    expect(r.g.oneLoss).toBe(false);
    r.send("a", { type: "closeRound" });
    r.send("a", { type: "openEntry", sameGame: false });
    r.send("a", { type: "toSelect" });
    r.send("a", { type: "selectGame", ...plain("hikari") });
    r.ready();
    expect(r.g.oneLoss).toBe(false);
    expect(r.s.settings.oneLoss).toEqual({ hikari: false });
  });

  it("チーム戦と、選べないゲームでは効かない", () => {
    expect(new Room({ game: "tilt", config: { mode: "team" } }, true, true).g.oneLoss).toBe(false);
    expect(new Room({ game: "janken", config: { rule: "lose" } }, true).g.oneLoss).toBe(false);
    expect(new Room(plain("bingo"), true).s.settings.oneLoss).toBeUndefined();
  });
});

describe("1人負けたら終わり: ゲームごと", () => {
  it("NGワード: 取り消せる間があり、そのあとで終わる", () => {
    const r = new Room({ game: "ngword", config: { minutes: 10 } });
    r.send("a", { type: "ngOut", target: "b" });
    expect(r.s.phase).toBe("playing");
    r.send("a", { type: "ngOut", target: "c" });
    expect(r.g.ngword!.out.map((o) => o.playerId)).toEqual(["b"]);
    r.send("c", { type: "ngUndo", target: "b" });
    r.tick(r.now + NG_UNDO_MS * 2);
    expect(r.s.phase).toBe("playing");
    r.send("a", { type: "ngOut", target: "c" });
    r.tick(r.now + NG_UNDO_MS - 1);
    expect(r.s.phase).toBe("playing");
    r.tick(r.now + 1);
    r.lost("c");
  });

  it.each([true, false])("七並べ: 4回目のパスでアウト（1人負けたら終わり: %s）", (on) => {
    const r = new Room(plain("nana"), on);
    const id = r.g.nana!.turn;
    r.g.nana!.passes[id] = 3;
    r.send(id, { type: "nanaPass" });
    if (on) r.lost(id);
    else expect(r.s.phase).toBe("playing");
  });

  it("手拍子リレー: たたかなかった人が出たら終わる", () => {
    const r = new Room(plain("clap"));
    const start = r.g.clap!.startAt;
    r.now = clapPracticeEnd(r.g.clap!);
    for (const n of four) r.send(n, { type: "clapPractice", taps: Array.from({ length: CLAP_PRACTICE_BEATS }, (_, i) => start + i * CLAP_BEAT_MS) });
    for (let i = 0; i < 40 && r.s.phase === "playing"; i++) r.tick(r.now + 1000);
    r.lost(r.g.clap!.outs[0].id);
    expect(r.g.clap!.outs).toHaveLength(1);
  });

  it("手拍子リレー: 接続切れで抜けただけなら続ける", () => {
    const r = new Room(plain("clap"));
    r.g.clap!.stage = "out";
    r.g.clap!.outs = [{ id: "b", why: "away" }];
    r.g.clap!.alive = ["a", "c", "d"];
    r.tick(r.now + 60_000);
    expect(r.s.phase).toBe("playing");
  });

  it("光った順タッチ: 間違えた人が出たら終わる", () => {
    const r = new Room(plain("hikari"));
    const h = r.g.hikari!;
    r.now = h.tapAt + 1000;
    for (const id of ["a", "b", "c"]) r.send(id, { type: "hikariTap", index: 0, taps: h.order });
    r.send("d", { type: "hikariTap", index: 0, taps: [(h.order[0] + 1) % 4] });
    r.tick(r.g.hikari!.endsAt);
    r.tick(r.g.hikari!.endsAt);
    r.lost("d");
  });

  it("傾けバランス: 1人落としたら終わる", () => {
    const r = new Room({ game: "tilt", config: { mode: "solo" } });
    r.send("a", { type: "tiltGo" });
    r.now = r.g.tilt!.startAt + 2000;
    r.send("c", { type: "tiltFall" });
    r.lost("c");
  });

  it("頭2文字リレー: 取り消せて、取り消さなければ終わる", () => {
    const r = new Room(survival("moji2"));
    const g = () => r.g.sk as Moji2State;
    const out = () => {
      r.now = g().startAt + 100;
      const turn = moji2Turn(g(), r.now);
      const id = moji2Who(g(), turn)!;
      r.send("a", { type: "sk", seq: g().seq, act: { act: "mojiOut", id, turn } });
      return id;
    };
    out();
    r.send("a", { type: "sk", seq: g().seq, act: { act: "mojiUndo" } });
    expect(g().stage).toBe("play");
    const id = out();
    r.tick(skDue(g()));
    r.lost(id);
  });

  it("文字数しばりしりとり: 1人言えなければ終わる。言えたら続く", () => {
    const r = new Room(survival("limit"));
    const g = () => r.g.sk as LimitState;
    r.tick(skDue(g()));
    r.send("a", { type: "sk", seq: g().seq, act: { act: "limit", ok: true } });
    expect(r.s.phase).toBe("playing");
    while (g().stage !== "turn") r.tick(skDue(g()));
    const id = limitWho(g())!;
    r.send("a", { type: "sk", seq: g().seq, act: { act: "limit", ok: false } });
    r.tick(skDue(g()));
    r.lost(id);
  });

  it("勝ち残り2択: 選べば、1人間違えたら終わる", () => {
    const r = new Room(survival("taku2"), true);
    const g = () => r.g.sk as Taku2State;
    r.tick(skDue(g()));
    const id = taku2Who(g())!;
    r.send(id, { type: "sk", seq: g().seq, act: { act: "takuPick", side: taku2Right(r.g.sk as Taku2State) === 0 ? 1 : 0 } });
    r.tick(skDue(g()));
    r.lost(id);
  });

  it("○×サバイバル: 選べば、だれかが間違えた問題で終わる", () => {
    const r = new Room(plain("maru"), true);
    const m = r.g.maru!;
    for (const id of four) r.send(id, { type: "maruAnswer", value: id === "b" ? !m.items[0].a : m.items[0].a });
    r.tick(r.g.maru!.endsAt);
    r.tick(r.g.maru!.endsAt);
    r.lost("b");
  });

  it("ジャンケン大会: 選べば、勝ち負けがついたら終わる。あいこはやり直し", () => {
    const r = new Room({ game: "janken", config: { rule: "win" } }, true);
    const play = (hands: Record<string, Hand>) => {
      for (const id of four) r.send(id, { type: "jankenHand", hand: hands[id] });
      r.send("a", { type: "jankenNext" });
    };
    play({ a: "rock", b: "rock", c: "rock", d: "rock" });
    expect(r.s.phase).toBe("playing");
    play({ a: "rock", b: "rock", c: "rock", d: "scissors" });
    r.lost("d");
  });
});

describe("1人負けたら終わり: ルールの文", () => {
  const specs: GameSpec[] = [
    ...Object.keys(ONE_LOSS_DEFAULT).map((game) => ({ game, config: { mode: "solo", rule: "win" } }) as unknown as GameSpec),
    { game: "janken", config: { rule: "win", oya: true } },
  ];
  it.each(specs.map((s) => [s.game, s] as const))("%s: 最後の1人まで続ける説明が残らない", (_game, spec) => {
    const text = rulesFor(spec, 5, true).join("");
    const points = pointsFor(spec, true);
    expect(text).not.toBe(rulesFor(spec, 5).join(""));
    expect(text).toContain("終わり");
    for (const t of [text, points?.join("") ?? ""]) expect(t).not.toMatch(/最後の1人|最後まで残った|最初に脱落|最初に抜けた|復活|3人とも/);
    if (points) expect(points).toHaveLength(3);
    if (points) expect(points.join("")).toContain("終わ");
  });

  it("選べるゲームだけ、ゲーム一覧に終わり方が出る", () => {
    for (const g of GAMES) expect(listRules(g.id).some((r) => r.label?.startsWith("選べる終わり方")), g.id).toBe(g.id in ONE_LOSS_DEFAULT);
  });

  it("必ず1人しか負けないときは、罰ゲームの人数を選ばせない", () => {
    const ng: GameSpec = { game: "ngword", config: { minutes: 10 } };
    expect(manyCanLose(ng, true)).toBe(false);
    expect(manyCanLose(ng)).toBe(true);
    expect(manyCanLose(plain("hikari"), true)).toBe(true); // people can miss at the same time
    expect(canChooseOneLoss({ game: "ngword", config: { minutes: 10, mode: "secret" } })).toBe(false);
  });
});
