// Pop sound effects made with the Web Audio API (no audio files), plus vibration and mute.
//
// iPhone notes: the AudioContext only starts after a user tap, so it is created/resumed on the
// first pointerdown. iPhone Safari has no navigator.vibrate (calls are skipped safely), and with
// the silent switch on, Web Audio stays silent too.

const KEY = "nomikai:muted";
const MASTER_VOLUME = 0.3;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;
let muted = readMuted();
const listeners = new Set<(muted: boolean) => void>();

function readMuted(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function isMuted(): boolean {
  return muted;
}

export function setMuted(value: boolean) {
  muted = value;
  try {
    localStorage.setItem(KEY, value ? "1" : "0");
  } catch {}
  listeners.forEach((fn) => fn(muted));
  if (!muted) {
    unlock();
    playTap();
  }
}

export function onMutedChange(fn: (muted: boolean) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/**
 * Creates or resumes the AudioContext. Must run inside a user gesture.
 * Phones only count touchend / pointerup / click as a gesture (not touchstart or a touch
 * pointerdown), so installButtonSounds listens to those.
 */
export function unlock() {
  try {
    // iOS 17+: play Web Audio like media, so it isn't silenced by the ringer switch.
    const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
    if (session && session.type !== "playback") session.type = "playback";
  } catch {}
  try {
    if (!ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = MASTER_VOLUME;
      master.connect(ctx.destination);
    }
    if (ctx.state !== "running") {
      void ctx.resume().catch(() => {});
      // Older iOS also needs a sound started inside the gesture.
      const silent = ctx.createBufferSource();
      silent.buffer = ctx.createBuffer(1, 1, 22050);
      silent.connect(ctx.destination);
      silent.start(0);
    }
  } catch {}
}

/** Runs `play` once the context is running (right away, or as soon as resume() finishes). */
function withAudio(play: (c: AudioContext) => void) {
  if (muted) return;
  if (!ctx) unlock();
  const c = ctx;
  if (!c || !master) return;
  if (c.state === "running") play(c);
  else
    void c
      .resume()
      .then(() => {
        if (!muted && c.state === "running") play(c);
      })
      .catch(() => {});
}

export function vibrate(ms: number | number[]) {
  if (muted) return;
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") navigator.vibrate(ms);
  } catch {}
}

/** One note with a quick attack and a smooth decay, so it pops instead of beeping. */
function note(freq: number, start: number, length: number, type: OscillatorType = "sine", volume = 1, endFreq?: number) {
  withAudio((c) => playNote(c, freq, start, length, type, volume, endFreq));
}

function playNote(c: AudioContext, freq: number, start: number, length: number, type: OscillatorType, volume: number, endFreq?: number) {
  const t = c.currentTime + start;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t + length);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(gain).connect(master!);
  osc.start(t);
  osc.stop(t + length + 0.02);
}

function noiseBuffer(c: AudioContext): AudioBuffer {
  if (!noise) {
    noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  return noise;
}

/** A burst of filtered white noise (drum hits and the cymbal). */
function hiss(start: number, length: number, volume: number, filterFreq: number, filterType: BiquadFilterType = "bandpass") {
  withAudio((c) => playHiss(c, start, length, volume, filterFreq, filterType));
}

function playHiss(c: AudioContext, start: number, length: number, volume: number, filterFreq: number, filterType: BiquadFilterType) {
  const t = c.currentTime + start;
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c);
  const filter = c.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.value = filterFreq;
  const gain = c.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  src.connect(filter).connect(gain).connect(master!);
  src.start(t, Math.random() * 0.5);
  src.stop(t + length + 0.02);
}

/** ポチッ: light tap for ordinary buttons. */
export function playTap() {
  note(1400, 0, 0.05, "sine", 0.6, 900);
  vibrate(15);
}

/** ポーン: one of the four panels in 光った順タッチ, each with its own pitch. */
export function playPad(panel: number) {
  note([523, 659, 784, 1047][panel] ?? 523, 0, 0.28, "triangle", 0.8);
}

/** ピチャッ: a cell painted. Short and light, as it comes several times a second. */
export function playSplat() {
  note(620, 0, 0.07, "triangle", 0.6, 1150);
  hiss(0, 0.04, 0.8, 2200);
  vibrate(10);
}

/** ボンッ: a bomb of paint. */
export function playPaintBomb() {
  hiss(0, 0.25, 3, 1200);
  note(1100, 0, 0.25, "triangle", 0.9, 420);
  note(1400, 0.08, 0.18, "triangle", 0.5, 700);
  vibrate(60);
}

/** ティロン♪: main actions such as starting or the next topic. */
export function playConfirm() {
  note(523, 0, 0.12, "triangle", 0.7);
  note(784, 0.08, 0.22, "triangle", 0.7);
  vibrate(20);
}

/**
 * ドン: a stamp of the foot, for the beat in 頭2文字リレー and a riichi in ミニ麻雀.
 * Phone speakers hardly play anything below about 500 Hz, so the low thump alone is silent there.
 * The higher knock and the noise are what people hear on a phone.
 */
