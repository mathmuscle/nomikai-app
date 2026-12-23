// グー・チョキ・パー, drawn as SVG in the app's thick-outline style.

import type { ReactNode } from "react";
import type { Hand } from "../../shared/types";

/** Read out by screen readers in place of the picture. */
const HAND_LABEL: Record<Hand, string> = { rock: "グー", scissors: "チョキ", paper: "パー" };

const INK = "#1e1e24";
const SKIN = "#ffcf9e";
const CUFF: Record<Hand, string> = { rock: "#ff6b4a", scissors: "#ffd166", paper: "#06d6a0" };

/** Fingers and palm as thick strokes. Drawn once in ink and once thinner in skin, so they merge into one outlined hand. */
const PARTS: Record<Hand, { d: string; w: number }[]> = {
  rock: [{ d: "M20 24h24v18H20z", w: 16 }],
  scissors: [
    { d: "M25 35L16 9M37 35L46 9", w: 10 },
    { d: "M26 38h13v8H26z", w: 16 },
  ],
  paper: [
    { d: "M24 34L17 14M31 32L29 8M38 32L41 10M44 37L53 20M24 47L9 34", w: 8.5 },
    { d: "M27 38h13v8H27z", w: 14 },
  ],
};

/** The folded fingers and thumb on top of the palm. */
const DETAIL: Record<Hand, ReactNode> = {
  rock: (
    <>
      <path d="M22 17v16M32 17v16M42 17v16" />
      <path d="M12 33h33a5 5 0 0 1 0 10H30" fill={SKIN} />
    </>
  ),
  scissors: (
    <>
      <path d="M30 40v-3.5a4 4 0 0 1 8 0V45M38 36.5a4 4 0 0 1 8 0" />
      <path d="M19 40h12a4.5 4.5 0 0 1 0 9h-5" fill={SKIN} />
    </>
  ),
  paper: <path d="M25 41c5 0 8 4 8 9" />,
};

export function HandIcon({ hand }: { hand: Hand }) {
  const parts = PARTS[hand];
  return (
    <svg className="hand-icon" viewBox="0 0 64 64" role="img" aria-label={HAND_LABEL[hand]}>
      <g fill="none" strokeLinejoin="round" strokeLinecap="round">
        <path d="M24 50h16v8H24z" stroke={INK} strokeWidth="6" />
        {parts.map((p) => (
          <path key={p.d} d={p.d} stroke={INK} strokeWidth={p.w + 6} />
        ))}
        {parts.map((p) => (
          <path key={p.d} d={p.d} stroke={SKIN} strokeWidth={p.w} fill={p.d.endsWith("z") ? SKIN : "none"} />
        ))}
        <g stroke={INK} strokeWidth="2.6">
          {DETAIL[hand]}
        </g>
        <path d="M21 54h22v7H21z" fill={CUFF[hand]} stroke={INK} strokeWidth="3" />
      </g>
    </svg>
  );
}
