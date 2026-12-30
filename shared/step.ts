// Guards buttons that everyone in the room can press (次へ, 締め切る, 同じゲームを続ける).
// The phone sends along the step it was showing; if the room has already moved on, the press is ignored,
// so two people tapping at once move things along only once.

import type { ClientMessage, RoomState } from "./types";

const GUARDED: ReadonlySet<ClientMessage["type"]> = new Set<ClientMessage["type"]>([
  "surveyNext",
  "matchNext",
  "quizNext",
  "waraiNext",
  "kingNext",
  "kokonOk",
  "kokonOut",
  "gestureEnd",
  "katakanaEnd",
  "hitokotoNext",
  "dotchiNext",
  "darenoNext",
  "yamanoteNext",
  "bananaNext",
  "liarNext",
  "unuboreReveal",
  "closeRound",
  "skipOffline",
  "replaySame",
  "quickGame",
  "openEntry",
  "traitorNext",
  "traitorSwap",
  "mahjongNext",
  "drawRest",
  "echoSkip",
  "echoNext",
  "revealNext",
]);

export function isGuarded(msg: ClientMessage): boolean {
  return GUARDED.has(msg.type);
}

/** Ignore presses this soon after the screen moved on: they were meant for the screen before. */
export const STEP_SETTLE_MS = 600;

/** Names the step the room is at. Uses only what every phone can see, so phone and server agree. */
export function stepOf(s: RoomState): string {
  const g = s.phase === "playing" ? s.game : null;
  if (!g) {
    const draw = s.phase === "result" ? s.game?.result?.draw : undefined;
    // While the draw is on, so that two people pressing at once go on for the others only once.
    return `${s.phase}/${s.gamesPlayed}${draw?.method && draw.doneAt === null ? `/${draw.method}${draw.janken?.round ?? ""}` : ""}`;
  }
  const at = [
    g.survey && [g.survey.index, g.survey.revealed],
    g.match && [g.match.index, g.match.revealed],
    g.quiz && [g.quiz.index, g.quiz.revealed],
    g.warai && [g.warai.index],
    g.king && [g.king.round, !!g.king.command],
    g.kokon && [g.kokon.count],
    g.gesture && [g.gesture.current, g.gesture.stage],
    g.katakana && [g.katakana.current, g.katakana.stage],
    g.hitokoto && [g.hitokoto.turn, g.hitokoto.revealed],
    g.dotchi && [g.dotchi.at, g.dotchi.revealed],
    g.dareno && [g.dareno.at, g.dareno.stage, g.dareno.index, g.dareno.revealed],
    g.yamanote && [g.yamanote.count],
    g.banana && [g.banana.round],
    g.liar && [g.liar.stage, g.liar.index],
    g.unubore && [g.unubore.stage, g.unubore.revealed],
    g.approx && [g.approx.index, g.approx.revealed],
    g.bomb && [g.bomb.opened.length],
    g.wordwolf && [g.wordwolf.stage],
    g.number && [g.number.stage],
    g.tel && [g.tel.steps.length],
    g.shiritori && g.shiritori.chains.map((c) => c.turns.length),
    g.chinchiro && [g.chinchiro.round, g.chinchiro.stage],
    g.baba && [g.baba.draws],
    g.nana && [g.nana.turn, g.nana.board.length, ...Object.values(g.nana.passes)],
    g.doubt && [g.doubt.turn, !!g.doubt.play, !!g.doubt.showing],
    g.maru && [g.maru.index, g.maru.revealed],
    g.kieta && [g.kieta.index, g.kieta.revealed],
    g.ladder && [g.ladder.index, g.ladder.revealed],
    g.hikari && [g.hikari.index, g.hikari.revealed],
    g.stroop && [g.stroop.index, g.stroop.revealed],
    g.ato && [g.ato.index, g.ato.revealed],
    g.hoi && [g.hoi.turn, g.hoi.revealed],
    g.daifugo && [g.daifugo.turns, g.daifugo.step?.queue.length ?? 0],
    g.sk && [g.sk.seq],
    g.mahjong && [g.mahjong.seq],
    g.traitor && [g.traitor.stage, g.traitor.step],
    g.sugo && [g.sugo.turn, g.sugo.stage],
    g.clap && [g.clap.run, g.clap.stage],
    g.echo && [g.echo.index, g.echo.stage],
  ].find(Boolean);
  return `${s.phase}/${s.gamesPlayed}/${g.type}/${g.startedAt}/${(at || []).join(",")}`;
}
