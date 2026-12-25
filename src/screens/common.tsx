import { useState, type ReactNode } from "react";
import type { GameType, Player, RoomState } from "../../shared/types";

export function PlayerChip({ player, me, note }: { player: Player; me: string; note?: string }) {
  return (
    <span className={`chip ${player.connected ? "" : "offline"} ${player.id === me ? "me" : ""}`}>
      {player.team && <span className={`team-dot team-${player.team}`}>{player.team}</span>}
      {player.name}
      {player.id === me && <small>（自分）</small>}
      {note && <small className="note">{note}</small>}
    </span>
  );
}

export function nameOf(state: RoomState, id: string): string {
  return state.players.find((p) => p.id === id)?.name ?? "（退出した人）";
}

/** How often this person has played a game in this room. */
export function playedCount(state: RoomState, me: string, gameId: string): number {
  return state.stats[me]?.games?.[gameId as GameType] ?? 0;
}

/** Shown on every game card, 0 included, so people can see what they haven't tried yet. */
export function PlayedCount({ count }: { count: number }) {
  return (
    <div className={`played ${count > 0 ? "some" : ""}`}>
      遊んだ回数 <strong>{count}回</strong>
    </div>
  );
}

export function formatSec(ms: number): string {
  return (ms / 1000).toFixed(2);
}

/** A button that moves everyone on and can't be undone: it asks first, in its own place, so one stray tap does nothing. */
export function ConfirmButton(props: { className: string; ask: string; yes: string; onConfirm: () => void; children: ReactNode }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button className={props.className} onClick={() => setAsking(true)}>
        {props.children}
      </button>
    );
  }
  return (
    <div className="confirm-ask card" role="group" aria-label={props.ask}>
      <p>{props.ask}</p>
      <div className="abort-buttons">
        <button className="btn danger" onClick={props.onConfirm}>
          {props.yes}
        </button>
        <button className="btn" onClick={() => setAsking(false)}>
          続ける
        </button>
      </div>
    </div>
  );
}
