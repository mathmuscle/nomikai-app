import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import {
  CLAP_BEAT_MS,
  CLAP_COUNT_IN,
  CLAP_PRACTICE_BEATS,
  clapBeats,
  clapDue,
  clapPracticeEnd,
  clapRunBeatMs,
  clapWon,
  ECHO_LENGTH_MAX_MS,
  ECHO_TAPS_MAX,
  ECHO_TAPS_MIN,
  ECHO_WORST_MS,
  echoAverages,
  echoDue,
  echoLeader,
} from "../../shared/rhythm";
import { beatKeeper } from "../../shared/solo";
import type { ClapOut } from "../../shared/types";
import { serverNow, tapTime } from "../clock";
import { audioRunning, isMuted, onMutedChange, playOut, playStomp, playSuccess, playTurn, setMuted } from "../sound";
import type { RoomProps } from "./RoomScreen";
import { formatSec, nameOf, RevealNext, SkipButton } from "./common";
import { WinLose } from "./WinLose";

/** Server time, updated about 30 times a second. */
function useServerNow(): number {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const t = window.setInterval(() => setNow(serverNow()), 33);
    return () => window.clearInterval(t);
  }, []);
  return now;
}

/** Sends roundTimeUp once `due` (server time) has passed. The phones take turns, so that usually only one has to. */
function useServerDue(due: number, { state, me, send }: RoomProps) {
  const place = state.game!.participants.indexOf(me);
  const wait = 60 + (place < 0 ? state.game!.participants.length : place) * 120;
  useEffect(() => {
    if (!due) return;
    const nudge = () => send({ type: "roundTimeUp" });
    let again: number | undefined;
    const first = window.setTimeout(() => {
      nudge();
      again = window.setInterval(nudge, 2_000);
    }, Math.max(0, due - serverNow()) + wait);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(again);
    };
  }, [due, wait, send]);
}

interface Sound {
  at: number;
  play: (start: number) => void;
}

/** Plays sounds at exact server times by handing them to the audio clock a little early; a timer alone would wobble. */
function useSounds(sounds: Sound[], on: boolean) {
  const until = useRef(0);
  useEffect(() => {
    if (!on) return;
    until.current = serverNow();
    const t = window.setInterval(() => {
      if (!audioRunning()) return;
      const now = serverNow();
      const to = now + 300;
      for (const s of sounds) if (s.at > until.current && s.at <= to) s.play(Math.max(0, s.at - now) / 1000);
      until.current = Math.max(until.current, to);
    }, 60);
    return () => window.clearInterval(t);
  }, [sounds, on]);
}

/** Whether this phone plays the sounds, and the button to change that. `off` is what the button says while it doesn't. */
function useSoundChoice(initial: boolean, off: string) {
  const [choice, setChoice] = useState<boolean | null>(null);
  const [muted, setMutedState] = useState(isMuted);
  useEffect(() => onMutedChange(setMutedState), []);
  const on = choice ?? initial;
  const button = (
    <button
      className={`btn small rhythm-sound ${on && !muted ? "selected" : ""}`}
      data-sound="none"
      onClick={() => (on && muted ? setMuted(false) : setChoice(!on))}
    >
      {on && muted ? "音がOFFです。ONにして鳴らす" : on ? "このスマホから音が鳴ります" : off}
    </button>
  );
  return { on, button };
}

/** The big place to tap. It lights up at once, whatever the network does, and stays silent so nobody is put off. */
function TapZone({ className = "", onTap, children }: { className?: string; onTap?: (ms: number) => void; children: ReactNode }) {
  const [taps, setTaps] = useState(0);
  const tap = (e: PointerEvent) => {
    e.preventDefault();
    if (!onTap) return;
    setTaps((n) => n + 1);
    onTap(tapTime(e));
  };
  return (
    <div className={`mash-zone rhythm-zone ${className}`} onPointerDown={tap} onContextMenu={(e) => e.preventDefault()}>
      {taps > 0 && <span key={taps} className="rhythm-flash" aria-hidden="true" />}
      {children}
    </div>
  );
}

const sec = (ms: number) => `${formatSec(ms)}秒`;

// ---------------- 手拍子リレー ----------------

