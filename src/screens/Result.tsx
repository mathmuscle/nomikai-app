import { GameLine } from "../GameBrowse";
import { InviteToggle, suggestFor } from "./Lobby";
import type { RoomProps } from "./RoomScreen";
import { formatSec, nameOf } from "./common";
import Penalties from "./Penalties";
import { useDrawOver } from "./PenaltyDraw";
import Stats from "./Stats";
import { kindOf } from "../games";
import { joinedPlayers } from "../../shared/room";
import { WinLose } from "./WinLose";
import { SurveyBars } from "./PartyPlay";
import { QuizReview } from "./PartyPlay2";
import { groupAnswers } from "./PartyPlay3";
import { UmigameResult } from "./UmigamePlay";
import { HandIcon } from "./HandIcon";
import { KUJI_LABEL, RankGroups } from "./PartyPlay4";
import { chickenDiff, chickenValue, kujiCardOf } from "../../shared/party4";
import { LadderResult } from "./LadderPlay";
import { PaintResult } from "./PaintPlay";
import { hikariLength } from "../../shared/kioku";
import { ClapResult, EchoResult } from "./RhythmPlay";
import { katakanaScores } from "../../shared/katakana";
import { gestureScores } from "../../shared/party2";
import { memoryPairs } from "../../shared/party6";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ShinkenResult } from "./ShinkenPlay";
import { TraitorResult } from "./TraitorPlay";
import { DefuseEnding, DefuseResult } from "./DefusePlay";
import { BingoResult, MaruResult } from "./PartyPlay7";
import { HitokotoResult } from "./HitokotoPlay";
import { DarenoResult, DotchiResult } from "./TalkPlay";
import { BabaResult, DoubtResult, NanaResult } from "./CardPlay";
import { DaifugoResult } from "./DaifugoPlay";
import { MahjongResult } from "./MahjongPlay";
import { DarumaResult, StackResult } from "./PartyPlay6";
import { SlotResult } from "./SlotPlay";
import { ApproxReview, NumTouchResult, RelayResult, TiltResult, UnuboreResult } from "./PartyPlay5";
import { useReveal } from "./reveal";
import { ApproxTeamReview, TeamDot, TeamOutcome, waraiTeamScore } from "./TeamPlay";
import { relayTeamOf, NUMTOUCH_COUNT } from "../../shared/party5";

import { ngTeamCount } from "../../shared/party";
import { TEAMS } from "../../shared/teamplay";
import type { BreakReason, GameType, Team } from "../../shared/types";

const BREAK_LABEL: Record<BreakReason, string> = {
  mismatch: "つながらない！",
  n: "「ん」で終わり！",
  missed: "描けなかった",
};

export default function Result(props: RoomProps) {
  // A new round starts its own reveal.
  return <ResultScreen key={props.state.gamesPlayed} {...props} />;
}

/** The drum roll first with nothing on the screen, then the places one by one, then everything else. */
function ResultScreen(props: RoomProps) {
  const { state, me, send } = props;
  const penaltyEnd = useRef<HTMLDivElement>(null);
  const { stage, rowMs, body, skip } = useReveal(state, me);
  // With 罰ゲーム, everything about the next game waits until someone on this phone says they are done.
  const noPenalty = state.game!.result!.penalties.length === 0 && !state.game!.result!.draw;
  const [done, setDone] = useState(noPenalty);
  if (stage === "roll")
    return (
      <main className="page result">
        <h2 className="page-title result-banner">結果発表</h2>
        {state.game!.defuse ? (
          <DefuseEnding defuse={state.game!.defuse} me={me} />
        ) : (
          <div className="card reveal-roll" role="status">
            <span>結果は…</span>
          </div>
        )}
      </main>
    );
  return (
    <main className="page result">
      <h2 className="page-title result-banner">結果発表</h2>
      <div ref={body} className={`result-body ${stage === "rows" ? "opening" : ""}`} style={{ "--row-ms": `${rowMs}ms` } as CSSProperties}>
        <GameResult {...props} />
      </div>
      {stage === "rows" ? (
        <button className="btn ghost" onClick={skip}>
          すぐに全部見る
        </button>
      ) : (
        <>
          <Penalties {...props} />
          <div ref={penaltyEnd} />
          {done && <NextGames state={state} send={send} jump={!noPenalty} />}
          <StatsToggle state={state} me={me} />
          <section className="card next-step">
            <h3 className="sticker-title">ほかの進め方</h3>
            <button className="btn ghost" onClick={() => send({ type: "openEntry", sameGame: true })}>
              参加する人を変えて同じゲーム
            </button>
            <button className="btn" onClick={() => send({ type: "openSeating" })}>
              席替えチェンジ！
            </button>
            <p className="hint">同じメンバーならすぐ次の回が始まります。人が増えたり減ったりしたときは参加確認に進みます。</p>
          </section>
          <InviteToggle code={state.code} />
          <button className="btn ghost" onClick={() => send({ type: "toLobby" })}>
            待合室に戻る
          </button>
          <NextBar {...props} penaltyEnd={penaltyEnd} done={done} onDone={() => setDone(true)} />
        </>
      )}
    </main>
  );
}

