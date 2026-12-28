import { useEffect, useRef, useState } from "react";
import { serverNow } from "../clock";
import { playConfirm, playCymbal, playTap } from "../sound";
import type { RoomProps } from "./RoomScreen";
import { nameOf } from "./common";
import type { Penalty } from "../../shared/types";
import { BIG_GROUP_PENALTIES } from "../../shared/room";
import { USUAL_MAX_PLAYERS } from "../../shared/types";
import { DrawStage, LastHands, METHOD_LABEL, Tickets, useDrawOver, useDrawSound } from "./PenaltyDraw";
import { ADDED_MAX, allPenalties, chosenPenalties, cleanPenalty, CUSTOM_MAX, EXERCISE_PENALTIES, otherPenalties, PENALTY_COUNT_CHOICES, penaltyEndsAt, penaltySeconds, TALK_PENALTIES } from "../../shared/penalties";

/** The penalties box on the result screen. The loser can change, drink, or decide their own. */
export default function Penalties({ state, me, send }: RoomProps) {
  const r = state.game!.result!;
  const mine = r.penalties.find((p) => p.playerId === me);
  const over = useDrawOver(r.draw);
  useDrawSound(r.draw, over, me);
  if (r.draw && !over) return <DrawStage state={state} me={me} send={send} draw={r.draw} />;
  if (r.penalties.length === 0) return null;
  return (
    <section className="card penalties">
      <h3 className="sticker-title">罰ゲーム</h3>
      {r.draw && (
        <>
          <p className="hint">
            負けた{r.losers.length}人の中から、{METHOD_LABEL[r.draw.method!]}で{r.draw.count}人に決定！
          </p>
          {r.draw.tickets && <Tickets state={state} me={me} send={send} draw={r.draw} />}
          {r.draw.janken && <LastHands state={state} draw={r.draw} />}
        </>
      )}
      {r.penalties.map((p) => (
        <div key={p.playerId} className="penalty">
          <strong>{nameOf(state, p.playerId)}</strong>
          <span>{p.text}</span>
          {p.kind === "custom" && <small className="hint">自分で決めた罰ゲーム</small>}
          <PenaltyTimer key={p.text} penalty={p} send={send} />
        </div>
      ))}
      {mine && <PenaltyActions state={state} mine={mine} send={send} />}
    </section>
  );
}

/** 「30秒スタート」 for a 罰ゲーム with a time. Anyone can press it, and every phone counts down together. */
export function PenaltyTimer({ penalty, send }: { penalty: Penalty; send: RoomProps["send"] }) {
  const seconds = penaltySeconds(penalty);
  const { timerAt } = penalty;
  const [now, setNow] = useState(serverNow);
  const box = useRef<HTMLDivElement>(null);
  const endsAt = penaltyEndsAt(penalty);
  const on = timerAt !== undefined && now < endsAt;

  useEffect(() => {
    if (timerAt === undefined || serverNow() >= endsAt) return;
    setNow(serverNow());
    box.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    const t = window.setInterval(() => {
      const at = serverNow();
      setNow(at);
      if (at >= endsAt) window.clearInterval(t);
    }, 50);
    return () => window.clearInterval(t);
  }, [timerAt, endsAt]);

  // The number on the screen: 3, 2, 1 to get ready, then the seconds left.
  const ready = on && now < timerAt;
  const left = on ? Math.ceil(((ready ? timerAt : endsAt) - now) / 1000) : 0;
  const shown = useRef({ on, ready });
  useEffect(() => {
    const before = shown.current;
    shown.current = { on, ready };
    if (before.on && !on) playCymbal();
    else if (before.ready && !ready && on) playConfirm();
    else if (on && (ready || left <= 5)) playTap();
  }, [on, ready, left]);

  if (seconds === null) return null;
  return (
    <div ref={box} className={`penalty-timer ${on ? (ready ? "ready" : "running") : ""}`}>
      {on ? (
        <>
          <small>{ready ? "よーい…" : "そのままキープ！"}</small>
          <strong role="timer">{left}</strong>
        </>
      ) : (
        <>
          {timerAt !== undefined && <p className="penalty-done">{seconds}秒たちました。おつかれさま！</p>}
          <button className={`btn ${timerAt === undefined ? "primary" : "small"}`} data-sound="none" onClick={() => send({ type: "penaltyTimer", playerId: penalty.playerId })}>
            {timerAt === undefined ? `${seconds}秒スタート` : "もう一度はかる"}
          </button>
        </>
      )}
    </div>
  );
}

const PENALTY_GROUPS = [
  { label: "話す・ちょっとやる", texts: TALK_PENALTIES },
  { label: "体を動かす", texts: EXERCISE_PENALTIES },
];

