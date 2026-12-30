import { ApproxTeamPlay, NumTouchTeamPlay, WaraiTeamPlay } from "./TeamPlay";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { navigate } from "../App";
import { forgetRecentRoom, getSavedName, saveName, saveRecentRoom, useRoom } from "../useRoom";
import { AWAY_MS, MAX_PLAYERS } from "../../shared/types";
import { fitName, NAME_MAX, nameProblem } from "../../shared/name";
import type { ClientMessage, RoomState } from "../../shared/types";
import Lobby, { GamePicker } from "./Lobby";
import Entry from "./Entry";
import Ready from "./Ready";
import Seating, { SeatLink } from "./Seating";
import TimingPlay from "./TimingPlay";
import ShiritoriPlay from "./ShiritoriPlay";
import Result from "./Result";
import { BombPlay, NgPlay, SurveyPlay, WolfPlay } from "./PartyPlay";
import { KatakanaPlay } from "./KatakanaPlay";
import { GesturePlay, KokonPlay, NumberPlay, QuizPlay } from "./PartyPlay2";
import { ChinchiroPlay } from "./ChinchiroPlay";
import { UmigamePlay } from "./UmigamePlay";
import { ChickenPlay, HiloPlay, JankenPlay, KujiPlay, PittariPlay, PokerPlay, StealthPlay, WaraiPlay } from "./PartyPlay4";
import { ClapPlay, EchoPlay } from "./RhythmPlay";
import { ApproxPlay, BananaPlay, KingPlay, NumTouchPlay, NyokkiPlay, RelayPlay, StroopPlay, TiltPlay, UnuborePlay } from "./PartyPlay5";
import { DefusePlay } from "./DefusePlay";
import { BingoPlay, MaruPlay, SugoPlay } from "./PartyPlay7";
import { LadderPlay } from "./LadderPlay";
import { PaintPlay } from "./PaintPlay";
import { HikariPlay, KietaPlay } from "./KiokuPlay";
import { ShinkenPlay } from "./ShinkenPlay";
import { TraitorPlay } from "./TraitorPlay";
import { HitokotoPlay } from "./HitokotoPlay";
import { DarenoPlay, DotchiPlay } from "./TalkPlay";
import { HoiPlay } from "./HoiPlay";
import { BabaPlay, DoubtPlay, NanaPlay } from "./CardPlay";
import { DaifugoPlay } from "./DaifugoPlay";
import { MahjongPlay } from "./MahjongPlay";
import { AtoPlay, DarumaPlay, MemoryPlay, StackPlay } from "./PartyPlay6";
import { SlotPlay } from "./SlotPlay";
import { LiarPlay, MashPlay, MatchPlay, RoulettePlay, TelPlay, YamanotePlay, YubiPlay } from "./PartyPlay3";
import { useWakeLock } from "../useWakeLock";
import TopBar from "../TopBar";
import { nameOf } from "./common";

export interface RoomProps {
  state: RoomState;
  me: string;
  send: (msg: ClientMessage) => void;
}

