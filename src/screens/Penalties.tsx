import { useState } from "react";
import type { RoomProps } from "./RoomScreen";
import { nameOf } from "./common";
import { CUSTOM_MAX } from "../../shared/penalties";

/** The penalties box on the result screen. The loser can change, drink, or decide their own. */
export default function Penalties({ state, me, send }: RoomProps) {
  const r = state.game!.result!;
  const mine = r.penalties.find((p) => p.playerId === me);
  const [custom, setCustom] = useState(false);
  const [text, setText] = useState("");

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
      {mine && (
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
      )}
    </section>
  );
}
