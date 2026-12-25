// Play and result screens for ミニ麻雀.

import { useEffect, useState } from "react";
import type { MahjongHand, MahjongState } from "../../shared/types";
import type { RoomProps } from "./RoomScreen";
import { nameOf } from "./common";
import { Watching } from "./PartyPlay";
import { useDue } from "./PartyPlay6";
import {
  BASE_POINTS,
  bonusesFor,
  canDrawWin,
  canRiichi,
  colorOf,
  dealerOf,
  dealerRate,
  DEALER_RATE,
  handOf,
  numOf,
  roundsOf,
  stageMs,
  tileName,
  waitsOf,
  worth,
  type TileColor,
} from "../../shared/mahjong";
import { playConfirm, playCymbal, playStomp, playTap, vibrate } from "../sound";

/** A shape for each colour, for people who can't tell the colours apart. */
const SHAPE: Record<TileColor, string> = { r: "●", b: "◆", g: "▲" };

function Tile({ t, lucky, onClick, selected, small, side, note, hot }: {
  t: string;
  lucky?: string;
  onClick?: () => void;
  selected?: boolean;
  small?: boolean;
  /** Turned on its side: the discard リーチ was declared with. */
  side?: boolean;
  note?: string;
  /** The tile a win was made with, or the newest discard. */
  hot?: boolean;
}) {
  const cls = `mj-tile ${t ? `mj-${colorOf(t)}` : "back"} ${small ? "small" : ""} ${side ? "side" : ""} ${selected ? "selected" : ""} ${hot ? "hot" : ""}`;
  const body = t && (
    <>
      <b>{numOf(t)}</b>
      <i aria-hidden>{SHAPE[colorOf(t)]}</i>
      {t === lucky && <em className="mj-star" aria-label="ラッキー牌">★</em>}
      {note && <small>{note}</small>}
    </>
  );
  const label = t ? tileName(t) : "裏向きの牌";
  return onClick ? (
    <button className={cls} onClick={onClick} aria-label={label} aria-pressed={selected} data-sound="none">
      {body}
    </button>
  ) : (
    <span className={cls} role="img" aria-label={label}>
      {body}
    </span>
  );
}

/** Seconds left in this step, on this phone's own clock so that a wrong clock doesn't matter. */
function useLeft(m: MahjongState): number {
  const total = stageMs(m);
  const [left, setLeft] = useState(total);
  useEffect(() => {
    const start = Date.now();
    const show = () => setLeft(Math.max(0, total - (Date.now() - start)));
    show();
    const t = window.setInterval(show, 250);
    return () => window.clearInterval(t);
  }, [m.seq, total]);
  return Math.ceil(left / 1000);
}

function handName(state: RoomProps["state"], h: MahjongHand): string {
  return h.members.map((id) => nameOf(state, id)).join("・");
}

/** Names that break between people, not in the middle of one. */
function Names({ state, h }: { state: RoomProps["state"]; h: MahjongHand }) {
  return (
    <strong>
      {h.members.map((id, i) => (
        <span key={id}>
          {nameOf(state, id)}
          {i < h.members.length - 1 && "・"}
        </span>
      ))}
    </strong>
  );
}

const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);

export function MahjongPlay(props: RoomProps) {
  const { state, me, send } = props;
  const m = state.game!.mahjong!;
  const mine = handOf(m, me);
  const left = useLeft(m);
  useDue(m.endsAt, send);

  const turnHand = m.hands[m.turn];
  const thrown = m.stage === "claim" ? turnHand.discards.at(-1)!.tile : null;
  const myTurn = m.stage === "turn" && m.turn === mine;
  const claiming = m.stage === "claim" && m.claims[mine] === null;

  const thrownCount = m.hands.reduce((n, h) => n + h.discards.length, 0);
  useEffect(() => {
    if (thrownCount > 0) playTap();
  }, [thrownCount]);
  const riichiCount = m.hands.filter((h) => h.riichi).length;
  useEffect(() => {
    if (riichiCount > 0) playStomp();
  }, [riichiCount]);
  // Something to do: a sound and a buzz, in case the phone is on the table.
  useEffect(() => {
    if (!myTurn && !claiming) return;
    (claiming ? playCymbal : playConfirm)();
    vibrate([80, 60, 80]);
  }, [myTurn, claiming]);
  useEffect(() => {
    if (m.stage === "end") playCymbal();
  }, [m.stage]);

  if (m.stage === "end") return <RoundEnd {...props} />;

  const total = roundsOf(m);
  const who = handName(state, turnHand);
  return (
    <main className="page mahjong">
      <div className={`turn-banner ${myTurn || claiming ? "mine" : ""}`}>
        {claiming ? "上がれます！" : m.stage === "claim" ? "上がる人がいないか確認中…" : myTurn ? "あなたの番！" : m.stage === "auto" ? `${who}：リーチ中` : `${who} の番`}
        {(myTurn || claiming || m.stage === "turn") && <span className={`daifugo-left ${left <= 5 ? "hurry" : ""}`}>あと{left}秒</span>}
      </div>
      <div className="mj-info">
        <span>
          {m.round + 1}/{total}回目
        </span>
        <span>残り{m.wall.length}枚</span>
        <span className="mj-lucky">
          ラッキー牌 <Tile t={m.lucky} small />
        </span>
      </div>
      <Table state={state} m={m} mine={mine} />
      {mine < 0 ? <Watching /> : <MyHand key={`${m.round}`} {...props} m={m} mine={mine} thrown={claiming ? thrown : null} />}
      <Bonuses m={m} />
    </main>
  );
}

