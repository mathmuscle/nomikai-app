import { useEffect, useRef, useState } from "react";
import type { RoomProps } from "./RoomScreen";
import { nameOf } from "./common";
import { joinedPlayers } from "../../shared/room";
import { CHAIRS_MAX, clockwise, SEAT_SHUFFLE_MS, seatedPeople, SIDE_MAX, sideStart, TURN_GAMES, type SeatPreset } from "../../shared/seats";
import type { RoomState } from "../../shared/types";
import { playCymbal, playDrumroll } from "../sound";

const PRESETS: { id: SeatPreset; label: string }[] = [
  { id: "face", label: "向かい合う" },
  { id: "square", label: "四角く囲む" },
  { id: "round", label: "丸く囲む" },
  { id: "line", label: "横一列" },
];
const SIDES = ["上", "右", "下", "左"];

/** The way to 席替えチェンジ！ from the lobby and ゲーム選び. */
export function SeatLink({ state, send }: RoomProps) {
  return (
    <button className="seat-link" onClick={() => send({ type: "openSeating" })}>
      <span>
        <strong>席替えチェンジ！</strong>
        <small>{state.seats ? "順番は今の席の時計回りで進みます" : "席をランダムに入れ替える"}</small>
      </span>
      <span aria-hidden="true">▶</span>
    </button>
  );
}

/** Before a turn game: who comes after whom around the table. */
export function SeatOrder({ state, players }: { state: RoomState; players: string[] }) {
  const spec = state.pendingGame;
  if (!state.seats || !spec || !TURN_GAMES.includes(spec.game)) return null;
  const team = "mode" in spec.config && spec.config.mode === "team";
  const ring = clockwise(state.seats, players);
  return (
    <section className="card">
      <h3 className="sticker-title">順番は席の時計回り</h3>
      <p className="seat-order">
        {team ? "チームごとに、席の時計回りで順番が回ります。" : `${[...ring, ring[0]].map((id) => nameOf(state, id)).join(" → ")}`}
      </p>
      <p className="hint">最初の人は、始まったときに決まります。</p>
    </section>
  );
}

/** True while the names flash: only when the shuffle happens in front of us, not on opening the page. */
export function useShuffling(at: number | undefined, ms = SEAT_SHUFFLE_MS): boolean {
  const seen = useRef(at);
  const [doneAt, setDoneAt] = useState(at);
  useEffect(() => {
    if (at === seen.current) return;
    seen.current = at;
    if (at === undefined) return;
    playDrumroll(ms);
    const timer = window.setTimeout(() => {
      setDoneAt(at);
      playCymbal();
    }, ms);
    return () => window.clearTimeout(timer);
  }, [at, ms]);
  return at !== undefined && at !== doneAt;
}

