// Real MXN asking prices read from public search-result snippets (Facebook Marketplace / Mercado Libre MX pages
// indexed by a search engine). Pure parsing so it can be unit-tested; fetching lives in mxsnippets.server.ts.
import type { CardSummary } from "./types";
import { normName } from "./fuzzy";
import { summarizeListings, type MlRange } from "./mlmarket";

export interface Snippet {
  title: string;
  text: string;
  url: string;
}

export type SnippetSite = "facebook" | "mercadolibre";

/** One search per site, e.g. `"Charizard ex" "199/165" pokemon MXN site:facebook.com/marketplace`. */
export function snippetQueries(card: Pick<CardSummary, "name" | "number" | "setTotal">): { site: SnippetSite; q: string }[] {
  const num = card.setTotal ? `${card.number}/${card.setTotal}` : card.number;
  const base = `"${card.name}"${num ? ` "${num}"` : ""} pokemon MXN`;
  return [
    { site: "facebook", q: `${base} site:facebook.com/marketplace` },
    { site: "mercadolibre", q: `${base} site:mercadolibre.com.mx` },
  ];
}

const MIN_MXN = 5;
const MAX_MXN = 500_000;

const toNumber = (raw: string): number => {
  // "1,250.00" / "1 250" / "1.250" (dot as thousands) → 1250
  let v = raw.replace(/\s/g, "");
  if (/^\d{1,3}(\.\d{3})+$/.test(v)) v = v.replace(/\./g, "");
  v = v.replace(/,(?=\d{3}\b)/g, "");
  return Number(v.replace(/,/g, "."));
};

/** Every MXN price written in a snippet ("$1,250", "$ 900 MXN", "450 pesos", "MXN 2,000"); dollar amounts marked US$/USD are skipped. */
export function extractMxnPrices(text: string): number[] {
  const out: number[] = [];
  const t = text.replace(/\u00a0/g, " ");
  const patterns = [
    /(?<!US|U\.S\.|USD|U)\$\s?(\d{1,3}(?:[,. ]\d{3})+|\d+)(?:[.,]\d{2})?(?!\s*(?:USD|US|dólares|dolares|dlls))/gi,
    /(?:MXN|MX\$)\s?\$?\s?(\d{1,3}(?:[,. ]\d{3})+|\d+)(?:[.,]\d{2})?/gi,
    /(\d{1,3}(?:[,. ]\d{3})+|\d+)(?:[.,]\d{2})?\s?(?:MXN|pesos|mxn)\b/gi,
  ];
  const seen = new Set<number>();
  for (const re of patterns) {
    for (const m of t.matchAll(re)) {
      const n = toNumber(m[1]!);
      if (!Number.isFinite(n) || n < MIN_MXN || n > MAX_MXN) continue;
      // The same amount written twice in one snippet ("$900 MXN") counts once.
      if (seen.has(n)) continue;
      seen.add(n);
      out.push(n);
    }
  }
  return out;
}

/**
 * MXN range from snippets that mention the card (name, and the collector number when the snippet has one),
 * reusing the Mercado Libre filters for lots / sealed product and the ⅓–3× median outlier rule.
 */
export function summarizeSnippets(snippets: Snippet[], card: Pick<CardSummary, "name" | "number">): MlRange | null {
  const key = normName(card.name.split(/\s+/)[0] ?? "");
  const num = card.number.replace(/^0+(?=\d)/, "");
  const listings = snippets
    .filter((s) => {
      const all = `${s.title} ${s.text}`;
      if (key && !normName(all).includes(key)) return false;
      // A different collector number in the snippet means a different print.
      const nums = [...all.matchAll(/\b0*(\d{1,3})\s?\/\s?\d{2,3}\b/g)].map((m) => m[1]);
      return !nums.length || !num || nums.includes(num);
    })
    .flatMap((s) => extractMxnPrices(`${s.title} ${s.text}`).map((price) => ({ title: `${s.title} ${s.text}`, price, currency: "MXN" })));
  return summarizeListings(listings, card.name);
}