export function playStomp(start = 0) {
  note(130, start, 0.16, "sine", 0.6, 55);
  note(900, start, 0.12, "triangle", 1, 260);
  hiss(start, 0.06, 1.2, 900);
}

/** ドン＋ピコッ: the beat where 手拍子リレー turns round. */
export function playTurn(start = 0) {
  playStomp(start);
  note(1320, start, 0.09, "triangle", 0.6);
  note(1760, start + 0.09, 0.14, "triangle", 0.6);
}

/** False while sound can't come out yet, when a beat planned ahead would play late. */
export function audioRunning(): boolean {
  return ctx?.state === "running";
}

/** パッ: a clap. */
export function playClap() {
  hiss(0, 0.03, 1.8, 1900);
  hiss(0.025, 0.14, 3, 1900);
}

/** シュッ・パタッ: a playing card is lifted and turned over. */
export function playFlip() {
  hiss(0.2, 0.18, 0.7, 2600);
  hiss(0.72, 0.06, 1, 1500);
  // Noise alone is faint on a phone speaker.
  note(1100, 0.72, 0.07, "triangle", 0.6, 700);
}

/** Fanfare for a right answer or a win: ド・ミ・ソ・ド. */
export function playSuccess() {
  [523, 659, 784, 1047].forEach((f, i) => note(f, i * 0.09, i === 3 ? 0.4 : 0.14, "triangle", 0.7));
  vibrate([30, 40, 30]);
}

/** ブブッ: out, a penalty or a loss. */
export function playOut() {
  note(220, 0, 0.14, "sawtooth", 0.35, 180);
  note(165, 0.17, 0.32, "sawtooth", 0.35, 110);
  vibrate(100);
}

/** Drum roll before a result; call playCymbal() when it ends. */
export function playDrumroll(durationMs: number) {
  const hits = Math.max(1, Math.floor(durationMs / 45));
  for (let i = 0; i < hits; i++) {
    // Filtered noise is faint on a phone speaker, so it needs far more than a note does.
    const swell = 1.5 + 2 * (i / hits);
    hiss(i * 0.045, 0.06, swell, 1800);
  }
}

/** ジャン!: noise splash plus a bright chord. */
export function playCymbal() {
  hiss(0, 0.9, 0.8, 6000, "highpass");
  [523, 659, 784].forEach((f) => note(f, 0, 0.6, "triangle", 0.45));
  vibrate(60);
}

/** コロコロ: three dice bouncing in a bowl, faster and softer until they stop. */
export function playDice() {
  for (let i = 0, at = 0.25; at < 1.5; i++) {
    const vol = 0.7 * (1 - at / 1.8);
    hiss(at, 0.03, vol * 3, 3200);
    note(1500 + ((i * 370) % 900), at, 0.04, "triangle", vol * 1.6);
    at += Math.max(0.05, 0.15 - i * 0.008) * (i % 3 === 0 ? 0.6 : 1);
  }
  vibrate([0, 200, 40, 60, 30, 60, 20]);
}

/** ピッ: a time bomb counting down, higher and louder as it runs out. */
export function playBeep(urgent: 0 | 1 | 2) {
  note([1050, 1250, 1500][urgent], 0, 0.06, "square", [0.12, 0.25, 0.4][urgent]);
}

/** ドカーン！: phone speakers drop the low end, so most of it is noise and a falling mid tone. */
export function playExplosion() {
  hiss(0, 0.12, 4, 2400);
  hiss(0, 0.9, 5, 1000);
  hiss(0.12, 1.5, 3, 600);
  note(900, 0, 0.5, "sawtooth", 0.8, 90);
  note(160, 0, 0.9, "sine", 1, 40);
  vibrate([400, 60, 200, 60, 120]);
}

/** ピッ・プシュー: the bomb switches off, then the fanfare. */
export function playDefused() {
  note(1500, 0, 0.3, "square", 0.25, 500);
  hiss(0.1, 0.4, 1, 3000);
  window.setTimeout(playSuccess, 450);
}

/**
 * Sounds for every button, set up once: primary buttons play playConfirm, others playTap.
 * A button can choose with data-sound="none" | "confirm" | "success" | "out".
 * Nothing plays inside the 時間ぴったりゲーム tap zone, so sound can't throw off anyone's timing.
 */
export function installButtonSounds() {
  // These events count as a user gesture on phones, so the audio can be unlocked here.
  for (const type of ["pointerup", "touchend", "click", "keydown"]) {
    document.addEventListener(type, () => unlock(), { capture: true, passive: true });
  }
  document.addEventListener(
    "click",
    (e) => {
      const target = e.target as HTMLElement | null;
      const button = target?.closest("button");
      if (!button || button.disabled || button.closest(".tap-zone") || button.classList.contains("mute-btn")) return;
      const kind = button.dataset.sound ?? (button.classList.contains("primary") || button.classList.contains("go") ? "confirm" : "tap");
      if (kind === "none") return;
      if (kind === "confirm") playConfirm();
      else if (kind === "success") playSuccess();
      else if (kind === "out") playOut();
      else playTap();
    },
    { capture: true },
  );
}
