// Stamped / special editions of a card (Play! Pokémon league, Prize Pack, Pre-release, Pokémon Center, Staff, Worlds).
// `CardSummary.stamp` is the stamp on the user's own copy (read by Gemini when scanning); `stampVariants` are the
// stamped editions TCGdex knows exist for that print (from `variants_detailed[].stamp`).

export type StampKind = "league" | "prize-pack" | "prerelease" | "pokemon-center" | "staff" | "worlds" | "other";

export const STAMP_KINDS: StampKind[] = ["league", "prize-pack", "prerelease", "pokemon-center", "staff", "worlds", "other"];

export const STAMP_INFO: Record<StampKind, { label: string; detail: string }> = {
  league: { label: "Sello de Liga", detail: "Play! Pokémon" },
  "prize-pack": { label: "Prize Pack", detail: "Play! Pokémon" },
  prerelease: { label: "Pre-release", detail: "Presentación" },
  "pokemon-center": { label: "Pokémon Center", detail: "Exclusiva de tienda" },
  staff: { label: "Staff", detail: "Edición de jueces y staff" },
  worlds: { label: "World Championships", detail: "Campeonato Mundial" },
  other: { label: "Edición especial", detail: "Sello conmemorativo" },
};

/** Maps Gemini's answer or a TCGdex stamp code to our kinds; null when there is no stamp. */
export function toStampKind(raw: string | null | undefined): StampKind | null {
  const v = (raw ?? "").trim().toLowerCase();
  if (!v || /^(none|null|no|ninguno|sin sello|n\/a)$/.test(v)) return null;
  if (/staff/.test(v)) return "staff";
  if (/world|worlds|campeonato|championship|top-|finalist/.test(v)) return "worlds";
  if (/prize.?pack/.test(v)) return "prize-pack";
  if (/pre.?release|prerelease|set-logo|build.?&?.?battle|presentaci/.test(v)) return "prerelease";
  if (/pok[eé]mon.?center/.test(v)) return "pokemon-center";
  if (/league|liga|play.?pok|player.?rewards|regional|international/.test(v)) return "league";
  return "other";
}

/** Stamped editions TCGdex lists for a card (deduped, in display order). A Staff stamp also counts as its own kind. */
export function stampVariantsFrom(variants: unknown): StampKind[] {
  if (!Array.isArray(variants)) return [];
  const found = new Set<StampKind>();
  for (const v of variants) {
    const stamps = (v as { stamp?: unknown })?.stamp;
    if (!Array.isArray(stamps)) continue;
    for (const code of stamps) {
      const kind = toStampKind(String(code));
      if (kind) found.add(kind);
    }
  }
  return STAMP_KINDS.filter((k) => found.has(k));
}

/** What the stamp means for the price shown (which is always the standard print's market price). */
export function stampValueNote(kind: StampKind): string {
  switch (kind) {
    case "league":
    case "prize-pack":
      return "Los sellos de Liga y Prize Pack se reparten en torneos de Play! Pokémon; casi siempre valen cerca de la versión normal, salvo cartas muy jugadas o promos escasas.";
    case "prerelease":
      return "Las promos de Pre-release solo se consiguen en presentaciones; suelen cotizarse algo por encima de la versión normal.";
    case "pokemon-center":
      return "El sello de Pokémon Center es una edición limitada de tienda; suele valer más que la versión normal.";
    case "staff":
      return "Las cartas Staff se entregan solo a jueces y organizadores; son escasas y suelen valer bastante más que la versión normal.";
    case "worlds":
      return "Las cartas de World Championships son ediciones de colección muy limitadas; su precio depende de ventas reales, no de la versión normal.";
    default:
      return "Las ediciones con sello pueden valer distinto a la versión normal.";
  }
}

/** Filter value for "Sellos / Ediciones especiales": all cards, any stamp, or one stamp kind. */
export type StampFilter = "all" | "any" | StampKind;

export function matchesStamp(stamps: readonly (StampKind | null | undefined)[], filter: StampFilter): boolean {
  if (filter === "all") return true;
  const present = stamps.filter((s): s is StampKind => !!s);
  return filter === "any" ? present.length > 0 : present.includes(filter);
}