/** 席替えチェンジ！: set the table as it is now, then shuffle. Every phone shows the same chart. */
export default function Seating({ state, me, send }: RoomProps) {
  const seats = state.seats!;
  const [held, setHeld] = useState<string | null>(null);
  const shuffling = useShuffling(seats.last?.at);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  useEffect(() => {
    if (!shuffling) return;
    setHeld(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
    const timer = window.setInterval(() => setTick((t) => t + 1), 110);
    return () => window.clearInterval(timer);
  }, [shuffling]);

  const people = seatedPeople(seats);
  const n = seats.at.length;
  const holding = held && people.includes(held) ? held : null;
  const canPlay = joinedPlayers(state).filter((id) => state.players.find((p) => p.id === id)?.connected).length >= 2;

  const chair = (i: number, style?: React.CSSProperties) => {
    // While shuffling, names run around the table and give nothing away.
    const id = shuffling ? people[(i * 5 + tick * 3) % people.length] : seats.at[i];
    const tap = () => {
      if (holding && holding !== id) {
        send({ type: "seatMove", playerId: holding, to: i });
        setHeld(null);
      } else setHeld(holding ? null : id);
    };
    const mine = !shuffling && id === me;
    return (
      <button
        key={i}
        style={style}
        className={`seat ${id ? "" : "empty"} ${mine ? "me" : ""} ${!shuffling && id && id === holding ? "held" : ""}`}
        disabled={shuffling || (!id && !holding)}
        onClick={tap}
      >
        {id ? nameOf(state, id) : "空席"}
      </button>
    );
  };
  const side = (k: number) => {
    const start = sideStart(seats.sides, k);
    return <div className={`seat-side s${k}`}>{Array.from({ length: seats.sides[k] }, (_, j) => chair(start + j))}</div>;
  };
  const table = (
    <div className="seat-table">
      <span>テーブル</span>
      <span>時計回り ↻</span>
    </div>
  );

  const news = shuffling
    ? "席替え中…"
    : holding
      ? `${nameOf(state, holding)}さんの移動先をタップ`
      : seats.last && seats.at.includes(me)
        ? "黄色があなたの席！"
        : null;

  return (
    <main className="page seating">
      <h2 className="page-title">席替えチェンジ！</h2>
      <section className="card">
        {news && <p className="seat-news" aria-live="polite">{news}</p>}
        {seats.shape === "round" ? (
          <div className="seat-round" style={{ height: Math.max(360, 72 * Math.ceil(n / 2)) }}>
            {table}
            {seats.at.map((_, i) => {
              // Evenly spaced from top to bottom, so 12 or more names don't overlap.
              const turn = i / n;
              const across = Math.sin(turn * 2 * Math.PI);
              const down = 1 - Math.abs(1 - turn * 2);
              return chair(i, { left: `${50 + 37 * Math.sign(across) * Math.abs(across) ** 0.6}%`, top: `${7 + 86 * down}%` });
            })}
          </div>
        ) : (
          <div className="seat-map">
            {seats.sides[0] > 0 && side(0)}
            {side(3)}
            {table}
            {side(1)}
            {seats.sides[2] > 0 && side(2)}
          </div>
        )}
        <p className="hint">上から見た図です。人をタップしてから別の席をタップすると、入れ替わります。</p>
      </section>

      <button className="btn primary big" disabled={shuffling || people.length < 2} onClick={() => send({ type: "seatShuffle" })}>
        {people.length < 2 ? "席替えは2人以上でできます" : seats.last ? "もう一回 席替えチェンジ！" : "席替えチェンジ！"}
      </button>
      <button className="btn big" disabled={shuffling || !canPlay} onClick={() => send({ type: "openSelect" })}>
        この席でゲームを選ぶ
      </button>

      <section className="card">
        <h3 className="sticker-title">席の並び方</h3>
        <div className="seat-presets">
          {PRESETS.map((p) => (
            <button key={p.id} className="btn small" disabled={shuffling} onClick={() => send({ type: "seatPreset", preset: p.id })}>
              {p.label}
            </button>
          ))}
        </div>
        <p className="hint">いすの数を変える（空席も作れます）</p>
        <div className="seat-edit">
          {(seats.shape === "round" ? ["全部で"] : SIDES).map((label, k) => {
            const count = seats.shape === "round" ? n : seats.sides[k];
            const full = n >= CHAIRS_MAX || (seats.shape === "table" && count >= SIDE_MAX[k]);
            return (
              <div key={label}>
                <span>{label}</span>
                <button className="btn small" aria-label={`${label}のいすを減らす`} disabled={shuffling || count === 0 || !seats.at.includes(null)} onClick={() => send({ type: "seatChair", side: k, add: false })}>
                  −
                </button>
                <strong>{count}</strong>
                <button className="btn small" aria-label={`${label}のいすを増やす`} disabled={shuffling || full} onClick={() => send({ type: "seatChair", side: k, add: true })}>
                  ＋
                </button>
              </div>
            );
          })}
        </div>
        {!seats.at.includes(null) && <p className="hint">空席がないと減らせません。先に増やしてから、減らしたいところを減らしてください。</p>}
      </section>

      <section className="card seat-people">
        <h3 className="sticker-title">
          席に着く人 <span className="count">{people.length}人</span>
        </h3>
        <div className="row">
          {state.players.map((p) => {
            const seated = people.includes(p.id);
            return (
              <button
                key={p.id}
                className={`btn small ${seated ? "selected" : "off"}`}
                aria-pressed={seated}
                disabled={shuffling}
                onClick={() => send({ type: "seatAway", playerId: p.id, away: seated })}
              >
                {p.name}
              </button>
            );
          })}
        </div>
        <p className="hint">その場にいない人は、タップして外してください。席に着けるのは{CHAIRS_MAX}人までです。</p>
      </section>

      <button className="btn ghost" disabled={shuffling} onClick={() => send({ type: "seatClear" })}>
        席を決めずに待合室に戻る（順番はランダム）
      </button>
    </main>
  );
}
