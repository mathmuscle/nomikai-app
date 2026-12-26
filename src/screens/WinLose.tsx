import { useState, type ReactNode } from "react";
import { USUAL_MAX_PLAYERS, type RoomState, type Team } from "../../shared/types";
import { nameOf } from "./common";

interface Props {
  state: RoomState;
  me: string;
  /** Shown beside the name, so nobody has to look their score up in a second list. */
  scores?: Record<string, number>;
  unit?: string;
  /** Instead of a plain score, when there is more to say. */
  note?: (id: string) => ReactNode;
  /** チーム戦: marks each name with its team. */
  teams?: Record<string, Team> | null;
}

/** In a big group only the top and yourself show until someone opens the list. */
const TOP_ROWS = 5;

/** Everyone in one list: winners first, losers last, with their scores. */
export function WinLose({ state, me, scores, unit = "点", note, teams }: Props) {
  const [all, setAll] = useState(false);
  const { winners, losers } = state.game!.result!;
  const group = (id: string) => (winners.includes(id) ? 0 : losers.includes(id) ? 2 : 1);
  const score = (id: string) => scores?.[id] ?? 0;
  const ids = [...state.game!.participants].sort((a, b) => group(a) - group(b) || score(b) - score(a));
  const folded = ids.length > USUAL_MAX_PLAYERS && !all;
  const shown = folded ? ids.filter((id, i) => i < TOP_ROWS || id === me) : ids;
  return (
    <>
    <ul className="ranking">
      {shown.map((id) => (
        <li key={id} className={`${winners.includes(id) ? "winner" : ""} ${losers.includes(id) ? "loser" : ""} ${id === me ? "me" : ""}`}>
          <span className="who">
            {teams?.[id] && <span className={`team-dot team-${teams[id]}`}>{teams[id]}</span>}
            {nameOf(state, id)}
            {note ? <> <small className="note">{note(id)}</small></> : scores && <> <small className="note">{score(id)}{unit}</small></>}
          </span>
          {winners.includes(id) && <span className="mark win">勝ち</span>}
          {losers.includes(id) && <span className="mark lose">負け</span>}
        </li>
      ))}
    </ul>
    {folded && (
      <button className="btn small" onClick={() => setAll(true)}>
        全員の結果を見る（{ids.length}人）
      </button>
    )}
    </>
  );
}