function GameResult(props: RoomProps) {
  const game = props.state.game!;
  return (
    <>
      {game.shiritori ? (
        <ShiritoriResult {...props} />
      ) : game.bomb ? (
        <BombResult {...props} />
      ) : game.wordwolf ? (
        <WolfResult {...props} />
      ) : game.ngword ? (
        <NgResult {...props} />
      ) : game.survey ? (
        <SurveyResult {...props} />
      ) : game.number ? (
        <NumberResult {...props} />
      ) : game.kokon ? (
        <KokonResult {...props} />
      ) : game.gesture ? (
        <GestureResult {...props} />
      ) : game.katakana ? (
        <KatakanaResult {...props} />
      ) : game.hitokoto ? (
        <>
          <TeamScores {...props} />
          <HitokotoResult {...props} />
        </>
      ) : game.dotchi ? (
        <DotchiResult {...props} />
      ) : game.dareno ? (
        <DarenoResult {...props} />
      ) : game.quiz ? (
        <QuizResult {...props} />
      ) : game.match ? (
        <MatchResult {...props} />
      ) : game.mash ? (
        <MashResult {...props} />
      ) : game.liar ? (
        <LiarResult {...props} />
      ) : game.tel ? (
        <TelResult {...props} />
      ) : game.yamanote ? (
        <>
          <p className="summary">山手線ゲーム おつかれさま！（お題{game.yamanote.count}つ）</p>
          {game.result!.losers.length > 0 && <WinLose {...props} />}
        </>
      ) : game.yubi ? (
        <WinLose {...props} />
      ) : game.roulette ? (
        <RouletteResult {...props} />
      ) : game.hilo ? (
        <HiloResult {...props} />
      ) : game.kuji ? (
        <KujiResult {...props} />
      ) : game.janken ? (
        <JankenResult {...props} />
      ) : game.poker ? (
        <PokerResult {...props} />
      ) : game.chicken ? (
        <ChickenResult {...props} />
      ) : game.chinchiro ? (
        <>
          <p className="summary">最終得点（{game.chinchiro.history.length}回勝負）</p>
          <WinLose
            {...props}
            scores={game.chinchiro.scores}
            note={(id) => {
              const n = game.chinchiro!.scores[id] ?? 0;
              return `${n > 0 ? "+" : ""}${n}点`;
            }}
          />
        </>
      ) : game.warai ? (
        <WaraiResult {...props} />
      ) : game.stealth ? (
        <StealthResult {...props} />
      ) : game.pittari ? (
        <PittariResult {...props} />
      ) : game.king ? (
        <p className="summary">王様ゲーム おつかれさま！（{game.king.round}ラウンド）</p>
      ) : game.relay ? (
        <>
          <RelayResult {...props} />
          <WinLose {...props} teams={game.relay.teams && Object.fromEntries(game.participants.map((id) => [id, relayTeamOf(game.relay!, id)!]))} />
        </>
      ) : game.nyokki || game.banana ? (
        <WinLose {...props} />
      ) : game.unubore ? (
        <UnuboreResult {...props} />
      ) : game.approx?.teams ? (
        <>
          <TeamOutcome state={props.state} teams={game.approx.teams} score={(t) => `${game.approx!.scores[t]}点`} />
          <WinLose {...props} teams={game.approx.teams} />
          <ApproxTeamReview {...props} />
        </>
      ) : game.approx ? (
        <>
          <p className="summary">得点（ニアピン+1・一番遠い−1）</p>
          <WinLose {...props} scores={game.approx.scores} />
          <ApproxReview {...props} />
        </>
      ) : game.tilt ? (
        <TiltResult {...props} />
      ) : game.stroop ? (
        <>
          <p className="summary">得点（一番早い正解2点・ほかの正解1点）</p>
          <WinLose {...props} scores={game.stroop.scores} />
        </>
      ) : game.clap ? (
        <ClapResult {...props} />
      ) : game.echo ? (
        <EchoResult {...props} />
      ) : game.bingo ? (
        <BingoResult {...props} />
      ) : game.maru ? (
        <>
          <WinLose
            {...props}
            scores={Object.fromEntries(game.participants.map((id) => [id, game.maru!.out[id] ?? Infinity]))}
            note={(id) => (game.maru!.out[id] === undefined ? "生き残り" : `${game.maru!.out[id] + 1}問目で脱落`)}
          />
          <MaruResult {...props} />
        </>
      ) : game.kieta ? (
        <>
          <p className="summary">得点（一番早い正解2点・ほかの正解1点）</p>
          <WinLose {...props} scores={game.kieta.scores} />
        </>
      ) : game.ladder ? (
        <LadderResult {...props} />
      ) : game.paint ? (
        <PaintResult {...props} />
      ) : game.hikari ? (
        <WinLose
          {...props}
          scores={Object.fromEntries(game.participants.map((id) => [id, game.hikari!.out[id] ?? Infinity]))}
          note={(id) => (game.hikari!.out[id] === undefined ? "生き残り" : `${hikariLength(game.hikari!.out[id])}個のときに脱落`)}
        />
      ) : game.umigame ? (
        <UmigameResult {...props} />
      ) : game.traitor ? (
        <TraitorResult {...props} />
      ) : game.sugo ? (
        <WinLose {...props} />
      ) : game.defuse ? (
        <DefuseResult {...props} />
      ) : game.sk ? (
        <ShinkenResult {...props} />
      ) : game.hoi ? (
        <>
          <p className="summary">アウトの回数{game.result!.losers.length === 0 && "：全員同じで引き分け！"}</p>
          <WinLose {...props} scores={Object.fromEntries(game.participants.map((id) => [id, -(game.hoi!.hits[id] ?? 0)]))} note={(id) => `${game.hoi!.hits[id] ?? 0}回`} />
        </>
      ) : game.baba ? (
        <BabaResult {...props} />
      ) : game.nana ? (
        <NanaResult {...props} />
      ) : game.doubt ? (
        <DoubtResult {...props} />
      ) : game.daifugo ? (
        <DaifugoResult {...props} />
      ) : game.mahjong ? (
        <MahjongResult {...props} />
      ) : game.stack || game.stackRace ? (
        <>
          <StackResult {...props} />
          <WinLose {...props} />
        </>
      ) : game.slot ? (
        <SlotResult {...props} />
      ) : game.daruma ? (
        <DarumaResult {...props} />
      ) : game.ato ? (
        <>
          <p className="summary">得点（一番早い正解2点・ほかの正解1点・まちがい−1点）</p>
          <WinLose {...props} scores={game.ato.scores} />
        </>
      ) : game.memory ? (
        <>
          <p className="summary">取ったペアの数</p>
          <WinLose {...props} scores={memoryPairs(game.memory, game.participants)} unit="組" />
        </>
      ) : game.numtouch?.teams ? (
        <NumTouchTeamResult {...props} />
      ) : game.numtouch ? (
        <NumTouchResult {...props} />
      ) : (
        <TimingResult {...props} />
      )}
    </>
  );
}

