// Play screens for 以心伝心, 連打バトル, ウソつき自己紹介, お絵かき伝言ゲーム,
// 山手線ゲーム, 指スマ and ルーレット指名.

import { serverNow } from "../clock";
import { useEffect, useRef, useState } from "react";
import type { RoomProps } from "./RoomScreen";
import { CloseEarly, nameOf, SkipButton } from "./common";
import { clock, useSecondsLeft, Watching, WatchProgress } from "./PartyPlay";
import { PenaltyActions, PenaltyTimer } from "./Penalties";
import DrawPad, { type DrawPadHandle } from "./DrawPad";
import { ANSWER_MAX, ROULETTE_PURPOSES, STATEMENT_MAX, TEL_GUESS_SECONDS, telCurrent, telKind } from "../../shared/party3";
import type { RoomState } from "../../shared/types";
import { YUBI_STEPS } from "../rules";
import { playCymbal, playDrumroll, playSuccess, playTap } from "../sound";

/** Milliseconds left until `at`, updated often (for short countdowns). */
export function useMsLeft(at: number): number {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const t = setInterval(() => setNow(serverNow()), 50);
    return () => clearInterval(t);
  }, []);
  return Math.max(0, at - now);
}

export function Scoreboard({ state, me, scores, unit = "点" }: { state: RoomState; me: string; scores: Record<string, number>; unit?: string }) {
  const rows = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  return (
    <div className="chips">
      {rows.map(([id, n]) => (
        <span key={id} className={`chip ${id === me ? "me" : ""}`}>
          {nameOf(state, id)} <small className="note">
            {n}
            {unit}
          </small>
        </span>
      ))}
    </div>
  );
}

// ---------------- 以心伝心 ----------------

/** Groups players by answer, biggest group first. */
export function groupAnswers(answers: Record<string, string>): [string, string[]][] {
  const groups = new Map<string, string[]>();
  for (const [id, a] of Object.entries(answers)) if (a) groups.set(a, [...(groups.get(a) ?? []), id]);
  return [...groups].sort((a, b) => b[1].length - a[1].length);
}

export function MatchPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const m = g.match!;
  const playing = g.participants.includes(me);
  const [text, setText] = useState("");
  const mine = m.answers[me];
  const editors = (m.editing ?? []).filter((id) => state.players.find((p) => p.id === id)?.connected);
  const editing = (m.editing ?? []).includes(me);
  const answered = Object.keys(m.answers).filter((id) => !editors.includes(id)).length;
  const isLast = m.index + 1 >= m.topics.length;
  const last = m.history[m.history.length - 1];

  useEffect(() => setText(""), [m.index]);
  useEffect(() => {
    if (!m.revealed || !mine) return;
    const same = Object.values(last?.answers ?? {}).filter((a) => a === mine).length;
    if (same > 1) playSuccess();
    else playCymbal();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m.revealed, m.index]);

  return (
    <main className="page match">
      <p className="label">
        第{m.index + 1}問／全{m.topics.length}問
      </p>
      <h2 className="question card">{m.topics[m.index]}</h2>
      {!m.revealed ? (
        <>
          {playing && mine && !editing ? (
            <div className="card guess-form">
              <p>あなたの答え</p>
              <p className="match-mine">{mine}</p>
              <button
                className="btn"
                onClick={() => {
                  setText(mine);
                  send({ type: "matchEdit", on: true });
                }}
              >
                答えを直す
              </button>
            </div>
          ) : playing ? (
            // Only the button sends: the keyboard's Enter (often tapped to confirm kana) just closes the keyboard.
            <form
              className="card guess-form"
              onSubmit={(e) => {
                e.preventDefault();
                (document.activeElement as HTMLElement | null)?.blur();
              }}
            >
              <p>みんなと同じ答えを目指そう。答えは発表まで秘密です。</p>
              <p><strong>ひらがなで答えてください。</strong></p>
              <input value={text} onChange={(e) => setText(e.target.value)} maxLength={ANSWER_MAX * 2} placeholder="ひらがなで入力" />
              <button className="btn primary big" type="button" disabled={!text.trim()} onClick={() => send({ type: "matchAnswer", text })}>
                {editing ? "この答えに直す" : "これで答える"}
              </button>
              {editing && (
                <button className="btn ghost" type="button" onClick={() => send({ type: "matchEdit", on: false })}>
                  直さず「{mine}」のままにする
                </button>
              )}
            </form>
          ) : (
            <WatchProgress state={state} label="答えた" done={Object.keys(m.answers).filter((id) => !editors.includes(id))} />
          )}
          <p className="summary">
            回答 {answered}/{g.participants.length}人
          </p>
          {editors.length > 0 ? (
            <p className="hint">{editors.map((id) => nameOf(state, id)).join("、")}が書き直し中。終わるまで締め切れません。</p>
          ) : (
            <CloseEarly key={m.index} state={state} me={me} ask="まだの人がいても、回答を締め切りますか？" yes="締め切る" onConfirm={() => send({ type: "matchNext" })}>
              締め切って答えを見る
            </CloseEarly>
          )}
        </>
      ) : (
        <>
          <div className="answer-groups">
            {groupAnswers(last.answers).map(([answer, ids]) => (
              <div key={answer} className={`card answer-group ${ids.length > 1 ? "hit" : ""}`}>
                <strong>{answer}</strong>
                <span>{ids.map((id) => nameOf(state, id)).join("、")}</span>
                {ids.length > 1 && <span className="mark win">+{ids.length - 1}点</span>}
              </div>
            ))}
          </div>
          <Scoreboard state={state} me={me} scores={m.scores} />
          {playing && (
            <button className="btn primary big stay" onClick={() => send({ type: "matchNext" })}>
              {isLast ? "結果を見る" : "次のお題へ"}
            </button>
          )}
        </>
      )}
    </main>
  );
}

