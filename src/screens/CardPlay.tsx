// Play and result screens for ババ抜き, 七並べ and ダウト (大富豪 is in DaifugoPlay.tsx).

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { BabaState, DoubtLog, DoubtState } from "../../shared/types";
import type { RoomProps } from "./RoomScreen";
import { nameOf } from "./common";
import { WinLose } from "./WinLose";
import { clockwiseFrom, Felt, NameTag } from "./Table";
import { Watching } from "./PartyPlay";
import { useDue } from "./PartyPlay6";
import {
  BABA_SLIDE_MS,
  babaActive,
  babaLocked,
  babaSceneMs,
  babaTarget,
  DOUBT_OPEN_MS,
  DOUBT_SCENE_MS,
  DOUBT_WINDOW_MS,
  doubtLap,
  doubtNext,
  doubtTurn,
  JOKER,
  NANA_PASSES,
  nanaPlayable,
  nanaRanking,
  rankLabel,
  rankOf,
  sortHand,
  SUIT_MARK,
  suitOf,
  SUITS,
} from "../../shared/cards";
import { playConfirm, playCymbal, playOut, playSuccess, playTap, vibrate } from "../sound";

export function Card({ c, onClick, selected, dim, small }: { c: string; onClick?: () => void; selected?: boolean; dim?: boolean; small?: boolean }) {
  const back = c === "";
  const red = suitOf(c) === "H" || suitOf(c) === "D";
  const body =
    c === "JK" ? (
      <span className="card-joker">JOKER</span>
    ) : back ? null : (
      <>
        <span className="card-rank">{rankLabel(rankOf(c))}</span>
        <span className="card-suit">{SUIT_MARK[suitOf(c)]}</span>
      </>
    );
  const cls = `pcard ${back ? "back" : ""} ${red ? "red" : ""} ${selected ? "selected" : ""} ${dim ? "dim" : ""} ${small ? "small" : ""}`;
  return onClick ? (
    <button className={cls} onClick={onClick} data-sound="none">
      {body}
    </button>
  ) : (
    <span className={cls}>{body}</span>
  );
}

export function Others({ state, hands, turn, note }: { state: RoomProps["state"]; hands: Record<string, string[]>; turn: string; note?: (id: string) => string }) {
  return (
    <div className="card-others">
      {Object.keys(hands).map((id) => (
        <span key={id} className={`chip ${id === turn ? "me" : ""}`}>
          {nameOf(state, id)} <small className="note">{hands[id].length}枚{note ? note(id) : ""}</small>
        </span>
      ))}
    </div>
  );
}

export function Ranking({ state, me, order, label }: { state: RoomProps["state"]; me: string; order: string[]; label: (place: number) => string }) {
  const r = state.game!.result!;
  return (
    <ul className="ranking">
      {order.map((id, i) => (
        <li key={id} className={`${r.winners.includes(id) ? "winner" : ""} ${r.losers.includes(id) ? "loser" : ""} ${id === me ? "me" : ""}`}>
          <span className="rank">{i + 1}</span>
          <span className="who">
            {nameOf(state, id)} <small className="note">{label(i)}</small>
          </span>
          {r.winners.includes(id) && <span className="mark win">勝ち</span>}
          {r.losers.includes(id) && <span className="mark lose">負け</span>}
        </li>
      ))}
    </ul>
  );
}

// ---------------- ババ抜き ----------------

function cardName(c: string): string {
  return c === JOKER ? "ジョーカー" : `${SUIT_MARK[suitOf(c)]}${rankLabel(rankOf(c))}`;
}

/** Which card it was, by position. With two cards it is simply left or right. */
function babaPlace(index: number, of: number): string {
  if (of === 1) return "最後の1枚";
  if (of === 2) return index === 0 ? "左のカード" : "右のカード";
  return `左から${index + 1}枚目`;
}

/** What the latest draw was, in words, from this phone's point of view. */
function babaDrawText(last: NonNullable<BabaState["last"]>, me: string, who: (id: string) => string): { main: string; sub: string } {
  const { from, to, card, match } = last;
  if (match) {
    const main = from === me ? `${cardName(card)} を引かれた` : `${cardName(card)} を引いた！`;
    return { main, sub: `${to === me ? "あなた" : who(to)}の ${cardName(match)} とペアになって捨てた` };
  }
  if (to === me) {
    return card === JOKER
      ? { main: "ジョーカーを引いてしまった…", sub: "バレないように！" }
      : { main: `${cardName(card)} を引いた！`, sub: "ペアなし。手札に入れた" };
  }
  if (from === me) {
    return card === JOKER
      ? { main: "ジョーカーを引かせた！", sub: "顔に出さないように！" }
      : { main: `${cardName(card)} を引かれた`, sub: "ペアにはならなかった" };
  }
  // Shown to players who have gone out, who may see everything.
  if (card) return { main: `${cardName(card)} を引いた`, sub: "ペアなし。まだゲーム中の人にはナイショ" };
  return { main: "ペアにならず手札へ", sub: "何を引いたかはヒミツ" };
}

