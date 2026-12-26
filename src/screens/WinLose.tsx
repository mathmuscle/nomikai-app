import type { ReactNode } from "react";
import type { RoomState } from "../../shared/types";
import { nameOf } from "./common";

interface Props {
  state: RoomState;
  me: string;
  /** Shown beside the name, so nobody has to look their score up in a second list. */
  scores?: Record<string, number>;
  unit?: string;
  /** Instead of a plain score, when there is more to say. */
  note?: (id: string) => ReactNode;
}

/** Everyone in one list: winners first, losers last, with their scores. */
export function WinLose({ state, me, scores, unit = "点", note }: Props) {
  const { winners, losers } = state.game!.result!;
  const group = (id: string) => (winners.includes(id) ? 0 : losers.includes(id) ? 2 : 1);
  const score = (id: string) => scores?.[id] ?? 0;
  const ids = [...state.game!.participants].sort((a, b) => group(a) - group(b) || score(b) - score(a));
  return (
    <ul className="ranking">
      {ids.map((id) => (
        <li key={id} className={`${winners.includes(id) ? "winner" : ""} ${losers.includes(id) ? "loser" : ""} ${id === me ? "me" : ""}`}>
          <span className="who">
            {nameOf(state, id)}
            {note ? <> <small className="note">{note(id)}</small></> : scores && <> <small className="note">{score(id)}{unit}</small></>}
          </span>
          {winners.includes(id) && <span className="mark win">勝ち</span>}
          {losers.includes(id) && <span className="mark lose">負け</span>}
        </li>
      ))}
    </ul>
  );
}
