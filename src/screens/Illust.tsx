// Simple line drawings shown as the model for 目つぶりお絵かき.
import type { ReactElement } from "react";

const S = { fill: "none", stroke: "#1E1E24", strokeWidth: 5, strokeLinecap: "round", strokeLinejoin: "round" } as const;

const PICS: Record<string, ReactElement> = {
  家: (
    <>
      <path {...S} d="M20 55 L60 20 L100 55" />
      <rect {...S} x="30" y="52" width="60" height="48" />
      <rect {...S} x="52" y="72" width="16" height="28" />
    </>
  ),
  木: (
    <>
      <circle {...S} cx="60" cy="45" r="30" />
      <path {...S} d="M52 74 V104 H68 V74" />
    </>
  ),
  魚: (
    <>
      <ellipse {...S} cx="55" cy="60" rx="32" ry="20" />
      <path {...S} d="M86 60 L108 42 V78 Z" />
      <circle cx="38" cy="55" r="4" fill="#1E1E24" />
    </>
  ),
  傘: (
    <>
      <path {...S} d="M15 60 A45 45 0 0 1 105 60 Z" />
      <path {...S} d="M60 60 V98 A8 8 0 0 1 44 98" />
    </>
  ),
  太陽: (
    <>
      <circle {...S} cx="60" cy="60" r="22" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
        <line key={a} {...S} x1={60 + 32 * Math.cos((a * Math.PI) / 180)} y1={60 + 32 * Math.sin((a * Math.PI) / 180)} x2={60 + 48 * Math.cos((a * Math.PI) / 180)} y2={60 + 48 * Math.sin((a * Math.PI) / 180)} />
      ))}
    </>
  ),
  花: (
    <>
      {[0, 72, 144, 216, 288].map((a) => (
        <circle key={a} {...S} cx={60 + 18 * Math.cos(((a - 90) * Math.PI) / 180)} cy={45 + 18 * Math.sin(((a - 90) * Math.PI) / 180)} r="12" />
      ))}
      <circle {...S} cx="60" cy="45" r="8" />
      <path {...S} d="M60 70 V108 M60 92 Q75 80 84 86" />
    </>
  ),
  車: (
    <>
      <path {...S} d="M12 80 V62 H34 L46 44 H78 L90 62 H108 V80 Z" />
      <circle {...S} cx="36" cy="84" r="11" />
      <circle {...S} cx="86" cy="84" r="11" />
    </>
  ),
  雪だるま: (
    <>
      <circle {...S} cx="60" cy="38" r="18" />
      <circle {...S} cx="60" cy="82" r="27" />
      <circle cx="53" cy="35" r="3" fill="#1E1E24" />
      <circle cx="67" cy="35" r="3" fill="#1E1E24" />
    </>
  ),
  ケーキ: (
    <>
      <rect {...S} x="22" y="58" width="76" height="42" />
      <path {...S} d="M22 74 H98" />
      <path {...S} d="M60 58 V38" />
      <path {...S} d="M60 30 Q54 24 60 18 Q66 24 60 30" />
    </>
  ),
  時計: (
    <>
      <circle {...S} cx="60" cy="60" r="44" />
      <path {...S} d="M60 60 V30 M60 60 L80 70" />
    </>
  ),
  船: (
    <>
      <path {...S} d="M14 76 H106 L92 98 H28 Z" />
      <path {...S} d="M60 76 V18 L92 64 H60" />
    </>
  ),
  ねこ: (
    <>
      <path {...S} d="M28 50 L32 18 L52 36 Q60 34 68 36 L88 18 L92 50" />
      <circle {...S} cx="60" cy="64" r="34" />
      <circle cx="48" cy="60" r="4" fill="#1E1E24" />
      <circle cx="72" cy="60" r="4" fill="#1E1E24" />
      <path {...S} d="M20 70 H40 M80 70 H100" />
    </>
  ),
};

export default function Illust({ name }: { name: string }) {
  return (
    <svg viewBox="0 0 120 120" className="illust" role="img" aria-label={name}>
      {PICS[name] ?? null}
    </svg>
  );
}
