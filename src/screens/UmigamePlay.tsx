// ウミガメの島: the island board, the race animation, and the result.

import { useEffect, useState } from "react";
import type { RoomProps } from "./RoomScreen";
import { nameOf } from "./common";
import { Watching } from "./PartyPlay";
import { Die } from "./Dice";
import {
  carriedBy,
  destination,
  diceTotal,
  eggTotal,
  LAST_NEST,
  RAFT,
  rankUmigame,
  spaceOf,
  turtlesEach,
  UMIGAME_DICE,
  UMIGAME_LIMIT,
  UMIGAME_SPACES,
  umigameActor,
  umigameOver,
  umigameTurn,
} from "../../shared/umigame";
import type { RoomState, UmigameState } from "../../shared/types";
import { playConfirm, playOut, playSuccess, playTap } from "../sound";
import { UMIGAME_LENGTHS } from "../rules";

const DIE_MS = 700;
/** A quiet phone: after this long, someone else may play the step. */
const STALL_MS = 20_000;
const SHELLS = ["#ff6b4a", "#ffd166", "#3fa7ff", "#ff8fab", "#fffdf6", "#b79bff", "#d99a5f"];

function shellOf(u: UmigameState, player: string): string {
  return SHELLS[u.order.indexOf(player) % SHELLS.length];
}

/** The letter on a player's shell: the first letter of their name, with a number when they have two turtles. */
function markOf(state: RoomState, u: UmigameState, turtle: string): string {
  const owner = u.turtles.find((t) => t.id === turtle)!.owner;
  const mine = u.turtles.filter((t) => t.owner === owner);
  const letter = Array.from(nameOf(state, owner))[0] ?? "";
  return mine.length > 1 ? `${letter}${mine.findIndex((t) => t.id === turtle) + 1}` : letter;
}

function Turtle({ color, mark }: { color: string; mark: string }) {
  return (
    <svg className="turtle" viewBox="0 0 52 36" aria-hidden="true">
      <g stroke="#1e1e24" strokeWidth="2.5" strokeLinejoin="round">
        <path d="M5 27 L1 30 L8 31 Z" fill="#7cc65b" />
        <rect x="10" y="26" width="9" height="8" rx="3" fill="#7cc65b" />
        <rect x="28" y="26" width="9" height="8" rx="3" fill="#7cc65b" />
        <path d="M36 24 C38 14 50 13 50 21 C50 28 42 29 36 29 Z" fill="#7cc65b" />
        <path d="M5 28 C5 -4 41 -4 41 28 Z" fill={color} />
      </g>
      <circle cx="45.5" cy="20" r="1.7" fill="#1e1e24" />
      <text x="23" y="22" textAnchor="middle" fontSize={mark.length > 1 ? 13 : 15} fontWeight="800" fill="#1e1e24">
        {mark}
      </text>
    </svg>
  );
}

function Egg() {
  return (
    <svg className="egg" viewBox="0 0 20 26" aria-hidden="true">
      <path d="M10 2 C15 2 18 11 18 16 C18 21 14.5 24 10 24 C5.5 24 2 21 2 16 C2 11 5 2 10 2 Z" fill="#fffdf6" stroke="#1e1e24" strokeWidth="2.5" />
    </svg>
  );
}

/** Where a space sits on the board, in %. The race goes counterclockwise from the bottom. */
function pointOf(space: number): { x: number; y: number } {
  const a = ((90 - (space - 0.5) * (360 / UMIGAME_SPACES)) * Math.PI) / 180;
  return { x: 50 + 42 * Math.cos(a), y: 53 + 39.5 * Math.sin(a) };
}

type Phase = "dice" | "hop" | "land";

/**
 * Plays each move on this phone: the die stops, the turtles walk, then the eggs appear.
 * The server is already a step ahead, so the screen keeps the old board until the walk ends.
 */
