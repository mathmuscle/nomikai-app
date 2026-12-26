// Nicknames: up to 6 characters. Half-width letters and digits take half the room, so 12 of those fit.

export const NAME_MAX = 6;

const HALF = /^[\u0020-\u007e\uff61-\uff9f]+$/;

/** What a person sees as one character: an emoji made of several code points counts once. */
function letters(name: string): string[] {
  if (typeof Intl.Segmenter !== "function") return Array.from(name); // older phones
  const parts = Array.from(new Intl.Segmenter("ja", { granularity: "grapheme" }).segment(name), (s) => s.segment);
  // Half-width kana joins its ﾞ into one part, but it is still two half-width letters.
  return parts.flatMap((g) => (HALF.test(g) ? Array.from(g) : [g]));
}

const widthOf = (letter: string) => (HALF.test(letter) ? 0.5 : 1);

/** Length in full-width characters. */
export function nameLength(name: string): number {
  return letters(tidy(name)).reduce((n, c) => n + widthOf(c), 0);
}

function tidy(name: string): string {
  return (name ?? "").replace(/\s+/g, " ").trim();
}

/** As much of the name as fits in `max` full-width characters. */
export function fitName(name: string, max = NAME_MAX): string {
  let out = "";
  let n = 0;
  for (const c of letters(tidy(name))) {
    n += widthOf(c);
    if (n > max) break;
    out += c;
  }
  return out.trim();
}

/** Why this name can't be used yet, or null. An empty box is not a mistake, so it says nothing. */
export function nameProblem(name: string): string | null {
  return nameLength(name) > NAME_MAX ? `${NAME_MAX}文字以内にしてください（半角英数は${NAME_MAX * 2}文字）` : null;
}