/** 次はこれ？: three games for these people. One press takes everyone to the rules, with the usual settings. */
function NextGames({ state, send, jump }: Pick<RoomProps, "state" | "send"> & { jump: boolean }) {
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    if (jump) box.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [jump]);
  // People whose phones are offline sit the next game out.
  const joined = joinedPlayers(state).filter((id) => state.players.find((p) => p.id === id)?.connected);
  const games = suggestFor(state, joined, state.game!.type)[0] ?? [];
  if (games.length === 0) return null;
  return (
    <section ref={box} className="suggest">
      <div className="suggest-head">
        <h3 className="sticker-title">次はこれ？</h3>
      </div>
      {games.map((g) => (
        <div key={g.id} className={`game-card row-card kind-${kindOf(g.id)}`}>
          <button className="game-head" onClick={() => send({ type: "quickGame", game: g.id as GameType })}>
            <GameLine game={g} />
          </button>
        </div>
      ))}
      <p className="hint">押すと、全員のスマホがルール画面に変わります。</p>
    </section>
  );
}

/**
 * The buttons that stay at the bottom. Choosing the next game takes everyone off this screen, so with
 * 罰ゲーム they come only after this phone has shown them all and someone says they are done.
 */
function NextBar({ state, send, penaltyEnd, done, onDone }: RoomProps & { penaltyEnd: React.RefObject<HTMLDivElement | null>; done: boolean; onDone: () => void }) {
  const [seen, setSeen] = useState(false);
  /** The draw is on the screen, so there is nowhere to send people. */
  const [atDraw, setAtDraw] = useState(false);
  const result = state.game!.result!;
  const drawn = useDrawOver(result.draw);
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (done || seen) return;
    const check = () => {
      if (!drawn) {
        const { top, bottom } = penaltyEnd.current!.previousElementSibling!.getBoundingClientRect();
        setAtDraw(bottom > 80 && top < bar.current!.getBoundingClientRect().top - 120);
        return;
      }
      // Seen once the end of the list has come up above this bar.
      if (penaltyEnd.current!.getBoundingClientRect().top <= bar.current!.getBoundingClientRect().top + 20) setSeen(true);
    };
    check();
    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    return () => {
      window.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
    };
  }, [done, seen, drawn, penaltyEnd]);

  /** To the first 罰ゲーム; when the list is longer than the screen, the next press goes further down. */
  const showPenalties = () => {
    const top = penaltyEnd.current!.previousElementSibling!.getBoundingClientRect().top - 72;
    window.scrollBy({ top: top > 8 || !drawn ? top : window.innerHeight * 0.6, behavior: "smooth" });
  };

  return (
    <div className="result-bar" ref={bar}>
      {done ? (
        <>
          <button className="btn primary big" onClick={() => send({ type: "replaySame" })}>
            同じゲーム
          </button>
          <button className="btn big" onClick={() => send({ type: "openEntry", sameGame: false })}>
            別のゲーム
          </button>
        </>
      ) : seen ? (
        <button className="btn big wide" onClick={onDone}>
          罰ゲームが終わったら次へ
        </button>
      ) : !drawn && atDraw ? (
        <p className="ready-wait draw-wait">決まったら次へ進めます</p>
      ) : !drawn ? (
        <button className="btn primary big wide" onClick={showPenalties}>
          罰ゲームをする人を決める
        </button>
      ) : (
        <button className="btn primary big wide" onClick={showPenalties}>
          罰ゲームを見る
        </button>
      )}
    </div>
  );
}

