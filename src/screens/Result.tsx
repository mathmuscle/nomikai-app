import type { RoomProps } from "./RoomScreen";
import { formatSec, nameOf } from "./common";
import Penalties from "./Penalties";
import Stats from "./Stats";
import { SurveyBars } from "./PartyPlay";
import type { BreakReason } from "../../shared/types";

const BREAK_LABEL: Record<BreakReason, string> = {
  mismatch: "つながらない！",
  n: "「ん」で終わり！",
  missed: "描けなかった",
};

export default function Result(props: RoomProps) {
  const { state, me, send } = props;
  const game = state.game!;

  return (
    <main className="page result">
      <h2 className="page-title tilt-banner">結果発表</h2>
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
      ) : (
        <TimingResult {...props} />
      )}
      <Penalties {...props} />
      <Stats state={state} me={me} />
      <section className="card next-step">
        <h3 className="sticker-title tilt">次はどうする？</h3>
        <button className="btn primary big" onClick={() => send({ type: "openEntry", sameGame: true })}>
          同じゲームを続ける
        </button>
        <button className="btn big" onClick={() => send({ type: "openEntry", sameGame: false })}>
          別のゲームにする
        </button>
        <p className="hint">どちらも参加確認に進みます。</p>
      </section>
      <button className="btn ghost" onClick={() => send({ type: "toLobby" })}>
        待合室に戻る
      </button>
    </main>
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

function WinLose({ state, me }: RoomProps) {
  const r = state.game!.result!;
  return (
    <ul className="ranking">
      {state.game!.participants.map((id) => {
        const won = r.winners.includes(id);
        const lost = r.losers.includes(id);
        return (
          <li key={id} className={`${won ? "winner" : ""} ${lost ? "loser" : ""} ${id === me ? "me" : ""}`}>
            <span className="who">{nameOf(state, id)}</span>
            {won && <span className="mark win">勝ち</span>}
            {lost && <span className="mark lose">負け</span>}
          </li>
        );
      })}
    </ul>
  );
}

function BombResult(props: RoomProps) {
  const { state } = props;
  const b = state.game!.bomb!;
  const loser = state.game!.result!.losers[0];
  return (
    <>
      <p className="summary">{loser ? `${nameOf(state, loser)} さんが爆弾を引いた！` : "爆弾は見つかりませんでした"}</p>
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
      <WinLose {...props} />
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
      <h3 className={`outcome-banner tilt ${wolfWon ? "wolf" : "citizen"}`}>{wolfWon ? "ウルフの勝ち" : "市民の勝ち"}</h3>
      <p className="summary">{why}</p>
      <div className="word-reveal">
        <div className="card">
          <small>市民のお題</small>
          <strong>{w.majorityWord}</strong>
        </div>
        <div className="card wolf-word">
          <small>ウルフのお題</small>
          <strong>{w.minorityWord}</strong>
        </div>
      </div>
      <p className="summary">ウルフ：{w.wolves.map((id) => nameOf(state, id)).join("、")}</p>
      <WinLose {...props} />
    </>
  );
}

function NgResult(props: RoomProps) {
  const { state } = props;
  const n = state.game!.ngword!;
  return (
    <>
      <p className="summary">{n.out.length === 0 ? "誰も言わなかった！全員の勝ち" : "生き残った人の勝ち"}</p>
      <div className="ng-list">
        {state.game!.participants.map((id) => {
          const out = n.out.find((o) => o.playerId === id);
          return (
            <div key={id} className={`card ng-row ${out ? "out" : ""}`}>
              <div className="ng-info">
                <span className="ng-name">{nameOf(state, id)}</span>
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
