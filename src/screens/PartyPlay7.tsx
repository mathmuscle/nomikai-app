// Play and result screens for 5×5ビンゴ, ○×サバイバル, 目つぶりお絵かき, 罰ゲームすごろく and 爆弾解除.

import { useEffect, useRef, useState } from "react";
import type { RoomProps } from "./RoomScreen";
import { CloseEarly, nameOf } from "./common";
import { clock, Watching, WatchProgress } from "./PartyPlay";
import { useMsLeft } from "./PartyPlay3";
import { useDue } from "./PartyPlay6";
import DrawPad, { type DrawPadHandle } from "./DrawPad";
import Illust from "./Illust";
import { BINGO_EMPTY_MS, BINGO_SKIP_MS, bingoCurrent, bingoLines, bingoReach, canPressDefuse, DEFUSE_TRIES, defuseBlown, defuseBombOf, maruAlive, METSU_DRAW_MS, metsuCorrect, SUGO_GOAL, SUGO_SHORT_FROM, SUGO_SHORT_GOALS, sugoSquares, sugoTurn } from "../../shared/party7";
import { USUAL_MAX_PLAYERS, type DefuseBomb } from "../../shared/types";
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
  const marks = new Set(b.marks[me] ?? []);
  const called = new Set(b.order.slice(0, b.called));
  const toStart = useMsLeft(b.calledAt);
  // Only the first number waits for a countdown; later ones show at once.
  const shown = b.called > 1 || toStart === 0;
  const current = bingoCurrent(b);
  const waiting = b.waiting ?? 0;
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(t);
  }, []);
  const waited = now - b.calledAt;

  const lines = card ? bingoLines(card, marks) : 0;
  const reach = card ? bingoReach(card, marks) : false;
  const [flash, setFlash] = useState<"reach" | "bingo" | null>(null);

  // Nobody holds the number: move on by itself.
  useEffect(() => {
    if (!shown || waiting > 0) return;
    const t = window.setTimeout(() => send({ type: "bingoNext" }), BINGO_EMPTY_MS + Math.random() * 300);
    return () => window.clearTimeout(t);
  }, [shown, waiting, b.called, send]);

  useEffect(() => {
    if (!shown) return;
    speak(`${current}`);
    if (card?.includes(current)) playTap();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b.called, shown]);
  useEffect(() => {
    if (lines > 0) {
      setFlash("bingo");
      playCymbal();
      speak("ビンゴ！");
    }
  }, [lines > 0]);
  useEffect(() => {
    if (reach && lines === 0) {
      setFlash("reach");
      playSuccess();
      speak("リーチ！");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reach]);
  useEffect(() => {
    if (!flash) return;
    const t = window.setTimeout(() => setFlash(null), 2200);
    return () => window.clearTimeout(t);
  }, [flash]);

  const mustMark = card?.includes(current) && !marks.has(current);
  const done = Object.keys(b.bingoAt).sort((x, y) => b.bingoAt[x] - b.bingoAt[y]);
  return (
    <main className="page bingo">
      {flash && <div className={`bingo-flash ${flash}`}>{flash === "bingo" ? "ビンゴ！" : "リーチ！"}</div>}
      <div className="draw-head">
        <p className="label">{b.called}個目の数字</p>
        {lines > 0 ? <span className="mark win big-mark">ビンゴ！</span> : reach ? <span className="mark lose big-mark">リーチ！</span> : null}
      </div>
      <div className={`card bingo-call ${mustMark ? "mine" : ""}`}>
        <span className="mash-label">{shown ? (mustMark ? "あなたのカードにあります！" : "いまの数字") : "まもなく開始"}</span>
        <span className="hilo-num">{shown ? current : Math.ceil(toStart / 1000)}</span>
        {shown && <small className="hint">{waiting > 0 ? `あと${waiting}人が空けるのを待っています` : "持っている人はいません。次の数字へ…"}</small>}
      </div>
      {card ? (
        <div className="bingo-card">
          {card.map((n, i) => {
            const hit = n === 0 || marks.has(n);
            return (
              <button
                key={i}
                className={`bingo-cell ${n === 0 ? "free" : ""} ${hit ? "hit" : ""} ${n === current && shown && !hit ? "now" : ""}`}
                data-sound="none"
                disabled={hit || !shown}
                onClick={() => {
                  if (!called.has(n)) {
                    playOut();
                    return;
                  }
                  playTap();
                  send({ type: "bingoMark", index: i });
                }}
              >
                {n === 0 ? "FREE" : n}
              </button>
            );
          })}
        </div>
      ) : (
        <Watching />
      )}
      {(b.reaches?.length ?? 0) > 0 && <p className="summary">リーチ：{b.reaches!.map((id) => nameOf(state, id)).join("、")}</p>}
      {done.length > 0 && <p className="summary">ビンゴ：{done.map((id) => nameOf(state, id)).join("、")}</p>}
      <p className="hint">出た数字が自分のカードにあったらタップして空けよう。空けるべき人が全員空けたら次の数字が出ます。最下位が決まるまで続けます。</p>
      <p className="hint">これまで：{b.order.slice(0, b.called).slice(-12).join("・")}</p>
      {card && shown && waiting > 0 && waited >= BINGO_SKIP_MS && (
        <button className="btn" onClick={() => send({ type: "bingoNext" })}>
          待たずに次の数字へ
        </button>
      )}
      <CloseEarly state={state} me={me} ask="ビンゴを全員分終わりにしますか？" yes="終わる" onConfirm={() => send({ type: "closeRound" })}>
        ここで終わる
      </CloseEarly>
    </main>
  );
}

