// Play and result screens for スマホ積み木, スロット勝負, だるまさんストップ, 後出しジャンケン and みんなで神経衰弱.

import { useEffect, useRef, useState } from "react";
import type { RoomProps } from "./RoomScreen";
import { nameOf } from "./common";
import { Watching } from "./PartyPlay";
import { Scoreboard, useMsLeft } from "./PartyPlay3";
import { HAND_LABEL, useTimeUp } from "./PartyPlay4";
import {
  DARUMA_GOAL,
  darumaGreen,
  darumaSince,
  memoryPairs,
  memoryTurn,
  SLOT_SPINS,
  SLOT_SYMBOLS,
  slotScore,
  slotTotal,
  stackHeight,
  stackHolder,
  stackTeamOf,
  stackX,
} from "../../shared/party6";
import type { Hand, StackState, Team } from "../../shared/types";
import { playConfirm, playCymbal, playOut, playSuccess, playTap } from "../sound";

/** Sends roundTimeUp shortly after `due`, then every 2 seconds while it stays due. */
export function useDue(due: number, send: RoomProps["send"]) {
  useEffect(() => {
    if (!due) return;
    const first = window.setTimeout(() => send({ type: "roundTimeUp" }), Math.max(0, due - Date.now()) + 300);
    const again = window.setInterval(() => {
      if (Date.now() > due) send({ type: "roundTimeUp" });
    }, 2000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(again);
    };
  }, [due, send]);
}

// ---------------- スマホ積み木 ----------------

const STACK_SHOWN = 9;

