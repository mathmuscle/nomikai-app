import { useEffect, useState } from "react";

/** Closer to an end than this counts as being there. */
const EDGE = 24;

/** ▲▼ to the top and bottom of the page, or of `box`. Hidden while everything fits on screen. */
export default function ScrollJump({ box }: { box?: React.RefObject<HTMLElement | null> }) {
  const [at, setAt] = useState({ long: false, top: true, bottom: false });

  useEffect(() => {
    const el = box?.current ?? document.documentElement;
    const target: HTMLElement | Window = box?.current ?? window;
    const measure = () => {
      const max = el.scrollHeight - el.clientHeight;
      const next = { long: max > EDGE * 2, top: el.scrollTop < EDGE, bottom: max - el.scrollTop < EDGE };
      setAt((v) => (v.long === next.long && v.top === next.top && v.bottom === next.bottom ? v : next));
    };
    measure();
    target.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    // The page grows and shrinks as games change what they show.
    const sizes = new ResizeObserver(measure);
    if (box?.current) for (const child of box.current.children) sizes.observe(child);
    else sizes.observe(document.body);
    return () => {
      target.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
      sizes.disconnect();
    };
  }, [box]);

  if (!at.long) return null;
  const go = (end: "top" | "bottom") => {
    const el = box?.current ?? document.documentElement;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ top: end === "top" ? 0 : el.scrollHeight, behavior: calm ? "auto" : "smooth" });
  };
  return (
    <div className="scroll-jump">
      <button aria-label="一番上へ" disabled={at.top} onClick={() => go("top")}>
        <Arrow d="M5 15l7-7 7 7M5 4h14" />
      </button>
      <button aria-label="一番下へ" disabled={at.bottom} onClick={() => go("bottom")}>
        <Arrow d="M5 9l7 7 7-7M5 20h14" />
      </button>
    </div>
  );
}

function Arrow({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d={d} stroke="currentColor" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