/** 使う罰ゲーム: which ones can come up in this room. Anyone can change it. */
export function PenaltyChoice({ state, send }: Pick<RoomProps, "state" | "send">) {
  const [open, setOpen] = useState(false);
  const chosen = chosenPenalties(state.settings);
  const use = (texts: readonly string[], on: boolean) => send({ type: "usePenalties", texts: [...texts], on });
  return (
    <div className="field penalty-choice">
      <span>
        使う罰ゲーム（{chosen.length}/{allPenalties(state.settings).length}）
      </span>
      <p className="hint">
        {chosen.length ? "負けた人には、選んだ中からランダムで1つ出ます。" : "1つも選んでいないので、全部の中からランダムで1つ出ます。"}
      </p>
      <button className="btn small" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "一覧を閉じる" : "使う罰ゲームを選ぶ"}
      </button>
      {open &&
        PENALTY_GROUPS.map(({ label, texts }) => (
          <div key={label} className="field">
            <span>
              {label}（{texts.filter((p) => chosen.includes(p)).length}/{texts.length}）
            </span>
            <div className="row">
              <button className="btn small" aria-label={`${label}を全部入れる`} onClick={() => use(texts, true)}>
                全部入れる
              </button>
              <button className="btn small" aria-label={`${label}を全部外す`} onClick={() => use(texts, false)}>
                全部外す
              </button>
            </div>
            {texts.map((p) => (
              <label key={p} className="switch">
                <input type="checkbox" checked={chosen.includes(p)} onChange={(e) => use([p], e.target.checked)} />
                <span>{p}</span>
              </label>
            ))}
          </div>
        ))}
      {open && <AddedPenalties state={state} send={send} chosen={chosen} use={use} />}
      {open && (
        <button className="btn small" onClick={() => setOpen(false)}>
          一覧を閉じる
        </button>
      )}
    </div>
  );
}

/** 自分たちで追加: 罰ゲーム only this room has. Anyone can add, switch off or remove one. */
function AddedPenalties({ state, send, chosen, use }: Pick<RoomProps, "state" | "send"> & { chosen: string[]; use: (texts: string[], on: boolean) => void }) {
  const [text, setText] = useState("");
  const added = state.settings.penaltyAdded ?? [];
  const full = added.length >= ADDED_MAX;
  return (
    <div className="field">
      <span>自分たちで追加（{added.length}個）</span>
      {added.map((p) => (
        <div key={p} className="added-penalty">
          <label className="switch">
            <input type="checkbox" checked={chosen.includes(p)} onChange={(e) => use([p], e.target.checked)} />
            <span>{p}</span>
          </label>
          <button className="btn small" aria-label={`「${p}」を消す`} onClick={() => send({ type: "removePenalty", text: p })}>
            消す
          </button>
        </div>
      ))}
      {full ? (
        <p className="hint">追加できるのは{ADDED_MAX}個までです。</p>
      ) : (
        <form
          className="row custom-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!cleanPenalty(text)) return;
            send({ type: "addPenalty", text });
            setText("");
          }}
        >
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={CUSTOM_MAX} placeholder="例：一発ギャグ" aria-label="追加する罰ゲーム" />
          <button className="btn small mint" type="submit" disabled={!cleanPenalty(text)}>
            追加する
          </button>
        </form>
      )}
    </div>
  );
}

/** 罰ゲームをする人数. On the rules screen it is for the game about to start, in the lobby for every game without its own. Anyone can change it. */
export function PenaltyCount({ state, send }: Pick<RoomProps, "state" | "send">) {
  const game = state.phase === "ready" ? state.pendingGame!.game : null;
  const now = (game && state.settings.penaltyCounts?.[game]) ?? state.settings.penaltyCount ?? 0;
  const big = !!game && (state.ready?.participants.length ?? 0) > USUAL_MAX_PLAYERS;
  const choose = (n: number) => send(game ? { type: "penaltyCount", count: n } : { type: "setSettings", settings: { penaltyCount: n } });
  return (
    <div className="field">
      <span>罰ゲームをする人数</span>
      <div className="segmented penalty-count">
        {PENALTY_COUNT_CHOICES.map((n) => (
          <button key={n} className={now === n ? "active" : ""} aria-pressed={now === n} onClick={() => choose(n)}>
            {n === 0 ? "全員" : `${n}人`}
          </button>
        ))}
      </div>
      <p className="hint">
        {now === 0
          ? big
            ? `負けた人全員が罰ゲームをします。大人数なので${BIG_GROUP_PENALTIES}人までです。`
            : "負けた人全員が罰ゲームをします。"
          : `負けた人が${now + 1}人以上いたら、ルーレット・くじ引き・じゃんけんのどれかで${now}人に決めます。`}
        {!game && "ゲームごとに、始まる前のルール画面でも変えられます。"}
      </p>
    </div>
  );
}

/** What the person with a 罰ゲーム can do about it. Also used by ルーレット指名. */
export function PenaltyActions({ state, mine, send }: Pick<RoomProps, "state" | "send"> & { mine: Penalty }) {
  const [custom, setCustom] = useState(false);
  const [text, setText] = useState("");
  const others = otherPenalties(state.settings, mine.text, state.game?.result?.penalties.length ?? 0);
  return (
    <div className="penalty-actions">
      {mine.kind === "random" && !mine.rerolled && others.length > 0 && (
        <button className="btn small" onClick={() => send({ type: "reroll" })}>
          別のにする（1回だけ）
        </button>
      )}
      {state.settings.drinkMode && mine.kind !== "drink" && (
        <button className="btn small mint" onClick={() => send({ type: "penaltyDrink" })}>
          お酒を飲む
        </button>
      )}
      {!custom ? (
        <button className="btn small" onClick={() => setCustom(true)}>
          自分で決める
        </button>
      ) : (
        <form
          className="row custom-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) {
              send({ type: "penaltyCustom", text });
              setCustom(false);
              setText("");
            }
          }}
        >
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={CUSTOM_MAX} placeholder="例：一発ギャグ" autoFocus />
          <button className="btn small" type="submit" disabled={!text.trim()}>
            決定
          </button>
        </form>
      )}
    </div>
  );
}
