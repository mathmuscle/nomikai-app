// Play and result screens for 一斉あっちむいてホイ: one pointer against everyone else.

import { useEffect } from "react";
import type { RoomProps } from "./RoomScreen";
import { nameOf } from "./common";
import { useSecondsLeft, Watching } from "./PartyPlay";
import { Scoreboard, useMsLeft } from "./PartyPlay3";
import { useDue } from "./PartyPlay6";
import { HOI_DIRS } from "../../shared/hoi";
import type { HoiDir } from "../../shared/types";
import { playCymbal, playOut, playSuccess } from "../sound";

const DIR_LABEL: Record<HoiDir, string> = { up: "上", down: "下", left: "左", right: "右" };
const TURN: Record<HoiDir, number> = { up: 0, right: 90, down: 180, left: 270 };
/** How far the eyes, nose and mouth slide when the head turns. */
const LOOK: Record<HoiDir, [number, number]> = { up: [0, -11], down: [0, 8], left: [-15, 0], right: [15, 0] };

const INK = "#1e1e24";
const SKIN = "#ffcf9e";

/** A pointing hand. */
export function PointIcon({ dir }: { dir: HoiDir }) {
  return (
    <svg className="hoi-icon" viewBox="0 0 64 64" role="img" aria-label={`${DIR_LABEL[dir]}を指す`}>
      <g transform={`rotate(${TURN[dir]} 32 32)`} stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" fill={SKIN}>
        <path d="M22 52h22v9H22z" fill="#ff6b4a" />
        <path d="M20 52V9a5 5 0 0 1 10 0v19h12a7 7 0 0 1 7 7v9a8 8 0 0 1-8 8z" />
        <path d="M30 28v9M37 28v9M43 29v8" fill="none" strokeWidth="2.6" />
        <path d="M20 34l-5 3a5 5 0 0 0 0 8l12 4" />
      </g>
    </svg>
  );
}

/** A face looking straight ahead, or turned one way. */
export function FaceIcon({ dir }: { dir: HoiDir | null }) {
  const [x, y] = dir ? LOOK[dir] : [0, 0];
  return (
    <svg className="hoi-icon" viewBox="0 0 64 64" role="img" aria-label={dir ? `${DIR_LABEL[dir]}を向く` : "正面を向く"}>
      <g stroke={INK} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <circle cx={10 - x * 0.35} cy={34 - y * 0.35} r="5" fill={SKIN} />
        <circle cx={54 - x * 0.35} cy={34 - y * 0.35} r="5" fill={SKIN} />
        <circle cx="32" cy="33" r="23" fill={SKIN} />
        {/* Looking up shows less hair, looking down shows more. */}
        <path d={`M10 28a22.5 22.5 0 0 1 44 0C46 ${17 + y} 20 ${17 + y} 10 28z`} fill={INK} />
        <g transform={`translate(${x} ${y})`}>
          <circle cx="24" cy="33" r="2" fill={INK} stroke="none" />
          <circle cx="40" cy="33" r="2" fill={INK} stroke="none" />
          <path d="M32 35v4M27 45q5 4 10 0" fill="none" strokeWidth="2.6" />
        </g>
      </g>
    </svg>
  );
}

export function HoiPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const h = g.hoi!;
  const pointing = h.pointer === me;
  const picking = pointing || h.alive.includes(me);
  const mine = h.answers[me];
  const secs = useSecondsLeft(h.endsAt);
  const toShow = useMsLeft(h.showAt);
  const shown = h.revealed && toShow === 0;
  const pointed = h.answers[h.pointer];
  useDue(h.revealed ? h.nextAt : h.endsAt, send);
  useEffect(() => {
    if (!shown) return;
    playCymbal();
    if (picking) (pointing ? h.outs.length > 0 : !h.outs.includes(me)) ? playSuccess() : playOut();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, h.turn]);

  return (
    <main className="page hoi">
      <div className="draw-head">
        <p className="label">
          {h.round + 1} / {h.config.rounds} 人目の指す人・残り{h.alive.length}人
        </p>
        {!h.revealed && <span className={`timer ${secs <= 3 ? "hurry" : ""}`}>{secs}</span>}
      </div>
      <div className={`turn-banner ${pointing ? "mine" : ""}`}>{pointing ? "あなたが指す人！" : `指す人は ${nameOf(state, h.pointer)} さん`}</div>

      {h.revealed ? (
        <div className={`card hoi-stage ${shown ? "go" : ""}`}>
          {shown && <PointIcon dir={pointed} />}
          <span className="pad-big">{shown ? "ホイ！" : "あっちむいて…"}</span>
          {shown && picking && <strong>{pointing ? `${h.outs.length}人に当てた` : h.outs.includes(me) ? "あなたはアウト！" : "あなたはセーフ！"}</strong>}
        </div>
      ) : (
        <>
          {picking ? (
            <>
              <p className="summary">{pointing ? "指す方向を選んで、みんなに当てよう" : "指される方向を読んで、違う方を向こう"}</p>
              <div className="hoi-cross">
                {HOI_DIRS.map((d) => (
                  <button
                    key={d}
                    className={`btn big hoi-${d} ${mine === d ? "selected" : ""}`}
                    aria-label={DIR_LABEL[d]}
                    aria-pressed={mine === d}
                    onClick={() => send({ type: "hoiAnswer", dir: d })}
                  >
                    {pointing ? <PointIcon dir={d} /> : <FaceIcon dir={d} />}
                  </button>
                ))}
                <span className="hoi-center">{mine ? DIR_LABEL[mine] : "？"}</span>
              </div>
            </>
          ) : g.participants.includes(me) ? (
            <p className="watch-note">アウト！次の指す人が決まったら復活します。</p>
          ) : (
            <Watching />
          )}
          {(h.waiting?.length ?? 0) > 0 && <p className="hint">まだの人：{h.waiting!.map((id) => nameOf(state, id)).join("、")}</p>}
        </>
      )}

      {shown && (
        <>
          <div className={`ng-list ${h.alive.length > 4 ? "hoi-many" : ""}`}>
            {h.alive.map((id) => {
              const out = h.outs.includes(id);
              return (
                <div key={id} className={`card ng-row ${out ? "out" : "won"} ${id === me ? "me" : ""}`}>
                  <span className="who">{nameOf(state, id)}</span>
                  <FaceIcon dir={h.answers[id]} />
                  <span className={`mark ${out ? "lose" : "win"}`}>{out ? "アウト" : "セーフ"}</span>
                </div>
              );
            })}
          </div>
          {h.next && (
            <p className="summary">
              {h.outs.includes(h.next) ? "全員アウト！" : `最後まで残ったのは ${nameOf(state, h.next)} さん！`}
              {h.round + 1 < h.config.rounds && (h.outs.includes(h.next) ? `抽選で次の指す人は ${nameOf(state, h.next)} さん` : "次の指す人です")}
            </p>
          )}
        </>
      )}

      {h.past.length > 0 && !h.revealed && (
        <p className="hint hoi-past">
          {nameOf(state, h.pointer)} さんがここまで指した向き：
          {h.past.map((d, i) => (
            <PointIcon key={i} dir={d} />
          ))}
        </p>
      )}
      {/* The new points are held back until 「ホイ！」 so they don't give the result away. */}
      {(!h.revealed || shown) && <Scoreboard state={state} me={me} scores={h.scores} />}
    </main>
  );
}

export function HoiResult(props: RoomProps) {
  return (
    <>
      <p className="summary">当てた・かわした点数</p>
      <Scoreboard state={props.state} me={props.me} scores={props.state.game!.hoi!.scores} />
    </>
  );
}
