// Play screens for ハイ＆ロー, くじ引き, ジャンケン大会, インディアンポーカー and チキンレース.

import { useEffect, useRef, useState } from "react";
import type { RoomProps } from "./RoomScreen";
import { nameOf, fewNames } from "./common";
import { Card } from "./CardPlay";
import { HandIcon } from "./HandIcon";
import { useSecondsLeft, Watching, WatchProgress } from "./PartyPlay";
import { CHICKEN_END_MS, chickenValue, HANDS, hiloCards, PITTARI_MAX_PICK, POKER_SWAPS, STEALTH_MAX_PICK } from "../../shared/party4";
import { rankOf } from "../../shared/cards";
import type { HiloState, KujiCard } from "../../shared/types";
import { playCymbal, playFlip, playOut, playSuccess, playTap } from "../sound";

export const KUJI_LABEL: Record<KujiCard, string> = { hit: "当たり", miss: "ハズレ", safe: "セーフ" };

/** Sends roundTimeUp a little after the timer hits 0, then every few seconds until the server moves on. */
export function useTimeUp(left: number, active: boolean, send: RoomProps["send"]) {
  useEffect(() => {
    if (!active || left > 0) return;
    const first = window.setTimeout(() => send({ type: "roundTimeUp" }), 800);
    const again = window.setInterval(() => send({ type: "roundTimeUp" }), 3000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(again);
    };
  }, [left, active, send]);
}

// ---------------- ハイ＆ロー ----------------

/** The card lifts, turns over, and only then does everyone learn who is out. Matches .hilo-flip in styles.css. */
const HILO_FLIP_MS = 1100;
const HILO_GUESS = { high: "▲ 上", low: "▼ 下" } as const;

/** True once this turn's card has turned over. A phone that joins or reloads after that sees it face up at once. */
function useHiloOpen(h: HiloState): boolean {
  const revealed = h.stage === "reveal";
  const [opened, setOpened] = useState(revealed ? h.round : 0);
  useEffect(() => {
    if (!revealed || opened === h.round) return;
    playFlip();
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = window.setTimeout(() => setOpened(h.round), calm ? 200 : HILO_FLIP_MS);
    return () => window.clearTimeout(t);
  }, [revealed, h.round, opened]);
  return revealed && opened === h.round;
}

/** A card with its number underneath, since not everyone knows that J is 11. */
function HiloCard({ label, card, up, named, className = "" }: { label: string; card: string | null; up: boolean; named: boolean; className?: string }) {
  return (
    <div className="hilo-slot">
      <span className="mash-label hilo-owner">{label}</span>
      <div className={`hilo-flip ${up ? "up" : ""} ${className}`}>
        <Card c="" />
        {card && <Card c={card} />}
      </div>
      <span className="mash-label">{card && named ? rankOf(card) : "？"}</span>
    </div>
  );
}

