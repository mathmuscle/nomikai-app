// Play screens for the short-term memory games: 消えたのはどれ？ and 光った順タッチ.

import { useEffect, useRef, useState } from "react";
import type { RoomProps } from "./RoomScreen";
import { CloseEarly, nameOf, RevealNext } from "./common";
import { Watching } from "./PartyPlay";
import { useMsLeft } from "./PartyPlay3";
import { useDue } from "./PartyPlay6";
import { KiokuPicture } from "./KiokuArt";
import { HIKARI_COLORS, hikariAlive, hikariDone, hikariRight, hikariStep, kietaPoints } from "../../shared/kioku";
import { playFlip, playOut, playPad, playSuccess, playTap } from "../sound";

// ---------------- 消えたのはどれ？ ----------------

export function KietaPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const k = g.kieta!;
  const playing = g.participants.includes(me);
  const mine = k.answers[me];
  const toLook = useMsLeft(k.lookAt);
  const toHide = useMsLeft(k.hideAt);
  const toAsk = useMsLeft(k.askAt);
  const toEnd = useMsLeft(k.endsAt);
  const step = k.revealed ? "reveal" : toLook > 0 ? "lead" : toHide > 0 ? "look" : toAsk > 0 ? "cover" : "ask";
  useDue(k.revealed ? 0 : k.endsAt, send);

  useEffect(() => {
    if (step === "look") playTap();
    if (step === "cover") playFlip();
    if (step === "reveal" && mine) (mine.choice === k.q.missing ? playSuccess : playOut)();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, k.index]);

  const size = k.q.before.length;
  const cards = step === "ask" ? k.q.after : k.q.before;
  const open = step === "look" || step === "ask" || step === "reveal";
  const points = k.revealed ? kietaPoints(k) : {};
  const fastest = Object.keys(points).find((id) => points[id] === 2);

  return (
    <main className="page kieta">
      <div className="draw-head">
        <p className="label">
          {k.index + 1} / {k.config.questions} 問目・絵{size}個
        </p>
        <span className={`timer ${step === "look" ? "hurry" : ""}`}>
          {step === "look" ? Math.ceil(toHide / 1000) : step === "ask" ? Math.ceil(toEnd / 1000) : "-"}
        </span>
      </div>
      <p className="kioku-prompt" role="status">
        {step === "lead" && "絵が3秒だけ出るよ"}
        {step === "look" && "ぜんぶ覚えて！"}
        {step === "cover" && "1つ消して、まぜています…"}
        {step === "ask" && "消えたのはどれ？"}
        {step === "reveal" && `消えたのは「${k.q.missing}」！`}
      </p>
      <div className={`kieta-grid ${size === 9 ? "three" : "four"}`}>
        {cards.map((name, i) => (
          <div key={i} className={`kieta-card ${open ? "" : "down"} ${step === "reveal" ? (name === k.q.missing ? "missing" : "faded") : ""}`}>
            {open && <KiokuPicture name={name} />}
          </div>
        ))}
      </div>
      {k.revealed ? (
        <p className="summary">{fastest ? `一番早かったのは ${nameOf(state, fastest)} さん` : "正解した人はいませんでした"}</p>
      ) : !playing ? (
        <Watching />
      ) : (
        <div className="kieta-choices">
          {k.q.choices.map((name, i) => (
            <button
              key={i}
              className={`btn kieta-choice ${mine?.choice === name ? "selected" : ""}`}
              disabled={step !== "ask" || !!mine}
              onClick={() => send({ type: "kietaAnswer", choice: name })}
            >
              {step === "ask" ? <KiokuPicture name={name} /> : <span className="kieta-hatena">？</span>}
            </button>
          ))}
        </div>
      )}
      {mine && !k.revealed && <p className="summary">回答済み。みんなを待っています…</p>}
      <div className="chips">
        {[...g.participants]
          .sort((a, b) => (k.scores[b] ?? 0) - (k.scores[a] ?? 0))
          .map((id) => (
            <span key={id} className={`chip ${id === me ? "me" : ""} ${k.revealed ? (points[id] ? "ok" : "ng") : k.answers[id] ? "ok" : ""}`}>
              {nameOf(state, id)}{" "}
              <small className="note">
                {k.scores[id] ?? 0}点{k.revealed && (points[id] ? `（+${points[id]}）` : k.answers[id] ? "（×）" : "（答えなし）")}
              </small>
            </span>
          ))}
      </div>
      {k.revealed && (
        <RevealNext state={state} me={me} send={send}>
          次の問題へ
        </RevealNext>
      )}
    </main>
  );
}