/** One tower with its moving block. `onDrop` is set only on the phone of whoever's turn it is. */
function StackArena(props: { state: RoomProps["state"]; tower: StackState; teamOf: (id: string) => Team | null; onDrop?: (x: number) => void; small?: boolean }) {
  const { state, tower: st, teamOf, onDrop, small } = props;
  const top = st.blocks[st.blocks.length - 1];
  const movingRef = useRef<HTMLDivElement>(null);
  const [sentTurn, setSentTurn] = useState(-1);

  useEffect(() => {
    let raf = 0;
    const step = () => {
      const el = movingRef.current;
      if (el) el.style.left = `${stackX(Date.now() - st.turnStartAt, top.w, st.periodMs)}%`;
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [st.turnStartAt, top.w, st.periodMs]);

  const drop = () => {
    if (!onDrop || sentTurn === st.turn || Date.now() < st.turnStartAt) return;
    setSentTurn(st.turn);
    onDrop(stackX(Date.now() - st.turnStartAt, top.w, st.periodMs));
  };

  const shown = st.blocks.slice(-STACK_SHOWN);
  const teamClass = (id: string) => {
    const t = teamOf(id);
    return t ? `team-${t}` : "";
  };
  return (
    <button className={`stack-arena ${onDrop ? "mine" : ""}`} data-sound="none" onPointerDown={drop} disabled={!onDrop}>
      {!st.collapsed && <div ref={movingRef} className="stack-block moving" style={{ width: `${top.w}%`, bottom: `${shown.length * 34}px` }} />}
      {shown.map((b, i) => (
        <div key={st.blocks.length - shown.length + i} className={`stack-block ${b.perfect ? "perfect" : ""} ${teamClass(b.by)}`} style={{ left: `${b.x}%`, width: `${b.w}%`, bottom: `${i * 34}px` }}>
          {b.by && !small && <span>{nameOf(state, b.by)}</span>}
        </div>
      ))}
    </button>
  );
}

/** A sound each time this tower grows. */
function useStackSound(st: StackState | undefined) {
  const height = st?.blocks.length ?? 0;
  useEffect(() => {
    if (!st || height <= 1) return;
    (st.blocks[height - 1].perfect ? playSuccess : playTap)();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [height]);
}

export function StackPlay(props: RoomProps) {
  return props.state.game!.stackRace ? <StackRacePlay {...props} /> : <StackOnePlay {...props} />;
}

function StackOnePlay({ state, me, send }: RoomProps) {
  const st = state.game!.stack!;
  const holder = stackHolder(st);
  const mine = holder === me;
  const team = stackTeamOf(st, holder);
  const myTeam = stackTeamOf(st, me);
  const left = Math.ceil(useMsLeft(st.turnEndsAt) / 1000);
  useDue(st.turnEndsAt, send);
  useStackSound(st);

  return (
    <main className="page stack-game">
      <div className="draw-head">
        <p className="label">{stackHeight(st)}段目まで</p>
        <span className={`timer ${left <= 3 ? "hurry" : ""}`}>{left}</span>
      </div>
      <div className={`turn-banner ${mine ? "mine" : ""}`}>
        {team && <span className={`team-dot team-${team}`}>{team}</span>}
        {mine ? "あなたの番！タップで落とす" : `${nameOf(state, holder)} さんの番`}
      </div>
      <StackArena state={state} tower={st} teamOf={(id) => stackTeamOf(st, id)} onDrop={mine ? (x) => send({ type: "stackDrop", x }) : undefined} />
      <p className="hint">はみ出した分は削れて細くなります。ぴったり重ねると削れません。下の段から外したら崩れて{st.teams ? "チーム全員の" : ""}負け。</p>
      {st.teams ? (
        <>
          <p className="hint">AとBが交互に積みます。</p>
          {st.teams.map((t) => (
            <StackMembers key={t.team} state={state} team={t.team} members={t.members} mine={t.team === myTeam} />
          ))}
        </>
      ) : (
        <p className="hint">順番：{st.order.map((id) => nameOf(state, id)).join(" → ")}</p>
      )}
    </main>
  );
}

function StackMembers({ state, team, members, mine }: { state: RoomProps["state"]; team: Team; members: string[]; mine: boolean }) {
  return (
    <p className="hint">
      <span className={`team-dot team-${team}`}>{team}</span> {members.map((id) => nameOf(state, id)).join(" → ")}
      {mine ? "（あなたのチーム）" : ""}
    </p>
  );
}

/** Both teams build at once. Your own tower comes first and larger; people watching see both the same size. */
function StackRacePlay({ state, me, send }: RoomProps) {
  const { towers } = state.game!.stackRace!;
  const own = towers.find((t) => t.tower.order.includes(me));
  const shown = own ? [own, ...towers.filter((t) => t !== own)] : towers;
  const standing = towers.filter((t) => !t.tower.collapsed);
  useDue(Math.min(...standing.map((t) => t.tower.turnEndsAt)), send);
  useStackSound(own?.tower);
  const mine = !!own && !own.tower.collapsed && stackHolder(own.tower) === me;
  const left = Math.ceil(useMsLeft((own && !own.tower.collapsed ? own : standing[0]).tower.turnEndsAt) / 1000);

  const banner = !own
    ? "高く積んだチームの勝ち"
    : own.tower.collapsed
      ? "崩れた！相手チームを待っています"
      : mine
        ? "あなたの番！タップで落とす"
        : `${nameOf(state, stackHolder(own.tower))} さんの番`;
  return (
    <main className="page stack-game">
      <div className="draw-head">
        <p className="label">{own ? `あなたはチーム${own.team}` : "観戦中"}</p>
        <span className={`timer ${left <= 3 ? "hurry" : ""}`}>{left}</span>
      </div>
      <div className={`turn-banner ${mine ? "mine" : ""}`}>{banner}</div>
      <div className={`stack-race ${own ? "own" : ""}`}>
        {shown.map(({ team, tower }) => (
          <div key={team}>
            <p className="stack-race-head">
              <span className={`team-dot team-${team}`}>{team}</span> {stackHeight(tower)}段{tower.collapsed ? "で崩れた" : ""}
            </p>
            <StackArena
              state={state}
              tower={tower}
              teamOf={() => team}
              small={!!own && own.team !== team}
              onDrop={mine && own.team === team ? (x) => send({ type: "stackDrop", x }) : undefined}
            />
          </div>
        ))}
      </div>
      <p className="hint">はみ出した分は削れて細くなります。ぴったり重ねると削れません。崩れるまでに高く積んだチームの勝ち。</p>
      {shown.map(({ team, tower }) => (
        <StackMembers key={team} state={state} team={team} members={tower.order} mine={own?.team === team} />
      ))}
    </main>
  );
}

export function StackResult({ state }: RoomProps) {
  const { stack: st, stackRace: race, result } = state.game!;
  if (race) {
    const winner = race.towers.find((t) => result!.winners.includes(t.tower.order[0]));
    return (
      <>
        <p className="summary">{race.towers.map((t) => `チーム${t.team} ${stackHeight(t.tower)}段`).join("、")}</p>
        <p className="summary">{winner ? `チーム${winner.team}の勝ち！` : "引き分け"}</p>
      </>
    );
  }
  if (!st) return null;
  const lost = st.collapsed && stackTeamOf(st, st.collapsed.id);
  return (
    <>
      <p className="summary">
        {st.collapsed ? `${nameOf(state, st.collapsed.id)} さんが崩した！` : "崩れずに終わりました"}（{stackHeight(st)}段）
      </p>
      {lost && <p className="summary">チーム{lost === "A" ? "B" : "A"}の勝ち！</p>}
    </>
  );
}

// ---------------- スロット勝負 ----------------

const REEL_STRIPS = [
  ["7", "ベル", "スイカ", "チェリー", "BAR", "リプレイ", "ベル", "スイカ", "リプレイ"],
  ["BAR", "スイカ", "7", "リプレイ", "ベル", "チェリー", "スイカ", "リプレイ", "ベル"],
  ["リプレイ", "7", "チェリー", "ベル", "スイカ", "BAR", "リプレイ", "ベル", "スイカ"],
];
const REEL_MS = 110;

export function SlotPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const sl = g.slot!;
  const playing = g.participants.includes(me);
  const mySpins = sl.spins[me] ?? [];
  const [spinning, setSpinning] = useState([false, false, false]);
  const [pos, setPos] = useState([0, 0, 0]);
  const stopped = useRef<number[] | null>(null);
  const startedAt = useRef(0);

  useEffect(() => {
    if (!spinning.some(Boolean)) return;
    const t = window.setInterval(() => {
      const k = Math.floor((Date.now() - startedAt.current) / REEL_MS);
      setPos((p) => p.map((v, i) => (spinning[i] ? (k + i * 3) % REEL_STRIPS[i].length : v)));
    }, 40);
    return () => window.clearInterval(t);
  }, [spinning]);

  const start = () => {
    startedAt.current = Date.now();
    stopped.current = [-1, -1, -1];
    setSpinning([true, true, true]);
  };
  const stop = (i: number) => {
    const k = Math.floor((Date.now() - startedAt.current) / REEL_MS);
    const at = (k + i * 3) % REEL_STRIPS[i].length;
    const next = [...spinning];
    next[i] = false;
    setPos((p) => p.map((v, j) => (j === i ? at : v)));
    stopped.current![i] = at;
    setSpinning(next);
    playTap();
    if (!next.some(Boolean)) {
      const reels = stopped.current!.map((a, j) => REEL_STRIPS[j][a]);
      (slotScore(reels) >= 20 ? playCymbal : slotScore(reels) > 0 ? playSuccess : playOut)();
      send({ type: "slotResult", reels });
    }
  };

  const busy = spinning.some(Boolean);
  const last = mySpins[mySpins.length - 1];
  const sym = (i: number, off: number) => REEL_STRIPS[i][(pos[i] + off + REEL_STRIPS[i].length) % REEL_STRIPS[i].length];
  return (
    <main className="page slot-game">
      <h2 className="page-title">スロット勝負</h2>
      {!playing ? (
        <Watching />
      ) : (
        <>
          <p className="label">
            {Math.min(mySpins.length + (busy ? 1 : 0), SLOT_SPINS)} / {SLOT_SPINS} 回目・合計 {slotTotal(mySpins)}点
          </p>
          <div className="slot-machine card">
            {[0, 1, 2].map((i) => (
              <div key={i} className={`slot-reel ${spinning[i] ? "spinning" : ""}`}>
                <span className="slot-sym dim">{sym(i, -1)}</span>
                <span className={`slot-sym main sym-${SLOT_SYMBOLS.indexOf(sym(i, 0))}`}>{sym(i, 0)}</span>
                <span className="slot-sym dim">{sym(i, 1)}</span>
              </div>
            ))}
          </div>
          {busy ? (
            <div className="slot-stops">
              {[0, 1, 2].map((i) => (
                <button key={i} className="btn big" data-sound="none" disabled={!spinning[i]} onClick={() => stop(i)}>
                  ストップ
                </button>
              ))}
            </div>
          ) : mySpins.length < SLOT_SPINS ? (
            <button className="btn primary big huge" onClick={start}>
              {mySpins.length === 0 ? "スタート" : "もう一回まわす"}
            </button>
          ) : (
            <p className="summary">3回終わり！みんなを待っています…</p>
          )}
          {last && !busy && (
            <p className="summary">
              {last.join("・")} → {slotScore(last)}点
            </p>
          )}
        </>
      )}
      <p className="hint">3つそろうと 7:100点／BAR:50点／ベル・スイカ:30点／チェリー:20点／リプレイ:10点。2つそろうと5点（7は10点）、チェリーは1個2点。</p>
      <Scoreboard state={state} me={me} scores={Object.fromEntries(g.participants.map((id) => [id, slotTotal(sl.spins[id])]))} />
    </main>
  );
}

export function SlotResult(props: RoomProps) {
  const { state, me } = props;
  const sl = state.game!.slot!;
  const r = state.game!.result!;
  const ids = [...state.game!.participants].sort((a, b) => slotTotal(sl.spins[b]) - slotTotal(sl.spins[a]));
  return (
    <ul className="ranking">
      {ids.map((id) => (
        <li key={id} className={`${r.winners.includes(id) ? "winner" : ""} ${r.losers.includes(id) ? "loser" : ""} ${id === me ? "me" : ""}`}>
          <span className="rank">{slotTotal(sl.spins[id])}</span>
          <span className="who">
            {nameOf(state, id)} <small className="note">{(sl.spins[id] ?? []).map((s) => s.join("・")).join(" / ")}</small>
          </span>
          {r.winners.includes(id) && <span className="mark win">勝ち</span>}
          {r.losers.includes(id) && <span className="mark lose">負け</span>}
        </li>
      ))}
    </ul>
  );
}

// ---------------- だるまさんストップ ----------------

const DARUMA_SPEED = 12; // goal units per second of holding on green
const DARUMA_GRACE_MS = 250;

export function DarumaPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const d = g.daruma!;
  const playing = g.participants.includes(me);
  const toStart = useMsLeft(d.startAt);
  const left = Math.ceil(useMsLeft(d.endsAt) / 1000);
  const holding = useRef(false);
  const local = useRef({ p: 0, resets: 0, sent: -1, sentAt: 0, done: false });
  const [view, setView] = useState({ p: 0, green: false, resets: 0, caught: false });
  useTimeUp(left, toStart === 0, send);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let wasGreen = false;
    let caughtUntil = 0;
    const step = (ts: number) => {
      const dt = Math.min(0.05, (ts - last) / 1000);
      last = ts;
      const ms = Date.now() - d.startAt;
      const green = darumaGreen(d.switches, ms);
      const L = local.current;
      if (ms >= 0 && !L.done && playing) {
        if (green !== wasGreen) (green ? playConfirm : playTap)();
        if (green && holding.current) L.p = Math.min(DARUMA_GOAL, L.p + DARUMA_SPEED * dt);
        if (!green && holding.current && ms - darumaSince(d.switches, ms) > DARUMA_GRACE_MS && L.p > 0) {
          L.p = 0;
          L.resets++;
          caughtUntil = Date.now() + 900;
          playOut();
        }
        if (L.p >= DARUMA_GOAL) {
          L.done = true;
          playSuccess();
          send({ type: "darumaDone" });
        } else if (L.p !== L.sent && Date.now() - L.sentAt > 600) {
          L.sent = L.p;
          L.sentAt = Date.now();
          send({ type: "darumaProgress", progress: L.p, resets: L.resets });
        }
      }
      wasGreen = green;
      setView((v) =>
        v.p === L.p && v.green === green && v.resets === L.resets && v.caught === Date.now() < caughtUntil
          ? v
          : { p: L.p, green, resets: L.resets, caught: Date.now() < caughtUntil },
      );
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [d.startAt, d.switches, playing, send]);

  const finished = d.finished[me] !== undefined || local.current.done;
  const press = (on: boolean) => () => (holding.current = on);
  return (
    <main className="page daruma">
      <div className="draw-head">
        <h2 className="page-title">だるまさんストップ</h2>
        <span className="timer">{toStart > 0 ? "--" : left}</span>
      </div>
      <div className="daruma-track card">
        {g.participants.map((id) => {
          const p = id === me ? view.p : d.finished[id] !== undefined ? DARUMA_GOAL : d.progress[id] ?? 0;
          return (
            <div key={id} className={`daruma-lane ${id === me ? "me" : ""}`}>
              <span className="who">{nameOf(state, id)}</span>
              <div className="lane-bar">
                <div className="lane-fill" style={{ width: `${(p / DARUMA_GOAL) * 100}%` }} />
              </div>
            </div>
          );
        })}
      </div>
      {!playing ? (
        <Watching />
      ) : finished ? (
        <p className="summary">ゴール！</p>
      ) : (
        <button
          className={`daruma-pad ${toStart > 0 ? "wait" : view.green ? "go" : "stop"} ${view.caught ? "caught" : ""}`}
          data-sound="none"
          onPointerDown={press(true)}
          onPointerUp={press(false)}
          onPointerLeave={press(false)}
          onPointerCancel={press(false)}
          onContextMenu={(e) => e.preventDefault()}
        >
          <span className="pad-big">{toStart > 0 ? Math.ceil(toStart / 1000) : view.caught ? "見つかった！" : view.green ? "長押しで進む" : "止まれ！"}</span>
          <span className="pad-small">{view.caught ? "スタートに戻ります" : `${Math.floor(view.p)}% ・ 戻された回数 ${view.resets}`}</span>
        </button>
      )}
      <p className="hint">緑の間だけ長押しで前に進む。赤になったらすぐ指を離そう。赤で触っていたらスタートに戻されます。</p>
    </main>
  );
}

export function DarumaResult(props: RoomProps) {
  const { state, me } = props;
  const d = state.game!.daruma!;
  const r = state.game!.result!;
  const score = (id: string) => (d.finished[id] !== undefined ? 1e6 - d.finished[id] : d.progress[id] ?? 0);
  const ids = [...state.game!.participants].sort((a, b) => score(b) - score(a));
  return (
    <ul className="ranking">
      {ids.map((id, i) => (
        <li key={id} className={`${r.winners.includes(id) ? "winner" : ""} ${r.losers.includes(id) ? "loser" : ""} ${id === me ? "me" : ""}`}>
          <span className="rank">{i + 1}</span>
          <span className="who">
            {nameOf(state, id)}{" "}
            <small className="note">
              {d.finished[id] !== undefined ? `${(d.finished[id] / 1000).toFixed(1)}秒でゴール` : `${Math.floor(d.progress[id] ?? 0)}%`}・戻された{d.resets[id] ?? 0}回
            </small>
          </span>
          {r.winners.includes(id) && <span className="mark win">勝ち</span>}
          {r.losers.includes(id) && <span className="mark lose">負け</span>}
        </li>
      ))}
    </ul>
  );
}

// ---------------- 後出しジャンケン ----------------

const ORDER_LABEL = { win: "勝て！", lose: "負けろ！", draw: "あいこ！" } as const;
const HANDS: Hand[] = ["rock", "scissors", "paper"];

export function AtoPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const a = g.ato!;
  const playing = g.participants.includes(me);
  const toShow = useMsLeft(a.showAt);
  const toEnd = useMsLeft(a.endsAt);
  const shown = toShow === 0;
  const mine = a.answers[me];
  useDue(a.revealed ? a.nextAt : a.endsAt, send);
  useEffect(() => {
    if (!a.revealed || !a.answers[me]) return;
    (a.answers[me].hand === a.q.answer ? playSuccess : playOut)();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a.revealed, a.index]);

  const fastest = a.revealed
    ? Object.entries(a.answers)
        .filter(([, x]) => x.hand === a.q.answer)
        .sort((x, y) => x[1].ms - y[1].ms)[0]?.[0]
    : undefined;

  return (
    <main className="page ato">
      <div className="draw-head">
        <p className="label">
          {a.index + 1} / {a.config.questions} 問目
        </p>
        <span className="timer">{!shown || a.revealed ? "-" : Math.ceil(toEnd / 1000)}</span>
      </div>
      <div className={`card ato-card order-${a.q.order}`}>
        {shown ? (
          <>
            <span className="ato-hand">{HAND_LABEL[a.q.hand]}</span>
            <span className="ato-order">{ORDER_LABEL[a.q.order]}</span>
          </>
        ) : (
          <span className="mash-big">{Math.ceil(toShow / 1000)}</span>
        )}
      </div>
      {a.revealed ? (
        <>
          <p className="summary">
            正解は「{HAND_LABEL[a.q.answer]}」{fastest ? `／一番早かったのは ${nameOf(state, fastest)} さん` : ""}
          </p>
          <ul className="ranking">
            {g.participants.map((id) => {
              const x = a.answers[id];
              const right = x?.hand === a.q.answer;
              return (
                <li key={id} className={`${right ? "winner" : x ? "loser" : ""} ${id === me ? "me" : ""}`}>
                  <span className="who">
                    {nameOf(state, id)} <small className="note">{x ? `${HAND_LABEL[x.hand]}・${(x.ms / 1000).toFixed(2)}秒` : "答えなし"}</small>
                  </span>
                  <span className={`mark ${right ? "win" : "lose"}`}>{right ? (id === fastest ? "+2" : "+1") : x ? "−1" : "0"}</span>
                </li>
              );
            })}
          </ul>
        </>
      ) : !playing ? (
        <Watching />
      ) : (
        <div className="ato-hands">
          {HANDS.map((h) => (
            <button
              key={h}
              className={`btn big ato-choice ${mine?.hand === h ? "selected" : ""}`}
              disabled={!shown || !!mine}
              data-sound="none"
              onClick={() => send({ type: "atoAnswer", hand: h })}
            >
              {HAND_LABEL[h]}
            </button>
          ))}
        </div>
      )}
      {mine && !a.revealed && <p className="summary">回答済み。みんなを待っています…</p>}
      <Scoreboard state={state} me={me} scores={a.scores} />
    </main>
  );
}