export function BingoResult({ state }: RoomProps) {
  const b = state.game!.bingo!;
  const r = state.game!.result!;
  const ids = [...state.game!.participants].sort((x, y) => (b.bingoAt[x] ?? 99) - (b.bingoAt[y] ?? 99));
  return (
    <ul className="ranking">
      {ids.map((id) => (
        <li key={id} className={`${r.winners.includes(id) ? "winner" : ""} ${r.losers.includes(id) ? "loser" : ""}`}>
          <span className="who">
            {nameOf(state, id)} <small className="note">{b.bingoAt[id] !== undefined ? `${b.bingoAt[id]}個目でビンゴ` : "ビンゴならず"}</small>
          </span>
          {r.winners.includes(id) && <span className="mark win">勝ち</span>}
          {r.losers.includes(id) && <span className="mark lose">負け</span>}
        </li>
      ))}
    </ul>
  );
}

// ---------------- ○×サバイバル ----------------

export function MaruPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const m = g.maru!;
  const item = m.items[m.index];
  const inGame = g.participants.includes(me);
  const alive = maruAlive(m, g.participants);
  const wentOut = g.participants.filter((id) => m.out[id] === m.index);
  // Those who faced this question, including anyone it has just knocked out.
  const facing = [...alive, ...wentOut];
  const canAnswer = alive.includes(me) && !m.revealed;
  // Too many names for one screen: count heads until enough people are out.
  const big = facing.length > USUAL_MAX_PLAYERS;
  const undecided = facing.filter((id) => m.answers[id] === undefined);
  const left = Math.ceil(useMsLeft(m.endsAt) / 1000);
  useDue(m.endsAt, send);
  useEffect(() => {
    if (!m.revealed || !facing.includes(me)) return;
    (m.answers[me] === item.a ? playSuccess : playOut)();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m.revealed, m.index]);

  const chip = (id: string) => (
    <span key={id} className={`chip maru-chip ${id === me ? "me" : ""} ${wentOut.includes(id) ? "gone" : ""}`}>
      {nameOf(state, id)}
    </span>
  );
  const side = (value: boolean) => {
    const mark = value ? "○" : "×";
    const picked = m.answers[me] === value;
    return (
      <div className={`maru-side ${m.revealed ? (item.a === value ? "right" : "wrong") : ""}`}>
        {canAnswer ? (
          <button className={`btn big maru-btn ${picked ? "selected" : ""}`} aria-pressed={picked} onClick={() => send({ type: "maruAnswer", value })}>
            {mark}
          </button>
        ) : (
          <span className="maru-mark">{mark}</span>
        )}
        {big ? (
          <span className="maru-count">
            <strong>{facing.filter((id) => m.answers[id] === value).length}</strong>人
          </span>
        ) : (
          <div className="chips">{facing.filter((id) => m.answers[id] === value).map(chip)}</div>
        )}
      </div>
    );
  };

  return (
    <main className="page maru">
      <div className="draw-head">
        <p className="label">
          {m.index + 1}問目・残り{alive.length}人
        </p>
        <span className={`timer ${!m.revealed && left <= 3 ? "hurry" : ""}`}>{m.revealed ? "-" : left}</span>
      </div>
      <div className="card topic-card">
        <span className="sticker-title tilt">○か×か？</span>
        <strong className="secret-word">{item.q}</strong>
      </div>
      <div className="maru-sides">
        {side(true)}
        {side(false)}
      </div>
      {undecided.length > 0 && (
        <div className="maru-undecided">
          <small className="note">
            {m.revealed ? "答えなし" : "まだ選んでいない人"}
            {big && `：${undecided.length}人`}
          </small>
          {!big && <div className="chips">{undecided.map(chip)}</div>}
        </div>
      )}
      {m.revealed ? (
        <div className={`card maru-answer ${item.a ? "yes" : "no"}`}>
          <span className="maru-mark">{item.a ? "○" : "×"}</span>
          <div>
            {big && facing.includes(me) && <strong>{wentOut.includes(me) ? "あなたは脱落…" : "あなたは勝ち残り！"}<br /></strong>}
            <strong>
              {wentOut.length > 0
                ? big
                  ? `${wentOut.length}人が脱落！残り${alive.length}人`
                  : `${wentOut.map((id) => nameOf(state, id)).join("、")} 脱落！`
                : alive.some((id) => m.answers[id] === item.a)
                  ? "全員正解！"
                  : "全員まちがい！今回は誰も脱落しません"}
            </strong>
            <p>{item.note}</p>
          </div>
        </div>
      ) : !inGame ? (
        <Watching />
      ) : canAnswer ? (
        <p className="summary">時間内なら何度でも選び直せます</p>
      ) : (
        <p className="watch-note">{m.out[me] + 1}問目で脱落しました。みんなの迷いっぷりを見守ろう。</p>
      )}
      <CloseEarly state={state} me={me} ask="○×サバイバルを全員分終わりにしますか？" yes="終わる" onConfirm={() => send({ type: "closeRound" })}>
        ここで終わって結果を見る
      </CloseEarly>
    </main>
  );
}

