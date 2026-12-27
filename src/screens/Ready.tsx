import { useEffect, useState } from "react";
import type { RoomProps } from "./RoomScreen";
import { PlayerChip } from "./common";
import { gameSummary, gameTitle } from "./Entry";
import { ENDINGS, pointsFor, rulesFor } from "../rules";
import { PenaltyCount } from "./Penalties";
import { manyCanLose } from "../../shared/draw";
import { canChooseOneLoss, endsAtOneLoss } from "../../shared/oneloss";
import { SeatOrder } from "./Seating";
import { ChinchiroHands } from "./ChinchiroHands";

/** 準備OK: shows the rules, and the game starts once every participant has tapped OK. */
export default function Ready({ state, me, send }: RoomProps) {
  const spec = state.pendingGame;
  const ready = state.ready;
  // The phone that chose the game was scrolled down the game list; show the rules from the top.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  const [details, setDetails] = useState(false);
  if (!spec || !ready) return null;

  const players = state.players.filter((p) => ready.participants.includes(p.id));
  const waiting = players.filter((p) => !ready.ok.includes(p.id));
  const plays = ready.participants.includes(me);
  const done = ready.ok.includes(me);
  const oneLoss = endsAtOneLoss(state.settings, spec);
  const points = pointsFor(spec, oneLoss);
  // Only people whose phones are offline are left: offer to go ahead without them.
  const canSkip = waiting.length > 0 && ready.ok.length > 0 && waiting.every((p) => !p.connected);

  return (
    <main className="page ready">
      <h2 className="page-title">{gameTitle(spec)}</h2>
      <p className="summary">{gameSummary(spec)}</p>

      <section className="card">
        <h3 className="sticker-title tilt">ルール</h3>
        <ul className="ready-rules">
          {(points && !details ? points : rulesFor(spec, ready.participants.length, oneLoss)).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        {points && (
          <button className="btn small rules-more" aria-expanded={details} onClick={() => setDetails(!details)}>
            {details ? "要点だけにする" : "詳しく見る"}
          </button>
        )}
      </section>

      {spec.game === "chinchiro" && (
        <section className="card">
          <ChinchiroHands />
        </section>
      )}

      {canChooseOneLoss(spec) && (
        <section className="card">
          <div className="field">
            <span>終わり方</span>
            <div className="segmented endings">
              {[true, false].map((on) => (
                <button key={String(on)} className={oneLoss === on ? "active" : ""} aria-pressed={oneLoss === on} onClick={() => send({ type: "oneLoss", on })}>
                  {on ? ENDINGS.oneLoss : ENDINGS.toEnd}
                </button>
              ))}
            </div>
            <p className="hint">{oneLoss ? "最初に負けた人が出たところで終わります。" : "負けた人が出ても、残った人で続けます。"}次に遊ぶときも、この設定のままです。</p>
          </div>
        </section>
      )}

      {manyCanLose(spec, oneLoss) && (
        <section className="card">
          <PenaltyCount state={state} send={send} />
        </section>
      )}

      <SeatOrder state={state} players={ready.participants} />

      <section className="card">
        <h3 className="sticker-title">
          準備OK{" "}
          <span className="count">
            {ready.ok.length}/{players.length}人
          </span>
        </h3>
        <div className="chips">
          {players.map((p) => {
            const ok = ready.ok.includes(p.id);
            return (
              <span key={p.id} className={ok ? "ready-chip ok" : "ready-chip"}>
                <PlayerChip player={p} me={me} note={ok ? "OK" : p.connected ? "まだ" : "接続切れ"} />
              </span>
            );
          })}
        </div>
      </section>

      <button className="btn ghost" onClick={() => send({ type: "toSelect" })}>
        ゲームを選び直す
      </button>

      <div className="ready-bar">
        {canSkip && (
          <button className="btn" onClick={() => send({ type: "readySkip" })}>
            接続が切れている人を待たずに始める
          </button>
        )}
        {!plays ? (
          <p className="ready-wait">今回は見学です。全員の準備OKで始まります</p>
        ) : done ? (
          <p className="ready-wait">OK！あと{waiting.length}人を待っています</p>
        ) : (
          <button className="btn primary big" onClick={() => send({ type: "readyOk" })}>
            準備OK！
          </button>
        )}
      </div>
    </main>
  );
}
