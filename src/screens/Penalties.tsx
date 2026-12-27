import { useState } from "react";
import type { RoomProps } from "./RoomScreen";
import { nameOf } from "./common";
import type { Penalty } from "../../shared/types";
import { BIG_GROUP_PENALTIES } from "../../shared/room";
import { USUAL_MAX_PLAYERS } from "../../shared/types";
import { DrawStage, LastHands, METHOD_LABEL, Tickets, useDrawOver, useDrawSound } from "./PenaltyDraw";
import { CUSTOM_MAX, PENALTY_COUNT_CHOICES } from "../../shared/penalties";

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
      <h3 className="sticker-title tilt">罰ゲーム</h3>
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
        </div>
      ))}
      {mine && <PenaltyActions state={state} mine={mine} send={send} />}
    </section>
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
