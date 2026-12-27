import { useRef, useState } from "react";
import { navigate } from "../App";
import { apiUrl } from "../api";
import { GAMES } from "../games";
import { useSavedCount } from "../SavedGames";
import TopBar, { type TopBarHandle } from "../TopBar";
import { getRecentRooms } from "../useRoom";
import { SOLO_PATH } from "./SoloScreen";

export default function Home() {
  const [busy, setBusy] = useState(false);
  const [joinCode, setJoinCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [recent] = useState(getRecentRooms);
  const list = useRef<TopBarHandle>(null);
  const savedCount = useSavedCount();

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(apiUrl("/api/rooms"), { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "部屋を作れませんでした");
      navigate(`/r/${data.code}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "部屋を作れませんでした");
      setBusy(false);
    }
  };

  const join = (e: React.FormEvent) => {
    e.preventDefault();
    // NFKC turns full-width letters from a Japanese keyboard into plain ones.
    const code = joinCode.normalize("NFKC").trim().toUpperCase();
    if (/^[A-Z0-9]{4}$/.test(code)) navigate(`/r/${code}`);
    else setError("部屋コードは英数字4文字です");
  };

  return (
    <>
      <TopBar room={null} ref={list} />
      <main className="page home">
        <h1 className="logo">
          <span className="logo-sub tilt">みんなで遊ぶ</span>
          <span className="logo-accent">モリアゲ！</span>
        </h1>
        <p className="lead">全員のスマホで参加。飲み会でも、家でも、みんなで楽しめるゲーム集。</p>

        {recent.length > 0 && (
          <section className="recent-rooms" aria-label="最近入った部屋">
            <h2>最近入った部屋</h2>
            {recent.map((r) => (
              <button key={r.code} className="btn" onClick={() => navigate(`/r/${r.code}`, { rejoin: r.name })}>
                <strong>{r.code}</strong>
                <span className="recent-name">{r.name}</span>
                <span className="recent-go">戻る</span>
              </button>
            ))}
          </section>
        )}

        <button className="btn primary big" onClick={create} disabled={busy}>
          {busy ? "作成中…" : "部屋を作る"}
        </button>

        <form className="card join" onSubmit={join}>
          <label htmlFor="code">部屋コードで参加</label>
          <div className="row">
            <input
              id="code"
              value={joinCode}
              // Keep the raw text: rewriting it mid-IME-composition makes letters repeat.
              // CSS shows it in capitals, and join() normalizes it.
              onChange={(e) => setJoinCode(e.target.value)}
              placeholder="ABCD"
              maxLength={4}
              autoCapitalize="characters"
              autoComplete="off"
              inputMode="text"
            />
            <button className="btn" type="submit">
              参加
            </button>
          </div>
        </form>
        {error && <p className="error-text">{error}</p>}

        <section className="browse">
          <h2>どんなゲームがある？</h2>
          <p>部屋を作らなくても、1人で全{GAMES.filter((g) => g.available).length}種類のルールを見られます。</p>
          <button className="btn" onClick={() => list.current?.showGames(false)}>
            ゲームを見てみる
          </button>
          <button className="btn" onClick={() => list.current?.showGames(true)}>
            気になるゲーム（{savedCount}）
          </button>
        </section>
        <section className="browse solo-entry">
          <h2>ひとりで試す</h2>
          <p>足りない人は自動で動きます。スマホ1台で、好きな人数のゲームを動かせます。</p>
          <button className="btn" onClick={() => navigate(SOLO_PATH)}>
            ひとりで試してみる
          </button>
        </section>
        <p className="hint">QRコードを読み取った人は、このページを飛ばして部屋に入れます。</p>
      </main>
    </>
  );
}
