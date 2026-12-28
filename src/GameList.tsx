import { useState } from "react";
import { joinedPlayers } from "../shared/room";
import type { GameType, RoomState } from "../shared/types";
import { arrange, bestOf, DURATIONS, fitsBest, GAMES, kindOf, maxPlayersOf, type Duration, type GameInfo, type Order } from "./games";
import { GameLine, Menu, ShelfTabs, useKeepInView, type Shelf } from "./GameBrowse";
import { GameSearch, GameTags } from "./GameSearch";
import { listRules, SEAT_RULES } from "./rules";
import { FolderPicker, SaveButton, SavedView } from "./SavedGames";
import { PlayedCount, playedCount } from "./screens/common";
import { gameTitle } from "./screens/Entry";
import { fold, searchGames } from "./tags";
import type { TopBarRoom } from "./TopBar";

const LISTED = GAMES.filter((g) => g.available);
/** The last one stands for every bigger group: the games for 13 people take 30. */
const PEOPLE = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];

interface GameListProps {
  room: TopBarRoom | null;
  /** Open on the saved games instead of all of them. */
  savedFirst: boolean;
  onPlay: (id: GameType) => void;
  onSeats: () => void;
}

/** Every game with its rules, how often this person has played it, and a way to save it or go and play it. */
export default function GameList({ room, savedFirst, onPlay, onSeats }: GameListProps) {
  const [shelf, setShelf] = useState<Shelf>(savedFirst ? "saved" : null);
  const [duration, setDuration] = useState<Duration | null>(null);
  const [people, setPeople] = useState<number | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [query, setQueryText] = useState("");
  const setQuery = (q: string) => {
    setSelected(null);
    setQueryText(q);
  };
  const played = (id: string) => (room ? playedCount(room.state, room.me, id) : 0);
  const card = (g: GameInfo, place = "") => (
    <ListCard
      key={g.id}
      game={g}
      played={room ? played(g.id) : null}
      state={room?.state ?? null}
      open={selected === place + g.id}
      onToggle={() => setSelected(selected === place + g.id ? null : place + g.id)}
      onPlay={() => onPlay(g.id as GameType)}
      onTag={(q) => {
        setShelf(null);
        setQuery(q);
        // The panel scrolls, not the page.
        document.querySelector(".panel")?.scrollTo(0, 0);
      }}
    />
  );

  const search = <GameSearch query={query} onQuery={setQuery} />;
  const found = searchGames(query);
  if (found) {
    const seats = !query.includes("#") && SEAT_WORDS.some((w) => w.includes(fold(query)));
    return (
      <>
        {search}
        <div className="game-rows">
          <h4>見つかったゲーム（{found.length + (seats ? 1 : 0)}）</h4>
          {found.map((g) => card(g))}
        </div>
        {found.length === 0 && !seats && <p className="hint">見つかりませんでした。別の言葉か、#タグで探してみてください。</p>}
        {seats && <SeatCard room={room} onSeats={onSeats} />}
      </>
    );
  }

  const games = LISTED.filter(
    (g) => (!shelf || kindOf(g.id) === shelf) && (people === null || fitsBest(g.id, people)) && (duration === null || g.minMinutes <= duration),
  );
  return (
    <>
      {search}
      <ShelfTabs
        shelf={shelf}
        onShelf={(to) => {
          setSelected(null);
          setShelf(to);
        }}
      />
      {shelf === "saved" ? (
        <SavedView card={card} />
      ) : (
        <>
          <div className="menus">
            <Menu label="人数" value={people} onChange={setPeople} options={[[null, "全部"], ...PEOPLE.map((n): [number, string] => [n, n === 13 ? "13人〜" : `${n}人`])]} />
            <Menu label="遊べる時間" value={duration} onChange={setDuration} options={[[null, "全部"], ...DURATIONS.map((d): [Duration, string] => [d, `${d}分`])]} />
            <Menu
              label="並べ方"
              value={order}
              onChange={setOrder}
              options={[[null, "タイプ別"], ["short", "短い順"], ...(room ? [["fresh", "遊んでない順"] as [Order, string]] : [])]}
            />
          </div>
          <p className="hint browse-count">{games.length ? `${games.length}個。押すとルールが見られます。` : "この人数・時間・タイプに合うゲームはありません。"}</p>
          {arrange(games, order ?? "kind", played).map(({ id, label, games: list }) => (
            <div key={id} className="game-rows">
              {label && (
                <h4 className={`kind-${id}`}>
                  {label}（{list.length}）
                </h4>
              )}
              {list.map((g) => card(g))}
            </div>
          ))}
          {!shelf && <SeatCard room={room} onSeats={onSeats} />}
        </>
      )}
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
  /** null outside a room, where nothing is counted. */
  played: number | null;
  state: RoomState | null;
  open: boolean;
  onToggle: () => void;
  onPlay: () => void;
  onTag: (query: string) => void;
}) {
  const { game, played, state, open, onToggle, onPlay, onTag } = props;
  const [from, to] = bestOf(game.id);
  const [picking, setPicking] = useState(false);
  const card = useKeepInView(open);
  return (
    <div ref={card} className={`game-card row-card kind-${kindOf(game.id)} ${open ? "open" : ""}`}>
      <div className="game-line">
        <button className="game-head" aria-expanded={open} onClick={onToggle}>
          <GameLine
            game={game}
            open={open}
            side={
              played !== null ? (
                <PlayedCount count={played} />
              ) : (
                <span className="row-people">
                  {from}〜{to}人
                </span>
              )
            }
          />
          {open && (
            <div className="row-tags">
              <span className="tag">
                おすすめ{from}〜{to}人
              </span>
              {game.team && <span className="tag">チーム戦OK</span>}
            </div>
          )}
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
