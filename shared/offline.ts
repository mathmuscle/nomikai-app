// When a phone drops out mid-game, the people left can move on without it.

import { babaActive, doubtTurn } from "./cards";
import { childrenOf, parentOf, settled } from "./chinchiro";
import { darenoWaiting } from "./dareno";
import { dotchiStar, dotchiWaiting } from "./dotchi";
import { hitokotoActor, hitokotoWaiting } from "./hitokoto";
import { sugoTurn } from "./party7";
import { SLOT_SPINS } from "./party6";
import { mahjongWaiting } from "./mahjong";
import { echoLeader } from "./rhythm";
import { traitorWaiting } from "./traitor";
import { numberHolder } from "./teamplay";
import type { RoomState } from "./types";

/** Who the game is waiting for, in groups that wait separately (the two teams of ぴったり合計 and 数字タッチ). */
function waitingOn(s: RoomState): string[][] {
  const g = s.phase === "playing" ? s.game : null;
  if (!g) return [];
  const missing = (done: (id: string) => boolean) => [g.participants.filter((id) => !done(id))];
  if (g.baba) return babaActive(g.baba).length > 1 ? [[g.baba.turn]] : [];
  if (g.nana) return [[g.nana.turn]];
  if (g.doubt) return g.doubt.play || g.doubt.over || g.doubt.showing ? [] : [[doubtTurn(g.doubt)]];
  if (g.daifugo) return [[g.daifugo.turn]];
  if (g.sugo) return g.sugo.stage === "roll" ? [[sugoTurn(g.sugo)]] : [];
  if (g.traitor) return [traitorWaiting(g.traitor)];
  if (g.mahjong) return mahjongWaiting(g.mahjong);
  if (g.king) return g.king.command ? [] : [[g.king.king]];
  if (g.hitokoto) {
    if (g.hitokoto.revealed) return [];
    // Once someone has chosen, the acting is over and only the others are awaited.
    const acted = Object.keys(g.hitokoto.votes).length > 0;
    return acted ? [hitokotoWaiting(g.hitokoto)] : [[hitokotoActor(g.hitokoto)], hitokotoWaiting(g.hitokoto)];
  }
  if (g.dotchi) {
    if (g.dotchi.revealed) return [];
    // Without the star's answer there is nothing to reveal, so they are awaited first.
    const star = dotchiStar(g.dotchi);
    return [g.dotchi.picks[star] === undefined ? [star] : dotchiWaiting(g.dotchi)];
  }
  if (g.dareno) return [darenoWaiting(g.dareno)];
  if (g.unubore) return g.unubore.stage === "topic" ? [[g.unubore.chooser]] : [];
  if (g.echo) return g.echo.stage === "make" ? [[echoLeader(g.echo)]] : [];
  if (g.kuji) return missing((id) => g.kuji!.picks[id] !== undefined);
  if (g.slot) return missing((id) => (g.slot!.spins[id]?.length ?? 0) >= SLOT_SPINS);
  if (g.poker) return missing((id) => g.poker!.ready.includes(id));
  if (g.stealth) return missing((id) => g.stealth!.picks[id] !== undefined);
  if (g.pittari) return g.pittari.groups.filter((gr) => !gr.done && !gr.revealed).map((gr) => gr.members.filter((id) => gr.picks[id] === undefined));
  // Nobody else in the team can touch the number they have next.
  if (g.numtouch?.teams) return g.numtouch.teams.map((t) => numberHolder(t)).filter((id) => id !== null).map((id) => [id]);
  if (g.chinchiro) {
    const c = g.chinchiro;
    if (c.stage === "settle") return [];
    if (c.stage === "parent") return [[parentOf(c)]];
    return [childrenOf(c, g.participants).filter((id) => (c.stage === "bet" ? c.bets[id] === undefined : !settled(c.rolls[id] ?? [])))];
  }
  return [];
}

/**
 * The people holding up the game because their phone is offline.
 * Empty while the game is also waiting for someone who is still here.
 * Needs the whole state (not one phone's view), with `connected` up to date.
 */
export function stalledBy(s: RoomState): string[] {
  const online = (id: string) => s.players.find((p) => p.id === id)?.connected ?? false;
  const stalled = waitingOn(s)
    .filter((ids) => !ids.some(online))
    .flat();
  const g = s.game;
  // These games go on without the missing people, which takes at least two others.
  if ((g?.slot || g?.poker || g?.stealth) && g.participants.length - stalled.length < 2) return [];
  return stalled;
}