/** 今日の戦績 starts folded, so the result and the penalties fit on fewer screens. */
function StatsToggle({ state, me }: { state: RoomProps["state"]; me: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "今日の戦績を閉じる" : "今日の戦績を見る"}
      </button>
      {open && <Stats state={state} me={me} />}
    </>
  );
}

function TimingResult({ state, me }: RoomProps) {
  const game = state.game!;
  const r = game.result!;
  const target = game.targetSec ?? 0;
  const teamOf = (id: string) => state.players.find((p) => p.id === id)?.team;
  return (
    <>
      <p className="summary">目標 {target} 秒</p>
      {r.teams && (
        <div className="team-results">
          {r.teams.map((t) => {
            const won = r.winners.some((id) => teamOf(id) === t.team);
            return (
              <div key={t.team} className={`card team-result team-${t.team} ${won ? "won" : "lost"}`}>
                <div className="team-label">チーム{t.team}</div>
                <div className="team-score">{t.avgDiffMs === null ? "記録なし" : `平均 ±${formatSec(t.avgDiffMs)}秒`}</div>
                <div className="team-outcome">{won ? "勝ち！" : r.winners.length ? "負け" : "引き分け"}</div>
              </div>
            );
          })}
        </div>
      )}
      <ol className="ranking">
        {r.rows.map((row) => {
          const loser = r.losers.includes(row.playerId);
          const winner = r.winners.includes(row.playerId);
          const team = teamOf(row.playerId);
          return (
            <li key={row.playerId} className={`${loser ? "loser" : ""} ${winner ? "winner" : ""} ${row.playerId === me ? "me" : ""}`}>
              <span className="rank">{row.rank}</span>
              <span className="who">
                {r.teams && team && <span className={`team-dot team-${team}`}>{team}</span>}
                {nameOf(state, row.playerId)}
              </span>
              <span className="time">
                {row.elapsedMs === null ? (
                  "未記録"
                ) : (
                  <>
                    {formatSec(row.elapsedMs)}秒
                    <small>
                      {row.elapsedMs >= target * 1000 ? "+" : "−"}
                      {formatSec(row.diffMs!)}
                    </small>
                  </>
                )}
              </span>
              {winner && <span className="mark win">勝ち</span>}
              {loser && <span className="mark lose">負け</span>}
            </li>
          );
        })}
      </ol>
    </>
  );
}

function ShiritoriResult({ state, me }: RoomProps) {
  const sh = state.game!.shiritori!;
  const r = state.game!.result!;
  const breakAt = (c: number, t: number) => r.breaks?.find((b) => b.chain === c && b.turn === t);
  const allOk = (r.breaks ?? []).length === 0;

  return (
    <>
      <p className="summary">{allOk ? "全部つながった！全員の勝ち" : "答え合わせ"}</p>
      {r.teamLinks && (
        <div className="team-results">
          {r.teamLinks.map((t) => {
            const won = r.winners.length > 0 && sh.chains.some((c) => c.team === t.team && r.winners.includes(c.order[0]));
            return (
              <div key={t.team} className={`card team-result team-${t.team} ${won ? "won" : "lost"}`}>
                <div className="team-label">チーム{t.team}</div>
                <div className="team-score">
                  {t.ok}/{t.total} つながった
                </div>
                <div className="team-outcome">{won ? "勝ち！" : r.winners.length ? "負け" : "引き分け"}</div>
              </div>
            );
          })}
        </div>
      )}
      {sh.chains.map((chain, c) => (
        <section key={c} className="chain">
          {chain.team && <h3 className={`sticker-title team-label-sticker team-${chain.team}`}>チーム{chain.team}</h3>}
          <div className="chain-start">
            スタート「<strong>{chain.startWord}</strong>」
          </div>
          {chain.turns.map((turn, t) => {
            const br = breakAt(c, t);
            if (turn.passed)
              return (
                <div key={t} className={`chain-turn passed ${turn.playerId === me ? "me" : ""}`}>
                  <span className="chain-name">{nameOf(state, turn.playerId)}</span>
                  <strong>パス</strong>
                </div>
              );
            return (
              <div key={t} className={`chain-turn ${br ? "broken" : ""} ${turn.playerId === me ? "me" : ""}`}>
                <div className="chain-img">{turn.image ? <img src={turn.image} alt={`${nameOf(state, turn.playerId)}の絵`} /> : <span>白紙</span>}</div>
                <div className="chain-info">
                  <span className="chain-name">{nameOf(state, turn.playerId)}</span>
                  <strong className="chain-word">{turn.word ?? "（答えなし）"}</strong>
                </div>
                {br && <span className="mark lose">{BREAK_LABEL[br.reason]}</span>}
              </div>
            );
          })}
        </section>
      ))}
    </>
  );
}