export function AtoResult(props: RoomProps) {
  return (
    <>
      <p className="summary">得点（一番早い正解2点・ほかの正解1点・まちがい−1点）</p>
      <Scoreboard state={props.state} me={props.me} scores={props.state.game!.ato!.scores} />
    </>
  );
}

// ---------------- みんなで神経衰弱 ----------------

export function MemoryPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const m = g.memory!;
  const turn = memoryTurn(m);
  const mine = turn === me && m.stage === "pick";
  const left = Math.ceil(useMsLeft(m.turnEndsAt) / 1000);
  useDue(m.stage === "show" ? m.hideAt : m.turnEndsAt, send);
  const taken = Object.keys(m.owner).length;
  useEffect(() => {
    if (taken > 0) playSuccess();
  }, [taken]);
  useEffect(() => {
    if (m.stage === "show") playOut();
  }, [m.stage]);
  const cols = m.deck.length > 16 ? 6 : 4;

  return (
    <main className="page memory">
      <div className="draw-head">
        <div className={`turn-banner ${turn === me ? "mine" : ""}`}>{turn === me ? "あなたの番！2枚めくる" : `${nameOf(state, turn)} さんの番`}</div>
        <span className={`timer ${left <= 5 ? "hurry" : ""}`}>{m.stage === "show" ? "-" : left}</span>
      </div>
      <div className="memory-grid" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
        {m.deck.map((c, i) => {
          const owner = m.owner[i];
          const up = owner !== undefined || m.flipped.includes(i);
          return (
            <button
              key={i}
              className={`memory-card ${up ? "up" : ""} ${owner !== undefined ? "taken" : ""}`}
              disabled={!mine || up}
              data-sound="none"
              onClick={() => {
                playTap();
                send({ type: "memoryFlip", index: i });
              }}
            >
              {up ? c : ""}
              {owner !== undefined && <small>{nameOf(state, owner)}</small>}
            </button>
          );
        })}
      </div>
      <p className="hint">そろったらもう1回めくれます。外れたら次の人へ。取ったペアが一番少ない人の負け。</p>
      <Scoreboard state={state} me={me} scores={memoryPairs(m, g.participants)} unit="組" />
    </main>
  );
}

export function MemoryResult(props: RoomProps) {
  const m = props.state.game!.memory!;
  return (
    <>
      <p className="summary">取ったペアの数</p>
      <Scoreboard state={props.state} me={props.me} scores={memoryPairs(m, props.state.game!.participants)} unit="組" />
    </>
  );
}
