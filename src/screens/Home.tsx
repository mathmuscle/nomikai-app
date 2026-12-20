import { useState } from "react";
import { navigate } from "../App";
import { apiUrl } from "../api";
import { getLastRoom } from "../useRoom";

export default function Home() {
  const [busy, setBusy] = useState(false);
  const [joinCode, setJoinCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [lastRoom] = useState(getLastRoom);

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
    const code = joinCode.trim().toUpperCase();
    if (code.length === 4) navigate(`/r/${code}`);
    else setError("部屋コードは4文字です");
  };

  return (
    <main className="page home">
      <h1 className="logo">
        <span className="logo-sub tilt">みんなで遊ぶ</span>
        <span>飲み会</span>
        <span className="logo-accent">盛り上げ</span>
        <span>アプリ</span>
      </h1>
      <p className="lead">全員のスマホで参加。飲めない人もみんなで楽しめるゲーム集。</p>

      {lastRoom && (
        <button className="btn big back-room" onClick={() => navigate(`/r/${lastRoom}`)}>
          さっきの部屋（{lastRoom}）に戻る
        </button>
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
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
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
      <p className="hint">QRコードを読み取った人は、このページを飛ばして部屋に入れます。</p>
    </main>
  );
}