export function HiloPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const h = g.hilo!;
  const left = useSecondsLeft(h.endsAt);
  const mine = h.turn === me;
  const guessing = h.stage === "guess";
  const open = useHiloOpen(h);
  const last = h.history[h.history.length - 1];
  const cards = hiloCards(h);
  // Until the card has turned over, nothing on the screen may give the answer away.
  const isOut = (id: string) => h.outRound[id] !== undefined && (guessing || open || h.outRound[id] !== h.round);
  const stillIn = h.alive.filter((id) => !isOut(id));
  const over = stillIn.length < h.alive.length;
  const before = h.history[h.round - 2];
  useTimeUp(left, guessing, send);

  useEffect(() => {
    if (!open || !last) return;
    if (last.out) (last.playerId === me ? playOut : playCymbal)();
    else if (last.playerId === me) playSuccess();
    else playTap();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, h.round]);

  return (
    <main className="page hilo">
      <p className="label">
        {h.round}人目
      </p>
      <div className={`turn-banner ${mine ? "mine" : ""}`}>{mine ? "あなたの番！" : `${nameOf(state, h.turn)} さんの番`}</div>
      <div className={`card hilo-card ${open ? (last.out ? "bad" : "good") : ""}`}>
        <div className="hilo-table">
          <HiloCard key={`from${h.round}`} label={before ? `${nameOf(state, before.playerId)} さん` : "最初のカード"} card={cards[h.round - 1]} up named className={before ? "moved" : ""} />
          <span className={`hilo-guess ${!guessing && !last.guess ? "late" : ""}`}>{guessing ? "▶" : last.guess ? HILO_GUESS[last.guess] : "時間切れ"}</span>
          <HiloCard key={`to${h.round}`} label="次のカード" card={cards[h.round] ?? null} up={!guessing} named={open} />
        </div>
        <span className={open ? "hilo-num small" : "mash-label"} aria-live="polite">
          {guessing ? "次は上？下？（1〜13）" : open ? (last.out ? "はずれ！" : "セーフ！") : "めくります…"}
        </span>
      </div>
      {guessing ? (
        <>
          {mine ? (
            <div className="hilo-buttons">
              <button className="btn big primary" onClick={() => send({ type: "hiloGuess", guess: "high" })}>
                ▲ 上（High）
              </button>
              <button className="btn big mint" onClick={() => send({ type: "hiloGuess", guess: "low" })}>
                ▼ 下（Low）
              </button>
            </div>
          ) : !g.participants.includes(me) ? (
            <Watching />
          ) : null}
          <p className="hint">残り{left}秒。時間内に選ばないと負けです。前と同じ数字は出ません。</p>
        </>
      ) : (
        open &&
        g.participants.includes(me) && (
          <button className="btn primary big stay" onClick={() => send({ type: "hiloNext" })}>
            {over ? "結果を見る" : "次の人へ"}
          </button>
        )
      )}
      <div className="chips">
        {h.alive.map((id) => (
          <span key={id} className={`chip ${id === me ? "me" : ""} ${isOut(id) ? "offline" : ""}`}>
            {id === h.turn && guessing ? "▶ " : ""}
            {nameOf(state, id)}
          </span>
        ))}
      </div>
    </main>
  );
}

// ---------------- くじ引き ----------------

export function KujiPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const k = g.kuji!;
  const playing = g.participants.includes(me);
  const myIndex = k.picks[me];
  const myCard = myIndex === undefined ? null : k.deck[myIndex];
  const takenBy = (i: number) => Object.keys(k.picks).find((id) => k.picks[id] === i);
  useEffect(() => {
    if (!myCard) return;
    if (myCard === "hit") playSuccess();
    else if (myCard === "miss") playOut();
    else playTap();
  }, [myCard]);
  const drawn = Object.keys(k.picks).length;

  return (
    <main className="page kuji">
      <h2 className="page-title">くじ引き</h2>
      <p className="hint">
        当たり{k.config.hits}枚・ハズレ{k.config.misses}枚・セーフ{k.deck.length - k.config.hits - k.config.misses}枚。早い者勝ちで1枚選んでね。引いた結果は自分にしか見えません。
      </p>
      {myCard && (
        <div className={`card kuji-card open ${myCard}`}>
          <span className="mash-label">あなたは</span>
          <span className="hilo-num">{KUJI_LABEL[myCard]}</span>
          <span className="mash-label">みんなには内緒！</span>
        </div>
      )}
      {!playing && <Watching />}
      <div className="kuji-grid">
        {k.deck.map((_, i) => {
          const who = takenBy(i);
          const isMine = who === me;
          return (
            <button
              key={i}
              className={`kuji-ticket ${who ? "taken" : ""} ${isMine ? "mine" : ""}`}
              data-sound="none"
              disabled={!playing || !!who || myIndex !== undefined}
              onClick={() => send({ type: "kujiPick", card: i })}
            >
              <span className="kuji-no">{i + 1}</span>
              <small>{who ? (isMine ? "あなた" : nameOf(state, who)) : "？"}</small>
            </button>
          );
        })}
      </div>
      <p className="hint">
        引いた人 {drawn}/{g.participants.length}。全員が引くと結果発表です。
      </p>
    </main>
  );
}

// ---------------- ジャンケン大会 ----------------

