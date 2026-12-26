import { describe, expect, it } from "vitest";
import { stalledBy } from "./offline";
import { relayTilt } from "./party5";
import { stackX } from "./party6";
import { applyMessage, newRoom, publicView } from "./room";
import { connects, START_WORDS } from "./shiritori";
import { stepOf } from "./step";
import { allReady } from "./testing";
import { MISSION_KINDS, MISSIONS, missionDue, missionPlayer, numberWithin, traitorOutcome, traitorsFor, wrongPairs } from "./traitor";
import { POSE_TOPICS, TRAITOR_MATCH } from "./traitorTopics";
import type { MissionKind, RoomState, SentMessage, TraitorAct, TraitorMission } from "./types";

let seed = 1;
let now = 1_000_000;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const send = (s: RoomState, id: string, m: SentMessage) => applyMessage(s, id, m, { now, rand });
const people = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);
const T = (s: RoomState) => s.game!.traitor!;
const act = (s: RoomState, id: string, a: TraitorAct) => send(s, id, { type: "traitorAct", step: T(s).step, act: a });

function start(n = 4, missions = 3): RoomState {
  let s = newRoom("ABCD", 0);
  for (const id of people(n)) s = send(s, id, { type: "join", playerId: id, name: id });
  s = send(s, "p0", { type: "openSelect" });
  return allReady(send(s, "p0", { type: "selectGame", game: "traitor", config: { missions } }), { now, rand });
}
const rolesSeen = (s: RoomState) => people(T(s).order.length).reduce((r, id) => act(r, id, { do: "ok" }), s);

/** A running mission of this kind. */
function mission(kind: MissionKind, n = 4): RoomState {
  const s = rolesSeen(start(n));
  T(s).missions = [kind, ...MISSION_KINDS.filter((k) => k !== kind).slice(0, 2)];
  return send(s, "p0", { type: "traitorNext" });
}
const M = <K extends MissionKind>(s: RoomState, _kind: K) => T(s).mission as Extract<TraitorMission, { kind: K }>;
const last = (s: RoomState) => T(s).results.at(-1)!;
const tick = (s: RoomState) => {
  now = Math.max(now, missionDue(T(s).mission!));
  return send(s, "p0", { type: "roundTimeUp" });
};
/** Goes round until the mission has a result. */
function until(s: RoomState, move: (s: RoomState, turn: string | null) => RoomState): RoomState {
  for (let i = 0; i < 300 && T(s).stage === "play"; i++) s = move(s, missionPlayer(T(s)));
  expect(T(s).stage).toBe("report");
  return s;
}
const everyone = (s: RoomState, a: (id: string, i: number) => TraitorAct) => T(s).order.reduce((r, id, i) => (T(r).stage === "play" ? act(r, id, a(id, i)) : r), s);

describe("役", () => {
  it("裏切り者は7人まで1人、8人から2人。自分が裏切り者のときだけ見える", () => {
    expect([4, 7, 8, 12].map(traitorsFor)).toEqual([1, 1, 2, 2]);
    const s = start(9);
    const bad = T(s).traitors;
    expect(new Set(bad).size).toBe(2);
    for (const id of [...people(9), null]) expect(T(publicView(s, id)).traitors).toEqual(id && bad.includes(id) ? bad : []);
  });

  it("全員が役を見たらミッションの説明へ。接続切れの人は待たずに進める", () => {
    expect(T(rolesSeen(start())).stage).toBe("brief");
    let s = start();
    for (const id of ["p0", "p1", "p2"]) s = act(s, id, { do: "ok" });
    s = { ...s, players: s.players.map((p) => ({ ...p, connected: p.id !== "p3" })) };
    expect(stalledBy(s)).toEqual(["p3"]);
    expect(T(send(s, "p0", { type: "skipOffline" })).stage).toBe("brief");
  });
});