function outReason(o: ClapOut): string {
  switch (o.why) {
    case "early":
      return `${sec(o.ms!)} 早かった`;
    case "late":
      return `${sec(o.ms!)} 遅かった`;
    case "miss":
      return "たたき忘れた";
    case "foul":
      return "ほかの人の番でたたいた";
    case "away":
      return "接続が切れた";
  }
}

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

export function ClapPlay(props: RoomProps) {
  const { state, me, send } = props;
  const c = state.game!.clap!;
  const now = useServerNow();
  const playing = state.game!.participants.includes(me);
  const alive = c.alive.includes(me);
  const aliveKey = c.alive.join();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const beats = useMemo(() => (c.stage === "run" ? clapBeats(c) : []), [c.stage, c.run, c.seed, c.startAt, aliveKey]);
  // One phone plays the beat, because several would be slightly apart. Anyone can turn it on for their own phone.
  const keeper = beatKeeper(state, state.game!.participants, me);
  const { on, button } = useSoundChoice(keeper === me, `音は ${nameOf(state, keeper)} さんから（ここでも鳴らす）`);

  const sounds = useMemo<Sound[]>(() => {
    if (c.stage === "practice") return range(CLAP_PRACTICE_BEATS).map((i) => ({ at: c.startAt + i * CLAP_BEAT_MS, play: playStomp }));
    const lead = clapRunBeatMs(c.run);
    return [
      ...(beats.length ? range(CLAP_COUNT_IN).map((i) => ({ at: c.startAt - (i + 1) * lead, play: playStomp })) : []),
      ...beats.map((b) => ({ at: b.at, play: b.flip ? playTurn : playStomp })),
    ];
  }, [c.stage, c.run, c.startAt, beats]);
  useSounds(sounds, on);
  useServerDue(clapDue(c, beats), props);

  // The practice taps go out together at the end.
  const practice = useRef<number[]>([]);
  const waiting = c.stage === "practice" && playing && c.lags[me] === undefined;
  const practiceEnd = clapPracticeEnd(c);
  useEffect(() => {
    if (!waiting) return;
    const t = window.setTimeout(() => send({ type: "clapPractice", taps: practice.current }), Math.max(0, practiceEnd - serverNow()));
    return () => window.clearTimeout(t);
  }, [waiting, practiceEnd, send]);

  const last = c.stage === "out" ? c.outs[c.outs.length - 1] : null;
  const outCount = c.outs.length;
  useEffect(() => {
    if (outCount > 0) playOut();
  }, [outCount]);

  const tap = (ms: number) => {
    if (c.stage === "practice") practice.current.push(ms);
    else if (c.stage === "run") send({ type: "clapTap", run: c.run, ms });
  };

  let at = -1;
  while (at + 1 < beats.length && beats[at + 1].at <= now) at++;
  const beat = beats[at];
  const next = beats[at + 1];
  const mine = beat?.who === me;
  const coming = next?.who === me;
  const myLast = beats.reduce((best, b, i) => (b.who === me && c.hits[i] !== undefined ? i : best), -1);
  const lag = c.lags[me];

  let zone: ReactNode;
  let look = "";
  if (last) {
    look = "out";
    zone = (
      <>
        <span className="mash-label">{last.id === me ? "あなた" : `${nameOf(state, last.id)} さん`}</span>
        <span className="rhythm-word">脱落！</span>
        <span className="mash-label">{outReason(last)}</span>
        <span className="rhythm-small">{clapWon(c, state.game!.oneLoss) ? state.game!.oneLoss ? "ここで終わり！ほかの全員の勝ち" : `${c.alive.map((id) => `${nameOf(state, id)} さん`).join("、")}の勝ち！` : `残り${c.alive.length}人。次は少し速くなります`}</span>
      </>
    );
  } else if (c.stage === "practice") {
    const i = Math.floor((now - c.startAt) / CLAP_BEAT_MS);
    const lit = i >= 0 && i < CLAP_PRACTICE_BEATS;
    look = lit && (now - c.startAt) % CLAP_BEAT_MS < 160 ? "hit" : "";
    zone = (
      <>
        <span className="mash-label">{playing ? "まず全員で練習" : "見学中"}</span>
        <span className="rhythm-word">{i < 0 ? Math.min(3, Math.ceil((c.startAt - now) / 1000)) : lit ? `${i + 1}` : "OK！"}</span>
        <span className="mash-label">{i < 0 ? "音に合わせて8回たたく" : lit ? "タン・タン・タン…" : "まもなくスタート"}</span>
        <span className="rhythm-small">このスマホのズレを測っています</span>
      </>
    );
  } else if (at < 0) {
    const count = Math.ceil((c.startAt - now) / clapRunBeatMs(c.run));
    zone = (
      <>
        <span className="mash-label">{beats[0].who === me ? "あなたから！" : `${nameOf(state, beats[0].who)} さんから`}</span>
        <span className="rhythm-word">{count <= CLAP_COUNT_IN ? count : "…"}</span>
        <span className="rhythm-small">{alive && lag && Math.abs(lag) >= 20 ? `練習でのズレ ${sec(Math.abs(lag))}は差し引きます` : "自分に光が来たら1回たたく"}</span>
      </>
    );
  } else {
    look = mine ? "turn" : coming ? "next" : "";
    zone = (
      <>
        <span className="mash-label">{beat.flip ? (c.alive.length === 2 ? "もう1回！" : "逆回り！") : beat.dir === 1 ? "→ 順回り" : "← 逆回り"}</span>
        <span className="rhythm-word">{mine ? "タン！" : coming ? "つぎ！" : nameOf(state, beat.who)}</span>
        <span className="rhythm-small">
          {!playing ? "見学中" : !alive ? "脱落しました" : myLast < 0 ? "自分に光が来たら1回たたく" : `さっきは${sec(Math.abs(c.hits[myLast]))} ${c.hits[myLast] < 0 ? "早め" : "遅め"}（${sec(beats[myLast].win)}までOK）`}
        </span>
        {/* Fills up exactly when the light arrives. */}
        {coming && alive && <span className="rhythm-fill" style={{ transform: `scaleX(${Math.min(1, (now - beat.at) / beat.ms)})` }} />}
      </>
    );
  }

  return (
    <main className="page mash rhythm">
      <div className="rhythm-ring" aria-label="順番">
        {c.order.map((id) => {
          const out = c.outs.some((o) => o.id === id);
          return (
            <span key={id} className={`chip ${id === me ? "me" : ""} ${out ? "gone" : ""} ${beat?.who === id && !last ? "lit" : next?.who === id && !last ? "soon" : ""}`}>
              {nameOf(state, id)}
            </span>
          );
        })}
      </div>
      <TapZone className={look} onTap={alive && c.stage !== "out" ? tap : undefined}>
        {zone}
      </TapZone>
      {last && (
        <RevealNext state={state} me={me} send={send}>
          次の回へ
        </RevealNext>
      )}
      {button}
    </main>
  );
}

