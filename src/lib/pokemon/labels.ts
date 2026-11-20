import type { LangCode } from "./types";

export const TYPE_LABELS: Record<string, string> = {
  Fire: "Fuego",
  Water: "Agua",
  Grass: "Planta",
  Lightning: "Rayo",
  Psychic: "Psíquico",
  Fighting: "Lucha",
  Darkness: "Oscuridad",
  Metal: "Metal",
  Dragon: "Dragón",
  Fairy: "Hada",
  Colorless: "Incolora",
};

/** Maps a TCG energy type to its design-token class suffix. */
export function typeToken(type: string | undefined | null): string {
  switch (type) {
    case "Fire": return "fire";
    case "Water": return "water";
    case "Grass": return "grass";
    case "Lightning": return "lightning";
    case "Psychic": return "psychic";
    case "Fighting": return "fighting";
    case "Darkness": return "darkness";
    case "Metal": return "metal";
    case "Dragon": return "dragon";
    case "Fairy": return "psychic";
    default: return "colorless";
  }
}

const RARITY_LABELS: Record<string, string> = {
  common: "Común",
  uncommon: "Infrecuente",
  rare: "Rara",
  "rare holo": "Rara holo",
  "holo rare": "Rara holo",
  "double rare": "Doble rara",
  "ultra rare": "Ultra rara",
  "illustration rare": "Rara ilustración",
  "special illustration rare": "Rara ilustración especial",
  "hyper rare": "Hiper rara",
  "secret rare": "Rara secreta",
  "shiny rare": "Rara variocolor",
  "shiny ultra rare": "Ultra rara variocolor",
  "ace spec rare": "AS TÁCTICO",
  promo: "Promo",
  "amazing rare": "Rara asombrosa",
  "radiant rare": "Rara radiante",
  "holo rare v": "Rara holo V",
  "holo rare vmax": "Rara holo VMAX",
  "holo rare vstar": "Rara holo ASTRO",
  "full art trainer": "Entrenador arte completo",
  "black white rare": "Rara blanco y negro",
  "mega hyper rare": "Mega hiper rara",
  none: "Sin rareza",
};

export function rarityLabel(rarity: string | null | undefined): string {
  if (!rarity) return "Sin rareza";
  return RARITY_LABELS[rarity.toLowerCase()] ?? rarity;
}

export type RarityTone = "plain" | "silver" | "gold";
export interface RarityMark {
  glyph: string;
  tone: RarityTone;
}

const SUFFIX_RULE_BOX = /(\s|-)(ex|EX|GX|V|VMAX|VSTAR|V-UNION)$/;

/**
 * Printed Pokémon TCG rarity symbol (Scarlet & Violet / Sword & Shield):
 * ● Common · ◆ Uncommon · ★ Rare/Holo · ☆☆ silver Double/Ultra Rare (ex, V…) ·
 * gold ★ Illustration Rare · gold ★★ Special Illustration / Secret Rare · gold ★★★ Hyper Rare.
 */
export function rarityMark(rarity: string | null | undefined, name = ""): RarityMark | null {
  const r = (rarity ?? "").trim().toLowerCase();
  if (!r || r === "none") return null;
  if (r === "common") return { glyph: "●", tone: "plain" };
  if (r === "uncommon") return { glyph: "◆", tone: "plain" };
  if (/hyper|crown|gold/.test(r)) return { glyph: "★★★", tone: "gold" };
  if (/special illustration|secret|shiny ultra/.test(r)) return { glyph: "★★", tone: "gold" };
  if (/illustration|shiny/.test(r)) return { glyph: "★", tone: "gold" };
  if (/double|ultra|full art|ace spec|radiant|amazing|lv\.x|prime|legend|break|\bv\b|vmax|vstar|\bgx\b|\bex\b/.test(r))
    return { glyph: "☆☆", tone: "silver" };
  if (SUFFIX_RULE_BOX.test(name.trim())) return { glyph: "☆☆", tone: "silver" };
  return { glyph: "★", tone: "plain" };
}

export const LANGUAGES: Record<LangCode, string> = {
  EN: "Inglés",
  JP: "Japonés",
  ES: "Español",
  FR: "Francés",
  DE: "Alemán",
  IT: "Italiano",
  PT: "Portugués",
  KO: "Coreano",
  ZH: "Chino",
};

export function normalizeLang(raw: string | null | undefined): LangCode {
  const v = (raw ?? "").trim().toUpperCase();
  if (v.startsWith("JA") || v.startsWith("JP") || v.includes("JAPAN")) return "JP";
  if (v.startsWith("ES") || v.includes("SPAN")) return "ES";
  if (v.startsWith("FR")) return "FR";
  if (v.startsWith("DE") || v.includes("GERM")) return "DE";
  if (v.startsWith("IT")) return "IT";
  if (v.startsWith("PT") || v.includes("PORT")) return "PT";
  if (v.startsWith("KO") || v.includes("KOR")) return "KO";
  if (v.startsWith("ZH") || v.includes("CHIN")) return "ZH";
  return "EN";
}

/** TCGdex asset base → sized URL. Data URLs (the user's own scan photo) are returned unchanged. */
export function cardImage(image: string | null | undefined, quality: "high" | "low" = "high"): string | null {
  if (!image) return null;
  // Scan photos and full image URLs from other sources (Limitless decklists) are already a finished file.
  if (image.startsWith("data:") || /\.(png|jpe?g|webp)$/i.test(image)) return image;
  return `${image}/${quality}.webp`;
}

/** Highest-resolution files TCGdex may have for this exact card, best first; empty when there is nothing above the standard image. */
export function hdCandidates(image: string | null | undefined): string[] {
  if (!image || image.startsWith("data:") || /\.(png|jpe?g|webp)$/i.test(image)) return [];
  return [`${image}/high.webp`, `${image}/high.png`, `${image}/high.jpg`];
}
