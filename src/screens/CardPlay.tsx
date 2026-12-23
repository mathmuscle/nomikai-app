// Play and result screens for ババ抜き, 七並べ, ダウト and 大富豪.

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { BabaState, DoubtLog, DoubtState } from "../../shared/types";
import type { RoomProps } from "./RoomScreen";
import { nameOf } from "./common";
import { Watching } from "./PartyPlay";
import { useDue } from "./PartyPlay6";
import {
  BABA_SLIDE_MS,
  babaActive,
  babaLocked,
  babaSceneMs,
  babaTarget,
  canPlayDaifugo,
  daifugoActive,
  daifugoRanking,
  daifugoTitle,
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
  strength,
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

function Others({ state, hands, turn, note }: { state: RoomProps["state"]; hands: Record<string, string[]>; turn: string; note?: (id: string) => string }) {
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

function Ranking({ state, me, order, label }: { state: RoomProps["state"]; me: string; order: string[]; label: (place: number) => string }) {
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

  return (
    <main className="page baba">
      <div className={`turn-banner ${to === me ? "mine" : ""}`}>{banner}</div>
      <section className="card baba-stage">
        <div className="baba-pair">
          <div className={`baba-seat from ${from === me ? "me" : ""}`}>
            <small>引かれる人</small>
            <strong>{from === me ? "あなた" : nameOf(state, from)}</strong>
          </div>
          <span className="baba-arrow" aria-hidden="true">
            ➜
          </span>
          <div className={`baba-seat to ${to === me ? "me" : ""}`}>
            <small>引く人</small>
            <strong>{to === me ? "あなた" : nameOf(state, to)}</strong>
          </div>
        </div>
        {showing ? (
          <div className="baba-scene" key={b.draws}>
            <div className="baba-table">
              <div className={`baba-drawn ${scene} ${last.match ? "paired" : ""}`}>
                <Card c={scene === "open" ? last.card : ""} />
              </div>
              {scene === "open" && last.match && (
                <div className="baba-match">
                  <Card c={last.match} />
                </div>
              )}
            </div>
            <div className="baba-text" aria-live="polite">
              {scene === "open" && (
                <>
                  <strong>{text!.main}</strong>
                  <span>{text!.sub}</span>
                  {last.out.map((id) => (
                    <span key={id} className="baba-out">
                      {who(id)} あがり！
                    </span>
                  ))}
                </>
              )}
            </div>
          </div>
        ) : (
          !over && (
            <>
              <div className={`hand fan ${targetHand.length <= 4 ? "few" : ""}`}>
                {targetHand.map((_, i) => (
                  <span key={i} className="baba-slot">
                    <Card c="" selected={aim === i} onClick={canDraw ? () => send({ type: "babaAim", index: aim === i ? null : i }) : undefined} />
                    {targetHand.length === 2 && <small>{i === 0 ? "左" : "右"}</small>}
                  </span>
                ))}
              </div>
              {canDraw ? (
                <>
                  <p className="hint">タップで1枚持ち上げる（もう一度タップで戻す）。{who(from)}にも見えます</p>
                  <button className="btn primary" disabled={aim === null} onClick={() => aim !== null && send({ type: "babaDraw", index: aim })}>
                    {aim === null ? "カードを選んでね" : `${babaPlace(aim, targetHand.length)}を引く`}
                  </button>
                </>
              ) : (
                <p className="hint">
                  {aim === null ? `${who(to)}がカードを選んでいます` : `${who(to)}が${babaPlace(aim, targetHand.length)}を狙っている…！`}
                </p>
              )}
            </>
          )
        )}
      </section>
      {!showing && last && text && (
        <p className="summary baba-recap">
          さっき：{who(last.to)}が {who(last.from)}の{babaPlace(last.index, last.of)}を引いた
          <br />
          {text.main}（{text.sub}）
        </p>
      )}
      {g.participants.includes(me) ? (
        <section className="card">
          {hand.length === 0 ? (
            <>
              <span className="sticker-title tilt">みんなの手札</span>
              <p className="hint">あがったので全員の手札が見えます。ジョーカーの場所は言わないでね</p>
              {b.order
                .filter((id) => hands[id].length > 0)
                .map((id) => (
                  <div key={id} className="baba-open-hand">
                    <strong>{nameOf(state, id)}</strong>
                    <div className="hand">
                      {hands[id].map((c, i) => (
                        <Card key={`${c}-${i}`} c={c} small selected={scene === "open" && last?.to === id && !last.match && c === last.card} />
                      ))}
                    </div>
                  </div>
                ))}
            </>
          ) : (
            <>
              <span className="sticker-title tilt">あなたの手札（{hand.length}枚）</span>
              <div className="hand">
                {hand.map((c, i) => (
                  <span key={`${c}-${i}`} className={`baba-own ${c === aimedAtMe ? "aimed" : ""} ${c === holding ? "held" : ""}`}>
                    <Card c={c} selected={c === fresh || c === aimedAtMe} onClick={locked ? undefined : () => tapOwn(c)} />
                  </span>
                ))}
              </div>
              <p className="hint">
                {holding !== null
                  ? "入れ替えたいカードをタップ"
                  : aimedAtMe !== null
                    ? "浮いているカードが狙われています！この間は並べ替えできません"
                    : "引く人にも同じ並びで裏向きに見えます。2枚タップで入れ替え"}
              </p>
              <button className="btn small" disabled={locked} onClick={() => send({ type: "babaShuffle" })}>
                手札を混ぜる
              </button>
            </>
          )}
        </section>
      ) : (
        <Watching />
      )}
      <div className="card-others">
        {b.order
          .filter((id) => hands[id].length > 0 || id === from || id === to)
          .map((id) => (
            <span key={id} className={`chip ${id === to ? "baba-to" : id === from ? "baba-from" : ""}`}>
              {id === me ? "あなた" : nameOf(state, id)}{" "}
              <small className="note">
                {hands[id].length}枚{id === to ? "・引く" : id === from ? "・引かれる" : ""}
              </small>
            </span>
          ))}
      </div>
      <p className="hint">
        同じ数字の2枚は自動で捨てます。最後にジョーカーを持っていた人の負け。あがり：
        {b.finished.filter((id) => hands[id].length === 0).map((id) => nameOf(state, id)).join("、") || "まだ"}
      </p>
    </main>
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
      <p className="hint">場のカードのとなりの数字だけ出せます。パスは3回まで。最後まで手札が残った人（パスし切れずアウトの人）の負け。</p>
    </main>
  );
}

export function NanaResult(props: RoomProps) {
  const n = props.state.game!.nana!;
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
  let best = { cols: 1, w: 0, h: 0 };
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    const cellW = Math.min(FIT_MAX_W, (width - FIT_GAP * (cols - 1)) / cols);
    const cellH = (height - FIT_GAP * (rows - 1)) / rows;
    const h = Math.min(cellW * 1.42, cellH);
    const w = Math.min(cellW, h * 1.15);
    if (w * h >= best.w * best.h) best = { cols, w, h };
  }
  return best;
}

/** A hand that always fits the space it is given: the more cards, the smaller they get. */
function FitHand({ hand, sel, real, onTap }: { hand: string[]; sel: string[]; real: number | null; onTap?: (c: string) => void }) {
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

  return (
    <main className="page doubt">
      <div className={`turn-banner ${mine ? "mine" : ""}`} aria-live="polite">
        <span>{banner}</span>
      </div>

      <section className="card doubt-stage">
        {showing ? (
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
                  {who(last!.taker)}が場の{last!.count}枚を引き取り
                </span>
              </div>
            ) : (
              <p>「{rankLabel(rank)}」は本当？</p>
            )}
          </>
        ) : d.play ? (
          <>
            <div className="doubt-cards">
              {d.play.cards.map((_, i) => (
                <Card key={i} c="" />
              ))}
            </div>
            <p>
              場の山 {d.pile.length}枚
              {hands[d.play.id].length === 0 && <span className="doubt-last">最後のカード！通れば勝ち</span>}
            </p>
          </>
        ) : (
          <p>
            場の山 {d.pile.length}枚{d.log?.[0] && <small>さっき：{doubtRecap(d.log[0], who)}</small>}
          </p>
        )}
      </section>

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

      <div className="doubt-players">
        {d.order.map((id) => (
          <span key={id} className={id === actor ? "on" : ""}>
            <b>{id === me ? "あなた" : nameOf(state, id)}</b>
            {hands[id].length}枚
          </span>
        ))}
      </div>
    </main>
  );
}

