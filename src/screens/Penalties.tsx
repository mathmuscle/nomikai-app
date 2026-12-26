import { useState } from "react";
import type { RoomProps } from "./RoomScreen";
import { nameOf } from "./common";
import type { Penalty } from "../../shared/types";
import { CUSTOM_MAX, PENALTY_COUNT_CHOICES } from "../../shared/penalties";

/** The penalties box on the result screen. The loser can change, drink, or decide their own. */
export default function Penalties({ state, me, send }: RoomProps) {
  const r = state.game!.result!;
  const mine = r.penalties.find((p) => p.playerId === me);
  if (r.penalties.length === 0) return null;
  return (
    <section className="card penalties">
      <h3 className="sticker-title tilt">罰ゲーム</h3>
      {r.losers.length > r.penalties.length && (
        <p className="hint">
          負けた人が{r.losers.length}人いるので、抽選で{r.penalties.length}人だけ
        </p>
      )}
      {r.penalties.map((p) => (
        <div key={p.playerId} className="penalty">
          <strong>{nameOf(state, p.playerId)}</strong>
          <span>{p.text}</span>
          {p.kind === "custom" && <small className="hint">自分で決めた罰ゲーム</small>}
        </div>
      ))}
      {mine && <PenaltyActions state={state} mine={mine} send={send} />}
    </section>
  );
}

/** 罰ゲームをする人数, for every game from now on. Anyone can change it. */
export function PenaltyCount({ state, send }: Pick<RoomProps, "state" | "send">) {
  const now = state.settings.penaltyCount ?? 0;
  return (
    <div className="field">
      <span>罰ゲームをする人数</span>
      <div className="segmented">
        {PENALTY_COUNT_CHOICES.map((n) => (
          <button key={n} className={now === n ? "active" : ""} aria-pressed={now === n} onClick={() => send({ type: "setSettings", settings: { penaltyCount: n } })}>
            {n === 0 ? "全員" : `${n}人`}
          </button>
        ))}
      </div>
      <p className="hint">{now === 0 ? "負けた人全員が罰ゲームをします。" : `負けた人が${now + 1}人以上いるときは、抽選で${now}人だけにします。`}</p>
    </div>
  );
}

/** What the person with a 罰ゲーム can do about it. Also used by ルーレット指名. */
export function PenaltyActions({ state, mine, send }: Pick<RoomProps, "state" | "send"> & { mine: Penalty }) {
  const [custom, setCustom] = useState(false);
  const [text, setText] = useState("");
  return (
    <div className="penalty-actions">
      {mine.kind === "random" && !mine.rerolled && (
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
