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

export function formatMoney(amount: number, currency: Currency): string {
  const digits = currency === "JPY" ? 0 : 2;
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

/** Multipliers over the straight USD→MXN conversion seen at Mexican resellers (shipping/import markup). */
export const MX_MARKET = { lowFactor: 1.1, highFactor: 1.45, minLow: 5, minHigh: 15 } as const;

function roundMxn(v: number): number {
  const step = v < 100 ? 5 : v < 1000 ? 10 : 50;
  return Math.max(step, Math.round(v / step) * step);
}

/** Estimated local Mexican secondary-market price range in MXN, or null without a reference price. */
export function mexicoMarketRangeMxn(usd: number | null | undefined, rates: Rates): { low: number; high: number } | null {
  if (usd == null || !(usd > 0)) return null;
  const base = usd * rates.MXN;
  const low = roundMxn(Math.max(MX_MARKET.minLow, base * MX_MARKET.lowFactor));
  let high = roundMxn(Math.max(MX_MARKET.minHigh, base * MX_MARKET.highFactor));
  if (high <= low) high = roundMxn(low * 1.2 + 5);
  return { low, high };
}