export function DoubtResult(props: RoomProps) {
  const d = props.state.game!.doubt!;
  const order = [...props.state.game!.participants].sort((a, b) => (d.hands[a]?.length ?? 0) - (d.hands[b]?.length ?? 0));
  return <Ranking state={props.state} me={props.me} order={order} label={(i) => (order[i] === d.winner ? "手札がなくなった！" : `残り${d.hands[order[i]]?.length ?? 0}枚`)} />;
}

// ---------------- 大富豪 ----------------

export function DaifugoPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const f = g.daifugo!;
  const mine = f.turn === me;
  const hand = sortHand(f.hands[me] ?? [], strength);
  const [sel, setSel] = useState<string[]>([]);
  const total = g.participants.length;
  const fieldKey = f.field ? f.field.cards.join() : "";
  useEffect(() => setSel([]), [f.turn, fieldKey]);
  useEffect(() => {
    if (f.last?.cards) playTap();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fieldKey]);
  const toggle = (c: string) => setSel((s) => (s.includes(c) ? s.filter((x) => x !== c) : [...s, c]));
  const ok = canPlayDaifugo(f, sel);

  return (
    <main className="page daifugo">
      <div className={`turn-banner ${mine ? "mine" : ""}`}>{mine ? "あなたの番！" : `${nameOf(state, f.turn)} さんの番`}</div>
      <div className="card doubt-pile">
        <span className="mash-label">{f.field ? `場：${nameOf(state, f.field.by)} さん` : "場は空（好きなカードから出せる）"}</span>
        {f.field && (
          <div className="hand">
            {f.field.cards.map((c) => (
              <Card key={c} c={c} />
            ))}
          </div>
        )}
        {f.passed.length > 0 && <small className="hint">パス：{f.passed.map((id) => nameOf(state, id)).join("、")}</small>}
      </div>
      {g.participants.includes(me) ? (
        <section className="card">
          <span className="sticker-title tilt">あなたの手札（{hand.length}枚）</span>
          {f.finished.includes(me) ? (
            <p className="summary">あがり！（{daifugoTitle(f.finished.indexOf(me), total)}）</p>
          ) : (
            <div className="hand">
              {hand.map((c) => (
                <Card key={c} c={c} selected={sel.includes(c)} onClick={mine ? () => toggle(c) : undefined} />
              ))}
            </div>
          )}
          {mine && (
            <div className="hilo-buttons">
              <button className="btn big" disabled={!f.field} onClick={() => send({ type: "daifugoPass" })}>
                パス
              </button>
              <button className="btn primary big" disabled={!ok} onClick={() => send({ type: "daifugoPlay", cards: sel })}>
                出す
              </button>
            </div>
          )}
        </section>
      ) : (
        <Watching />
      )}
      <Others state={state} hands={Object.fromEntries(daifugoActive(f).map((id) => [id, f.hands[id]]))} turn={f.turn} />
      <p className="hint">強さは 3＜4＜…＜K＜A＜2。場と同じ枚数で、より強い数字を出せます（同じ数字なら2〜4枚まとめて出せる）。全員パスで場が流れます。最初にあがった人が大富豪、最後まで残った人が大貧民。</p>
      {f.finished.length > 0 && <p className="hint">あがり：{f.finished.map((id, i) => `${nameOf(state, id)}（${daifugoTitle(i, total)}）`).join("、")}</p>}
    </main>
  );
}

export function DaifugoResult(props: RoomProps) {
  const f = props.state.game!.daifugo!;
  const order = daifugoRanking(f);
  return <Ranking state={props.state} me={props.me} order={order} label={(i) => daifugoTitle(i, order.length)} />;
}
