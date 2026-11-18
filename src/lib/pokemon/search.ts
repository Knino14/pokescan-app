// Parses the Inicio quick-search text into a TCGdex name / collector-number lookup.
export interface CardQuery {
  name: string | null;
  /** Collector number as typed, without leading zeros ("4", "TG05"). */
  number: string | null;
  /** Official set size from "199/165". */
  total: string | null;
  /** Number exactly as typed (minus "#"), for the TCGdex lookup. */
  typed: string | null;
}

const NUMBER_TOKEN = /^#?([a-z]{0,5}\d{1,4}[a-z]?)(?:\/(\d{1,4}))?$/i;

export const normCollectorNumber = (s: string | null | undefined) =>
  (s ?? "").trim().toUpperCase().replace(/^([A-Z-]*)0+(?=\d)/, "$1");

export function parseCardQuery(raw: string): CardQuery {
  const tokens = raw.trim().replace(/\s+/g, " ").split(" ").filter(Boolean);
  let number: string | null = null;
  let total: string | null = null;
  let typed: string | null = null;
  // The collector number may be typed before or after the name.
  for (const idx of [tokens.length - 1, 0]) {
    const tok = tokens[idx];
    const m = tok ? tok.match(NUMBER_TOKEN) : null;
    if (m && (tokens.length === 1 || /\d/.test(tok ?? ""))) {
      typed = m[1] ?? null;
      number = normCollectorNumber(m[1]);
      total = m[2] ? String(Number(m[2])) : null;
      tokens.splice(idx, 1);
      break;
    }
  }
  const name = tokens.join(" ").trim();
  return { name: name.length >= 2 ? name : null, number, total, typed };
}