describe("ミッション", () => {
  it("同じミッションは重ならず、続けて遊ぶと入れ替わる", () => {
    let s = start(4, 5);
    const first = T(s).missions;
    expect(new Set(first).size).toBe(5);
    s = send({ ...s, phase: "result" }, "p0", { type: "openSelect" });
    s = allReady(send(s, "p0", { type: "selectGame", game: "traitor", config: { missions: 5 } }), { now, rand });
    expect(T(s).missions.filter((k) => first.includes(k))).toEqual([]);
  });

  it("2人が同時に「スタート」を押しても1回分だけ進む。始まる前なら変えられる", () => {
    const s = rolesSeen(start());
    const at = stepOf(s);
    const swapped = send(s, "p0", { type: "traitorSwap", at });
    expect(T(s).missions).not.toContain(T(swapped).missions[0]);
    const once = send(s, "p0", { type: "traitorNext", at });
    expect(send(once, "p1", { type: "traitorNext", at })).toBe(once);
  });

  it.each(MISSION_KINDS.flatMap((k) => [4, 5, 8, 12].map((n) => [k, n] as const)))("%s は%i人で、誰も触らなくても時間切れで終わる", (kind, n) => {
    const s = until(mission(kind, n), tick);
    expect(last(s).kind).toBe(kind);
    expect(last(s).note).not.toMatch(/undefined|NaN/);
    expect(MISSIONS[kind].goal(n)).not.toMatch(/undefined|NaN/);
    // Standing still never counts as a success, except in the relay where the ball is simply never dropped.
    if (kind !== "number" && kind !== "sum") expect(last(s).ok).toBe(false);
  });

  /** Everyone doing it right. */
  const good: Record<MissionKind, (n: number) => RoomState> = {
    stop: (n) => until(mission("stop", n), (s, turn) => act(s, turn!, { do: "stop", ms: M(s, "stop").target * 1000 + 200 })),
    pose: (n) => {
      const s = mission("pose", n);
      const { answer } = M(s, "pose");
      return everyone(s, () => ({ do: "pick", value: answer }));
    },
    defuse: (n) => {
      let s = mission("defuse", n);
      const { code } = M(s, "defuse").bomb;
      for (const key of code) s = act(s, "p1", { do: "key", key });
      return act(s, "p2", { do: "code", code });
    },
    sum: (n) => {
      const s = mission("sum", n);
      const { target } = M(s, "sum");
      return everyone(s, (_, i) => ({ do: "pick", value: Math.floor(target / n) + (i < target % n ? 1 : 0) }));
    },
    stack: (n) =>
      until(mission("stack", n), (s, turn) => {
        const { tower } = M(s, "stack");
        now = tower.turnStartAt + 1;
        return act(s, turn!, { do: "drop", x: tower.blocks.at(-1)!.x });
      }),
    match: (n) => until(mission("match", n), (s) => everyoneOnce(s, 0)),
    memory: (n) =>
      until(mission("memory", n), (s, turn) => {
        const m = M(s, "memory");
        const a = m.deck.findIndex((_, i) => !m.open.includes(i));
        const b = m.deck.findIndex((c, i) => i !== a && c.slice(1) === m.deck[a].slice(1));
        return act(act(s, turn!, { do: "pick", value: a }), turn!, { do: "pick", value: b });
      }),
    touch: (n) =>
      until(mission("touch", n), (s, turn) => {
        now = Math.max(now, M(s, "touch").startAt) + 1_000;
        return act(s, turn!, { do: "pick", value: M(s, "touch").next });
      }),
    draw: (n) => {
      let word = "";
      return until(mission("draw", n), (s, turn) => {
        const words = START_WORDS.filter((w) => connects(word || M(s, "draw").chain.startWord, w));
        word = words.find((w) => START_WORDS.some((x) => connects(w, x))) ?? words[0] ?? "ごりら";
        return act(s, turn!, { do: "draw", image: "data:image/png;base64,AA", word });
      });
    },
    number: (n) => {
      let s = mission("number", n);
      const { numbers } = M(s, "number");
      s = act(s, "p0", { do: "order", order: [...people(n)].sort((a, b) => numbers[b] - numbers[a]) });
      return everyone(s, () => ({ do: "ok" }));
    },
    mash: (n) => {
      const s = mission("mash", n);
      now = M(s, "mash").endsAt;
      return everyone(s, () => ({ do: "pick", value: 80 }));
    },
    average: (n) => {
      const s = mission("average", n);
      const { answer } = M(s, "average");
      return everyone(s, (_, i) => ({ do: "pick", value: answer * (i % 2 ? 1.2 : 0.8) }));
    },
    count: (n) => {
      let s = mission("count", n);
      now = M(s, "count").startAt;
      for (const id of people(n)) {
        now += 600;
        s = act(s, id, { do: "tap" });
      }
      return s;
    },
    stroop: (n) =>
      until(mission("stroop", n), (s, turn) => {
        now = M(s, "stroop").showAt + 500;
        return act(s, turn!, { do: "color", color: M(s, "stroop").q.ink });
      }),
    tilt: (n) => until(mission("tilt", n), (s, turn) => (M(s, "tilt").startAt ? tick(s) : act(s, turn!, { do: "begin" }))),
  };
  const everyoneOnce = (s: RoomState, value: number) => {
    const step = T(s).step;
    return people(T(s).order.length).reduce((r, id) => send(r, id, { type: "traitorAct", step, act: { do: "pick", value } }), s);
  };

  it.each(MISSION_KINDS.filter((k) => k !== "draw").flatMap((k) => [4, 7, 12].map((n) => [k, n] as const)))("%s は%i人で、うまくやれば成功する", (kind, n) => {
    const s = good[kind](n);
    expect([T(s).stage, last(s).ok, last(s).note]).toEqual(["report", true, last(s).note]);
  });

  it("絵しりとりリレーは、6人までが1枚ずつ描く", () => {
    const s = good.draw(8);
    expect(last(s).rows).toHaveLength(6);
    const report = T(publicView(s, "p0")).mission as Extract<TraitorMission, { kind: "draw" }>;
    expect(report.chain.turns.every((x) => x.word)).toBe(true);
  });

  it("裏切り者1人の普通のミスで失敗にできる", () => {
    const stop = until(mission("stop"), (s, turn) => act(s, turn!, { do: "stop", ms: M(s, "stop").target * 1000 + (turn === "p0" ? 1100 : 300) }));
    expect(last(stop).ok).toBe(false);
    const color = until(mission("stroop"), (s, turn) => {
      const { q, showAt } = M(s, "stroop");
      now = showAt + 500;
      return act(s, turn!, { do: "color", color: turn === "p0" ? q.word : q.ink });
    });
    expect(last(color).ok).toBe(false);
    expect(last(color).rows.filter((r) => r.bad).map((r) => r.id)).toEqual(["p0"]);
  });

  it("かぶらずカウントは、ほぼ同時に押すと数え直し、3回目で失敗", () => {
    let s = mission("count");
    for (let i = 0; i < 3; i++) {
      now = M(s, "count").startAt + 1;
      s = act(s, "p0", { do: "tap" });
      now += 200;
      s = act(s, "p1", { do: "tap" });
    }
    expect(last(s).ok).toBe(false);
    expect(last(s).rows.filter((r) => r.bad).map((r) => r.id).sort()).toEqual(["p0", "p1"]);
  });

  it("数字タッチリレーは、まちがえると残り時間が2秒減る", () => {
    let s = mission("touch");
    const m = M(s, "touch");
    now = m.startAt;
    s = act(s, missionPlayer(T(s))!, { do: "pick", value: 9 });
    expect(M(s, "touch").endsAt).toBe(m.endsAt - 2_000);
    const other = people(4).find((id) => id !== missionPlayer(T(s)))!;
    expect(M(act(s, other, { do: "pick", value: 1 }), "touch").next).toBe(1);
  });

  it("積み木リレーは、別の人や終わった番の操作では落ちない", () => {
    const s = mission("stack");
    const { tower } = M(s, "stack");
    now = tower.turnStartAt + 300;
    const x = stackX(300, 60, tower.periodMs);
    const other = T(s).order.find((id) => id !== missionPlayer(T(s)))!;
    expect(M(act(s, other, { do: "drop", x }), "stack").tower.turn).toBe(0);
    const step = T(s).step;
    const once = act(s, missionPlayer(T(s))!, { do: "drop", x: 20 });
    expect(send(once, missionPlayer(T(once))!, { type: "traitorAct", step, act: { do: "drop", x: 20 } }).game).toEqual(once.game);
  });

  it("価値観ナンバーは、逆の組を数える", () => {
    expect(wrongPairs(["a", "b", "c"], { a: 90, b: 50, c: 10 })).toBe(0);
    expect(wrongPairs(["b", "c", "a"], { a: 90, b: 50, c: 10 })).toBe(2);
    expect(numberWithin(4)).toBe(1);
  });

  it("傾けバランスリレーの玉は、番の人から見ている人へ送る", () => {
    let s = mission("tilt");
    const turn = missionPlayer(T(s))!;
    s = act(s, turn, { do: "begin" });
    const pos = { x: 0.1, y: 0.2, wind: 1 };
    expect(relayTilt(s, turn, pos)!.to.sort()).toEqual(people(4).filter((id) => id !== turn));
    expect(relayTilt(s, people(4).find((id) => id !== turn)!, pos)).toBeNull();
  });
});

