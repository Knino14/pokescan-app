// "¿Quisiste decir…?" for the Inicio search: Levenshtein against the official Pokémon species names.
import { parseCardQuery } from "./search";

export const normName = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length]!;
}

const maxDistance = (len: number) => (len <= 4 ? 1 : len <= 7 ? 2 : 3);

/** Closest species name for one typo'd word/phrase, or null if it is already exact or nothing is close enough. */
export function suggestName(word: string, names: readonly string[]): string | null {
  const w = normName(word);
  if (w.length < 3) return null;
  let best: string | null = null;
  let bestD = Infinity;
  for (const name of names) {
    const n = normName(name);
    if (!n) continue;
    if (n === w) return null;
    if (Math.abs(n.length - w.length) > 3) continue;
    const d = levenshtein(w, n);
    if (d < bestD) {
      bestD = d;
      best = name;
    }
  }
  return best && bestD <= maxDistance(w.length) && bestD < w.length / 2 ? best : null;
}

/** Corrected full search text ("Charisar ex 199/165" → "Charizard ex 199/165"), or null when no fix applies. */
export function suggestQuery(text: string, names: readonly string[]): string | null {
  const q = parseCardQuery(text);
  if (!q.name) return null;
  const numberPart = q.typed ? ` ${q.typed}${q.total ? `/${q.total}` : ""}` : "";
  const tokens = q.name.split(" ");
  // A multi-word query is only compared whole against multi-word species ("Mr. Mime", "Tapu Koko"),
  // so suffixes like "ex" / "V" stay untouched in "Charisar ex".
  const pool = tokens.length > 1 ? names.filter((n) => /[\s.]/.test(n.trim())) : names;
  const whole = suggestName(q.name, pool);
  if (whole) return whole + numberPart;
  for (let i = 0; i < tokens.length; i++) {
    const fix = suggestName(tokens[i]!, names);
    if (fix) {
      tokens[i] = fix;
      return tokens.join(" ") + numberPart;
    }
  }
  return null;
}
