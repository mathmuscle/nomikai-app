// Play and result screens for 大富豪.

import { useEffect, useState } from "react";
import type { DaifugoState } from "../../shared/types";
import type { RoomProps } from "./RoomScreen";
import { nameOf } from "./common";
import { Watching } from "./PartyPlay";
import { useDue } from "./PartyPlay6";
import { Card, Others, Ranking } from "./CardPlay";
import { rankLabel, sortHand, SUIT_MARK } from "../../shared/cards";
import {
  canPlayDaifugo,
  DAIFUGO_TURN_MS,
  daifugoActive,
  daifugoFoul,
  daifugoOut,
  daifugoRanking,
  daifugoReceiver,
  daifugoReversed,
  daifugoTitle,
  strength,
} from "../../shared/daifugo";
import { DAIFUGO_RULES, daifugoRulesOn } from "../rules";
import { playConfirm, playCymbal, playTap, vibrate } from "../sound";

/** Weakest number first, as in 大富豪. */
const RANKS = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 1, 2];

/** Seconds left this turn, on this phone's own clock so that a wrong clock doesn't matter. */
function useTurnLeft(turns: number, on: boolean): number {
  const [left, setLeft] = useState(DAIFUGO_TURN_MS);
  useEffect(() => {
    if (!on) return;
    const start = Date.now();
    const show = () => setLeft(Math.max(0, DAIFUGO_TURN_MS - (Date.now() - start)));
    show();
    const t = window.setInterval(show, 250);
    return () => window.clearInterval(t);
  }, [turns, on]);
  return Math.ceil(left / 1000);
}

function stepTitle(f: DaifugoState, receiver: string): string {
  const { kind, n } = f.step!.queue[0];
  if (kind === "give") return `7渡し：${receiver}に${n}枚まで`;
  if (kind === "drop") return `10捨て：${n}枚まで捨てられる`;
  return `Qボンバー：数字を${n}つまで指定`;
}

