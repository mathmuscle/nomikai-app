// ひとりで試す: one person tries every game, with bots for everyone else.

import { useEffect, useState } from "react";
import { navigate } from "../App";
import { SOLO_MAX, SOLO_ME, SOLO_MIN } from "../../shared/solo";
import type { RoomState } from "../../shared/types";
import TopBar from "../TopBar";
import { useSoloRoom } from "../useSoloRoom";
import { useWakeLock } from "../useWakeLock";
import { getSavedName } from "../useRoom";
import { nameOf } from "./common";
import { RoomBody } from "./RoomScreen";

export const SOLO_PATH = "/try";
const PEOPLE_KEY = "nomikai:soloPeople";
const PRESETS = [2, 4, 6, 8, 12, 30];

function savedPeople(): number {
  const n = Number(localStorage.getItem(PEOPLE_KEY));
  return n >= SOLO_MIN && n <= SOLO_MAX ? n : 4;
}

export default function SoloScreen() {
  const [people, setPeople] = useState(savedPeople);
  const [started, setStarted] = useState(false);
  // The page before this one may have been scrolled down.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [started]);
  if (started) return <SoloGame people={people} />;
  return (
    <>
      <TopBar room={null} />
      <main className="page solo-start">
        <h1 className="page-title">ひとりで試す</h1>
        <section className="card">
          <h3 className="sticker-title tilt">自分を入れて何人？</h3>
          <PeopleStepper people={people} onChange={setPeople} />
          <div className="solo-presets">
            {PRESETS.map((n) => (
              <button key={n} className={`pill ${people === n ? "active" : ""}`} aria-pressed={people === n} onClick={() => setPeople(n)}>
                {n}人
              </button>
            ))}
          </div>
        </section>
        <section className="card">
          <ul className="ready-rules">
            <li>自分以外の人は、自動で答えたりカードを出したりします</li>
            <li>右端の「見る人」から、ほかの人の画面に切り替えられます</li>
            <li>口で言う・体を動かす部分は、自動の人は「やったこと」にして進みます</li>
          </ul>
        </section>
        <button
          className="btn primary big"
          onClick={() => {
            localStorage.setItem(PEOPLE_KEY, String(people));
            setStarted(true);
          }}
        >
          {people}人でゲームを選ぶ
        </button>
        <button className="btn ghost" onClick={() => navigate("/")}>
          トップに戻る
        </button>
      </main>
    </>
  );
}

function PeopleStepper({ people, onChange }: { people: number; onChange: (n: number) => void }) {
  return (
    <div className="stepper">
      <button className="btn" aria-label="1人減らす" disabled={people <= SOLO_MIN} onClick={() => onChange(people - 1)}>
        −
      </button>
      <strong>{people}人</strong>
      <button className="btn" aria-label="1人増やす" disabled={people >= SOLO_MAX} onClick={() => onChange(people + 1)}>
        ＋
      </button>
    </div>
  );
}

function SoloGame({ people }: { people: number }) {
  const { room, canSetPeople, setPeople, look } = useSoloRoom(getSavedName() || "テスト", people);
  const { state, send, playerId } = room;
  useWakeLock(true);
  return (
    <>
      <TopBar
        room={{
          state: state!,
          me: playerId,
          onPlay: (id) => send({ type: "openSelect", game: id }),
          onSeats: () => send({ type: "openSeating" }),
        }}
      />
      {/* Another person's phone: nothing typed or half chosen on this one carries over. */}
      <RoomBody key={playerId} code={state!.code} name="" joined inRoom room={room} onName={() => {}} />
      <Switcher
        state={state!}
        viewer={playerId}
        onLook={look}
        onPeople={
          canSetPeople
            ? (n) => {
                localStorage.setItem(PEOPLE_KEY, String(n));
                setPeople(n);
              }
            : null
        }
      />
    </>
  );
}

/** The tab on the right edge: whose screen to look at, and how many people there are. */
function Switcher({ state, viewer, onLook, onPeople }: { state: RoomState; viewer: string; onLook: (id: string) => void; onPeople: ((n: number) => void) | null }) {
  const [open, setOpen] = useState(false);
  // Some games take a press anywhere on the page.
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  if (!open) {
    return (
      <button className={`solo-tab ${viewer === SOLO_ME ? "" : "other"}`} onPointerDown={stop} onClick={() => setOpen(true)} aria-label={`見る人を変える。今は${nameOf(state, viewer)}`}>
        <small>見る人</small>
        <span>{viewer === SOLO_ME ? "自分" : nameOf(state, viewer)}</span>
      </button>
    );
  }
  const playing = state.phase === "playing" ? state.game?.participants : state.phase === "ready" ? state.ready?.participants : undefined;
  return (
    <div className="solo-sheet" role="dialog" aria-label="ひとりで試す" onPointerDown={stop}>
      <div className="solo-back" onClick={() => setOpen(false)} />
      <section className="card">
        <h3 className="sticker-title">誰の画面を見る？</h3>
        <div className="solo-people">
          {state.players.map((p) => (
            <button
              key={p.id}
              className={`pill ${p.id === viewer ? "active" : ""}`}
              aria-pressed={p.id === viewer}
              onClick={() => {
                onLook(p.id);
                setOpen(false);
              }}
            >
              {p.name}
              {p.id === SOLO_ME && <small>（自分）</small>}
              {playing && !playing.includes(p.id) && <small>（見学）</small>}
            </button>
          ))}
        </div>
        <p className="hint">見ている人は自分で操作します。それ以外の人は、自分も含めて自動で動きます。</p>
        <h3 className="sticker-title">人数</h3>
        {onPeople ? <PeopleStepper people={state.players.length} onChange={onPeople} /> : <p className="hint">ゲームが終わると変えられます。</p>}
        <button className="btn big" onClick={() => setOpen(false)}>
          閉じる
        </button>
        <button className="btn ghost" onClick={() => navigate("/")}>
          ひとりで試すのをやめる
        </button>
      </section>
    </div>
  );
}