// ---------------- 連打バトル ----------------

export function MashPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const m = g.mash!;
  const playing = g.participants.includes(me);
  const toStart = useMsLeft(m.startsAt);
  const toEnd = useMsLeft(m.endsAt);
  const [count, setCount] = useState(0);
  const countRef = useRef(0);
  const sent = useRef(false);
  const submitted = m.counts[me] !== undefined;
  const running = toStart === 0 && toEnd > 0;

  useEffect(() => {
    if (playing && toEnd === 0 && !sent.current && !submitted) {
      sent.current = true;
      send({ type: "mashSubmit", count: countRef.current });
    }
  }, [toEnd, playing, submitted, send]);

  const tap = (e: React.PointerEvent) => {
    e.preventDefault();
    if (!running || !playing) return;
    countRef.current++;
    setCount(countRef.current);
  };

  const done = Object.keys(m.counts).length;
  return (
    <main className="page mash">
      <div className={`mash-zone ${running ? "go" : ""}`} onPointerDown={tap} onContextMenu={(e) => e.preventDefault()}>
        {toStart > 0 ? (
          <>
            <span className="mash-label">連打の準備！</span>
            <span className="mash-big">{Math.ceil(toStart / 1000)}</span>
          </>
        ) : toEnd > 0 ? (
          <>
            <span className="mash-label">連打！ 残り{Math.ceil(toEnd / 1000)}秒</span>
            <span className="mash-big">{playing ? count : "見学中"}</span>
          </>
        ) : (
          <>
            <span className="mash-label">終了！</span>
            <span className="mash-big">{playing ? count : ""}</span>
            <span className="mash-label">
              集計中 {done}/{g.participants.length}人
            </span>
          </>
        )}
      </div>
      {/* Always takes up its space, so nothing moves when it appears. */}
      <button className="btn ghost" style={{ visibility: toEnd === 0 ? "visible" : "hidden" }} onClick={() => send({ type: "closeRound" })}>
        集計を締め切る
      </button>
    </main>
  );
}

// ---------------- ウソつき自己紹介 ----------------