function BombResult(props: RoomProps) {
  const { state } = props;
  const b = state.game!.bomb!;
  const loser = state.game!.result!.losers[0];
  return (
    <>
      <p className="summary">{loser ? `${nameOf(state, loser)} さんが爆弾を引いた！` : "爆弾は見つかりませんでした"}</p>
      <WinLose {...props} />
      <div className={`bomb-grid tiles-${b.config.tiles}`}>
        {Array.from({ length: b.config.tiles }, (_, i) => {
          const o = b.opened.find((x) => x.tile === i);
          return (
            <div key={i} className={`bomb-tile ${i === b.bomb ? "boom" : o ? "safe" : ""}`}>
              {i === b.bomb ? "BOMB" : o ? <small>{nameOf(state, o.playerId)}</small> : i + 1}
            </div>
          );
        })}
      </div>
    </>
  );
}

function WolfResult(props: RoomProps) {
  const { state } = props;
  const w = state.game!.wordwolf!;
  const wolfWon = state.game!.result!.winners.some((id) => w.wolves.includes(id));
  let why = "投票が同数でウルフは逃げ切った";
  if (w.votedOut && !w.wolves.includes(w.votedOut)) why = `${nameOf(state, w.votedOut)} さんはウルフではなかった`;
  else if (w.votedOut && wolfWon) why = `ウルフがお題「${w.majorityWord}」を当てて逆転！`;
  else if (w.votedOut) why = w.wolfGuess ? `ウルフの答え「${w.wolfGuess}」はハズレ` : "ウルフを見つけた！";
  return (
    <>
      <h3 className={`outcome-banner ${wolfWon ? "wolf" : "citizen"}`}>{wolfWon ? "ウルフの勝ち" : "市民の勝ち"}</h3>
      <p className="summary">{why}</p>
      <WinLose {...props} />
      <div className={`word-reveal ${w.config.topics === 3 ? "three" : ""}`}>
        <div className="card">
          <small>市民のお題</small>
          <strong>{w.majorityWord}</strong>
        </div>
        {w.config.topics === 3 ? (
          w.wolves.map((id) => (
            <div key={id} className="card wolf-word">
              <small>ウルフ {nameOf(state, id)}</small>
              <strong>{w.words[id]}</strong>
            </div>
          ))
        ) : (
          <div className="card wolf-word">
            <small>ウルフのお題</small>
            <strong>{w.minorityWord}</strong>
          </div>
        )}
      </div>
      <p className="summary">ウルフ：{w.wolves.map((id) => nameOf(state, id)).join("、")}</p>
    </>
  );
}

function NgResult(props: RoomProps) {
  const { state } = props;
  const n = state.game!.ngword!;
  const players = state.game!.participants;
  const count = (t: Team) => {
    const { left, size } = ngTeamCount(n, players, t);
    return `残り${left}／${size}人`;
  };
  return (
    <>
      {n.teams && <TeamOutcome state={state} teams={n.teams} score={count} />}
      <p className="summary">{n.teams ? "残っている人の割合が多いチームの勝ち" : n.out.length === 0 ? "誰も言わなかった！全員の勝ち" : "生き残った人の勝ち"}</p>
      <div className="ng-list">
        {(n.teams ? TEAMS.flatMap((t) => players.filter((id) => n.teams![id] === t)) : players).map((id) => {
          const out = n.out.find((o) => o.playerId === id);
          return (
            <div key={id} className={`card ng-row ${out ? "out" : ""}`}>
              <div className="ng-info">
                <span className="ng-name">
                  <TeamDot team={n.teams?.[id]} />
                  {nameOf(state, id)}
                </span>
                <strong className="ng-word">{n.words[id]}</strong>
              </div>
              <span className={`mark ${out ? "lose" : "win"}`}>{out ? "アウト" : "セーフ"}</span>
            </div>
          );
        })}
      </div>
    </>
  );
}

function SurveyResult({ state }: RoomProps) {
  const v = state.game!.survey!;
  return (
    <>
      <p className="summary">アンケートのまとめ（勝ち負けなし）</p>
      {v.history.map((h, i) => (
        <section key={i} className="card survey-summary">
          <h3 className="question-small">{h.question}</h3>
          <SurveyBars state={state} counts={h.counts} />
        </section>
      ))}
    </>
  );
}

function TeamScores({ state }: RoomProps) {
  const r = state.game!.result!;
  if (!r.teamScores) return null;
  const teamOf = (id: string) => state.players.find((p) => p.id === id)?.team;
  return (
    <div className="team-results">
      {r.teamScores.map((t) => {
        const won = r.winners.some((id) => teamOf(id) === t.team);
        return (
          <div key={t.team} className={`card team-result team-${t.team} ${won ? "won" : "lost"}`}>
            <div className="team-label">チーム{t.team}</div>
            <div className="team-score">平均 {t.score}点</div>
            <div className="team-outcome">{won ? "勝ち！" : r.winners.length ? "負け" : "引き分け"}</div>
          </div>
        );
      })}
    </div>
  );
}

