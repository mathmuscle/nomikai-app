// Play and result screens for ババ抜き, 七並べ, ダウト and 大富豪.

import { useEffect, useState } from "react";
import type { RoomProps } from "./RoomScreen";
import { nameOf } from "./common";
import { Watching } from "./PartyPlay";
import { useDue } from "./PartyPlay6";
import {
  babaActive,
  babaTarget,
  canPlayDaifugo,
  daifugoActive,
  daifugoRanking,
  daifugoTitle,
  doubtTurn,
  NANA_PASSES,
  nanaPlayable,
  nanaRanking,
  rankOf,
  sortHand,
  strength,
  suitOf,
  SUITS,
} from "../../shared/cards";
import { playCymbal, playOut, playSuccess, playTap } from "../sound";

const SUIT_MARK: Record<string, string> = { S: "♠", H: "♥", D: "♦", C: "♣" };
const RANK_LABEL = ["", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];

export function rankLabel(r: number) {
  return RANK_LABEL[r] ?? "";
}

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

export function BabaPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const b = g.baba!;
  const mine = b.turn === me;
  const target = babaTarget(b);
  const hand = b.hands[me] ?? [];
  const lastKey = b.last ? `${b.last.from}-${b.last.to}-${Object.values(b.hands).reduce((n, h) => n + h.length, 0)}` : "";
  useEffect(() => {
    if (!b.last) return;
    if (b.last.joker) (b.last.to === me ? playOut : playSuccess)();
    else if (b.last.pair && b.last.to === me) playSuccess();
    else playTap();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastKey]);

  return (
    <main className="page baba">
      <div className={`turn-banner ${mine ? "mine" : ""}`}>
        {mine ? `${nameOf(state, target)} さんから1枚引いて！` : `${nameOf(state, b.turn)} さんが ${nameOf(state, target)} さんから引く番`}
      </div>
      {b.last && (
        <p className="summary">
          {nameOf(state, b.last.to)} さんが {nameOf(state, b.last.from)} さんから引いた{b.last.pair ? "→ペアで捨てた！" : ""}
          {b.last.joker ? (b.last.to === me ? "（ジョーカーを引いてしまった…）" : "（ジョーカーを引かせた！）") : ""}
        </p>
      )}
      <section className="card">
        <span className="sticker-title tilt">{nameOf(state, target)} さんの手札</span>
        <div className="hand fan">
          {(b.hands[target] ?? []).map((c, i) => (
            <Card key={i} c={c === "" || target !== me ? "" : c} onClick={mine ? () => send({ type: "babaDraw", index: i }) : undefined} />
          ))}
        </div>
      </section>
      {g.participants.includes(me) ? (
        <section className="card">
          <span className="sticker-title tilt">あなたの手札（{hand.length}枚）</span>
          {b.finished.includes(me) ? (
            <p className="summary">あがり！</p>
          ) : (
            <div className="hand">
              {hand.map((c, i) => (
                <Card key={`${c}-${i}`} c={c} />
              ))}
            </div>
          )}
          {!b.finished.includes(me) && (
            <button className="btn small" onClick={() => send({ type: "babaShuffle" })}>
              手札を混ぜる
            </button>
          )}
        </section>
      ) : (
        <Watching />
      )}
      <Others state={state} hands={Object.fromEntries(babaActive(b).map((id) => [id, b.hands[id]]))} turn={b.turn} />
      <p className="hint">同じ数字の2枚は自動で捨てます。最後にジョーカーを持っていた人の負け。あがり：{b.finished.map((id) => nameOf(state, id)).join("、") || "まだ"}</p>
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

export function DoubtPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const d = g.doubt!;
  const turn = doubtTurn(d);
  const mine = turn === me && !d.play;
  const hand = sortHand(d.hands[me] ?? []);
  const [sel, setSel] = useState<string[]>([]);
  const windowLeft = Math.ceil(Math.max(0, d.windowEndsAt - Date.now()) / 1000);
  const [, tick] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => tick((x) => x + 1), 300);
    return () => window.clearInterval(t);
  }, []);
  useDue(d.play ? d.windowEndsAt : 0, send);
  useEffect(() => setSel([]), [d.turn]);
  useEffect(() => {
    if (d.lastDoubt) (d.lastDoubt.taker === me ? playOut : playCymbal)();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d.lastDoubt?.doubter, d.lastDoubt?.count]);
  const toggle = (c: string) => setSel((s) => (s.includes(c) ? s.filter((x) => x !== c) : s.length < 4 ? [...s, c] : s));

  return (
    <main className="page doubt">
      <div className={`turn-banner ${mine ? "mine" : ""}`}>
        {d.play ? `${nameOf(state, d.play.id)} さんが「${rankLabel(d.play.claim)}」を${d.play.cards.length}枚出した` : mine ? `あなたの番！「${rankLabel(d.expect)}」として出す` : `${nameOf(state, turn)} さんの番（${rankLabel(d.expect)}）`}
      </div>
      <div className="card doubt-pile">
        <span className="mash-label">場の山 {d.pile.length}枚</span>
        {d.play && (
          <div className="hand">
            {d.play.cards.map((c, i) => (
              <Card key={i} c={c} small />
            ))}
          </div>
        )}
      </div>
      {d.play && d.play.id !== me && g.participants.includes(me) && (
        <button className="btn primary big huge doubt-btn" data-sound="none" onClick={() => send({ type: "doubtCall" })}>
          ダウト！（{windowLeft}）
        </button>
      )}
      {d.play && d.play.id === me && <p className="summary">ダウトされるかな…（{windowLeft}）</p>}
      {d.lastDoubt && !d.play && (
        <div className={`card doubt-result ${d.lastDoubt.lie ? "lie" : "truth"}`}>
          <strong>
            {nameOf(state, d.lastDoubt.doubter)} さんのダウト！→ {d.lastDoubt.lie ? "ウソだった！" : "本当だった！"}
          </strong>
          <div className="hand">
            {d.lastDoubt.cards.map((c) => (
              <Card key={c} c={c} small />
            ))}
          </div>
          <span>
            {nameOf(state, d.lastDoubt.taker)} さんが山の{d.lastDoubt.count}枚を引き取り
          </span>
        </div>
      )}
      {g.participants.includes(me) ? (
        <section className="card">
          <span className="sticker-title tilt">あなたの手札（{hand.length}枚）</span>
          <div className="hand">
            {hand.map((c) => (
              <Card key={c} c={c} selected={sel.includes(c)} onClick={mine ? () => toggle(c) : undefined} />
            ))}
          </div>
          {mine && (
            <button className="btn primary big" disabled={sel.length === 0} onClick={() => send({ type: "doubtPlay", cards: sel })}>
              {sel.length === 0 ? "1〜4枚選んでね" : `「${rankLabel(d.expect)}」として${sel.length}枚出す`}
            </button>
          )}
        </section>
      ) : (
        <Watching />
      )}
      <Others state={state} hands={d.hands} turn={turn} />
      <p className="hint">A→2→…→Kの順に、裏向きで出します。ウソをついてもOK。怪しいと思ったら「ダウト！」。ウソなら出した人、本当ならダウトした人が山を全部引き取ります。最初に手札がなくなった人の勝ち、一番多く残った人の負け。</p>
    </main>
  );
}

export function DoubtResult(props: RoomProps) {
  const d = props.state.game!.doubt!;
  const order = [...props.state.game!.participants].sort((a, b) => (d.hands[a]?.length ?? 0) - (d.hands[b]?.length ?? 0));
  return <Ranking state={props.state} me={props.me} order={order} label={(i) => `残り${d.hands[order[i]]?.length ?? 0}枚`} />;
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
