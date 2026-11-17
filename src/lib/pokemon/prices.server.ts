import type { CardSummary, PriceComparison, PriceRow } from "./types";
import { fetchCard, fetchRawCard, findCounterpart, normalizeCard } from "./tcgdex.server";

const settled = <T>(r: PromiseSettledResult<T>): T | null => (r.status === "fulfilled" ? r.value : null);

/** Builds the EN / ES / JP price rows for a card, fetching every independent piece in parallel. */
export async function buildComparison(card: CardSummary): Promise<PriceComparison> {
  let en: CardSummary | null = null;
  let ja: CardSummary | null = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let esRaw: any = null;

  if (card.locale === "en") {
    en = card;
    // Spanish print shares the English id; the Japanese print is a separate search. Run both at once.
    const [esR, jaR] = await Promise.allSettled([fetchRawCard(card.id, "es"), findCounterpart(card, "ja")]);
    esRaw = settled(esR);
    ja = settled(jaR);
  } else {
    ja = card;
    en = await findCounterpart(card, "en").catch(() => null);
    esRaw = en ? await fetchRawCard(en.id, "es").catch(() => null) : null;
  }
  const es = esRaw ? normalizeCard(esRaw, "en") : null;

  const rows: PriceRow[] = [
    { lang: "EN", source: "TCGplayer", amount: en?.priceUsd ?? null, unit: "USD", localName: en?.name ?? null, cardId: en?.id ?? null },
    { lang: "ES", source: "Cardmarket", amount: es?.priceEur ?? en?.priceEur ?? null, unit: "EUR", localName: es?.name ?? null, cardId: en?.id ?? null },
    { lang: "JP", source: "Cardmarket", amount: ja?.priceEur ?? null, unit: "EUR", localName: ja?.name ?? null, cardId: ja?.id ?? null },
  ];
  return { rows };
}

export async function comparisonById(id: string, locale: "en" | "ja"): Promise<PriceComparison> {
  const card = await fetchCard(id, locale);
  return card ? buildComparison(card) : { rows: [] };
}