export function LiarPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const l = g.liar!;
  const playing = g.participants.includes(me);

  if (l.stage === "write") {
    const written = Object.values(l.entries).filter(Boolean).length;
    return (
      <main className="page liar">
        <h2 className="page-title">自分の話を3つ</h2>
        {playing && !l.entries[me] ? <LiarForm send={send} /> : playing ? <p className="card">書けました。みんなを待っています。</p> : <Watching />}
        <p className="summary">
          書けた人 {written}/{g.participants.length}人
        </p>
        <CloseEarly state={state} me={me} ask="まだの人がいても、書けた人だけで始めますか？" yes="始める" onConfirm={() => send({ type: "closeRound" })}>
          書けた人だけで始める
        </CloseEarly>
      </main>
    );
  }

  const speaker = l.order[l.index];
  const entry = l.entries[speaker]!;
  const isSpeaker = speaker === me;
  const myVote = l.votes[me];
  const voters = g.participants.filter((id) => id !== speaker);
  const voted = Object.keys(l.votes).length;
  const revealed = l.stage === "reveal";
  const isLast = l.index + 1 >= l.order.length;
  const countFor = (i: number) => Object.values(l.votes).filter((v) => v === i).length;

  return (
    <main className="page liar">
      <p className="label">
        {l.index + 1}/{l.order.length}人目
      </p>
      <h2 className="page-title">{isSpeaker ? "あなたの番！" : `${nameOf(state, speaker)} さんの話`}</h2>
      <p className="hint">{revealed ? "ウソはこれでした！" : isSpeaker ? "3つの話を読み上げよう。みんながウソを探しています。" : "ウソだと思う話を1つ選ぼう"}</p>
      <div className="vote-list">
        {entry.statements.map((t, i) => {
          const isLie = revealed && i === entry.lie;
          return (
            <button
              key={i}
              className={`btn big statement ${myVote === i ? "selected" : ""} ${isLie ? "right" : ""} ${isSpeaker && !revealed && i === entry.lie ? "my-lie" : ""}`}
              disabled={revealed || isSpeaker || !playing}
              onClick={() => send({ type: "liarVote", choice: i })}
            >
              <span>{t}</span>
              {revealed && <small>{countFor(i)}票</small>}
              {isLie && <span className="mark lose">ウソ</span>}
            </button>
          );
        })}
      </div>
      {!revealed ? (
        <>
          <p className="summary">
            投票 {voted}/{voters.length}人
          </p>
          <CloseEarly key={l.index} state={state} me={me} ask="まだの人がいても、投票を締め切りますか？" yes="締め切る" onConfirm={() => send({ type: "liarNext" })}>
            締め切ってウソを見る
          </CloseEarly>
        </>
      ) : (
        <>
          <Scoreboard state={state} me={me} scores={l.scores} />
          {playing && (
            <button className="btn primary big" onClick={() => send({ type: "liarNext" })}>
              {isLast ? "結果を見る" : "次の人へ"}
            </button>
          )}
        </>
      )}
    </main>
  );
}

function LiarForm({ send }: { send: RoomProps["send"] }) {
  const [texts, setTexts] = useState(["", "", ""]);
  const [lie, setLie] = useState<number | null>(null);
  const ok = texts.every((t) => t.trim()) && lie !== null;
  return (
    <form
      className="card liar-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (ok) send({ type: "liarWrite", statements: texts, lie: lie! });
      }}
    >
      <p>本当の話を2つ、ウソの話を1つ書いて、どれがウソかを選んでください。</p>
      {texts.map((t, i) => (
        <div key={i} className="liar-row">
          <input
            value={t}
            onChange={(e) => setTexts(texts.map((x, j) => (j === i ? e.target.value : x)))}
            maxLength={STATEMENT_MAX}
            placeholder={["例：昔、空手をやっていた", "例：納豆が食べられない", "例：芸能人と写真を撮った"][i]}
          />
          <button type="button" className={`btn small ${lie === i ? "danger" : ""}`} onClick={() => setLie(i)}>
            {lie === i ? "ウソ" : "これがウソ"}
          </button>
        </div>
      ))}
      <button className="btn primary big" type="submit" disabled={!ok}>
        {ok ? "これで決定" : "3つ書いてウソを選んでね"}
      </button>
    </form>
  );
}