describe("秘密", () => {
  const seen = (s: RoomState, id: string) => T(publicView(s, id)).mission!;
  it("答えやほかの人の選択は、ミッション中のスマホに送らない", () => {
    let s = mission("pose");
    const { posers, answer } = M(s, "pose");
    const guesser = people(4).find((id) => !posers.includes(id))!;
    s = act(s, guesser, { do: "pick", value: 0 });
    expect(seen(s, posers[0])).toMatchObject({ answer, picks: {}, decided: [guesser] });
    expect(seen(s, guesser)).toMatchObject({ answer: -1, picks: { [guesser]: 0 } });

    const defuse = seen(mission("defuse"), "p1") as Extract<TraitorMission, { kind: "defuse" }>;
    expect([defuse.bomb.code, Object.keys(defuse.bomb.hints)]).toEqual(["", ["p1"]]);
    expect(seen(mission("number"), "p1")).toSatisfy((m: { numbers: object }) => Object.keys(m.numbers).join() === "p1");
    expect(seen(mission("average"), "p1")).toMatchObject({ answer: -1 });
    expect(seen(mission("memory"), "p1")).toSatisfy((m: { deck: string[] }) => m.deck.every((c) => c === ""));
    const sum = everyone(mission("sum", 5), () => ({ do: "pick", value: 1 }));
    expect(seen(sum, "p1")).toMatchObject({ sums: [5], log: [], picks: {} });
  });

  it("爆弾解除のあとも、誰がどのヒントを持っていたかは送らない", () => {
    const s = until(mission("defuse"), tick);
    expect(T(publicView(s, "p1")).mission).toBeNull();
  });
});