export function MaruResult(props: RoomProps) {
  const { state, me } = props;
  const m = state.game!.maru!;
  const faced = (i: number) => state.game!.participants.filter((id) => (m.out[id] ?? Infinity) >= i);
  return (
    <>
      {m.history.map((ans, i) => {
        const it = m.items[i];
        return (
          <section key={i} className="card maru-review">
            <div className="maru-review-head">
              <span className={`maru-mark small ${it.a ? "yes" : "no"}`}>{it.a ? "○" : "×"}</span>
              <div>
                <strong>
                  {i + 1}. {it.q}
                </strong>
                <small className="hint">{it.note}</small>
              </div>
            </div>
            {faced(i).length > USUAL_MAX_PLAYERS && (
              <p className="summary">
                {faced(i).length}人中 {faced(i).filter((id) => ans[id] === it.a).length}人が正解
              </p>
            )}
            <div className="chips">
              {(faced(i).length > USUAL_MAX_PLAYERS ? faced(i).filter((id) => id === me) : faced(i)).map((id) => {
                const a = ans[id];
                const ok = a === it.a;
                return (
                  <span key={id} className={`chip ${ok ? "ok" : "ng"} ${id === me ? "me" : ""}`}>
                    {nameOf(state, id)} <small className="note">{a === undefined ? "なし" : a ? "○" : "×"}{ok ? " 正解" : " 不正解"}</small>
                  </span>
                );
              })}
            </div>
          </section>
        );
      })}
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
    const drawing = playing && !sent && !done;
    return (
      // While drawing, the whole turn is pinned to one screen like in 絵しりとり: nobody can scroll with their eyes closed.
      <main className={`page metsu ${drawing ? "shiritori-turn" : ""}`}>
        <div className="draw-head">
          <h2 className="page-title">目つぶりお絵かき</h2>
          <span className={`timer ${left <= 5 ? "hurry" : ""}`}>{toDraw > 0 ? "--" : left}</span>
        </div>
        {!playing ? (
          <WatchProgress state={state} label="描けた" done={m.decided ?? []} />
        ) : !drawing ? (
          <p className="summary">
            描けた！みんなを待っています（{(m.decided ?? []).length} / {g.participants.length}人）
          </p>
        ) : (
          <>
            <div className={`card metsu-topic ${toDraw > 0 ? "" : "go"}`}>
              <Illust name={topic} />
              <div>
                <p>お題（あなたにだけ見えます）</p>
                <strong className="secret-word">{topic}</strong>
                <p className="metsu-cue">{toDraw > 0 ? `見本を覚えて！${Math.ceil(toDraw / 1000)}秒後に目を閉じて描きます` : "目を閉じて描こう！"}</p>
              </div>
            </div>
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
  const toGuess = others.filter((id) => m.images[id]);
  const blank = others.filter((id) => !m.images[id]);
  const unanswered = toGuess.filter((id) => !picks[id]).length;
  return (
    <main className="page metsu">
      <h2 className="page-title">何の絵？</h2>
      {!playing ? (
        <>
          <WatchProgress state={state} label="答えた" done={m.decided ?? []} />
          {toGuess.map((id) => (
            <section key={id} className="card metsu-guess">
              <span className="sticker-title tilt">{nameOf(state, id)} さんの絵</span>
              <img src={m.images[id]} alt={`${nameOf(state, id)}の絵`} />
            </section>
          ))}
        </>
      ) : done ? (
        <p className="summary">
          回答済み（{(m.decided ?? []).length} / {g.participants.length}人）
        </p>
      ) : (
        <>
          {toGuess.map((id) => (
            <section key={id} className="card metsu-guess">
              <span className="sticker-title tilt">{nameOf(state, id)} さんの絵</span>
              <img src={m.images[id]} alt={`${nameOf(state, id)}の絵`} />
              <div className="moods">
                {m.choices[id].map((t) => (
                  <button key={t} className={`pill ${picks[id] === t ? "active" : ""}`} onClick={() => setPicks((p) => ({ ...p, [id]: t }))}>
                    {t}
                  </button>
                ))}
              </div>
            </section>
          ))}
          {blank.length > 0 && <p className="hint">{blank.map((id) => nameOf(state, id)).join("、")} さんは描けなかったので0点です。</p>}
          <button className={`btn primary big ${unanswered === 0 ? "stay" : ""}`} disabled={unanswered > 0} onClick={() => send({ type: "metsuGuess", guesses: picks })}>
            {unanswered > 0 ? `あと${unanswered}枚の絵に答えてね` : toGuess.length > 0 ? "これで決定" : "結果を待つ"}
          </button>
        </>
      )}
      <CloseEarly state={state} me={me} ask="まだの人がいても、回答を締め切りますか？" yes="結果を見る" onConfirm={() => send({ type: "closeRound" })}>
        そろっていないけど結果を見る
      </CloseEarly>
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
      {/* The task takes the banner's place, so it is on the screen together with the board. */}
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
        <div className={`turn-banner ${mine ? "mine" : ""}`}>{mine ? "あなたの番！" : `${nameOf(state, turn)} さんの番`}</div>
      )}
      <div className="sugo-board">
        {sugoSquares(su).map((sq, i) => {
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
      {su.stage === "roll" && mine && (
        <button className="btn primary big huge stay" data-sound="none" onClick={() => send({ type: "sugoRoll" })}>
          サイコロを振る
        </button>
      )}
      {su.stage === "task" && !rolling && g.participants.includes(me) && (
        <button className="btn primary big stay" onClick={() => send({ type: "sugoDone" })}>
          できた！次の人へ
        </button>
      )}
      <p className="hint">止まったマスのお題をやろう。{su.order.length >= SUGO_SHORT_FROM ? `${SUGO_SHORT_GOALS}人がゴールしたら終わりで、一番後ろの人の負け。` : "最後までゴールできなかった人の負け。"}ゴール：{su.goals.map((id) => nameOf(state, id)).join("、") || "まだ"}</p>
    </main>
  );
}

// ---------------- 爆弾解除 ----------------

const DEFUSE_KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "clear", "0", "back"];
const DEFUSE_KEY_LABEL: Record<string, string> = { clear: "全部消す", back: "1つ消す" };

export function DefusePlay({ state, me, send }: RoomProps) {
  const d = state.game!.defuse!;
  const left = Math.ceil(useMsLeft(d.endsAt) / 1000);
  useDue(d.endsAt, send);
  const own = defuseBombOf(d, me);
  const others = d.bombs.filter((b) => b !== own);
  const misses = d.bombs.reduce((n, b) => n + b.guesses.length, 0);
  useEffect(() => {
    if (misses) playOut();
  }, [misses]);
  return (
    <main className="page defuse">
      <div className="draw-head">
        <h2 className="page-title">爆弾解除</h2>
        <span className={`timer wide ${left <= 30 ? "hurry" : ""}`}>{clock(left)}</span>
      </div>
      {own ? (
        <div className="card topic-card">
          <span className="sticker-title tilt">あなたのヒント（声に出して伝えよう）</span>
          {(own.hints[me] ?? []).map((h) => (
            <strong key={h} className="secret-word">
              {h}
            </strong>
          ))}
        </div>
      ) : (
        <Watching />
      )}
      {own && (
        <section className="card defuse-own">
          <DefuseCode state={state} bomb={own} mine />
          <div className="defuse-keys">
            {DEFUSE_KEYS.map((k) => (
              <button key={k} className={`btn ${DEFUSE_KEY_LABEL[k] ? "small" : ""}`} disabled={!canPressDefuse(own, k)} onClick={() => send({ type: "defuseKey", key: k })}>
                {DEFUSE_KEY_LABEL[k] ?? k}
              </button>
            ))}
          </div>
          <button className="btn primary big stay" disabled={own.draft.length < 4} onClick={() => send({ type: "defuseGuess", code: own.draft })}>
            このコードで解除（残り{DEFUSE_TRIES - own.guesses.length}回）
          </button>
          <DefuseMisses state={state} bomb={own} />
        </section>
      )}
      {others.map((b) => (
        <section key={b.team ?? ""} className="card defuse-other">
          <DefuseCode state={state} bomb={b} />
          <DefuseMisses state={state} bomb={b} />
        </section>
      ))}
      <p className="hint">
        解除コードは4けたで、同じ数字は使われていません。
        {own?.team ? "コードはチームごとに別々。先に解除したチームの勝ちです。" : ""}
      </p>
    </main>
  );
}

/** The number being typed, the same on every phone. */
function DefuseCode({ state, bomb: b, mine }: { state: RoomProps["state"]; bomb: DefuseBomb; mine?: boolean }) {
  return (
    <>
      <p className="defuse-head">
        {b.team && <span className={`team-dot team-${b.team}`}>{b.team}</span>}
        {b.team && <strong>{mine ? "あなたのチーム" : `チーム${b.team}`}</strong>}
        <span>{b.draft && b.draftBy ? `${nameOf(state, b.draftBy)} さんが入力中` : mine ? "番号は誰でも押せます" : "まだ入力なし"}</span>
        {!mine && <span className="defuse-left">残り{DEFUSE_TRIES - b.guesses.length}回</span>}
      </p>
      <div className="defuse-code" role="img" aria-label={`入力中の番号 ${b.draft || "なし"}`}>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={b.draft[i] ? "filled" : ""}>
            {b.draft[i] ?? ""}
          </span>
        ))}
      </div>
    </>
  );
}

function DefuseMisses({ state, bomb: b }: { state: RoomProps["state"]; bomb: DefuseBomb }) {
  if (!b.guesses.length) return null;
  return (
    <ul className="ranking">
      {b.guesses.map((x, i) => (
        <li key={i} className="loser">
          <span className="who">
            {x.code} <small className="note">{nameOf(state, x.id)}・位置まで合っている数字 {x.hit}個</small>
          </span>
          <span className="mark lose">ハズレ</span>
        </li>
      ))}
    </ul>
  );
}

export function DefuseResult({ state }: RoomProps) {
  const { bombs } = state.game!.defuse!;
  const solved = bombs.find((b) => b.solved);
  const blown = bombs.find(defuseBlown);
  const summary =
    bombs.length === 1
      ? solved
        ? "解除成功！全員の勝ち"
        : "ドカーン！解除失敗…全員の負け"
      : solved
        ? `チーム${solved.team}が先に解除！`
        : blown
          ? `ドカーン！チーム${blown.team}が3回間違えて爆発`
          : "ドカーン！どちらも解除できず、両チームの負け";
  return (
    <>
      <p className="summary">{summary}</p>
      {bombs.map((b) => (
        <div key={b.team ?? ""}>
          <p className="summary">
            {b.team && <span className={`team-dot team-${b.team}`}>{b.team}</span>} 解除コードは {b.code}
          </p>
          {Object.entries(b.hints).map(([id, hs]) => (
            <p key={id} className="hint">
              {nameOf(state, id)}：{hs.join("／")}
            </p>
          ))}
        </div>
      ))}
    </>
  );
}
