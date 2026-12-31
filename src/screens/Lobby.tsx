import { useEffect, useState, type ReactNode } from "react";
import QRCode from "qrcode";
import type { RoomProps } from "./RoomScreen";
import { arrange, bestOf, DURATIONS, fitsBest, GAMES, kindOf, maxPlayersOf, recommend, suggest, type Duration, type GameInfo, type Order } from "../games";
import { GameLine, Menu, ShelfTabs, useKeepInView, type Shelf } from "../GameBrowse";
import { maxLosers, TARGET_MAX, TARGET_MIN } from "../../shared/timing";
import type { DaifugoRules, GameType, MahjongConfig, Mode, NgMode, Team, UmigameConfig } from "../../shared/types";
import { USUAL_MAX_PLAYERS } from "../../shared/types";
import { fitName, nameProblem } from "../../shared/name";
import { joinedPlayers, OMAKASE_MS } from "../../shared/room";
import { SOLO_CODE } from "../../shared/solo";
import { MINUTES_MAX, MINUTES_MIN } from "../../shared/shiritori";
import { BOMB_TILE_CHOICES, NG_MINUTE_CHOICES, NG_MODES, NG_SECRET_MIN, SURVEY_QUESTION_CHOICES, WOLF_MINUTE_CHOICES, WOLF_THREE_MIN, WOLF_TOPIC_CHOICES } from "../../shared/party";
import { MASH_SECOND_CHOICES, MATCH_ROUND_CHOICES, TEL_SECOND_CHOICES } from "../../shared/party3";
import { ECHO_ROUND_CHOICES, ECHO_ROUNDS } from "../../shared/rhythm";
import { KATAKANA_SECOND_CHOICES, katakanaSecondsFor } from "../../shared/katakana";
import { GESTURE_SECOND_CHOICES, KOKON_SECOND_CHOICES, NUMBER_MINUTE_CHOICES, QUIZ_QUESTION_CHOICES } from "../../shared/party2";
import { LADDER_QUESTION_CHOICES } from "../../shared/ladder";
import { PAINT_TEAM_CHOICES, paintTeamsFor } from "../../shared/paint";
import { KIETA_QUESTION_CHOICES } from "../../shared/kioku";
import { APPROX_QUESTION_CHOICES, STROOP_QUESTION_CHOICES } from "../../shared/party5";
import { ATO_QUESTION_CHOICES } from "../../shared/party6";
import { OYA_FROM } from "../../shared/party4";
import { isSkType, SK_CHOICES, SK_SECS, type SkType } from "../../shared/shinken";
import { TRAITOR_MISSION_CHOICES } from "../../shared/traitor";
import { DARENO_ROUND_CHOICES, darenoRoundsFor } from "../../shared/dareno";
import { DOTCHI_ROUND_CHOICES, dotchiRoundsFor } from "../../shared/dotchi";
import { HITOKOTO_ROUND_CHOICES, hitokotoRoundsFor } from "../../shared/hitokoto";
import { HOI_LAP_CHOICES, hoiLapsFor } from "../../shared/hoi";
import { DAIFUGO_RULE_KEYS, daifugoRules } from "../../shared/daifugo";
import { HANDS_MAX, MAHJONG_LAP_CHOICES, mahjongConfig, shareHands } from "../../shared/mahjong";
import { DAIFUGO_RULE_GROUPS, DAIFUGO_RULES, daifugoRulesOn, defuseRules, gestureScoreRule, katakanaScoreRule, hitokotoScoreRule, jankenRules, kujiRules, MAHJONG_BASICS, MAHJONG_LAPS, MAHJONG_OPTIONS, NG_MODE_NAMES, ngRules, wolfRules, pittariRules, RULES, scoreRule, skRules, shiritoriRules, stackRules, TIMING_TEAM_RULE, UMIGAME_LENGTHS, umigameRules, teamGameRules } from "../rules";
import { SeatLink, useShuffling } from "./Seating";
import { useSavedIds } from "../SavedGames";
import { GameSearch, GameTags } from "../GameSearch";
import { searchGames } from "../tags";
import { PenaltyChoice, PenaltyCount } from "./Penalties";
import Stats from "./Stats";
import { LeaveButton, PlayedCount, playedCount, PlayerChip } from "./common";

type LobbyTab = "members" | "stats";

/** 待合室: invite people, set names and teams, then move on to the participation check. */
export default function Lobby({ state, me, send }: RoomProps) {
  const [tab, setTab] = useState<LobbyTab>("members");
  const self = state.players.find((p) => p.id === me)!;

  return (
    <main className="page lobby">
      <header className="room-header">
        <div className="room-tag">
          <span>ROOM</span>
          <strong>{state.code === SOLO_CODE ? "ひとりで試す" : state.code}</strong>
        </div>
        <button className="member-count" onClick={() => setTab("members")}>
          {state.players.length}人
        </button>
      </header>

      {tab === "members" && (
        <>
          {state.code !== SOLO_CODE && <Invite code={state.code} />}
          <section className="card">
            <h3 className="sticker-title">メンバー</h3>
            <div className="chips">
              {state.players.map((p) => (
                <PlayerChip key={p.id} player={p} me={me} />
              ))}
            </div>
          </section>
          <SeatLink state={state} me={me} send={send} />
          <MyPanel name={self.name} team={self.team} send={send} />
          <section className="card">
            <label className="switch">
              <input
                type="checkbox"
                checked={state.settings.drinkMode}
                onChange={(e) => send({ type: "setSettings", settings: { drinkMode: e.target.checked } })}
              />
              <span>罰ゲームで「お酒を飲む」を選べる</span>
            </label>
            <p className="hint">負けた人は、出た罰ゲームの代わりに「お酒を飲む」を選べます。オフにすると選べません。</p>
            <PenaltyChoice state={state} send={send} />
            <PenaltyCount state={state} send={send} />
          </section>
          <LeaveButton state={state} send={send} />
        </>
      )}

      {tab === "stats" && <Stats state={state} me={me} />}

      <nav className="bottom-tabs">
        {(
          [
            ["members", "メンバー"],
            ["stats", "戦績"],
          ] as [LobbyTab, string][]
        ).map(([id, label]) => (
          <button key={id} className={tab === id ? "active" : ""} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
        <button className="go" onClick={() => send({ type: "openEntry", sameGame: false })}>
          ゲームを始める
        </button>
      </nav>
    </main>
  );
}

/** A folded 招待QR for people who arrive after the games have started. */
export function InviteToggle({ code }: { code: string }) {
  const [open, setOpen] = useState(false);
  if (code === SOLO_CODE) return null;
  return (
    <div className="invite-toggle">
      <button className="btn ghost" onClick={() => setOpen(!open)}>
        {open ? "招待QRを閉じる" : "遅れて来た人を呼ぶ（招待QR）"}
      </button>
      {open && <Invite code={code} />}
    </div>
  );
}

function Invite({ code }: { code: string }) {
  const url = `${location.origin}/r/${code}`;
  const [qr, setQr] = useState<string>("");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    QRCode.toDataURL(url, { width: 480, margin: 1 }).then(setQr);
  }, [url]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };
  return (
    <section className="card invite">
      <h3 className="sticker-title">友だちを呼ぶ</h3>
      {qr && <img src={qr} alt="部屋のQRコード" />}
      <p className="hint">カメラでQRコードを読み取ると参加できます</p>
      <button className="btn small" onClick={copy}>
        {copied ? "コピーしました" : "リンクをコピー"}
      </button>
    </section>
  );
}

function MyPanel({ name, team, send }: { name: string; team: Team | null; send: RoomProps["send"] }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);
  const problem = nameProblem(value);
  useEffect(() => setValue(name), [name]);
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (problem) return;
    const n = fitName(value);
    if (n) {
      send({ type: "setName", name: n });
      localStorage.setItem("nomikai:name", n);
    }
    setEditing(false);
  };
  return (
    <section className="card">
      <h3 className="sticker-title">自分</h3>
      {editing ? (
        <form className="row" onSubmit={save}>
          <input value={value} onChange={(e) => setValue(e.target.value)} autoFocus />
          <button className="btn small" type="submit" disabled={!!problem}>
            保存
          </button>
          {problem && (
            <p className="hint error-text" role="alert">
              {problem}
            </p>
          )}
        </form>
      ) : (
        <div className="row">
          <strong className="my-name">{name}</strong>
          <button className="btn small ghost" onClick={() => setEditing(true)}>
            名前を変える
          </button>
        </div>
      )}
      <div className="team-picker">
        <span>チーム</span>
        {([null, "A", "B"] as (Team | null)[]).map((t) => (
          <button
            key={t ?? "none"}
            className={`btn small team-btn ${t ? `team-${t}` : ""} ${team === t ? "selected" : ""}`}
            onClick={() => send({ type: "setTeam", team: t })}
          >
            {t ? `チーム${t}` : "なし"}
          </button>
        ))}
        <button className="btn small mint" onClick={() => send({ type: "shuffleTeams" })}>
          全員をランダムに分ける
        </button>
      </div>
    </section>
  );
}

