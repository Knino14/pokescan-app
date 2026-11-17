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
