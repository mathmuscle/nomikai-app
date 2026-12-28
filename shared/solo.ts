// ひとりで試す: a room with one real person in it. It runs entirely on their own phone with the same rules as a
// real room (room.ts), so nothing reaches the server, and the other players are bots (bots.ts).

import { botPlan, movePlan, type BotPlan } from "./bots";
import { relayTilt } from "./party5";
import { applyMessage, joinedPlayers, newRoom, publicView, RoomError } from "./room";
import { unseatPerson } from "./seats";
import { MAX_PLAYERS, type ClientMessage, type RoomState, type SentMessage, type TiltPos } from "./types";

/** Stands where the room code of a real room would be. No real code has 0 or 1 in it. */
export const SOLO_CODE = "SOLO-01";
export const SOLO_ME = "solo-me";
export const SOLO_MIN = 2;
export const SOLO_MAX = MAX_PLAYERS;

const NAMES = [
  "さくら", "けんた", "ゆうき", "みさき", "たくや", "あやか", "だいき", "まなみ", "しょう", "りな",
  "こうへい", "ちひろ", "はると", "かおり", "つばさ", "めぐみ", "りょう", "なつみ", "じゅん", "えり",
  "まさと", "ひかり", "そうた", "ともこ", "いつき", "のぞみ", "かずや", "あおい", "ひろし",
];
const botId = (i: number) => `solo-bot-${i + 1}`;

/**
 * Whose phone plays a beat that only one phone should play: the first participant who is here.
 * In ひとりで試す the others have no phone, so it is always the one in hand.
 */
export function beatKeeper(s: Pick<RoomState, "code" | "players">, participants: string[], me: string): string {
  if (s.code === SOLO_CODE) return me;
  return participants.find((id) => s.players.find((p) => p.id === id)?.connected) ?? participants[0];
}

export class SoloRoom {
  state: RoomState;
  /** Whose screen is showing. This person is played by hand and everyone else by bots, their own player included. */
  viewer = SOLO_ME;
  /** Each bot's appointment: what for, and when. */
  private due = new Map<string, { key: string; at: number }>();

  constructor(
    name: string,
    people: number,
    now: number,
    private rand: () => number = Math.random,
  ) {
    this.state = newRoom(SOLO_CODE, now);
    this.join(SOLO_ME, name, now);
    this.setPeople(people, now);
    this.send({ type: "openSelect" }, now);
  }

  private join(id: string, name: string, now: number) {
    this.state = applyMessage(this.state, id, { type: "join", playerId: id, name }, { now, rand: this.rand });
  }

  /** What the phone of the person being viewed shows. */
  view(): RoomState {
    return publicView(this.state, this.viewer);
  }

  look(id: string) {
    if (!this.state.players.some((p) => p.id === id)) return;
    this.viewer = id;
    this.due.clear();
  }

  /** People can come and go only between games. */
  canSetPeople(): boolean {
    return this.state.phase !== "playing" && this.state.phase !== "ready";
  }

  setPeople(people: number, now: number) {
    if (!this.canSetPeople()) return;
    const n = Math.max(SOLO_MIN, Math.min(SOLO_MAX, Math.round(people)));
    for (let i = 0; i < n - 1; i++) if (!this.state.players.some((p) => p.id === botId(i))) this.join(botId(i), NAMES[i], now);
    const stay = new Set([SOLO_ME, ...Array.from({ length: n - 1 }, (_, i) => botId(i))]);
    const s = structuredClone(this.state);
    for (const p of s.players) {
      if (stay.has(p.id)) continue;
      delete s.entries[p.id];
      if (s.seats) {
        unseatPerson(s.seats, p.id);
        s.seats.away = s.seats.away.filter((id) => id !== p.id);
      }
    }
    s.players = s.players.filter((p) => stay.has(p.id));
    // A game can't be chosen with fewer than two people in it.
    if (s.phase === "select" && joinedPlayers(s).length < 2) s.phase = "entry";
    this.state = s;
    if (!stay.has(this.viewer)) this.look(SOLO_ME);
  }

  /** A press by the person being viewed. Throws RoomError when it isn't allowed, as in a real room. */
  send(msg: SentMessage, now: number) {
    this.state = applyMessage(this.state, this.viewer, msg, { now, rand: this.rand });
  }

  /** Lets the bots whose time has come act. Returns what they did. */
  tick(now: number): { id: string; msg: ClientMessage; error?: string }[] {
    const done: { id: string; msg: ClientMessage; error?: string }[] = [];
    for (const { id } of this.state.players) {
      if (id === this.viewer) continue;
      const did = this.run(id, id, (s) => botPlan(s, id, { now, rand: this.rand, viewer: this.viewer }), now);
      if (did) done.push(did);
    }
    // Someone has to press 次へ when the person testing is sitting out.
    const players = this.state.phase === "playing" ? this.state.game!.participants : [];
    if (players.length && !players.includes(this.viewer)) {
      const did = this.run("move", players[0], (s) => movePlan(s, { now, rand: this.rand, viewer: this.viewer }), now);
      if (did) done.push(did);
    }
    return done;
  }

  private run(slot: string, id: string, planFor: (s: RoomState) => BotPlan | null, now: number) {
    const plan = planFor(this.state);
    if (!plan) {
      this.due.delete(slot);
      return null;
    }
    const arrange = () => {
      const [min, max] = plan.wait;
      this.due.set(slot, { key: plan.key, at: Math.max(now, plan.from ?? 0) + min + this.rand() * Math.max(0, max - min) });
    };
    const due = this.due.get(slot);
    if (due?.key !== plan.key) {
      arrange();
      return null;
    }
    if (now < due.at) return null;
    arrange(); // for the next try, if the situation is still the same after this
    const msg = plan.msg();
    if (!msg) return null;
    try {
      this.state = applyMessage(this.state, id, msg, { now, rand: this.rand });
      return { id, msg };
    } catch (e) {
      if (!(e instanceof RoomError)) throw e;
      return { id, msg, error: e.message };
    }
  }

  /** 傾けバランス: where the balls of the bots still standing are, for the people watching. */
  balls(now: number): ({ id: string } & TiltPos)[] {
    return this.state.players.flatMap(({ id }, i) => {
      if (id === this.viewer) return [];
      const t = now / 1000 + i * 7;
      const ball = relayTilt(this.state, id, { x: 0.35 * Math.sin(t * 1.3) * Math.cos(t * 0.31), y: 0.35 * Math.cos(t * 0.9), wind: t * 0.4 });
      return ball?.to.includes(this.viewer) ? [{ id, ...ball.pos }] : [];
    });
  }
}
