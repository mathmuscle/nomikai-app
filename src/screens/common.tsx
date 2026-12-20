import type { Player, RoomState } from "../../shared/types";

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

export function formatSec(ms: number): string {
  return (ms / 1000).toFixed(2);
}
