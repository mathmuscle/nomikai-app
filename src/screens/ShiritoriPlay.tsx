import { useEffect, useRef, useState } from "react";
import type { RoomProps } from "./RoomScreen";
import { nameOf, PlayerChip } from "./common";
import { currentDrawer, lastSound, validWord, WORD_MAX } from "../../shared/shiritori";
import { clock, useSecondsLeft } from "./PartyPlay";

const SIZE = 320;
const COLORS = ["#1E1E24", "#FF6B4A", "#06D6A0", "#3FA7FF"];

export default function ShiritoriPlay({ state, me, send }: RoomProps) {
  const sh = state.game!.shiritori!;
  const myChainIndex = sh.chains.findIndex((c) => currentDrawer(c) === me);
  const left = useSecondsLeft(sh.endsAt);

  // When time is up, phones tell the server (it ignores this until its own clock agrees).
  // The short wait lets the last drawer's final drawing arrive first.
  useEffect(() => {
    if (left > 0) return;
    const first = window.setTimeout(() => send({ type: "shiritoriTimeUp" }), 2500);
    const again = window.setInterval(() => send({ type: "shiritoriTimeUp" }), 4000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(again);
    };
  }, [left === 0, send]); // eslint-disable-line react-hooks/exhaustive-deps

  if (myChainIndex >= 0) {
    const chain = sh.chains[myChainIndex];
    return (
      <DrawTurn
        key={`${myChainIndex}-${chain.turns.length}`}
        prevImage={chain.turns.length ? chain.turns[chain.turns.length - 1].image : null}
        startWord={chain.turns.length ? null : chain.startWord}
        left={left}
        onSubmit={(image, word) => send({ type: "shiritoriSubmit", image, word })}
      />
    );
  }

  return (
    <main className="page waiting-shiritori">
      <div className="draw-head">
        <h2 className="page-title">絵しりとり</h2>
        <span className={`timer wide ${left <= 30 ? "hurry" : ""}`}>{clock(left)}</span>
      </div>
      <p className="summary">{left > 0 ? "時間がなくなるまで描き続けよう。最後に答え合わせ" : "時間切れ！答え合わせ中…"}</p>
      {sh.chains.map((chain, i) => {
        const drawer = currentDrawer(chain);
        return (
          <section key={i} className={`card ${chain.team ? `team-${chain.team} chain-card` : ""}`}>
            {chain.team && <h3 className="sticker-title">チーム{chain.team}</h3>}
            <p className="now-drawing">
              {drawer && left > 0 ? (
                <>
                  <strong>{nameOf(state, drawer)}</strong> さんが{chain.turns.length + 1}枚目を描いています
                </>
              ) : (
                `${chain.turns.length}枚 描きました`
              )}
            </p>
            <div className="progress-dots">
              {chain.turns.map((_, j) => (
                <span key={j} className="done" />
              ))}
              {left > 0 && <span className="now" />}
            </div>
          </section>
        );
      })}
      <div className="chips">
        {state.game!.participants.map((id) => {
          const p = state.players.find((x) => x.id === id);
          return p ? <PlayerChip key={id} player={p} me={me} /> : null;
        })}
      </div>
      <button className="btn ghost" onClick={() => send({ type: "closeRound" })}>
        描いている人を飛ばす（スマホが止まったとき）
      </button>
    </main>
  );
}

function DrawTurn(props: {
  prevImage: string | null;
  startWord: string | null;
  left: number;
  onSubmit: (image: string, word: string) => void;
}) {
  const { prevImage, startWord, left, onSubmit } = props;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const drewSomething = useRef(false);
  const submitted = useRef(false);
  const [color, setColor] = useState(COLORS[0]);
  const [eraser, setEraser] = useState(false);
  const [word, setWord] = useState("");
  const wordRef = useRef(word);
  wordRef.current = word;

  useEffect(() => {
    const ctx = canvasRef.current!.getContext("2d")!;
    ctx.fillStyle = "#FFFDF6";
    ctx.fillRect(0, 0, SIZE, SIZE);
  }, []);

  const submit = () => {
    if (submitted.current) return;
    submitted.current = true;
    const image = drewSomething.current ? canvasRef.current!.toDataURL("image/png") : "";
    onSubmit(image, wordRef.current.trim());
  };

  // When time runs out, a drawing that already has a name is sent so it still counts.
  useEffect(() => {
    if (left === 0 && validWord(wordRef.current)) submit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left === 0]);

  const point = (e: React.PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * SIZE, y: ((e.clientY - rect.top) / rect.height) * SIZE };
  };
  const stroke = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    const ctx = canvasRef.current!.getContext("2d")!;
    ctx.strokeStyle = eraser ? "#FFFDF6" : color;
    ctx.lineWidth = eraser ? 22 : 5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
  };
  const down = (e: React.PointerEvent) => {
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    drawing.current = true;
    last.current = point(e);
    stroke(last.current, last.current);
    if (!eraser) drewSomething.current = true;
  };
  const move = (e: React.PointerEvent) => {
    if (!drawing.current || !last.current) return;
    const p = point(e);
    stroke(last.current, p);
    last.current = p;
  };
  const up = () => {
    drawing.current = false;
    last.current = null;
  };
  const clear = () => {
    const ctx = canvasRef.current!.getContext("2d")!;
    ctx.fillStyle = "#FFFDF6";
    ctx.fillRect(0, 0, SIZE, SIZE);
    drewSomething.current = false;
  };

  const ok = validWord(word);
  const ending = ok ? lastSound(word) : null;

  return (
    <main className="page draw-turn">
      <div className="draw-head">
        <h2 className="page-title">あなたの番！</h2>
        <span className={`timer wide ${left <= 30 ? "hurry" : ""}`}>{clock(left)}</span>
      </div>

      {startWord ? (
        <p className="prompt card">
          最初のお題は「<strong>{startWord}</strong>」。
          <br />「<strong>{lastSound(startWord)}</strong>」から始まるものを描こう
        </p>
      ) : (
        <div className="prev card">
          <span className="sticker-title tilt">前の人の絵</span>
          {prevImage ? <img src={prevImage} alt="前の人の絵" /> : <p className="hint">前の人は描けませんでした</p>}
          <p className="hint">これが何か考えて、その最後の文字から始まるものを描こう</p>
        </div>
      )}

      <div className="canvas-wrap">
        <canvas
          ref={canvasRef}
          width={SIZE}
          height={SIZE}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        />
      </div>
      <div className="tools">
        {COLORS.map((c) => (
          <button
            key={c}
            className={`swatch ${!eraser && color === c ? "selected" : ""}`}
            style={{ background: c }}
            aria-label="ペンの色"
            onClick={() => {
              setColor(c);
              setEraser(false);
            }}
          />
        ))}
        <button className={`btn small ${eraser ? "selected" : ""}`} onClick={() => setEraser(true)}>
          消しゴム
        </button>
        <button className="btn small" onClick={clear}>
          全部消す
        </button>
      </div>

      <label className="field">
        <span>描いたものの名前（必須・ひらがなかカタカナ、みんなには最後まで秘密）</span>
        <input value={word} onChange={(e) => setWord(e.target.value)} maxLength={WORD_MAX} placeholder="例：ごりら" />
      </label>
      {word && !ok && <p className="error-text">ひらがなかカタカナで入力してください</p>}
      {ending === "ん" && <p className="error-text">「ん」で終わると負けです！</p>}

      <button className="btn primary big" onClick={submit} disabled={!ok || left === 0}>
        {left === 0 ? "時間切れ" : ok ? "描けた！次の人へ" : "名前を書くと次へ進めます"}
      </button>
    </main>
  );
}