describe("投票と勝ち負け", () => {
  /** Missions with these results, then the vote (if it comes to one). */
  function toVote(results: boolean[], n = 5, missions = results.length > 3 ? 5 : 3): RoomState {
    let s = rolesSeen(start(n, missions));
    for (const ok of results) {
      s = until(send(s, "p0", { type: "traitorNext" }), tick);
      last(s).ok = ok;
      s = send(s, "p0", { type: "traitorNext" });
    }
    if (s.phase === "result") return s;
    expect(T(s).stage).toBe("talk");
    return send(s, "p0", { type: "traitorNext" });
  }
  const vote = (s: RoomState, target: string, spare: string) => people(T(s).order.length).reduce((r, id) => act(r, id, { do: "vote", target: id === target ? spare : target }), s);

  const other = (s: RoomState) => T(s).order.find((id) => !T(s).traitors.includes(id))!;

  it.each([[[false, false]], [[true, false, false]], [[false, false, false]], [[true, true, false, false, false]]])("%j: 失敗が多ければ、すぐ投票へ。当てれば仲間、外せば裏切り者の勝ち", (results) => {
    const s = results.length === 3 && results.every((r) => !r) ? toVote(results, 5, 5) : toVote(results);
    const [bad] = T(s).traitors;
    const caught = vote(s, bad, other(s));
    expect(traitorOutcome(T(caught))).toEqual({ caught: true, cleared: false, friendsWin: true });
    expect(caught.game!.result!.losers).toEqual([bad]);
    expect(caught.stats[bad].games!.traitor).toBe(1);
    const missed = vote(s, other(s), bad);
    expect(traitorOutcome(T(missed)).friendsWin).toBe(false);
    expect(missed.game!.result!.winners).toEqual([bad]);
    expect(missed.game!.result!.losers).toHaveLength(4);
  });

  it.each([[[true, true], 3], [[false, true, true], 3], [[true, false, true, true], 5]] as const)("%j: 成功が多ければ、投票なしで仲間の勝ち", (results, missions) => {
    const end = toVote([...results], 5, missions);
    expect(end.phase).toBe("result");
    expect(traitorOutcome(T(end))).toEqual({ caught: false, cleared: true, friendsWin: true });
    expect(end.game!.result!.losers).toEqual(T(end).traitors);
  });

  it("どちらも足りないうちは、次のミッションへ進む", () => {
    let s = rolesSeen(start(5));
    for (const ok of [true, false]) {
      s = until(send(s, "p0", { type: "traitorNext" }), tick);
      last(s).ok = ok;
      s = send(s, "p0", { type: "traitorNext" });
    }
    expect(T(s)).toMatchObject({ stage: "brief", index: 2 });
  });

  it("同数なら1回だけ決選投票、また同数なら逃げ切り。途中の票は他の人に見えない", () => {
    let s = toVote([true, false, false], 4);
    const tie = (r: RoomState) => [["p0", "p1"], ["p1", "p0"], ["p2", "p1"], ["p3", "p0"]].reduce((x, [id, target]) => act(x, id, { do: "vote", target }), r);
    expect(T(publicView(act(s, "p0", { do: "vote", target: "p1" }), "p2")).votes).toEqual({ p0: "" });
    s = tie(s);
    expect(T(s).runoff!.sort()).toEqual(["p0", "p1"]);
    expect(T(act(s, "p0", { do: "vote", target: "p2" })).votes).toEqual({});
    s = tie(s);
    expect([s.phase, T(s).votedOut]).toEqual(["result", null]);
    expect(traitorOutcome(T(s)).friendsWin).toBe(false);
  });
});

describe("お題", () => {
  it("どちらも100個を超え、重複がない", () => {
    const poses = POSE_TOPICS.flat();
    expect(poses.length).toBeGreaterThan(100);
    expect(new Set(poses).size).toBe(poses.length);
    for (const set of POSE_TOPICS) expect(set).toHaveLength(6);
    expect(TRAITOR_MATCH.length).toBeGreaterThanOrEqual(100);
    expect(new Set(TRAITOR_MATCH.map((x) => x.q)).size).toBe(TRAITOR_MATCH.length);
    for (const { choices } of TRAITOR_MATCH) expect(new Set(choices).size).toBe(4);
  });
});