function NumberResult(props: RoomProps) {
  const { state } = props;
  const n = state.game!.number!;
  const r = state.game!.result!;
  return (
    <>
      <p className="summary spoiler">{r.losers.length === 0 ? "全員ぴったり！全員の勝ち" : "答え合わせ（大きい順）"}</p>
      <div className="card topic-card">
        <span className="sticker-title">お題</span>
        <strong>{n.topic}</strong>
      </div>
      <ol className="order-list">
        {n.order.map((id, i) => {
          const wrong = r.losers.includes(id);
          return (
            <li key={id} className={`card order-row ${wrong ? "wrong" : "right"}`}>
              <span className="order-no">{i + 1}</span>
              <span className="who">{nameOf(state, id)}</span>
              <span className="order-num">{n.numbers[id]}</span>
              <span className={`mark ${wrong ? "lose" : "win"}`}>{wrong ? "ずれた" : "OK"}</span>
            </li>
          );
        })}
      </ol>
    </>
  );
}

function KokonResult(props: RoomProps) {
  const { state } = props;
  const k = state.game!.kokon!;
  return (
    <>
      <p className="summary">
        「{k.topic}」で{k.count}個つながった
      </p>
      <p className="summary">{k.loser ? `${nameOf(state, k.loser)} さんが詰まった！` : "途中で終わりました"}</p>
      <WinLose {...props} />
    </>
  );
}

function GestureResult(props: RoomProps) {
  const { state } = props;
  const ge = state.game!.gesture!;
  return (
    <>
      <TeamScores {...props} />
      <WinLose {...props} scores={gestureScores(ge)} />
      {ge.turns.map((t) => (
        <section key={t.playerId} className="card gesture-turn">
          <h3 className="question-small">
            {nameOf(state, t.playerId)}：正解{t.correct.length}個
          </h3>
          {t.correct.length > 0 && <p className="topic-list">正解：{t.correct.map((x, i) => (t.guessedBy?.[i] ? `${x}（${nameOf(state, t.guessedBy[i]!)}）` : x)).join("、")}</p>}
          {t.passed.length > 0 && <p className="topic-list">パス：{t.passed.join("、")}</p>}
        </section>
      ))}
    </>
  );
}

function KatakanaResult(props: RoomProps) {
  const { state } = props;
  const k = state.game!.katakana!;
  return (
    <>
      <TeamScores {...props} />
      <WinLose {...props} scores={katakanaScores(k)} />
      {k.turns.map((t) => (
        <section key={t.playerId} className="card gesture-turn">
          <h3 className="question-small">
            {nameOf(state, t.playerId)}：正解{t.correct.length}個・アウト{t.outs.length}回
          </h3>
          {t.correct.length > 0 && <p className="topic-list">正解：{t.correct.map((c) => (c.by ? `${c.topic}（${nameOf(state, c.by)}）` : c.topic)).join("、")}</p>}
          {t.outs.length > 0 && <p className="topic-list">アウト：{t.outs.map((o) => `${o.topic}（気づいた人：${nameOf(state, o.by)}）`).join("、")}</p>}
          {t.passed.length > 0 && <p className="topic-list">パス：{t.passed.join("、")}</p>}
        </section>
      ))}
    </>
  );
}

function QuizResult(props: RoomProps) {
  return (
    <>
      <TeamScores {...props} />
      <p className="summary">最終スコア</p>
      <WinLose {...props} scores={props.state.game!.quiz!.scores} />
      <QuizReview state={props.state} me={props.me} />
    </>
  );
}

function MatchResult(props: RoomProps) {
  const m = props.state.game!.match!;
  return (
    <>
      <TeamScores {...props} />
      <WinLose {...props} scores={m.scores} />
      {m.history.map((h, i) => (
        <section key={i} className="card survey-summary">
          <h3 className="question-small">{h.topic}</h3>
          {groupAnswers(h.answers).map(([a, ids]) => (
            <p key={a} className="topic-list">
              <strong>{a}</strong>：{ids.map((id) => nameOf(props.state, id)).join("、")}
            </p>
          ))}
        </section>
      ))}
    </>
  );
}

function MashResult(props: RoomProps) {
  const m = props.state.game!.mash!;
  return (
    <>
      <TeamScores {...props} />
      <p className="summary">{m.config.seconds}秒の連打回数</p>
      <WinLose {...props} scores={m.counts} unit="回" />
    </>
  );
}

function LiarResult(props: RoomProps) {
  const l = props.state.game!.liar!;
  return (
    <>
      <WinLose {...props} scores={l.scores} />
      {l.order.map((id) => {
        const e = l.entries[id];
        if (!e) return null;
        return (
          <section key={id} className="card survey-summary">
            <h3 className="question-small">{nameOf(props.state, id)} さんのウソ</h3>
            <p className="topic-list">
              <strong>{e.statements[e.lie]}</strong>
            </p>
          </section>
        );
      })}
    </>
  );
}

