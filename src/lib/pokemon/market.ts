// One-tap search links pre-filled with the card name, collector number and printed language.
import type { CardSummary, LangCode } from "./types";

type LinkCard = Pick<CardSummary, "name" | "number" | "setTotal">;

const LANG_ES: Partial<Record<LangCode, string>> = { EN: "ingles", JP: "japones", ES: "español" };
const LANG_EN: Partial<Record<LangCode, string>> = { EN: "english", JP: "japanese", ES: "spanish" };

function number(card: Pick<CardSummary, "number" | "setTotal">): string {
  return card.setTotal ? `${card.number}/${card.setTotal}` : card.number;
}

const join = (parts: string[]) => parts.join(" ").replace(/\s+/g, " ").trim();

export function mercadoLibreUrl(card: LinkCard, lang: LangCode): string {
  const q = join(["pokemon", card.name, number(card), LANG_ES[lang] ?? ""]);
  const slug = q
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9/]+/g, "-")
    .replace(/\//g, "-")
    .replace(/^-+|-+$/g, "");
  return `https://listado.mercadolibre.com.mx/${slug}`;
}

/** eBay completed + sold listings, i.e. what the card actually sold for. */
export function ebaySoldUrl(card: LinkCard, lang: LangCode): string {
  const q = join(["pokemon", card.name, number(card), LANG_EN[lang] ?? ""]);
  return `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(q)}&LH_Sold=1&LH_Complete=1`;
}

export function priceChartingUrl(card: LinkCard, lang: LangCode): string {
  const q = join(["pokemon", lang === "JP" ? "japanese" : "", card.name, number(card)]);
  return `https://www.pricecharting.com/search-products?q=${encodeURIComponent(q)}&type=prices`;
}

/** Facebook Marketplace search (opens the app on phones); local sellers list cards by name and number. */
export function facebookMarketplaceUrl(card: LinkCard, _lang: LangCode): string {
  const q = join(["pokemon", card.name, number(card)]);
  return `https://www.facebook.com/marketplace/search/?query=${encodeURIComponent(q)}`;
}
