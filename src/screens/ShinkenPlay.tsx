// Play and result screens for the seven 真剣遊戯 games (shared/shinken.ts).

import { serverNow } from "../clock";
import { useEffect, useRef, useState } from "react";
import type { RoomProps } from "./RoomScreen";
import { CloseEarly, nameOf, RevealNext } from "./common";
import { WinLose } from "./WinLose";
import { Watching } from "./PartyPlay";
import { Scoreboard, useMsLeft } from "./PartyPlay3";
import { useDue } from "./PartyPlay6";
import { FaceIcon, PointIcon } from "./HoiPlay";
import { HandIcon } from "./HandIcon";
import {
  aliveOf, ghostMs, GOCHA_HINT_MS, janSideOf, janWins, KAKEHOI_POINTS, KAKEJAN_ROUNDS, limitHard, limitWho, moji2Turn, moji2Who, raceFastest, skDue, taku2Right, taku2Who,
  type GhostState, type GochaQ, type GochaState, type JanCard, type JanSide, type KakehoiState, type KakejanState, type LimitCard, type LimitState, type Moji2State, type SkAct, type Taku2State, type TeamMap,
} from "../../shared/shinken";
import { TAKU_THEMES } from "../../shared/shinkenData";
import { beatKeeper } from "../../shared/solo";
import type { Hand, HoiDir } from "../../shared/types";
import { isMuted, onMutedChange, playClap, playCymbal, playOut, playStomp, playSuccess, playTap, setMuted } from "../sound";

interface SkProps<T> extends RoomProps {
  g: T;
  act: (a: SkAct) => void;
  /** Whether this phone's person is playing. */
  inGame: boolean;
}

const LABELS: Record<HoiDir, string> = { up: "上", right: "右", down: "下", left: "左" };
const DIRS: HoiDir[] = ["up", "left", "right", "down"];
const HANDS: Hand[] = ["rock", "scissors", "paper"];

export function ShinkenPlay(props: RoomProps) {
  const { state, me, send } = props;
  const g = state.game!.sk!;
  useDue(skDue(g), send);
  const act = (a: SkAct) => send({ type: "sk", seq: g.seq, act: a });
  const common = { ...props, act, inGame: state.game!.participants.includes(me) };
  switch (g.kind) {
    case "gocha":
      return <Gocha {...common} g={g} />;
    case "moji2":
      return <Moji2 {...common} g={g} />;
    case "taku2":
      return <Taku2 {...common} g={g} />;
    case "limit":
      return <Limit {...common} g={g} />;
    case "ghost":
      return <Ghost {...common} g={g} />;
    case "kakehoi":
      return <Kakehoi {...common} g={g} />;
    case "kakejan":
      return <Kakejan {...common} g={g} />;
  }
}

// ---------------- Shared pieces ----------------

function Name({ state, id, teams }: { state: RoomProps["state"]; id: string; teams: TeamMap | null }) {
  return (
    <>
      {teams && <span className={`team-dot team-${teams[id]}`}>{teams[id]}</span>}
      {nameOf(state, id)}
    </>
  );
}

function Head({ label, ms, hurry = 3 }: { label: string; ms: number | null; hurry?: number }) {
  const secs = ms === null ? null : Math.ceil(ms / 1000);
  return (
    <div className="draw-head">
      <p className="label">{label}</p>
      {secs !== null && <span className={`timer ${secs <= hurry ? "hurry" : ""}`}>{secs}</span>}
    </div>
  );
}

/** Everyone in turn order; those who are out are crossed off. */
function Survivors({ state, me, g, current }: { state: RoomProps["state"]; me: string; g: Moji2State | Taku2State | LimitState; current?: string | null }) {
  return (
    <div className="chips order-chips">
      {g.order.map((id) => (
        <span key={id} className={`chip ${id === current ? "me" : ""} ${g.out[id] !== undefined ? "sk-gone" : ""}`}>
          <Name state={state} id={id} teams={g.teams} />
          {id === me && <small>（自分）</small>}
        </span>
      ))}
    </div>
  );
}

function CloseButton({ state, me, send }: RoomProps) {
  return (
    <CloseEarly state={state} me={me} ask="ゲームを全員分終わりにして、結果を見ますか？" yes="終わる" onConfirm={() => send({ type: "closeRound" })}>
      ここで終わって結果を見る
    </CloseEarly>
  );
}

