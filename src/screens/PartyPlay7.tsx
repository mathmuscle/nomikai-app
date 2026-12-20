// Play and result screens for 5×5ビンゴ, ○×サバイバル, 目つぶりお絵かき, 罰ゲームすごろく, 爆弾解除 and 一斉あっちむいてホイ.

import { useEffect, useRef, useState } from "react";
import type { RoomProps } from "./RoomScreen";
import { nameOf } from "./common";
import { clock, Watching } from "./PartyPlay";
import { Scoreboard, useMsLeft } from "./PartyPlay3";
import { useDue } from "./PartyPlay6";
import DrawPad, { type DrawPadHandle } from "./DrawPad";
import Illust from "./Illust";
import { bingoCalled, bingoLines, bingoReach, DEFUSE_TRIES, METSU_DRAW_MS, metsuCorrect, SUGO_GOAL, SUGO_SQUARES, sugoTurn } from "../../shared/party7";
import type { HoiDir } from "../../shared/types";
import { isMuted, playConfirm, playCymbal, playOut, playSuccess, playTap } from "../sound";

function speak(text: string) {
  if (isMuted() || typeof speechSynthesis === "undefined") return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "ja-JP";
  u.rate = 1.05;
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}

// ---------------- 5×5ビンゴ ----------------

export function BingoPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const b = g.bingo!;
  const card = b.cards[me];
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(t);
  }, []);
  const count = bingoCalled(b, now);
  const called = new Set(b.order.slice(0, count));
  const current = count > 0 ? b.order[count - 1] : null;
  useDue(b.startAt + b.endCount * b.intervalMs, send);

  const lines = card ? bingoLines(card, called) : 0;
  const reach = card ? bingoReach(card, called) : false;
  useEffect(() => {
    if (current === null) return;
    speak(`${current}`);
    if (card?.includes(current)) playTap();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);
  useEffect(() => {
    if (lines > 0) playCymbal();
  }, [lines]);

  return (
    <main className="page bingo">
      <div className="draw-head">
        <p className="label">{count} / {b.order.length} 個目</p>
        {lines > 0 ? <span className="mark win big-mark">ビンゴ！</span> : reach ? <span className="mark lose big-mark">リーチ！</span> : null}
      </div>
      <div className="card bingo-call">
        <span className="mash-label">{current === null ? "まもなく開始" : "いまの数字"}</span>
        <span className="hilo-num">{current ?? "-"}</span>
      </div>
      {card ? (
        <div className="bingo-card">
          {card.map((n, i) => (
            <div key={i} className={`bingo-cell ${n === 0 || called.has(n) ? "hit" : ""} ${n === current ? "now" : ""}`}>
              {n === 0 ? "FREE" : n}
            </div>
          ))}
        </div>
      ) : (
        <Watching />
      )}
      <p className="hint">数字は自動で読み上げて、カードにも自動で穴が開きます。最後までビンゴできなかった人の負け。</p>
      <p className="hint">これまで：{b.order.slice(0, count).slice(-12).join("・")}</p>
    </main>
  );
}

export function BingoResult({ state }: RoomProps) {
  const b = state.game!.bingo!;
  const r = state.game!.result!;
  const ids = [...state.game!.participants].sort((x, y) => (b.bingoAt[x] ?? 99) - (b.bingoAt[y] ?? 99));
  return (
    <ul className="ranking">
      {ids.map((id) => {
        const done = (b.bingoAt[id] ?? 99) <= b.endCount;
        return (
          <li key={id} className={`${r.winners.includes(id) ? "winner" : ""} ${r.losers.includes(id) ? "loser" : ""}`}>
            <span className="who">
              {nameOf(state, id)} <small className="note">{done ? `${b.bingoAt[id]}個目でビンゴ` : "ビンゴならず"}</small>
            </span>
            {r.winners.includes(id) && <span className="mark win">勝ち</span>}
            {r.losers.includes(id) && <span className="mark lose">負け</span>}
          </li>
        );
      })}
    </ul>
  );
}

// ---------------- ○×サバイバル ----------------

