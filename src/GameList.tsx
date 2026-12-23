import { useEffect, useState } from "react";
import { bestOf, GAMES, KINDS, kindOf, type GameInfo, type Kind } from "./games";
import { listRules } from "./rules";

const LISTED = GAMES.filter((g) => g.available);

/**
 * Every game with its rules, opened from a button at the top left of every screen.
 * It only covers the screen of this phone: the room and the game underneath keep running.
 */
export default function GameList() {
  const [open, setOpen] = useState(false);

  // Opening adds a history entry, so the phone's back button closes the list instead of leaving the room.
  useEffect(() => {
    if (!open) return;
    const onPop = () => setOpen(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") history.back();
    };
    window.addEventListener("popstate", onPop);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (open) return <ListPanel onClose={() => history.back()} />;
  return (
    <button
      className="list-btn"
      aria-label="ゲーム一覧を見る"
      onClick={() => {
        history.pushState(null, "", location.href);
        setOpen(true);
      }}
    >
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path d="M4 6h2M10 6h10M4 12h2M10 12h10M4 18h2M10 18h10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      </svg>
      <span>ゲーム一覧</span>
    </button>
  );
}

function ListPanel({ onClose }: { onClose: () => void }) {
  const [kind, setKind] = useState<Kind | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const kinds = KINDS.filter((k) => !kind || k.id === kind);

  return (
    <div className="game-list" role="dialog" aria-modal="true" aria-label="ゲーム一覧">
      <header className="game-list-top">
        <div>
          <h2>
            ゲーム一覧<small>全{LISTED.length}種類</small>
          </h2>
          <button className="btn small" autoFocus onClick={onClose}>
            閉じる
          </button>
        </div>
      </header>
      <div className="game-list-body">
        <div className="moods">
          <button className={`pill ${kind === null ? "active" : ""}`} onClick={() => setKind(null)}>
            すべて
          </button>
          {KINDS.map((k) => (
            <button key={k.id} className={`pill ${kind === k.id ? "active" : ""}`} onClick={() => setKind(kind === k.id ? null : k.id)}>
              {k.label}
            </button>
          ))}
        </div>
        <p className="hint">ゲームをタップするとルールが見られます。</p>
        {kinds.map((k) => {
          const games = LISTED.filter((g) => kindOf(g.id) === k.id);
          return [
            <h3 key={k.id}>
              {k.label}（{games.length}）
            </h3>,
            ...games.map((g, i) => (
              <ListCard key={g.id} game={g} index={i} open={selected === g.id} onToggle={() => setSelected(selected === g.id ? null : g.id)} />
            )),
          ];
        })}
      </div>
    </div>
  );
}

function ListCard({ game, index, open, onToggle }: { game: GameInfo; index: number; open: boolean; onToggle: () => void }) {
  const [from, to] = bestOf(game.id);
  return (
    <div className={`game-card variant-${index % 3}`}>
      <button className="game-head" aria-expanded={open} onClick={onToggle}>
        <div>
          <div className="game-name">{game.name}</div>
          <div className="game-desc">{game.description}</div>
        </div>
        <div className="game-meta">
          {game.minMinutes === game.maxMinutes ? `${game.minMinutes}分` : `${game.minMinutes}〜${game.maxMinutes}分`}
          <span className="tag">
            おすすめ{from}〜{to}人
          </span>
          {game.team && <span className="tag">チーム戦OK</span>}
        </div>
      </button>
      {open && (
        <div className="game-list-rules">
          {listRules(game.id).map(({ label, lines }) => [
            label && <h4 key={`${label}-head`}>{label}</h4>,
            <ul key={label ?? "rules"}>
              {lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>,
          ])}
        </div>
      )}
    </div>
  );
}
