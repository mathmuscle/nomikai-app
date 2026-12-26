import { useState } from "react";
import { CHINCHIRO_HANDS, CHINCHIRO_TIE } from "../rules";
import { Die } from "./Dice";

/** 役の早見表: the hands of チンチロ, strongest first. */
export function ChinchiroHands() {
  return (
    <div className="hands-table">
      <h3 className="sticker-title tilt">役の早見表（強い順）</h3>
      <ol>
        {CHINCHIRO_HANDS.map((h) => (
          <li key={h.name}>
            <span className="hands-dice">{h.dice ? h.dice.map((n, i) => <Die key={i} n={n} />) : "？"}</span>
            <span>
              <strong>{h.name}</strong>
              <small>{h.how}</small>
            </span>
            <b>{h.rate}</b>
          </li>
        ))}
      </ol>
      <p>{CHINCHIRO_TIE}</p>
    </div>
  );
}

/** The table one tap away during the game, over the screen so that the table of players keeps its size. */
export function HandsButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn small cc-help" onClick={() => setOpen(true)}>
        役の
        <br />
        早見表
      </button>
      {open && (
        <div className="hands-sheet" role="dialog" aria-modal="true" aria-label="役の早見表" onClick={() => setOpen(false)}>
          <div className="card">
            <ChinchiroHands />
            <button className="btn primary big" autoFocus>
              閉じる
            </button>
          </div>
        </div>
      )}
    </>
  );
}
