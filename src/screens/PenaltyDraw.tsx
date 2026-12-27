// 罰ゲームをする人を決める, on the result screen: ルーレット, くじ引き or じゃんけん among those who lost.

import { serverNow } from "../clock";
import { useEffect, useState } from "react";
import type { RoomProps } from "./RoomScreen";
import { fewNames, nameOf, useStalled } from "./common";
import { useMsLeft } from "./PartyPlay3";
import { HandIcon } from "./HandIcon";
import { drawOver, drawWaiting, JANKEN_ALL_MAX, spinRevealAt } from "../../shared/draw";
import { HANDS } from "../../shared/party4";
import type { DrawMethod, PenaltyDraw } from "../../shared/types";
import { playCymbal, playDrumroll, playOut, playTap } from "../sound";

export const METHOD_LABEL: Record<DrawMethod, string> = { roulette: "ルーレット", kuji: "くじ引き", janken: "じゃんけん" };

/** False while the draw is still to be decided, or the roulette is still turning. */
export function useDrawOver(draw: PenaltyDraw | undefined): boolean {
  const [, look] = useState(0);
  const doneAt = draw?.doneAt ?? null;
  useEffect(() => {
    const left = (doneAt ?? 0) - serverNow();
    if (left <= 0) return;
    const t = window.setTimeout(() => look((n) => n + 1), left + 20);
    return () => window.clearTimeout(t);
  }, [doneAt]);
  return !draw || drawOver(draw, serverNow());
}

type DrawProps = RoomProps & { draw: PenaltyDraw };