export default function RoomScreen({ code }: { code: string }) {
  // 最近入った部屋 goes straight in under the name used in that room, even after 部屋を出る took it off the room.
  const [rejoin] = useState(() => {
    const n: unknown = history.state?.rejoin;
    return typeof n === "string" && fitName(n) && !nameProblem(n) ? n : null;
  });
  const [name, setName] = useState(() => rejoin ?? getSavedName());
  const [joined, setJoined] = useState(rejoin !== null);
  useEffect(() => {
    // Once only: the back button or a reload must not put someone who left back in.
    if (history.state?.rejoin) history.replaceState(null, "");
  }, []);
  const connection = useRoom(code, joined ? name : "");
  const { state, status, playerId } = connection;
  const leaving = useRef(false);
  const send = useCallback(
    (msg: ClientMessage) => {
      if (msg.type === "leaveRoom") leaving.current = true;
      connection.send(msg);
    },
    [connection.send],
  );
  const room = { ...connection, send };

  const myName = state?.players.find((p) => p.id === playerId)?.name;
  const inRoom = myName !== undefined;
  const expiresAt = state?.expiresAt;
  useWakeLock(inRoom);
  useEffect(() => {
    if (myName !== undefined && expiresAt !== undefined) saveRecentRoom({ code, name: myName, expiresAt });
  }, [myName, expiresAt, code]);
  useEffect(() => {
    if (status === "missing" || status === "expired") forgetRecentRoom(code);
  }, [status, code]);

  // Go to the top page only once the room has really taken the name off. Before painting, so the name form never shows.
  useLayoutEffect(() => {
    if (!leaving.current || !state || inRoom) return;
    leaving.current = false;
    navigate("/");
    window.scrollTo(0, 0);
  }, [state, inRoom]);

  const enter = (n: string) => {
    saveName(n);
    setName(n);
    setJoined(true);
  };
  const live = inRoom && status !== "replaced" && status !== "expired" && status !== "missing";
  return (
    <>
      <TopBar
        room={
          live
            ? {
                state: state!,
                me: playerId,
                onPlay: (id) => {
                  send({ type: "openSelect", game: id });
                },
                onSeats: () => send({ type: "openSeating" }),
              }
            : null
        }
      />
      <RoomBody code={code} name={name} joined={joined} inRoom={inRoom} room={room} onName={enter} />
    </>
  );
}

