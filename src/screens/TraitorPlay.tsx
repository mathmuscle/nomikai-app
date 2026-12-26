// Play and result screens for 裏切り者は誰だ！

import { useEffect, useRef, useState } from "react";
import type { RoomProps } from "./RoomScreen";
import { nameOf } from "./common";
import { clock, Watching } from "./PartyPlay";
import { useMsLeft } from "./PartyPlay3";
import { askTiltPermission, TiltArena, TiltWatch } from "./PartyPlay5";
import { StackArena, useDue } from "./PartyPlay6";
import { DrawTurn } from "./ShiritoriPlay";
import { rankLabel, rankOf, SUIT_MARK, suitOf } from "../../shared/cards";
import { STROOP_COLORS } from "../../shared/party5";
import { stackHeight } from "../../shared/party6";
import { canPressDefuse, DEFUSE_TRIES } from "../../shared/party7";
import { lastDrawing } from "../../shared/shiritori";
import {
  COUNT_TRIES,
  matchNeeded,
  MISSIONS,
  missionDue,
  missionPlayer,
  relayPlayer,
  slipsAllowed,
  stopLimit,
  SUM_MAX,
  SUM_TRIES,
  sumWithin,
  TILT_HEAD_START_MS,
  missionsNeeded,
  missionsWonBy,
  traitorOutcome,
} from "../../shared/traitor";
import type { MissionKind, MissionResult, TraitorAct, TraitorMission, TraitorState } from "../../shared/types";
import { playConfirm, playCymbal, playOut, playSuccess, playTap } from "../sound";

interface PlayProps extends RoomProps {
  t: TraitorState;
  act: (act: TraitorAct) => void;
  /** Taking part, not just watching. */
  playing: boolean;
}
type MissionProps<K extends MissionKind> = PlayProps & { m: Extract<TraitorMission, { kind: K }>; turn: string | null };

export function TraitorPlay(props: RoomProps) {
  const { state, me, send } = props;
  const t = state.game!.traitor!;
  const play: PlayProps = {
    ...props,
    t,
    playing: t.order.includes(me),
    act: (act) => send({ type: "traitorAct", step: t.step, act }),
  };
  // Each stage is a new page, so start it from the top.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [t.stage, t.index]);
  switch (t.stage) {
    case "role":
      return <RoleStage {...play} />;
    case "brief":
      return <Brief {...play} />;
    case "play":
      return <Mission {...play} />;
    case "report":
      return <Report {...play} />;
    case "talk":
      return <Talk {...play} />;
    default:
      return <Vote {...play} />;
  }
}

// ---------------- Role ----------------