function TelResult({ state }: RoomProps) {
  const t = state.game!.tel!;
  const last = [...t.steps].reverse().find((s) => s.kind === "guess" && s.word);
  return (
    <>
      <p className="summary">
        お題「{t.topic}」→ 最後は「{last?.word ?? "？"}」
      </p>
      <section className="chain">
        <div className="chain-start">
          お題「<strong>{t.topic}</strong>」
        </div>
        {t.steps.map((st, i) => (
          <div key={i} className="chain-turn">
            {st.kind === "draw" ? (
              <div className="chain-img">{st.image ? <img src={st.image} alt={`${nameOf(state, st.playerId)}の絵`} /> : <span>白紙</span>}</div>
            ) : (
              <div className="chain-img word">{st.word ?? "（答えなし）"}</div>
            )}
            <div className="chain-info">
              <span className="chain-name">{nameOf(state, st.playerId)}</span>
              <strong className="chain-word">{st.kind === "draw" ? "が描いた" : "の答え"}</strong>
            </div>
          </div>
        ))}
      </section>
    </>
  );
}

function RouletteResult({ state }: RoomProps) {
  const r = state.game!.roulette!;
  if (r.spins.length === 0) return <p className="summary">ルーレットはまわしませんでした</p>;
  return (
    <ul className="ranking">
      {r.spins.map((s, i) => (
        <li key={i}>
          <span className="who">
            {s.purpose}：{nameOf(state, s.playerId)}
            {s.penalty && `（${s.penalty.text}）`}
          </span>
        </li>
      ))}
    </ul>
  );
}

function HiloResult(props: RoomProps) {
  const h = props.state.game!.hilo!;
  return (
    <>
      <p className="summary">数字の流れ：{h.history.map((x, i) => (i === 0 ? `${x.from} → ${x.to}` : h.history[i - 1].to === x.from ? ` → ${x.to}` : `、新しいカード ${x.from} → ${x.to}`)).join("")}</p>
      <WinLose {...props} />
    </>
  );
}

function KujiResult(props: RoomProps) {
  const { state, me } = props;
  const k = state.game!.kuji!;
  // ハズレ last, so that it is the last to turn over.
  const place = { hit: 0, safe: 1, miss: 2 };
  const order = (id: string) => place[kujiCardOf(k, id) ?? "safe"];
  const ids = [...state.game!.participants].sort((a, b) => order(a) - order(b));
  return (
    <ul className="ranking">
      {ids.map((id) => {
        const c = kujiCardOf(k, id) ?? "safe";
        return (
          <li key={id} className={`${c === "hit" ? "winner" : ""} ${c === "miss" ? "loser" : ""} ${id === me ? "me" : ""}`}>
            <span className="who">{nameOf(state, id)}</span>
            <span className={`mark ${c === "hit" ? "win" : c === "miss" ? "lose" : "safe"}`}>{KUJI_LABEL[c]}</span>
          </li>
        );
      })}
    </ul>
  );
}

function JankenResult(props: RoomProps) {
  const j = props.state.game!.janken!;
  return (
    <>
      <p className="summary">
        {j.oya && `親 対 全員（親は${nameOf(props.state, j.oya)}さん）・`}
        {j.config.rule === "win" ? "勝ち残り" : j.config.rule === "lose" ? "負け残り" : "順位決め"}・{j.history.length}回勝負
      </p>
      {j.config.rule === "rank" ? <RankGroups state={props.state} me={props.me} groups={j.groups ?? []} /> : <WinLose {...props} />}
      {j.history.map((round, i) => (
        <p key={i} className="hint">
          {i + 1}回目：
          {j.oya ? (
            <>
              親 <HandIcon hand={round.hands[j.oya]} /> {Object.keys(round.hands).length - 1}人 → {Object.keys(round.hands).length - 1 - round.out.length}人
            </>
          ) : Object.entries(round.hands).map(([id, hd]) => (
            <span key={id} className="hand-of">
              {nameOf(props.state, id)} <HandIcon hand={hd} />
            </span>
          ))}
          {round.out.length === 0 ? (j.oya ? "（やり直し）" : "（あいこ）") : ""}
        </p>
      ))}
    </>
  );
}

function PokerResult(props: RoomProps) {
  const { state, me } = props;
  const p = state.game!.poker!;
  const r = state.game!.result!;
  const ids = [...state.game!.participants].sort((a, b) => p.cards[b] - p.cards[a]);
  return (
    <ul className="ranking">
      {ids.map((id) => {
        const won = r.winners.includes(id);
        const lost = r.losers.includes(id);
        return (
          <li key={id} className={`${won ? "winner" : ""} ${lost ? "loser" : ""} ${id === me ? "me" : ""}`}>
            <span className="rank">{p.cards[id]}</span>
            <span className="who">
              {nameOf(state, id)} {(p.swaps[id] ?? 0) > 0 && <small className="note">交換{p.swaps[id]}回</small>}
            </span>
            {won && <span className="mark win">勝ち</span>}
            {lost && <span className="mark lose">負け</span>}
          </li>
        );
      })}
    </ul>
  );
}

