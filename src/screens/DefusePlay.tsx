// 爆弾解除: the time bomb with its clock and keypad, the explosion, and the result.

import { useEffect, useState, type ReactNode } from "react";
import type { RoomProps } from "./RoomScreen";
import { nameOf } from "./common";
import { Watching } from "./PartyPlay";
import { useMsLeft } from "./PartyPlay3";
import { useDue } from "./PartyPlay6";
import { canPressDefuse, DEFUSE_MS, DEFUSE_TRIES, defuseBlown, defuseBombOf } from "../../shared/party7";
import type { DefuseBomb, DefuseState } from "../../shared/types";
import { playBeep, playDefused, playExplosion, playOut } from "../sound";

const HURRY_MS = 30_000;
const PANIC_MS = 10_000;

// ---------------- The bomb ----------------

/** Segments a–g of an LED digit, on a 20×36 grid. */
const SEGMENTS = [
  "4,2 16,2 13,6 7,6",
  "18,4 18,17 14,14 14,8",
  "18,19 18,32 14,28 14,22",
  "7,30 13,30 16,34 4,34",
  "2,19 6,22 6,28 2,32",
  "2,4 6,8 6,14 2,17",
  "5,18 7,16 13,16 15,18 13,20 7,20",
];
const LIT = ["abcdef", "bc", "abged", "abgcd", "fgbc", "afgcd", "afgedc", "abc", "abcdefg", "abcdfg"];

function Led({ text }: { text: string }) {
  return (
    <span className="tb-led" role="img" aria-label={text}>
      {[...text].map((c, i) =>
        /\d/.test(c) ? (
          <svg key={i} viewBox="0 0 20 36" aria-hidden="true">
            {SEGMENTS.map((points, s) => (
              <polygon key={s} points={points} className={LIT[Number(c)].includes("abcdefg"[s]) ? "on" : ""} />
            ))}
          </svg>
        ) : (
          <svg key={i} className="dot" viewBox="0 0 8 36" aria-hidden="true">
            {c === ":" && <rect className="on" x="2" y="10" width="4" height="5" />}
            <rect className="on" x="2" y={c === ":" ? 22 : 30} width="4" height="5" />
          </svg>
        ),
      )}
    </span>
  );
}