export function MaruPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const m = g.maru!;
  const item = m.items[m.index];
  const playing = g.participants.includes(me);
  const mine = m.answers[me];
  const left = Math.ceil(useMsLeft(m.endsAt) / 1000);
  useDue(m.revealed ? 0 : m.endsAt, send);
  useEffect(() => {
    if (!m.revealed || !playing) return;
    (m.answers[me] === item.a ? playSuccess : playOut)();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m.revealed, m.index]);
  const safe = g.participants.filter((id) => (m.miss[id] ?? 0) === 0).length;

  return (
    <main className="page maru">
      <div className="draw-head">
        <p className="label">
          {m.index + 1}問目・まだ1回も間違えていない人 {safe}人
        </p>
        <span className={`timer ${left <= 3 ? "hurry" : ""}`}>{m.revealed ? "-" : left}</span>
      </div>
      <div className="card topic-card">
        <span className="sticker-title tilt">○か×か？</span>
        <strong className="secret-word">{item.q}</strong>
      </div>
      {m.revealed ? (
        <>
          <div className={`card maru-answer ${item.a ? "yes" : "no"}`}>
            <span className="maru-mark">{item.a ? "○" : "×"}</span>
            <span>{item.note}</span>
          </div>
          <ul className="ranking">
            {g.participants.map((id) => {
              const right = m.answers[id] === item.a;
              return (
                <li key={id} className={`${right ? "winner" : "loser"} ${id === me ? "me" : ""}`}>
                  <span className="who">
                    {nameOf(state, id)} <small className="note">{m.answers[id] === undefined ? "答えなし" : m.answers[id] ? "○" : "×"}</small>
                  </span>
                  <span className={`mark ${right ? "win" : "lose"}`}>間違い{m.miss[id] ?? 0}回</span>
                </li>
              );
            })}
          </ul>
          <button className="btn primary big" onClick={() => send({ type: "maruNext" })}>
            {safe === 0 || m.index + 1 >= m.items.length ? "結果を見る" : "次の問題"}
          </button>
        </>
      ) : !playing ? (
        <Watching />
      ) : (
        <>
          <div className="maru-buttons">
            <button className={`btn big maru-btn ${mine === true ? "selected" : ""}`} onClick={() => send({ type: "maruAnswer", value: true })}>
              ○
            </button>
            <button className={`btn big maru-btn ${mine === false ? "selected" : ""}`} onClick={() => send({ type: "maruAnswer", value: false })}>
              ×
            </button>
          </div>
          <p className="summary">
            回答 {(m.decided ?? []).length} / {g.participants.length}人{mine !== undefined ? "（変更できます）" : ""}
          </p>
        </>
      )}
      <p className="hint">間違えても脱落しません。全員が1回は間違えるまで（最大15問）続けて、間違いが一番少ない人の勝ち、一番多い人の負け。</p>
    </main>
  );
}

export function MaruResult(props: RoomProps) {
  return (
    <>
      <p className="summary">間違えた数</p>
      <Scoreboard state={props.state} me={props.me} scores={props.state.game!.maru!.miss} unit="問" />
    </>
  );
}

// ---------------- 目つぶりお絵かき ----------------

