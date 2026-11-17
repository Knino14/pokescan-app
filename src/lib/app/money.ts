import { useSettings } from "./settings";
import { cardValueUsd, convertUsd, formatMoney } from "@/lib/pokemon/pricing";
import type { CardSummary, Currency } from "@/lib/pokemon/types";

export function useMoney() {
  const { settings, rates } = useSettings();
  const fmtUsd = (usd: number | null | undefined, currency: Currency = settings.currency) =>
    usd == null ? "—" : formatMoney(convertUsd(usd, currency, rates), currency);
  const cardUsd = (card: Pick<CardSummary, "priceUsd" | "priceEur">) => cardValueUsd(card, settings.priceSource, rates);
  const fmtCard = (card: Pick<CardSummary, "priceUsd" | "priceEur">) => fmtUsd(cardUsd(card));
  return { fmtUsd, cardUsd, fmtCard, rates, currency: settings.currency, source: settings.priceSource };
}