/**
 * Plays each draw on this phone's own clock: the card slides over ("slide"), then opens ("open").
 * A phone that has just (re)joined starts at "idle" without replaying the last draw.
 */
function useBabaScene(b: BabaState): "idle" | "slide" | "open" {
  const [seen, setSeen] = useState(b.draws);
  const [opened, setOpened] = useState(b.draws);
  useEffect(() => {
    if (!b.last || seen === b.draws) return;
    const open = window.setTimeout(() => setOpened(b.draws), BABA_SLIDE_MS);
    const end = window.setTimeout(() => setSeen(b.draws), babaSceneMs(b.last));
    return () => {
      window.clearTimeout(open);
      window.clearTimeout(end);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b.draws, seen]);
  return !b.last || seen === b.draws ? "idle" : opened === b.draws ? "open" : "slide";
}

/** One row of cards, overlapping as much as it takes to fit the width. `spread`: the most each card shows, as a share of its width. */
function Fan({ n, spread, className = "", children }: { n: number; spread: number; className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const h = Math.max(0, Math.min(FAN_MAX_H, size.height - FAN_LIFT - 3));
  const w = h / 1.42;
  // 3px stays free for the shadow of the last card.
  const step = n > 1 ? Math.min(w * spread, (size.width - w - 3) / (n - 1)) : w;
  const strip = Math.min(step, w);
  const style = {
    "--card-w": `${w}px`,
    "--card-h": `${h}px`,
    "--card-gap": `${step - w}px`,
    "--card-strip": `${strip}px`,
    "--card-font": `${Math.min(strip * 0.6, w * 0.46, h * 0.38)}px`,
  } as React.CSSProperties;
  return (
    <div className={`baba-fan ${className}`} ref={box} style={style}>
      <div>{children}</div>
    </div>
  );
}

/** An arrow on the felt from one seat to another. Remeasured when the seats or the table change size. */
function SeatArrow({ from, to }: { from: string; to: string }) {
  const svg = useRef<SVGSVGElement>(null);
  const [path, setPath] = useState("");
  useLayoutEffect(() => {
    const el = svg.current!;
    const table = el.parentElement!;
    const measure = () => {
      const base = el.getBoundingClientRect();
      const box = (id: string) => {
        const seat = table.querySelector(`[data-seat="${id}"]`);
        const r = seat?.getBoundingClientRect();
        return r && { x: (r.left + r.right) / 2 - base.left, half: r.width / 2, top: r.top - base.top, bottom: r.bottom - base.top, isTop: seat!.closest(".doubt-side.top") !== null };
      };
      const [a, b] = [box(from), box(to)];
      const isTop = (s: typeof a) => s?.isTop ?? false;
      // It leaves a seat below its label, above it when the next seat up is on the same side, or at its inner edge
      // when the other one is at the top. No seat = this phone's own near side.
      const end = (s: typeof a, other: typeof a) => {
        if (!s) return { x: base.width / 2, y: base.height - 4 };
        if (!isTop(s) && other?.isTop && Math.abs(s.x - other.x) > s.half + 10) return { x: s.x + (s.x < base.width / 2 ? 1 : -1) * (s.half + 5), y: s.top + 16 };
        return { x: s.x, y: !isTop(s) && other && other.top < s.top - 8 ? s.top - 5 : Math.min(s.bottom + 18, base.height - 4) };
      };
      const [p, q] = [end(a, b), end(b, a)];
      // It bends around the cards in the middle: into the corner, under the top seats, or along the near edge.
      const bend =
        isTop(a) && isTop(b)
          ? { x: (p.x + q.x) / 2, y: p.y + 28 }
          : a && b && !isTop(a) && !isTop(b) && Math.abs(p.x - q.x) > 8
            ? { x: (p.x + q.x) / 2, y: base.height + 20 }
            : isTop(a) || isTop(b)
              ? { x: isTop(a) ? p.x : q.x, y: isTop(a) ? q.y : p.y }
              : { x: a ? p.x : q.x, y: a ? q.y : p.y };
      // Neighbours that touch need no arrow.
      if (Math.hypot(p.x - q.x, p.y - q.y) < 28) return setPath("");
      setPath(`M${p.x} ${p.y} Q${bend.x} ${bend.y} ${q.x} ${q.y}`);
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(table);
    return () => watch.disconnect();
  }, [from, to]);
  return (
    <svg className="baba-arrow" ref={svg} aria-hidden="true">
      <defs>
        <marker id="baba-arrowhead" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto">
          <path d="M0 0 L10 5 L0 10 Z" />
        </marker>
      </defs>
      {path && <path d={path} markerEnd="url(#baba-arrowhead)" />}
    </svg>
  );
}

export function BabaPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const b = g.baba!;
  const scene = useBabaScene(b);
  const last = b.last;
  const over = babaActive(b).length <= 1;
  // While a draw is being shown, the screen stays on that pair of players.
  const showing = scene !== "idle" && last !== null;
  const to = showing || (over && last) ? last!.to : b.turn;
  const from = showing || (over && last) ? last!.from : babaTarget(b);
  const canDraw = scene === "idle" && !over && b.turn === me;
  const who = (id: string) => (id === me ? "あなた" : `${nameOf(state, id)} さん`);

  // The hands as they were before the draw, so nothing gives the card away until it opens.
  const before = useRef(b.hands);
  useEffect(() => {
    if (scene !== "slide") before.current = b.hands;
  });
  const hands = scene === "slide" ? before.current : b.hands;
  const hand = hands[me] ?? [];
  const fresh = scene === "open" && last?.to === me && !last.match ? last.card : null;

  // The card the drawer has lifted; every phone sees which one, so both sides can bluff.
  const targetHand = b.hands[from] ?? [];
  const aim = scene === "idle" && !over && b.aim != null && b.aim < targetHand.length ? b.aim : null;
  const aimedAtMe = from === me && aim !== null ? hand[aim] : null;
  useEffect(() => {
    if (aim !== null) playTap();
  }, [aim]);

  // Own hand: tap one card, then another, to swap them.
  const [held, setHeld] = useState<string | null>(null);
  useEffect(() => setHeld(null), [b.draws]);
  // No rearranging while a card of this hand is lifted (or while a draw is being shown).
  const locked = showing || over || babaLocked(b, me);
  const holding = held !== null && !locked && hand.includes(held) ? held : null;
  const tapOwn = (c: string) => {
    if (holding === null) return setHeld(c);
    if (holding !== c) send({ type: "babaSwap", a: holding, b: c });
    setHeld(null);
  };

  useEffect(() => {
    if (scene === "slide") playTap();
    // The joker gets the same sound as any other card, or the whole table would hear it.
    else if (scene === "open") (last?.match && last.to === me ? playSuccess : playTap)();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene]);

  useEffect(() => {
    if (!over || scene !== "idle") return;
    send({ type: "babaEnd" });
    const again = window.setInterval(() => send({ type: "babaEnd" }), 1000);
    return () => window.clearInterval(again);
  }, [over, scene, send]);

  const text = last ? babaDrawText(last, me, who) : null;
  const banner = over && !showing
    ? "決着！"
    : showing
      ? `${who(to)}が ${who(from)}から${scene === "slide" ? "引いています…" : "引いた！"}`
      : canDraw
        ? `${who(from)}から1枚引いて！`
        : `${who(to)}が ${who(from)}から引く番`;

  const joined = g.participants.includes(me);
  const [near, ...others] = clockwiseFrom(b.order.indexOf(me), b.order.length).map((i) => b.order[i]);
  const sides = doubtSides(others.length);
  const seat = (id: string) => {
    const gone = hands[id].length === 0;
    const role = over && !showing ? "" : id === to ? "to" : id === from ? "from" : "";
    return (
      <div key={id} data-seat={id} className={`doubt-seat baba-seat ${role} ${gone ? "gone" : ""}`}>
        <NameTag names={[nameOf(state, id)]} note={gone ? `${b.finished.indexOf(id) + 1}位` : `${hands[id].length}枚`} />
        {gone ? <span className="baba-gone">あがり</span> : <Backs n={hands[id].length} />}
        {role && <span className="doubt-shout baba-role">{role === "to" ? "引く" : "引かれる"}</span>}
      </div>
    );
  };

  // Out of the game: the table gives way to everyone's cards.
  const watchingHands = joined && hand.length === 0;

  const center = showing ? (
    <>
      <div className="baba-table" key={b.draws}>
        {/* From the seat it was drawn from, and on to the seat of whoever drew it. */}
        <div className={`baba-drawn ${scene} ${last.match ? "paired" : ""}`} style={wayFrom(sides, others.indexOf(scene === "slide" ? from : to))}>
          <Card c={scene === "open" ? last.card : ""} />
        </div>
        {scene === "open" && last.match && (
          <div className="baba-match" style={wayFrom(sides, others.indexOf(to))}>
            <Card c={last.match} />
          </div>
        )}
      </div>
      {scene === "open" &&
        last.out.map((id) => (
          <span key={id} className="baba-out">
            {who(id)} あがり！
          </span>
        ))}
    </>
  ) : (
    !over && (
      <>
        <Fan n={targetHand.length} spread={targetHand.length === 2 ? 1.2 : 0.65} className="baba-backs">
          {targetHand.map((_, i) => (
            <span key={i} className="baba-slot">
              <Card c="" selected={aim === i} onClick={canDraw ? () => send({ type: "babaAim", index: aim === i ? null : i }) : undefined} />
              {targetHand.length === 2 && <small>{i === 0 ? "左" : "右"}</small>}
            </span>
          ))}
        </Fan>
        {last && text && (
          <p className="baba-recap">
            <small>
              さっき：{who(last.from)} → {who(last.to)}
              <br />
              {text.main}
              {last.match && "（ペア）"}
            </small>
          </p>
        )}
      </>
    )
  );

  return (
    // "doubt" is the one-screen table layout shared with ダウト.
    <main className={`page doubt baba ${watchingHands ? "out" : ""}`}>
      <div className={`turn-banner ${to === me ? "mine" : ""}`}>
        <span>{banner}</span>
      </div>

      <Felt className="doubt-table">
        <div className={`doubt-ring baba-ring ${others.length < 6 ? "wide" : ""}`}>
          {!(over && !showing) && <SeatArrow from={from} to={to} />}
          {(["top", "left", "right"] as const).map((side) => (
            <div key={side} className={`doubt-side ${side}`}>
              {others.filter((_, k) => sides[k] === side).map(seat)}
            </div>
          ))}
          <div className="doubt-center">{center}</div>
        </div>

        {/* One slot for whatever is going on or this phone can do now, always in the same place. */}
        {canDraw ? (
          <button className="btn primary big doubt-btn" disabled={aim === null} onClick={() => aim !== null && send({ type: "babaDraw", index: aim })}>
            {aim === null ? "引くカードをタップ" : `${babaPlace(aim, targetHand.length)}を引く`}
            <small>{aim === null ? `選んだカードは${who(from)}にも見えます` : "もう一度タップで戻せます"}</small>
          </button>
        ) : (
          <div className="doubt-next" aria-live="polite">
            {showing ? (
              scene === "open" ? (
                <>
                  <strong>{text!.main}</strong>
                  <span>{text!.sub}</span>
                </>
              ) : (
                <strong>何を引いたかな…</strong>
              )
            ) : over ? (
              <strong>結果発表へ</strong>
            ) : aim === null ? (
              <span>{who(to)}がカードを選んでいます</span>
            ) : (
              <strong>
                {who(to)}が{babaPlace(aim, targetHand.length)}を狙っている…！
              </strong>
            )}
          </div>
        )}

        {!joined ? (
          <>
            {seat(near)}
            <p className="baba-watching">見学中です</p>
          </>
        ) : watchingHands ? (
          <section className="doubt-mine">
            <p>
              <strong>みんなの手札</strong>
              <span>ジョーカーの場所は言わないでね</span>
            </p>
            <BabaOpenHands hands={b.order.filter((id) => hands[id].length > 0).map((id) => ({ name: nameOf(state, id), cards: hands[id], fresh: scene === "open" && last?.to === id && !last.match ? last.card : null }))} />
          </section>
        ) : (
          <section className="doubt-mine">
            <p className="baba-mine-head">
              <strong>手札{hand.length}枚</strong>
              <span>{holding !== null ? "入れ替えたいカードをタップ" : aimedAtMe !== null ? "狙われ中は動かせません" : "2枚タップで入れ替え"}</span>
              <button className="btn small" disabled={locked} onClick={() => send({ type: "babaShuffle" })}>
                混ぜる
              </button>
            </p>
            <Fan n={hand.length} spread={1.1}>
              {hand.map((c) => (
                <span key={c} className={`baba-own ${c === aimedAtMe ? "aimed" : ""} ${c === holding ? "held" : ""}`}>
                  <Card c={c} selected={c === fresh || c === aimedAtMe} onClick={locked ? undefined : () => tapOwn(c)} />
                </span>
              ))}
            </Fan>
          </section>
        )}
      </Felt>
    </main>
  );
}

/** Everyone's cards, one row each, for players who have gone out. */
function BabaOpenHands({ hands }: { hands: { name: string; cards: string[]; fresh: string | null }[] }) {
  return (
    <div className={`baba-open ${hands.length > 3 ? "many" : ""}`}>
      {hands.map(({ name, cards, fresh }, i) => (
        <div key={i}>
          <strong>{name}</strong>
          {cards.map((c) => (
            <Card key={c} c={c} selected={c === fresh} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function BabaResult(props: RoomProps) {
  const b = props.state.game!.baba!;
  const order = [...b.finished, ...babaActive(b)];
  return <Ranking state={props.state} me={props.me} order={order} label={(i) => (i < b.finished.length ? `${i + 1}番目にあがり` : "ジョーカーが残った")} />;
}

// ---------------- 七並べ ----------------

export function NanaPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const n = g.nana!;
  const mine = n.turn === me;
  const hand = sortHand(n.hands[me] ?? []);
  const playable = hand.filter((c) => nanaPlayable(n.board, c));
  const passesLeft = NANA_PASSES - (n.passes[me] ?? 0);
  const boardCount = n.board.length;
  useEffect(() => {
    if (n.last?.busted) playOut();
    else if (boardCount > 0) playTap();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boardCount, n.last?.id]);

  return (
    <main className="page nana">
      <div className={`turn-banner ${mine ? "mine" : ""}`}>{mine ? "あなたの番！" : `${nameOf(state, n.turn)} さんの番`}</div>
      {n.last && (
        <p className="summary">
          {nameOf(state, n.last.id)} さん：{n.last.busted ? "パスできずアウト！" : n.last.card ? `${SUIT_MARK[suitOf(n.last.card)]}${rankLabel(rankOf(n.last.card))} を出した` : "パス"}
        </p>
      )}
      <div className="nana-board card">
        {SUITS.map((s) => (
          <div key={s} className="nana-row">
            {Array.from({ length: 13 }, (_, i) => `${s}${i + 1}`).map((c) => (
              <span key={c} className={`nana-cell ${n.board.includes(c) ? "on" : ""} ${s === "H" || s === "D" ? "red" : ""}`}>
                {n.board.includes(c) ? rankLabel(rankOf(c)) : ""}
              </span>
            ))}
            <span className={`nana-suit ${s === "H" || s === "D" ? "red" : ""}`}>{SUIT_MARK[s]}</span>
          </div>
        ))}
      </div>
      {g.participants.includes(me) ? (
        <section className="card">
          <span className="sticker-title tilt">あなたの手札（{hand.length}枚）・パス残り{Math.max(0, passesLeft)}回</span>
          <div className="hand">
            {hand.map((c) => (
              <Card key={c} c={c} dim={!playable.includes(c)} onClick={mine && playable.includes(c) ? () => send({ type: "nanaPlay", card: c }) : undefined} />
            ))}
          </div>
          {mine && (
            <button className={`btn big ${passesLeft <= 0 ? "danger" : ""}`} onClick={() => send({ type: "nanaPass" })}>
              {passesLeft > 0 ? `パス（残り${passesLeft}回）` : "降参する（手札を全部出してアウト）"}
            </button>
          )}
        </section>
      ) : (
        <Watching />
      )}
      <Others state={state} hands={n.hands} turn={n.turn} note={(id) => `・パス${n.passes[id] ?? 0}`} />
      <p className="hint">{g.oneLoss ? "場のカードのとなりの数字だけ出せます。パスは3回まで。4回目はアウトで、そこで終わりです。" : "場のカードのとなりの数字だけ出せます。パスは3回まで。最後まで手札が残った人（パスし切れずアウトの人）の負け。"}</p>
    </main>
  );
}

export function NanaResult(props: RoomProps) {
  const n = props.state.game!.nana!;
  // Ended by one person going bust: everyone else won, so there are no places to show.
  if (props.state.game!.oneLoss && n.busted.length > 0) return <WinLose {...props} note={(id) => (n.busted.includes(id) ? "パスできずアウト" : `残り${n.hands[id].length}枚`)} />;
  const order = nanaRanking(n);
  return <Ranking state={props.state} me={props.me} order={order} label={(i) => (n.busted.includes(order[i]) ? "アウト" : i < n.finished.length ? "あがり" : i === 0 ? "最後まで残った" : "手札が残った")} />;
}

// ---------------- ダウト ----------------

/**
 * Plays each ダウト on this phone's own clock: who called whom ("call"), then the cards open ("open").
 * `left` counts down to the next player's turn. A phone that has just (re)joined doesn't replay the last one.
 */
function useDoubtScene(d: DoubtState): { scene: "idle" | "call" | "open"; left: number } {
  const calls = d.calls ?? 0;
  const [seen, setSeen] = useState(calls);
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (seen === calls) return;
    const start = Date.now();
    setAt(0);
    const t = window.setInterval(() => {
      const ms = Date.now() - start;
      if (ms >= DOUBT_SCENE_MS) setSeen(calls);
      else setAt(ms);
    }, 100);
    return () => window.clearInterval(t);
  }, [calls, seen]);
  if (!d.lastDoubt || seen === calls) return { scene: "idle", left: 0 };
  return { scene: at >= DOUBT_OPEN_MS ? "open" : "call", left: Math.ceil((DOUBT_SCENE_MS - at) / 1000) };
}

/** Seconds left to call, on this phone's own clock so that a wrong clock doesn't matter. */
function useDoubtLeft(playing: boolean): number {
  const [left, setLeft] = useState(DOUBT_WINDOW_MS);
  useEffect(() => {
    if (!playing) return;
    const start = Date.now();
    const show = () => setLeft(Math.max(0, DOUBT_WINDOW_MS - (Date.now() - start)));
    show();
    const t = window.setInterval(show, 200);
    return () => window.clearInterval(t);
  }, [playing]);
  return Math.ceil(left / 1000);
}

const FIT_GAP = 5;
const FIT_MAX_W = 54;

/** The biggest card size at which `n` cards fit in a box, and how many go in a row. */
function fitCards(n: number, width: number, height: number): { cols: number; w: number; h: number } {
  let best = { cols: 1, w: 0, h: 0, score: 0 };
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    const cellW = Math.min(FIT_MAX_W, (width - FIT_GAP * (cols - 1)) / cols);
    const cellH = (height - FIT_GAP * (rows - 1)) / rows;
    const h = Math.min(cellW * 1.42, cellH);
    const w = Math.min(cellW, h * 1.15);
    // One row reads best, so it wins unless the cards get much smaller.
    const score = w * h * (rows === 1 && w >= 34 ? 1.5 : 1);
    if (score >= best.score) best = { cols, w, h, score };
  }
  return best;
}

/** A hand that always fits the space it is given: the more cards, the smaller they get. */
export function FitHand({ hand, sel, real, onTap }: { hand: string[]; sel: string[]; real: number | null; onTap?: (c: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const { cols, w, h } = fitCards(hand.length, size.width, size.height);
  const style = {
    gridTemplateColumns: `repeat(${cols}, ${w}px)`,
    gridAutoRows: `${h}px`,
    gap: FIT_GAP,
    "--card-font": `${Math.min(w * 0.46, h * 0.38, 20)}px`,
  } as React.CSSProperties;
  return (
    <div className="fit-hand" ref={box}>
      <div style={style}>
        {hand.map((c) => (
          <span key={c} className={real !== null && rankOf(c) === real ? "doubt-real" : ""}>
            <Card c={c} selected={sel.includes(c)} onClick={onTap ? () => onTap(c) : undefined} />
          </span>
        ))}
      </div>
    </div>
  );
}

/** Fan: the tallest a card gets, and the room above for a lifted one. */
const FAN_MAX_H = 82;
const FAN_LIFT = 14;

type Side = "left" | "top" | "right";
/** How many of the others sit at the left, top and right, by how many there are. */
const DOUBT_SIDES: Record<number, [number, number, number]> = { 2: [1, 0, 1], 3: [1, 1, 1], 4: [1, 2, 1], 5: [1, 3, 1], 6: [2, 2, 2], 7: [2, 3, 2] };

/** Which side each of the others sits at, in the order of clockwiseFrom (this phone's own seat left out). */
export function doubtSides(others: number): Side[] {
  const [left, top, right] = DOUBT_SIDES[others] ?? [1, Math.max(0, others - 2), 1];
  return [...Array<Side>(left).fill("left"), ...Array<Side>(top).fill("top"), ...Array<Side>(right).fill("right")];
}

/** Which way a seat is from the middle (-1〜1), so that its cards fly in from there. `k` is -1 for the near side. */
export function wayFrom(sides: Side[], k: number): React.CSSProperties {
  const top = sides.filter((s) => s === "top").length;
  const side = k < 0 ? null : sides[k];
  const x = side === "left" ? -1 : side === "right" ? 1 : side === "top" && top > 1 ? (2 * (k - sides.indexOf("top"))) / (top - 1) - 1 : 0;
  return { "--way-x": x, "--way-y": side === null ? 1 : side === "top" ? -1 : 0 } as React.CSSProperties;
}

/** Someone else's hand, face down. Only as many as fit in front of a seat. */
export function Backs({ n }: { n: number }) {
  return (
    <span className="doubt-backs" aria-hidden="true">
      {Array.from({ length: Math.min(n, 10) }, (_, i) => (
        <i key={i} />
      ))}
    </span>
  );
}

/** The cards lying in the middle, a little untidy. */
function Pile({ n }: { n: number }) {
  return (
    <span className="doubt-pile-art" aria-hidden="true">
      {Array.from({ length: Math.min(n, 14) }, (_, i) => (
        <i key={i} style={{ transform: `translate(${((i * 23) % 31) - 15}px, ${((i * 17) % 15) - 7}px) rotate(${((i * 47) % 70) - 35}deg)` }} />
      ))}
    </span>
  );
}

/** The latest turn in one or two short lines. */
function doubtRecap(x: DoubtLog, who: (id: string) => string): string {
  const play = `${who(x.player)}の「${rankLabel(x.claim)}」${x.count}枚`;
  if (!x.doubter) return `${play}はダウトなし`;
  return `${play}は${x.lie ? "ウソ" : "本当"}。${who(x.taker!)}が${x.took}枚引き取り`;
}

export function DoubtPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const d = g.doubt!;
  const { scene, left } = useDoubtScene(d);
  const showing = scene !== "idle";
  const last = d.lastDoubt;
  const turn = doubtTurn(d);
  const joined = g.participants.includes(me);
  const mine = turn === me && !d.play && !showing && !d.over;
  const who = (id: string) => (id === me ? "あなた" : `${nameOf(state, id)} さん`);
  const windowLeft = useDoubtLeft(d.play !== null);
  useDue(d.play ? d.windowEndsAt : d.over ? d.showUntil : 0, send);

  // The hands as they were before the call, so the counts don't give the answer away early.
  const before = useRef(d.hands);
  useEffect(() => {
    if (scene !== "call") before.current = d.hands;
  });
  const hands = scene === "call" ? before.current : d.hands;
  const hand = sortHand(hands[me] ?? []);

  const [sel, setSel] = useState<string[]>([]);
  useEffect(() => setSel([]), [d.turn]);
  const toggle = (c: string) => setSel((s) => (s.includes(c) ? s.filter((x) => x !== c) : s.length < 4 ? [...s, c] : s));

  useEffect(() => {
    if (scene === "call") playCymbal();
    else if (scene === "open") (last?.taker === me ? playOut : playSuccess)();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene]);
  useEffect(() => {
    if (d.play) playTap();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d.play !== null]);
  // Your turn: a sound and a buzz, in case the phone is on the table.
  useEffect(() => {
    if (!mine) return;
    playConfirm();
    vibrate([80, 60, 80]);
  }, [mine]);

  // While a play is open to ダウト (or being judged), that player and number stay on screen.
  const shownLog = showing ? d.log?.[0] : null;
  const rank = d.play?.claim ?? shownLog?.claim ?? d.expect;
  const actor = d.play?.id ?? shownLog?.player ?? turn;
  const canCall = d.play !== null && d.play.id !== me && joined && windowLeft > 0;
  const next = joined ? doubtNext(d, me) : null;
  const real = hand.filter((c) => rankOf(c) === d.expect).length;
  const lies = sel.filter((c) => rankOf(c) !== d.expect).length;

  const banner = showing
    ? `${who(last!.doubter)}が ${who(last!.player)}にダウト！`
    : d.play
      ? `${who(d.play.id)}が「${rankLabel(d.play.claim)}」を${d.play.cards.length}枚出した`
      : mine
        ? `あなたの番！「${rankLabel(d.expect)}」を出して`
        : `${who(turn)}が「${rankLabel(d.expect)}」を出す番`;

  const lap = doubtLap(d);
  const lastLap = lap === d.laps;
  const lapTag = <em className={lastLap ? "last" : ""}>{lastLap ? "最後の1周" : `${lap}／${d.laps}周目`}</em>;
  const turnsLeft = d.laps * d.order.length - d.turn;
  const whenMine = !next || d.over ? "" : next.away >= turnsLeft ? "もうありません" : next.away === 0 ? "このあとすぐ" : next.away === 1 ? "次" : `${next.away}人あと`;

  const [near, ...others] = clockwiseFrom(d.order.indexOf(me), d.order.length).map((i) => d.order[i]);
  const sides = doubtSides(others.length);
  const seat = (id: string) => {
    const takes = scene === "open" && last!.taker === id;
    const calls = showing && last!.doubter === id;
    const call = takes ? `＋${last!.count}枚` : calls ? "ダウト！" : d.play && d.passed.includes(id) ? "スルー" : null;
    return (
      <div key={id} className="doubt-seat">
        <NameTag names={[nameOf(state, id)]} now={id === actor} note={`${hands[id].length}枚`} />
        <Backs n={hands[id].length} />
        {call && <span className={`doubt-shout ${takes || calls ? "hot" : ""}`}>{call}</span>}
      </div>
    );
  };
  const pile = scene === "call" ? last!.count - last!.cards.length : d.pile.length - (d.play?.cards.length ?? 0);

  const center = showing ? (
    <>
      <div className="doubt-cards" key={d.calls}>
        {last!.cards.map((c) => (
          <span key={c} className={`doubt-open ${scene === "open" ? (rankOf(c) === rank ? "true" : "lie") : ""}`}>
            <Card c={scene === "open" ? c : ""} />
            <small>{scene === "open" ? (rankOf(c) === rank ? "本当" : "ウソ") : "？"}</small>
          </span>
        ))}
      </div>
      {scene === "open" ? (
        <div className={`doubt-verdict ${last!.lie ? "lie" : "truth"}`}>
          <strong>{last!.lie ? "ウソだった！" : "本当だった！"}</strong>
          <span>
            {who(last!.taker)}が{last!.count}枚引き取り
          </span>
        </div>
      ) : (
        <p>「{rankLabel(rank)}」は本当？</p>
      )}
    </>
  ) : (
    <>
      <div className="doubt-field">
        <Pile n={pile} />
        {d.play ? (
          <div className="doubt-cards thrown" key={d.turn} style={wayFrom(sides, others.indexOf(d.play.id))}>
            {d.play.cards.map((_, i) => (
              <Card key={i} c="" />
            ))}
          </div>
        ) : (
          <span className="doubt-rank" aria-label={`いまの数字は${rankLabel(rank)}`}>
            {rankLabel(rank)}
          </span>
        )}
      </div>
      <p>
        場の山 {d.pile.length}枚
        {d.play && hands[d.play.id].length === 0 ? (
          <span className="doubt-last">最後のカード！通れば勝ち</span>
        ) : (
          !d.play && d.log[0] && <small>{doubtRecap(d.log[0], who)}</small>
        )}
      </p>
    </>
  );

  return (
    <main className="page doubt">
      <div className={`turn-banner ${mine ? "mine" : ""}`} aria-live="polite">
        <span>{banner}</span>
      </div>

      <Felt className="doubt-table">
        <div className="doubt-ring">
          {(["top", "left", "right"] as const).map((side) => (
            <div key={side} className={`doubt-side ${side}`}>
              {others.filter((_, k) => sides[k] === side).map(seat)}
            </div>
          ))}
          <div className="doubt-center">{center}</div>
        </div>
        {/* One slot for whatever this phone can do now, always in the same place. */}
        {showing ? (
          <div className={`doubt-next ${turn === me && !d.over ? "me" : ""}`}>
            {d.over ? (
              <strong>{scene !== "open" ? "結果は…" : d.winner ? `${who(d.winner)}の手札がなくなった！` : "これで終了！手札が一番少ない人の勝ち"}</strong>
            ) : (
              <>
                <strong>
                  このあと、{who(turn)}が「{rankLabel(d.expect)}」を出す番
                </strong>
                <span>あと{left}秒で出せます</span>
              </>
            )}
          </div>
        ) : !joined ? (
          <div className="doubt-next">
            <span>見学中です {lapTag}</span>
          </div>
        ) : mine ? (
          <button className="btn primary big doubt-btn" disabled={sel.length === 0} onClick={() => send({ type: "doubtPlay", cards: sel })}>
            {sel.length === 0 ? "手札から1〜4枚選んでね" : `「${rankLabel(d.expect)}」として${sel.length}枚出す`}
            {sel.length > 0 && <small>{lies === 0 ? "ぜんぶ本物" : `ウソが${lies}枚まざっています`}</small>}
          </button>
        ) : d.play?.id === me ? (
          <div className="doubt-next">
            <strong>ダウトされるかな…（{windowLeft}）</strong>
            <span>スルーした人 {d.passed.length}／{d.order.length - 1}</span>
          </div>
        ) : (
          <div className="doubt-choice">
            <button className="btn primary big doubt-btn" data-sound="none" disabled={!canCall} onClick={() => send({ type: "doubtCall" })}>
              {canCall ? `ダウト！（${windowLeft}）` : "ダウト！"}
              {!d.play && <small>カードが出たら押せます</small>}
            </button>
            <button className="btn big doubt-btn pass" disabled={!canCall || d.passed.includes(me)} onClick={() => send({ type: "doubtPass" })}>
              スルー
              {d.play && <small>{d.passed.includes(me) ? "みんな待ち" : "全員で次へ"}</small>}
            </button>
          </div>
        )}

        {joined && (
          <section className="doubt-mine">
            <p>
              <strong>
                手札{hand.length}枚 {lapTag}
              </strong>
              <span>
                {mine
                  ? real > 0
                    ? `ミント色が本物の「${rankLabel(d.expect)}」`
                    : `「${rankLabel(d.expect)}」はなし。ウソで出そう！`
                  : whenMine && `あなたの番は${whenMine}${next!.away < turnsLeft ? `「${rankLabel(next!.rank)}」` : ""}`}
              </span>
            </p>
            <FitHand hand={hand} sel={sel} real={mine ? d.expect : null} onTap={mine ? toggle : undefined} />
          </section>
        )}
        {!joined && seat(near)}
      </Felt>
    </main>
  );
}

export function DoubtResult(props: RoomProps) {
  const d = props.state.game!.doubt!;
  const order = [...props.state.game!.participants].sort((a, b) => (d.hands[a]?.length ?? 0) - (d.hands[b]?.length ?? 0));
  return <Ranking state={props.state} me={props.me} order={order} label={(i) => (order[i] === d.winner ? "手札がなくなった！" : `残り${d.hands[order[i]]?.length ?? 0}枚`)} />;
}
