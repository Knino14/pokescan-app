// Live Mercado Libre MX listing prices → a real local MXN range (min / median / max) for one card.
import type { CardSummary, LangCode } from "./types";
import { normName } from "./fuzzy";

export interface MlListing {
  title: string;
  price: number;
  currency: string;
}

export interface MlRange {
  min: number;
  max: number;
  median: number;
  count: number;
}

/** Lots, sealed product, accessories and digital codes are not the single card being priced. */
const JUNK =
  /\blotes?\b|\blot\b|bulk|\bset de\b|paquete|\blata\b|\btin\b|\bcaja\b|\betb\b|booster|\bsobres?\b|c[oó]digos?\b|\bcodes?\b|\bonline\b|\btcgo\b|\blive\b|digital|proxy|r[eé]plica|custom|\bfundas?\b|protector|carpeta|binder|playmat|tapete|peluche|figura|juguete|\balbum\b|\bálbum\b/i;

const LANG_WORD: Partial<Record<LangCode, string>> = { JP: "japones", ES: "español" };

export function mlQuery(card: Pick<CardSummary, "name" | "number" | "setTotal">, lang: LangCode): string {
  const num = card.setTotal ? `${card.number}/${card.setTotal}` : card.number;
  return ["pokemon", card.name, num, LANG_WORD[lang] ?? ""].join(" ").replace(/\s+/g, " ").trim();
}

const median = (sorted: number[]) => {
  const m = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[m]! : (sorted[m - 1]! + sorted[m]!) / 2;
};

/** Keeps MXN single-card listings that mention the card, drops price outliers (< ⅓ or > 3× the median). */
export function summarizeListings(listings: MlListing[], cardName: string): MlRange | null {
  const key = normName(cardName.split(/\s+/)[0] ?? "");
  const prices = listings
    .filter((l) => l.currency === "MXN" && Number.isFinite(l.price) && l.price > 0)
    .filter((l) => !JUNK.test(l.title))
    .filter((l) => !key || normName(l.title).includes(key))
    .map((l) => l.price)
    .sort((a, b) => a - b);
  if (!prices.length) return null;
  const mid = median(prices);
  const kept = prices.filter((p) => p >= mid / 3 && p <= mid * 3);
  if (!kept.length) return null;
  return { min: Math.round(kept[0]!), max: Math.round(kept[kept.length - 1]!), median: Math.round(median(kept)), count: kept.length };
}
