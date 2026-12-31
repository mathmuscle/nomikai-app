// Play and result screens for ミニ麻雀.

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { MahjongHand, MahjongState } from "../../shared/types";
import type { RoomProps } from "./RoomScreen";
import { nameOf } from "./common";
import { Watching } from "./PartyPlay";
import { clockwiseFrom, Felt, NameTag, Names } from "./Table";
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
  STICK_POINTS,
  tileName,
  waitsOf,
  worth,
  type TileColor,
} from "../../shared/mahjong";
import { playConfirm, playCymbal, playStomp, playTap, vibrate } from "../sound";

/** A shape for each colour, for people who can't tell the colours apart. */
const SHAPE: Record<TileColor, string> = { r: "●", b: "◆", g: "▲" };

/** Which of nine places (left to right, top to bottom) have a mark, for 1〜9, laid out as on real tiles. */
const PIPS: number[][] = [[4], [1, 7], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8], [0, 1, 2, 4, 6, 7, 8], [0, 1, 2, 3, 5, 6, 7, 8], [0, 1, 2, 3, 4, 5, 6, 7, 8]];

function Tile({ t, lucky, onClick, selected, small, side, note, hot, style }: {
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
  style?: CSSProperties;
}) {
  const cls = `mj-tile ${t ? `mj-${colorOf(t)}` : "back"} ${small ? "small" : ""} ${side ? "side" : ""} ${selected ? "selected" : ""} ${hot ? "hot" : ""}`;
  const body = t && (
    <>
      <b>{numOf(t)}</b>
      {small ? (
        <i aria-hidden>{SHAPE[colorOf(t)]}</i>
      ) : (
        <span className="mj-pips" aria-hidden>
          {Array.from({ length: 9 }, (_, k) => (
            <i key={k}>{PIPS[numOf(t) - 1].includes(k) && SHAPE[colorOf(t)]}</i>
          ))}
        </span>
      )}
      {t === lucky && <em className="mj-star" aria-label="ラッキー牌">★</em>}
      {note && <small>{note}</small>}
    </>
  );
  const label = t ? tileName(t) : "裏向きの牌";
  return onClick ? (
    <button className={cls} style={style} onClick={onClick} aria-label={label} aria-pressed={selected} data-sound="none">
      {body}
    </button>
  ) : (
    <span className={cls} style={style} role="img" aria-label={label}>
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

const namesOf = (state: RoomProps["state"], h: MahjongHand) => h.members.map((id) => nameOf(state, id));
const handName = (state: RoomProps["state"], h: MahjongHand) => namesOf(state, h).join("・");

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

  const who = handName(state, turnHand);
  const status = claiming
    ? "上がれます！"
    : m.stage === "claim"
      ? "上がる人がいないか確認中…"
      : myTurn
        ? "あなたの番！"
        : m.stage === "auto"
          ? `${who}：リーチ中`
          : `${who} の番`;
  return (
    <main className="page mahjong">
      <Board state={state} m={m} mine={mine} />
      <div className="mj-near">
        <div className={`mj-status ${myTurn || claiming ? "mine" : ""}`} role="status">
          <span>{status}</span>
          {(claiming || m.stage === "turn") && <b className={left <= 5 ? "hurry" : ""}>{left}</b>}
        </div>
        {mine < 0 ? <Watching /> : <MyHand key={`${m.round}`} state={state} me={me} send={send} m={m} mine={mine} thrown={claiming ? thrown : null} />}
      </div>
      <Bonuses m={m} />
    </main>
  );
}

type Side = "bottom" | "left" | "top" | "top2" | "right";
/** Where the hands sit, in the order of clockwiseFrom. */
const SIDES: Record<number, Side[]> = {
  2: ["bottom", "top"],
  3: ["bottom", "left", "right"],
  4: ["bottom", "left", "top", "right"],
  5: ["bottom", "left", "top", "top2", "right"],
};
const RIVER_ROW = 6;
/** Two rivers share the far side when there are five hands, so their rows are shorter. */
const SHORT_ROW = 5;

/** The place of the n-th discard: rows start next to the middle and run left to right as that player sees them. */
function riverSpot(side: Side, n: number, per: number, rows: number): CSSProperties {
  const along = n % per;
  const out = Math.floor(n / per);
  if (side === "bottom") return { gridColumn: along + 1, gridRow: out + 1 };
  if (side === "left") return { gridRow: along + 1, gridColumn: rows - out };
  if (side === "right") return { gridRow: per - along, gridColumn: out + 1 };
  return { gridColumn: per - along, gridRow: rows - out };
}

/** The table from above, with this phone's hand at the near side. */
function Board({ state, m, mine }: { state: RoomProps["state"]; m: MahjongState; mine: number }) {
  const n = m.hands.length;
  const seats = clockwiseFrom(mine, n).map((i, k) => ({ side: SIDES[n][k], i }));
  const call = useRiichiCall(m);
  return (
    <Felt className={`mj-board hands-${n}`}>
      {seats.map(({ side, i }) => {
        const h = m.hands[i];
        const per = n === 5 && side.startsWith("top") ? SHORT_ROW : RIVER_ROW;
        const rows = Math.max(n <= 3 ? 3 : 2, Math.ceil(h.discards.length / per));
        return (
          <div key={i} className={`mj-seat ${side}`}>
            {(side !== "bottom" || mine < 0) && <NameTag names={namesOf(state, h)} now={i === m.turn} note={h.riichi ? "リーチ中" : undefined} />}
            {side !== "bottom" && (
              <div className="mj-backs" aria-hidden>
                {h.tiles.map((_, k) => (
                  <span key={k} />
                ))}
                {i === m.turn && m.drawn !== null && <span className="drawn" />}
              </div>
            )}
            <div className="mj-river" role="group" aria-label={`${handName(state, h)} の捨て牌`} style={{ "--per": per, "--rows": rows } as CSSProperties}>
              {h.discards.map((d, k) => (
                <Tile
                  key={k}
                  t={d.tile}
                  small
                  lucky={m.lucky}
                  side={d.riichi}
                  hot={m.stage === "claim" && i === m.turn && k === h.discards.length - 1}
                  style={riverSpot(side, k, per, rows)}
                />
              ))}
            </div>
          </div>
        );
      })}
      <div className="mj-center">
        {seats.map(({ side, i }) => (
          <div key={i} className={`mj-score ${side} ${i === m.turn ? "now" : ""} ${m.hands[i].riichi ? "riichi" : ""}`}>
            {m.hands[i].paid && <span className="mj-stick" role="img" aria-label="リーチ" />}
            {i === dealerOf(m) && <em>親</em>}
            <b>{m.hands[i].score}</b>
          </div>
        ))}
        <div className="mj-middle">
          <strong>
            {m.round + 1}/{roundsOf(m)}回目
          </strong>
          <span>残り{m.wall.length}</span>
          {m.sticks > 0 && (
            <span className="mj-pot" role="img" aria-label={`リーチ棒${m.sticks}本`}>
              <i className="mj-stick" />×{m.sticks}
            </span>
          )}
          <span className="mj-lucky">
            <Tile t={m.lucky} small />
            <small>ラッキー</small>
          </span>
        </div>
      </div>
      {call !== null && (
        <div className="mj-call" key={call} aria-live="polite">
          <strong>リーチ！</strong>
          <span>{handName(state, m.hands[call])}</span>
        </div>
      )}
    </Felt>
  );
}

const CALL_MS = 1500;

/** The hand that has just declared リーチ, for as long as it is announced. */
function useRiichiCall(m: MahjongState): number | null {
  const [call, setCall] = useState<number | null>(null);
  const known = useRef(m.hands.map((h) => h.riichi));
  useEffect(() => {
    const fresh = m.hands.findIndex((h, i) => h.riichi && !known.current[i]);
    known.current = m.hands.map((h) => h.riichi);
    if (fresh >= 0) setCall(fresh);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m.seq]);
  useEffect(() => {
    if (call === null) return;
    const t = window.setTimeout(() => setCall(null), CALL_MS);
    return () => window.clearTimeout(t);
  }, [call]);
  return call;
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
      {h.members.length > 1 && <p className="mj-team">{handName(state, h)} の手牌</p>}
      <div className="mj-hand">
        {all.map((t, i) => (
          <Tile key={i} t={t} lucky={m.lucky} note={note(t, i)} selected={sel === i && canPick} hot={i === h.tiles.length} onClick={canPick ? () => (sel === i ? throwAway(false) : setSel(i)) : undefined} />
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
            {thrown ? "ロン！" : "ツモ！"}
            <small>上がる（{worth(m, mine, h.tiles, winTile, h.riichi).points}点）</small>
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
            {picked ? `${tileName(picked)}を捨てる` : "捨てる牌を2回タップ"}
          </button>
          {riichiOk && (
            <button className="btn big primary" onClick={() => throwAway(true)}>
              リーチ！
              <small>棒{STICK_POINTS}点を出す</small>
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
      <h2 className="page-title result-banner">{wins.length === 0 ? "引き分け" : from === null ? "ツモ！" : "ロン！"}</h2>
      {wins.length === 0 && <p className="summary">牌がなくなりました{m.sticks > 0 && (last ? "。リーチ棒は誰ももらえません" : `。リーチ棒${m.sticks}本は次の回へ`)}</p>}
      {wins.map((w) => (
        <section key={w.hand} className="card mj-won">
          <span className="sticker-title">{handName(state, m.hands[w.hand])}</span>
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
            {w.sticks > 0 && (
              <li>
                リーチ棒{w.sticks / STICK_POINTS}本 <b>+{w.sticks}点</b>
              </li>
            )}
          </ul>
        </section>
      ))}
      <ul className="mj-table">
        {m.hands.map((h, i) => (
          <li key={i} className={wins.some((w) => w.hand === i) ? "now" : ""}>
            <div className="mj-who">
              <strong>
                <Names names={namesOf(state, h)} />
              </strong>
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
        <button className="btn primary big stay" onClick={() => send({ type: "mahjongNext" })}>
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