/** The role shows only while a finger is on it. The card looks the same for everyone until then. */
function RoleCard({ state, me, t, onSeen, kind }: PlayProps & { onSeen?: () => void; kind?: MissionKind }) {
  const [open, setOpen] = useState(false);
  const bad = t.traitors.includes(me);
  const others = t.traitors.filter((id) => id !== me);
  const show = (on: boolean) => () => {
    setOpen(on);
    if (on) onSeen?.();
  };
  return (
    <button
      className={`card traitor-role ${open ? "open" : ""}`}
      data-sound="none"
      onPointerDown={show(true)}
      onPointerUp={show(false)}
      onPointerLeave={show(false)}
      onPointerCancel={show(false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {open ? (
        <>
          <strong>{bad ? "裏切り者" : "仲間"}</strong>
          <span>{bad ? `先に${missionsNeeded(t.missions.length)}つ失敗させて、投票でも見つからなければ勝ち` : `先に${missionsNeeded(t.missions.length)}つ成功させれば勝ち。だめでも、投票で裏切り者を当てれば逆転勝ち`}</span>
          {others.length > 0 && <span>もう1人の裏切り者：{others.map((id) => nameOf(state, id)).join("、")}</span>}
          {kind && <span>{bad ? `コツ：${MISSIONS[kind].trick}` : "コツ：わざとらしいミスをした人を覚えておこう"}</span>}
        </>
      ) : (
        <>
          <strong>自分の役</strong>
          <span>押している間だけ見えます</span>
        </>
      )}
    </button>
  );
}

function RoleStage(props: PlayProps) {
  const { state, me, t, act, playing } = props;
  const [seen, setSeen] = useState(false);
  const done = t.ok.includes(me);
  const waiting = t.order.filter((id) => !t.ok.includes(id));
  return (
    <main className="page traitor">
      <h2 className="page-title">裏切り者は誰だ！</h2>
      <p className="summary">この中に裏切り者が{t.traitorCount}人います</p>
      {playing ? (
        <>
          <RoleCard {...props} onSeen={() => setSeen(true)} />
          <p className="hint">画面を隠して、まわりに見えないように確認しよう。どちらの役でも全員が押します。</p>
          <button className="btn primary big" disabled={!seen || done} onClick={() => act({ do: "ok" })}>
            {done ? "みんなを待っています" : seen ? "確認した" : "先に役を見てね"}
          </button>
        </>
      ) : (
        <Watching />
      )}
      <p className="hint">まだの人：{waiting.map((id) => nameOf(state, id)).join("、")}</p>
    </main>
  );
}

// ---------------- Between missions ----------------

/** One box per mission: ○ for a success, × for a failure. */
function Tally({ t }: { t: TraitorState }) {
  return (
    <div className="traitor-tally" aria-label="ミッションの成績">
      {t.missions.map((_, i) => {
        const r = t.results[i];
        return (
          <span key={i} className={r ? (r.ok ? "ok" : "ng") : i === t.index ? "now" : ""}>
            {r ? (r.ok ? "○" : "×") : i + 1}
          </span>
        );
      })}
    </div>
  );
}

function Brief(props: PlayProps) {
  const { t, send, playing } = props;
  const kind = t.missions[t.index];
  const info = MISSIONS[kind];
  return (
    <main className="page traitor">
      <Tally t={t} />
      <p className="label">
        ミッション {t.index + 1}・先に{missionsNeeded(t.missions.length)}つ成功で仲間の勝ち、{missionsNeeded(t.missions.length)}つ失敗で投票へ
      </p>
      <h2 className="page-title">{info.name}</h2>
      <section className="card">
        <ul className="ready-rules">
          {info.how.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>
      <div className="card traitor-goal">{info.goal(t.order.length)}</div>
      {playing ? (
        <>
          <button className="btn primary big" onClick={() => send({ type: "traitorNext" })}>
            スタート
          </button>
          <RoleCard {...props} kind={kind} />
          <button className="btn ghost" onClick={() => send({ type: "traitorSwap" })}>
            別のミッションに変える
          </button>
        </>
      ) : (
        <Watching />
      )}
    </main>
  );
}

function Rows({ state, me, result }: { state: RoomProps["state"]; me: string; result: MissionResult }) {
  return (
    <ul className="traitor-rows">
      {result.rows.map((r, i) => (
        <li key={i} className={`${r.bad ? "bad" : ""} ${r.id === me ? "me" : ""}`}>
          <span>{nameOf(state, r.id)}</span>
          <strong>{r.text}</strong>
        </li>
      ))}
    </ul>
  );
}

function Report(props: PlayProps) {
  const { state, me, t, send, playing } = props;
  const r = t.results[t.index];
  const m = t.mission;
  useEffect(() => {
    playCymbal();
    const timer = window.setTimeout(r.ok ? playSuccess : playOut, 400);
    return () => window.clearTimeout(timer);
  }, [t.index, r.ok]);
  const side = missionsWonBy(t);
  const need = missionsNeeded(t.missions.length);
  return (
    <main className="page traitor">
      <Tally t={t} />
      <h2 className="page-title">{MISSIONS[r.kind].name}</h2>
      <div className={`traitor-stamp ${r.ok ? "ok" : "ng"}`}>{r.ok ? "ミッション成功！" : "ミッション失敗…"}</div>
      <p className="summary">{r.note}</p>
      {m?.kind === "draw" && (
        <div className="traitor-drawings">
          {m.chain.turns.map((turn, i) => (
            <figure key={i} className={r.rows[i].bad ? "bad" : ""}>
              {turn.image ? <img src={turn.image} alt={turn.word ?? ""} /> : <span>絵なし</span>}
              <figcaption>
                {turn.word ?? "描けなかった"}
                <small>{nameOf(state, turn.playerId)}</small>
              </figcaption>
            </figure>
          ))}
        </div>
      )}
      {m?.kind !== "draw" && <Rows state={state} me={me} result={r} />}
      <p className="hint">{side === "friends" ? `${need}つ成功！投票なしで仲間の勝ちです。` : side ? `${need}つ失敗…。裏切り者を投票で当てれば、仲間の逆転勝ち！` : "怪しい人はいた？ 気になったことを話してみよう。"}</p>
      {playing && (
        <button className="btn primary big" onClick={() => send({ type: "traitorNext" })}>
          {side === "friends" ? "結果を見る" : side ? "話し合いへ" : "次のミッションへ"}
        </button>
      )}
    </main>
  );
}

/** Every mission so far, folded, to look back on while deciding. */
function PastMissions({ state, me, t }: { state: RoomProps["state"]; me: string; t: TraitorState }) {
  return (
    <>
      {t.results.map((r, i) => (
        <details key={i} className="card traitor-past">
          <summary>
            <span className={r.ok ? "ok" : "ng"}>{r.ok ? "○" : "×"}</span> {MISSIONS[r.kind].name}
          </summary>
          <p className="hint">{r.note}</p>
          <Rows state={state} me={me} result={r} />
        </details>
      ))}
    </>
  );
}

function Talk(props: PlayProps) {
  const { t, send, playing } = props;
  const left = Math.ceil(useMsLeft(t.talkEndsAt) / 1000);
  return (
    <main className="page traitor">
      <div className="draw-head">
        <h2 className="page-title">話し合い</h2>
        <span className={`timer wide ${left <= 15 ? "hurry" : ""}`}>{clock(left)}</span>
      </div>
      <p className="summary">裏切り者は{t.traitorCount === 1 ? "誰？" : `${t.traitorCount}人。1人でも当てれば正解`}</p>
      <PastMissions {...props} />
      {playing ? (
        <button className="btn primary big" onClick={() => send({ type: "traitorNext" })}>
          {left === 0 ? "時間です！投票へ" : "投票へ進む"}
        </button>
      ) : (
        <Watching />
      )}
      {playing && <RoleCard {...props} />}
    </main>
  );
}

function Vote(props: PlayProps) {
  const { state, me, t, act, playing } = props;
  const mine = t.votes[me];
  const done = Object.keys(t.votes).length;
  const targets = (t.runoff ?? t.order).filter((id) => id !== me);
  return (
    <main className="page traitor">
      <h2 className="page-title">{t.runoff ? "決選投票" : "裏切り者は誰だ！"}</h2>
      <p className="summary">{t.runoff ? "同じ票数でした。この中からもう一度だけ投票します。また同数なら裏切り者の勝ち" : "裏切り者だと思う人に投票しよう"}</p>
      {playing ? (
        <div className="choice-list">
          {targets.map((id) => (
            <button key={id} className={`btn big ${mine === id ? "selected" : ""}`} aria-pressed={mine === id} onClick={() => act({ do: "vote", target: id })}>
              {nameOf(state, id)}
            </button>
          ))}
        </div>
      ) : (
        <Watching />
      )}
      <p className="hint">
        投票した人 {done} / {t.order.length}人・全員がそろうまで選び直せます
      </p>
      <PastMissions {...props} />
    </main>
  );
}

// ---------------- Missions ----------------

const HURRY_SEC = 5;

function Mission(props: PlayProps) {
  const { t, send } = props;
  const m = t.mission!;
  useDue(missionDue(m), send);
  const p = { ...props, turn: missionPlayer(t) };
  switch (m.kind) {
    case "stop":
      return <StopMission key={t.step} {...p} m={m} />;
    case "pose":
      return <PoseMission {...p} m={m} />;
    case "defuse":
      return <DefuseMission {...p} m={m} />;
    case "sum":
      return <SumMission {...p} m={m} />;
    case "stack":
      return <StackMission {...p} m={m} />;
    case "match":
      return <MatchMission {...p} m={m} />;
    case "memory":
      return <MemoryMission {...p} m={m} />;
    case "touch":
      return <TouchMission {...p} m={m} />;
    case "draw":
      return <DrawMission {...p} m={m} />;
    case "number":
      return <NumberMission {...p} m={m} />;
    case "mash":
      return <MashMission {...p} m={m} />;
    case "average":
      return <AverageMission {...p} m={m} />;
    case "count":
      return <CountMission {...p} m={m} />;
    case "stroop":
      return <ColorMission {...p} m={m} />;
    case "tilt":
      return <TiltMission {...p} m={m} />;
  }
}

/** The page around a mission: its name, the time left, whose turn it is and what counts as a success. */
function Frame(props: PlayProps & { kind: MissionKind; endsAt: number; startAt?: number; turn?: string | null; yours?: string; className?: string; children: React.ReactNode }) {
  const { state, me, t, kind, endsAt, startAt = 0, turn, yours = "あなたの番！", className = "", children } = props;
  const wait = useMsLeft(startAt);
  const left = Math.ceil(useMsLeft(endsAt) / 1000);
  const long = left > 60;
  return (
    <main className={`page traitor ${className}`}>
      <div className="draw-head">
        <h2 className="page-title small">{MISSIONS[kind].name}</h2>
        <span className={`timer ${long ? "wide" : ""} ${left <= HURRY_SEC && wait === 0 ? "hurry" : ""}`}>{wait > 0 ? "--" : long ? clock(left) : left}</span>
      </div>
      {turn && <div className={`turn-banner ${turn === me ? "mine" : ""}`}>{turn === me ? yours : `${nameOf(state, turn)} さんの番`}</div>}
      {children}
      <p className="hint">{MISSIONS[kind].goal(t.order.length)}</p>
    </main>
  );
}

function Decided({ t, ids = [], of = t.order.length }: { t: TraitorState; ids?: string[]; of?: number }) {
  return (
    <p className="summary">
      決めた人 {ids.length} / {of}人
    </p>
  );
}

function StopMission(props: MissionProps<"stop">) {
  const { state, m, me, t, act, turn } = props;
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const sent = useRef(false);
  const total = Object.values(m.diffs).reduce((a, b) => a + b, 0);
  if (turn === me) {
    const tap = (e: React.PointerEvent) => {
      e.preventDefault();
      if (startedAt === null) return setStartedAt(performance.now());
      if (sent.current) return;
      sent.current = true;
      act({ do: "stop", ms: performance.now() - startedAt });
    };
    return (
      <div className={`tap-zone ${startedAt === null ? "ready" : "running"}`} onPointerDown={tap} onContextMenu={(e) => e.preventDefault()}>
        <div className="tap-target">
          目標 <strong>{m.target}</strong> 秒
        </div>
        <div className="tap-instruction">
          {startedAt === null ? "あなたの番！" : "計測中…"}
          <br />
          {startedAt === null ? "タップしてスタート" : "ぴったりでタップ！"}
        </div>
        {startedAt !== null && <div className="pulse" />}
      </div>
    );
  }
  return (
    <Frame {...props} kind="stop" endsAt={m.endsAt} turn={turn}>
      <div className="card hilo-card">
        <span className="mash-label">目標 {m.target}秒</span>
        <span className="hilo-num small">{(total / 1000).toFixed(2)}</span>
        <span>ズレの合計（{(stopLimit(t.order.length) / 1000).toFixed(1)}秒まで）</span>
      </div>
      <ul className="traitor-rows">
        {Object.entries(m.diffs).map(([id, ms]) => (
          <li key={id}>
            <span>{nameOf(state, id)}</span>
            <strong>{(ms / 1000).toFixed(2)}秒ズレ</strong>
          </li>
        ))}
      </ul>
    </Frame>
  );
}

function PoseMission(props: MissionProps<"pose">) {
  const { state, me, m, t, act, playing } = props;
  const poser = m.posers.includes(me);
  return (
    <Frame {...props} kind="pose" endsAt={m.endsAt}>
      <p className="summary">ポーズ役：{m.posers.map((id) => nameOf(state, id)).join("、")}</p>
      {poser ? (
        <div className="card topic-card acting">
          <span className="sticker-title tilt">お題（声を出さずに）</span>
          <strong className="secret-word">{m.choices[m.answer]}</strong>
        </div>
      ) : !playing ? (
        <Watching />
      ) : (
        <Choices items={m.choices} mine={m.picks[me]} act={act} />
      )}
      <Decided t={t} ids={m.decided} of={t.order.length - m.posers.length} />
    </Frame>
  );
}

function Choices({ items, mine, act }: { items: string[]; mine: number | undefined; act: PlayProps["act"] }) {
  return (
    <div className="traitor-choices">
      {items.map((c, i) => (
        <button key={c} className={`btn ${mine === i ? "selected" : ""}`} aria-pressed={mine === i} onClick={() => act({ do: "pick", value: i })}>
          {c}
        </button>
      ))}
    </div>
  );
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "clear", "0", "back"];
const KEY_LABEL: Record<string, string> = { clear: "全部消す", back: "1つ消す" };

function DefuseMission(props: MissionProps<"defuse">) {
  const { state, me, m, act, playing } = props;
  const b = m.bomb;
  useEffect(() => {
    if (b.guesses.length) playOut();
  }, [b.guesses.length]);
  return (
    <Frame {...props} kind="defuse" endsAt={m.endsAt} className="defuse">
      {playing ? (
        <div className="card topic-card">
          <span className="sticker-title tilt">あなたのヒント（声で伝えよう）</span>
          {(b.hints[me] ?? []).map((h) => (
            <strong key={h} className="secret-word">
              {h}
            </strong>
          ))}
          {!b.hints[me]?.length && <span>ヒントなし。みんなの話をまとめよう</span>}
        </div>
      ) : (
        <Watching />
      )}
      <section className="card defuse-own">
        <div className="defuse-code" role="img" aria-label={`入力中の番号 ${b.draft || "なし"}`}>
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={b.draft[i] ? "filled" : ""}>
              {b.draft[i] ?? ""}
            </span>
          ))}
        </div>
        {playing && (
          <>
            <div className="defuse-keys">
              {KEYS.map((k) => (
                <button key={k} className={`btn ${KEY_LABEL[k] ? "small" : ""}`} disabled={!canPressDefuse(b, k)} onClick={() => act({ do: "key", key: k })}>
                  {KEY_LABEL[k] ?? k}
                </button>
              ))}
            </div>
            <button className="btn primary big" disabled={b.draft.length < 4} onClick={() => act({ do: "code", code: b.draft })}>
              このコードで解除（残り{DEFUSE_TRIES - b.guesses.length}回）
            </button>
          </>
        )}
        <ul className="traitor-rows">
          {b.guesses.map((g, i) => (
            <li key={i} className="bad">
              <span>
                {g.code}（{nameOf(state, g.id)}）
              </span>
              <strong>位置まで合っている数字 {g.hit}個</strong>
            </li>
          ))}
        </ul>
      </section>
      <p className="hint">4けたで、同じ数字は使われていません。</p>
    </Frame>
  );
}

