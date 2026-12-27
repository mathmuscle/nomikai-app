// The pictures in 消えたのはどれ？, drawn as SVG in the app's thick-outline style.
// Names match KIETA_PICTURES in shared/kioku.ts.

import type { ReactNode } from "react";
import type { KIETA_PICTURES } from "../../shared/kioku";

const INK = "#1e1e24";
const line = { stroke: INK, strokeWidth: 3, strokeLinejoin: "round", strokeLinecap: "round" } as const;
const thin = { ...line, fill: "none", strokeWidth: 2.5 } as const;

const ART: Record<(typeof KIETA_PICTURES)[number], ReactNode> = {
  ビール: (
    <>
      <path d="M44 26h6a6 6 0 0 1 6 6v10a6 6 0 0 1-6 6h-6" fill="none" {...line} />
      <path d="M12 20h32v36H12z" fill="#ffc22e" {...line} />
      <path d="M21 32v16M28 32v16M35 32v16" {...thin} />
      <path d="M10 23a7 7 0 0 1 5-12 9 9 0 0 1 15-3 8 8 0 0 1 13 5 6 6 0 0 1 3 10z" fill="#fff" {...line} />
    </>
  ),
  枝豆: (
    <>
      <path d="M8 46C6 34 22 34 28 24S46 8 56 12c4 12-6 18-12 26S20 56 8 46z" fill="#6cc24a" {...line} />
      <circle cx="20" cy="42" r="5" fill="#b6e388" {...line} strokeWidth={2.5} />
      <circle cx="33" cy="32" r="5" fill="#b6e388" {...line} strokeWidth={2.5} />
      <circle cx="45" cy="21" r="5" fill="#b6e388" {...line} strokeWidth={2.5} />
    </>
  ),
  おにぎり: (
    <>
      <path d="M32 8c6 0 9 5 13 13l11 22c3 7-1 12-8 12H16c-7 0-11-5-8-12l11-22c4-8 7-13 13-13z" fill="#fff" {...line} />
      <path d="M21 36h22v19H21z" fill="#26433b" {...line} />
    </>
  ),
  だんご: (
    <>
      <path d="M32 6v54" {...line} />
      <circle cx="32" cy="16" r="9" fill="#ff8fab" {...line} />
      <circle cx="32" cy="31" r="9" fill="#fff" {...line} />
      <circle cx="32" cy="46" r="9" fill="#8bcf6b" {...line} />
    </>
  ),
  目玉焼き: (
    <>
      <path d="M14 18c6-10 16-4 22-8s18 2 18 12-2 10 2 18-6 16-16 14-10 4-20 2-14-8-12-18 0-10 6-20z" fill="#fff" {...line} />
      <circle cx="32" cy="33" r="10" fill="#ffb703" {...line} />
    </>
  ),
  魚: (
    <>
      <path d="M44 32l14-13v26z" fill="#3fa7ff" {...line} />
      <path d="M5 32c8-18 32-18 41 0-9 18-33 18-41 0z" fill="#3fa7ff" {...line} />
      <path d="M22 21c5 7 5 15 0 22" {...thin} />
      <circle cx="15" cy="29" r="2.5" fill={INK} />
    </>
  ),
  ピザ: (
    <>
      <path d="M10 18l23 40 21-40c-13-7-30-7-44 0z" fill="#ffd166" {...line} />
      <path d="M8 20c14-9 34-9 48 0l3-7C43 3 21 3 5 13z" fill="#d98841" {...line} />
      <circle cx="26" cy="27" r="4.5" fill="#e63946" {...line} strokeWidth={2.5} />
      <circle cx="40" cy="27" r="4.5" fill="#e63946" {...line} strokeWidth={2.5} />
      <circle cx="33" cy="41" r="4.5" fill="#e63946" {...line} strokeWidth={2.5} />
    </>
  ),
  ソフトクリーム: (
    <>
      <path d="M20 36h24L32 60z" fill="#d98841" {...line} />
      <path d="M16 36a6 6 0 0 1 2-11 6 6 0 0 1 4-10c4-1 8-4 9-10 7 3 11 6 11 10a6 6 0 0 1 4 10 6 6 0 0 1 2 11z" fill="#fff3d6" {...line} />
      <path d="M22 25h15M26 15h10" {...thin} />
    </>
  ),
  ドーナツ: (
    <>
      <circle cx="32" cy="32" r="25" fill="#d98841" {...line} />
      <path d="M32 11c13 0 20 9 20 20 0 5-5 3-7 7s-6 2-9 6-7-1-11 0-6-5-9-6-4-4-4-8c0-11 8-19 20-19z" fill="#ff8fab" {...line} />
      <circle cx="32" cy="30" r="7" fill="#fff8e7" {...line} />
      <path d="M20 23l3 2M42 21l-3 3M44 34l-3-2M22 37l2-3" {...thin} />
    </>
  ),
  りんご: (
    <>
      <path d="M32 20c-6-6-24-4-24 14 0 14 10 24 17 24 4 0 4-2 7-2s3 2 7 2c7 0 17-10 17-24 0-18-18-20-24-14z" fill="#e63946" {...line} />
      <path d="M32 20c0-6 1-9 4-13" {...thin} />
      <path d="M36 13c4-6 10-7 15-5-2 6-9 9-15 5z" fill="#6cc24a" {...line} strokeWidth={2.5} />
    </>
  ),
  バナナ: (
    <>
      <path d="M46 7l7 2c0 6 3 10 3 18 0 18-14 30-30 30-8 0-14-3-18-8 0-3 2-5 5-5 16 0 30-14 32-29z" fill="#ffd84d" {...line} />
      <path d="M50 20c0 14-12 28-28 32" {...thin} />
    </>
  ),
  さくらんぼ: (
    <>
      <path d="M20 40c2-14 10-26 26-32-4 10-4 20-1 30" fill="none" {...line} />
      <path d="M46 8c-8-3-16 0-19 6 7 3 15 1 19-6z" fill="#6cc24a" {...line} strokeWidth={2.5} />
      <circle cx="19" cy="47" r="11" fill="#d7263d" {...line} />
      <circle cx="45" cy="46" r="11" fill="#d7263d" {...line} />
    </>
  ),
  スイカ: (
    <>
      <path d="M4 22h56c0 18-12 32-28 32S4 40 4 22z" fill="#2f9e57" {...line} />
      <path d="M11 22h42c0 14-9 24-21 24S11 36 11 22z" fill="#ff5a5f" {...line} strokeWidth={2.5} />
      <path d="M22 29v3M32 29v3M42 29v3M27 37v3M37 37v3" {...thin} />
    </>
  ),
  きのこ: (
    <>
      <path d="M24 34h16c0 8 4 12 4 18 0 5-4 6-12 6s-12-1-12-6c0-6 4-10 4-18z" fill="#fff3d6" {...line} />
      <path d="M6 34C6 18 18 7 32 7s26 11 26 27c0 4-52 4-52 0z" fill="#e63946" {...line} />
      <circle cx="21" cy="23" r="5" fill="#fff" />
      <circle cx="38" cy="17" r="5" fill="#fff" />
      <circle cx="47" cy="28" r="4" fill="#fff" />
    </>
  ),
  にんじん: (
    <>
      <path d="M42 22C40 12 44 6 50 5c0 5-1 8-3 10 4-3 8-4 12-2-2 6-8 9-17 9z" fill="#6cc24a" {...line} strokeWidth={2.5} />
      <path d="M31 21c7-7 18 3 12 12S16 57 6 58c1-10 16-30 25-37z" fill="#ff8c1a" {...line} />
      <path d="M27 27l6 5M20 37l6 5M36 38l-4-4" {...thin} />
    </>
  ),
  コーヒー: (
    <>
      <path d="M44 30h5a7 7 0 0 1 0 15h-6" fill="none" {...line} />
      <path d="M9 26h36v14c0 10-6 16-18 16S9 50 9 40z" fill="#fff" {...line} />
      <path d="M12 31h30v5H12z" fill="#7a4a2b" />
      <path d="M20 18c-3-4 3-6 0-11M32 18c-3-4 3-6 0-11" {...thin} />
    </>
  ),
  傘: (
    <>
      <path d="M32 32v20c0 8 12 8 12 0" fill="none" {...line} />
      <path d="M32 6v5" {...line} />
      <path d="M5 34C6 20 17 11 32 11s26 9 27 23c-5-5-13-5-18 0-5-5-13-5-18 0-5-5-13-5-18 0z" fill="#7b61d1" {...line} />
    </>
  ),
  星: <path d="M32 5l8 18 19 2-14 13 4 20-17-10-17 10 4-20L5 25l19-2z" fill="#ffc22e" {...line} />,
  月: <path d="M40 6C22 6 10 18 10 33s12 26 26 26c8 0 15-4 19-10-20 2-32-22-15-43z" fill="#ffe28a" {...line} />,
  カギ: (
    <>
      <path d="M29 28l26 0v11h-7v-5h-6v7h-7v-7h-6z" fill="#c9a227" {...line} />
      <circle cx="18" cy="31" r="13" fill="#c9a227" {...line} />
      <circle cx="17" cy="31" r="4.5" fill="#fff8e7" {...line} strokeWidth={2.5} />
    </>
  ),
  時計: (
    <>
      <path d="M16 52l-5 7M48 52l5 7" {...line} />
      <circle cx="15" cy="13" r="7" fill="#06d6a0" {...line} />
      <circle cx="49" cy="13" r="7" fill="#06d6a0" {...line} />
      <circle cx="32" cy="34" r="22" fill="#06d6a0" {...line} />
      <circle cx="32" cy="34" r="15" fill="#fff" {...line} strokeWidth={2.5} />
      <path d="M32 25v9l7 4" {...thin} />
    </>
  ),
  メガネ: (
    <>
      <path d="M5 28l4-10M59 28l-4-10M27 32c3-4 7-4 10 0" fill="none" {...line} />
      <circle cx="17" cy="35" r="12" fill="#bfe3ff" {...line} strokeWidth={4} />
      <circle cx="47" cy="35" r="12" fill="#bfe3ff" {...line} strokeWidth={4} />
    </>
  ),
  ぼうし: (
    <>
      <path d="M17 44V13h30v31z" fill="#3a3a48" {...line} />
      <path d="M17 34h30v9H17z" fill="#e63946" {...line} />
      <path d="M5 44h54v8H5z" fill="#3a3a48" {...line} />
    </>
  ),
  くつ下: (
    <>
      <path d="M22 7h22v26c0 4-2 7-6 10L25 54c-6 5-16 1-16-7 0-4 2-6 6-8l7-5z" fill="#3fa7ff" {...line} />
      <path d="M22 7h22v9H22z" fill="#fff" {...line} />
      <path d="M22 24h22" stroke="#fff" strokeWidth="5" />
      <path d="M22 7h22v26c0 4-2 7-6 10L25 54c-6 5-16 1-16-7 0-4 2-6 6-8l7-5z" fill="none" {...line} />
    </>
  ),
  スマホ: (
    <>
      <rect x="16" y="5" width="32" height="54" rx="6" fill="#3a3a48" {...line} />
      <rect x="21" y="12" width="22" height="36" fill="#7ee8c9" />
      <circle cx="32" cy="53.5" r="2" fill="#fff" />
    </>
  ),
  風船: (
    <>
      <path d="M32 44c-4 6 5 8 0 16" fill="none" {...line} />
      <ellipse cx="32" cy="24" rx="17" ry="19" fill="#ff6b4a" {...line} />
      <path d="M28 47l4-5 4 5z" fill="#ff6b4a" {...line} />
      <path d="M23 20c1-4 3-6 6-7" stroke="#fff" strokeWidth="3" strokeLinecap="round" fill="none" />
    </>
  ),
  家: (
    <>
      <path d="M12 30h40v27H12z" fill="#fff3d6" {...line} />
      <path d="M4 33L32 8l28 25z" fill="#e63946" {...line} />
      <path d="M26 41h12v16H26z" fill="#a8683a" {...line} />
    </>
  ),
  王冠: (
    <>
      <path d="M7 18l12 12 13-20 13 20 12-12-5 36H12z" fill="#ffc22e" {...line} />
      <path d="M12 46h40" {...thin} />
      <circle cx="32" cy="36" r="4" fill="#e63946" {...line} strokeWidth={2.5} />
    </>
  ),
  ハート: <path d="M32 57C14 44 6 34 6 23 6 8 26 6 32 19 38 6 58 8 58 23c0 11-8 21-26 34z" fill="#ff4d8d" {...line} />,
  サボテン: (
    <>
      <path d="M25 48V14a7 7 0 0 1 14 0v14h4v-6a5 5 0 0 1 10 0v9a7 7 0 0 1-7 7h-7v10zM25 38h-7a7 7 0 0 1-7-7v-5a5 5 0 0 1 10 0v3h4" fill="#2f9e57" {...line} />
      <path d="M18 46h28l-4 13H22z" fill="#d98841" {...line} />
    </>
  ),
  電球: (
    <>
      <path d="M24 46h16v8c0 3-3 5-8 5s-8-2-8-5z" fill="#b8b8c4" {...line} />
      <path d="M24 46c0-7-10-10-10-22a18 18 0 0 1 36 0c0 12-10 15-10 22z" fill="#fff27a" {...line} />
      <path d="M27 45l-3-15 8 5 8-5-3 15" {...thin} />
    </>
  ),
  プレゼント: (
    <>
      <path d="M32 18c-4-12-18-12-16-4 1 4 8 5 16 4zM32 18c4-12 18-12 16-4-1 4-8 5-16 4z" fill="#ffd166" {...line} />
      <path d="M10 30h44v28H10z" fill="#06d6a0" {...line} />
      <path d="M6 18h52v12H6z" fill="#06d6a0" {...line} />
      <path d="M27 18h10v40H27z" fill="#ffd166" {...line} />
    </>
  ),
};

export function KiokuPicture({ name }: { name: string }) {
  return (
    <svg className="kioku-art" viewBox="0 0 64 64" role="img" aria-label={name}>
      {ART[name as keyof typeof ART]}
    </svg>
  );
}
