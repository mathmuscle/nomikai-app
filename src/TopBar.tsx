import { useEffect, useRef, useState } from "react";
import type { GameType, RoomState } from "../shared/types";
import GameList from "./GameList";
import ScrollJump from "./ScrollJump";
import Stats from "./screens/Stats";

export interface TopBarRoom {
  state: RoomState;
  me: string;
  /** Takes the group to the settings of this game. */
  onPlay: (gameId: GameType) => void;
  /** Takes the group to 席替えチェンジ！. */
  onSeats: () => void;
}

type Tab = "games" | "stats";

/**
 * The buttons at the top of every screen: ゲーム一覧, 戦績 and the jumps to the top and bottom of the page.
 * The panel only covers the screen of this phone: the room and the game underneath keep running.
 * Outside a room (`room` is null) there are no results to show.
 */
export default function TopBar({ room }: { room: TopBarRoom | null }) {
  const [tab, setTab] = useState<Tab | null>(null);
  const open = tab !== null;
  // Going back takes a moment, and a second one would leave the room.
  const closing = useRef(false);
  const close = () => {
    if (closing.current) return;
    closing.current = true;
    history.back();
  };

  // Opening adds a history entry, so the phone's back button closes the panel instead of leaving the room.
  useEffect(() => {
    if (!open) return;
    const onPop = () => setTab(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("popstate", onPop);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Someone chose a game, or it is starting: show it on this phone too.
  const phase = room?.state.phase;
  const pickedAt = room?.state.pick?.at;
  const seen = useRef({ phase, pickedAt });
  useEffect(() => {
    const before = seen.current;
    seen.current = { phase, pickedAt };
    if (!open || !before.phase) return;
    const picked = pickedAt !== undefined && pickedAt !== before.pickedAt;
    const starting = phase !== before.phase && (phase === "ready" || phase === "playing" || phase === "seating");
    if (picked || starting) close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, pickedAt]);

  const show = (t: Tab) => {
    closing.current = false;
    history.pushState(null, "", location.href);
    setTab(t);
  };

  if (tab) return <Panel tab={room ? tab : "games"} onTab={setTab} room={room} onClose={close} />;
  return (
    <div className="top-bar">
      <button className="top-btn list-btn" aria-label="ゲーム一覧を見る" onClick={() => show("games")}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path d="M4 6h2M10 6h10M4 12h2M10 12h10M4 18h2M10 18h10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
        <span>ゲーム一覧</span>
      </button>
      {room && (
        <button className="top-btn stats-btn" aria-label="戦績を見る" onClick={() => show("stats")}>
          戦績
        </button>
      )}
      <ScrollJump />
    </div>
  );
}

function Panel({ tab, onTab, room, onClose }: { tab: Tab; onTab: (t: Tab) => void; room: TopBarRoom | null; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.scrollTo(0, 0);
  }, [tab]);

  return (
    <div className="panel" ref={box} role="dialog" aria-modal="true" aria-label={tab === "games" ? "ゲーム一覧" : "戦績"}>
      <header className="panel-top">
        <div>
          {room ? (
            <div className="panel-tabs">
              <button aria-pressed={tab === "games"} onClick={() => onTab("games")}>
                ゲーム一覧
              </button>
              <button aria-pressed={tab === "stats"} onClick={() => onTab("stats")}>
                戦績
              </button>
            </div>
          ) : (
            <h2>ゲーム一覧</h2>
          )}
          <button className="btn small" autoFocus onClick={onClose}>
            閉じる
          </button>
        </div>
      </header>
      <div className="panel-body">
        {tab === "stats" && room ? (
          <Stats state={room.state} me={room.me} />
        ) : (
          <GameList
            room={room}
            onPlay={(id) => {
              room?.onPlay(id);
              onClose();
            }}
            onSeats={() => {
              room?.onSeats();
              onClose();
            }}
          />
        )}
      </div>
      <ScrollJump box={box} />
    </div>
  );
}