// ---------------- お絵かき伝言ゲーム ----------------

export function TelPlay({ state, me, send }: RoomProps) {
  const g = state.game!;
  const t = g.tel!;
  const current = telCurrent(t);
  const kind = telKind(t);

  if (current === me) {
    const prev = t.steps[t.steps.length - 1];
    return kind === "draw" ? (
      <TelDraw
        key={t.steps.length}
        prompt={t.topic ?? prev?.word ?? null}
        first={t.steps.length === 0}
        endsAt={t.turnStartedAt + t.config.seconds * 1000}
        onSubmit={(image) => send({ type: "telSubmit", image })}
      />
    ) : (
      <TelGuess
        key={t.steps.length}
        image={prev?.image ?? null}
        endsAt={t.turnStartedAt + TEL_GUESS_SECONDS * 1000}
        onSubmit={(word) => send({ type: "telSubmit", word })}
      />
    );
  }

  return (
    <main className="page tel">
      <h2 className="page-title">お絵かき伝言ゲーム</h2>
      <p className="card">
        {current ? (
          <>
            <strong>{nameOf(state, current)}</strong> さんが{kind === "draw" ? "絵を描いています" : "絵が何か考えています"}
          </>
        ) : (
          "答え合わせ中…"
        )}
      </p>
      <div className="progress-dots">
        {t.order.map((_, i) => (
          <span key={i} className={i < t.steps.length ? "done" : i === t.steps.length ? "now" : ""} />
        ))}
      </div>
      <p className="hint">最後まで回ったら、元のお題と比べて答え合わせします。</p>
      {current && (
        <SkipButton state={state} me={me} who={current} step={t.steps.length} ms={90_000} onSkip={() => send({ type: "closeRound" })}>
          {nameOf(state, current)} さんを飛ばす（スマホが止まったとき）
        </SkipButton>
      )}
    </main>
  );
}

function TelDraw({ prompt, first, endsAt, onSubmit }: { prompt: string | null; first: boolean; endsAt: number; onSubmit: (image: string) => void }) {
  const pad = useRef<DrawPadHandle>(null);
  const left = useSecondsLeft(endsAt);
  const done = useRef(false);
  const submit = () => {
    if (done.current) return;
    done.current = true;
    onSubmit(pad.current?.getImage() ?? "");
  };
  useEffect(() => {
    if (left === 0) submit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left === 0]);
  return (
    <main className="page draw-turn">
      <div className="draw-head">
        <h2 className="page-title">絵にしよう！</h2>
        <span className={`timer wide ${left <= 10 ? "hurry" : ""}`}>{clock(left)}</span>
      </div>
      <p className="prompt card">
        {first ? "お題" : "前の人の答え"}：「<strong>{prompt ?? "（わからない）"}</strong>」
        <br />
        文字は使わずに絵だけで描こう
      </p>
      <DrawPad ref={pad} />
      <button className="btn primary big" onClick={submit}>
        描けた！次の人へ
      </button>
    </main>
  );
}

function TelGuess({ image, endsAt, onSubmit }: { image: string | null; endsAt: number; onSubmit: (word: string) => void }) {
  const [word, setWord] = useState("");
  const wordRef = useRef(word);
  wordRef.current = word;
  const left = useSecondsLeft(endsAt);
  const done = useRef(false);
  const submit = () => {
    if (done.current) return;
    done.current = true;
    onSubmit(wordRef.current);
  };
  useEffect(() => {
    if (left === 0) submit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left === 0]);
  return (
    <main className="page draw-turn">
      <div className="draw-head">
        <h2 className="page-title">これは何？</h2>
        <span className={`timer wide ${left <= 10 ? "hurry" : ""}`}>{clock(left)}</span>
      </div>
      <div className="prev card">
        <span className="sticker-title">前の人の絵</span>
        {image ? <img src={image} alt="前の人の絵" /> : <p className="hint">前の人は描けませんでした</p>}
      </div>
      <form
        className="guess-form card"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <input value={word} onChange={(e) => setWord(e.target.value)} maxLength={ANSWER_MAX} placeholder="何の絵？" autoFocus />
        <button className="btn primary big" type="submit" disabled={!word.trim()}>
          これで次の人へ
        </button>
      </form>
    </main>
  );
}

