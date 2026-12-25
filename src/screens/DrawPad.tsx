// A drawing canvas with colors, an eraser and clear. getImage() returns a PNG data URL,
// or "" when nothing was drawn.

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";

const SIZE = 320;
const COLORS = ["#1E1E24", "#FF6B4A", "#06D6A0", "#3FA7FF"];
const PAPER = "#FFFDF6";

export interface DrawPadHandle {
  getImage: () => string;
}

const DrawPad = forwardRef<DrawPadHandle>(function DrawPad(_props, ref) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const drew = useRef(false);
  const [color, setColor] = useState(COLORS[0]);
  const [eraser, setEraser] = useState(false);

  const fill = () => {
    const ctx = canvasRef.current!.getContext("2d")!;
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, SIZE, SIZE);
    drew.current = false;
  };
  useEffect(fill, []);
  useImperativeHandle(ref, () => ({ getImage: () => (drew.current ? canvasRef.current!.toDataURL("image/png") : "") }), []);

  const point = (e: React.PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * SIZE, y: ((e.clientY - rect.top) / rect.height) * SIZE };
  };
  const stroke = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    const ctx = canvasRef.current!.getContext("2d")!;
    ctx.strokeStyle = eraser ? PAPER : color;
    ctx.lineWidth = eraser ? 22 : 5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
  };

  return (
    <>
      <div className="canvas-space">
        <div className="canvas-wrap">
          <canvas
            ref={canvasRef}
            width={SIZE}
            height={SIZE}
            onPointerDown={(e) => {
              e.preventDefault();
              (e.target as HTMLElement).setPointerCapture(e.pointerId);
              drawing.current = true;
              last.current = point(e);
              stroke(last.current, last.current);
              if (!eraser) drew.current = true;
            }}
            onPointerMove={(e) => {
              if (!drawing.current || !last.current) return;
              const p = point(e);
              stroke(last.current, p);
              last.current = p;
            }}
            onPointerUp={() => {
              drawing.current = false;
              last.current = null;
            }}
            onPointerCancel={() => {
              drawing.current = false;
              last.current = null;
            }}
          />
        </div>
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
        <button className="btn small" onClick={fill}>
          全部消す
        </button>
      </div>
    </>
  );
});

export default DrawPad;