export function RoomBody({ code, name, joined, inRoom, room, onName }: {
  code: string;
  name: string;
  joined: boolean;
  inRoom: boolean;
  room: ReturnType<typeof useRoom>;
  onName: (name: string) => void;
}) {
  const { state, status, error, full, retryJoin, send, playerId } = room;
  const phase = state?.phase;
  // The button that led here may have been far down the last screen.
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [phase]);

  if (status === "missing" || status === "expired") {
    return (
      <main className="page center">
        <h2>{status === "missing" ? "部屋が見つかりません" : "この部屋は終了しました"}</h2>
        <p className="hint">部屋は作ってから24時間で消えます。</p>
        <button className="btn primary" onClick={() => navigate("/")}>
          トップに戻る
        </button>
      </main>
    );
  }
  if (status === "replaced") {
    return (
      <main className="page center">
        <h2>別のタブで開かれました</h2>
        <button className="btn primary" onClick={() => location.reload()}>
          このタブで続ける
        </button>
      </main>
    );
  }

  if (!state) {
    return (
      <main className="page center">
        <p>接続中…</p>
      </main>
    );
  }

  let body: React.ReactNode;
  if (!inRoom && !joined) {
    body = (
      <NameForm initial={name} code={code} onSubmit={onName} />
    );
  } else if (!inRoom && full) {
    body = (
      <main className="page center">
        <h2>この部屋は満員です</h2>
        <p>
          入れるのは{MAX_PLAYERS}人までです。帰った人がいるときは、その人の接続が切れて{AWAY_MS / 60_000}分たつと入れます。ゲーム中なら、終わってからもう一度試してください。
        </p>
        <button className="btn primary big" onClick={retryJoin}>
          もう一度入ってみる
        </button>
        <button className="btn" onClick={() => navigate("/")}>
          トップに戻る
        </button>
      </main>
    );
  } else if (!inRoom) {
    body = <p className="center">参加中…</p>;
  } else {
    const props: RoomProps = { state, me: playerId, send };
    switch (state.phase) {
      case "lobby":
        body = <Lobby {...props} />;
        break;
      case "entry":
        body = <Entry {...props} />;
        break;
      case "select":
        body = (
          <main className="page">
            <SeatLink {...props} />
            <GamePicker {...props} />
            <button className="btn ghost" onClick={() => send({ type: "openEntry", sameGame: false })}>
              参加確認に戻る
            </button>
          </main>
        );
        break;
      case "seating":
        body = <Seating {...props} />;
        break;
      case "ready":
        body = <Ready {...props} />;
        break;
      case "playing":
        switch (state.game?.type) {
          case "shiritori":
            body = <ShiritoriPlay {...props} />;
            break;
          case "bomb":
            body = <BombPlay {...props} />;
            break;
          case "wordwolf":
            body = <WolfPlay key={state.game.startedAt ?? 0} {...props} />;
            break;
          case "ngword":
            body = <NgPlay {...props} />;
            break;
          case "survey":
            body = <SurveyPlay {...props} />;
            break;
          case "number":
            body = <NumberPlay key={state.game.startedAt ?? 0} {...props} />;
            break;
          case "kokon":
            body = <KokonPlay {...props} />;
            break;
          case "gesture":
            body = <GesturePlay {...props} />;
            break;
          case "katakana":
            body = <KatakanaPlay {...props} />;
            break;
          case "hitokoto":
            body = <HitokotoPlay {...props} />;
            break;
          case "dotchi":
            body = <DotchiPlay {...props} />;
            break;
          case "dareno":
            body = <DarenoPlay {...props} />;
            break;
          case "quiz":
            body = <QuizPlay {...props} />;
            break;
          case "match":
            body = <MatchPlay {...props} />;
            break;
          case "mash":
            body = <MashPlay key={state.game.startedAt ?? 0} {...props} />;
            break;
          case "liar":
            body = <LiarPlay {...props} />;
            break;
          case "tel":
            body = <TelPlay {...props} />;
            break;
          case "yamanote":
            body = <YamanotePlay {...props} />;
            break;
          case "yubi":
            body = <YubiPlay key={state.game.startedAt ?? 0} {...props} />;
            break;
          case "roulette":
            body = <RoulettePlay {...props} />;
            break;
          case "hilo":
            body = <HiloPlay {...props} />;
            break;
          case "kuji":
            body = <KujiPlay {...props} />;
            break;
          case "janken":
            body = <JankenPlay {...props} />;
            break;
          case "poker":
            body = <PokerPlay key={state.game.startedAt ?? 0} {...props} />;
            break;
          case "chinchiro":
            body = <ChinchiroPlay {...props} />;
            break;
          case "warai":
            body = state.game.warai?.teams ? <WaraiTeamPlay {...props} /> : <WaraiPlay {...props} />;
            break;
          case "stealth":
            body = <StealthPlay {...props} />;
            break;
          case "pittari":
            body = <PittariPlay {...props} />;
            break;
          case "chicken":
            body = <ChickenPlay key={state.game.startedAt ?? 0} {...props} />;
            break;
          case "king":
            body = <KingPlay {...props} />;
            break;
          case "relay":
            body = <RelayPlay {...props} />;
            break;
          case "nyokki":
            body = <NyokkiPlay key={state.game.startedAt ?? 0} {...props} />;
            break;
          case "banana":
            body = <BananaPlay key={state.game.startedAt ?? 0} {...props} />;
            break;
          case "unubore":
            body = <UnuborePlay key={state.game.startedAt ?? 0} {...props} />;
            break;
          case "approx":
            body = state.game.approx?.teams ? <ApproxTeamPlay {...props} /> : <ApproxPlay {...props} />;
            break;
          case "tilt":
            body = <TiltPlay key={state.game.startedAt ?? 0} {...props} />;
            break;
          case "stroop":
            body = <StroopPlay {...props} />;
            break;
          case "clap":
            body = <ClapPlay key={state.game.startedAt ?? 0} {...props} />;
            break;
          case "echo":
            body = <EchoPlay key={state.game.startedAt ?? 0} {...props} />;
            break;
          case "numtouch":
            body = state.game.numtouch?.teams ? <NumTouchTeamPlay key={state.game.startedAt ?? 0} {...props} /> : <NumTouchPlay key={state.game.startedAt ?? 0} {...props} />;
            break;
          case "stack":
            body = <StackPlay {...props} />;
            break;
          case "slot":
            body = <SlotPlay key={state.game.startedAt ?? 0} {...props} />;
            break;
          case "daruma":
            body = <DarumaPlay key={state.game.startedAt ?? 0} {...props} />;
            break;
          case "ato":
            body = <AtoPlay {...props} />;
            break;
          case "memory":
            body = <MemoryPlay {...props} />;
            break;
          case "bingo":
            body = <BingoPlay {...props} />;
            break;
          case "ladder":
            body = <LadderPlay {...props} />;
            break;
          case "kieta":
            body = <KietaPlay {...props} />;
            break;
          case "paint":
            body = <PaintPlay key={state.game.startedAt ?? 0} {...props} />;
            break;
          case "hikari":
            body = <HikariPlay {...props} />;
            break;
          case "maru":
            body = <MaruPlay {...props} />;
            break;
          case "umigame":
            body = <UmigamePlay {...props} />;
            break;
          case "traitor":
            body = <TraitorPlay {...props} />;
            break;
          case "sugo":
            body = <SugoPlay {...props} />;
            break;
          case "defuse":
            body = <DefusePlay {...props} />;
            break;
          case "gocha":
          case "moji2":
          case "taku2":
          case "limit":
          case "ghost":
          case "kakehoi":
          case "kakejan":
            body = <ShinkenPlay key={state.game.startedAt ?? 0} {...props} />;
            break;
          case "hoi":
            body = <HoiPlay {...props} />;
            break;
          case "baba":
            body = <BabaPlay {...props} />;
            break;
          case "nana":
            body = <NanaPlay {...props} />;
            break;
          case "doubt":
            body = <DoubtPlay {...props} />;
            break;
          case "daifugo":
            body = <DaifugoPlay {...props} />;
            break;
          case "mahjong":
            body = <MahjongPlay {...props} />;
            break;
          default:
            body = <TimingPlay key={state.game?.startedAt ?? 0} {...props} />;
        }
        break;
      case "result":
        body = <Result {...props} />;
        break;
    }
  }

  return (
    <>
      {status === "reconnecting" && <div className="banner">再接続中…</div>}
      {error && <div className="toast">{error}</div>}
      {body}
      {inRoom && state && <OfflineBar state={state} onSkip={() => send({ type: "skipOffline" })} />}
      {inRoom && state?.phase === "playing" && <AbortBar onAbort={() => send({ type: "abortGame" })} />}
    </>
  );
}