// ---------------- 山手線ゲーム ----------------

export function YamanotePlay({ state, send }: RoomProps) {
  const y = state.game!.yamanote!;
  const g = state.game!;
  const [picking, setPicking] = useState(false);
  const [losers, setLosers] = useState<string[]>([]);
  const toggle = (id: string) => setLosers((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  if (picking) {
    return (
      <main className="page yamanote">
        <h2 className="page-title">誰が負けた？</h2>
        <p className="hint">負けた人をタップして選んでね（何人でもOK）。</p>
        <div className="ng-list">
          {g.participants.map((id) => (
            <button key={id} className={`card ng-row pick ${losers.includes(id) ? "out" : ""}`} onClick={() => toggle(id)}>
              <span className="who">{nameOf(state, id)}</span>
              <span className={`chip ${losers.includes(id) ? "ng" : ""}`}>{losers.includes(id) ? "負け" : "—"}</span>
            </button>
          ))}
        </div>
        <button className={`btn primary big ${losers.length ? "stay" : ""}`} disabled={losers.length === 0} onClick={() => send({ type: "yamanoteResult", losers })}>
          {losers.length === 0 ? "負けた人を選んでね" : "この結果で決定"}
        </button>
        <button className="btn ghost" onClick={() => setPicking(false)}>
          お題にもどる
        </button>
      </main>
    );
  }
  return (
    <main className="page yamanote">
      <p className="label">{y.count}つ目のお題</p>
      <div className="card topic-card acting">
        <span className="sticker-title">山手線ゲーム</span>
        <strong className="secret-word">{y.topic}</strong>
      </div>
      <p className="hint">手拍子に合わせて、お題に合うものを順番に答えよう。詰まったり同じ答えを言ったりした人が負け。</p>
      <button className="btn primary big huge" onClick={() => send({ type: "yamanoteNext" })}>
        次のお題
      </button>
      <button className="btn ghost" onClick={() => setPicking(true)}>
        終わって負けた人を入力
      </button>
    </main>
  );
}

// ---------------- 指スマ ----------------

type Pick = "win" | "lose" | null;

export function YubiPlay({ state, send }: RoomProps) {
  const g = state.game!;
  const [picks, setPicks] = useState<Record<string, Pick>>({});
  const winners = g.participants.filter((id) => picks[id] === "win");
  const losers = g.participants.filter((id) => picks[id] === "lose");
  const set = (id: string, p: Pick) => setPicks({ ...picks, [id]: picks[id] === p ? null : p });
  return (
    <main className="page yubi">
      <h2 className="page-title">指スマ</h2>
      <section className="card">
        <span className="sticker-title">遊び方</span>
        <ol className="ready-rules">
          {YUBI_STEPS.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </section>
      <p className="hint">終わったら、勝った人と負けた人を選んで決定します。</p>
      <div className="ng-list">
        {g.participants.map((id) => (
          <div key={id} className={`card ng-row ${picks[id] === "win" ? "won" : picks[id] === "lose" ? "out" : ""}`}>
            <span className="who">{nameOf(state, id)}</span>
            <button className={`btn small ${picks[id] === "win" ? "selected" : ""}`} onClick={() => set(id, "win")}>
              勝ち
            </button>
            <button className={`btn small ${picks[id] === "lose" ? "danger" : ""}`} onClick={() => set(id, "lose")}>
              負け
            </button>
          </div>
        ))}
      </div>
      <button className={`btn primary big ${winners.length + losers.length ? "stay" : ""}`} disabled={winners.length + losers.length === 0} onClick={() => send({ type: "yubiResult", winners, losers })}>
        {winners.length + losers.length === 0 ? "勝ち負けを選んでね" : "この結果で決定"}
      </button>
    </main>
  );
}

// ---------------- ルーレット指名 ----------------

export function RoulettePlay({ state, me, send }: RoomProps) {
  const r = state.game!.roulette!;
  const playing = state.game!.participants.includes(me);
  const g = state.game!;
  const [purpose, setPurpose] = useState(ROULETTE_PURPOSES[0]);
  const last = r.spins[r.spins.length - 1];
  const msLeft = useMsLeft(last?.revealAt ?? 0);
  const counting = !!last && msLeft > 0;
  const [spinIndex, setSpinIndex] = useState(0);

  // Drum roll during the countdown, ジャン! when the name appears.
  const spins = r.spins.length;
  useEffect(() => {
    if (!last || serverNow() >= last.revealAt) return;
    const wait = last.revealAt - serverNow();
    playDrumroll(wait);
    const t = window.setTimeout(playCymbal, wait);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spins]);

  // While counting, cycle through names for a roulette feel.
  useEffect(() => {
    if (!counting) return;
    const t = setInterval(() => setSpinIndex((i) => i + 1), 110);
    return () => clearInterval(t);
  }, [counting]);
  useEffect(() => {
    if (counting && spinIndex % 3 === 0) playTap();
  }, [spinIndex, counting]);

  return (
    <main className="page roulette">
      <h2 className="page-title">ルーレット指名</h2>
      <div className={`card roulette-stage ${counting ? "counting" : last ? "picked" : ""}`}>
        {counting ? (
          <>
            <span className="mash-label">{last.purpose}は…</span>
            <span className="mash-big">{Math.ceil(msLeft / 1000)}</span>
            <span className="roulette-name">{nameOf(state, g.participants[spinIndex % g.participants.length])}</span>
          </>
        ) : last ? (
          <>
            <span className="mash-label">{last.purpose}は</span>
            <span className="roulette-name big">{nameOf(state, last.playerId)} さん！</span>
            {last.penalty && <strong className="roulette-penalty">{last.penalty.text}</strong>}
            {last.penalty?.kind === "custom" && <small>自分で決めた罰ゲーム</small>}
            {last.playerId === me && <span className="mark win">あなた！</span>}
          </>
        ) : (
          <span className="mash-label">何を決める？</span>
        )}
      </div>
      {!counting && last?.penalty && (
        <PenaltyTimer key={`${last.revealAt}/${last.penalty.text}`} penalty={last.penalty} send={send} />
      )}
      {!counting && last?.penalty?.playerId === me && <PenaltyActions key={last.revealAt} state={state} mine={last.penalty} send={send} />}
      {!playing && <Watching />}
      {playing && (
        <div className="moods">
          {ROULETTE_PURPOSES.map((p) => (
            <button key={p} className={`pill ${purpose === p ? "active" : ""}`} onClick={() => setPurpose(p)}>
              {p}
            </button>
          ))}
        </div>
      )}
      {playing && (
        <button className="btn primary big huge" disabled={counting} data-sound="none" onClick={() => send({ type: "rouletteSpin", purpose })}>
          {counting ? "カウントダウン中…" : last ? "もう一回まわす" : "ルーレットをまわす"}
        </button>
      )}
      {r.spins.length > 1 && (
        <p className="hint">
          これまで：
          {r.spins
            .slice(0, counting ? -1 : undefined)
            .map((s) => `${s.purpose}→${nameOf(state, s.playerId)}`)
            .join("、")}
        </p>
      )}
      <CloseEarly state={state} me={me} ask="ルーレットを全員分終わりにしますか？" yes="終わる" onConfirm={() => send({ type: "closeRound" })}>
        終わる
      </CloseEarly>
    </main>
  );
}