/** 親 対 全員: the 親's hand, then everyone else by the hand they chose. */
function OyaReveal({ state, me }: { state: RoomProps["state"]; me: string }) {
  const j = state.game!.janken!;
  const last = j.history[j.history.length - 1];
  const others = Object.keys(last.hands).filter((id) => id !== j.oya);
  const stayed = (id: string) => !last.out.includes(id);
  const groups = HANDS.map((hand) => ({ hand, ids: others.filter((id) => last.hands[id] === hand) })).filter((gr) => gr.ids.length > 0);
  // Whoever stays is on top. When nobody got anywhere, all of them stay.
  groups.sort((a, b) => Number(stayed(b.ids[0])) - Number(stayed(a.ids[0])));
  return (
    <>
      <div className="card oya-card">
        <strong>親・{nameOf(state, j.oya!)}</strong>
        <HandIcon hand={last.hands[j.oya!]} />
        {others.includes(me) && last.out.length > 0 && <span className={`mark ${stayed(me) === (j.config.rule === "win") ? "win" : "lose"}`}>{stayed(me) ? "あなたは残り" : "あなたは抜け"}</span>}
      </div>
      {groups.map(({ hand, ids }) => (
        <div key={hand} className={`card oya-group ${last.out.length > 0 && stayed(ids[0]) ? "stayed" : ""}`}>
          <div className="oya-group-head">
            <HandIcon hand={hand} />
            <strong>{ids.length}人</strong>
          </div>
          <div className="chips">
            {ids.map((id) => (
              <span key={id} className={`chip ${id === me ? "me" : ""}`}>
                {nameOf(state, id)}
              </span>
            ))}
          </div>
        </div>
      ))}
    </>
  );
}

export function JankenPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const j = g.janken!;
  const left = useSecondsLeft(j.endsAt);
  const alive = j.alive.includes(me);
  const isOya = j.oya === me;
  const mine = j.hands[me];
  const last = j.history[j.history.length - 1];
  const rank = j.config.rule === "rank";
  const ruleLabel = j.config.rule === "win" ? "勝ち残り" : j.config.rule === "lose" ? "負け残り" : "順位決め";
  useTimeUp(left, j.stage === "pick", send);

  useEffect(() => {
    if (j.stage !== "reveal") return;
    playCymbal();
  }, [j.stage, j.round]);

  return (
    <main className="page janken">
      <p className="label">
        {ruleLabel}・第{j.round}回戦・{rank ? `${j.alive.length}人で勝負` : `残り${j.alive.length}人`}
      </p>
      {rank && j.stage === "pick" && j.round > 1 && (
        <p className="summary">
          {(j.groups ?? [])
            .filter((gr) => gr.length > 1)
            .map((gr) => gr.map((id) => nameOf(state, id)).join("・"))
            .join(" ／ ")}{" "}
          が同時に勝負
        </p>
      )}
      {j.stage === "pick" ? (
        <>
          <div className="card hilo-card">
            <span className="mash-label">ジャンケン…</span>
            <span className="hilo-num">{left}</span>
            <span className="mash-label">
              {mine ? (
                <>
                  あなたは <HandIcon hand={mine} />
                </>
              ) : (
                "手を選んでね（時間切れはランダム）"
              )}
            </span>
          </div>
          {j.oya && (
            <div className="turn-banner" role="status">
              {isOya ? "あなたが親！全員と勝負" : `親は${nameOf(state, j.oya)}さん。${j.config.rule === "win" ? "勝った" : "負けた"}人だけ残る`}
            </div>
          )}
          {alive || isOya ? (
            <div className="janken-hands">
              {HANDS.map((hd) => (
                <button key={hd} className={`btn big ${mine === hd ? "selected" : ""}`} onClick={() => send({ type: "jankenHand", hand: hd })}>
                  <HandIcon hand={hd} />
                </button>
              ))}
            </div>
          ) : g.participants.includes(me) ? (
            <p className="watch-note">
              {rank ? "ほかの人の勝負中です。" : j.config.rule === "win" ? "負けて抜けました。" : "勝ち抜けました！"}みんなを見守ろう。
            </p>
          ) : (
            <Watching />
          )}
          {(j.waiting?.length ?? 0) > 0 && <p className="hint">まだの人：{fewNames(state, j.waiting!)}</p>}
        </>
      ) : (
        last && (
          <>
            {j.oya ? (
              <OyaReveal state={state} me={me} />
            ) : rank && last.groups ? (
              last.groups.map((gr, gi) => (
                <div key={gi} className="ng-list janken-group">
                  {gr.map((id) => (
                    <div key={id} className={`card ng-row ${gr.some((x) => last.out.includes(x)) ? (last.out.includes(id) ? "out" : "won") : ""}`}>
                      <span className="who">{nameOf(state, id)}</span>
                      <HandIcon hand={last.hands[id]} />
                    </div>
                  ))}
                  {!gr.some((x) => last.out.includes(x)) && <p className="hint">このグループはあいこ</p>}
                </div>
              ))
            ) : (
            <div className="ng-list">
              {Object.entries(last.hands).map(([id, hd]) => (
                <div
                  key={id}
                  className={`card ng-row ${
                    rank ? (last.out.length === 0 ? "" : last.out.includes(id) ? "out" : "won") : last.out.includes(id) ? (j.config.rule === "win" ? "out" : "won") : ""
                  }`}
                >
                  <span className="who">{nameOf(state, id)}</span>
                  <HandIcon hand={hd} />
                </div>
              ))}
            </div>
            )}
            <p className="summary">
              {j.oya
                ? last.out.length === 0
                  ? `誰も親に${j.config.rule === "win" ? "勝てず" : "負けず"}、もう一回！`
                  : j.alive.length === 1
                    ? `${nameOf(state, j.alive[0])}さんが最後の1人！`
                    : `${last.out.length}人が抜けて、残り${j.alive.length}人`
                : last.out.length === 0
                ? "あいこ！もう一回"
                : rank
                  ? "順位が動きました"
                  : `${last.out.map((id) => nameOf(state, id)).join("、")} が${j.config.rule === "win" ? "負けて抜けます" : "勝ち抜け"}`}
            </p>
            {rank && <RankGroups state={state} me={me} groups={j.groups ?? []} />}
            {g.participants.includes(me) && (
              <button className="btn primary big stay" onClick={() => send({ type: "jankenNext" })}>
                {(rank ? !(j.groups ?? []).some((gr) => gr.length > 1) : j.alive.length <= 1) ? "結果を見る" : "次の勝負へ"}
              </button>
            )}
          </>
        )
      )}
    </main>
  );
}

