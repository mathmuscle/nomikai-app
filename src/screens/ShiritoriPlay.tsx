import { useEffect, useRef, useState } from "react";
import type { RoomProps } from "./RoomScreen";
import { nameOf, PlayerChip } from "./common";
import { currentDrawer, lastSound, validWord, WORD_MAX } from "../../shared/shiritori";

const SIZE = 320;
const COLORS = ["#1E1E24", "#FF6B4A", "#06D6A0", "#3FA7FF"];

export default function ShiritoriPlay({ state, me, send }: RoomProps) {
  const sh = state.game!.shiritori!;
  const myChainIndex = sh.chains.findIndex((c) => currentDrawer(c) === me);

  if (myChainIndex >= 0) {
    const chain = sh.chains[myChainIndex];
    return (
      <DrawTurn
        key={`${myChainIndex}-${chain.turns.length}`}
        prevImage={chain.turns.length ? chain.turns[chain.turns.length - 1].image : null}
        startWord={chain.turns.length ? null : chain.startWord}
        seconds={sh.config.secondsPerTurn}
        onSubmit={(image, word) => send({ type: "shiritoriSubmit", image, word })}
      />
    );
  }

  return (
    <main className="page waiting-shiritori">
      <h2 className="page-title">絵しりとり</h2>
      <p className="summary">描き終わったら、最後に答え合わせ</p>
      {sh.chains.map((chain, i) => {
        const drawer = currentDrawer(chain);
        return (
          <section key={i} className={`card ${chain.team ? `team-${chain.team} chain-card` : ""}`}>
            {chain.team && <h3 className="sticker-title">チーム{chain.team}</h3>}
            <p className="now-drawing">
              {drawer ? (
                <>
                  <strong>{nameOf(state, drawer)}</strong> さんが描いています
                </>
              ) : (
                "描き終わりました。ほかのチームを待っています"
              )}
            </p>
            <div className="progress-dots">
              {chain.order.map((id, j) => (
                <span key={j} className={j < chain.turns.length ? "done" : j === chain.turns.length ? "now" : ""} />
              ))}
            </div>
            <p className="hint">
              {chain.turns.length}/{chain.order.length} 枚
            </p>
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
  seconds: number;
  onSubmit: (image: string, word: string) => void;
}) {
  const { prevImage, startWord, seconds, onSubmit } = props;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const drewSomething = useRef(false);
  const submitted = useRef(false);
  const [color, setColor] = useState(COLORS[0]);
  const [eraser, setEraser] = useState(false);
  const [word, setWord] = useState("");
  const [left, setLeft] = useState(seconds);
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

  useEffect(() => {
    const started = Date.now();
    const t = window.setInterval(() => {
      const remain = Math.max(0, seconds - Math.floor((Date.now() - started) / 1000));
      setLeft(remain);
      if (remain === 0) {
        window.clearInterval(t);
        submit();
      }
    }, 250);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seconds]);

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
        <span className={`timer ${left <= 10 ? "hurry" : ""}`}>{left}</span>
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
        <span>描いたもの（ひらがな・カタカナ、みんなには最後まで秘密）</span>
        <input value={word} onChange={(e) => setWord(e.target.value)} maxLength={WORD_MAX} placeholder="例：ごりら" />
      </label>
      {word && !ok && <p className="error-text">ひらがなかカタカナで入力してください</p>}
      {ending === "ん" && <p className="error-text">「ん」で終わると負けです！</p>}

      <button className="btn primary big" onClick={submit} disabled={!ok}>
        描けた！次の人へ
      </button>
    </main>
  );
}
