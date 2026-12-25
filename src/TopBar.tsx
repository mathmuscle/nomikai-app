import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import type { GameType, RoomState } from "../shared/types";
import GameList from "./GameList";
import GameRules from "./GameRules";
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

/** Lets the page under the bar open the list with a button of its own. */
export interface TopBarHandle {
  showGames: (savedFirst: boolean) => void;
}

type Tab = "rules" | "games" | "stats";

const TAB_NAMES: Record<Tab, string> = { rules: "ルール", games: "ゲーム一覧", stats: "戦績" };

/**
 * The buttons at the top of every screen: ゲーム一覧, 戦績 and the jumps to the top and bottom of the page.
 * During a game ルール comes first, so anyone who is lost can read the rules again.
 * The panel only covers the screen of this phone: the room and the game underneath keep running.
 * Outside a room (`room` is null) there are no results to show.
 */
export default function TopBar({ room, ref }: { room: TopBarRoom | null; ref?: Ref<TopBarHandle> }) {
  const [savedFirst, setSavedFirst] = useState(false);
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

  // Someone chose a game, or it is starting: show it on this phone too. Rules close when their game ends.
  const phase = room?.state.phase;
  const playing = phase === "playing";
  const pickedAt = room?.state.pick?.at;
  const seen = useRef({ phase, pickedAt });
  useEffect(() => {
    const before = seen.current;
    seen.current = { phase, pickedAt };
    if (!open || !before.phase) return;
    const picked = pickedAt !== undefined && pickedAt !== before.pickedAt;
    const starting = phase !== before.phase && (phase === "ready" || phase === "playing" || phase === "seating");
    const ended = tab === "rules" && !playing;
    if (picked || starting || ended) close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, pickedAt]);

  const show = (t: Tab, saved = false) => {
    closing.current = false;
    setSavedFirst(saved);
    history.pushState(null, "", location.href);
    setTab(t);
  };
  useImperativeHandle(ref, () => ({ showGames: (saved) => show("games", saved) }));

  if (tab) {
    const tabs: Tab[] = !room ? ["games"] : playing ? ["rules", "games", "stats"] : ["games", "stats"];
    return <Panel tab={tabs.includes(tab) ? tab : "games"} tabs={tabs} onTab={setTab} room={room} savedFirst={savedFirst} onClose={close} />;
  }
  return (
    <div className={playing ? "top-bar playing" : "top-bar"}>
      {playing && (
        <button className="top-btn rules-btn" aria-label="このゲームのルールを見る" onClick={() => show("rules")}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path d="M8 8.5a4 4 0 1 1 5.6 3.7c-1 .5-1.6 1.2-1.6 2.3v.5M12 20v.1" stroke="currentColor" strokeWidth="3.2" fill="none" strokeLinecap="round" />
          </svg>
          <span>ルール</span>
        </button>
      )}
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

interface PanelProps {
  tab: Tab;
  tabs: Tab[];
  onTab: (t: Tab) => void;
  room: TopBarRoom | null;
  savedFirst: boolean;
  onClose: () => void;
}

function Panel({ tab, tabs, onTab, room, savedFirst, onClose }: PanelProps) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.scrollTo(0, 0);
  }, [tab]);

  return (
    <div className="panel" ref={box} role="dialog" aria-modal="true" aria-label={TAB_NAMES[tab]}>
      <header className="panel-top">
        <div>
          {tabs.length > 1 ? (
            <div className="panel-tabs">
              {tabs.map((t) => (
                <button key={t} aria-pressed={tab === t} onClick={() => onTab(t)}>
                  {TAB_NAMES[t]}
                </button>
              ))}
            </div>
          ) : (
            <h2>{TAB_NAMES[tab]}</h2>
          )}
          <button className="btn small" autoFocus onClick={onClose}>
            閉じる
          </button>
        </div>
      </header>
      <div className="panel-body">
        {tab === "rules" && room ? (
          <GameRules state={room.state} />
        ) : tab === "stats" && room ? (
          <Stats state={room.state} me={room.me} />
        ) : (
          <GameList
            room={room}
            savedFirst={savedFirst}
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