export function DaifugoPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const f = g.daifugo!;
  const mine = f.turn === me;
  const step = f.step?.queue[0] ?? null;
  const hand = sortHand(f.hands[me] ?? [], strength);
  const turns = f.turns ?? 0;
  const [sel, setSel] = useState<string[]>([]);
  const [ranks, setRanks] = useState<number[]>([]);
  const left = useTurnLeft(turns, !!f.turnEndsAt);
  useDue(f.turnEndsAt ?? 0, send);
  const fieldKey = f.field ? f.field.cards.join() : "";
  useEffect(() => {
    setSel([]);
    setRanks([]);
  }, [f.turn, fieldKey, turns]);
  const notes = f.last?.notes ?? [];
  const lastKey = f.last?.cards ? f.last.cards.join() + notes.join() : "";
  useEffect(() => {
    if (lastKey) (notes.length > 0 ? playCymbal : playTap)();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastKey]);
  // Your turn: a sound and a buzz, in case the phone is on the table.
  useEffect(() => {
    if (!mine) return;
    playConfirm();
    vibrate([80, 60, 80]);
  }, [mine]);

  const who = (id: string) => (id === me ? "あなた" : `${nameOf(state, id)} さん`);
  const limit = step && step.kind !== "bomb" ? step.n : Infinity;
  const toggle = (c: string) => setSel((s) => (s.includes(c) ? s.filter((x) => x !== c) : s.length < limit ? [...s, c] : s));
  const toggleRank = (r: number) => setRanks((s) => (s.includes(r) ? s.filter((x) => x !== r) : s.length < step!.n ? [...s, r] : s));
  const ok = !step && canPlayDaifugo(f, sel);
  const foul = ok && sel.length === hand.length && daifugoFoul(f, sel);
  const order = daifugoRanking(f);
  const title = (id: string) => daifugoTitle(order.indexOf(id), order.length);
  const outs = daifugoOut(f);
  const why = f.bottom?.find((b) => b.id === me)?.why;
  // カード交換 and 7渡し stay on screen for one lap.
  const swaps = (f.swaps ?? []).filter((x) => turns - x.at < f.order.length);
  const on = daifugoRulesOn(f.rules);

  return (
    <main className="page daifugo">
      <div className={`turn-banner ${mine ? "mine" : ""}`}>
        {mine ? "あなたの番！" : `${nameOf(state, f.turn)} さんの番`}
        {!!f.turnEndsAt && <span className={`daifugo-left ${left <= 5 ? "hurry" : ""}`}>あと{left}秒</span>}
      </div>
      {(f.revolution || f.jback || f.lock) && (
        <div className="daifugo-now">
          {f.revolution && <span className="hot">革命中</span>}
          {f.jback && <span className="hot">Jバック中</span>}
          {(f.revolution || f.jback) && <span>{daifugoReversed(f) ? "弱い数字ほど強い" : "強さはふつう"}</span>}
          {f.lock && <span>{f.lock.map((s) => SUIT_MARK[s]).join("")}しばり</span>}
        </div>
      )}
      <div className="card doubt-pile">
        <span className="mash-label">{f.field ? `場：${nameOf(state, f.field.by)} さん` : "場は空（何でも出せる）"}</span>
        {f.field && (
          <div className="hand">
            {f.field.cards.map((c) => (
              <Card key={c} c={c} />
            ))}
          </div>
        )}
        {!f.field && f.last?.cards && (
          <div className="hand daifugo-before">
            {f.last.cards.map((c) => (
              <Card key={c} c={c} small dim />
            ))}
          </div>
        )}
        {notes.length > 0 && (
          <strong className="daifugo-notes">
            {who(f.last!.id)}：{notes.join("・")}！
          </strong>
        )}
        {f.passed.length > 0 && (
          <small className="hint">
            {f.rules?.skip5 ? "パス・スキップ" : "パス"}：{f.passed.map((id) => nameOf(state, id)).join("、")}
          </small>
        )}
        {step && !mine && <small className="hint">{nameOf(state, f.turn)} さんがカードを選んでいます</small>}
      </div>
      {swaps.map((x, i) => (
        <p key={i} className="summary daifugo-swap">
          {x.to === me ? `${nameOf(state, x.from)} さんからもらった：` : `${nameOf(state, x.to)} さんに渡した：`}
          {x.cards.map((c) => (
            <Card key={c} c={c} small />
          ))}
        </p>
      ))}
      {g.participants.includes(me) ? (
        <section className="card">
          <span className="sticker-title tilt">あなたの手札（{hand.length}枚）</span>
          {outs.includes(me) ? (
            <p className="summary">
              {why === "foul" ? "反則あがり…" : why === "fall" ? "都落ち…" : "あがり！"}（{title(me)}）
            </p>
          ) : (
            <>
              {mine && step && <p className="daifugo-step">{stepTitle(f, who(daifugoReceiver(f)))}</p>}
              {mine && step?.kind === "bomb" && (
                <div className="daifugo-ranks">
                  {RANKS.map((r) => (
                    <button key={r} className={`btn small ${ranks.includes(r) ? "selected" : ""}`} onClick={() => toggleRank(r)}>
                      {rankLabel(r)}
                    </button>
                  ))}
                </div>
              )}
              <div className="hand">
                {hand.map((c) => (
                  <Card key={c} c={c} selected={sel.includes(c)} onClick={mine && step?.kind !== "bomb" ? () => toggle(c) : undefined} />
                ))}
              </div>
            </>
          )}
          {mine && step && (
            <button className="btn primary big" onClick={() => send(step.kind === "bomb" ? { type: "daifugoStep", ranks } : { type: "daifugoStep", cards: sel })}>
              {step.kind === "bomb"
                ? ranks.length > 0
                  ? `「${ranks.map(rankLabel).join("・")}」を捨てさせる`
                  : "指定しない"
                : sel.length > 0
                  ? `${sel.length}枚${step.kind === "give" ? "渡す" : "捨てる"}`
                  : step.kind === "give"
                    ? "渡さない"
                    : "捨てない"}
            </button>
          )}
          {mine && !step && (
            <>
              {foul && <p className="daifugo-foul">このカードであがると反則で、大貧民になります</p>}
              <div className="hilo-buttons">
                <button className="btn big" disabled={!f.field} onClick={() => send({ type: "daifugoPass" })}>
                  パス
                </button>
                <button className={`btn big ${foul ? "danger" : "primary"}`} disabled={!ok} onClick={() => send({ type: "daifugoPlay", cards: sel })}>
                  出す
                </button>
              </div>
            </>
          )}
        </section>
      ) : (
        <Watching />
      )}
      <Others state={state} hands={Object.fromEntries(daifugoActive(f).map((id) => [id, f.hands[id]]))} turn={f.turn} />
      {outs.length > 0 && <p className="hint">あがり：{outs.map((id) => `${nameOf(state, id)}（${title(id)}）`).join("、")}</p>}
      <p className="hint">
        強さは 3＜4＜…＜K＜A＜2{f.rules?.joker ? "＜ジョーカー" : ""}。場と同じ枚数で、より強いカードを出せます。パスしても、誰かが出せばまた参加できます。
      </p>
      {on.length > 0 && (
        <details className="daifugo-rules">
          <summary>今回のルール：{on.map((k) => DAIFUGO_RULES[k].name).join("・")}</summary>
          <ul>
            {on.map((k) => (
              <li key={k}>
                <b>{DAIFUGO_RULES[k].name}</b>：{DAIFUGO_RULES[k].text}
              </li>
            ))}
          </ul>
        </details>
      )}
    </main>
  );
}

export function DaifugoResult(props: RoomProps) {
  const f = props.state.game!.daifugo!;
  const order = daifugoRanking(f);
  const why = (id: string) => {
    const out = f.bottom?.find((b) => b.id === id);
    return !out ? "" : out.why === "foul" ? "・反則あがり" : "・都落ち";
  };
  return <Ranking state={props.state} me={props.me} order={order} label={(i) => daifugoTitle(i, order.length) + why(order[i])} />;
}
