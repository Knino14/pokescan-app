// One-tap search links for live listings on Mercado Libre México and eBay.
import type { CardSummary, LangCode } from "./types";

const LANG_ES: Partial<Record<LangCode, string>> = { EN: "ingles", JP: "japones", ES: "español" };
const LANG_EN: Partial<Record<LangCode, string>> = { EN: "english", JP: "japanese", ES: "spanish" };

function number(card: Pick<CardSummary, "number" | "setTotal">): string {
  return card.setTotal ? `${card.number}/${card.setTotal}` : card.number;
}

export function mercadoLibreUrl(card: Pick<CardSummary, "name" | "number" | "setTotal">, lang: LangCode): string {
  const q = ["pokemon", card.name, number(card), LANG_ES[lang] ?? ""].join(" ");
  const slug = q
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9/]+/g, "-")
    .replace(/\//g, "-")
    .replace(/^-+|-+$/g, "");
  return `https://listado.mercadolibre.com.mx/${slug}`;
}

export function ebayUrl(card: Pick<CardSummary, "name" | "number" | "setTotal">, lang: LangCode): string {
  const q = ["pokemon", card.name, number(card), LANG_EN[lang] ?? ""].join(" ").replace(/\s+/g, " ").trim();
  return `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(q)}`;
}
