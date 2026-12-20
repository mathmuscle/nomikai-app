import type { RoomProps } from "./RoomScreen";
import { PlayerChip } from "./common";

export function timingSummary(config: { target: number; loserCount: number; mode: string }): string {
  const target = config.target ? `目標${config.target}秒` : "目標タイムはランダム";
  const how = config.mode === "team" ? "チーム戦" : `個人戦・負け${config.loserCount}人`;
  return `${target}／${how}`;
}

export default function Entry({ state, me, send }: RoomProps) {
  const game = state.game!;
  const mine = game.entries[me];
  const joined = state.players.filter((p) => game.entries[p.id] === "join");
  const team = game.config.mode === "team";

  return (
    <main className="page entry">
      <h2 className="page-title">時間ぴったりゲーム</h2>
      <p className="summary">{timingSummary(game.config)}</p>

      <div className="entry-buttons">
        <button className={`btn big ${mine === "join" ? "primary" : ""}`} onClick={() => send({ type: "entry", choice: "join" })}>
          参加する
        </button>
        <button className={`btn big ${mine === "watch" ? "selected" : ""}`} onClick={() => send({ type: "entry", choice: "watch" })}>
          見学する
        </button>
      </div>

      <section className="card">
        <h3 className="sticker-title">
          参加 <span className="count">{joined.length}人</span>
        </h3>
        <div className="chips">
          {state.players.map((p) => {
            const c = game.entries[p.id];
            return <PlayerChip key={p.id} player={p} me={me} note={c === "join" ? "参加" : c === "watch" ? "見学" : "未回答"} />;
          })}
        </div>
        {team && <p className="hint">チーム戦です。参加する人はロビーでチームAかBを選んでおいてください。</p>}
      </section>

      <button className="btn primary big" onClick={() => send({ type: "startGame" })} disabled={joined.length < 2}>
        {joined.length < 2 ? "参加者が2人以上必要です" : `${joined.length}人でスタート`}
      </button>
      <button className="btn ghost" onClick={() => send({ type: "toLobby" })}>
        ゲーム選びに戻る
      </button>
    </main>
  );
}
