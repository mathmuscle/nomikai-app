// 答え合わせ: once an answer or the result of a turn is on show, the game waits for someone to press 次へ (revealNext).
// It never goes on by a timer, so everyone has time to read and talk about it.
// Games whose 次へ has a message of its own (quizNext, hiloNext, echoNext, …) are not in here.

import { closeDoubtScene } from "./cards";
import { hoiLast, nextHoi } from "./hoi";
import { hikariOver, nextHikari, nextKieta } from "./kioku";
import { ladderLast, nextLadder } from "./ladder";
import { nextStroop } from "./party5";
import { nextAto } from "./party6";
import { maruOver, nextMaru } from "./party7";
import { clapWon, nextClap } from "./rhythm";
import { nextSk, skLast, skShown, skShownAt } from "./shinken";
import type { Game } from "./types";

/** Whether the game is showing an answer or a result and waits for 次へ. */
export function onReveal(g: Game): boolean {
  if (g.sk) return skShown(g.sk);
  if (g.clap) return g.clap.stage === "out";
  if (g.doubt) return g.doubt.showing === true;
  return (g.maru ?? g.kieta ?? g.hikari ?? g.ladder ?? g.stroop ?? g.ato ?? g.hoi)?.revealed ?? false;
}

/** When 次へ can be pressed: not before the phones have shown the result, where they keep people in suspense first. */
export function revealAt(g: Game): number {
  if (g.sk) return skShownAt(g.sk);
  return g.hoi?.showAt ?? g.doubt?.showUntil ?? 0;
}

/** Whether 次へ ends the game, for the words on the button. */
export function revealLast(g: Game): boolean {
  if (g.sk) return skLast(g.sk, g.oneLoss);
  if (g.clap) return clapWon(g.clap, g.oneLoss);
  if (g.doubt) return g.doubt.over;
  if (g.maru) return maruOver(g.maru, g.participants, g.oneLoss);
  if (g.hikari) return hikariOver(g.hikari, g.participants, g.oneLoss);
  if (g.hoi) return hoiLast(g.hoi);
  if (g.ladder) return ladderLast(g.ladder);
  const asked = g.kieta ?? g.stroop ?? g.ato;
  return !!asked && asked.index + 1 >= asked.config.questions;
}

/** 次へ was pressed. True when the game is over. */
export function leaveReveal(g: Game, now: number, rand: () => number): boolean {
  if (!onReveal(g) || now < revealAt(g)) return false;
  if (revealLast(g)) return true;
  if (g.sk) nextSk(g.sk, now, rand);
  else if (g.clap) nextClap(g.clap, now);
  else if (g.doubt) closeDoubtScene(g.doubt);
  else if (g.maru) nextMaru(g.maru, now);
  else if (g.hikari) nextHikari(g.hikari, now, rand);
  else if (g.hoi) nextHoi(g.hoi, now);
  else if (g.ladder) nextLadder(g.ladder, now);
  else if (g.kieta) nextKieta(g.kieta, now, rand);
  else if (g.stroop) nextStroop(g.stroop, now, rand);
  else if (g.ato) nextAto(g.ato, now, rand);
  return false;
}
