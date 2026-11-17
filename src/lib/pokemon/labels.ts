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
  uncommon: "Poco común",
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

export function cardImage(image: string | null | undefined, quality: "high" | "low" = "high"): string | null {
  return image ? `${image}/${quality}.webp` : null;
}
