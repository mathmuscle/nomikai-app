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
  ろうそく: (
    <>
      <path d="M23 28h18v31H23z" fill="#fff3d6" {...line} />
      <path d="M32 28v-6" {...thin} />
      <path d="M32 5c5 6 8 9 6 14-2 5-10 5-12 0-2-5 3-8 6-14z" fill="#ff8c1a" {...line} />
    </>
  ),
  ヨット: (
    <>
      <path d="M6 44h52l-8 14H15z" fill="#e63946" {...line} />
      <path d="M31 6v38" {...line} />
      <path d="M35 9l19 29H35z" fill="#fff" {...line} />
      <path d="M27 14v24H11z" fill="#3fa7ff" {...line} />
    </>
  ),
  車: (
    <>
      <path d="M15 28l7-13h20l9 13z" fill="#bfe3ff" {...line} />
      <path d="M5 30c0-2 1-3 3-3h47c3 0 4 2 4 4v14H5z" fill="#ff6b4a" {...line} />
      <path d="M32 15v13" {...line} />
      <circle cx="18" cy="46" r="7" fill="#3a3a48" {...line} />
      <circle cx="46" cy="46" r="7" fill="#3a3a48" {...line} />
    </>
  ),
  ロケット: (
    <>
      <path d="M20 36L9 47v10l14-7zM44 36l11 11v10l-14-7z" fill="#e63946" {...line} />
      <path d="M32 4c10 9 13 18 13 27 0 8-2 14-4 19H23c-2-5-4-11-4-19 0-9 3-18 13-27z" fill="#fff" {...line} />
      <circle cx="32" cy="26" r="6" fill="#3fa7ff" {...line} />
      <path d="M26 50h12l-6 11z" fill="#ffc22e" {...line} />
    </>
  ),
  えんぴつ: (
    <>
      <path d="M44 6l14 14-35 35L9 41z" fill="#ffc22e" {...line} />
      <path d="M9 41l14 14-18 5z" fill="#fff3d6" {...line} />
      <path d="M44 6l14 14-6 6-14-14z" fill="#ff8fab" {...line} />
      <path d="M5 60l3-9 6 6z" fill={INK} />
    </>
  ),
  はさみ: (
    <>
      <path d="M27 37L45 6c4 5 4 9 1 14L34 41z" fill="#cfd3dc" {...line} />
      <path d="M37 37L19 6c-4 5-4 9-1 14l12 21z" fill="#cfd3dc" {...line} />
      <circle cx="20" cy="48" r="9" fill="none" stroke="#1e1e24" strokeWidth="9" />
      <circle cx="44" cy="48" r="9" fill="none" stroke="#1e1e24" strokeWidth="9" />
      <circle cx="20" cy="48" r="9" fill="none" stroke="#e63946" strokeWidth="3.5" />
      <circle cx="44" cy="48" r="9" fill="none" stroke="#e63946" strokeWidth="3.5" />
    </>
  ),
  本: (
    <>
      <path d="M32 16c-7-6-17-7-27-5v39c10-2 20-1 27 5 7-6 17-7 27-5V11c-10-2-20-1-27 5z" fill="#fff" {...line} />
      <path d="M32 16v39" {...line} />
      <path d="M12 21c5 0 9 1 13 3M12 30c5 0 9 1 13 3M52 21c-5 0-9 1-13 3M52 30c-5 0-9 1-13 3" {...thin} />
    </>
  ),
  手紙: (
    <>
      <path d="M5 14h54v37H5z" fill="#fff" {...line} />
      <path d="M5 14l27 22 27-22" fill="#fff" {...line} />
      <circle cx="32" cy="37" r="5" fill="#e63946" {...line} />
    </>
  ),
  カメラ: (
    <>
      <path d="M21 17l4-8h14l4 8z" fill="#3a3a48" {...line} />
      <path d="M5 17h54v37H5z" fill="#7b61d1" {...line} />
      <circle cx="32" cy="35" r="13" fill="#fff" {...line} />
      <circle cx="32" cy="35" r="6" fill="#3a3a48" {...line} />
      <path d="M47 23h6" {...line} />
    </>
  ),
  テレビ: (
    <>
      <path d="M22 5l10 11L43 5" fill="none" {...line} />
      <path d="M5 16h54v38H5z" fill="#d98841" {...line} />
      <rect x="11" y="22" width="33" height="26" rx="5" fill="#7ee8c9" {...line} />
      <circle cx="51.5" cy="28" r="2.5" fill={INK} />
      <circle cx="51.5" cy="38" r="2.5" fill={INK} />
      <path d="M15 54v5M49 54v5" {...line} />
    </>
  ),
  サイコロ: (
    <>
      <rect x="9" y="9" width="46" height="46" rx="8" fill="#fff" {...line} />
      <circle cx="20" cy="20" r="4" fill={INK} />
      <circle cx="44" cy="20" r="4" fill={INK} />
      <circle cx="32" cy="32" r="5" fill="#e63946" />
      <circle cx="20" cy="44" r="4" fill={INK} />
      <circle cx="44" cy="44" r="4" fill={INK} />
    </>
  ),
  太鼓: (
    <>
      <path d="M8 22v24c0 6 11 11 24 11s24-5 24-11V22z" fill="#e63946" {...line} />
      <ellipse cx="32" cy="22" rx="24" ry="10" fill="#fff3d6" {...line} />
      <circle cx="17" cy="42" r="2.5" fill="#ffc22e" />
      <circle cx="32" cy="46" r="2.5" fill="#ffc22e" />
      <circle cx="47" cy="42" r="2.5" fill="#ffc22e" />
      <path d="M10 5l18 16M54 5L36 21" {...line} strokeWidth={4} />
    </>
  ),
  ギター: (
    <>
      <path d="M36 29L55 10" stroke="#1e1e24" strokeWidth="9" strokeLinecap="round" />
      <path d="M36 29L55 10" stroke="#a8683a" strokeWidth="4" strokeLinecap="round" />
      <path d="M30 24c6-3 14 4 11 10-1 4-5 4-6 9-1 9-10 16-19 14S4 46 7 38s10-7 14-8c4-1 5-4 9-6z" fill="#ff8c1a" {...line} />
      <circle cx="28" cy="36" r="5" fill="#3a3a48" {...line} />
      <path d="M14 44l7 7" {...line} />
    </>
  ),
  ベル: (
    <>
      <path d="M32 6v6" {...line} />
      <path d="M10 47c6-6 6-12 7-20 1-9 7-15 15-15s14 6 15 15c1 8 1 14 7 20z" fill="#ffc22e" {...line} />
      <path d="M25 47c0 11 14 11 14 0z" fill="#d98841" {...line} />
    </>
  ),
  かなづち: (
    <>
      <path d="M28 24h8v36h-8z" fill="#d98841" {...line} />
      <path d="M12 8h30c8 0 12 4 13 11-5-2-8-2-13 5H12z" fill="#8f95a3" {...line} />
    </>
  ),
  バケツ: (
    <>
      <path d="M11 21c0-20 42-20 42 0" fill="none" {...line} />
      <path d="M9 21h46l-6 37H15z" fill="#3fa7ff" {...line} />
      <path d="M12 33h40" {...thin} />
    </>
  ),
  ほうき: (
    <>
      <path d="M32 4v30" {...line} strokeWidth={5} />
      <path d="M23 33h18l8 26H15z" fill="#ffd166" {...line} />
      <path d="M22 41h20" stroke="#e63946" strokeWidth="4" />
      <path d="M26 47l-2 12M32 47v12M38 47l2 12" {...thin} />
    </>
  ),
  いす: <path d="M15 5h7v28h28v8h-5v19h-6V41H21v19h-6z" fill="#a8683a" {...line} />,
  くつ: (
    <>
      <path d="M7 20c6 5 14 4 19-3l9 13c5 6 22 5 23 16v5H7z" fill="#06d6a0" {...line} />
      <path d="M5 50h54v7H5z" fill="#fff" {...line} />
      <path d="M27 28l6-4M32 34l6-4" {...thin} />
    </>
  ),
  Tシャツ: <path d="M22 8c3 7 17 7 20 0l17 10-7 13-7-4v31H19V27l-7 4-7-13z" fill="#ffd166" {...line} />,
  手ぶくろ: (
    <>
      <path d="M18 44V17a6 6 0 0 1 12 0 6 6 0 0 1 14 3v12l6-6c5-3 9 2 6 6L44 48z" fill="#ff4d8d" {...line} />
      <path d="M16 44h29v14H16z" fill="#fff" {...line} />
    </>
  ),
  ネクタイ: (
    <>
      <path d="M24 5h16l-4 12h-8z" fill="#3f51c9" {...line} />
      <path d="M28 17h8l9 30-13 13-13-13z" fill="#3f51c9" {...line} />
      <path d="M25 30l14 8M22 40l16 10" stroke="#ffd166" strokeWidth="4" />
    </>
  ),
  リボン: (
    <>
      <path d="M28 36L16 59l9-3 5 5 4-22zM36 36l12 23-9-3-5 5-4-22z" fill="#ff8fab" {...line} />
      <path d="M32 26C24 10 6 8 6 14v26c0 6 18 2 26-10zM32 26c8-16 26-18 26-12v26c0 6-18 2-26-10z" fill="#ff8fab" {...line} />
      <circle cx="32" cy="28" r="6" fill="#ff4d8d" {...line} />
    </>
  ),
  指輪: (
    <>
      <circle cx="32" cy="42" r="15" fill="none" stroke="#1e1e24" strokeWidth="10" />
      <circle cx="32" cy="42" r="15" fill="none" stroke="#ffc22e" strokeWidth="4.5" />
      <path d="M22 6h20l7 8-17 16-17-16z" fill="#8fe3ff" {...line} />
      <path d="M15 14h34M26 14l6 14 6-14" {...thin} />
    </>
  ),
  ケーキ: (
    <>
      <path d="M8 29L46 13c7 3 11 9 11 16z" fill="#fff" {...line} />
      <path d="M8 29h49v27H8z" fill="#ffe28a" {...line} />
      <path d="M8 39h49v7H8z" fill="#ff8fab" {...line} />
      <circle cx="36" cy="13" r="8" fill="#e63946" {...line} />
    </>
  ),
  ハンバーガー: (
    <>
      <path d="M7 28C7 14 18 8 32 8s25 6 25 20z" fill="#e8a04c" {...line} />
      <path d="M5 30h54l-5 8-7-4-7 5-8-5-8 5-7-5-7 4z" fill="#6cc24a" {...line} />
      <path d="M7 39h50v7H7z" fill="#7a4a2b" {...line} />
      <path d="M7 46h50c0 7-4 10-9 10H16c-5 0-9-3-9-10z" fill="#e8a04c" {...line} />
      <path d="M22 17l3 2M34 14l3 2M43 20l3 2" {...thin} />
    </>
  ),
  フライドポテト: (
    <>
      <path d="M15 32V13h7v19M22 32V6h7v26M29 32V11h7v21M36 32V5h7v27M43 32V14h7v18" fill="#ffd84d" {...line} />
      <path d="M10 27c12 8 32 8 44 0l-6 32H16z" fill="#e63946" {...line} />
    </>
  ),
  ラーメン: (
    <>
      <path d="M44 6L30 27M53 9L37 28" {...line} />
      <path d="M4 28h56c0 14-8 22-16 26v5H20v-5C12 50 4 42 4 28z" fill="#e63946" {...line} />
      <path d="M9 28c2-8 9-7 12-4 3-6 11-6 14-1 5-5 16-3 19 5z" fill="#ffd84d" {...line} />
      <path d="M12 38l6 6 6-6 6 6 6-6 6 6 6-6 5 5" stroke="#fff" strokeWidth="3" fill="none" />
    </>
  ),
  お寿司: (
    <>
      <path d="M8 40c0-8 6-12 24-12s24 4 24 12c0 9-4 14-24 14S8 49 8 40z" fill="#fff" {...line} />
      <path d="M4 36c2-14 14-21 30-21 14 0 24 7 26 19-9-5-19-6-28-6-12 0-20 3-28 8z" fill="#ff7a59" {...line} />
      <path d="M20 20l5 8M33 16l3 11M46 18l1 11" stroke="#ffd9cc" strokeWidth="3" />
    </>
  ),
  たい焼き: (
    <>
      <path d="M42 32l17-15c-3 10-3 20 0 30z" fill="#c9803a" {...line} />
      <path d="M4 32c8-20 34-20 43 0-9 20-35 20-43 0z" fill="#c9803a" {...line} />
      <circle cx="14" cy="28" r="2.5" fill={INK} />
      <path d="M20 21c4 7 4 15 0 22M27 26c3 2 3 4 0 6M35 24c3 2 3 4 0 6M31 35c3 2 3 4 0 6" {...thin} />
    </>
  ),
  プリン: (
    <>
      <path d="M4 51h56l-6 7H10z" fill="#bfe3ff" {...line} />
      <path d="M19 19h26l9 32H10z" fill="#ffe28a" {...line} />
      <path d="M19 13h26l4 17c-4 4-7-2-11 1s-8 3-12-1-8 2-11 0z" fill="#8a4b20" {...line} />
    </>
  ),
  チーズ: (
    <>
      <path d="M5 34L40 11c11 2 18 10 19 23z" fill="#ffe28a" {...line} />
      <path d="M5 34h54v20H5z" fill="#ffc22e" {...line} />
      <circle cx="18" cy="44" r="4" fill="#d98841" {...line} strokeWidth={2.5} />
      <circle cx="36" cy="47" r="3" fill="#d98841" {...line} strokeWidth={2.5} />
      <circle cx="49" cy="42" r="4" fill="#d98841" {...line} strokeWidth={2.5} />
    </>
  ),
  食パン: (
    <>
      <path d="M12 29C2 25 5 9 20 9h24c15 0 18 16 8 20v28H12z" fill="#c9803a" {...line} />
      <path d="M18 27c-6-4-4-12 4-12h20c8 0 10 8 4 12v24H18z" fill="#fff3d6" />
    </>
  ),
  ぶどう: (
    <>
      <path d="M32 16V5" {...line} />
      <path d="M33 12c5-8 13-8 19-4-4 7-12 9-19 4z" fill="#6cc24a" {...line} />
      <circle cx="17" cy="23" r="8" fill="#7b3fa0" {...line} />
      <circle cx="32" cy="23" r="8" fill="#7b3fa0" {...line} />
      <circle cx="47" cy="23" r="8" fill="#7b3fa0" {...line} />
      <circle cx="24" cy="36" r="8" fill="#7b3fa0" {...line} />
      <circle cx="40" cy="36" r="8" fill="#7b3fa0" {...line} />
      <circle cx="32" cy="49" r="8" fill="#7b3fa0" {...line} />
    </>
  ),
  いちご: (
    <>
      <path d="M32 60C18 54 7 38 9 25c2-9 14-10 23-7 9-3 21-2 23 7 2 13-9 29-23 35z" fill="#ff3b4e" {...line} />
      <path d="M32 6l4 9 11-3-6 9H23l-6-9 11 3z" fill="#2f9e57" {...line} />
      <path d="M20 30v3M32 28v3M44 30v3M26 40v3M38 40v3M32 50v3" stroke="#ffe28a" strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  パイナップル: (
    <>
      <path d="M32 24L20 14l8 1-3-10 7 7 7-7-3 10 8-1z" fill="#2f9e57" {...line} />
      <ellipse cx="32" cy="41" rx="15" ry="19" fill="#ffc22e" {...line} />
      <path d="M20 32l22 22M18 43l13 16M27 23l19 19M44 32L22 54M46 43L33 59M37 23L18 42" {...thin} strokeWidth={2} />
    </>
  ),
  レモン: (
    <>
      <path d="M5 45c3-3 3-5 3-10C9 18 26 8 42 12c4 1 8 0 11-4 5 3 6 8 3 12 6 18-8 36-26 35-7 0-11-2-16 1-6 0-9-6-9-11z" fill="#fff04d" {...line} />
      <path d="M18 31c3-6 8-10 14-11" stroke="#fff" strokeWidth="4" strokeLinecap="round" fill="none" />
    </>
  ),
  とうもろこし: (
    <>
      <path d="M32 4c11 7 13 22 12 38H20C19 26 21 11 32 4z" fill="#ffd84d" {...line} />
      <path d="M21 21h22M20 31h24M27 10v30M37 10v30" {...thin} />
      <path d="M32 60C14 58 9 44 10 28c10 4 18 14 22 32zM32 60c18-2 23-16 22-32-10 4-18 14-22 32z" fill="#6cc24a" {...line} />
    </>
  ),
  なす: (
    <>
      <path d="M38 22c12 5 17 14 14 25-4 12-20 15-32 9C10 51 8 42 16 38c9-4 12-9 14-16z" fill="#5b2a86" {...line} />
      <path d="M27 22l2-9 5-9 7 4-3 6 8 7-4 6-5-3-5 6z" fill="#2f9e57" {...line} />
    </>
  ),
  ひまわり: (
    <>
      <path d="M32 38v23" stroke="#2f9e57" strokeWidth="5" />
      <path d="M32 57c3-9 10-12 19-11-2 9-10 13-19 11z" fill="#6cc24a" {...line} />
      <path d="M32 3l6 8 9-3 1 9 9 3-5 8 5 8-9 3-1 9-9-3-6 5-6-5-9 3-1-9-9-3 5-8-5-8 9-3 1-9 9 3z" fill="#ffc22e" {...line} />
      <circle cx="32" cy="27" r="10" fill="#7a4a2b" {...line} />
    </>
  ),
  チューリップ: (
    <>
      <path d="M32 34v26" stroke="#1e1e24" strokeWidth="4" />
      <path d="M32 60C18 58 13 48 13 38c10 3 17 11 19 22zM32 60c14-2 19-12 19-22-10 3-17 11-19 22z" fill="#2f9e57" {...line} />
      <path d="M17 9l8 8 7-12 7 12 8-8c3 15-2 28-15 28S14 24 17 9z" fill="#ff4d8d" {...line} />
    </>
  ),
  木: (
    <>
      <path d="M27 40h10v20H27z" fill="#a8683a" {...line} />
      <path d="M20 45C8 46 4 33 12 28 8 17 19 10 25 13c4-10 19-9 20 1 10 0 13 11 7 16 6 8-2 17-11 15z" fill="#2f9e57" {...line} />
    </>
  ),
  クローバー: (
    <>
      <path d="M32 34c1 10 4 18 9 25" {...line} />
      <path d="M32 32C18 34 10 26 15 19c4-5 9-3 10-1-1-7 2-12 7-12s8 5 7 12c1-2 6-4 10 1 5 7-3 15-17 13zM32 32c-4 14-16 17-20 10-3-7 6-12 20-10zM32 32c4 14 16 17 20 10 3-7-6-12-20-10z" fill="#4fbf5b" {...line} />
    </>
  ),
  太陽: (
    <>
      <path d="M32 3v8M32 53v8M3 32h8M53 32h8M11 11l6 6M47 47l6 6M53 11l-6 6M17 47l-6 6" {...line} strokeWidth={4} />
      <circle cx="32" cy="32" r="15" fill="#ff6b1a" {...line} />
    </>
  ),
  雲: <path d="M16 50C4 50 1 35 12 31c-1-12 13-17 20-9 8-8 23-1 20 11 11 2 9 17-3 17z" fill="#d8ecff" {...line} />,
  かみなり: <path d="M37 4L12 36h15l-6 24 31-35H35z" fill="#ffd84d" {...line} />,
  雪だるま: (
    <>
      <circle cx="32" cy="42" r="18" fill="#fff" {...line} />
      <circle cx="32" cy="18" r="13" fill="#fff" {...line} />
      <circle cx="27" cy="16" r="2" fill={INK} />
      <circle cx="37" cy="16" r="2" fill={INK} />
      <path d="M32 20l9 3-9 1z" fill="#ff8c1a" {...line} strokeWidth={2} />
      <path d="M19 29h26" stroke="#e63946" strokeWidth="6" strokeLinecap="round" />
      <circle cx="32" cy="41" r="2" fill={INK} />
      <circle cx="32" cy="50" r="2" fill={INK} />
    </>
  ),
  ネコ: (
    <>
      <path d="M9 7l14 9h18l14-9v29c0 13-10 21-23 21S9 49 9 36z" fill="#ffb56b" {...line} />
      <circle cx="22" cy="33" r="3" fill={INK} />
      <circle cx="42" cy="33" r="3" fill={INK} />
      <path d="M32 38v4M25 44c3 3 6 1 7-2 1 3 4 5 7 2M4 36l10 2M4 45l10-2M60 36l-10 2M60 45l-10-2" {...thin} />
    </>
  ),
  うさぎ: (
    <>
      <path d="M22 30C12 16 14 3 20 3s9 11 9 23zM42 30c10-14 8-27 2-27s-9 11-9 23z" fill="#fff" {...line} />
      <ellipse cx="32" cy="42" rx="21" ry="18" fill="#fff" {...line} />
      <circle cx="24" cy="39" r="3" fill="#e63946" />
      <circle cx="40" cy="39" r="3" fill="#e63946" />
      <path d="M29 46h6l-3 3zM32 49v5" {...thin} />
    </>
  ),
  パンダ: (
    <>
      <circle cx="13" cy="15" r="9" fill="#3a3a48" {...line} />
      <circle cx="51" cy="15" r="9" fill="#3a3a48" {...line} />
      <ellipse cx="32" cy="34" rx="26" ry="23" fill="#fff" {...line} />
      <ellipse cx="21" cy="32" rx="6" ry="8" fill="#3a3a48" />
      <ellipse cx="43" cy="32" rx="6" ry="8" fill="#3a3a48" />
      <circle cx="22" cy="31" r="2" fill="#fff" />
      <circle cx="42" cy="31" r="2" fill="#fff" />
      <path d="M28 42h8l-4 4zM26 49c3 2 9 2 12 0" fill={INK} stroke={INK} strokeWidth="2" />
    </>
  ),
  ペンギン: (
    <>
      <path d="M16 34L6 47l10-1M48 34l10 13-10-1" fill="#2d3a5c" {...line} />
      <path d="M32 4c13 0 17 11 17 26 0 17-5 27-17 27S15 47 15 30C15 15 19 4 32 4z" fill="#2d3a5c" {...line} />
      <path d="M32 18c9-6 12 0 11 14-1 14-4 21-11 21s-10-7-11-21c-1-14 2-20 11-14z" fill="#fff" />
      <circle cx="26" cy="22" r="2.5" fill={INK} />
      <circle cx="38" cy="22" r="2.5" fill={INK} />
      <path d="M27 27h10l-5 7zM19 57h11v4H19zM34 57h11v4H34z" fill="#ff8c1a" {...line} strokeWidth={2} />
    </>
  ),
  ひよこ: (
    <>
      <path d="M32 9c3-6 7-6 8-3M32 9c-1-5-4-6-7-4" {...thin} />
      <circle cx="32" cy="34" r="24" fill="#ffe14d" {...line} />
      <circle cx="23" cy="29" r="3" fill={INK} />
      <circle cx="41" cy="29" r="3" fill={INK} />
      <path d="M25 36h14l-7 8z" fill="#ff8c1a" {...line} />
    </>
  ),
  カエル: (
    <>
      <circle cx="18" cy="17" r="10" fill="#6cc24a" {...line} />
      <circle cx="46" cy="17" r="10" fill="#6cc24a" {...line} />
      <path d="M4 37c0-13 12-18 28-18s28 5 28 18c0 12-12 19-28 19S4 49 4 37z" fill="#6cc24a" {...line} />
      <circle cx="18" cy="16" r="4" fill={INK} />
      <circle cx="46" cy="16" r="4" fill={INK} />
      <path d="M13 38c10 9 28 9 38 0" fill="none" {...line} />
    </>
  ),
  カメ: (
    <>
      <path d="M46 34c3-9 14-8 14 0 0 6-6 8-12 7z" fill="#8bcf6b" {...line} />
      <path d="M12 42h9v13h-9zM36 42h9v13h-9z" fill="#8bcf6b" {...line} />
      <path d="M4 43C5 24 14 14 28 14s22 10 23 29z" fill="#2f9e57" {...line} />
      <path d="M20 43l3-14h11l3 14M23 29l-6-9M34 29l6-9" {...thin} />
      <circle cx="54" cy="34" r="2" fill={INK} />
    </>
  ),
  タコ: (
    <>
      <path d="M17 38C8 38 4 46 7 54c4 5 8 0 6-4 4 10 12 10 13 2 2 9 10 9 12 0 1 8 9 8 13-2-2 4 2 9 6 4 3-8-1-16-10-16z" fill="#e8453c" {...line} />
      <path d="M14 40C4 20 16 5 32 5s28 15 18 35z" fill="#e8453c" {...line} />
      <circle cx="24" cy="27" r="4" fill="#fff" {...line} strokeWidth={2.5} />
      <circle cx="40" cy="27" r="4" fill="#fff" {...line} strokeWidth={2.5} />
      <circle cx="32" cy="36" r="4" fill="#ffb3a7" {...line} strokeWidth={2.5} />
    </>
  ),
  カニ: (
    <>
      <path d="M12 38l-9 5M13 45l-7 8M52 38l9 5M51 45l7 8M16 32L10 22M48 32l6-10" {...line} />
      <path d="M10 23C1 20 2 7 11 5l-1 8 8-4c2 8-1 14-8 14zM54 23c9-3 8-16-1-18l1 8-8-4c-2 8 1 14 8 14z" fill="#ff5a36" {...line} />
      <ellipse cx="32" cy="41" rx="20" ry="14" fill="#ff5a36" {...line} />
      <path d="M26 28v-6M38 28v-6" {...line} />
      <circle cx="26" cy="20" r="3" fill={INK} />
      <circle cx="38" cy="20" r="3" fill={INK} />
      <path d="M25 45c4 3 10 3 14 0" {...thin} />
    </>
  ),
  クジラ: (
    <>
      <path d="M24 14c-2-9-10-9-12-5M24 14c2-9 10-9 12-5" {...thin} />
      <path d="M4 36c0-13 10-19 20-19 13 0 17 11 26 11 4 0 5-4 4-8-5 0-7-4-6-9 4 0 7 2 8 5 2-3 4-3 6-2 1 6-2 9-5 10 3 20-9 31-27 31C14 55 4 48 4 36z" fill="#3f7fd9" {...line} />
      <path d="M5 40c10 4 20 4 28 14" {...thin} />
      <circle cx="17" cy="32" r="2.5" fill={INK} />
    </>
  ),
  カタツムリ: (
    <>
      <path d="M5 56c-3-10 4-14 9-12l3 5h38c4 0 5 7 0 7z" fill="#ffe28a" {...line} />
      <path d="M8 44L5 32M14 43l1-11" {...line} />
      <circle cx="38" cy="31" r="20" fill="#d98841" {...line} />
      <path d="M38 31c0-5 8-4 8 2 0 8-14 8-15-1-1-12 18-14 21-1" {...thin} />
    </>
  ),
  ちょうちょ: (
    <>
      <path d="M32 26C22 6 4 6 5 18c1 9 10 13 27 12zM32 26C42 6 60 6 59 18c-1 9-10 13-27 12z" fill="#b388ff" {...line} />
      <path d="M32 30C16 30 9 40 13 49c5 7 17 2 19-15zM32 30c16 0 23 10 19 19-5 7-17 2-19-15z" fill="#ffd166" {...line} />
      <path d="M32 22v29M32 22l-6-12M32 22l6-12" {...line} strokeWidth={4} />
    </>
  ),
  てんとう虫: (
    <>
      <path d="M22 13L16 5M42 13l6-8" {...line} />
      <circle cx="32" cy="18" r="11" fill="#3a3a48" {...line} />
      <path d="M32 18c15 0 23 9 23 20S46 58 32 58 9 49 9 38s8-20 23-20z" fill="#e63946" {...line} />
      <path d="M32 18v40" {...line} />
      <circle cx="20" cy="33" r="4.5" fill={INK} />
      <circle cx="44" cy="33" r="4.5" fill={INK} />
      <circle cx="22" cy="47" r="4" fill={INK} />
      <circle cx="42" cy="47" r="4" fill={INK} />
    </>
  ),
  おばけ: (
    <>
      <path d="M10 58V30C10 14 19 5 32 5s22 9 22 25v28l-7-7-8 7-7-7-7 7-8-7z" fill="#e9e4ff" {...line} />
      <circle cx="24" cy="27" r="4" fill={INK} />
      <circle cx="40" cy="27" r="4" fill={INK} />
      <ellipse cx="32" cy="39" rx="4" ry="5" fill={INK} />
    </>
  ),
  ロボット: (
    <>
      <path d="M32 13V5" {...line} />
      <circle cx="32" cy="5" r="3" fill="#e63946" {...line} />
      <path d="M5 27h7v14H5zM52 27h7v14h-7z" fill="#e63946" {...line} />
      <rect x="12" y="13" width="40" height="44" rx="6" fill="#a9b4c6" {...line} />
      <circle cx="23" cy="29" r="6" fill="#ffe14d" {...line} />
      <circle cx="41" cy="29" r="6" fill="#ffe14d" {...line} />
      <path d="M20 43h24v7H20zM28 43v7M36 43v7" fill="#fff" {...line} strokeWidth={2.5} />
    </>
  ),
  サッカーボール: (
    <>
      <circle cx="32" cy="32" r="26" fill="#fff" {...line} />
      <path d="M32 21l11 8-4 12H25l-4-12z" fill={INK} />
      <path d="M32 21V7M43 29l13-5M39 41l8 12M25 41l-8 12M21 29L8 24" {...line} />
    </>
  ),
  野球のバット: (
    <>
      <path d="M7 60c-4-3-3-5 0-7l27-35C40 10 48 1 56 5s4 13-4 20L14 56c-2 3-4 6-7 4z" fill="#e8b070" {...line} />
      <path d="M12 47l6 6" {...line} strokeWidth={5} />
      <circle cx="50" cy="49" r="10" fill="#fff" {...line} />
      <path d="M44 42c4 4 4 10 0 14M56 42c-4 4-4 10 0 14" stroke="#e63946" strokeWidth="2.5" fill="none" />
    </>
  ),
  トロフィー: (
    <>
      <path d="M16 13H5c0 13 5 18 14 19M48 13h11c0 13-5 18-14 19" fill="none" {...line} />
      <path d="M15 6h34v14c0 13-6 21-17 21S15 33 15 20z" fill="#ffc22e" {...line} />
      <path d="M28 41h8v9h-8z" fill="#ffc22e" {...line} />
      <path d="M18 50h28v9H18z" fill="#7a4a2b" {...line} />
    </>
  ),
  旗: (
    <>
      <path d="M13 5v55" {...line} strokeWidth={5} />
      <path d="M14 8c14-6 26 8 44 1v27c-18 7-30-7-44-1z" fill="#06b6d6" {...line} />
    </>
  ),
  砂時計: (
    <>
      <path d="M15 10c0 14 13 16 13 22S15 40 15 54h34c0-14-13-16-13-22s13-8 13-22z" fill="#e4f5ff" {...line} />
      <path d="M20 21h24c-3 5-8 7-12 10-4-3-9-5-12-10zM18 52c2-7 8-9 14-13 6 4 12 6 14 13z" fill="#ffb703" />
      <path d="M10 5h44v6H10zM10 53h44v6H10z" fill="#a8683a" {...line} />
    </>
  ),
  磁石: (
    <>
      <path d="M8 8h15v25c0 13 18 13 18 0V8h15v25c0 33-48 33-48 0z" fill="#e63946" {...line} />
      <path d="M8 8h15v11H8zM41 8h15v11H41z" fill="#cfd3dc" {...line} />
    </>
  ),
  虫めがね: (
    <>
      <path d="M39 40l18 18" stroke="#1e1e24" strokeWidth="11" strokeLinecap="round" />
      <path d="M41 42l15 15" stroke="#d98841" strokeWidth="5" strokeLinecap="round" />
      <circle cx="26" cy="26" r="19" fill="#d8f3ff" {...line} strokeWidth={5} />
      <path d="M15 25c1-5 4-9 9-10" stroke="#fff" strokeWidth="4" strokeLinecap="round" fill="none" />
    </>
  ),
  トランプ: (
    <>
      <rect x="12" y="4" width="40" height="56" rx="5" fill="#fff" {...line} />
      <path d="M32 15c7 9 15 13 13 21-2 6-8 6-11 2l3 9H27l3-9c-3 4-9 4-11-2-2-8 6-12 13-21z" fill={INK} />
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
