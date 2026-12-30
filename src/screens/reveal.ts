// How a result comes up: a drum roll with nothing shown, then the places one at a time, then everything.

import { useEffect, useRef, useState } from "react";
import { USUAL_MAX_PLAYERS, type GameType, type RoomState } from "../../shared/types";
import { playCymbal, playDrumroll, playOut, playSuccess, playTap } from "../sound";

const ROLL_MS = 1200;
/** 爆弾解除 shows the bomb going off (or not) in place of the drum roll. */
const BLAST_MS = 2400;
const ROW_MS = 550;
/** A long list opens faster, so nobody waits much longer than this for it. */
const ROWS_MAX_MS = 4500;
/** The pause before the last place. The CSS adds the same to the last row. */
const LAST_PAUSE_MS = 900;
/** A row takes this long to open. */
const OPEN_MS = 300;

/**
 * Games whose places nobody has fully seen until now, so they open one at a time.
 * In the others (someone hit the bomb, someone was the last one left…) everyone already knows.
 */
const ONE_BY_ONE = new Set<GameType>([
  "timing", "number", "gesture", "katakana", "hitokoto", "quiz", "match", "mash", "kuji", "poker", "chicken", "warai", "stealth", "chinchiro", "approx", "stroop", "numtouch", "kieta", "ladder", "dotchi", "dareno",
  "slot", "daruma", "ato", "memory", "hoi", "umigame", "mahjong", "gocha", "ghost", "kakehoi", "echo",
]);

export function opensOneByOne(state: RoomState): boolean {
  const g = state.game!;
  const r = g.result!;
  if (!ONE_BY_ONE.has(g.type) || g.participants.length > USUAL_MAX_PLAYERS) return false;
  if (r.teams || r.teamScores || g.config.mode === "team") return false;
  return r.winners.length + r.losers.length > 0;
}

const SEEN_KEY = "nomikai:seenResult";
const resultId = (state: RoomState) => `${state.code}/${state.gamesPlayed}/${state.game!.startedAt}`;

/** Coming back to a result (a reload, or another person's screen in ひとりで試す) shows it at once. */
function seen(id: string): boolean {
  try {
    return sessionStorage.getItem(SEEN_KEY) === id;
  } catch {
    return false;
  }
}
function markSeen(id: string) {
  try {
    sessionStorage.setItem(SEEN_KEY, id);
  } catch {}
}

export function useReveal(state: RoomState, me: string) {
  const id = resultId(state);
  const [stage, setStage] = useState<"roll" | "rows" | "all">(() => (seen(id) ? "all" : "roll"));
  const rowMs = Math.min(ROW_MS, ROWS_MAX_MS / state.game!.participants.length);
  const body = useRef<HTMLDivElement>(null);
  const blast = state.game!.type === "defuse";
  const oneByOne = opensOneByOne(state);
  const won = state.game!.result!.winners.includes(me);
  const lost = state.game!.result!.losers.includes(me);
  const ending = () => (won ? playSuccess() : lost ? playOut() : undefined);

  useEffect(() => {
    if (stage !== "roll") return;
    if (!blast) playDrumroll(ROLL_MS);
    const t = window.setTimeout(() => {
      if (oneByOne) return setStage("rows");
      setStage("all");
      markSeen(id);
      if (blast) return; // its sounds have already told who won
      playCymbal();
      window.setTimeout(ending, 500);
    }, blast ? BLAST_MS : ROLL_MS);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage]);

  useEffect(() => {
    if (stage !== "rows") return;
    const list = [...body.current!.querySelectorAll(".ranking > li, .umi-result > li, .order-list > li")];
    const rows = list.length;
    // A long list runs off the screen, and the last place is the one everybody wants to see.
    const show = (i: number) => list[i]?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    const timers = Array.from({ length: Math.max(0, rows - 1) }, (_, i) => window.setTimeout(() => {
      playTap();
      show(i + 1);
    }, i * rowMs));
    const last = Math.max(0, rows - 1) * rowMs + LAST_PAUSE_MS;
    timers.push(window.setTimeout(playCymbal, last));
    timers.push(
      window.setTimeout(() => {
        setStage("all");
        markSeen(id);
        ending();
        // The button that has just come up at the bottom may cover the last place.
        window.setTimeout(() => show(rows - 1), 50);
      }, last + OPEN_MS + 300),
    );
    return () => timers.forEach((t) => window.clearTimeout(t));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage]);

  const skip = () => {
    setStage("all");
    markSeen(id);
    ending();
  };
  return { stage, rowMs, body, skip };
}