function useRace(u: UmigameState) {
  const [shown, setShown] = useState({ moves: u.moves, board: u.board });
  const [landed, setLanded] = useState({ moves: u.moves, count: u.dice.length });
  const [walk, setWalk] = useState<{ moves: number; phase: Phase; at: number }>({ moves: -1, phase: "dice", at: 0 });

  const moving = u.moves !== shown.moves;
  const last = moving ? u.last : null;
  const dice = last ? last.dice : u.dice;
  const rolling = dice.length > (landed.moves === shown.moves ? landed.count : 0);

  useEffect(() => {
    if (!rolling) return;
    playTap();
    const t = window.setTimeout(() => {
      setLanded({ moves: shown.moves, count: dice.length });
      playConfirm();
    }, DIE_MS);
    return () => window.clearTimeout(t);
  }, [rolling, shown.moves, dice.length]);

  useEffect(() => {
    if (!moving || !u.last) return;
    const finish = () => setShown({ moves: u.moves, board: u.board });
    if (u.moves !== shown.moves + 1) return finish(); // this phone missed a move: just catch up
    if (rolling) return;
    const { from, to, steps, bust, egg } = u.last;
    const timers: number[] = [];
    const at = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
    const hop = steps ? Math.min(190, 2200 / steps) : 0;
    for (let k = 1; k <= steps; k++) {
      at(300 + hop * k, () => {
        setWalk({ moves: u.moves, phase: "hop", at: destination(from, k).to });
        if (k % 2) playTap();
      });
    }
    const arrive = 300 + hop * steps + 200;
    at(arrive, () => {
      setWalk({ moves: u.moves, phase: "land", at: to });
      if (bust) playOut();
      else if (egg) playSuccess();
    });
    at(arrive + (egg ? 1800 : bust ? 1300 : 400), finish);
    return () => timers.forEach((t) => window.clearTimeout(t));
    // Keyed by the move itself: other updates (a rename, someone reconnecting) must not restart the walk.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [u.moves, shown.moves, rolling]);

  const here = moving && walk.moves === u.moves ? walk : null;
  return { board: shown.board, last, dice, rolling, phase: here?.phase ?? ("dice" as Phase), at: here ? here.at : null };
}

function RollingDie({ n, rolling }: { n: number; rolling: boolean }) {
  const [face, setFace] = useState(n);
  useEffect(() => {
    if (!rolling) return setFace(n);
    const t = window.setInterval(() => setFace((f) => 1 + ((f + 1 + Math.floor(Math.random() * 4)) % 6)), 80);
    return () => window.clearInterval(t);
  }, [n, rolling]);
  return (
    <span className={`umi-die ${rolling ? "rolling" : ""}`}>
      <Die n={rolling ? face : n} />
    </span>
  );
}

/** True once nothing has happened for a while. */
function useStalled(step: number): boolean {
  const [stalledAt, setStalledAt] = useState(-1);
  useEffect(() => {
    const t = window.setTimeout(() => setStalledAt(step), STALL_MS);
    return () => window.clearTimeout(t);
  }, [step]);
  return stalledAt === step;
}

export function UmigamePlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const u = g.umigame!;
  const race = useRace(u);
  const { last, dice, rolling } = race;
  const stalled = useStalled(u.step);
  const playing = g.participants.includes(me);
  const moving = last !== null;
  const over = umigameOver(u) && !moving;
  const turn = last ? last.player : umigameTurn(u);
  const actor = umigameActor(u);
  const actorName = nameOf(state, actor);
  const actorOnline = state.players.find((p) => p.id === actor)?.connected ?? false;
  const busy = moving || rolling;

  // Turtles on the move, and the space they have walked to so far.
  const carried = last ? last.carried : u.active ? carriedBy(u.board, u.active) : [];
  const at = race.at;
  const total = diceTotal(dice);
  const active = !moving ? u.active : null;
  const target = active && dice.length > 0 && !rolling ? destination(spaceOf(u.board, active), total * dice.length) : null;

  // Eggs just laid stay on the card until the turtle gets there.
  const laying = last?.egg ?? null;
  const waitingForEgg = laying !== null && race.phase !== "land";
  const card = laying ? laying.value : u.deck[0];
  const cardsLeft = u.deck.length + (laying ? 1 : 0);
  const myEggs = eggTotal(u.eggs[me]) - (waitingForEgg && laying.owner === me ? laying.value : 0);

  const place = (turtle: string) => {
    const ride = moving && at !== null ? carried.indexOf(turtle) : -1;
    const space = ride >= 0 ? at! : spaceOf(race.board, turtle);
    const others = race.board[space].filter((t) => !(moving && at !== null && carried.includes(t)));
    const extra = moving && at === space ? carried.length : 0;
    const height = ride >= 0 ? others.length + ride : others.indexOf(turtle);
    const count = others.length + extra;
    if (space === RAFT) {
      const gap = Math.min(12, 44 / count);
      return { left: `${50 + (height - (count - 1) / 2) * gap}%`, top: "69%", zIndex: 200 + height };
    }
    const p = pointOf(space);
    const lift = height * Math.min(19, 76 / Math.max(1, count - 1));
    return { left: `${p.x}%`, top: `calc(${p.y}% + 9px - ${lift}px)`, zIndex: 300 + Math.round(p.y) * 10 + height };
  };

  const riders = active ? carried.slice(1) : [];
  const ridden = !busy && !over && dice.length > 0 && actor !== turn;

  return (
    <main className="page umigame">
      <div className={`turn-banner ${turn === me && !over ? "mine" : ""}`}>
        {over ? "レース終了！" : turn === me ? "あなたの番！" : `${nameOf(state, turn)} さんの番`}
      </div>

      <div className="umi-scores">
        {u.order.map((id) => (
          <span key={id} className={`umi-score ${id === me ? "me" : ""} ${id === turn && !over ? "now" : ""}`}>
            <i style={{ background: shellOf(u, id) }} />
            <span className="umi-name">{nameOf(state, id)}</span>
            {id === me && (
              <>
                <Egg />
                <b>{myEggs}</b>
              </>
            )}
          </span>
        ))}
      </div>

      <div className="umi-board">
        <div className="umi-island" />
        {Array.from({ length: UMIGAME_SPACES }, (_, i) => i + 1).map((n) => {
          const p = pointOf(n);
          return (
            <span
              key={n}
              className={`umi-space ${n === UMIGAME_SPACES ? "nest" : ""} ${target?.to === n ? "target" : ""}`}
              style={{ left: `${p.x}%`, top: `${p.y}%` }}
            >
              {n}
            </span>
          );
        })}
        <div className={`umi-card ${cardsLeft === 1 ? "final" : ""}`}>
          {cardsLeft > 0 ? (
            <>
              <small>{cardsLeft === 1 ? "最後の巣" : "次のたまご"}</small>
              <strong>
                <Egg />×{card}
              </strong>
              <small>{cardsLeft === 1 ? "取ったら終了" : `カード残り${cardsLeft - 1}枚`}</small>
            </>
          ) : (
            <strong>おしまい</strong>
          )}
        </div>
        <div className="umi-raft">いかだ</div>
        {u.turtles.map((t) => (
          <span
            key={t.id}
            className={`umi-turtle ${carried[0] === t.id && !over ? "active" : ""}`}
            style={place(t.id)}
            role="img"
            aria-label={`${nameOf(state, t.owner)} さんのカメ`}
          >
            <Turtle color={shellOf(u, t.owner)} mark={markOf(state, u, t.id)} />
          </span>
        ))}
        {last && race.phase === "land" && (last.bust || laying) && (
          <div className={`umi-pop ${last.bust ? "bust" : ""}`} role="status">
            {last.bust ? "失敗！いかだへ" : laying!.owner === me ? `あなたに +${laying!.value}個！` : `${nameOf(state, laying!.owner)} さんがゲット！`}
          </div>
        )}
      </div>

      {!over && (
        <div className="umi-dice">
          {Array.from({ length: UMIGAME_DICE }, (_, i) =>
            i < dice.length ? (
              <RollingDie key={i} n={dice[i]} rolling={rolling && i === dice.length - 1} />
            ) : (
              <span key={i} className="umi-die empty" />
            ),
          )}
          <span className="umi-sum" aria-live="polite">
            {dice.length === 0
              ? "合計×個数だけ進む"
              : rolling
                ? "コロコロ…"
                : total > UMIGAME_LIMIT
                  ? `合計${total}で失敗`
                  : `${total}×${dice.length}個＝${total * dice.length}マス`}
          </span>
        </div>
      )}

      {over ? (
        playing && (
          <button className="btn primary big" onClick={() => send({ type: "umigameFinish" })}>
            結果を見る
          </button>
        )
      ) : busy ? null : actor !== me ? (
        <>
          <p className="watch-note">
            {ridden ? `一番上に乗っている ${actorName} さんが、もう1個振るか決めます。` : `${actorName} さんが${u.active ? (dice.length ? "もう1個振るか考えています。" : "サイコロを振ります。") : "動かすカメを選んでいます。"}`}
          </p>
          {playing && (stalled || !actorOnline) && (
            <button className="btn ghost" onClick={() => send({ type: "umigameAuto", step: u.step })}>
              {actorName} さんの代わりに進める
            </button>
          )}
        </>
      ) : !u.active ? (
        <>
          <p className="label">先に動かすカメを選んでね（2匹とも動かします）</p>
          <div className="umi-actions">
            {u.todo.map((t) => {
              const space = spaceOf(u.board, t);
              const on = carriedBy(u.board, t).length - 1;
              return (
                <button key={t} className="btn big" onClick={() => send({ type: "umigamePick", turtle: t, step: u.step })}>
                  <Turtle color={shellOf(u, me)} mark={markOf(state, u, t)} />
                  {space === RAFT ? "いかだ" : `${space}マス目`}
                  {on > 0 && <small>上に{on}匹</small>}
                </button>
              );
            })}
          </div>
        </>
      ) : dice.length === 0 ? (
        <>
          <button className="btn primary big huge" data-sound="none" onClick={() => send({ type: "umigameRoll", step: u.step })}>
            サイコロを振る
          </button>
          {riders.length > 0 && <p className="hint">上に乗られているので、2個目からは一番上の人が決めます。</p>}
        </>
      ) : (
        <>
          {ridden && <p className="label">一番上のあなたが決める番！</p>}
          <div className="umi-actions">
            <button className="btn primary big" data-sound="none" onClick={() => send({ type: "umigameRoll", step: u.step })}>
              もう1個振る
              <small>{total === 1 ? "次は失敗なし" : total === 2 ? "6が出たら失敗" : `${UMIGAME_LIMIT + 1 - total}以上で失敗`}</small>
            </button>
            <button className="btn big" onClick={() => send({ type: "umigameStop", step: u.step })}>
              {total * dice.length}マス進む
              <small>{target?.laid ? "たまごに届く！" : `${target?.to}マス目へ`}</small>
            </button>
          </div>
        </>
      )}
      {!playing && <Watching />}
      <p className="hint">
        {UMIGAME_LENGTHS[u.config.length].name}
        {turtlesEach(u.order.length) === 2 ? "・1人2匹" : ""}。21マス目に着くか通り過ぎると、一番上のカメだけがたまごをもらえます。
      </p>
    </main>
  );
}

export function UmigameResult({ state, me }: RoomProps) {
  const g = state.game!;
  const u = g.umigame!;
  return (
    <>
      <p className="summary">ウミガメの島（{UMIGAME_LENGTHS[u.config.length].name}）のたまごの数</p>
      <ol className="umi-result">
        {rankUmigame(u, g.participants).map(({ id, rank }) => (
          <li key={id} className={`card ${id === me ? "me" : ""}`}>
            <b>{rank}位</b>
            <Turtle color={shellOf(u, id)} mark={Array.from(nameOf(state, id))[0] ?? ""} />
            <span className="who">
              {nameOf(state, id)}
              <small>{u.eggs[id].length ? u.eggs[id].map((v) => (v === LAST_NEST ? "最後の巣7" : v)).join("＋") : "カードなし"}</small>
            </span>
            <strong>
              <Egg />
              {eggTotal(u.eggs[id])}個
            </strong>
          </li>
        ))}
      </ol>
    </>
  );
}
