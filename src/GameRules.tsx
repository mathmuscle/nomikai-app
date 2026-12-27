import { specOf } from "../shared/room";
import type { RoomState } from "../shared/types";
import { rulesFor } from "./rules";
import { ChinchiroHands } from "./screens/ChinchiroHands";
import { gameSummary, gameTitle } from "./screens/Entry";

/** The rules of the game being played, with its settings: the same text as on the 準備OK screen. */
export default function GameRules({ state }: { state: RoomState }) {
  if (!state.game) return null;
  const spec = specOf(state.game);
  return (
    <>
      <h2 className="page-title">{gameTitle(spec)}</h2>
      <p className="summary">{gameSummary(spec)}</p>
      <section className="card">
        <h3 className="sticker-title tilt">ルール</h3>
        <ul className="ready-rules">
          {rulesFor(spec, state.game.participants.length, state.game.oneLoss).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>
      {spec.game === "chinchiro" && (
        <section className="card">
          <ChinchiroHands />
        </section>
      )}
      <p className="hint">見えているのはあなたのスマホだけです。ゲームは止まらずに進んでいます。</p>
    </>
  );
}