export function ClapResult(props: RoomProps) {
  const c = props.state.game!.clap!;
  const place = Object.fromEntries(c.outs.map((o, i) => [o.id, i]));
  return (
    <>
      <p className="summary">{props.state.game!.oneLoss ? "1人脱落したら終わり" : "最後まで残った人の勝ち"}</p>
      <WinLose
        {...props}
        scores={Object.fromEntries(c.order.map((id) => [id, place[id] ?? c.outs.length]))}
        note={(id) => {
          const o = c.outs[place[id]];
          return o ? `${place[id] + 1}番目に脱落：${outReason(o)}` : "生き残り";
        }}
      />
    </>
  );
}

// ---------------- まねっこリズム ----------------

/** A rhythm is finished after this much silence. */
const MAKE_END_MS = 1_500;
const COPY_END_MS = 1_100;

/** Taps drawn along a line. */
function Dots({ times, length, lit, className = "" }: { times: number[]; length: number; lit?: (t: number) => boolean; className?: string }) {
  return (
    <span className={`rhythm-line ${className}`} aria-hidden="true">
      {times.map((t, i) => (
        <i key={i} className={lit?.(t) ? "on" : ""} style={{ "--x": Math.min(1.04, Math.max(-0.04, t / length)) } as CSSProperties} />
      ))}
    </span>
  );
}