function SumMission(props: MissionProps<"sum">) {
  const { me, m, t, act, playing } = props;
  const mine = m.picks[me];
  const last = m.sums.at(-1);
  return (
    <Frame {...props} kind="sum" endsAt={m.endsAt}>
      <div className="card hilo-card">
        <span className="mash-label">{t.order.length}人の合計で</span>
        <span className="hilo-num">{m.target}</span>
        <span>
          ±{sumWithin(t.order.length)}までOK・{m.sums.length + 1}回目 / {SUM_TRIES}回
        </span>
      </div>
      {last !== undefined && (
        <p className="summary">
          さっきの合計は {last}（{last > m.target ? `${last - m.target}多い` : `${m.target - last}足りない`}）
        </p>
      )}
      {playing ? (
        <div className="traitor-numbers">
          {Array.from({ length: SUM_MAX }, (_, i) => i + 1).map((n) => (
            <button key={n} className={`btn ${mine === n ? "selected" : ""}`} aria-pressed={mine === n} onClick={() => act({ do: "pick", value: n })}>
              {n}
            </button>
          ))}
        </div>
      ) : (
        <Watching />
      )}
      <Decided t={t} ids={m.decided} />
    </Frame>
  );
}

function StackMission(props: MissionProps<"stack">) {
  const { state, me, m, act, turn } = props;
  const height = stackHeight(m.tower);
  useEffect(() => {
    if (height > 0) (m.tower.blocks[height].perfect ? playSuccess : playTap)();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [height]);
  return (
    <Frame {...props} kind="stack" endsAt={m.tower.turnEndsAt} yours="あなたの番！タップで落とす">
      <p className="summary">
        {height} / {m.goal}段
      </p>
      <StackArena state={state} tower={m.tower} teamOf={() => null} onDrop={turn === me ? (x) => act({ do: "drop", x }) : undefined} />
    </Frame>
  );
}

function MatchMission(props: MissionProps<"match">) {
  const { me, m, t, act, playing } = props;
  const q = m.questions[m.index];
  const need = matchNeeded(t.order.length);
  return (
    <Frame {...props} kind="match" endsAt={m.endsAt}>
      {m.best.length > 0 && (
        <p className="summary">{m.best.map((n, i) => `${i + 1}問目 ${n}人${n >= need ? "○" : "×"}`).join("、")}</p>
      )}
      <div className="card topic-card">
        <span className="sticker-title tilt">{m.index + 1}問目・相談なし</span>
        <strong className="secret-word">{q.q}</strong>
      </div>
      {playing ? <Choices items={q.choices} mine={m.picks[me]} act={act} /> : <Watching />}
      <Decided t={t} ids={m.decided} />
    </Frame>
  );
}

function MemoryMission(props: MissionProps<"memory">) {
  const { me, m, act, turn } = props;
  const mine = turn === me && !m.showing;
  useEffect(() => {
    if (m.open.length) playSuccess();
  }, [m.open.length]);
  useEffect(() => {
    if (m.showing) playOut();
  }, [m.showing]);
  return (
    <Frame {...props} kind="memory" endsAt={m.endsAt} yours="あなたの番！2枚めくる" className="memory">
      <p className="summary">
        あと{(m.deck.length - m.open.length) / 2}組・はずれ {m.misses.length} / {m.limit}回
      </p>
      <div className="memory-grid traitor-cards">
        {m.deck.map((c, i) => {
          const up = c !== "";
          return (
            <button
              key={i}
              className={`memory-card ${up ? "up" : ""} ${up && "HD".includes(suitOf(c)) ? "red" : ""} ${m.open.includes(i) ? "taken" : ""}`}
              aria-label={up ? `${SUIT_MARK[suitOf(c)]}${rankLabel(rankOf(c))}` : `裏向きのカード${i + 1}`}
              disabled={!mine || up}
              data-sound="none"
              onClick={() => {
                playTap();
                act({ do: "pick", value: i });
              }}
            >
              {up && (
                <span>
                  {SUIT_MARK[suitOf(c)]}
                  {rankLabel(rankOf(c))}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </Frame>
  );
}

function TouchMission(props: MissionProps<"touch">) {
  const { state, me, m, t, act, turn } = props;
  const wait = useMsLeft(m.startAt);
  const [miss, setMiss] = useState<number | null>(null);
  const misses = Object.values(m.misses).reduce((a, b) => a + b, 0);
  useEffect(() => {
    if (m.next > 1) playTap();
  }, [m.next]);
  useEffect(() => {
    if (misses) playOut();
  }, [misses]);
  const mine = turn === me && wait === 0;
  return (
    <Frame {...props} kind="touch" startAt={m.startAt} endsAt={m.endsAt} yours={`あなたの番！${m.next} を押す`}>
      <p className="summary">{wait > 0 ? `あと${Math.ceil(wait / 1000)}秒でスタート` : `次は ${m.next}・その次は ${nameOf(state, relayPlayer(t, m.next))} さん`}</p>
      <div className={`numtouch-grid traitor-touch ${wait > 0 ? "waiting" : ""}`}>
        {m.layout.map((k) => (
          <button
            key={k}
            className={`numtouch-cell ${k < m.next ? "done" : ""} ${miss === k ? "miss" : ""}`}
            data-sound="none"
            disabled={!mine}
            onPointerDown={(e) => {
              e.preventDefault();
              if (!mine || k < m.next) return;
              if (k !== m.next) {
                setMiss(k);
                window.setTimeout(() => setMiss(null), 300);
              }
              act({ do: "pick", value: k });
            }}
          >
            {wait > 0 ? "" : k}
          </button>
        ))}
      </div>
    </Frame>
  );
}

function DrawMission(props: MissionProps<"draw">) {
  const { state, me, m, act, turn } = props;
  const left = Math.ceil(useMsLeft(m.endsAt) / 1000);
  const prev = lastDrawing(m.chain);
  if (turn === me)
    return (
      <DrawTurn
        key={m.chain.turns.length}
        prevImage={prev?.image ?? null}
        startWord={m.chain.turns.length === 0 ? m.chain.startWord : null}
        left={left}
        onSubmit={(image, word) => act({ do: "draw", image, word })}
      />
    );
  return (
    <Frame {...props} kind="draw" endsAt={m.endsAt} turn={turn}>
      <p className="summary">
        {m.chain.turns.length + 1} / {m.chain.order.length}枚目
      </p>
      <p className="hint">描く順番：{m.chain.order.map((id) => nameOf(state, id)).join(" → ")}</p>
      {prev?.image && (
        <figure className="card traitor-prev">
          <img src={prev.image} alt="1つ前の絵" />
          <figcaption>1つ前の絵。何の絵か言わないでね</figcaption>
        </figure>
      )}
    </Frame>
  );
}

function NumberMission(props: MissionProps<"number">) {
  const { state, me, m, t, act, playing } = props;
  const [hidden, setHidden] = useState(false);
  const need = Math.floor(t.order.length / 2) + 1;
  const agreed = m.ok.includes(me);
  const move = (i: number, d: number) => {
    const order = [...m.order];
    [order[i], order[i + d]] = [order[i + d], order[i]];
    act({ do: "order", order });
  };
  return (
    <Frame {...props} kind="number" endsAt={m.endsAt}>
      <div className="card topic-card">
        <span className="sticker-title tilt">お題</span>
        <strong>{m.topic}</strong>
      </div>
      {playing ? (
        <button className="card word-card" onClick={() => setHidden(!hidden)}>
          <span className="sticker-title tilt">あなたの数字</span>
          <strong className="secret-number">{hidden ? "＊＊" : m.numbers[me]}</strong>
          <small>数字は言わずに例えで伝えよう。タップで{hidden ? "表示" : "かくす"}</small>
        </button>
      ) : (
        <Watching />
      )}
      <p className="label">大きい（100）</p>
      <ol className="order-list">
        {m.order.map((id, i) => (
          <li key={id} className={`card order-row ${id === me ? "me" : ""}`}>
            <span className="order-no">{i + 1}</span>
            <span className="who">{nameOf(state, id)}</span>
            {playing && (
              <span className="order-btns">
                <button className="btn small" onClick={() => move(i, -1)} disabled={i === 0} aria-label="上へ">
                  ↑
                </button>
                <button className="btn small" onClick={() => move(i, 1)} disabled={i === m.order.length - 1} aria-label="下へ">
                  ↓
                </button>
              </span>
            )}
          </li>
        ))}
      </ol>
      <p className="label">小さい（1）</p>
      {playing && (
        <button className={`btn big ${agreed ? "selected" : "primary"}`} aria-pressed={agreed} onClick={() => act({ do: "ok" })}>
          この順番でOK（{m.ok.length} / {need}人）
        </button>
      )}
      <p className="hint">{need}人がOKを押すと決定。並べ替えるとOKは取り消されます。</p>
    </Frame>
  );
}

function MashMission({ me, m, t, act, playing }: MissionProps<"mash">) {
  const wait = useMsLeft(m.startAt);
  const left = useMsLeft(m.endsAt);
  const [count, setCount] = useState(0);
  const counter = useRef(0);
  const sent = useRef(false);
  const running = wait === 0 && left > 0;
  const over = left === 0;
  useEffect(() => {
    if (!over || !playing || sent.current || m.counts[me] !== undefined) return;
    sent.current = true;
    act({ do: "pick", value: counter.current });
  }, [over, playing, act, m.counts, me]);
  return (
    <main className="page mash">
      <div
        className={`mash-zone ${running ? "go" : ""}`}
        onPointerDown={(e) => {
          e.preventDefault();
          if (running && playing) setCount(++counter.current);
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        <span className="mash-label">{wait > 0 ? "連打の準備！" : over ? "終了！集計中" : `連打！ 残り${Math.ceil(left / 1000)}秒`}</span>
        <span className="mash-big">{wait > 0 ? Math.ceil(wait / 1000) : playing ? count : "見学中"}</span>
        <span className="mash-label">
          {t.order.length}人で合計{m.goal}回
        </span>
      </div>
    </main>
  );
}

function AverageMission(props: MissionProps<"average">) {
  const { me, m, t, act, playing } = props;
  const [value, setValue] = useState("");
  const num = Number(value);
  const ok = value !== "" && Number.isFinite(num);
  const mine = m.picks[me];
  return (
    <Frame {...props} kind="average" endsAt={m.endsAt}>
      <div className="card topic-card">
        <span className="sticker-title tilt">勘でOK・相談なし</span>
        <strong className="secret-word">{m.q}</strong>
      </div>
      {!playing ? (
        <Watching />
      ) : mine !== undefined ? (
        <p className="summary">
          あなたの答え {mine.toLocaleString("ja-JP")}
          {m.unit}
        </p>
      ) : (
        <form
          className="guess-form card"
          onSubmit={(e) => {
            e.preventDefault();
            if (ok) act({ do: "pick", value: num });
          }}
        >
          <div className="approx-input">
            <input inputMode="decimal" aria-label="答えの数字" value={value} onChange={(e) => setValue(e.target.value.replace(/[^0-9.]/g, "").slice(0, 12))} placeholder="数字を入力" />
            <span className="unit">{m.unit}</span>
          </div>
          <button className="btn primary big" type="submit" disabled={!ok}>
            これで決定
          </button>
        </form>
      )}
      <Decided t={t} ids={m.decided} />
    </Frame>
  );
}

function CountMission(props: MissionProps<"count">) {
  const { state, me, m, t, act, playing } = props;
  const wait = useMsLeft(m.startAt);
  const reached = m.pressed.length;
  const done = m.pressed.some((p) => p.id === me);
  useEffect(() => {
    if (reached) playConfirm();
  }, [reached]);
  useEffect(() => {
    if (m.tries) playOut();
  }, [m.tries]);
  return (
    <Frame {...props} kind="count" startAt={m.startAt} endsAt={m.endsAt}>
      <p className="summary">
        {m.tries + 1}回目 / {COUNT_TRIES}回
        {m.tries > 0 && (m.clash ? `・さっきは ${m.clash.map((id) => nameOf(state, id)).join(" と ")} が同時でした` : "・さっきは時間切れでした")}
      </p>
      <div className="card hilo-card">
        <span className="hilo-num">{wait > 0 ? "…" : reached}</span>
        <span>{wait > 0 ? `あと${Math.ceil(wait / 1000)}秒でスタート` : `${t.order.length}まで数えよう`}</span>
      </div>
      {playing ? (
        <button className="btn primary big huge" data-sound="none" disabled={wait > 0 || done} onPointerDown={() => act({ do: "tap" })}>
          {done ? "押しました" : wait > 0 ? "まだ押せません" : `${reached + 1}！`}
        </button>
      ) : (
        <Watching />
      )}
    </Frame>
  );
}

const colorOf = (id: string) => STROOP_COLORS.find((c) => c.id === id)!;

function ColorMission(props: MissionProps<"stroop">) {
  const { state, me, m, t, act, turn } = props;
  const wait = useMsLeft(m.showAt);
  const shown = wait === 0;
  useEffect(() => {
    if (m.last) (m.last.ok ? playSuccess : playOut)();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m.turn]);
  return (
    <Frame {...props} kind="stroop" startAt={m.showAt} endsAt={m.endsAt} yours="あなたの番！文字の「色」は？">
      <p className="summary">
        {m.turn + 1} / {m.total}問・まちがい {m.misses.length}回（{slipsAllowed(t.order.length)}回まで）
      </p>
      <div className="card stroop-card">
        {shown ? (
          <span className="stroop-word" style={{ color: colorOf(m.q.ink).hex }}>
            {colorOf(m.q.word).name}
          </span>
        ) : (
          <span className="mash-label">{m.last ? `${nameOf(state, m.last.id)} さん ${m.last.ok ? "正解！" : "まちがい！"}` : "もうすぐ始まります"}</span>
        )}
      </div>
      {turn === me && (
        <div className="stroop-choices">
          {m.q.choices.map((c) => (
            <button key={c} className="btn big stroop-choice" data-sound="none" disabled={!shown} onClick={() => act({ do: "color", color: c })}>
              {shown ? colorOf(c).name : "　"}
            </button>
          ))}
        </div>
      )}
    </Frame>
  );
}

function TiltMission(props: MissionProps<"tilt">) {
  const { state, me, m, t, act, send, turn } = props;
  const wait = useMsLeft(m.startAt);
  const mine = turn === me;
  return (
    <Frame {...props} kind="tilt" startAt={m.startAt} endsAt={m.endsAt} turn={turn} className="tilt-game">
      <p className="summary">
        {m.turn + 1} / {t.order.length}人目・落とした人 {m.falls.length}人（{slipsAllowed(t.order.length)}人まで）
      </p>
      {!m.startAt ? (
        mine ? (
          <button
            className="btn primary big huge"
            onClick={async () => {
              await askTiltPermission();
              act({ do: "begin" });
            }}
          >
            はじめる（傾きセンサーを使う）
          </button>
        ) : (
          <p className="hint">{nameOf(state, turn!)} さんがスマホを平らに持って準備しています</p>
        )
      ) : mine ? (
        <TiltArena
          key={m.turn}
          startAt={m.startAt}
          headStart={TILT_HEAD_START_MS}
          countdown={wait}
          watched
          onMove={(pos) => send({ type: "tiltPos", ...pos })}
          onFall={() => act({ do: "fall" })}
        />
      ) : (
        <TiltWatch state={state} ids={[turn!]} startAt={m.startAt} headStart={TILT_HEAD_START_MS} />
      )}
    </Frame>
  );
}

// ---------------- Result ----------------

export function TraitorResult({ state, me }: RoomProps) {
  const t = state.game!.traitor!;
  const { caught, cleared, friendsWin } = traitorOutcome(t);
  const names = (ids: string[]) => ids.map((id) => nameOf(state, id)).join("、");
  return (
    <>
      <div className="card traitor-reveal">
        <span className="sticker-title tilt">裏切り者は</span>
        <strong>{names(t.traitors)}</strong>
      </div>
      <div className={`card traitor-end ${friendsWin ? "" : "bad"}`}>
        <strong>{friendsWin ? "仲間の勝ち！" : "裏切り者の勝ち！"}</strong>
        <span>
          {cleared
            ? `先にミッションを${missionsNeeded(t.missions.length)}つ成功させた！`
            : t.votedOut
              ? `投票で選ばれたのは ${nameOf(state, t.votedOut)}。${caught ? "見事に的中！" : "ハズレ…"}`
              : "投票は同数で決まらず、裏切り者は逃げ切り"}
        </span>
      </div>
      <PastMissions state={state} me={me} t={t} />
      {!cleared && (
        <details className="card traitor-past">
          <summary>誰が誰に投票した？</summary>
          <ul className="traitor-rows">
            {t.order.map((id) => (
              <li key={id} className={id === me ? "me" : ""}>
                <span>{nameOf(state, id)}</span>
                <strong>{t.votes[id] ? `→ ${nameOf(state, t.votes[id])}` : "投票なし"}</strong>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