export function MetsuPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const m = g.metsu!;
  const playing = g.participants.includes(me);
  const pad = useRef<DrawPadHandle>(null);
  const drawStart = m.endsAt - METSU_DRAW_MS;
  const toDraw = useMsLeft(drawStart);
  const left = Math.ceil(useMsLeft(m.endsAt) / 1000);
  const [sent, setSent] = useState(false);
  const [picks, setPicks] = useState<Record<string, string>>({});
  const done = (m.decided ?? []).includes(me);
  useDue(m.stage === "draw" ? m.endsAt : 0, send);

  // Send whatever is drawn when time runs out.
  useEffect(() => {
    if (m.stage !== "draw" || sent || !playing) return;
    const t = window.setTimeout(() => {
      setSent(true);
      send({ type: "metsuImage", image: pad.current?.getImage() ?? "" });
    }, Math.max(0, m.endsAt - Date.now() - 400));
    return () => window.clearTimeout(t);
  }, [m.stage, m.endsAt, sent, playing, send]);

  if (m.stage === "draw") {
    const topic = m.topic[me];
    return (
      <main className="page metsu">
        <div className="draw-head">
          <h2 className="page-title">目つぶりお絵かき</h2>
          <span className={`timer ${left <= 5 ? "hurry" : ""}`}>{toDraw > 0 ? "--" : left}</span>
        </div>
        {!playing ? (
          <Watching />
        ) : sent || done ? (
          <p className="summary">
            描けた！みんなを待っています（{(m.decided ?? []).length} / {g.participants.length}人）
          </p>
        ) : (
          <>
            <div className="card metsu-topic">
              <Illust name={topic} />
              <div>
                <span className="sticker-title tilt">お題（あなたにだけ見えます）</span>
                <strong className="secret-word">{topic}</strong>
              </div>
            </div>
            <p className={`turn-banner ${toDraw > 0 ? "" : "mine"}`}>{toDraw > 0 ? `見本を覚えて！${Math.ceil(toDraw / 1000)}秒後に目を閉じて描きます` : "目を閉じて描こう！"}</p>
            <DrawPad ref={pad} />
            <button
              className="btn primary big"
              onClick={() => {
                setSent(true);
                send({ type: "metsuImage", image: pad.current?.getImage() ?? "" });
              }}
            >
              描けた
            </button>
          </>
        )}
      </main>
    );
  }

  const others = g.participants.filter((id) => id !== me);
  return (
    <main className="page metsu">
      <h2 className="page-title">何の絵？</h2>
      {!playing ? (
        <Watching />
      ) : done ? (
        <p className="summary">
          回答済み（{(m.decided ?? []).length} / {g.participants.length}人）
        </p>
      ) : (
        <>
          {others.map((id) => (
            <section key={id} className="card metsu-guess">
              <span className="sticker-title tilt">{nameOf(state, id)} さんの絵</span>
              {m.images[id] ? <img src={m.images[id]} alt={`${nameOf(state, id)}の絵`} /> : <p className="hint">描けませんでした</p>}
              <div className="moods">
                {m.choices[id].map((t) => (
                  <button key={t} className={`pill ${picks[id] === t ? "active" : ""}`} onClick={() => setPicks((p) => ({ ...p, [id]: t }))}>
                    {t}
                  </button>
                ))}
              </div>
            </section>
          ))}
          <button className="btn primary big" disabled={others.some((id) => !picks[id])} onClick={() => send({ type: "metsuGuess", guesses: picks })}>
            {others.some((id) => !picks[id]) ? "全員の絵に答えてね" : "これで決定"}
          </button>
        </>
      )}
      <button className="btn ghost" onClick={() => send({ type: "closeRound" })}>
        そろっていないけど結果を見る
      </button>
    </main>
  );
}

export function MetsuResult(props: RoomProps) {
  const { state, me } = props;
  const m = state.game!.metsu!;
  const r = state.game!.result!;
  const correct = metsuCorrect(m, state.game!.participants);
  return (
    <>
      {state.game!.participants.map((id) => (
        <section key={id} className={`card metsu-guess ${r.losers.includes(id) ? "lost" : ""}`}>
          <span className="sticker-title tilt">
            {nameOf(state, id)}{id === me ? "（自分）" : ""}：{m.topic[id]}・{correct[id]}人正解
          </span>
          <div className="metsu-compare">
            <Illust name={m.topic[id]} />
            {m.images[id] ? <img src={m.images[id]} alt={`${nameOf(state, id)}の絵`} /> : <p className="hint">描けませんでした</p>}
          </div>
        </section>
      ))}
    </>
  );
}

// ---------------- 罰ゲームすごろく ----------------