export function EchoPlay(props: RoomProps) {
  const e = props.state.game!.echo!;
  // Every phone plays the model: only the gaps between taps count, so phones slightly apart do no harm, and one phone
  // is hard to hear across a table. The choice lasts the whole game.
  const sound = useSoundChoice(true, "このスマホの音は止めています（鳴らす）");
  if (e.stage === "reveal") return <EchoReveal key={e.index} {...props} />;
  return <EchoTap key={`${e.index}/${e.stage}`} {...props} sound={sound} />;
}

function EchoTap({ sound: { on, button }, ...props }: RoomProps & { sound: ReturnType<typeof useSoundChoice> }) {
  const { state, me, send } = props;
  const e = state.game!.echo!;
  const now = useServerNow();
  const playing = state.game!.participants.includes(me);
  const leader = echoLeader(e);
  const leading = leader === me;
  const making = e.stage === "make";
  const [taps, setTaps] = useState<number[]>([]);
  const [short, setShort] = useState(false);
  const sent = useRef(false);
  const length = e.pattern[e.pattern.length - 1] ?? 0;

  // Every message from the room brings a new array, which would play the sounds already planned a second time.
  const patternKey = e.pattern.join();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sounds = useMemo<Sound[]>(() => (making ? [] : e.pattern.map((t) => ({ at: e.listenAt + t, play: playStomp }))), [making, patternKey, e.listenAt]);
  useSounds(sounds, on);
  useServerDue(echoDue(e), props);

  const submit = useCallback(
    (list: number[]) => {
      if (sent.current) return;
      sent.current = true;
      send(making ? { type: "echoRhythm", taps: list } : { type: "echoCopy", round: e.index, taps: list });
    },
    [making, e.index, send],
  );

  const lastTap = taps[taps.length - 1];
  const need = e.pattern.length;
  const silence = lastTap === undefined ? 0 : now - lastTap;
  const done = e.copies[me] !== undefined;
  useEffect(() => {
    if (sent.current) return;
    if (making) {
      if (!leading || taps.length === 0) return;
      const full = taps.length >= ECHO_TAPS_MAX;
      if (!full && silence < MAKE_END_MS && lastTap - taps[0] < ECHO_LENGTH_MAX_MS - 100) return;
      if (taps.length >= ECHO_TAPS_MIN) return submit(taps);
      setTaps([]);
      setShort(true);
    } else if (playing && !done && ((taps.length >= need && silence >= COPY_END_MS) || now >= e.endsAt)) submit(taps);
  }, [making, leading, taps, silence, lastTap, submit, playing, done, need, now, e.endsAt]);

  const canTap = making ? leading && !sent.current : playing && !done && !sent.current && now >= e.copyAt - 100;
  const tap = (ms: number) => {
    if (!canTap) return;
    // A finger can bounce, and nobody taps twice within this time on purpose.
    if (lastTap !== undefined && ms - lastTap < 70) return;
    if (making && taps.length > 0 && ms - taps[0] > ECHO_LENGTH_MAX_MS) return;
    // The maker hears the rhythm take shape. While copying it stays quiet: everyone's sounds at once would mix.
    if (making) playStomp();
    setTaps([...taps, ms]);
  };

  const who = leading ? "あなた" : `${nameOf(state, leader)} さん`;
  let look = "";
  let zone: ReactNode;
  if (making) {
    look = leading ? "turn" : "";
    zone = leading ? (
      <>
        <span className="mash-label">リズムを作ろう！</span>
        <span className="rhythm-word">{taps.length === 0 ? "タンタタン" : `${taps.length}回`}</span>
        <span className="mash-label">{ECHO_TAPS_MIN}〜{ECHO_TAPS_MAX}回たたく</span>
        <span className="rhythm-small">{short ? `${ECHO_TAPS_MIN}回以上たたいてください。もう一度どうぞ` : "手を止めると、そこで決まります"}</span>
      </>
    ) : (
      <>
        <span className="mash-label">{who}が</span>
        <span className="rhythm-word">作り中…</span>
        <span className="mash-label">できたら、お手本の音が流れます</span>
      </>
    );
  } else if (now < e.copyAt) {
    const t = now - e.listenAt;
    look = e.pattern.some((x) => t >= x && t < x + 140) ? "hit" : "";
    zone = (
      <>
        <span className="mash-label">{t < 0 ? "お手本が流れます" : t < length + 300 ? "お手本" : "次はみんなの番"}</span>
        <span className="rhythm-word">{t < length + 300 ? "聞いて！" : "せーの…"}</span>
        <Dots times={e.pattern} length={length} lit={(x) => t >= x} />
      </>
    );
  } else {
    const over = done || sent.current;
    look = over || !playing ? "" : "turn";
    zone = (
      <>
        <span className="mash-label">{!playing ? "見学中" : over ? "たたき終わり！" : "まねして！"}</span>
        <span className="rhythm-word">{!playing || over ? `${Object.keys(e.copies).length}/${state.game!.participants.length}人` : `${taps.length}/${need}`}</span>
        <Dots times={e.pattern} length={length} />
        <span className="rhythm-small">{over || !playing ? "みんなを待っています" : "たたき始めは、早くても遅くてもOK"}</span>
      </>
    );
  }

  return (
    <main className="page mash rhythm">
      <h2 className="page-title">
        まねっこリズム <small>{e.index + 1}/{e.config.rounds}</small>
      </h2>
      <TapZone className={look} onTap={canTap ? tap : undefined}>
        {zone}
      </TapZone>
      {button}
      {making && (
        <SkipButton state={state} me={me} who={leader} step={`${e.index}`} onSkip={() => send({ type: "echoSkip" })}>
          おまかせのリズムで進める
        </SkipButton>
      )}
    </main>
  );
}

