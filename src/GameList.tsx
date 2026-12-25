import { useState } from "react";
import { joinedPlayers } from "../shared/room";
import type { GameType, RoomState } from "../shared/types";
import { bestOf, GAMES, KINDS, kindOf, maxPlayersOf, type GameInfo, type Kind } from "./games";
import { GameSearch, GameTags } from "./GameSearch";
import { listRules, SEAT_RULES } from "./rules";
import { FolderPicker, SaveButton, SavedView, useSavedCount } from "./SavedGames";
import { PlayedCount, playedCount } from "./screens/common";
import { gameTitle } from "./screens/Entry";
import { fold, searchGames } from "./tags";
import type { TopBarRoom } from "./TopBar";

const LISTED = GAMES.filter((g) => g.available);

interface GameListProps {
  room: TopBarRoom | null;
  /** Open on the saved games instead of all of them. */
  savedFirst: boolean;
  onPlay: (id: GameType) => void;
  onSeats: () => void;
}

/** Every game with its rules, how often this person has played it, and a way to save it or go and play it. */
export default function GameList({ room, savedFirst, onPlay, onSeats }: GameListProps) {
  const [savedOnly, setSavedOnly] = useState(savedFirst);
  const savedCount = useSavedCount();
  const [kind, setKind] = useState<Kind | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [query, setQueryText] = useState("");
  const setQuery = (q: string) => {
    setSelected(null);
    setQueryText(q);
  };
  const kinds = KINDS.filter((k) => !kind || k.id === kind);
  const card = (g: GameInfo, i: number, place = "") => (
    <ListCard
      key={g.id}
      game={g}
      index={i}
      played={room ? playedCount(room.state, room.me, g.id) : null}
      state={room?.state ?? null}
      open={selected === place + g.id}
      onToggle={() => setSelected(selected === place + g.id ? null : place + g.id)}
      onPlay={() => onPlay(g.id as GameType)}
      onTag={(q) => {
        setSavedOnly(false);
        setQuery(q);
        // The panel scrolls, not the page.
        document.querySelector(".panel")?.scrollTo(0, 0);
      }}
    />
  );

  const views = (
    <div className="list-views">
      {[false, true].map((saved) => (
        <button
          key={String(saved)}
          aria-pressed={savedOnly === saved}
          onClick={() => {
            setSelected(null);
            setSavedOnly(saved);
          }}
        >
          {saved ? `気になるゲーム（${savedCount}）` : "すべてのゲーム"}
        </button>
      ))}
    </div>
  );
  if (savedOnly) {
    return (
      <>
        {views}
        <SavedView card={card} />
      </>
    );
  }

  const search = (
    <>
      {views}
      <GameSearch query={query} onQuery={setQuery} />
    </>
  );
  const found = searchGames(query);
  if (found) {
    const seats = !query.includes("#") && SEAT_WORDS.some((w) => w.includes(fold(query)));
    return (
      <>
        {search}
        <h3>見つかったゲーム（{found.length + (seats ? 1 : 0)}）</h3>
        {found.length === 0 && !seats && <p className="hint">見つかりませんでした。別の言葉か、#タグで探してみてください。</p>}
        {seats && <SeatCard room={room} onSeats={onSeats} />}
        {found.map((g, i) => card(g, i))}
      </>
    );
  }

  return (
    <>
      {search}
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
      <p className="hint">
        全{LISTED.length}種類。タップするとルールが見られます。
        {room ? "回数は、この部屋であなたが遊んだ数です。" : "気になったら「保存」で残しておけます。"}
      </p>
      {!kind && <SeatCard room={room} onSeats={onSeats} />}
      {kinds.map((k) => {
        const games = LISTED.filter((g) => kindOf(g.id) === k.id);
        return [
          <h3 key={k.id}>
            {k.label}（{games.length}）
          </h3>,
          ...games.map((g, i) => card(g, i)),
        ];
      })}
    </>
  );
}

const SEAT_WORDS = ["席替えチェンジ", "せきがえチェンジ"].map(fold);

/** 席替えチェンジ！ has no winner, so it stands apart from the games. */
function SeatCard({ room, onSeats }: { room: TopBarRoom | null; onSeats: () => void }) {
  const [open, setOpen] = useState(false);
  const playing = room?.state.phase === "playing";
  return (
    <div className="game-card seat-card">
      <button className="game-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <div>
          <div className="game-name">席替えチェンジ！</div>
          <div className="game-desc">席をランダムに入れ替える。順番があるゲームは、その席の時計回りに</div>
        </div>
      </button>
      {open && (
        <div className="game-list-rules">
          {room && (
            <div className="list-play">
              <button className="btn primary" disabled={playing} onClick={onSeats}>
                {playing ? "ゲーム中は進めません" : "席替えに進む"}
              </button>
            </div>
          )}
          <ul>
            {SEAT_RULES.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Why the group can't go to this game now, or null when it can. */
function blocked(game: GameInfo, state: RoomState): string | null {
  if (state.phase === "playing") return "ゲーム中は進めません";
  // Leaving these screens puts people whose phones are offline on the bench.
  const benches = state.phase === "lobby" || state.phase === "result" || state.phase === "seating";
  const count = joinedPlayers(state).filter((id) => !benches || state.players.find((p) => p.id === id)?.connected).length;
  if (count < game.minPlayers) return `${game.minPlayers}人から遊べます（今は${count}人）`;
  const max = maxPlayersOf(game.id);
  if (count > max) return `${max}人まで遊べます（今は${count}人）`;
  return null;
}

function PlayButton({ game, state, onPlay }: { game: GameInfo; state: RoomState; onPlay: () => void }) {
  const problem = blocked(game, state);
  return (
    <div className="list-play">
      <button className="btn primary" disabled={!!problem} onClick={onPlay}>
        {problem ?? "このゲームに進む"}
      </button>
      {!problem && state.phase === "ready" && state.pendingGame && (
        <p className="hint">準備中の「{gameTitle(state.pendingGame)}」は取りやめになります。</p>
      )}
      {!problem && state.phase === "result" && <p className="hint">全員の結果画面が閉じます。</p>}
    </div>
  );
}

function ListCard(props: {
  game: GameInfo;
  index: number;
  /** null outside a room, where nothing is counted. */
  played: number | null;
  state: RoomState | null;
  open: boolean;
  onToggle: () => void;
  onPlay: () => void;
  onTag: (query: string) => void;
}) {
  const { game, index, played, state, open, onToggle, onPlay, onTag } = props;
  const [from, to] = bestOf(game.id);
  const [picking, setPicking] = useState(false);
  return (
    <div className={`game-card variant-${index % 3}`}>
      <div className="game-line">
        <button className="game-head" aria-expanded={open} onClick={onToggle}>
          <div>
            <div className="game-name">{game.name}</div>
            <div className="game-desc">{game.description}</div>
            {played !== null && <PlayedCount count={played} />}
          </div>
          <div className="game-meta">
            {game.minMinutes === game.maxMinutes ? `${game.minMinutes}分` : `${game.minMinutes}〜${game.maxMinutes}分`}
            <span className="tag">
              おすすめ{from}〜{to}人
            </span>
            {game.team && <span className="tag">チーム戦OK</span>}
          </div>
        </button>
        <SaveButton game={game} open={picking} onOpen={setPicking} />
      </div>
      {picking && <FolderPicker game={game} />}
      {open && (
        <div className="game-list-rules">
          <GameTags game={game} onTag={onTag} />
          {state && <PlayButton game={game} state={state} onPlay={onPlay} />}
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
