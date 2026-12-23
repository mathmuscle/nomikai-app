// The pictures on the スロット勝負 reels, drawn as SVG in the app's thick-outline style.

import type { ReactNode } from "react";

const INK = "#1e1e24";
const line = { stroke: INK, strokeWidth: 3, strokeLinejoin: "round", strokeLinecap: "round" } as const;

const ART: Record<string, ReactNode> = {
  "7": (
    <>
      <path d="M9 9h46v13C44 32 38 43 37 57H19c1-14 7-25 17-33H22v5H9z" fill={INK} {...line} transform="translate(2 2)" />
      <path d="M9 9h46v13C44 32 38 43 37 57H19c1-14 7-25 17-33H22v5H9z" fill="#ff3b2f" {...line} />
      <path d="M15 14.5h34" fill="none" stroke="#ffd166" strokeWidth="3.5" strokeLinecap="round" />
    </>
  ),
  BAR: (
    <>
      <rect x="4" y="11" width="56" height="42" rx="4" fill="#ffd166" {...line} />
      <rect x="4" y="20" width="56" height="24" fill={INK} {...line} />
      <g fill="none" stroke="#fffdf6" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">
        <path d="M12 26v12h5a3 3 0 0 0 0-6h-5 4a3 3 0 0 0 0-6z" />
        <path d="M26 38l5-12 5 12M28.5 34.5h5" />
        <path d="M43 38V26h5a3.5 3.5 0 0 1 0 7h-5m5 0l4 5" />
      </g>
    </>
  ),
  ベル: (
    <>
      <circle cx="32" cy="51" r="6" fill="#ff9f1c" {...line} />
      <path d="M32 7a4 4 0 0 1 4 4c9 2 13 9 13 18 0 9 2 12 7 17v4H8v-4c5-5 7-8 7-17 0-9 4-16 13-18a4 4 0 0 1 4-4z" fill="#ffc22e" {...line} />
      <path d="M22 32c0-7 2-11 6-13" fill="none" stroke="#fffdf6" strokeWidth="4" strokeLinecap="round" />
      <path d="M13 42h38" fill="none" {...line} />
    </>
  ),
  スイカ: (
    <>
      <path d="M4 22h56a28 28 0 0 1-56 0z" fill="#1fa35b" {...line} />
      <path d="M9.5 22h45a22.5 22.5 0 0 1-45 0z" fill="#e9f7c8" />
      <path d="M13 22h38a19 19 0 0 1-38 0z" fill="#ff4d4d" />
      <path d="M4 22h56" fill="none" {...line} />
      <g fill={INK}>
        <ellipse cx="22" cy="28" rx="2" ry="3" />
        <ellipse cx="32" cy="28" rx="2" ry="3" />
        <ellipse cx="42" cy="28" rx="2" ry="3" />
        <ellipse cx="27" cy="35" rx="2" ry="3" />
        <ellipse cx="37" cy="35" rx="2" ry="3" />
      </g>
    </>
  ),
  チェリー: (
    <>
      <path d="M18 40C20 26 28 14 42 9c0 12 1 20 4 28" fill="none" {...line} strokeWidth="4" />
      <path d="M42 9c-9-5-18-3-23 4 8 5 17 3 23-4z" fill="#06d6a0" {...line} />
      <circle cx="18" cy="45" r="12" fill="#ff2e63" {...line} />
      <circle cx="46" cy="47" r="12" fill="#ff2e63" {...line} />
      <path d="M12 43c1-3 3-4 5-4M40 45c1-3 3-4 5-4" fill="none" stroke="#fffdf6" strokeWidth="3.5" strokeLinecap="round" />
    </>
  ),
  リプレイ: (
    <>
      <circle cx="32" cy="32" r="26" fill="#3fa7ff" {...line} />
      <g fill="none" stroke="#fffdf6" strokeWidth="6" strokeLinecap="round">
        <path d="M18 31a14 14 0 0 1 22-10" />
        <path d="M46 33a14 14 0 0 1-22 10" />
      </g>
      <path d="M37 27l12 1-2-13zM27 37l-12-1 2 13z" fill="#fffdf6" />
    </>
  ),
};

export function SlotSymbol({ name }: { name: string }) {
  return (
    <svg className="slot-pic" viewBox="0 0 64 64" role="img" aria-label={name}>
      {ART[name]}
    </svg>
  );
}