/** 2:59, then 09.4 for the last ten seconds. */
function ledText(ms: number): string {
  if (ms < PANIC_MS) return (Math.ceil(ms / 100) / 10).toFixed(1).padStart(4, "0");
  const sec = Math.ceil(ms / 1000);
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

/** Dynamite, a burning fuse and an LED clock, with the code and the keys on the case. It beeps faster and faster. */
export function TimeBomb({ endsAt, children }: { endsAt: number; children: ReactNode }) {
  // The round has a few extra seconds at the start, when the clock stands at 3:00.
  const left = useMsLeft(endsAt);
  const shown = Math.min(left, DEFUSE_MS);
  const urgent = left <= PANIC_MS ? 2 : left <= HURRY_MS ? 1 : 0;
  const beat = left > DEFUSE_MS || left === 0 ? 0 : Math.ceil(left / [1000, 500, 250][urgent]);
  useEffect(() => {
    if (beat) playBeep(urgent);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beat]);
  return (
    <section className={`tb ${["", "hurry", "hurry panic"][urgent]}`}>
      <div className="tb-fuse" aria-hidden="true">
        <span className="tb-rope" style={{ width: `${(shown / DEFUSE_MS) * 100}%` }}>
          <svg className="tb-spark" viewBox="0 0 24 24">
            <polygon points="12,0 14.5,8 23,5 17,12 23,19 14.5,16 12,24 9.5,16 1,19 7,12 1,5 9.5,8" />
          </svg>
        </span>
      </div>
      <Dynamite>
        <Led text={ledText(shown)} />
      </Dynamite>
      {children}
    </section>
  );
}

function Dynamite({ children }: { children: ReactNode }) {
  return (
    <div className="tb-top">
      <div className="tb-sticks" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      {children}
    </div>
  );
}

/** The tries left. The last lamp going out sets the bomb off. */
export function Lamps({ misses }: { misses: number }) {
  const left = DEFUSE_TRIES - misses;
  return (
    <span className="tb-lamps">
      {left === 1 ? "次ミスで爆発！" : `残り${left}回`}
      {Array.from({ length: DEFUSE_TRIES }, (_, i) => (
        <i key={i} className={i < misses ? "off" : ""} aria-hidden="true" />
      ))}
    </span>
  );
}

/** The number being typed, the same on every phone. Each place is named the way the hints name it. */
export function CodeSlots({ draft }: { draft: string }) {
  return (
    <div className="tb-code" role="img" aria-label={`入力中の番号 ${draft || "なし"}`}>
      <span className="tb-from">左から</span>
      {[0, 1, 2, 3].map((i) => (
        <span key={i} className="tb-slot">
          <small>{i + 1}番目</small>
          <b className={draft[i] ? "filled" : ""}>{draft[i] ?? ""}</b>
        </span>
      ))}
    </div>
  );
}

const KEYS = ["1", "2", "3", "back", "4", "5", "6", "clear", "7", "8", "9", "0"];
const KEY_LABEL: Record<string, string> = { clear: "全部消す", back: "1つ消す" };

export function Keypad({ bomb, onKey, onTry }: { bomb: DefuseBomb; onKey: (key: string) => void; onTry: () => void }) {
  return (
    <>
      <div className="tb-keys">
        {KEYS.map((k) => (
          <button key={k} className={`btn ${KEY_LABEL[k] ? "small" : ""}`} disabled={!canPressDefuse(bomb, k)} onClick={() => onKey(k)}>
            {KEY_LABEL[k] ?? k}
          </button>
        ))}
      </div>
      {/* It follows the screen only when it can be pressed. Before that it would cover the keys. */}
      <button className={`btn primary big ${bomb.draft.length < 4 ? "" : "stay"}`} disabled={bomb.draft.length < 4} onClick={onTry}>
        このコードで解除
      </button>
    </>
  );
}

// ---------------- Play ----------------

export function DefusePlay({ state, me, send }: RoomProps) {
  const d = state.game!.defuse!;
  useDue(d.endsAt, send);
  const own = defuseBombOf(d, me);
  // Someone watching sees the first bomb's clock; both run out together.
  const main = own ?? d.bombs[0];
  const others = d.bombs.filter((b) => b !== main);
  const misses = d.bombs.reduce((n, b) => n + b.guesses.length, 0);
  useEffect(() => {
    if (misses) playOut();
  }, [misses]);
  return (
    <main className="page defuse">
      <h2 className="page-title">爆弾解除</h2>
      {own ? (
        <div className="card topic-card">
          <span className="sticker-title">あなたのヒント（声で伝えよう）</span>
          {(own.hints[me] ?? []).map((h) => (
            <strong key={h} className="secret-word">
              {h}
            </strong>
          ))}
        </div>
      ) : (
        <Watching />
      )}
      <TimeBomb endsAt={d.endsAt}>
        <CodeHead state={state} bomb={main} mine={!!own} />
        <CodeSlots draft={main.draft} />
        {own && <Keypad bomb={own} onKey={(key) => send({ type: "defuseKey", key })} onTry={() => send({ type: "defuseGuess", code: own.draft })} />}
        <Misses state={state} bomb={main} />
      </TimeBomb>
      {others.map((b) => (
        <section key={b.team ?? ""} className="tb other">
          <CodeHead state={state} bomb={b} />
          <CodeSlots draft={b.draft} />
          <Misses state={state} bomb={b} />
        </section>
      ))}
      <p className="hint">
        解除コードは4けたで、同じ数字は使われていません。
        {own?.team ? "コードはチームごとに別々。先に解除したチームの勝ちです。" : ""}
      </p>
    </main>
  );
}

function CodeHead({ state, bomb: b, mine }: { state: RoomProps["state"]; bomb: DefuseBomb; mine?: boolean }) {
  return (
    <p className="tb-head">
      {b.team && <span className={`team-dot team-${b.team}`}>{b.team}</span>}
      {b.team && <strong>{mine ? "あなたのチーム" : `チーム${b.team}`}</strong>}
      <span>{b.draft && b.draftBy ? `${nameOf(state, b.draftBy)} さんが入力中` : mine ? (b.team ? "" : "番号は誰でも押せます") : "まだ入力なし"}</span>
      <Lamps misses={b.guesses.length} />
    </p>
  );
}

function Misses({ state, bomb: b }: { state: RoomProps["state"]; bomb: DefuseBomb }) {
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

// ---------------- The end ----------------

const BRIEF_MS = 2_000;

/** The whole screen blows up, or the bomb switches off and shows its code. `brief` takes itself away. */
export function Blast({ safe, title = safe ? "解除成功！" : "ドカーン！", code, note, brief }: { safe: boolean; code?: string; title?: string; note?: string; brief?: boolean }) {
  const [gone, setGone] = useState(false);
  useEffect(() => {
    (safe ? playDefused : playExplosion)();
    if (!brief) return;
    const t = window.setTimeout(() => setGone(true), BRIEF_MS);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (gone) return null;
  return (
    <div className={`blast ${safe ? "safe" : ""}`} role="status">
      {!safe && (
        <svg className="blast-star" viewBox="-100 -100 200 200" aria-hidden="true">
          <polygon className="outer" points={STAR} />
          <polygon className="middle" points={STAR} />
          <polygon className="inner" points={STAR} />
        </svg>
      )}
      {code && (
        <div className="blast-bomb">
          <Dynamite>
            <Led text={code} />
          </Dynamite>
        </div>
      )}
      <strong>{title}</strong>
      {note && <span>{note}</span>}
    </div>
  );
}

/** A ragged 14-pointed star. */
const STAR = Array.from({ length: 28 }, (_, i) => {
  const r = i % 2 ? 58 : [98, 84, 92, 80][(i / 2) % 4];
  const a = (i * Math.PI) / 14;
  return `${(Math.sin(a) * r).toFixed(1)},${(-Math.cos(a) * r).toFixed(1)}`;
}).join(" ");

/** What happened to this phone's own bomb. Watching, any explosion counts. */
export function DefuseEnding({ defuse, me }: { defuse: DefuseState; me: string }) {
  const own = defuseBombOf(defuse, me);
  const solved = defuse.bombs.find((b) => b.solved);
  const blown = defuse.bombs.find(defuseBlown);
  if (own && !own.solved && solved) return <Blast safe={false} note={`チーム${solved.team}に先に解除された…`} />;
  if (solved) return <Blast safe code={solved.code} note={solved.team ? `チーム${solved.team}の勝ち` : undefined} />;
  if (own && blown && blown !== own) return <Blast safe title="セーフ！" note={`チーム${blown.team}の爆弾が爆発！`} />;
  return <Blast safe={false} note={blown ? `${blown.team ? `チーム${blown.team}が` : ""}3回まちがえた…` : "時間切れ…"} />;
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
