import type { CardSummary, Currency, PriceSource, Rates } from "./types";

/** Used only if live rates cannot be fetched. */
export const FALLBACK_RATES: Rates = { USD: 1, MXN: 18.5, EUR: 0.92, JPY: 150 };

export const CURRENCIES: Currency[] = ["MXN", "USD", "EUR", "JPY"];

export function eurToUsd(eur: number, rates: Rates): number {
  return eur / rates.EUR;
}

export function convertUsd(usd: number, to: Currency, rates: Rates): number {
  return usd * rates[to];
}

/** Card value in USD from the preferred source, falling back to the other one. */
export function cardValueUsd(
  card: Pick<CardSummary, "priceUsd" | "priceEur">,
  source: PriceSource,
  rates: Rates,
): number | null {
  const fromEur = card.priceEur != null && card.priceEur > 0 ? eurToUsd(card.priceEur, rates) : null;
  const fromUsd = card.priceUsd != null && card.priceUsd > 0 ? card.priceUsd : null;
  return source === "tcgplayer" ? (fromUsd ?? fromEur) : (fromEur ?? fromUsd);
}

export function portfolioValueUsd(
  cards: Pick<CardSummary, "priceUsd" | "priceEur">[],
  source: PriceSource,
  rates: Rates,
): number {
  return cards.reduce((sum, c) => sum + (cardValueUsd(c, source, rates) ?? 0), 0);
}

export function formatMoney(amount: number, currency: Currency, wholeUnits = false): string {
  const digits = currency === "JPY" || wholeUnits ? 0 : 2;
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency,
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(amount) + (currency === "USD" || currency === "MXN" ? ` ${currency}` : "");
}

/** Copies owned of a card; a card saved without an explicit count counts as 1. */
export function ownedQty(owned: Record<string, number> | undefined, cardId: string): number {
  const q = owned?.[cardId];
  return typeof q === "number" && q >= 1 ? Math.floor(q) : 1;
}

/**
 * Value of a set of saved entries: each distinct card counted once, times the copies owned.
 * Used both for one binder and for the whole portfolio (entries of every binder), so a card
 * placed in two binders is never counted twice.
 */
export function collectionValueUsd(
  entries: { cardId: string; card: Pick<CardSummary, "priceUsd" | "priceEur"> }[],
  owned: Record<string, number> | undefined,
  source: PriceSource,
  rates: Rates,
): number {
  const unique = new Map<string, Pick<CardSummary, "priceUsd" | "priceEur">>();
  for (const e of entries) if (!unique.has(e.cardId)) unique.set(e.cardId, e.card);
  let sum = 0;
  for (const [id, card] of unique) sum += (cardValueUsd(card, source, rates) ?? 0) * ownedQty(owned, id);
  return sum;
}

/**
 * Local Mexican player/community pricing, as multipliers over the straight USD→MXN conversion.
 * Each profile reflects how the card actually trades in Mexican stores, Facebook groups and Mercado Libre:
 * bulk sells by the piece at a floor, playable staples carry the strongest local markup (players need
 * playsets now), promos are scarce locally, and expensive collector cards sit closest to the conversion
 * because buyers compare them against TCGplayer.
 */
export type MxProfile = "bulk" | "staple" | "promo" | "rare" | "standard";

export const MX_PROFILES: Record<MxProfile, { label: string; lowFactor: number; highFactor: number; minLow: number; minHigh: number }> = {
  bulk: { label: "Común / bulk", lowFactor: 1.2, highFactor: 2, minLow: 5, minHigh: 15 },
  staple: { label: "Staple jugable", lowFactor: 1.25, highFactor: 1.7, minLow: 10, minHigh: 25 },
  promo: { label: "Promo", lowFactor: 1.15, highFactor: 1.6, minLow: 15, minHigh: 40 },
  rare: { label: "Rara / coleccionable", lowFactor: 1.05, highFactor: 1.35, minLow: 20, minHigh: 50 },
  standard: { label: "Carta estándar", lowFactor: 1.1, highFactor: 1.45, minLow: 5, minHigh: 15 },
};

const COLLECTOR_RARITY = /double|ultra|illustration|special|hyper|secret|shiny|rainbow|gold|amazing|radiant|crown|ace spec|full art|mega/i;
const PROMO_SET = /(^|[^a-z])(svp|swshp|smp|xyp|bwp|dpp|np|hgssp|mep|basep|promo)/i;

export function mxProfile(
  usd: number,
  card?: Partial<Pick<CardSummary, "rarity" | "category" | "setId" | "name">> | null,
): MxProfile {
  const rarity = (card?.rarity ?? "").toLowerCase();
  if (rarity.includes("promo") || PROMO_SET.test(card?.setId ?? "")) return "promo";
  if (COLLECTOR_RARITY.test(rarity) || usd >= 25) return "rare";
  if (usd < 0.5) return "bulk";
  const trainerOrEnergy = /trainer|entrenador|energy|energ/i.test(card?.category ?? "");
  const playableRarity = !rarity || /common|uncommon|rare|holo/.test(rarity);
  if (usd >= 1 && (trainerOrEnergy || playableRarity)) return "staple";
  return "standard";
}

function roundMxn(v: number): number {
  const step = v < 100 ? 5 : v < 1000 ? 10 : 50;
  return Math.max(step, Math.round(v / step) * step);
}

/** Estimated local Mexican player-market range in MXN for a card, or null without a reference price. */
export function mexicoMarketRangeMxn(
  usd: number | null | undefined,
  rates: Rates,
  card?: Partial<Pick<CardSummary, "rarity" | "category" | "setId" | "name">> | null,
): { low: number; high: number; profile: MxProfile; label: string } | null {
  if (usd == null || !(usd > 0)) return null;
  const profile = mxProfile(usd, card);
  const f = MX_PROFILES[profile];
  const base = usd * rates.MXN;
  const low = roundMxn(Math.max(f.minLow, base * f.lowFactor));
  let high = roundMxn(Math.max(f.minHigh, base * f.highFactor));
  if (high <= low) high = roundMxn(low * 1.2 + 5);
  return { low, high, profile, label: f.label };
}