// ---------------- 光った順タッチ ----------------

/** Each panel has its own colour, mark, place and pitch, so nobody has to tell the colours apart. */
const PANELS = [
  { name: "赤", mark: "●" },
  { name: "青", mark: "▲" },
  { name: "黄", mark: "■" },
  { name: "緑", mark: "★" },
];

function Order({ panels, wrongAt }: { panels: number[]; wrongAt?: number }) {
  return (
    <span className="hikari-order">
      {panels.map((p, i) => (
        <span key={i} className={`hikari-dot p${p} ${i === wrongAt ? "wrong" : ""}`} role="img" aria-label={PANELS[p].name}>
          {PANELS[p].mark}
        </span>
      ))}
    </span>
  );
}

export function HikariPlay(props: RoomProps) {
  // Taps are kept on the phone first, and belong to one round of one person.
  return <HikariRound key={`${props.state.game!.startedAt}/${props.state.game!.hikari!.index}/${props.me}`} {...props} />;
}

function HikariRound({ state, me, send }: RoomProps) {
  const g = state.game!;
  const h = g.hikari!;
  const length = h.order.length;
  const alive = hikariAlive(h, g.participants);
  const wentOut = g.participants.filter((id) => h.out[id] === h.index);
  const facing = g.participants.filter((id) => alive.includes(id) || wentOut.includes(id));
  const inRound = facing.includes(me);

  const [taps, setTaps] = useState<number[]>(() => h.taps[me] ?? []);
  const tapsRef = useRef(taps);
  const [pressed, setPressed] = useState<number | null>(null);
  const local = { ...h, taps: { ...h.taps, [me]: taps } };
  const right = hikariRight(local, me);
  const missed = right < taps.length;
  const finished = hikariDone(local, me);

  const toShow = useMsLeft(h.showAt);
  const toTap = useMsLeft(h.tapAt);
  const toEnd = useMsLeft(h.endsAt);
  const step = h.revealed ? "reveal" : toShow > 0 ? "lead" : toTap > 0 ? "watch" : "tap";
  const canTap = step === "tap" && inRound && !finished && toEnd > 0;
  useDue(h.revealed ? 0 : h.endsAt, send);

  // Which light is on now. It goes off for a moment in between, so the same panel twice shows as two.
  const pace = hikariStep(length);
  const since = length * pace - toTap;
  const at = step === "watch" ? Math.floor(since / pace) : -1;
  const lit = at >= 0 && since % pace < pace * 0.68 ? h.order[at] : null;
  useEffect(() => {
    if (at >= 0) playPad(h.order[at]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at]);

  useEffect(() => {
    if (pressed === null) return;
    const t = window.setTimeout(() => setPressed(null), 160);
    return () => window.clearTimeout(t);
  }, [pressed, taps.length]);

  const seenBefore = useRef(h.revealed);
  useEffect(() => {
    if (!h.revealed || seenBefore.current || !inRound) return;
    (alive.includes(me) ? playSuccess : playOut)();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [h.revealed]);

  const tap = (panel: number) => {
    const before = tapsRef.current;
    if (!canTap || hikariDone({ ...h, taps: { [me]: before } }, me)) return;
    const next = [...before, panel];
    tapsRef.current = next;
    setTaps(next);
    setPressed(panel);
    if (panel === h.order[before.length]) playPad(panel);
    else playOut();
    // Everything so far goes along each time, so a lost message is made good by the next one.
    send({ type: "hikariTap", index: h.index, taps: next });
  };

  const names = (ids: string[]) => ids.map((id) => nameOf(state, id)).join("、");
  const news = !h.revealed
    ? ""
    : wentOut.length === 0
      ? h.close
        ? "同じ所まで押せたので、誰も脱落しません"
        : "全員せいかい！"
      : h.close
        ? `全員ミス！一番先まで押せた ${names(alive)} が残ります`
        : `${names(wentOut)} 脱落！`;

  return (
    <main className="page hikari">
      <div className="draw-head">
        <p className="label">
          光る数{length}個・残り{alive.length}人
        </p>
        <span className={`timer ${step === "tap" && toEnd <= 3000 ? "hurry" : ""}`}>{step === "tap" ? Math.ceil(toEnd / 1000) : "-"}</span>
      </div>
      <p className="kioku-prompt" role="status">
        {step === "lead" && `${length}個光るよ。よく見て！`}
        {step === "watch" && "順番を覚えて！"}
        {step === "tap" && (!inRound ? "みんなが押しています" : missed ? "あっ、間違い！" : finished ? "ぜんぶ正解！" : `同じ順に押して！ ${taps.length} / ${length}`)}
        {step === "reveal" && (!inRound ? "正解はこの順番" : wentOut.includes(me) ? "あなたは脱落…" : "あなたは勝ち残り！")}
      </p>
      <div className={`hikari-pads ${h.revealed ? "revealed" : ""} ${canTap ? "ready" : ""} ${missed && !h.revealed ? "missed" : ""}`}>
        {PANELS.slice(0, HIKARI_COLORS).map((p, i) => (
          <button
            key={i}
            className={`hikari-pad p${i} ${lit === i || pressed === i ? "lit" : ""}`}
            aria-label={p.name}
            data-sound="none"
            disabled={!canTap}
            onPointerDown={() => tap(i)}
            // A keyboard or screen reader presses without a pointer.
            onClick={(e) => e.detail === 0 && tap(i)}
          >
            {p.mark}
          </button>
        ))}
      </div>
      {h.revealed ? (
        <div className="card hikari-answer">
          <strong>{news}</strong>
          <div>
            <small className="note">正解</small>
            <Order panels={h.order} />
          </div>
          {inRound && right < length && (
            <div>
              <small className="note">あなた</small>
              {taps.length > 0 ? <Order panels={taps} wrongAt={missed ? right : undefined} /> : <span>押せなかった</span>}
            </div>
          )}
        </div>
      ) : !g.participants.includes(me) ? (
        <Watching />
      ) : (
        !inRound && <p className="watch-note">脱落しました。残ったみんなを見守ろう。</p>
      )}
      <div className="chips">
        {facing.map((id) => {
          const n = id === me ? right : hikariRight(h, id);
          const done = id === me ? finished : hikariDone(h, id);
          const out = h.revealed ? wentOut.includes(id) : done && n < length;
          return (
            <span key={id} className={`chip ${id === me ? "me" : ""} ${out ? "ng" : n === length ? "ok" : ""}`}>
              {nameOf(state, id)} <small className="note">{out && !h.revealed ? "ミス！" : `${n} / ${length}`}</small>
            </span>
          );
        })}
      </div>
      {h.revealed && (
        <RevealNext state={state} me={me} send={send}>
          次の回へ
        </RevealNext>
      )}
      <CloseEarly state={state} me={me} ask="光った順タッチを全員分終わりにしますか？" yes="終わる" onConfirm={() => send({ type: "closeRound" })}>
        ここで終わって結果を見る
      </CloseEarly>
    </main>
  );
}
