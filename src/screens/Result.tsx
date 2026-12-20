import type { RoomProps } from "./RoomScreen";
import { formatSec, nameOf } from "./common";

export default function Result({ state, me, send }: RoomProps) {
  const game = state.game!;
  const r = game.result!;
  const target = game.targetSec ?? 0;
  const myPenalty = r.penalties.find((p) => p.playerId === me);
  const teamOf = (id: string) => state.players.find((p) => p.id === id)?.team;

  return (
    <main className="page result">
      <h2 className="page-title tilt-banner">結果発表</h2>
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

      {r.penalties.length > 0 && (
        <section className="card penalties">
          <h3 className="sticker-title tilt">罰ゲーム</h3>
          {r.penalties.map((p) => (
            <div key={p.playerId} className="penalty">
              <strong>{nameOf(state, p.playerId)}</strong>
              <span>{p.text}</span>
            </div>
          ))}
          {myPenalty && !myPenalty.rerolled && (
            <button className="btn small" onClick={() => send({ type: "reroll" })}>
              別の罰ゲームにする（1回だけ）
            </button>
          )}
        </section>
      )}

      <button className="btn primary big" onClick={() => send({ type: "selectGame", game: "timing", config: game.config })}>
        同じ設定でもう一回
      </button>
      <button className="btn" onClick={() => send({ type: "toLobby" })}>
        ゲーム選び・成績に戻る
      </button>
    </main>
  );
}
