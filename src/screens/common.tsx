import { useEffect, useState, type ReactNode } from "react";
import { revealLast } from "../../shared/reveal";
import { SOLO_CODE } from "../../shared/solo";
import type { ClientMessage, GameType, Player, RoomState } from "../../shared/types";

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

/** 「A、B、C ほか9人」: names in one line that stays short however many people there are. */
export function fewNames(state: RoomState, ids: string[], max = 12): string {
  if (ids.length <= max) return ids.map((id) => nameOf(state, id)).join("、");
  const shown = Math.min(5, max);
  return `${ids.slice(0, shown).map((id) => nameOf(state, id)).join("、")} ほか${ids.length - shown}人`;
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
export function ConfirmButton(props: { className: string; ask: string; yes: string; no?: string; onConfirm: () => void; children: ReactNode }) {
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
          {props.no ?? "続ける"}
        </button>
      </div>
    </div>
  );
}

/** 部屋を出る: takes only this person off the room. ひとりで試す has nobody else to leave. */
export function LeaveButton({ state, send }: { state: RoomState; send: (msg: ClientMessage) => void }) {
  if (state.code === SOLO_CODE) return null;
  return (
    <ConfirmButton
      className="btn ghost small"
      ask="この部屋を出ますか？（あなたの名前がメンバーから消えて、トップに戻ります）"
      yes="部屋を出る"
      no="残る"
      onConfirm={() => send({ type: "leaveRoom" })}
    >
      自分だけ部屋を出る
    </ConfirmButton>
  );
}

/** 締め切る・ここで終わる: moves everyone on early, so it is for players only and asks first. */
export function CloseEarly(props: { state: RoomState; me: string; ask: string; yes: string; onConfirm: () => void; children: ReactNode }) {
  if (!props.state.game?.participants.includes(props.me)) return null;
  return (
    <ConfirmButton className="btn ghost" ask={props.ask} yes={props.yes} onConfirm={props.onConfirm}>
      {props.children}
    </ConfirmButton>
  );
}

/** 次へ on a shown answer or result. Nothing moves on by itself, so everyone can read and talk about it first. */
export function RevealNext(props: { state: RoomState; me: string; send: (msg: ClientMessage) => void; className?: string; children: ReactNode }) {
  const g = props.state.game!;
  if (!g.participants.includes(props.me)) return null;
  return (
    <button className={`btn primary big ${props.className ?? "stay"}`} onClick={() => props.send({ type: "revealNext" })}>
      {revealLast(g) ? "結果を見る" : props.children}
    </button>
  );
}

/** How long nothing must happen before others may move on for the person whose turn it is. */
const STALL_MS = 20_000;

/** True once `step` has stayed the same for a while. */
export function useStalled(step: string | number, ms = STALL_MS): boolean {
  const [stalledAt, setStalledAt] = useState<string | number | null>(null);
  useEffect(() => {
    const t = window.setTimeout(() => setStalledAt(step), ms);
    return () => window.clearTimeout(t);
  }, [step, ms]);
  return stalledAt === step;
}

/** Takes the turn of `who`. Shown to the other players only when that phone is offline or nothing has happened for a while. */
export function SkipButton(props: { state: RoomState; me: string; who: string; step: string | number; ms?: number; onSkip: () => void; children: ReactNode }) {
  const { state, me, who } = props;
  const stalled = useStalled(props.step, props.ms);
  const online = state.players.find((p) => p.id === who)?.connected ?? false;
  if (who === me || !state.game?.participants.includes(me) || (online && !stalled)) return null;
  return (
    <button className="btn ghost" onClick={props.onSkip}>
      {props.children}
    </button>
  );
}