function EchoReveal({ state, me, send }: RoomProps) {
  const g = state.game!;
  const e = g.echo!;
  const length = e.pattern[e.pattern.length - 1];
  const ids = g.participants.filter((id) => e.copies[id]).sort((a, b) => e.copies[a].ms - e.copies[b].ms);
  const best = ids.length ? e.copies[ids[0]].ms : 0;
  const worst = ids.length ? e.copies[ids[ids.length - 1]].ms : 0;
  const mine = e.copies[me]?.ms;
  useEffect(() => {
    if (mine === undefined || best === worst) return;
    if (mine === best) playSuccess();
    else if (mine === worst) playOut();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <main className="page rhythm-reveal">
      <h2 className="page-title">
        まねっこリズム <small>{e.index + 1}/{e.config.rounds}</small>
      </h2>
      <div className="card rhythm-model">
        <span>お手本（{nameOf(state, echoLeader(e))} さん）</span>
        <Dots times={e.pattern} length={length} />
      </div>
      <ul className="ranking rhythm-rows">
        {ids.map((id) => {
          const x = e.copies[id];
          const top = best !== worst && x.ms === best;
          const bottom = best !== worst && x.ms === worst;
          return (
            <li key={id} className={`${top ? "winner" : ""} ${bottom ? "loser" : ""} ${id === me ? "me" : ""}`}>
              <span className="who">
                {nameOf(state, id)} <small className="note">{x.ms >= ECHO_WORST_MS ? "ぜんぜん違う" : `ズレ ${sec(x.ms)}`}</small>
              </span>
              {top && <span className="mark win">一番近い</span>}
              {bottom && <span className="mark lose">一番ズレた</span>}
              <Dots times={x.lined} length={length} />
            </li>
          );
        })}
      </ul>
      {g.participants.includes(me) && (
        <button className="btn primary big stay" onClick={() => send({ type: "echoNext" })}>
          {e.index + 1 >= e.config.rounds ? "結果を見る" : "次のリズムへ"}
        </button>
      )}
    </main>
  );
}

export function EchoResult(props: RoomProps) {
  const avg = echoAverages(props.state.game!.echo!);
  return (
    <>
      <p className="summary">1回たたくごとのズレ（平均）</p>
      <WinLose
        {...props}
        scores={Object.fromEntries(props.state.game!.participants.map((id) => [id, -(avg[id] ?? Infinity)]))}
        note={(id) => (avg[id] === undefined ? "記録なし" : sec(avg[id]))}
      />
    </>
  );
}
