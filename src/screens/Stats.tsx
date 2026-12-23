import type { RoomState } from "../../shared/types";
import { GAMES } from "../games";

export default function Stats({ state, me }: { state: RoomState; me: string }) {
  const rows = state.players
    .map((p) => ({ p, s: state.stats[p.id] ?? { played: 0, wins: 0, losses: 0 } }))
    .sort((a, b) => b.s.wins - a.s.wins || a.s.losses - b.s.losses || b.s.played - a.s.played);

  const top = (key: "played" | "wins" | "losses") => {
    const best = Math.max(0, ...rows.map((r) => r.s[key]));
    return best > 0 ? rows.filter((r) => r.s[key] === best).map((r) => r.p.name) : [];
  };
  const titles = [
    { label: "皆勤賞（一番参加）", names: top("played") },
    { label: "勝負強い（一番勝った）", names: top("wins") },
    { label: "愛されキャラ（一番負けた）", names: top("losses") },
  ].filter((t) => t.names.length);

  const myGames = Object.entries(state.stats[me]?.games ?? {})
    .map(([id, count]) => ({ id, count, name: GAMES.find((g) => g.id === id)?.name ?? "その他のゲーム" }))
    .sort((a, b) => b.count - a.count);

  return (
    <section className="card stats">
      <h3 className="sticker-title tilt">今日の成績</h3>
      <p className="hint">今日遊んだゲーム：{state.gamesPlayed}回</p>
      <table>
        <thead>
          <tr>
            <th>名前</th>
            <th>参加</th>
            <th>勝ち</th>
            <th>負け</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ p, s }) => (
            <tr key={p.id} className={p.id === me ? "me" : ""}>
              <td>{p.name}</td>
              <td>{s.played}</td>
              <td>{s.wins}</td>
              <td>{s.losses}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {titles.length > 0 && (
        <ul className="titles">
          {titles.map((t) => (
            <li key={t.label}>
              <span>{t.label}</span>
              <strong>{t.names.join("、")}</strong>
            </li>
          ))}
        </ul>
      )}
      {myGames.length > 0 && (
        <div className="my-games">
          <h4>あなたが遊んだゲーム</h4>
          <ul>
            {myGames.map((g) => (
              <li key={g.id}>
                <span>{g.name}</span>
                <strong>{g.count}回</strong>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
