// Play and result screens for 一斉あっちむいてホイ: one pointer against everyone else.

import { useEffect } from "react";
import type { RoomProps } from "./RoomScreen";
import { nameOf } from "./common";
import { useSecondsLeft, Watching } from "./PartyPlay";
import { useMsLeft } from "./PartyPlay3";
import { useDue } from "./PartyPlay6";
import { HOI_DIRS, hoiFaces, hoiLosers, hoiPointer } from "../../shared/hoi";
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
      {dir === "up" ? (
        // Seen from below: the neck and chin show, the face is squeezed to the top and there is hardly any hair.
        <g stroke={INK} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 44v17h20V44z" fill={SKIN} />
          <circle cx="10" cy="38" r="5" fill={SKIN} />
          <circle cx="54" cy="38" r="5" fill={SKIN} />
          <circle cx="32" cy="29" r="23" fill={SKIN} />
          <path d="M18 11a23 23 0 0 1 28 0Q32 6 18 11z" fill={INK} />
          <circle cx="23" cy="16" r="2" fill={INK} stroke="none" />
          <circle cx="41" cy="16" r="2" fill={INK} stroke="none" />
          <path d="M30 21v.1M34 21v.1" fill="none" strokeWidth="2.6" />
          <path d="M27 28q5-3 10 0" fill="none" strokeWidth="2.6" />
          <path d="M23 41q9 6 18 0" fill="none" strokeWidth="2.2" />
        </g>
      ) : (
        <g stroke={INK} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <circle cx={10 - x * 0.35} cy={34 - y * 0.35} r="5" fill={SKIN} />
          <circle cx={54 - x * 0.35} cy={34 - y * 0.35} r="5" fill={SKIN} />
          <circle cx="32" cy="33" r="23" fill={SKIN} />
          {/* Looking down shows more hair. */}
          <path d={`M10 28a22.5 22.5 0 0 1 44 0C46 ${17 + y} 20 ${17 + y} 10 28z`} fill={INK} />
          <g transform={`translate(${x} ${y})`}>
            <circle cx="24" cy="33" r="2" fill={INK} stroke="none" />
            <circle cx="40" cy="33" r="2" fill={INK} stroke="none" />
            <path d="M32 35v4M27 45q5 4 10 0" fill="none" strokeWidth="2.6" />
          </g>
        </g>
      )}
    </svg>
  );
}

/** Hearts left, with the lost ones hollow. */
export function Hearts({ left, max }: { left: number; max: number }) {
  return (
    <span className="hearts" role="img" aria-label={`ハート残り${left}個`}>
      {Array.from({ length: Math.max(left, max) }, (_, i) => (
        <svg key={i} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 21C4 15 2 11 2.5 7.5 3.5 2.5 9.5 2 12 7c2.5-5 8.5-4.5 9.5.5C22 11 20 15 12 21z" fill={i < left ? "#ff6b4a" : "#fffdf5"} stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
        </svg>
      ))}
    </span>
  );
}

export function HoiPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const h = g.hoi!;
  const pointer = hoiPointer(h);
  const faces = hoiFaces(h);
  const pointing = pointer === me;
  const picking = h.order.includes(me);
  const hit = h.outs.includes(me);
  const mine = h.answers[me];
  const secs = useSecondsLeft(h.endsAt);
  const toShow = useMsLeft(h.showAt);
  const shown = h.revealed && toShow === 0;
  const losers = hoiLosers(h);
  const nextPointer = hoiPointer(h, h.turn + 1);
  useDue(h.revealed ? h.nextAt : h.endsAt, send);
  useEffect(() => {
    if (!shown) return;
    playCymbal();
    if (picking) (pointing ? h.outs.length > 0 : !hit) ? playSuccess() : playOut();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, h.turn]);

  return (
    <main className="page hoi">
      <div className="draw-head">
        <p className="label">{h.turn + 1}回目・ハートが0になったら負け</p>
        {!h.revealed && <span className={`timer ${secs <= 3 ? "hurry" : ""}`}>{secs}</span>}
      </div>
      <div className={`turn-banner ${pointing ? "mine" : ""}`}>{pointing ? "あなたが指す人！" : `指す人は ${nameOf(state, pointer)} さん`}</div>

      {h.revealed ? (
        <div className={`card hoi-stage ${shown ? "go" : ""}`}>
          {shown && <PointIcon dir={h.answers[pointer]} />}
          <span className="pad-big">{shown ? "ホイ！" : "あっちむいて…"}</span>
          {shown && picking && (
            <strong>{pointing ? (h.outs.length ? `${h.outs.length}人に当てた！` : "だれにも当たらなかった") : hit ? "同じ方向！ハートが1つ減った" : "よけた！セーフ"}</strong>
          )}
        </div>
      ) : (
        <>
          {picking ? (
            <>
              <p className="summary">{pointing ? "同じ方向を向いた人のハートが減る" : "指と同じ方向を向くとハートが減る"}</p>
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
                    <b className="hoi-word">{DIR_LABEL[d]}</b>
                  </button>
                ))}
                <span className="hoi-center">{mine ? "OK" : "？"}</span>
              </div>
            </>
          ) : (
            <Watching />
          )}
          {(h.waiting?.length ?? 0) > 0 && <p className="hint">まだの人：{h.waiting!.map((id) => nameOf(state, id)).join("、")}</p>}
        </>
      )}

      {shown && (
        <>
          <div className={`ng-list ${faces.length > 4 ? "hoi-many" : ""}`}>
            {faces.map((id) => {
              const out = h.outs.includes(id);
              return (
                <div key={id} className={`card ng-row ${out ? "out" : "won"} ${id === me ? "me" : ""}`}>
                  <span className="who">
                    {nameOf(state, id)}
                    <Hearts left={h.hearts[id]} max={h.config.hearts} />
                  </span>
                  <FaceIcon dir={h.answers[id]} />
                  <span className={`mark ${out ? "lose" : "win"}`}>{out ? "ハート−1" : "セーフ"}</span>
                </div>
              );
            })}
          </div>
          <p className="summary">
            {losers.length
              ? `${losers.map((id) => `${nameOf(state, id)} さん`).join("、")}のハートが0に！`
              : nextPointer === me
                ? "次はあなたが指す人"
                : `次に指す人は ${nameOf(state, nextPointer)} さん`}
          </p>
        </>
      )}

      {/* Held back until 「ホイ！」 so the hearts don't give the result away; then they are in the rows above. */}
      {!h.revealed && (
        <div className="chips">
          {h.order.map((id) => (
            <span key={id} className={`chip ${id === me ? "me" : ""}`}>
              {nameOf(state, id)} <Hearts left={h.hearts[id]} max={h.config.hearts} />
            </span>
          ))}
        </div>
      )}
    </main>
  );
}