/** A sound for this phone's person each time the key changes to something. */
function useVerdict(key: string | null, good: boolean | null) {
  useEffect(() => {
    if (key === null || good === null) return;
    (good ? playSuccess : playOut)();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

const names = (state: RoomProps["state"], ids: string[]) => ids.map((id) => `${nameOf(state, id)} さん`).join("、");

// ---------------- 頭2文字リレー ----------------

function Moji2({ state, me, send, g, act, inGame }: SkProps<Moji2State>) {
  const [now, setNow] = useState(serverNow);
  // One phone keeps the beat, so that they don't all play slightly apart.
  const keeper = beatKeeper(state, state.game!.participants, me);
  const [sound, setSound] = useState(keeper === me);
  const [muted, setMutedState] = useState(isMuted);
  useEffect(() => onMutedChange(setMutedState), []);
  const beatRef = useRef(-1);
  const beatMs = (g.config.n * 1000) / 8;
  useEffect(() => {
    const t = window.setInterval(() => setNow(serverNow()), 50);
    return () => window.clearInterval(t);
  }, []);
  const beat = g.stage === "play" ? Math.floor((now - g.startAt) / beatMs) : -99;
  useEffect(() => {
    if (beat === beatRef.current) return;
    beatRef.current = beat;
    // ドン・ドン・パッ, starting one round of the beat before the first turn.
    if (!sound || beat < -4) return;
    const at = ((beat % 4) + 4) % 4;
    if (at < 2) playStomp();
    else if (at === 2) playClap();
  }, [beat, sound]);

  const turn = moji2Turn(g, now);
  const who = moji2Who(g, turn);
  const before = moji2Who(g, turn - 1);
  const next = moji2Who(g, Math.max(turn, -1) + 1);
  const lead = Math.max(0, g.startAt - now);
  const at = ((beat % 4) + 4) % 4;
  const passed = Math.min(1, Math.max(0, (now - g.startAt - turn * g.config.n * 1000) / (g.config.n * 1000)));
  const mine = g.stage === "play" && who === me;
  useVerdict(g.lastOut ? `${g.seq}` : null, g.lastOut === me ? false : null);
  useEffect(() => {
    if (mine) playTap();
  }, [mine]);

  return (
    <main className="page sk">
      <Head label={`残り${aliveOf(g).length}人`} ms={g.stage === "play" && turn < 0 ? lead : null} />
      <div className="card topic-card">
        <span className="sticker-title">お題</span>
        <strong>{g.topic}</strong>
      </div>
      {g.stage === "out" ? (
        <>
          <div className="card sk-out">
            <strong>{nameOf(state, g.lastOut!)} さん 脱落！</strong>
          </div>
          {inGame && (
            <button className="btn" onClick={() => act({ act: "mojiUndo" })}>
              まちがえて押した（取り消す）
            </button>
          )}
          <RevealNext state={state} me={me} send={send}>
            次のお題へ
          </RevealNext>
        </>
      ) : turn < 0 ? (
        <div className={`turn-banner big-turn ${next === me ? "mine" : ""}`}>
          <span>{next === me ? "あなたから！" : `${nameOf(state, next!)} さんから！`}</span>
        </div>
      ) : (
        <div className={`turn-banner big-turn sk-turn ${mine ? "mine" : ""}`}>
          <span>{mine ? "あなたの番！" : `${nameOf(state, who!)} さんの番`}</span>
          <span className="sk-fill" style={{ transform: `scaleX(${1 - passed})` }} />
        </div>
      )}
      {g.stage === "play" && (
        <>
          <p className="summary">{turn <= 0 ? "最初の人は、頭の2文字だけを言う" : "続きを言って、次の2文字を渡す"}</p>
          <div className="sk-beat" aria-hidden="true">
            {["ドン", "ドン", "パッ", "・"].map((x, i) => (
              <span key={i} className={beat >= -4 && at === i ? "on" : ""}>
                {x}
              </span>
            ))}
          </div>
          {sound && muted ? (
            <button className="btn small" data-sound="none" onClick={() => setMuted(false)}>
              音がOFFです。ONにしてリズムを鳴らす
            </button>
          ) : (
            <button className={`btn small ${sound ? "selected" : ""}`} data-sound="none" onClick={() => setSound(!sound)}>
              {sound ? "このスマホでリズムを鳴らしています" : "このスマホでもリズムを鳴らす"}
            </button>
          )}
          {!sound && keeper !== me && <p className="hint">リズムは {nameOf(state, keeper)} さんのスマホから鳴ります</p>}
          {turn >= 0 && <p className="hint">次は {nameOf(state, next!)} さん</p>}
          {!inGame ? (
            <Watching />
          ) : (
            <div className="sk-outs">
              <button className="btn big danger" data-sound="out" disabled={!who} onClick={() => act({ act: "mojiOut", id: who!, turn })}>
                {who ? `${nameOf(state, who)} さん アウト！` : "アウト！"}
              </button>
              {before && before !== who && (
                <button className="btn" data-sound="out" onClick={() => act({ act: "mojiOut", id: before, turn: turn - 1 })}>
                  1つ前の {nameOf(state, before)} さんがアウト
                </button>
              )}
            </div>
          )}
        </>
      )}
      <Survivors state={state} me={me} g={g} current={who} />
      <p className="hint">2文字の言葉（「ちば」など）は使えません。言ったらアウト。順番はリズムに合わせて自動で進みます。</p>
      <CloseButton state={state} me={me} send={send} />
    </main>
  );
}

// ---------------- 勝ち残り2択 ----------------

function Taku2({ state, me, send, g, act, inGame }: SkProps<Taku2State>) {
  const left = useMsLeft(g.endsAt);
  const who = taku2Who(g);
  const mine = who === me;
  const theme = TAKU_THEMES[g.theme];
  const shown = g.stage === "show";
  const right = shown ? taku2Right(g) : null;
  useVerdict(shown ? `${g.seq}` : null, mine ? g.picked === right : null);
  useEffect(() => {
    if (g.stage === "ask" && mine) playTap();
  }, [g.stage, mine]);
  const gone = g.lapOrder.filter((id) => g.out[id] === g.lap);
  const value = (v: number) => `${theme.unit === "年" ? v : v.toLocaleString("ja-JP")}${theme.unit}`;

  return (
    <main className="page sk">
      <Head label={`${g.lap + 1}周目・残り${aliveOf(g).length}人`} ms={g.stage === "ask" ? left : null} />
      <div className="card topic-card">
        <span className="sticker-title">テーマ</span>
        <strong>{theme.q}</strong>
      </div>
      {g.stage === "lap" ? (
        <div className="card sk-out">
          <strong>{g.revived ? "全員まちがい！みんな復活！" : gone.length ? `${names(state, gone)} 脱落！` : "この周は全員クリア！"}</strong>
        </div>
      ) : (
        <div className={`turn-banner ${mine ? "mine" : ""}`}>
          {g.stage === "lead" ? (mine ? "あなたから！" : `${nameOf(state, who!)} さんから！`) : mine ? "あなたの番！" : `${nameOf(state, who!)} さんの番`}
        </div>
      )}
      {(g.stage === "ask" || shown) && (
        <>
          <div className="sk-pair">
            {g.options.map((o, i) => (
              <button
                key={i}
                className={`btn big ${shown ? (right === i ? "sk-right" : "sk-wrong") : ""} ${g.picked === i ? "selected" : ""}`}
                disabled={!mine || g.stage !== "ask"}
                data-sound="none"
                onClick={() => act({ act: "takuPick", side: i as 0 | 1 })}
              >
                <span>{o.name}</span>
                {o.value !== null && <small>{value(o.value)}</small>}
                {shown && g.picked === i && <small>えらんだ</small>}
              </button>
            ))}
          </div>
          {shown && <p className="summary">{g.picked === null ? "時間切れ！脱落" : g.picked === right ? "正解！" : "まちがい！脱落"}</p>}
        </>
      )}
      {g.stage === "lead" && <p className="summary">1人6秒で答えます。正解した方は次の問題にも残ります。</p>}
      {!inGame && <Watching />}
      {(shown || g.stage === "lap") && (
        <RevealNext state={state} me={me} send={send}>
          {g.stage === "lap" ? "次の周へ" : "次へ"}
        </RevealNext>
      )}
      <Survivors state={state} me={me} g={g} current={who} />
      <CloseButton state={state} me={me} send={send} />
    </main>
  );
}

// ---------------- 文字数しばりしりとり ----------------

function cardText(c: LimitCard): string {
  return c.genre ? `ジャンル：${c.genre}` : `${c.len}文字`;
}

function Limit({ state, me, send, g, act, inGame }: SkProps<LimitState>) {
  const left = useMsLeft(g.endsAt);
  const who = limitWho(g);
  const mine = who === me;
  const card = who ? g.cards[who] : null;
  const e = g.stage === "show" ? g.event : null;
  useVerdict(e ? `${g.seq}` : null, e && e.id === me ? e.kind !== "out" : null);
  useEffect(() => {
    if (g.stage === "turn" && mine) playTap();
  }, [g.stage, g.pos, mine]);
  const hard = limitHard(g);

  return (
    <main className="page sk">
      <Head label={`${g.lap + 1}周目${hard ? "（ハード）" : ""}・残り${aliveOf(g).length}人`} ms={g.stage === "turn" || g.stage === "draw" ? left : null} />
      {g.stage === "turn" && card ? (
        <>
          <div className={`turn-banner big-turn ${mine ? "mine" : ""}`}>
            <span>{mine ? "あなたの番！" : `${nameOf(state, who!)} さんの番`}</span>
          </div>
          <div className="card topic-card sk-limit">
            {g.kana ? (
              <p>
                「<b>{g.kana}</b>」から始めて
              </p>
            ) : (
              <p>前の言葉の最後の文字から</p>
            )}
            {card.genre ? (
              <>
                <strong>{card.genre}</strong>
                <small className="note">文字数は自由</small>
              </>
            ) : (
              <>
                <strong>{card.len}文字</strong>
                <span className="sk-boxes" aria-hidden="true">
                  {Array.from({ length: card.len! }, (_, i) => (
                    <i key={i}>{i === 0 ? g.kana : ""}</i>
                  ))}
                </span>
              </>
            )}
          </div>
          {inGame ? (
            <>
              <button className="btn primary big huge" onClick={() => act({ act: "limit", ok: true })}>
                言えた！次の人へ
              </button>
              <button className={`btn big ${left === 0 ? "danger" : ""}`} data-sound="out" onClick={() => act({ act: "limit", ok: false })}>
                {left === 0 ? "時間切れ！アウト" : "アウト"}
              </button>
            </>
          ) : (
            <Watching />
          )}
        </>
      ) : e ? (
        <div className={`card ${e.kind === "out" ? "sk-out" : "sk-good"}`}>
          <strong>
            {e.kind === "out"
              ? `${nameOf(state, e.id)} さん 脱落！`
              : e.kind === "shielded"
                ? `${nameOf(state, e.id)} さん、7文字のお守りでセーフ！`
                : `7文字成功！${nameOf(state, e.id)} さんは次のアウトを1回防げます`}
          </strong>
        </div>
      ) : g.stage === "lap" ? (
        <div className="card sk-out">
          <strong>{g.revived ? "全員アウト！みんな復活！" : `この周が終わって、残り${aliveOf(g).length}人！`}</strong>
        </div>
      ) : (
        <div className="card topic-card">
          <span className="sticker-title">くじ引き</span>
          <strong>{g.cards[me] ? cardText(g.cards[me]) : "見学中"}</strong>
          <p>
            {nameOf(state, who!)} さんから、「{g.kana}」でスタート！
          </p>
        </div>
      )}
      <div className="sk-lots">
        {g.lapOrder.map((id, i) => (
          <div key={id} className={`card ${id === who && g.stage !== "lap" ? "sk-now" : ""} ${g.out[id] !== undefined ? "sk-gone" : ""} ${i < g.pos ? "sk-done" : ""}`}>
            <span className="who">
              <Name state={state} id={id} teams={g.teams} />
              {g.shields.includes(id) && <small className="note">お守り</small>}
            </span>
            <b>{cardText(g.cards[id])}</b>
          </div>
        ))}
      </div>
      {(g.stage === "show" || g.stage === "lap") && (
        <RevealNext state={state} me={me} send={send}>
          {g.stage === "lap" ? "次の周へ" : "次へ"}
        </RevealNext>
      )}
      <p className="hint">答えは口で言います。小さい文字と「ー」も1文字。「ん」で終わる言葉と、同じ周に出た言葉はアウト。</p>
      <CloseButton state={state} me={me} send={send} />
    </main>
  );
}

// ---------------- Questions for everyone (バラバラ文字ならべ, おばけの仲間はずれ) ----------------

function RaceAnswers({ state, me, g }: { state: RoomProps["state"]; me: string; g: GochaState | GhostState }) {
  const fastest = raceFastest(g.answers);
  const ids = [...state.game!.participants].sort((a, b) => rank(a) - rank(b));
  function rank(id: string) {
    const a = g.answers[id];
    return a?.ok ? a.ms : Infinity;
  }
  return (
    <div className="chips sk-answers">
      {ids.map((id) => {
        const a = g.answers[id];
        return (
          <span key={id} className={`chip ${id === me ? "me" : ""} ${a?.ok ? "sk-ok" : "sk-ng"}`}>
            <Name state={state} id={id} teams={g.teams} />
            <small className="note">{a?.ok ? `${(a.ms / 1000).toFixed(1)}秒 +${id === fastest ? 2 : 1}点` : a ? "不正解" : "時間切れ"}</small>
          </span>
        );
      })}
    </div>
  );
}

const LEVELS = ["並べ替え", "いらない文字が1つ！", "1文字抜いて別の言葉に！"];

function Gocha({ state, me, send, g, act, inGame }: SkProps<GochaState>) {
  const q = g.qs[g.index];
  const toStart = useMsLeft(g.startAt);
  const left = useMsLeft(g.endsAt);
  const [picks, setPicks] = useState<number[]>([]);
  const [wrong, setWrong] = useState(false);
  const mine = g.answers[me];
  const shown = g.stage === "show";
  useEffect(() => {
    setPicks([]);
    setWrong(false);
  }, [g.index]);
  useVerdict(mine?.ok ? `${g.index}` : null, true);
  useVerdict(shown ? `${g.seq}` : null, inGame && !mine?.ok ? false : null);

  const full = picks.length === q.len;
  useEffect(() => {
    if (!full || mine?.ok || shown) return;
    act({ act: "gocha", picks });
    // No news of a right answer soon after: it was wrong, so start again.
    const t = window.setTimeout(() => {
      setWrong(true);
      playOut();
    }, 900);
    const clear = window.setTimeout(() => {
      setPicks([]);
      setWrong(false);
    }, 1400);
    return () => {
      window.clearTimeout(t);
      window.clearTimeout(clear);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [full, mine?.ok, shown]);

  const done = Object.keys(g.answers).length;
  const canTap = inGame && !mine?.ok && !shown && !full;
  const hint = !shown && left <= GOCHA_HINT_MS;
  return (
    <main className="page sk">
      <Head label={`${g.index + 1} / ${g.config.n}問目・${LEVELS[q.level]}`} ms={shown || toStart > 0 ? null : left} hurry={5} />
      {toStart > 0 ? (
        <div className="card topic-card sk-lead">
          <span className="sticker-title">第{g.index + 1}問</span>
          <strong>{LEVELS[q.level]}</strong>
          <p>ヒント：{q.hint}</p>
        </div>
      ) : (
        <>
          <div className="card topic-card">
            <span className="sticker-title">ヒント</span>
            <strong>{q.hint}</strong>
            {q.from && (
              <p>
                「{q.from}」から1文字抜いて、別の{q.len}文字の言葉に
              </p>
            )}
          </div>
          <div className={`sk-slots ${wrong ? "shake" : ""}`} aria-label="答え">
            {Array.from({ length: q.len }, (_, i) => {
              const letter = shown ? [...q.word][i] : picks[i] !== undefined ? q.tiles[picks[i]] : "";
              return (
                <button key={i} className={`sk-slot ${letter ? "on" : ""} ${shown || mine?.ok ? "right" : ""}`} disabled={!letter || shown || full} onClick={() => setPicks(picks.filter((_, k) => k !== i))}>
                  {letter || (hint && i === 0 ? <small>{q.head}</small> : "")}
                </button>
              );
            })}
          </div>
          {shown ? (
            <RaceAnswers state={state} me={me} g={g} />
          ) : (
            <>
              <div className="sk-tiles">
                {q.tiles.map((k, i) => (
                  <button key={i} className="btn sk-tile" disabled={!canTap || picks.includes(i)} onClick={() => setPicks([...picks, i])}>
                    {k}
                  </button>
                ))}
              </div>
              {mine?.ok ? (
                <p className="summary">正解！{(mine.ms / 1000).toFixed(1)}秒</p>
              ) : !inGame ? (
                <Watching />
              ) : (
                <p className="hint">{wrong ? "ちがう！もう一度" : "文字をタップして並べよう。上の文字をタップすると戻せます。"}</p>
              )}
              <p className="hint">正解した人 {done}人</p>
            </>
          )}
        </>
      )}
      <Points state={state} me={me} g={g} />
      {shown && (
        <RevealNext state={state} me={me} send={send}>
          次の問題へ
        </RevealNext>
      )}
    </main>
  );
}

function Points({ state, me, g }: { state: RoomProps["state"]; me: string; g: GochaState | GhostState }) {
  if (g.teams) {
    const avg = (t: string) => {
      const ids = Object.keys(g.scores).filter((id) => g.teams![id] === t);
      return Math.round((ids.reduce((sum, id) => sum + g.scores[id], 0) / Math.max(1, ids.length)) * 10) / 10;
    };
    return <TeamTotals a={`平均${avg("A")}点`} b={`平均${avg("B")}点`} />;
  }
  return <Scoreboard state={state} me={me} scores={g.scores} />;
}

export function TeamTotals({ a, b }: { a: string; b: string }) {
  return (
    <div className="sk-teams">
      <span className="card team-A">
        A <b>{a}</b>
      </span>
      <span className="card team-B">
        B <b>{b}</b>
      </span>
    </div>
  );
}

function GhostShape() {
  return (
    <svg viewBox="0 0 100 110" preserveAspectRatio="none" aria-hidden="true">
      <path d="M6 104V50a44 44 0 0 1 88 0v54l-15-12-14 12-15-12-15 12-14-12z" />
    </svg>
  );
}

function Ghost({ state, me, send, g, act, inGame }: SkProps<GhostState>) {
  const q = g.qs[g.index];
  const toStart = useMsLeft(g.startAt);
  const left = useMsLeft(g.endsAt);
  const [hits, setHits] = useState<number[]>([]);
  const mine = g.answers[me];
  const shown = g.stage === "show";
  useEffect(() => setHits([]), [g.index]);
  useVerdict(mine && !shown ? `${g.index}` : null, mine?.ok ?? null);
  useVerdict(shown ? `${g.seq}` : null, inGame && !mine ? false : null);
  const near = shown ? 1 : 1 - left / ghostMs(g.config);
  const canHit = inGame && !mine && !shown && hits.length < 2;
  const hit = (i: number) => {
    const next = hits.includes(i) ? hits.filter((x) => x !== i) : [...hits, i];
    setHits(next);
    if (next.length === 2) act({ act: "ghost", picks: next });
  };
  const kind = q.type === "law" ? "4体の決まりを見つけて、合わない2体をたたけ！" : "いらない2文字をたたいて、言葉にしろ！";
  return (
    <main className="page sk">
      <Head label={`${g.index + 1} / ${g.config.n}問目`} ms={shown || toStart > 0 ? null : left} hurry={4} />
      <div className="card topic-card">
        <span className="sticker-title">{q.type === "law" ? "仲間はずれはどれ？" : `ヒント：${q.hint}`}</span>
        {shown ? (
          <strong>
            {q.type === "law" ? "決まり：" : "答え："}
            {q.note}
          </strong>
        ) : (
          <p>{kind}</p>
        )}
      </div>
      <div className={`sk-haunt ${near > 0.7 && !shown ? "close" : ""}`}>
        {toStart > 0 ? (
          <strong className="sk-count">{Math.ceil(toStart / 1000)}</strong>
        ) : (
          <div className={`sk-ghosts ${q.type}`} style={{ transform: `translateY(${near * 40}px) scale(${0.62 + near * 0.38})` }}>
            {q.ghosts.map((x, i) => (
              <button
                key={`${g.index}-${i}`}
                className={`sk-ghost ${hits.includes(i) ? "hit" : ""} ${shown ? (q.odd.includes(i) ? "odd" : "stay") : ""}`}
                disabled={!canHit}
                aria-pressed={hits.includes(i)}
                onClick={() => hit(i)}
              >
                <GhostShape />
                <span className={x.length > 7 ? "xs" : x.length > 4 ? "s" : ""}>{x}</span>
              </button>
            ))}
          </div>
        )}
        <span className="sk-line" />
      </div>
      {shown ? (
        <RaceAnswers state={state} me={me} g={g} />
      ) : mine ? (
        <p className="summary">{mine.ok ? `命中！${(mine.ms / 1000).toFixed(1)}秒` : "はずれ…"}</p>
      ) : !inGame ? (
        <Watching />
      ) : (
        <p className="hint">2体目をたたいたら決まり。1体目はもう一度タップすると取り消せます。</p>
      )}
      <Points state={state} me={me} g={g} />
      {shown && (
        <RevealNext state={state} me={me} send={send}>
          次の問題へ
        </RevealNext>
      )}
    </main>
  );
}

// ---------------- ドボンあっち向いてホイ ----------------

function Kakehoi({ state, me, send, g, act, inGame }: SkProps<KakehoiState>) {
  const { pointer, faces } = g.rounds[g.round];
  const left = useMsLeft(g.endsAt);
  const toShow = useMsLeft(g.showAt);
  const shown = g.revealed && toShow === 0;
  const pointing = pointer === me;
  const facing = faces.includes(me);
  const mine = g.picks[me];
  const scoreKey = g.teams ? g.teams[faces[0]] : me;
  useEffect(() => {
    if (!shown) return;
    playCymbal();
    if (pointing ? g.dobon.length > 0 : facing && !g.dobon.includes(me)) playSuccess();
    else if (facing) playOut();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, g.round]);

  return (
    <main className="page sk hoi">
      <Head label={`${g.round + 1} / ${g.rounds.length}回戦`} ms={g.revealed ? null : left} />
      <div className={`turn-banner ${pointing || facing ? "mine" : ""}`}>
        {pointing ? "あなたが指す人！" : g.teams ? `指す ${nameOf(state, pointer)}・向く ${nameOf(state, faces[0])}` : `指す人は ${nameOf(state, pointer)} さん`}
      </div>
      {g.revealed ? (
        <div className={`card hoi-stage ${shown ? "go" : ""}`}>
          {shown && <PointIcon dir={g.picks[pointer]} />}
          <span className="pad-big">{shown ? "ホイ！" : "あっち向いて…"}</span>
          {shown && <strong>{g.dobon.length ? `${names(state, g.dobon)} ドボン！` : "ドボンなし！"}</strong>}
        </div>
      ) : pointing || facing ? (
        <>
          <p className="summary">
            {pointing ? "相手が向きそうな方向を指して、ドボンを狙おう。指す人に点は入りません" : `指と同じ向きならドボン。今 ${g.scores[scoreKey]}点`}
          </p>
          <div className="hoi-cross">
            {DIRS.map((d) => (
              <button key={d} className={`btn big hoi-${d} ${mine === d ? "selected" : ""}`} aria-label={pointing ? `${LABELS[d]} 相手が向くと${KAKEHOI_POINTS[d]}点` : `${LABELS[d]} ${KAKEHOI_POINTS[d]}点`} aria-pressed={mine === d} onClick={() => act({ act: "face", dir: d })}>
                {pointing ? <PointIcon dir={d} /> : <FaceIcon dir={d} />}
                {pointing ? (
                  <small className="sk-theirs">
                    相手が向くと
                    <br />
                    {KAKEHOI_POINTS[d]}点
                  </small>
                ) : (
                  <b className="sk-pt">{KAKEHOI_POINTS[d]}点</b>
                )}
              </button>
            ))}
            <span className="hoi-center">{mine ? LABELS[mine] : "？"}</span>
          </div>
        </>
      ) : inGame ? (
        <p className="watch-note">今回はチームの応援。口で作戦を伝えてもOK。</p>
      ) : (
        <Watching />
      )}
      {!g.revealed && (g.waiting?.length ?? 0) > 0 && <p className="hint">まだの人：{g.waiting!.map((id) => nameOf(state, id)).join("、")}</p>}
      {shown && (
        <div className={`ng-list ${faces.length > 4 ? "hoi-many" : ""}`}>
          {faces.map((id) => {
            const dobon = g.dobon.includes(id);
            return (
              <div key={id} className={`card ng-row ${dobon ? "out" : "won"} ${id === me ? "me" : ""}`}>
                <span className="who">
                  <Name state={state} id={id} teams={g.teams} />
                </span>
                <FaceIcon dir={g.picks[id]} />
                <span className={`mark ${dobon ? "lose" : "win"}`}>{dobon ? `ドボン${g.change[id] ? ` ${g.change[id]}` : ""}` : `+${g.change[id]}`}</span>
              </div>
            );
          })}
        </div>
      )}
      {(!g.revealed || shown) && (g.teams ? <TeamTotals a={`${g.scores.A}点`} b={`${g.scores.B}点`} /> : <Scoreboard state={state} me={me} scores={g.scores} />)}
      {shown && (
        <RevealNext state={state} me={me} send={send}>
          次の回戦へ
        </RevealNext>
      )}
    </main>
  );
}

// ---------------- 手札じゃんけん ----------------

function JanCardFace({ card }: { card: JanCard | "" }) {
  if (card === "") return <span className="sk-back" aria-label="裏向きのカード" />;
  if (card === "draw")
    return (
      <span className="sk-aiko">
        強制
        <br />
        あいこ
      </span>
    );
  return <HandIcon hand={card} />;
}

function sideName(state: RoomProps["state"], side: JanSide, teams: TeamMap | null): string {
  return teams ? `チーム${teams[side.members[0]]}` : nameOf(state, side.members[0]);
}

function Kakejan({ state, me, send, g, act, inGame }: SkProps<KakejanState>) {
  const left = useMsLeft(g.endsAt);
  const toShow = useMsLeft(g.showAt);
  const shown = g.stage === "show" && toShow === 0;
  const side = janSideOf(g, me);
  const mineGroup = side ? g.groups.find((x) => x.sides.includes(side))! : null;
  const myWins = side && mineGroup && shown ? janWins(mineGroup, side, g.round) : 0;
  const lost = side && mineGroup && shown ? mineGroup.sides.some((o) => o !== side && janWins({ sides: [o, side] }, o, g.round) > 0) : false;
  useEffect(() => {
    if (!shown) return;
    playCymbal();
    if (myWins > 0) playSuccess();
    else if (lost) playOut();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, g.round]);

  // As many of each hand were dealt as there are sides, so the rest went to the others.
  const others = side && mineGroup ? HANDS.map((h) => ({ h, n: mineGroup.sides.length - side.dealt.filter((x) => x === h).length })).filter((x) => x.n > 0) : [];
  const waiting = g.groups.flatMap((x) => x.sides).filter((s) => !s.decided);
  const groups = mineGroup ? [mineGroup, ...g.groups.filter((x) => x !== mineGroup)] : g.groups;

  return (
    <main className="page sk">
      <Head label={g.stage === "extra" ? "カードを1枚足す" : `${g.round + 1} / ${KAKEJAN_ROUNDS}回戦`} ms={g.stage === "show" ? null : left} hurry={5} />
      {!inGame && <p className="watch-note">見学中は、全員の手札が見えます。口には出さないでね。</p>}
      {side && g.stage === "extra" && (
        <>
          <p className="summary">配られた3枚</p>
          <div className="sk-hand">
            {side.dealt.map((c, i) => (
              <span key={i} className="sk-card">
                <JanCardFace card={c} />
              </span>
            ))}
          </div>
          <p className="summary">{side.extra ? "足したカード" : "好きな手を1枚足そう"}</p>
          <div className="sk-hand">
            {HANDS.map((h) => (
              <button key={h} className={`btn sk-card ${side.extra === h ? "selected" : ""}`} disabled={side.extra !== null && side.extra !== h} onClick={() => act({ act: "janExtra", hand: h })}>
                <HandIcon hand={h} />
              </button>
            ))}
          </div>
        </>
      )}
      {side && g.stage === "pick" && (
        <>
          <p className="summary">{side.pick !== null ? "出すカードを決めました" : g.teams ? "チームで相談して1枚タップ（先に押した人で決まり）" : "出すカードをタップ（やり直しなし）"}</p>
          <div className="sk-hand">
            {side.hand.map((c, i) => (
              <button key={`${g.round}-${i}`} className={`btn sk-card ${side.pick === i ? "selected" : ""}`} disabled={side.pick !== null && side.pick !== i} aria-pressed={side.pick === i} onClick={() => act({ act: "janPick", index: i })}>
                <JanCardFace card={c} />
              </button>
            ))}
          </div>
        </>
      )}
      {side && g.stage !== "show" && (
        <p className="hint sk-known">
          {mineGroup!.sides.length > 2 ? "ほかの2人に" : "相手に"}最初に配られた手：
          {others.map(({ h, n }) => (
            <span key={h}>
              <HandIcon hand={h} />×{n}
            </span>
          ))}
          {g.stage === "pick" && "＋足した1枚・強制あいこ"}
        </p>
      )}
      {side && shown && <p className="summary">{myWins > 0 ? (lost ? "1勝1敗！" : "勝ち！") : lost ? "負け…" : "あいこ"}</p>}
      {groups.map((group, k) => (
        <section key={k} className={`card sk-match ${group === mineGroup ? "mine" : ""}`}>
          {group.sides.map((s, i) => {
            const hidden = g.stage === "show" && !shown;
            const past = hidden ? s.played.slice(0, -1) : s.played;
            const wins = hidden ? null : s.wins;
            return (
              <div key={i} className="sk-side">
                <span className="who">
                  {sideName(state, s, g.teams)}
                  <small className="note">{wins === null ? "…" : `${wins}勝`}</small>
                </span>
                <span className="sk-row">
                  {past.map((c, j) => (
                    <span key={j} className={`sk-mini ${shown && j === g.round ? "new" : "used"} ${shown && j === g.round && janWins(group, s, j) > 0 ? "win" : ""}`}>
                      <JanCardFace card={c} />
                    </span>
                  ))}
                  {hidden && (
                    <span className="sk-mini new">
                      <JanCardFace card="" />
                    </span>
                  )}
                  {/* Someone watching sees the cards that are left as well. */}
                  {!inGame && s.hand.map((c, j) => (
                    <span key={`h${j}`} className={`sk-mini left ${s.pick === j ? "new" : ""}`}>
                      <JanCardFace card={c} />
                    </span>
                  ))}
                </span>
              </div>
            );
          })}
        </section>
      ))}
      {g.stage !== "show" && waiting.length > 0 && <p className="hint">まだの人：{waiting.map((s) => sideName(state, s, g.teams)).join("、")}</p>}
      {shown && (
        <RevealNext state={state} me={me} send={send}>
          次の回戦へ
        </RevealNext>
      )}
    </main>
  );
}

// ---------------- Results ----------------

function answerOf(q: GochaQ): string {
  return q.from ? `${q.from} → ${q.word}` : q.word;
}

export function ShinkenResult({ state, me }: RoomProps) {
  const g = state.game!.sk!;
  const r = state.game!.result!;
  const survival = g.kind === "moji2" || g.kind === "taku2" || g.kind === "limit";
  const score = (t: "A" | "B") => {
    const n = r.teamScores?.find((x) => x.team === t)?.score ?? 0;
    return survival ? `残り${n}人` : g.kind === "kakejan" ? `${n}勝` : g.kind === "kakehoi" ? `${n}点` : `平均${n}点`;
  };
  return (
    <>
      {r.winners.length === 0 && <p className="summary">{survival && Object.keys(g.out).length === 0 ? "だれも脱落しなかったので引き分け！" : "引き分け！"}</p>}
      {r.teamScores && <TeamTotals a={score("A")} b={score("B")} />}
      <WinLose
        state={state}
        me={me}
        scores={!g.teams && (g.kind === "gocha" || g.kind === "ghost" || g.kind === "kakehoi") ? g.scores : undefined}
        note={survival ? (id) => (g.out[id] === undefined ? "生き残り" : "脱落") : undefined}
      />
      {g.kind === "kakejan" &&
        g.groups.map((group, k) => (
          <section key={k} className="card sk-match">
            {group.sides.map((s, i) => (
              <div key={i} className="sk-side">
                <span className="who">
                  {sideName(state, s, g.teams)}
                  <small className="note">{s.wins}勝</small>
                </span>
                <span className="sk-row">
                  {s.played.map((c, j) => (
                    <span key={j} className={`sk-mini ${janWins(group, s, j) > 0 ? "win" : ""}`}>
                      <JanCardFace card={c} />
                    </span>
                  ))}
                </span>
              </div>
            ))}
          </section>
        ))}
      {(g.kind === "gocha" || g.kind === "ghost") && (
        <details className="card sk-review">
          <summary>問題と答えを見る</summary>
          <ol>
            {g.kind === "gocha"
              ? g.qs.slice(0, g.index + 1).map((q, i) => (
                  <li key={i}>
                    <small className="note">{q.hint}</small> {answerOf(q)}
                  </li>
                ))
              : g.qs.slice(0, g.index + 1).map((q, i) => (
                  <li key={i}>
                    <small className="note">{q.hint ?? q.note}</small> {q.type === "word" ? q.note : `仲間はずれは ${q.odd.map((x) => q.ghosts[x]).join("・")}`}
                  </li>
                ))}
          </ol>
        </details>
      )}
    </>
  );
}
