// The table seen from above, shared by the games that are played around one.

import type { ReactNode } from "react";

/** The green table. Each game lays out its own seats inside with `className`. */
export function Felt({ className = "", children }: { className?: string; children: ReactNode }) {
  return (
    <section className={`felt ${className}`} aria-label="卓">
      {children}
    </section>
  );
}

/** Who sits here, yellow on their turn. Several names (a shared hand) break between people. */
export function NameTag({ names, now, note }: { names: string[]; now?: boolean; note?: string }) {
  return (
    <div className={`seat-name ${now ? "now" : ""}`}>
      <strong>
        <Names names={names} />
      </strong>
      {note && <small>{note}</small>}
    </div>
  );
}

/** Names joined with ・, breaking between people and not in the middle of a name. */
export function Names({ names }: { names: string[] }) {
  return names.map((name, i) => (
    <span key={i} className="whole-name">
      {name}
      {i < names.length - 1 && "・"}
    </span>
  ));
}

/**
 * Everyone's place in the turn order, starting from this phone's own (the near side) and going on clockwise,
 * as the turns and the real seats do: the next player sits on the left. People watching see it from the first player.
 */
export function clockwiseFrom(mine: number, count: number): number[] {
  return Array.from({ length: count }, (_, k) => (Math.max(mine, 0) + k) % count);
}
