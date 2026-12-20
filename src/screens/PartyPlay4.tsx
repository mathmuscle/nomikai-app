// Play screens for ハイ＆ロー, くじ引き, ジャンケン大会, インディアンポーカー and チキンレース.

import { useEffect, useRef, useState } from "react";
import type { RoomProps } from "./RoomScreen";
import { nameOf } from "./common";
import { useSecondsLeft, Watching } from "./PartyPlay";
import { chickenValue, HANDS, HILO_MAX_ROUNDS } from "../../shared/party4";
import type { Hand, KujiCard } from "../../shared/types";
import { playCymbal, playOut, playSuccess, playTap } from "../sound";

export const HAND_LABEL: Record<Hand, string> = { rock: "グー", scissors: "チョキ", paper: "パー" };
export const KUJI_LABEL: Record<KujiCard, string> = { hit: "当たり", miss: "ハズレ", safe: "セーフ" };

/** Sends roundTimeUp a little after the timer hits 0, then every few seconds until the server moves on. */
function useTimeUp(left: number, active: boolean, send: RoomProps["send"]) {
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

export function HiloPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const h = g.hilo!;
  const left = useSecondsLeft(h.endsAt);
  const alive = h.alive.includes(me);
  const mine = h.guesses[me];
  const last = h.history[h.history.length - 1];
  useTimeUp(left, h.stage === "guess", send);

  useEffect(() => {
    if (h.stage !== "reveal" || !last) return;
    if (last.out.includes(me)) playOut();
    else if (g.participants.includes(me) && h.alive.includes(me)) playSuccess();
    else playCymbal();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [h.stage, h.round]);

  return (
    <main className="page hilo">
      <p className="label">
        第{h.round}ラウンド・残り{h.alive.length}人
      </p>
      {h.stage === "guess" ? (
        <>
          <div className="card hilo-card">
            <span className="mash-label">いまの数字</span>
            <span className="hilo-num">{h.current}</span>
            <span className="mash-label">次は上？下？（1〜13）</span>
          </div>
          {alive ? (
            <div className="hilo-buttons">
              <button className={`btn big ${mine === "high" ? "selected" : "primary"}`} onClick={() => send({ type: "hiloGuess", guess: "high" })}>
                ▲ 上（High）
              </button>
              <button className={`btn big ${mine === "low" ? "selected" : "mint"}`} onClick={() => send({ type: "hiloGuess", guess: "low" })}>
                ▼ 下（Low）
              </button>
            </div>
          ) : g.participants.includes(me) ? (
            <p className="watch-note">脱落しました。みんなを応援しよう。</p>
          ) : (
            <Watching />
          )}
          <p className="hint">
            残り{left}秒。{mine ? "選びました。みんなを待っています。" : alive ? "時間内に選ばないと脱落です。" : ""}
            {(h.waiting?.length ?? 0) > 0 && ` まだの人：${h.waiting!.map((id) => nameOf(state, id)).join("、")}`}
          </p>
        </>
      ) : (
        last && (
          <>
            <div className="card hilo-card">
              <span className="mash-label">
                {last.from} → <b>{last.to}</b>
              </span>
              <span className="hilo-num">{last.to === last.from ? "同じ！" : last.to > last.from ? "上！" : "下！"}</span>
              <span className="mash-label">
                {last.out.length === 0 ? "脱落者なし" : `脱落：${last.out.map((id) => nameOf(state, id)).join("、")}`}
              </span>
            </div>
            {last.out.includes(me) && <span className="mark lose">脱落…</span>}
            <button className="btn primary big" onClick={() => send({ type: "hiloNext" })}>
              {h.alive.length <= 1 || h.round >= HILO_MAX_ROUNDS ? "結果を見る" : "次のラウンドへ"}
            </button>
          </>
        )
      )}
      <div className="chips">
        {g.participants.map((id) => (
          <span key={id} className={`chip ${id === me ? "me" : ""} ${h.alive.includes(id) ? "" : "offline"}`}>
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
  const opened = k.opened.includes(me);
  const myCard = k.cards[me];
  useEffect(() => {
    if (!opened || !myCard) return;
    if (myCard === "hit") playSuccess();
    else if (myCard === "miss") playOut();
    else playTap();
  }, [opened, myCard]);

  return (
    <main className="page kuji">
      <h2 className="page-title">くじ引き</h2>
      <p className="hint">
        当たり{k.config.hits}枚・ハズレ{k.config.misses}枚・セーフ{g.participants.length - k.config.hits - k.config.misses}枚
      </p>
      {playing ? (
        opened && myCard ? (
          <div className={`card kuji-card open ${myCard}`}>
            <span className="mash-label">あなたは</span>
            <span className="hilo-num">{KUJI_LABEL[myCard]}</span>
          </div>
        ) : (
          <button className="card kuji-card closed" data-sound="none" onClick={() => send({ type: "kujiOpen" })}>
            <span className="hilo-num">？</span>
            <span className="mash-label">タップしてめくる</span>
          </button>
        )
      ) : (
        <Watching />
      )}
      <div className="ng-list">
        {g.participants.map((id) => {
          const c = k.cards[id];
          return (
            <div key={id} className={`card ng-row ${c === "hit" ? "won" : c === "miss" ? "out" : ""}`}>
              <span className="who">{nameOf(state, id)}</span>
              <span className="note">{c ? KUJI_LABEL[c] : "まだ"}</span>
            </div>
          );
        })}
      </div>
    </main>
  );
}

// ---------------- ジャンケン大会 ----------------

export function JankenPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const j = g.janken!;
  const left = useSecondsLeft(j.endsAt);
  const alive = j.alive.includes(me);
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
        <p className="summary">{j.alive.map((id) => nameOf(state, id)).join("・")} の勝負</p>
      )}
      {j.stage === "pick" ? (
        <>
          <div className="card hilo-card">
            <span className="mash-label">ジャンケン…</span>
            <span className="hilo-num">{left}</span>
            <span className="mash-label">{mine ? `あなたは${HAND_LABEL[mine]}` : "手を選んでね（時間切れはランダム）"}</span>
          </div>
          {alive ? (
            <div className="janken-hands">
              {HANDS.map((hd) => (
                <button key={hd} className={`btn big ${mine === hd ? "selected" : ""}`} onClick={() => send({ type: "jankenHand", hand: hd })}>
                  {HAND_LABEL[hd]}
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
          {(j.waiting?.length ?? 0) > 0 && <p className="hint">まだの人：{j.waiting!.map((id) => nameOf(state, id)).join("、")}</p>}
        </>
      ) : (
        last && (
          <>
            <div className="ng-list">
              {Object.entries(last.hands).map(([id, hd]) => (
                <div
                  key={id}
                  className={`card ng-row ${
                    rank ? (last.out.length === 0 ? "" : last.out.includes(id) ? "out" : "won") : last.out.includes(id) ? (j.config.rule === "win" ? "out" : "won") : ""
                  }`}
                >
                  <span className="who">{nameOf(state, id)}</span>
                  <strong>{HAND_LABEL[hd]}</strong>
                </div>
              ))}
            </div>
            <p className="summary">
              {last.out.length === 0
                ? "あいこ！もう一回"
                : rank
                  ? `${j.alive.filter((id) => !last.out.includes(id)).map((id) => nameOf(state, id)).join("、")} の勝ち！`
                  : `${last.out.map((id) => nameOf(state, id)).join("、")} が${j.config.rule === "win" ? "負けて抜けます" : "勝ち抜け"}`}
            </p>
            {rank && <RankGroups state={state} me={me} groups={j.groups ?? []} />}
            <button className="btn primary big" onClick={() => send({ type: "jankenNext" })}>
              {(rank ? !(j.groups ?? []).some((gr) => gr.length > 1) : j.alive.length <= 1) ? "結果を見る" : "次の勝負へ"}
            </button>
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
  const mine = p.choices[me];
  const decided = p.decided ?? [];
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
        自分の数字（1〜13）は自分だけ見えません。スマホをおでこに当てて、みんなに見せよう。ほかの人の数字を見ながら話して、勝負するか降りるか決めます。
      </p>
      {playing ? (
        <>
          <button className="btn primary big huge" data-sound="none" onClick={() => {
            playTap();
            setNow(Date.now());
            setShowAt(Date.now() + 3000);
          }}>
            おでこに当てる（3秒後に数字が出ます）
          </button>
          <div className="hilo-buttons">
            <button className={`btn big ${mine === "fight" ? "selected" : "primary"}`} onClick={() => send({ type: "pokerChoose", choice: "fight" })}>
              勝負する
            </button>
            <button className={`btn big ${mine === "fold" ? "selected" : ""}`} onClick={() => send({ type: "pokerChoose", choice: "fold" })}>
              降りる
            </button>
          </div>
          {mine && <p className="hint">「{mine === "fight" ? "勝負する" : "降りる"}」を選びました。全員が選ぶと結果が出ます（変更もできます）。</p>}
        </>
      ) : (
        <Watching />
      )}
      <div className="card rules-card">
        <p>2人以上が勝負：勝負した中で一番大きい人の勝ち、一番小さい人の負け。</p>
        <p>1人だけ勝負：その人の勝ち。降りた中で一番小さい人の負け。</p>
        <p>全員降りた：一番小さい人の負け。</p>
      </div>
      <p className="hint">
        選んだ人 {decided.length}/{g.participants.length}
        {decided.length < g.participants.length &&
          `（まだ：${g.participants.filter((id) => !decided.includes(id)).map((id) => nameOf(state, id)).join("、")}）`}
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
  const value = chickenValue(now - c.startsAt);
  const lastBeep = useRef(0);
  // A tick that speeds up as the number climbs.
  useEffect(() => {
    if (toStart > 0) return;
    const gap = Math.max(120, 600 - (now - c.startsAt) / 40);
    if (now - lastBeep.current >= gap) {
      lastBeep.current = now;
      playTap();
    }
  }, [now, toStart, c.startsAt]);
  useTimeUp(toStart > 0 ? 1 : 0, true, send);

  const stops = Object.entries(c.stops).sort((a, b) => b[1] - a[1]);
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
            <span className="mash-label">数字が増えていきます。どこかに隠れた上限が…</span>
          </>
        ) : (
          <>
            <span className="mash-label">{stopped ? `あなたは ${chickenValue(myStop)} でストップ` : playing ? "タップでストップ！" : "見学中"}</span>
            <span className="mash-big">{value}</span>
            <span className="mash-label">止まっていない人：{g.participants.length - stops.length}人</span>
          </>
        )}
      </button>
      {stops.length > 0 && (
        <div className="chips">
          {stops.map(([id, ms]) => (
            <span key={id} className={`chip ${id === me ? "me" : ""}`}>
              {nameOf(state, id)} <small className="note">{chickenValue(ms)}</small>
            </span>
          ))}
        </div>
      )}
      <p className="hint">一番大きい数で止めた人の勝ち。上限を超えた時点で止めていない人は全員アウト。</p>
    </main>
  );
}