function ChickenResult(props: RoomProps) {
  const { state, me } = props;
  const c = state.game!.chicken!;
  const r = state.game!.result!;
  const limit = chickenValue(c.bustAt - c.startsAt);
  const ids = [...state.game!.participants].sort((a, b) => Math.abs(chickenDiff(c, a)) - Math.abs(chickenDiff(c, b)));
  return (
    <>
      <p className="summary">隠れていた上限は {limit}！{c.range && `（ヒントは${c.range.join("〜")}）`}</p>
      <ul className="ranking">
        {ids.map((id) => {
          const won = r.winners.includes(id);
          const lost = r.losers.includes(id);
          const ms = c.stops[id];
          const diff = chickenDiff(c, id);
          const gap = diff === 0 ? "ぴったり！" : diff > 0 ? `${diff}オーバー` : `あと${-diff}`;
          return (
            <li key={id} className={`${won ? "winner" : ""} ${lost ? "loser" : ""} ${id === me ? "me" : ""}`}>
              <span className="who">
                {nameOf(state, id)} <small className="note">{ms === undefined ? "最後まで止めず" : `${chickenValue(ms)}でストップ`}（{gap}）</small>
              </span>
              {won && <span className="mark win">勝ち</span>}
              {lost && <span className="mark lose">負け</span>}
            </li>
          );
        })}
      </ul>
    </>
  );
}

function PittariResult(props: RoomProps) {
  const { state } = props;
  const p = state.game!.pittari!;
  return (
    <>
      {(state.game!.result!.winners.length > 0 || state.game!.result!.losers.length > 0) && <WinLose {...props} />}
      {p.groups.map((gr, i) => (
        <section key={i} className="card survey-summary">
          <h3 className="question-small">
            {gr.team ? `チーム${gr.team}：` : ""}目標 {gr.target} → {gr.done ? `${gr.tries.length}回目でぴったり！` : "そろわず"}
          </h3>
          <p className="hint">{gr.tries.map((t) => t.sum).join(" → ")}</p>
        </section>
      ))}
      {p.talkers.length > 0 && <p className="summary">話した人：{p.talkers.map((id) => nameOf(state, id)).join("、")}</p>}
    </>
  );
}

function NumTouchTeamResult(props: RoomProps) {
  const n = props.state.game!.numtouch!;
  const sides = n.teams!;
  const teams = Object.fromEntries(sides.flatMap((t) => t.members.map((id) => [id, t.team])));
  return (
    <>
      <TeamOutcome
        state={props.state}
        teams={teams}
        score={(team) => {
          const t = sides.find((x) => x.team === team)!;
          const miss = t.misses ? `・ミス${t.misses}回` : "";
          return t.doneAt === null ? `${t.next - 1}/${NUMTOUCH_COUNT}まで${miss}` : `${((t.doneAt - n.startAt) / 1000).toFixed(2)}秒でゴール${miss}`;
        }}
      />
      <WinLose {...props} teams={teams} />
    </>
  );
}

function WaraiResult(props: RoomProps) {
  const w = props.state.game!.warai!;
  if (w.teams)
    return (
      <>
        <p className="summary">笑った回数</p>
        <TeamOutcome state={props.state} teams={w.teams} score={(t) => waraiTeamScore(props.state, t)} />
        <WinLose {...props} teams={w.teams} note={(id) => `${w.laughs[id] ?? 0}回`} />
      </>
    );
  return (
    <>
      <p className="summary">笑った回数</p>
      {props.state.game!.result!.losers.length === 0 ? <p className="summary">誰も笑わなかった！</p> : <WinLose {...props} scores={Object.fromEntries(Object.entries(w.laughs).map(([id, n]) => [id, -n]))} note={(id) => `${w.laughs[id] ?? 0}回`} />}
    </>
  );
}

function StealthResult(props: RoomProps) {
  const { state, me } = props;
  const st = state.game!.stealth!;
  const r = state.game!.result!;
  // The losers last, so that they are the last to turn over.
  const lost = (id: string) => Number(r.losers.includes(id));
  const ids = [...state.game!.participants].sort((a, b) => lost(a) - lost(b) || (st.picks[b] ?? 0) - (st.picks[a] ?? 0));
  const count = (n: number) => ids.filter((id) => st.picks[id] === n).length;
  return (
    <ul className="ranking">
      {ids.map((id) => {
        const won = r.winners.includes(id);
        const lost = r.losers.includes(id);
        return (
          <li key={id} className={`${won ? "winner" : ""} ${lost ? "loser" : ""} ${id === me ? "me" : ""}`}>
            <span className="rank">{st.picks[id] ?? "-"}</span>
            <span className="who">
              {nameOf(state, id)} {count(st.picks[id]) > 1 && <small className="note">被った</small>}
            </span>
            {won && <span className="mark win">勝ち</span>}
            {lost && <span className="mark lose">負け</span>}
          </li>
        );
      })}
    </ul>
  );
}
