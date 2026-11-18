// Which foil treatment a card gets in the 3D viewer, based on its printed rarity / finish.
export type HoloTier = "none" | "holo" | "premium";

const PREMIUM_RARITY =
  /ultra|illustration|secret|hyper|double|full art|special|shiny|amazing|radiant|rainbow|gold|crown|vmax|vstar|\bv\b|\bgx\b|\bex\b|ace spec|mega/i;
const PREMIUM_NAME = /(\s|-)(ex|EX|GX|V|VMAX|VSTAR|V-UNION)$/;
const PREMIUM_FOIL = /full art|textured|gold|rainbow|etched/i;

export function holoTier(rarity: string | null | undefined, name = "", foil?: string | null): HoloTier {
  const f = (foil ?? "").trim();
  if (f) {
    if (/non[-\s]?holo/i.test(f)) return "none";
    if (PREMIUM_FOIL.test(f)) return "premium";
  }
  const r = (rarity ?? "").trim().toLowerCase();
  if (PREMIUM_RARITY.test(r) || PREMIUM_NAME.test(name.trim())) return "premium";
  if (f && /holo/i.test(f)) return "holo";
  if (!r || r === "none" || r === "common" || r === "uncommon") return "none";
  if (/holo|rare|promo/.test(r)) return "holo";
  return "none";
}