/** 順位決め: the places so far. A group of several people shares a place until they play. */
export function RankGroups({ state, me, groups }: { state: RoomProps["state"]; me: string; groups: string[][] }) {
  let place = 1;
  return (
    <ul className="ranking">
      {groups.map((gr, i) => {
        const p = place;
        place += gr.length;
        return (
          <li
            key={i}
            className={`${i === 0 && gr.length === 1 ? "winner" : ""} ${i > 0 && i === groups.length - 1 && gr.length === 1 ? "loser" : ""} ${gr.includes(me) ? "me" : ""}`}
          >
            <span className="rank place">{gr.length === 1 ? `${p}位` : `${p}〜${p + gr.length - 1}位`}</span>
            <span className="who">
              {gr.map((id) => nameOf(state, id)).join("・")}
              {gr.length > 1 && <small className="note">（これから勝負）</small>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

// ---------------- インディアンポーカー ----------------

export function PokerPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const p = g.poker!;
  const playing = g.participants.includes(me);
  const myNumber = p.cards[me];
  const swaps = p.swaps[me] ?? 0;
  const swapsLeft = POKER_SWAPS - swaps;
  const ready = p.ready.includes(me);
  const [showAt, setShowAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (showAt === null) return;
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [showAt]);
  const countdown = showAt === null ? 0 : Math.max(0, Math.ceil((showAt - now) / 1000));
  const showing = showAt !== null && countdown === 0;

  if (showAt !== null) {
    return (
      <main className="page poker">
        <button className={`poker-forehead ${showing ? "show" : ""}`} data-sound="none" onClick={() => setShowAt(null)}>
          {showing ? (
            <>
              <span className="poker-num">{myNumber}</span>
              <span className="mash-label">タップで隠す</span>
            </>
          ) : (
            <>
              <span className="mash-label">画面を見ずに、おでこに当てて！</span>
              <span className="mash-big">{countdown}</span>
            </>
          )}
        </button>
      </main>
    );
  }

  return (
    <main className="page poker">
      <h2 className="page-title">インディアンポーカー</h2>
      <p className="hint">
        自分の数字（1〜13）は自分だけ見えません。スマホをおでこに当てて、みんなに見せよう。ほかの人の数字を見ながら話して、自分の数字が小さそうなら交換（{POKER_SWAPS}回まで）。全員が「勝負」を押したら結果発表です。
      </p>
      {playing ? (
        ready ? (
          <p className="watch-note">勝負を選びました。みんなを待っています。</p>
        ) : (
          <>
            <button
              className="btn primary big huge"
              data-sound="none"
              onClick={() => {
                playTap();
                setNow(Date.now());
                setShowAt(Date.now() + 3000);
              }}
            >
              おでこに当てる（3秒後に数字が出ます）
            </button>
            <div className="hilo-buttons">
              <button className="btn big" disabled={swapsLeft <= 0} onClick={() => send({ type: "pokerSwap" })}>
                交換する（あと{swapsLeft}回）
              </button>
              <button className="btn big primary" onClick={() => send({ type: "pokerReady" })}>
                これで勝負
              </button>
            </div>
            {swaps > 0 && <p className="hint">{swaps}回交換しました。新しい数字はおでこに当てて見せよう。</p>}
          </>
        )
      ) : (
        <WatchProgress state={state} label="勝負！" done={p.ready} />
      )}
      <div className="card rules-card">
        <p>全員で勝負：一番大きい人の勝ち、一番小さい人の負け。</p>
      </div>
      <p className="hint">
        勝負を選んだ人 {p.ready.length}/{g.participants.length}
        {p.ready.length < g.participants.length &&
          `（まだ：${g.participants.filter((id) => !p.ready.includes(id)).map((id) => nameOf(state, id)).join("、")}）`}
      </p>
    </main>
  );
}

// ---------------- チキンレース ----------------

export function ChickenPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const c = g.chicken!;
  const playing = g.participants.includes(me);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 50);
    return () => clearInterval(t);
  }, []);
  const toStart = Math.max(0, c.startsAt - now);
  const myStop = c.stops[me];
  const stopped = myStop !== undefined;
  const toEnd = Math.max(0, c.startsAt + CHICKEN_END_MS - now);
  const value = chickenValue(CHICKEN_END_MS - toEnd);
  const lastBeep = useRef(0);
  // A tick that speeds up as the number climbs.
  useEffect(() => {
    if (toStart > 0 || toEnd === 0) return;
    const gap = Math.max(120, 600 - (now - c.startsAt) / 40);
    if (now - lastBeep.current >= gap) {
      lastBeep.current = now;
      playTap();
    }
  }, [now, toStart, toEnd, c.startsAt]);
  useTimeUp(Math.ceil(toEnd / 1000), true, send);

  return (
    <main className="page chicken">
      <button
        className={`mash-zone chicken-zone ${toStart === 0 && !stopped ? "go" : ""} ${stopped ? "stopped" : ""}`}
        data-sound="none"
        disabled={!playing || stopped || toStart > 0}
        onClick={() => {
          playSuccess();
          send({ type: "chickenStop" });
        }}
      >
        {toStart > 0 ? (
          <>
            <span className="mash-label">チキンレース</span>
            <span className="mash-big">{Math.ceil(toStart / 1000)}</span>
            <span className="mash-label">{c.range ? "今回の上限は、このどこか" : "数字が増えていきます。どこかに隠れた上限が…"}</span>
            {c.range && <span className="chicken-range">{c.range.join("〜")}</span>}
          </>
        ) : (
          <>
            {c.range && <span className="chicken-range">上限は {c.range.join("〜")} のどこか</span>}
            <span className="mash-label">{stopped ? `あなたは ${chickenValue(myStop)} でストップ` : playing ? "タップでストップ！" : "見学中"}</span>
            <span className="mash-big">{value}</span>
            <span className="mash-label">ほかの人が止めたかは分かりません</span>
          </>
        )}
      </button>
      <p className="hint">隠れた上限に一番近い数で止めた人の勝ち、一番遠い人の負け。上限を超えても、近ければセーフ。</p>
    </main>
  );
}

// ---------------- ぴったり合計 ----------------

export function PittariPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const p = g.pittari!;
  const team = p.config.mode === "team";
  const mine = p.groups.find((gr) => gr.members.includes(me));
  const [reporting, setReporting] = useState(false);
  const last = mine?.tries[mine.tries.length - 1];
  useEffect(() => {
    if (!mine?.revealed) return;
    if (mine.done) playSuccess();
    else playOut();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mine?.revealed, mine?.tries.length]);

  const groupView = (gr: NonNullable<typeof mine>) => {
    const decided = gr.decided ?? Object.keys(gr.picks);
    const allIn = gr.members.every((id) => decided.includes(id));
    const myPick = gr.picks[me];
    const lastTry = gr.tries[gr.tries.length - 1];
    return (
      <>
        <div className={`card hilo-card ${gr.revealed && !gr.done ? "bad" : ""} ${gr.done ? "good" : ""}`}>
          <span className="mash-label">
            {team ? `チーム${gr.team}・` : ""}
            {gr.revealed ? gr.tries.length : gr.tries.length + 1}回目
          </span>
          {gr.revealed && lastTry ? (
            <>
              <span className="mash-label">目標 {gr.target}</span>
              <span className="hilo-num">{lastTry.sum}</span>
              <span className="mash-label">{gr.done ? "ぴったり！" : lastTry.sum > gr.target ? `${lastTry.sum - gr.target}オーバー` : `${gr.target - lastTry.sum}たりない`}</span>
            </>
          ) : (
            <>
              <span className="mash-label">合計を</span>
              <span className="hilo-num">{gr.target}</span>
              <span className="mash-label">ぴったりにしよう！</span>
            </>
          )}
        </div>
        {gr.revealed ? (
          <>
            <div className="chips">
              {gr.members.map((id) => (
                <span key={id} className={`chip ${id === me ? "me" : ""}`}>
                  {nameOf(state, id)} <small className="note">{lastTry?.picks[id]}</small>
                </span>
              ))}
            </div>
            {gr.done ? (
              <p className="watch-note">{team ? "ぴったり！相手チームを待っています。" : "ぴったり！"}</p>
            ) : (
              <button className="btn primary big stay" onClick={() => send({ type: "pittariRetry" })}>
                もう一回
              </button>
            )}
          </>
        ) : (
          <>
            <div className="pittari-grid">
              {Array.from({ length: PITTARI_MAX_PICK }, (_, i) => i + 1).map((n) => (
                <button key={n} className={`btn big ${myPick === n ? "selected" : ""}`} onClick={() => send({ type: "pittariPick", value: n })}>
                  {n}
                </button>
              ))}
            </div>
            <p className="hint">
              選んだ人 {decided.length}/{gr.members.length}
              {!allIn && `（まだ：${gr.members.filter((id) => !decided.includes(id)).map((id) => nameOf(state, id)).join("、")}）`}
            </p>
            <button className={`btn primary big ${allIn ? "stay" : ""}`} disabled={!allIn} onClick={() => send({ type: "pittariReveal" })}>
              {allIn ? "結果を見る" : "全員が選ぶと押せます"}
            </button>
          </>
        )}
      </>
    );
  };

  return (
    <main className="page pittari">
      <h2 className="page-title">ぴったり合計</h2>
      <div className="card rules-card">
        <p>
          <b>話したら負け！</b> 相談・ヒントはなし。1〜{PITTARI_MAX_PICK}を1つこっそり選んで、合計がぴったりになるまで何回でも。
          {team ? "少ない回数でそろえたチームの勝ち。" : ""}
        </p>
      </div>
      {mine ? (
        groupView(mine)
      ) : (
        <>
          <WatchProgress state={state} label="選んだ" done={p.groups.flatMap((gr) => (gr.revealed ? gr.members : (gr.decided ?? [])))} />
          {p.groups.map((gr) => (
            <section key={gr.team ?? ""} className="card survey-summary">
              <h3 className="question-small">
                {gr.team ? `チーム${gr.team}：` : ""}目標 {gr.target}
                {gr.done ? "・ぴったり！" : ""}
              </h3>
              <p className="hint">{gr.tries.length ? `これまでの合計：${gr.tries.map((t) => t.sum).join(" → ")}` : "1回目を選んでいます"}</p>
            </section>
          ))}
        </>
      )}
      {team && (
        <p className="hint">
          {p.groups
            .filter((gr) => gr !== mine)
            .map((gr) => `チーム${gr.team}：${gr.done ? `${gr.tries.length}回でぴったり！` : `${gr.tries.length + (gr.revealed ? 0 : 1)}回目に挑戦中`}`)
            .join(" ")}
        </p>
      )}
      {p.talkers.length > 0 && <p className="summary">話した人：{p.talkers.map((id) => nameOf(state, id)).join("、")}（負け）</p>}
      {g.participants.includes(me) && (
        <button className="btn ghost" onClick={() => setReporting(!reporting)}>
          {reporting ? "閉じる" : "話した人がいる！"}
        </button>
      )}
      {reporting && (
        <div className="moods">
          {g.participants.map((id) => (
            <button key={id} className={`pill ${p.talkers.includes(id) ? "active" : ""}`} onClick={() => send({ type: "pittariTalk", target: id })}>
              {nameOf(state, id)}
            </button>
          ))}
        </div>
      )}
      {last && !mine?.revealed && <p className="hint">前回：合計{last.sum}</p>}
    </main>
  );
}

// ---------------- 笑ったら負け ----------------

export function WaraiPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const w = g.warai!;
  const reader = w.order[w.index];
  const isReader = reader === me;
  const line = w.lines[w.index];
  const isLast = w.index + 1 >= w.order.length;
  const playing = g.participants.includes(me);
  return (
    <main className="page warai">
      <p className="label">
        {w.index + 1}人目／全{w.order.length}人
      </p>
      <div className={`turn-banner ${isReader ? "mine" : ""}`}>{isReader ? "あなたが読む番！" : `${nameOf(state, reader)} さんが読みます`}</div>
      {isReader ? (
        <div className="card topic-card acting">
          <span className="sticker-title tilt">真顔で読み上げて！</span>
          <strong className="warai-line">{line}</strong>
        </div>
      ) : (
        <div className="card hilo-card">
          <span className="hilo-num small">笑ったら負け</span>
          <span className="mash-label">{nameOf(state, reader)} さんのセリフを聞いて、こらえよう</span>
        </div>
      )}
      <p className="label">笑った人をタップ（間違えたら −）</p>
      <div className="ng-list">
        {g.participants.map((id) => (
          <div key={id} className={`card ng-row ${(w.laughs[id] ?? 0) > 0 ? "out" : ""}`}>
            <span className="who">
              {nameOf(state, id)}
              {id === reader && <small className="note">（読む人）</small>}
            </span>
            <strong>{w.laughs[id] ?? 0}回</strong>
            <button className="btn small" disabled={!playing || (w.laughs[id] ?? 0) === 0} onClick={() => send({ type: "waraiLaugh", target: id, delta: -1 })}>
              −
            </button>
            <button className="btn small danger" disabled={!playing} data-sound="out" onClick={() => send({ type: "waraiLaugh", target: id, delta: 1 })}>
              笑った
            </button>
          </div>
        ))}
      </div>
      {playing ? (
        <button className="btn primary big stay" onClick={() => send({ type: "waraiNext" })}>
          {isLast ? "結果を見る" : "次の人が読む"}
        </button>
      ) : (
        <Watching />
      )}
      <p className="hint">一番たくさん笑った人の負け。一度も笑わなかった人の勝ち。読む人が笑ってもカウントします。</p>
    </main>
  );
}

