// Play and result screens for 大富豪.

import { useEffect, useState } from "react";
import type { DaifugoState } from "../../shared/types";
import type { RoomProps } from "./RoomScreen";
import { nameOf } from "./common";
import { useDue } from "./PartyPlay6";
import { Backs, doubtSides, FitHand, Ranking, wayFrom } from "./CardPlay";
import { clockwiseFrom, Felt, NameTag } from "./Table";
import { JOKER, rankLabel, rankOf, sortHand, SUIT_MARK, suitOf } from "../../shared/cards";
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

const cardText = (c: string) => (c === JOKER ? "ジョーカー" : `${SUIT_MARK[suitOf(c)]}${rankLabel(rankOf(c))}`);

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
  const partners = [...new Set(swaps.map((x) => (x.to === me ? x.from : x.to)))];
  const swapped = (id: string) => {
    const got = swaps.filter((x) => x.from === id).flatMap((x) => x.cards.map(cardText));
    const gave = swaps.filter((x) => x.to === id).flatMap((x) => x.cards.map(cardText));
    return [got.length > 0 && `から ${got.join(" ")}`, gave.length > 0 && `渡した ${gave.join(" ")}`].filter(Boolean).join("／");
  };
  const joined = f.order.includes(me);
  const bombing = mine && step?.kind === "bomb";

  const [near, ...others] = clockwiseFrom(f.order.indexOf(me), f.order.length).map((i) => f.order[i]);
  const sides = doubtSides(others.length);
  const fate = (id: string) => {
    const lost = f.bottom?.find((b) => b.id === id)?.why;
    return lost === "foul" ? "反則あがり" : lost === "fall" ? "都落ち" : "あがり";
  };
  const seat = (id: string) => {
    const out = outs.includes(id);
    return (
      <div key={id} className={`doubt-seat ${out ? "daifugo-gone" : ""}`}>
        <NameTag names={[nameOf(state, id)]} now={id === f.turn} note={out ? title(id) : `${f.hands[id].length}枚`} />
        {!out && <Backs n={f.hands[id].length} />}
        {out ? (
          <span className="daifugo-fate">{fate(id)}</span>
        ) : (
          // Being skipped counts as a pass, and the two can't be told apart afterwards.
          f.passed.includes(id) && <span className="doubt-shout">{f.rules?.skip5 ? "お休み" : "パス"}</span>
        )}
      </div>
    );
  };

  // After 8切り and the like the field is already empty, but what was played is still shown, faded.
  const laid = f.field?.cards ?? f.last?.cards ?? null;
  const laidBy = f.field?.by ?? f.last?.id ?? "";
  const reversed = daifugoReversed(f);
  const active = daifugoActive(f);
  const away = active.includes(me) ? (active.indexOf(me) - active.indexOf(f.turn) + active.length) % active.length : 0;

  const center = (
    <>
      {(f.revolution || f.jback || f.lock) && (
        <div className="daifugo-now">
          {f.revolution && <span className="hot">革命中</span>}
          {f.jback && <span className="hot">Jバック</span>}
          {f.lock && <span>{f.lock.map((s) => SUIT_MARK[s]).join("")}しばり</span>}
        </div>
      )}
      {laid ? (
        <div key={laid.join()} className={`daifugo-field ${f.field ? "" : "gone"}`} style={wayFrom(sides, others.indexOf(laidBy))}>
          <FitHand hand={laid} sel={[]} real={null} />
        </div>
      ) : (
        <span className="daifugo-empty">場は空</span>
      )}
      {notes.length > 0 && <strong className="daifugo-notes">{notes.join("・")}！</strong>}
      <p className="daifugo-by">{f.field ? `${who(laidBy)}のカード` : "何でも出せる"}</p>
    </>
  );

  const action = !joined ? (
    <div className="doubt-next">
      <span>見学中です</span>
    </div>
  ) : outs.includes(me) ? (
    <div className="doubt-next me">
      <strong>
        {fate(me)}
        {why ? "…" : "！"}（{title(me)}）
      </strong>
    </div>
  ) : !mine ? (
    <div className="doubt-next">
      <strong>{step ? `${nameOf(state, f.turn)} さんがカードを選んでいます` : f.passed.includes(me) ? "お休み中" : away === 1 ? "次があなたの番" : `あなたの番まであと${away}人`}</strong>
      {f.passed.includes(me) && <span>誰かが出せばまた参加できます</span>}
    </div>
  ) : step ? (
    <button className="btn primary big doubt-btn" onClick={() => send(step.kind === "bomb" ? { type: "daifugoStep", ranks } : { type: "daifugoStep", cards: sel })}>
      {step.kind === "bomb"
        ? ranks.length > 0
          ? `「${ranks.map(rankLabel).join("・")}」を捨てさせる`
          : "指定しない"
        : sel.length > 0
          ? `${sel.length}枚${step.kind === "give" ? "渡す" : "捨てる"}`
          : step.kind === "give"
            ? "渡さない"
            : "捨てない"}
      <small>{stepTitle(f, who(daifugoReceiver(f)))}</small>
    </button>
  ) : (
    <div className="doubt-choice">
      <button className={`btn big doubt-btn ${foul ? "danger" : "primary"}`} disabled={!ok} onClick={() => send({ type: "daifugoPlay", cards: sel })}>
        {sel.length > 0 ? `${sel.length}枚出す` : "出す"}
        <small>{foul ? "反則あがりで大貧民になります" : ok ? "これで出せます" : sel.length > 0 ? "出せない組み合わせ" : f.field ? `場より強い${f.field.cards.length}枚を選んでね` : "カードを選んでね"}</small>
      </button>
      <button className="btn big doubt-btn pass" disabled={!f.field} onClick={() => send({ type: "daifugoPass" })}>
        パス
      </button>
    </div>
  );

  // `doubt` pins the page to one screen and lays out the table (see .page.doubt in styles.css).
  return (
    <main className="page doubt daifugo">
      <div className={`turn-banner ${mine ? "mine" : ""}`} aria-live="polite">
        <span>
          {mine ? "あなたの番！" : `${nameOf(state, f.turn)} さんの番`}
          {!!f.turnEndsAt && (
            <span className={`daifugo-left ${left <= 5 ? "hurry" : ""}`} aria-live="off">
              あと{left}秒
            </span>
          )}
        </span>
      </div>

      <Felt className={`doubt-table ${!joined || outs.includes(me) ? "no-hand" : ""}`}>
        <div className="doubt-ring">
          {bombing ? (
            <div className="daifugo-ranks">
              <strong>みんなに捨てさせる数字</strong>
              {RANKS.map((r) => (
                <button key={r} className={`btn small ${ranks.includes(r) ? "selected" : ""}`} onClick={() => toggleRank(r)}>
                  {rankLabel(r)}
                </button>
              ))}
            </div>
          ) : (
            <>
              {(["top", "left", "right"] as const).map((side) => (
                <div key={side} className={`doubt-side ${side}`}>
                  {others.filter((_, k) => sides[k] === side).map(seat)}
                </div>
              ))}
              <div className="doubt-center">{center}</div>
            </>
          )}
        </div>
        {action}
        {joined && !outs.includes(me) && (
          <section className="doubt-mine">
            <p>
              <strong>手札{hand.length}枚</strong>
              {partners.length > 0 ? (
                // カード交換 and 7渡し, in place of the usual hint so that the hand keeps its room.
                partners.map((id) => (
                  <span key={id} className="daifugo-swap">
                    <span>{nameOf(state, id)}</span>
                    {swapped(id)}
                  </span>
                ))
              ) : (
                <span>{reversed ? "今は弱い数字ほど強い" : `強さ 3＜…＜K＜A＜2${f.rules?.joker ? "＜ジョーカー" : ""}`}</span>
              )}
            </p>
            <FitHand hand={hand} sel={sel} real={null} onTap={mine && step?.kind !== "bomb" ? toggle : undefined} />
          </section>
        )}
        {!joined && seat(near)}
      </Felt>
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