export function SugoPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const su = g.sugo!;
  const turn = sugoTurn(su);
  const mine = turn === me;
  const [rolling, setRolling] = useState(false);
  const [face, setFace] = useState(1);
  const lastKey = su.last ? `${su.turn}-${su.last.die}-${su.last.id}` : "";
  useEffect(() => {
    if (!su.last) return;
    setRolling(true);
    const t = window.setInterval(() => setFace(1 + Math.floor(Math.random() * 6)), 70);
    const stop = window.setTimeout(() => {
      window.clearInterval(t);
      setFace(su.last!.die);
      setRolling(false);
      playConfirm();
    }, 700);
    return () => {
      window.clearInterval(t);
      window.clearTimeout(stop);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastKey]);

  return (
    <main className="page sugo">
      <div className={`turn-banner ${mine ? "mine" : ""}`}>{mine ? "あなたの番！" : `${nameOf(state, turn)} さんの番`}</div>
      <div className="sugo-board">
        {SUGO_SQUARES.map((sq, i) => {
          const here = g.participants.filter((id) => su.pos[id] === i);
          return (
            <div key={i} className={`sugo-sq ${i === 0 ? "start" : i === SUGO_GOAL ? "goal" : ""} ${su.last && su.pos[su.last.id] === i && su.stage === "task" ? "now" : ""}`}>
              <span className="sq-no">{i === 0 ? "S" : i === SUGO_GOAL ? "G" : i}</span>
              <span className="sq-text">{sq}</span>
              {here.length > 0 && <span className="sq-who">{here.map((id) => nameOf(state, id)).join("・")}</span>}
            </div>
          );
        })}
      </div>
      {su.stage === "task" && su.last ? (
        <div className="card topic-card acting">
          <span className="sticker-title tilt">
            {nameOf(state, su.last.id)} さん　サイコロ {rolling ? face : su.last.die}
          </span>
          {!rolling && (
            <strong className="secret-word">
              {su.last.square}
              {su.last.moved !== null ? `（${su.last.moved === SUGO_GOAL ? "ゴール" : `${su.last.moved}マス目`}へ）` : ""}
            </strong>
          )}
        </div>
      ) : (
        mine && (
          <button className="btn primary big huge" data-sound="none" onClick={() => send({ type: "sugoRoll" })}>
            サイコロを振る
          </button>
        )
      )}
      {su.stage === "task" && !rolling && (
        <button className="btn primary big" onClick={() => send({ type: "sugoDone" })}>
          できた！次の人へ
        </button>
      )}
      <p className="hint">止まったマスのお題をやろう。最後までゴールできなかった人の負け。ゴール：{su.goals.map((id) => nameOf(state, id)).join("、") || "まだ"}</p>
    </main>
  );
}

// ---------------- 爆弾解除 ----------------

