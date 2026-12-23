// Simple line drawings shown as the model for 目つぶりお絵かき.
import type { ReactElement } from "react";
import type { MetsuTopic } from "../../shared/party7";

const S = { fill: "none", stroke: "#1E1E24", strokeWidth: 5, strokeLinecap: "round", strokeLinejoin: "round" } as const;

const PICS: Record<MetsuTopic, ReactElement> = {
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
  山: (
    <>
      <path {...S} d="M8 100 L60 22 L112 100 Z" />
      <path {...S} d="M43 48 L52 56 L60 46 L68 56 L77 48" />
    </>
  ),
  月: <path {...S} d="M74 16 A46 46 0 1 0 104 78 A38 38 0 0 1 74 16 Z" />,
  星: <path {...S} d="M60 14 L73 45 L107 48 L81 70 L89 103 L60 85 L31 103 L39 70 L13 48 L47 45 Z" />,
  りんご: (
    <>
      <path {...S} d="M60 42 C44 28 18 36 20 66 C22 92 42 110 60 100 C78 110 98 92 100 66 C102 36 76 28 60 42 Z" />
      <path {...S} d="M60 42 Q60 26 66 14" />
      <path {...S} d="M66 26 Q80 12 92 20 Q82 32 66 26" />
    </>
  ),
  メガネ: (
    <>
      <circle {...S} cx="34" cy="64" r="20" />
      <circle {...S} cx="86" cy="64" r="20" />
      <path {...S} d="M54 62 Q60 56 66 62 M14 60 L8 46 M106 60 L112 46" />
    </>
  ),
  おにぎり: (
    <>
      <path {...S} d="M60 18 Q68 18 74 28 L104 82 Q110 98 94 100 H26 Q10 98 16 82 L46 28 Q52 18 60 18 Z" />
      <path {...S} d="M42 100 V66 H78 V100" />
    </>
  ),
  きのこ: (
    <>
      <path {...S} d="M14 62 A46 42 0 0 1 106 62 Z" />
      <path {...S} d="M46 62 L42 100 H78 L74 62" />
      <circle {...S} cx="44" cy="44" r="6" />
      <circle {...S} cx="74" cy="42" r="6" />
    </>
  ),
  ハート: <path {...S} d="M60 102 C20 74 10 54 18 36 C28 16 52 20 60 40 C68 20 92 16 102 36 C110 54 100 74 60 102 Z" />,
  風船: (
    <>
      <ellipse {...S} cx="60" cy="44" rx="28" ry="32" />
      <path {...S} d="M60 76 L53 84 H67 Z" />
      <path {...S} d="M60 84 Q50 94 60 102 Q68 108 62 114" />
    </>
  ),
  鍵: (
    <>
      <circle {...S} cx="32" cy="60" r="20" />
      <path {...S} d="M52 60 H108 V78 M88 60 V74" />
    </>
  ),
  ロケット: (
    <>
      <path {...S} d="M60 10 Q84 34 80 82 H40 Q36 34 60 10 Z" />
      <circle {...S} cx="60" cy="46" r="9" />
      <path {...S} d="M39 60 L20 86 L40 82 M81 60 L100 86 L80 82" />
      <path {...S} d="M50 90 L60 110 L70 90" />
    </>
  ),
  カタツムリ: (
    <>
      <circle {...S} cx="68" cy="58" r="30" />
      <path {...S} d="M68 58 Q76 50 80 60 Q80 74 66 74 Q50 72 52 56 Q56 42 70 42" />
      <path {...S} d="M108 96 H28 Q12 94 16 74 Q20 62 32 70 L42 84" />
      <path {...S} d="M18 70 L10 50 M26 66 L28 46" />
    </>
  ),
};

export default function Illust({ name }: { name: string }) {
  return (
    <svg viewBox="0 0 120 120" className="illust" role="img" aria-label={name}>
      {PICS[name as MetsuTopic] ?? null}
    </svg>
  );
}