/** 今のおすすめ for these people, in sets of three. The same on every phone, and different after each game. */
export function suggestFor(state: RoomProps["state"], joined: string[], exclude?: string): GameInfo[][] {
  const playedByGroup = (id: string) => Math.max(0, ...joined.map((p) => playedCount(state, p, id)));
  const rounds = Math.max(0, ...joined.map((p) => state.stats[p]?.played ?? 0));
  return suggest(joined.length, `${state.code}:${rounds}`, playedByGroup, exclude);
}

/** ゲーム選び: recommends games for the people who chose to play. */
export function GamePicker({ state, me, send }: RoomProps) {
  const [duration, setDuration] = useState<Duration | null>(null);
  const [shelf, setShelf] = useState<Shelf>(null);
  const [order, setOrder] = useState<Order | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  // A suggested game is in the list below too: this one is open in the suggestions.
  const [openSuggested, setOpenSuggested] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const saved = useSavedIds();
  const [query, setQueryText] = useState("");
  const playing = joinedPlayers(state).length;
  // A game anyone chose in ゲーム一覧, or drew with おまかせ, stands above the filters on every phone, already open.
  const pick = state.pick;
  const jumped = pick ? GAMES.find((g) => g.id === pick.game) : undefined;
  const jumpFits = !!jumped && playing >= jumped.minPlayers && playing <= maxPlayersOf(jumped.id);
  useEffect(() => {
    if (!pick) return;
    setSelected(pick.game);
    setOpenSuggested(null);
    setQueryText("");
    window.scrollTo(0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pick?.at]);
  const spinning = useShuffling(pick?.omakase ? pick.at : undefined, OMAKASE_MS);
  const games = recommend(duration, playing, shelf === "saved" ? null : shelf).filter((g) => g.id !== jumped?.id && (shelf !== "saved" || saved.has(g.id)));
  const sets = suggestFor(state, joinedPlayers(state), jumped?.id);
  const suggested = sets.length ? sets[page % sets.length] : [];
  // おまかせ: this phone draws the game, and the room shows the draw on every phone.
  const pool = games.filter((g) => g.available);
  const omakase = () => {
    if (pool.length && !spinning) send({ type: "openSelect", game: pool[Math.floor(Math.random() * pool.length)].id as GameType, omakase: true });
  };

  const toggle = (id: string) => {
    setOpenSuggested(null);
    setSelected(selected === id ? null : id);
  };

  const setQuery = (q: string) => {
    setSelected(null);
    setOpenSuggested(null);
    setQueryText(q);
  };
  // Tags are tapped far down the page, and their games are listed at the top.
  const searchTag = (tag: string) => {
    setQuery(tag);
    window.scrollTo(0, 0);
  };
  const found = searchGames(query);
  const canPlay = (g: GameInfo) => playing >= g.minPlayers && playing <= maxPlayersOf(g.id);

  const head = (
    <>
      <div className="picker-head">
        <h2 className="page-title">何して遊ぶ？</h2>
        <p className="summary">{playing}人で遊ぶ</p>
      </div>
      {playing > USUAL_MAX_PLAYERS && (
        <p className="hint">
          {USUAL_MAX_PLAYERS + 1}人以上で遊べるゲームだけ出ています。見学する人を決めて{USUAL_MAX_PLAYERS}人以下にすると、ほかのゲームも選べます。
        </p>
      )}
      <GameSearch query={query} onQuery={setQuery} />
    </>
  );
  if (spinning) {
    return (
      <section className="picker">
        <h2 className="page-title">何して遊ぶ？</h2>
        <SpinningNames names={GAMES.filter((g) => g.available && canPlay(g)).map((g) => g.name)} />
      </section>
    );
  }
  if (found) {
    const playable = found.filter(canPlay);
    const tooFewOrMany = found.filter((g) => !canPlay(g));
    return (
      <section className="picker">
        {head}
        <div className="game-rows">
          <h4>見つかったゲーム（{playable.length}）</h4>
          {found.length === 0 && <p className="hint">見つかりませんでした。別の言葉か、#タグで探してみてください。</p>}
          {playable.map((g) => (
            <GameCard
              key={g.id}
              game={g}
              open={selected === g.id}
              onOpen={() => toggle(g.id)}
              onTag={searchTag}
              playerCount={playing}
              played={playedCount(state, me, g.id)}
              state={state}
              send={send}
            />
          ))}
        </div>
        {tooFewOrMany.length > 0 && (
          <div className="game-rows">
            <h4>{playing}人では遊べないゲーム</h4>
            <ul className="not-now">
              {tooFewOrMany.map((g) => (
                <li key={g.id}>
                  {g.name}（{g.minPlayers}〜{maxPlayersOf(g.id)}人）
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    );
  }

  return (
    <section className="picker">
      {head}
      {jumped && (
        <>
          <p className="label">{pick?.omakase ? "おまかせで決まったゲーム" : "一覧で選んだゲーム"}</p>
          {jumpFits ? (
            <GameCard
              game={jumped}
              open={selected === jumped.id}
              onOpen={() => toggle(jumped.id)}
              onTag={searchTag}
              playerCount={playing}
              played={playedCount(state, me, jumped.id)}
              state={state}
              send={send}
            />
          ) : (
            <p className="hint">
              {jumped.name}は{jumped.minPlayers}〜{maxPlayersOf(jumped.id)}人で遊べます。
            </p>
          )}
          <h3 className="picker-more">ほかのゲーム</h3>
        </>
      )}
      {suggested.length > 0 && (
        <div className="suggest">
          <div className="suggest-head">
            <h3 className="sticker-title">今のおすすめ</h3>
            {sets.length > 1 && (
              <button
                className="btn small"
                onClick={() => {
                  setPage((page + 1) % sets.length);
                  setOpenSuggested(null);
                }}
              >
                ほかを見る
              </button>
            )}
          </div>
          {suggested.map((g) => (
            <GameCard
              key={g.id}
              game={g}
              open={openSuggested === g.id}
              onOpen={() => {
                setSelected(null);
                setOpenSuggested(openSuggested === g.id ? null : g.id);
              }}
              onTag={searchTag}
              playerCount={playing}
              played={playedCount(state, me, g.id)}
              state={state}
              send={send}
            />
          ))}
        </div>
      )}

      <h3 className="picker-more">自分で選ぶ</h3>
      <ShelfTabs
        shelf={shelf}
        onShelf={(to) => {
          setSelected(null);
          setShelf(to);
        }}
      />
      <div className="menus">
        <Menu label="遊べる時間" value={duration} onChange={setDuration} options={[[null, "全部"], ...DURATIONS.map((d): [Duration, string] => [d, `${d}分`])]} />
        <Menu
          label="並べ方"
          value={order}
          onChange={setOrder}
          options={[
            [null, "タイプ別"],
            ["short", "短い順"],
            ["fresh", "遊んでない順"],
          ]}
        />
      </div>

      {games.length > 0 && (
        <div className="omakase">
          <button className="btn primary" onClick={omakase}>
            この{games.length}個からおまかせ
          </button>
          <p className="hint">決まったゲームは全員のスマホに出ます。</p>
        </div>
      )}

      {games.length === 0 && (
        <p className="hint">
          {shelf === "saved" && saved.size === 0
            ? "まだ保存したゲームがありません。画面上の「ゲーム一覧」で「保存」を押すと、ここに出ます。"
            : `この時間・人数・タイプで遊べる${shelf === "saved" ? "気になる" : ""}ゲームはありません。`}
        </p>
      )}
      {arrange(games, order ?? "kind", (id) => playedCount(state, me, id)).map(({ id, label, games: list }) => (
        <div key={id} className="game-rows">
          {label && (
            <h4 className={`kind-${id}`}>
              {label}（{list.length}）
            </h4>
          )}
          {list.map((g) => (
            <GameCard
              key={g.id}
              game={g}
              open={selected === g.id}
              onOpen={() => toggle(g.id)}
              onTag={searchTag}
              playerCount={playing}
              played={playedCount(state, me, g.id)}
              state={state}
              send={send}
            />
          ))}
        </div>
      ))}
      <InviteToggle code={state.code} />
    </section>
  );
}

/** おまかせ: names flash by until the draw ends. The game itself is already decided. */
function SpinningNames({ names }: { names: string[] }) {
  const [at, setAt] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setAt((i) => i + 1 + Math.floor(Math.random() * Math.max(1, names.length - 1))), 110);
    return () => window.clearInterval(t);
  }, [names.length]);
  return (
    <div className="card omakase-card" role="status" aria-label="おまかせで選んでいます">
      <span className="sticker-title">次のゲームは…</span>
      <strong aria-hidden="true">{names[at % names.length]}</strong>
    </div>
  );
}

/** Two lines per game, so many fit on a screen. The full description and the settings show when it is opened. */
function GameCard(props: {
  game: GameInfo;
  open: boolean;
  onOpen: () => void;
  onTag: (query: string) => void;
  playerCount: number;
  played: number;
  state: RoomProps["state"];
  send: RoomProps["send"];
}) {
  const { game, open, onOpen } = props;
  const [from, to] = bestOf(game.id);
  const card = useKeepInView(open);
  return (
    <div ref={card} className={`game-card row-card kind-${kindOf(game.id)} ${open ? "open" : ""}`}>
      <button className="game-head" aria-expanded={open} onClick={onOpen}>
        <GameLine game={game} open={open} side={<PlayedCount count={props.played} />} />
        {open && (
          <div className="row-tags">
            <span className={`tag ${fitsBest(game.id, props.playerCount) ? "best" : ""}`}>
              おすすめ{from}〜{to}人
            </span>
            {game.team && <span className="tag">チーム戦OK</span>}
          </div>
        )}
      </button>
      {open && <GameTags game={game} onTag={props.onTag} />}
      {open && game.id === "timing" && <TimingSetup playerCount={props.playerCount} state={props.state} send={props.send} />}
      {open && game.id === "shiritori" && <ShiritoriSetup state={props.state} send={props.send} />}
      {open && game.id === "bomb" && (
        <ChoiceSetup
          label="マスの数" choices={BOMB_TILE_CHOICES} initial={16} suffix="マス"
          hint={RULES.bomb}
          onStart={(tiles) => props.send({ type: "selectGame", game: "bomb", config: { tiles } })}
        />
      )}
      {open && game.id === "wordwolf" && <WolfSetup state={props.state} send={props.send} />}
      {open && game.id === "ngword" && (
        <NgSetup state={props.state} send={props.send} />
      )}
      {open && game.id === "number" && (
        <ChoiceSetup
          label="話し合う時間" choices={NUMBER_MINUTE_CHOICES} initial={3} suffix="分"
          hint={RULES.number}
          onStart={(minutes) => props.send({ type: "selectGame", game: "number", config: { minutes } })}
        />
      )}
      {open && game.id === "kokon" && (
        <ChoiceSetup
          label="1人の持ち時間" choices={KOKON_SECOND_CHOICES} initial={8} suffix="秒"
          hint={RULES.kokon}
          onStart={(seconds) => props.send({ type: "selectGame", game: "kokon", config: { seconds } })}
        />
      )}
      {open && game.id === "gesture" && <ModeChoiceSetup state={props.state} send={props.send}
        label="1人の持ち時間" choices={GESTURE_SECOND_CHOICES} initial={60} suffix="秒"
        hint={RULES.gesture}
        rule={gestureScoreRule}
        onStart={(seconds, mode) => props.send({ type: "selectGame", game: "gesture", config: { seconds, mode } })}
      />}
      {open && game.id === "katakana" && <ModeChoiceSetup state={props.state} send={props.send}
        label="1人の持ち時間" choices={KATAKANA_SECOND_CHOICES} initial={katakanaSecondsFor(joinedPlayers(props.state).length)} suffix="秒"
        hint={RULES.katakana}
        rule={katakanaScoreRule}
        onStart={(seconds, mode) => props.send({ type: "selectGame", game: "katakana", config: { seconds, mode } })}
      />}
      {open && game.id === "hitokoto" && <ModeChoiceSetup state={props.state} send={props.send}
        label="1人が演じる回数" choices={HITOKOTO_ROUND_CHOICES} initial={hitokotoRoundsFor(joinedPlayers(props.state).length)} suffix="回ずつ"
        hint={RULES.hitokoto}
        rule={hitokotoScoreRule}
        onStart={(rounds, mode) => props.send({ type: "selectGame", game: "hitokoto", config: { rounds, mode } })}
      />}
      {open && game.id === "dotchi" && (
        <ChoiceSetup
          label="1人が主役になる回数" choices={DOTCHI_ROUND_CHOICES} initial={dotchiRoundsFor(joinedPlayers(props.state).length)} suffix="回"
          hint={RULES.dotchi}
          onStart={(rounds) => props.send({ type: "selectGame", game: "dotchi", config: { rounds } })}
        />
      )}
      {open && game.id === "dareno" && (
        <ChoiceSetup
          label="お題の数" choices={DARENO_ROUND_CHOICES} initial={darenoRoundsFor(joinedPlayers(props.state).length)} suffix="つ"
          hint={RULES.dareno}
          onStart={(rounds) => props.send({ type: "selectGame", game: "dareno", config: { rounds } })}
        />
      )}
      {open && game.id === "quiz" && <ModeChoiceSetup state={props.state} send={props.send}
        label="問題数" choices={QUIZ_QUESTION_CHOICES} initial={5} suffix="問"
        hint={RULES.quiz}
        onStart={(questions, mode) => props.send({ type: "selectGame", game: "quiz", config: { questions, mode } })}
      />}
      {open && game.id === "match" && <ModeChoiceSetup state={props.state} send={props.send}
        label="問題数" choices={MATCH_ROUND_CHOICES} initial={3} suffix="問"
        hint={RULES.match}
        onStart={(rounds, mode) => props.send({ type: "selectGame", game: "match", config: { rounds, mode } })}
      />}
      {open && game.id === "mash" && <ModeChoiceSetup state={props.state} send={props.send}
        label="連打する時間" choices={MASH_SECOND_CHOICES} initial={10} suffix="秒"
        hint={RULES.mash}
        onStart={(seconds, mode) => props.send({ type: "selectGame", game: "mash", config: { seconds, mode } })}
      />}
      {open && game.id === "liar" && (
        <SimpleSetup
          hint={RULES.liar}
          onStart={() => props.send({ type: "selectGame", game: "liar", config: { statements: 3 } })}
        />
      )}
      {open && game.id === "tel" && (
        <ChoiceSetup
          label="1人が描く時間" choices={TEL_SECOND_CHOICES} initial={60} suffix="秒"
          hint={RULES.tel}
          onStart={(seconds) => props.send({ type: "selectGame", game: "tel", config: { seconds } })}
        />
      )}
      {open && game.id === "yamanote" && (
        <SimpleSetup
          hint={RULES.yamanote}
          onStart={() => props.send({ type: "selectGame", game: "yamanote", config: {} })}
        />
      )}
      {open && game.id === "yubi" && (
        <SimpleSetup
          hint={RULES.yubi}
          onStart={() => props.send({ type: "selectGame", game: "yubi", config: {} })}
        />
      )}
      {open && game.id === "roulette" && (
        <SimpleSetup
          hint={RULES.roulette}
          onStart={() => props.send({ type: "selectGame", game: "roulette", config: {} })}
        />
      )}
      {open && game.id === "hilo" && (
        <SimpleSetup
          hint={RULES.hilo}
          onStart={() => props.send({ type: "selectGame", game: "hilo", config: {} })}
        />
      )}
      {open && game.id === "kuji" && <KujiSetup state={props.state} send={props.send} />}
      {open && game.id === "janken" && <JankenSetup playerCount={props.playerCount} send={props.send} />}
      {open && game.id === "poker" && (
        <SimpleSetup
          hint={RULES.poker}
          onStart={() => props.send({ type: "selectGame", game: "poker", config: {} })}
        />
      )}
      {open && game.id === "chicken" && (
        <SimpleSetup
          hint={RULES.chicken}
          onStart={() => props.send({ type: "selectGame", game: "chicken", config: {} })}
        />
      )}
      {open && game.id === "chinchiro" && (
        <SimpleSetup
          hint={RULES.chinchiro}
          onStart={() => props.send({ type: "selectGame", game: "chinchiro", config: {} })}
        />
      )}
      {open && game.id === "warai" && (
        <ModeSetup
          state={props.state} send={props.send} hint={(mode) => teamGameRules("warai", mode)}
          onStart={(mode) => props.send({ type: "selectGame", game: "warai", config: { mode } })}
        />
      )}
      {open && game.id === "stealth" && (
        <SimpleSetup
          hint={RULES.stealth}
          onStart={() => props.send({ type: "selectGame", game: "stealth", config: {} })}
        />
      )}
      {open && game.id === "king" && (
        <SimpleSetup
          hint={RULES.king}
          onStart={() => props.send({ type: "selectGame", game: "king", config: {} })}
        />
      )}
      {open && game.id === "relay" && (
        <ModeSetup
          state={props.state} send={props.send} hint={(mode) => teamGameRules("relay", mode)}
          onStart={(mode) => props.send({ type: "selectGame", game: "relay", config: { mode } })}
        />
      )}
      {open && game.id === "nyokki" && (
        <SimpleSetup
          hint={RULES.nyokki}
          onStart={() => props.send({ type: "selectGame", game: "nyokki", config: {} })}
        />
      )}
      {open && game.id === "banana" && (
        <SimpleSetup
          hint={RULES.banana}
          onStart={() => props.send({ type: "selectGame", game: "banana", config: {} })}
        />
      )}
      {open && game.id === "unubore" && (
        <SimpleSetup
          hint={RULES.unubore}
          onStart={() => props.send({ type: "selectGame", game: "unubore", config: {} })}
        />
      )}
      {open && game.id === "approx" && (
        <ModeChoiceSetup
          state={props.state} send={props.send}
          label="問題の数" choices={APPROX_QUESTION_CHOICES} initial={3} suffix="問"
          hint="" rule={(mode) => teamGameRules("approx", mode)}
          onStart={(questions, mode) => props.send({ type: "selectGame", game: "approx", config: { questions, mode } })}
        />
      )}
      {open && game.id === "tilt" && (
        <ModeSetup
          state={props.state} send={props.send} hint={(mode) => teamGameRules("tilt", mode)}
          onStart={(mode) => props.send({ type: "selectGame", game: "tilt", config: { mode } })}
        />
      )}
      {open && game.id === "stroop" && (
        <ChoiceSetup
          label="問題の数" choices={STROOP_QUESTION_CHOICES} initial={5} suffix="問"
          hint={RULES.stroop}
          onStart={(questions) => props.send({ type: "selectGame", game: "stroop", config: { questions } })}
        />
      )}
      {open && game.id === "numtouch" && (
        <ModeSetup
          state={props.state} send={props.send} hint={(mode) => teamGameRules("numtouch", mode)} minPerTeam={2}
          onStart={(mode) => props.send({ type: "selectGame", game: "numtouch", config: { mode } })}
        />
      )}
      {open && game.id === "bingo" && (
        <SimpleSetup
          hint={RULES.bingo}
          onStart={() => props.send({ type: "selectGame", game: "bingo", config: {} })}
        />
      )}
      {open && game.id === "kieta" && (
        <ChoiceSetup
          label="問題の数" choices={KIETA_QUESTION_CHOICES} initial={5} suffix="問"
          hint={RULES.kieta}
          onStart={(questions) => props.send({ type: "selectGame", game: "kieta", config: { questions } })}
        />
      )}
      {open && game.id === "ladder" && (
        <ModeChoiceSetup
          state={props.state} send={props.send} minPerTeam={2}
          label="問題の数" choices={LADDER_QUESTION_CHOICES} initial={3} suffix="問"
          hint="" rule={(mode) => teamGameRules("ladder", mode)}
          onStart={(questions, mode) => props.send({ type: "selectGame", game: "ladder", config: { questions, mode } })}
        />
      )}
      {open && game.id === "paint" && (
        <ChoiceSetup
          label="チームの数" choices={PAINT_TEAM_CHOICES.filter((n) => n <= Math.max(2, props.playerCount))} initial={paintTeamsFor(props.playerCount)} suffix="チーム"
          hint={RULES.paint}
          onStart={(teams) => props.send({ type: "selectGame", game: "paint", config: { teams } })}
        />
      )}
      {open && game.id === "hikari" && (
        <SimpleSetup
          hint={RULES.hikari}
          onStart={() => props.send({ type: "selectGame", game: "hikari", config: {} })}
        />
      )}
      {open && game.id === "maru" && (
        <SimpleSetup
          hint={RULES.maru}
          onStart={() => props.send({ type: "selectGame", game: "maru", config: {} })}
        />
      )}
      {open && game.id === "sugo" && (
        <SimpleSetup
          hint={RULES.sugo}
          onStart={() => props.send({ type: "selectGame", game: "sugo", config: {} })}
        />
      )}
      {open && game.id === "umigame" && <UmigameSetup state={props.state} send={props.send} />}
      {open && game.id === "traitor" && (
        <ChoiceSetup
          label="ミッションの数（最大）" choices={TRAITOR_MISSION_CHOICES} initial={3} suffix="つ"
          hint={RULES.traitor}
          onStart={(missions) => props.send({ type: "selectGame", game: "traitor", config: { missions } })}
        />
      )}
      {open && game.id === "defuse" && <DefuseSetup state={props.state} send={props.send} />}
      {open && isSkType(game.id) && <SkSetup game={game.id} state={props.state} send={props.send} />}
      {open && game.id === "hoi" && (
        <ChoiceSetup
          label="1人が指す回数" choices={HOI_LAP_CHOICES} initial={hoiLapsFor(joinedPlayers(props.state).length)} suffix="回ずつ"
          hint={RULES.hoi}
          onStart={(laps) => props.send({ type: "selectGame", game: "hoi", config: { laps } })}
        />
      )}
      {open && game.id === "baba" && (
        <SimpleSetup
          hint={RULES.baba}
          onStart={() => props.send({ type: "selectGame", game: "baba", config: {} })}
        />
      )}
      {open && game.id === "nana" && (
        <SimpleSetup
          hint={RULES.nana}
          onStart={() => props.send({ type: "selectGame", game: "nana", config: {} })}
        />
      )}
      {open && game.id === "doubt" && (
        <SimpleSetup
          hint={RULES.doubt}
          onStart={() => props.send({ type: "selectGame", game: "doubt", config: {} })}
        />
      )}
      {open && game.id === "daifugo" && <DaifugoSetup state={props.state} send={props.send} />}
      {open && game.id === "mahjong" && <MahjongSetup state={props.state} send={props.send} />}
      {open && game.id === "stack" && <StackSetup state={props.state} send={props.send} />}
      {open && game.id === "clap" && (
        <SimpleSetup hint={RULES.clap} onStart={() => props.send({ type: "selectGame", game: "clap", config: {} })} />
      )}
      {open && game.id === "echo" && (
        <ChoiceSetup
          label="リズムの数" choices={ECHO_ROUND_CHOICES} initial={ECHO_ROUNDS} suffix="つ"
          hint={RULES.echo}
          onStart={(rounds) => props.send({ type: "selectGame", game: "echo", config: { rounds } })}
        />
      )}
      {open && game.id === "slot" && (
        <SimpleSetup
          hint={RULES.slot}
          onStart={() => props.send({ type: "selectGame", game: "slot", config: {} })}
        />
      )}
      {open && game.id === "daruma" && (
        <SimpleSetup
          hint={RULES.daruma}
          onStart={() => props.send({ type: "selectGame", game: "daruma", config: {} })}
        />
      )}
      {open && game.id === "ato" && (
        <ChoiceSetup
          label="問題の数" choices={ATO_QUESTION_CHOICES} initial={5} suffix="問"
          hint={RULES.ato}
          onStart={(questions) => props.send({ type: "selectGame", game: "ato", config: { questions } })}
        />
      )}
      {open && game.id === "memory" && (
        <SimpleSetup
          hint={RULES.memory}
          onStart={() => props.send({ type: "selectGame", game: "memory", config: {} })}
        />
      )}
      {open && game.id === "pittari" && <PittariSetup state={props.state} send={props.send} />}
      {open && game.id === "survey" && (
        <ChoiceSetup
          label="質問の数" choices={SURVEY_QUESTION_CHOICES} initial={3} suffix="問"
          hint={RULES.survey}
          onStart={(questions) => props.send({ type: "selectGame", game: "survey", config: { questions } })}
        />
      )}
    </div>
  );
}

function TimingSetup({ playerCount, state, send }: { playerCount: number; state: RoomProps["state"]; send: RoomProps["send"] }) {
  const [random, setRandom] = useState(true);
  const [target, setTarget] = useState(10);
  const [mode, setMode] = useState<Mode>("solo");
  const [losers, setLosers] = useState(1);
  const max = maxLosers(playerCount);
  const loserCount = Math.min(losers, max);

  return (
    <div className="setup">
      <div className="field">
        <span>目標タイム</span>
        <div className="row">
          <button className={`btn small ${random ? "selected" : ""}`} onClick={() => setRandom(true)}>
            ランダム
          </button>
          <button className={`btn small ${!random ? "selected" : ""}`} onClick={() => setRandom(false)}>
            指定する
          </button>
        </div>
        {!random && (
          <Stepper value={target} min={TARGET_MIN} max={TARGET_MAX} onChange={setTarget} suffix="秒" />
        )}
      </div>
      <div className="field">
        <span>対戦方法</span>
        <div className="row">
          <button className={`btn small ${mode === "solo" ? "selected" : ""}`} onClick={() => setMode("solo")}>
            個人戦
          </button>
          <button className={`btn small ${mode === "team" ? "selected" : ""}`} onClick={() => setMode("team")}>
            チーム戦
          </button>
        </div>
      </div>
      {mode === "solo" ? (
        <div className="field">
          <span>負ける人数</span>
          <Stepper value={loserCount} min={1} max={max} onChange={setLosers} suffix="人" />
        </div>
      ) : (
        <>
          <p className="hint">{TIMING_TEAM_RULE}</p>
          <TeamAssign state={state} send={send} />
        </>
      )}
      <StartButton
        problem={mode === "team" ? teamProblem(state, 1) : null}
        onClick={() =>
          send({ type: "selectGame", game: "timing", config: { target: random ? 0 : target, loserCount, mode } })
        }
      />
      
    </div>
  );
}

function ShiritoriSetup({ state, send }: { state: RoomProps["state"]; send: RoomProps["send"] }) {
  const [mode, setMode] = useState<Mode>("solo");
  const [minutes, setMinutes] = useState(3);
  return (
    <div className="setup">
      <div className="field">
        <span>{mode === "team" ? "制限時間（チームごと）" : "制限時間（全員で）"}</span>
        <Stepper value={minutes} min={MINUTES_MIN} max={MINUTES_MAX} onChange={setMinutes} suffix="分" />
      </div>
      <div className="field">
        <span>対戦方法</span>
        <div className="row">
          <button className={`btn small ${mode === "solo" ? "selected" : ""}`} onClick={() => setMode("solo")}>
            個人戦
          </button>
          <button className={`btn small ${mode === "team" ? "selected" : ""}`} onClick={() => setMode("team")}>
            チーム戦
          </button>
        </div>
      </div>
      <p className="hint">{shiritoriRules(mode)}</p>
      {mode === "team" && <TeamAssign state={state} send={send} />}
      <StartButton
        problem={mode === "team" ? teamProblem(state, 2) : null}
        onClick={() => send({ type: "selectGame", game: "shiritori", config: { mode, minutes } })}
      />
    </div>
  );
}

function KujiSetup({ state, send }: { state: RoomProps["state"]; send: RoomProps["send"] }) {
  const players = joinedPlayers(state).length;
  const [hits, setHits] = useState(1);
  const [misses, setMisses] = useState(1);
  const safe = players - hits - misses;
  const problem = hits + misses === 0 ? "当たりかハズレを1枚以上にしてね" : safe < 0 ? `くじは参加者の${players}枚までです` : null;
  return (
    <div className="setup">
      <div className="field">
        <span>当たり（勝ち）</span>
        <Stepper value={hits} min={0} max={players} onChange={setHits} suffix="枚" />
      </div>
      <div className="field">
        <span>ハズレ（負け・罰ゲーム）</span>
        <Stepper value={misses} min={0} max={players} onChange={setMisses} suffix="枚" />
      </div>
      <p className="hint">{kujiRules(hits, misses, players)}</p>
      <StartButton problem={problem} onClick={() => send({ type: "selectGame", game: "kuji", config: { hits, misses } })} />
    </div>
  );
}

function PittariSetup({ state, send }: { state: RoomProps["state"]; send: RoomProps["send"] }) {
  const [mode, setMode] = useState<Mode>("solo");
  return (
    <div className="setup">
      <div className="field">
        <span>対戦方法</span>
        <div className="row">
          <button className={`btn small ${mode === "solo" ? "selected" : ""}`} onClick={() => setMode("solo")}>
            全員で
          </button>
          <button className={`btn small ${mode === "team" ? "selected" : ""}`} onClick={() => setMode("team")}>
            チーム戦
          </button>
        </div>
      </div>
      <p className="hint">{pittariRules(mode)}</p>
      {mode === "team" && <TeamAssign state={state} send={send} />}
      <StartButton problem={mode === "team" ? teamProblem(state, 2) : null} onClick={() => send({ type: "selectGame", game: "pittari", config: { mode } })} />
    </div>
  );
}

function StackSetup({ state, send }: { state: RoomProps["state"]; send: RoomProps["send"] }) {
  const [mode, setMode] = useState<Mode>("solo");
  const [race, setRace] = useState(false);
  const config = mode === "team" ? { mode, race } : { mode };
  return (
    <div className="setup">
      <div className="field">
        <span>対戦方法</span>
        <div className="row">
          <button className={`btn small ${mode === "solo" ? "selected" : ""}`} onClick={() => setMode("solo")}>
            個人戦
          </button>
          <button className={`btn small ${mode === "team" ? "selected" : ""}`} onClick={() => setMode("team")}>
            チーム戦
          </button>
        </div>
      </div>
      {mode === "team" && (
        <div className="field">
          <span>積み方</span>
          <div className="row">
            <button className={`btn small ${race ? "" : "selected"}`} onClick={() => setRace(false)}>
              1つに交互
            </button>
            <button className={`btn small ${race ? "selected" : ""}`} onClick={() => setRace(true)}>
              別々で高さ勝負
            </button>
          </div>
        </div>
      )}
      <p className="hint">{stackRules(config)}</p>
      {mode === "team" && <TeamAssign state={state} send={send} />}
      <StartButton problem={mode === "team" ? teamProblem(state, 1) : null} onClick={() => send({ type: "selectGame", game: "stack", config })} />
    </div>
  );
}

function DefuseSetup({ state, send }: { state: RoomProps["state"]; send: RoomProps["send"] }) {
  const [mode, setMode] = useState<Mode>("solo");
  return (
    <div className="setup">
      <div className="field">
        <span>遊び方</span>
        <div className="row">
          <button className={`btn small ${mode === "solo" ? "selected" : ""}`} onClick={() => setMode("solo")}>
            全員で協力
          </button>
          <button className={`btn small ${mode === "team" ? "selected" : ""}`} onClick={() => setMode("team")}>
            チーム戦
          </button>
        </div>
      </div>
      <p className="hint">{defuseRules(mode)}</p>
      {mode === "team" && <TeamAssign state={state} send={send} />}
      <StartButton problem={mode === "team" ? teamProblem(state, 2) : null} onClick={() => send({ type: "selectGame", game: "defuse", config: { mode } })} />
    </div>
  );
}

function JankenSetup({ playerCount, send }: { playerCount: number; send: RoomProps["send"] }) {
  // 負け残り always ends with one loser.
  const [rule, setRule] = useState<"win" | "lose" | "rank">("lose");
  const [versus, setVersus] = useState(playerCount >= OYA_FROM);
  const mustOya = playerCount > USUAL_MAX_PLAYERS;
  const oya = playerCount >= 3 && (versus || mustOya);
  return (
    <div className="setup">
      {playerCount >= 3 && (
        <div className="field">
          <span>勝負の相手</span>
          <div className="row">
            <button
              className={`btn small ${oya ? "selected" : ""}`}
              onClick={() => {
                setVersus(true);
                if (rule === "rank") setRule("lose");
              }}
            >
              親 対 全員
            </button>
            <button className={`btn small ${oya ? "" : "selected"}`} disabled={mustOya} onClick={() => setVersus(false)}>
              みんなで
            </button>
          </div>
          {mustOya && <small className="hint">{USUAL_MAX_PLAYERS + 1}人以上だとあいこばかりになるので、「親 対 全員」で遊びます。</small>}
        </div>
      )}
      <div className="field">
        <span>ルール</span>
        <div className="row">
          <button className={`btn small ${rule === "lose" ? "selected" : ""}`} onClick={() => setRule("lose")}>
            負け残り
          </button>
          <button className={`btn small ${rule === "win" ? "selected" : ""}`} onClick={() => setRule("win")}>
            勝ち残り
          </button>
          {!oya && (
            <button className={`btn small ${rule === "rank" ? "selected" : ""}`} onClick={() => setRule("rank")}>
              順位決め
            </button>
          )}
        </div>
      </div>
      <p className="hint">{jankenRules({ rule, oya })}</p>
      <button className="btn primary big" onClick={() => send({ type: "selectGame", game: "janken", config: { rule, oya } })}>
        このゲームで遊ぶ
      </button>
    </div>
  );
}

const DAIFUGO_SAVED = "nomikai:daifugo";

/** The rules of this room's last 大富豪, or the last ones chosen on this phone, or just the joker. */
function lastDaifugoRules(state: RoomProps["state"]): DaifugoRules {
  if (state.game?.daifugo) return daifugoRules(state.game.daifugo.rules);
  try {
    const saved = localStorage.getItem(DAIFUGO_SAVED);
    if (saved) return daifugoRules(JSON.parse(saved));
  } catch {}
  return daifugoRules({ joker: true });
}

function DaifugoSetup({ state, send }: { state: RoomProps["state"]; send: RoomProps["send"] }) {
  const [rules, setRules] = useState(() => lastDaifugoRules(state));
  const toggle = (k: keyof DaifugoRules, on: boolean) => {
    const next = { ...rules, [k]: on };
    if (k === "spade3" && on) next.joker = true; // スペ3返し needs the joker, so they switch together
    if (k === "joker" && !on) next.spade3 = false;
    setRules(next);
  };
  const setAll = (on: boolean) => setRules(daifugoRules(Object.fromEntries(DAIFUGO_RULE_KEYS.map((k) => [k, on]))));
  const start = () => {
    try {
      localStorage.setItem(DAIFUGO_SAVED, JSON.stringify(rules));
    } catch {}
    send({ type: "selectGame", game: "daifugo", config: rules });
  };
  return (
    <div className="setup">
      <div className="field">
        <span>
          使うルール（{daifugoRulesOn(rules).length}/{DAIFUGO_RULE_KEYS.length}）
        </span>
        <div className="row">
          <button className="btn small" onClick={() => setAll(true)}>
            全部入れる
          </button>
          <button className="btn small" onClick={() => setAll(false)}>
            全部なし
          </button>
        </div>
      </div>
      {DAIFUGO_RULE_GROUPS.map(({ label, keys }) => (
        <div key={label} className="field">
          <span>{label}</span>
          {keys.map((k) => (
            <label key={k} className="switch rule-switch">
              <input type="checkbox" checked={rules[k]} onChange={(e) => toggle(k, e.target.checked)} />
              <span>
                {DAIFUGO_RULES[k].name}
                <small>{DAIFUGO_RULES[k].text}</small>
              </span>
            </label>
          ))}
        </div>
      ))}
      <button className="btn primary big" onClick={start}>
        このルールで遊ぶ
      </button>
    </div>
  );
}

function MahjongSetup({ state, send }: { state: RoomProps["state"]; send: RoomProps["send"] }) {
  // Starts from this room's last ミニ麻雀.
  const [config, setConfig] = useState<MahjongConfig>(() => mahjongConfig(state.game?.mahjong?.config));
  const ids = joinedPlayers(state);
  return (
    <div className="setup">
      <div className="field">
        <span>長さ</span>
        <div className="row">
          {MAHJONG_LAP_CHOICES.map((laps) => (
            <button key={laps} className={`btn small ${config.laps === laps ? "selected" : ""}`} onClick={() => setConfig({ ...config, laps })}>
              {MAHJONG_LAPS[laps]}
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <span>使うルール</span>
        {(["riichi", "safe"] as const).map((k) => (
          <label key={k} className="switch rule-switch">
            <input type="checkbox" checked={config[k]} onChange={(e) => setConfig({ ...config, [k]: e.target.checked })} />
            <span>
              {MAHJONG_OPTIONS[k].name}
              {k === "riichi" && "（慣れてきたらオン）"}
              <small>{MAHJONG_OPTIONS[k].text}</small>
            </span>
          </label>
        ))}
      </div>
      {ids.length > HANDS_MAX && <p className="hint">{ids.length}人なので、{shareHands(ids).length}組に分かれて遊びます。組は席の隣どうし（席を決めていなければランダム）です。</p>}
      <p className="hint">{MAHJONG_BASICS}点数やボーナスは、次の画面で全員に出ます。</p>
      <button className="btn primary big" onClick={() => send({ type: "selectGame", game: "mahjong", config })}>
        このゲームで遊ぶ
      </button>
    </div>
  );
}

function UmigameSetup({ state, send }: { state: RoomProps["state"]; send: RoomProps["send"] }) {
  const [length, setLength] = useState<UmigameConfig["length"]>("short");
  return (
    <div className="setup">
      <div className="field">
        <span>長さ</span>
        <div className="row">
          {(["short", "full"] as const).map((l) => (
            <button key={l} className={`btn small ${length === l ? "selected" : ""}`} onClick={() => setLength(l)}>
              {UMIGAME_LENGTHS[l].name}（{UMIGAME_LENGTHS[l].time}）
            </button>
          ))}
        </div>
      </div>
      <p className="hint">{umigameRules(length, joinedPlayers(state).length)}</p>
      <button className="btn primary big" onClick={() => send({ type: "selectGame", game: "umigame", config: { length } })}>
        このゲームで遊ぶ
      </button>
    </div>
  );
}

function SimpleSetup({ hint, onStart }: { hint: string; onStart: () => void }) {
  return (
    <div className="setup">
      <p className="hint">{hint}</p>
      <button className="btn primary big" onClick={onStart}>
        このゲームで遊ぶ
      </button>
    </div>
  );
}

function ChoiceSetup(props: {
  label: string;
  choices: number[];
  initial: number;
  suffix: string;
  hint: string;
  onStart: (value: number) => void;
}) {
  const [value, setValue] = useState(props.initial);
  return (
    <div className="setup">
      <div className="field">
        <span>{props.label}</span>
        <div className="row">
          {props.choices.map((c) => (
            <button key={c} className={`btn small ${value === c ? "selected" : ""}`} onClick={() => setValue(c)}>
              {c}
              {props.suffix}
            </button>
          ))}
        </div>
      </div>
      <p className="hint">{props.hint}</p>
      <button className="btn primary big" onClick={() => props.onStart(value)}>
        このゲームで遊ぶ
      </button>
    </div>
  );
}

/** The 真剣遊戯 games. おばけ also lets people choose the time for one question. */
function SkSetup(props: { game: SkType; state: RoomProps["state"]; send: RoomProps["send"] }) {
  const { game } = props;
  const time = SK_SECS[game];
  const [secs, setSecs] = useState(time?.initial);
  return (
    <ModeChoiceSetup
      state={props.state} send={props.send}
      {...SK_CHOICES[game]}
      hint="" rule={(mode) => skRules(game, mode)}
      onStart={(n, mode) => props.send({ type: "selectGame", game, config: time ? { n, mode, secs } : { n, mode } })}
    >
      {time && (
        <div className="field">
          <span>{time.label}</span>
          <div className="row">
            {time.choices.map((c) => (
              <button key={c} className={`btn small ${secs === c ? "selected" : ""}`} onClick={() => setSecs(c)}>
                {c}秒
              </button>
            ))}
          </div>
        </div>
      )}
    </ModeChoiceSetup>
  );
}

function WolfSetup({ state, send }: { state: RoomProps["state"]; send: RoomProps["send"] }) {
  const [talkMinutes, setTalkMinutes] = useState(3);
  const [topics, setTopics] = useState(2);
  const problem = topics === 3 && joinedPlayers(state).length < WOLF_THREE_MIN ? `お題3つは${WOLF_THREE_MIN}人以上で遊べます` : null;
  return (
    <div className="setup">
      <div className="field">
        <span>話し合う時間</span>
        <div className="row">
          {WOLF_MINUTE_CHOICES.map((c) => (
            <button key={c} className={`btn small ${talkMinutes === c ? "selected" : ""}`} onClick={() => setTalkMinutes(c)}>
              {c}分
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <span>お題の数</span>
        <div className="row">
          {WOLF_TOPIC_CHOICES.map((c) => (
            <button key={c} className={`btn small ${topics === c ? "selected" : ""}`} onClick={() => setTopics(c)}>
              {c}つ
            </button>
          ))}
        </div>
      </div>
      <p className="hint">{wolfRules(topics)}</p>
      <StartButton problem={problem} onClick={() => send({ type: "selectGame", game: "wordwolf", config: { talkMinutes, topics } })} />
    </div>
  );
}

function NgSetup({ state, send }: { state: RoomProps["state"]; send: RoomProps["send"] }) {
  const [minutes, setMinutes] = useState(10);
  const [mode, setMode] = useState<NgMode>("solo");
  const problem =
    mode === "team" ? teamProblem(state, 2) : mode === "secret" && joinedPlayers(state).length < NG_SECRET_MIN ? `${NG_SECRET_MIN}人以上で遊べます` : null;
  return (
    <div className="setup">
      <div className="field">
        <span>制限時間</span>
        <div className="row">
          {NG_MINUTE_CHOICES.map((c) => (
            <button key={c} className={`btn small ${minutes === c ? "selected" : ""}`} onClick={() => setMinutes(c)}>
              {c}分
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <span>対戦方法</span>
        <div className="row">
          {NG_MODES.map((m) => (
            <button key={m} className={`btn small ${mode === m ? "selected" : ""}`} onClick={() => setMode(m)}>
              {NG_MODE_NAMES[m]}
            </button>
          ))}
        </div>
      </div>
      <p className="hint">
        {ngRules(mode)}
        {mode === "secret" && "6人以上がおすすめです。"}
      </p>
      {mode === "team" && <TeamAssign state={state} send={send} />}
      <StartButton problem={problem} onClick={() => send({ type: "selectGame", game: "ngword", config: { minutes, mode } })} />
    </div>
  );
}

/** For games with nothing to choose but 個人戦 or チーム戦. */
function ModeSetup(props: { state: RoomProps["state"]; send: RoomProps["send"]; hint: (mode: Mode) => string; minPerTeam?: number; onStart: (mode: Mode) => void }) {
  return (
    <ModeChoiceSetup
      state={props.state} send={props.send} label="" choices={[]} initial={0} suffix=""
      hint="" rule={props.hint} minPerTeam={props.minPerTeam}
      onStart={(_, mode) => props.onStart(mode)}
    />
  );
}

function ModeChoiceSetup(props: {
  state: RoomProps["state"];
  send: RoomProps["send"];
  label: string;
  choices: number[];
  initial: number;
  suffix: string;
  hint: string;
  /** What follows the hint: how it is won. */
  rule?: (mode: Mode) => string;
  minPerTeam?: number;
  onStart: (value: number, mode: Mode) => void;
  /** More settings, shown under the first one. */
  children?: ReactNode;
}) {
  const [value, setValue] = useState(props.initial);
  const [mode, setMode] = useState<Mode>("solo");
  return (
    <div className="setup">
      {props.choices.length > 1 && (
        <div className="field">
          <span>{props.label}</span>
          <div className="row">
            {props.choices.map((c) => (
              <button key={c} className={`btn small ${value === c ? "selected" : ""}`} onClick={() => setValue(c)}>
                {c}
                {props.suffix}
              </button>
            ))}
          </div>
        </div>
      )}
      {props.children}
      <div className="field">
        <span>対戦方法</span>
        <div className="row">
          <button className={`btn small ${mode === "solo" ? "selected" : ""}`} onClick={() => setMode("solo")}>
            個人戦
          </button>
          <button className={`btn small ${mode === "team" ? "selected" : ""}`} onClick={() => setMode("team")}>
            チーム戦
          </button>
        </div>
      </div>
      <p className="hint">
        {props.hint}
        {(props.rule ?? scoreRule)(mode)}
      </p>
      {mode === "team" && <TeamAssign state={props.state} send={props.send} />}
      <StartButton problem={mode === "team" ? teamProblem(props.state, props.minPerTeam ?? 1) : null} onClick={() => props.onStart(value, mode)} />
    </div>
  );
}

/** Why team play can't start yet, or null when every player is in a team and both teams are big enough. */
function teamProblem(state: RoomProps["state"], minPerTeam: number): string | null {
  const ids = joinedPlayers(state);
  const teamOf = (id: string) => state.players.find((p) => p.id === id)?.team ?? null;
  if (ids.some((id) => !teamOf(id))) return "先にチームを決めよう";
  for (const t of ["A", "B"] as Team[]) {
    if (ids.filter((id) => teamOf(id) === t).length < minPerTeam) return `チーム${t}に${minPerTeam}人以上必要です`;
  }
  return null;
}

/** Team setup shown inside a game's settings when チーム戦 is chosen. Anyone can move anyone. */
function TeamAssign({ state, send }: { state: RoomProps["state"]; send: RoomProps["send"] }) {
  const ids = joinedPlayers(state);
  const [open, setOpen] = useState(ids.length <= USUAL_MAX_PLAYERS);
  const size = (team: Team | null) => ids.filter((id) => state.players.find((p) => p.id === id)!.team === team).length;
  return (
    <div className="team-assign">
      <div className="team-assign-head">
        <span>チーム分け</span>
        <button className="btn small mint" onClick={() => send({ type: "shuffleTeams" })}>
          ランダムに分ける
        </button>
      </div>
      {ids.length > USUAL_MAX_PLAYERS && (
        <>
          <p className="summary">
            A {size("A")}人・B {size("B")}人{size(null) > 0 && `・まだ ${size(null)}人`}
          </p>
          <button className="btn small" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? "名前を閉じる" : "1人ずつ変える"}
          </button>
        </>
      )}
      {open && ids.map((id) => {
        const p = state.players.find((x) => x.id === id)!;
        return (
          <div key={id} className="team-assign-row">
            <span className="who">{p.name}</span>
            {(["A", "B"] as Team[]).map((t) => (
              <button
                key={t}
                className={`btn small team-btn team-${t} ${p.team === t ? "selected" : ""}`}
                onClick={() => send({ type: "setTeam", team: t, playerId: id })}
              >
                {t}
              </button>
            ))}
          </div>
        );
      })}
    </div>
  );
}

function StartButton({ problem, onClick }: { problem: string | null; onClick: () => void }) {
  return (
    <button className="btn primary big" onClick={onClick} disabled={!!problem}>
      {problem ?? "このゲームで遊ぶ"}
    </button>
  );
}

function Stepper(props: { value: number; min: number; max: number; onChange: (v: number) => void; suffix: string }) {
  const { value, min, max, onChange, suffix } = props;
  return (
    <div className="stepper">
      <button className="btn small" onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min}>
        −
      </button>
      <span className="stepper-value">
        {value}
        {suffix}
      </span>
      <button className="btn small" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max}>
        ＋
      </button>
    </div>
  );
}