// ---------------- ステルス数字 ----------------

export function StealthPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const st = g.stealth!;
  const playing = g.participants.includes(me);
  const mine = st.picks[me];
  const decided = st.decided ?? [];
  return (
    <main className="page stealth">
      <h2 className="page-title">ステルス数字</h2>
      <div className="card rules-card">
        <p>1〜{STEALTH_MAX_PICK}を1つこっそり選ぼう。<b>誰とも被らなかった中で一番大きい数</b>の人が勝ち。被った人は負け。</p>
      </div>
      {playing ? (
        <div className="pittari-grid">
          {Array.from({ length: STEALTH_MAX_PICK }, (_, i) => i + 1).map((n) => (
            <button key={n} className={`btn big ${mine === n ? "selected" : ""}`} onClick={() => send({ type: "stealthPick", value: n })}>
              {n}
            </button>
          ))}
        </div>
      ) : (
        <Watching />
      )}
      {mine !== undefined && <p className="hint">{mine}を選びました（全員が選ぶまで変えられます）。</p>}
      <p className="hint">
        選んだ人 {decided.length}/{g.participants.length}
        {decided.length < g.participants.length &&
          `（まだ：${g.participants.filter((id) => !decided.includes(id)).map((id) => nameOf(state, id)).join("、")}）`}
      </p>
    </main>
  );
}