/** What everyone has thrown away, in turn order. */
function Table({ state, m, mine }: { state: RoomProps["state"]; m: MahjongState; mine: number }) {
  return (
    <ul className="mj-table">
      {m.hands.map((h, i) => (
        <li key={i} className={`${i === m.turn && m.stage !== "end" ? "now" : ""} ${h.riichi ? "riichi" : ""}`}>
          <div className="mj-who">
            <Names state={state} h={h} />
            <span>
              {h.score}点{i === mine && "（自分）"}
            </span>
            {i === dealerOf(m) && <span className="mj-badge">親</span>}
            {h.riichi && <span className="mj-badge hot">リーチ</span>}
          </div>
          <div className="mj-discards">
            {h.discards.length === 0 && <small className="hint">まだ捨てていません</small>}
            {h.discards.map((d, k) => (
              <Tile key={k} t={d.tile} small lucky={m.lucky} side={d.riichi} hot={m.stage === "claim" && i === m.turn && k === h.discards.length - 1} />
            ))}
          </div>
        </li>
      ))}
    </ul>
  );
}

function MyHand({ state, send, m, mine, thrown }: RoomProps & { m: MahjongState; mine: number; thrown: string | null }) {
  const h = m.hands[mine];
  const [sel, setSel] = useState<number | null>(null);
  useEffect(() => setSel(null), [m.seq]);

  const drawn = m.turn === mine ? m.drawn : null;
  const all = drawn ? [...h.tiles, drawn] : h.tiles;
  const playing = m.stage === "turn" && drawn !== null;
  const canWinNow = playing && canDrawWin(m);
  const canPick = playing && !h.riichi;
  const picked = sel !== null && canPick ? (all[sel] ?? null) : null;

  /** The five tiles left after throwing one away. */
  const leave = (i: number) => all.filter((_, k) => k !== i);
  // Safe against every other hand in リーチ, because each of them has thrown this one away.
  const danger = m.hands.filter((x, i) => i !== mine && x.riichi);
  const safe = (t: string) => m.config.safe && danger.length > 0 && danger.every((x) => x.discards.some((d) => d.tile === t));
  const note = (t: string, i: number) => (canPick && waitsOf(leave(i)).length > 0 ? "あと1枚" : canPick && safe(t) ? "安全" : undefined);

  const five = picked !== null ? leave(sel!) : drawn ? null : h.tiles;
  const waits = five ? waitsOf(five) : h.riichi ? waitsOf(h.tiles) : [];
  const waitTiles = five ?? h.tiles;
  const gone = (t: string) => m.config.safe && (t === picked || h.discards.some((d) => d.tile === t));
  const riichiOk = picked !== null && canRiichi(m, picked);
  const throwAway = (riichi: boolean) => picked && send({ type: "mahjongDiscard", seq: m.seq, tile: picked, riichi });
  const winTile = canWinNow ? drawn : thrown;

  return (
    <section className="card mj-mine">
      <span className="sticker-title tilt">{h.members.length > 1 ? `${handName(state, h)} の手牌` : "あなたの手牌"}</span>
      <div className="mj-hand">
        {all.map((t, i) => (
          <Tile key={i} t={t} lucky={m.lucky} note={note(t, i)} selected={sel === i && canPick} hot={i === h.tiles.length} onClick={canPick ? () => setSel(sel === i ? null : i) : undefined} />
        ))}
        {!drawn && <span className="mj-gap">{thrown ? <Tile t={thrown} lucky={m.lucky} hot /> : null}</span>}
      </div>
      {canPick && all.some(safe) && <p className="hint">「安全」は、リーチしている人には上がられない牌です。</p>}
      {waits.length > 0 && !canWinNow && !thrown && (
        <div className="mj-waits">
          <strong>{picked ? "これを捨てると、あと1枚！" : "あと1枚！"}</strong>
          {waits.map((t) => (
            <span key={t}>
              <Tile t={t} small lucky={m.lucky} />
              {worth(m, mine, waitTiles, t, h.riichi).points}点{gone(t) && <small>自分で引いたときだけ</small>}
            </span>
          ))}
        </div>
      )}
      {winTile ? (
        <>
          <button className="btn primary big mj-win" onClick={() => send(thrown ? { type: "mahjongClaim", seq: m.seq, take: true } : { type: "mahjongWin", seq: m.seq })}>
            上がる！（{worth(m, mine, h.tiles, winTile, h.riichi).points}点）
          </button>
          {thrown && (
            <button className="btn" onClick={() => send({ type: "mahjongClaim", seq: m.seq, take: false })}>
              見送る
            </button>
          )}
        </>
      ) : null}
      {canPick && (
        <div className={riichiOk ? "hilo-buttons" : "mj-one"}>
          <button className={`btn big ${canWinNow || riichiOk || !picked ? "" : "primary"}`} disabled={!picked} onClick={() => throwAway(false)}>
            {picked ? `${tileName(picked)}を捨てる` : "捨てる牌をタップ"}
          </button>
          {riichiOk && (
            <button className="btn big primary" onClick={() => throwAway(true)}>
              リーチ！
            </button>
          )}
        </div>
      )}
      {h.riichi && !winTile && <p className="hint">リーチ中です。上がれない牌は自動で捨てます。</p>}
    </section>
  );
}