export function DefusePlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const d = g.defuse!;
  const left = Math.ceil(useMsLeft(d.endsAt) / 1000);
  const [code, setCode] = useState("");
  useDue(d.endsAt, send);
  const tries = DEFUSE_TRIES - d.guesses.length;
  useEffect(() => {
    if (d.guesses.length) playOut();
  }, [d.guesses.length]);
  return (
    <main className="page defuse">
      <div className="draw-head">
        <h2 className="page-title">爆弾解除</h2>
        <span className={`timer wide ${left <= 30 ? "hurry" : ""}`}>{clock(left)}</span>
      </div>
      <div className="card topic-card">
        <span className="sticker-title tilt">あなたのヒント（声に出して伝えよう）</span>
        {(d.hints[me] ?? []).map((h) => (
          <strong key={h} className="secret-word">
            {h}
          </strong>
        ))}
        {!d.hints[me] && <Watching />}
      </div>
      <p className="hint">解除コードは4けたで、同じ数字は使われていません。ヒントを口で伝え合って、みんなで当てよう。チャンスは{DEFUSE_TRIES}回。</p>
      <form
        className="guess-form card"
        onSubmit={(e) => {
          e.preventDefault();
          if (/^\d{4}$/.test(code)) {
            send({ type: "defuseGuess", code });
            setCode("");
          }
        }}
      >
        <input className="code-input" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="0000" />
        <button className="btn primary big" type="submit" disabled={!/^\d{4}$/.test(code)}>
          このコードで解除（残り{tries}回）
        </button>
      </form>
      {d.guesses.length > 0 && (
        <ul className="ranking">
          {d.guesses.map((x, i) => (
            <li key={i} className="loser">
              <span className="who">
                {x.code} <small className="note">{nameOf(state, x.id)}・位置まで合っている数字 {x.hit}個</small>
              </span>
              <span className="mark lose">ハズレ</span>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

export function DefuseResult({ state }: RoomProps) {
  const d = state.game!.defuse!;
  return (
    <>
      <p className="summary">{d.solved ? "解除成功！全員の勝ち" : "ドカーン！解除失敗…全員の負け"}</p>
      <p className="summary">解除コードは {d.code}</p>
      {Object.entries(d.hints).map(([id, hs]) => (
        <p key={id} className="hint">
          {nameOf(state, id)}：{hs.join("／")}
        </p>
      ))}
    </>
  );
}

// ---------------- 一斉あっちむいてホイ ----------------

const ARROW: Record<HoiDir, string> = { up: "↑", down: "↓", left: "←", right: "→" };
const DIR_LABEL: Record<HoiDir, string> = { up: "上", down: "下", left: "左", right: "右" };

export function HoiPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const h = g.hoi!;
  const playing = g.participants.includes(me);
  const toShow = useMsLeft(h.showAt);
  const shown = toShow === 0;
  const mine = h.answers[me];
  const start = useRef<{ x: number; y: number } | null>(null);
  useDue(h.revealed ? h.nextAt : h.endsAt, send);
  useEffect(() => {
    if (shown && !h.revealed) playCymbal();
  }, [shown, h.revealed]);
  useEffect(() => {
    if (!h.revealed || !playing) return;
    const a = h.answers[me];
    (a && a.dir !== h.dir ? playSuccess : playOut)();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [h.revealed, h.index]);

  const answer = (dir: HoiDir) => {
    if (!shown || mine || h.revealed) return;
    send({ type: "hoiAnswer", dir });
  };
  const onUp = (e: React.PointerEvent) => {
    const s = start.current;
    start.current = null;
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 30) return;
    answer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
  };

  return (
    <main className="page hoi">
      <p className="label">
        {h.index + 1} / {h.config.rounds} 回目
      </p>
      <div
        className={`card hoi-pad ${shown && !h.revealed ? "go" : ""}`}
        onPointerDown={(e) => (start.current = { x: e.clientX, y: e.clientY })}
        onPointerUp={onUp}
      >
        {!shown ? (
          <span className="pad-big">あっちむいて…</span>
        ) : (
          <>
            <span className="hoi-arrow">{ARROW[h.dir]}</span>
            <span className="pad-big">ホイ！</span>
          </>
        )}
      </div>
      {playing && !h.revealed && (
        <div className="hoi-cross">
          {(["up", "left", "right", "down"] as HoiDir[]).map((dirName) => (
            <button key={dirName} className={`btn big hoi-${dirName} ${mine?.dir === dirName ? "selected" : ""}`} data-sound="none" disabled={!shown || !!mine} onClick={() => answer(dirName)}>
              {ARROW[dirName]}
            </button>
          ))}
        </div>
      )}
      {h.revealed && (
        <ul className="ranking">
          {g.participants.map((id) => {
            const a = h.answers[id];
            const ok = !!a && a.dir !== h.dir;
            return (
              <li key={id} className={`${ok ? "winner" : "loser"} ${id === me ? "me" : ""}`}>
                <span className="who">
                  {nameOf(state, id)} <small className="note">{a ? `${DIR_LABEL[a.dir]}・${(a.ms / 1000).toFixed(2)}秒` : "間に合わず"}</small>
                </span>
                <span className={`mark ${ok ? "win" : "lose"}`}>{ok ? "セーフ" : "アウト"}</span>
              </li>
            );
          })}
        </ul>
      )}
      {!playing && <Watching />}
      <p className="hint">「ホイ！」で出た矢印と違う方向へ、すばやくスワイプ（またはボタン）。同じ方向か、間に合わなかったらアウト。</p>
      <Scoreboard state={state} me={me} scores={h.fails} unit="アウト" />
    </main>
  );
}

export function HoiResult(props: RoomProps) {
  return (
    <>
      <p className="summary">アウトの数</p>
      <Scoreboard state={props.state} me={props.me} scores={props.state.game!.hoi!.fails} unit="回" />
    </>
  );
}