function NameForm({ initial, code, onSubmit }: { initial: string; code: string; onSubmit: (name: string) => void }) {
  const [value, setValue] = useState(initial);
  const problem = nameProblem(value);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const n = fitName(value);
    if (n && !problem) onSubmit(n);
  };
  return (
    <main className="page center">
      <p className="room-code-label">部屋 {code}</p>
      <form className="card name-form" onSubmit={submit}>
        <label htmlFor="name">ニックネーム</label>
        <input
          id="name"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="例：なおと"
          autoFocus
          autoComplete="nickname"
        />
        <p className={problem ? "hint error-text" : "hint"} role={problem ? "alert" : undefined}>
          {problem ?? `${NAME_MAX}文字まで（半角英数は${NAME_MAX * 2}文字）`}
        </p>
        <button className="btn primary big" type="submit" disabled={!fitName(value) || !!problem}>
          参加する
        </button>
      </form>
    </main>
  );
}

/** Someone's phone went offline and the game is waiting for them: anyone can move it along. */
function OfflineBar({ state, onSkip }: { state: RoomState; onSkip: () => void }) {
  const stalled = state.stalled ?? [];
  if (stalled.length === 0) return null;
  return (
    <div className="offline-bar card" role="status">
      <p>{stalled.map((id) => nameOf(state, id)).join("、")} さんの接続が切れています</p>
      <button className="btn primary" onClick={onSkip}>
        待たずに進める
      </button>
    </div>
  );
}

/** Stops the current game for everyone (a dead phone, or the group wants to stop). Two taps so it is not hit by accident. */
function AbortBar({ onAbort }: { onAbort: () => void }) {
  const [asking, setAsking] = useState(false);
  return (
    <div className="abort-bar" onPointerDown={(e) => e.stopPropagation()}>
      {asking ? (
        <div className="abort-ask card">
          <p>ゲームを中断して、参加確認に戻りますか？（勝ち負けは記録されません）</p>
          <div className="abort-buttons">
            <button className="btn danger" onClick={onAbort}>
              中断する
            </button>
            <button className="btn" onClick={() => setAsking(false)}>
              続ける
            </button>
          </div>
        </div>
      ) : (
        <button className="btn ghost small" onClick={() => setAsking(true)}>
          ゲームを中断
        </button>
      )}
    </div>
  );
}