/** The bonuses to aim for, one tap away during the game. */
function Bonuses({ m }: { m: MahjongState }) {
  return (
    <details className="daifugo-rules">
      <summary>狙えるボーナス</summary>
      <ul>
        <li>
          <b>上がり</b>：{BASE_POINTS}点
        </li>
        {bonusesFor(m.config).map((b) => (
          <li key={b.id}>
            <b>
              {b.name} +{b.points}点
            </b>
            ：{b.how}
          </li>
        ))}
        {dealerRate(m.config) > 1 && (
          <li>
            <b>親</b>：上がると全部の点が{DEALER_RATE}倍
          </li>
        )}
      </ul>
    </details>
  );
}

function RoundEnd({ state, me, send }: RoomProps) {
  const m = state.game!.mahjong!;
  const { wins, from, delta } = m.end!;
  const last = m.round + 1 >= roundsOf(m);
  return (
    <main className="page mahjong">
      <h2 className="page-title tilt-banner">{wins.length > 0 ? "上がり！" : "引き分け"}</h2>
      {wins.length === 0 && <p className="summary">牌がなくなりました。点は動きません</p>}
      {wins.map((w) => (
        <section key={w.hand} className="card mj-won">
          <span className="sticker-title tilt">{handName(state, m.hands[w.hand])}</span>
          <div className="mj-sets">
            {w.sets.map((set, i) => (
              <div key={i}>
                {set.map((t, k) => (
                  <Tile key={k} t={t} lucky={m.lucky} />
                ))}
              </div>
            ))}
          </div>
          <p>{from === null ? `${tileName(w.tile)}を自分で引いて上がり` : `${handName(state, m.hands[from])} が捨てた${tileName(w.tile)}で上がり`}</p>
          <ul className="mj-points">
            <li>
              上がり <b>{BASE_POINTS}点</b>
            </li>
            {w.bonuses.map((b) => (
              <li key={b.name}>
                {b.name} <b>+{b.points}点</b>
              </li>
            ))}
            {w.dealer && (
              <li>
                親 <b>×{DEALER_RATE}</b>
              </li>
            )}
            <li className="total">
              {w.points}点 × {m.hands.length - 1}
              {m.hands.some((h) => h.members.length > 1) ? "組分" : "人分"} <b>+{w.points * (m.hands.length - 1)}点</b>
            </li>
          </ul>
        </section>
      ))}
      <ul className="mj-table">
        {m.hands.map((h, i) => (
          <li key={i} className={wins.some((w) => w.hand === i) ? "now" : ""}>
            <div className="mj-who">
              <Names state={state} h={h} />
              <span>
                {h.score}点
                {delta[i] !== 0 && <b className={delta[i] > 0 ? "up" : "down"}>（{signed(delta[i])}）</b>}
              </span>
              {h.riichi && <span className="mj-badge hot">リーチ</span>}
            </div>
            <div className="mj-discards">
              {h.tiles.map((t, k) => (
                <Tile key={k} t={t} small lucky={m.lucky} />
              ))}
            </div>
          </li>
        ))}
      </ul>
      {state.game!.participants.includes(me) ? (
        <button className="btn primary big" onClick={() => send({ type: "mahjongNext" })}>
          {last ? "結果発表へ" : `次へ（${m.round + 2}/${roundsOf(m)}回目）`}
        </button>
      ) : (
        <Watching />
      )}
    </main>
  );
}

export function MahjongResult({ state, me }: RoomProps) {
  const m = state.game!.mahjong!;
  const r = state.game!.result!;
  const order = [...m.hands].sort((a, b) => b.score - a.score);
  return (
    <ul className="ranking">
      {order.map((h) => {
        const won = r.winners.includes(h.members[0]);
        const lost = r.losers.includes(h.members[0]);
        return (
          <li key={h.members[0]} className={`${won ? "winner" : ""} ${lost ? "loser" : ""} ${h.members.includes(me) ? "me" : ""}`}>
            <span className="rank">{1 + order.filter((x) => x.score > h.score).length}</span>
            <span className="who">
              {handName(state, h)} <small className="note">{h.score}点</small>
            </span>
            {won && <span className="mark win">勝ち</span>}
            {lost && <span className="mark lose">負け</span>}
          </li>
        );
      })}
    </ul>
  );
}