/** Shown in place of the 罰ゲーム until it is known who gets them. */
export function DrawStage(props: DrawProps) {
  const { state, me, send, draw } = props;
  const playing = state.game!.participants.includes(me);
  return (
    <section className="card penalties penalty-draw">
      <h3 className="sticker-title tilt">罰ゲームをする人を決める</h3>
      {!draw.method ? (
        <>
          <p>
            負けた{draw.from.length}人のうち、<strong>{draw.count}人</strong>が罰ゲーム！
          </p>
          <p className="hint">{fewNames(state, draw.from)}</p>
          {playing ? (
            <>
              <p>どうやって決める？</p>
              <div className="draw-methods">
                {(Object.keys(METHOD_LABEL) as DrawMethod[]).map((method) => (
                  <button key={method} className="btn big" onClick={() => send({ type: "drawMethod", method })}>
                    {METHOD_LABEL[method]}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <p className="hint">決め方を選んでもらっています。</p>
          )}
        </>
      ) : draw.method === "roulette" ? (
        <Spin {...props} />
      ) : (
        <>
          {draw.method === "kuji" ? <Tickets {...props} /> : <Hands {...props} />}
          <Waiting {...props} />
        </>
      )}
    </section>
  );
}

function Spin({ state, draw }: DrawProps) {
  const index = Math.max(0, draw.picked.findIndex((_, i) => serverNow() < spinRevealAt(draw, i)));
  const at = spinRevealAt(draw, index);
  const msLeft = useMsLeft(at);
  useEffect(() => {
    const wait = at - serverNow();
    if (wait <= 0) return;
    playDrumroll(wait);
    // The last name comes up with the 罰ゲーム, which makes the sound itself.
    if (index === draw.count - 1) return;
    const t = window.setTimeout(playCymbal, wait);
    return () => window.clearTimeout(t);
  }, [at, index, draw.count]);

  const shown = draw.picked.slice(0, index);
  const left = draw.from.filter((id) => !shown.includes(id));
  return (
    <>
      <div className="card roulette-stage counting">
        <span className="mash-label">{draw.count > 1 ? `${index + 1}人目は…` : "罰ゲームをするのは…"}</span>
        <span className="mash-big">{Math.ceil(msLeft / 1000)}</span>
        <span className="roulette-name">{nameOf(state, left[Math.floor(msLeft / 110) % left.length])}</span>
      </div>
      {shown.length > 0 && <p className="draw-shown">決まった人：{shown.map((id) => nameOf(state, id)).join("、")}</p>}
    </>
  );
}

/** The lots, face down until everyone has one. */
export function Tickets({ state, me, send, draw }: DrawProps) {
  const { picks, hits } = draw.tickets!;
  const open = draw.doneAt !== null;
  const canPick = !open && draw.from.includes(me) && picks[me] === undefined;
  return (
    <>
      {!open && <p>{canPick ? "1枚選んで引いてね。" : ""}全員が引いたら、いっせいに開きます。ハズレは{draw.count}枚。</p>}
      <div className="kuji-grid">
        {draw.from.map((_, i) => {
          const who = Object.keys(picks).find((id) => picks[id] === i);
          const bad = open && hits.includes(i);
          return (
            <button
              key={i}
              className={`kuji-ticket ${bad ? "bad" : who === me ? "mine" : who ? "taken" : ""}`}
              disabled={!canPick || !!who}
              onClick={() => send({ type: "drawTicket", card: i })}
            >
              <span className="kuji-no">{open ? (bad ? "ハズレ" : "セーフ") : i + 1}</span>
              <small>{who ? nameOf(state, who) : "？"}</small>
            </button>
          );
        })}
      </div>
    </>
  );
}

function Hands({ state, me, send, draw }: DrawProps) {
  const j = draw.janken!;
  const mine = j.hands[me];
  const need = draw.count - draw.picked.length;
  const inIt = j.alive.includes(me);
  useEffect(() => {
    if (j.round > 1) playTap();
  }, [j.round]);
  return (
    <>
      {j.last && <LastHands state={state} draw={draw} />}
      {draw.picked.length > 0 && <p className="draw-shown">決まった人：{draw.picked.map((id) => nameOf(state, id)).join("、")}</p>}
      <p>
        <strong>第{j.round}回戦</strong>　{j.alive.length}人で勝負。{j.alive.length > JANKEN_ALL_MAX ? "アプリが出す手に負けた人" : "負けた人"}から{need}人が罰ゲーム。
      </p>
      {inIt ? (
        <div className="janken-hands">
          {HANDS.map((hand) => (
            <button key={hand} className={`btn big ${mine === hand ? "selected" : ""}`} disabled={!!mine} onClick={() => send({ type: "drawHand", hand, round: j.round })}>
              <HandIcon hand={hand} />
            </button>
          ))}
        </div>
      ) : (
        draw.from.includes(me) && !draw.picked.includes(me) && <p className="mark win draw-safe">あなたはセーフ！</p>
      )}
    </>
  );
}

/** What everyone showed in the round that has just ended. */
export function LastHands({ state, draw }: Pick<DrawProps, "state" | "draw">) {
  const { alive, hands, app, losers } = draw.janken!.last!;
  return (
    <div className="draw-last">
      <p className="hint">
        第{draw.janken!.round - 1}回戦：{losers.length === 0 ? "あいこ！もう一回" : `${fewNames(state, losers)} の負け`}
      </p>
      <div className="chips">
        {app && (
          <span className="chip draw-app">
            アプリ <HandIcon hand={app} />
          </span>
        )}
        {alive.map((id) => (
          <span key={id} className={`chip ${losers.includes(id) ? "draw-lost" : ""}`}>
            {nameOf(state, id)} <HandIcon hand={hands[id]} />
          </span>
        ))}
      </div>
    </div>
  );
}

/** Who has yet to draw, and a way on without them when their phones are offline or they take too long. */
function Waiting({ state, me, send, draw }: DrawProps) {
  const waiting = drawWaiting(draw);
  const stalled = useStalled(`${draw.janken?.round ?? 0}/${waiting.length}`);
  const offline = waiting.every((id) => !state.players.find((p) => p.id === id)?.connected);
  if (waiting.length === 0) return null;
  const canSkip = state.game!.participants.includes(me) && !waiting.includes(me) && (stalled || offline);
  return (
    <>
      <p className="hint">まだの人：{fewNames(state, waiting)}</p>
      {canSkip && (
        <button className="btn small" onClick={() => send({ type: "drawRest" })}>
          まだの人の分は自動で決める
        </button>
      )}
    </>
  );
}

/** ジャン！ as the people with a 罰ゲーム come up, and a buzz on their own phones. Silent when coming back to an old result. */
export function useDrawSound(draw: PenaltyDraw | undefined, over: boolean, me: string) {
  const [waited, setWaited] = useState(!over);
  useEffect(() => {
    if (!over || !waited) return;
    setWaited(false);
    playCymbal();
    if (!draw?.picked.includes(me)) return;
    window.setTimeout(playOut, 500);
  }, [over, waited, draw, me]);
}
