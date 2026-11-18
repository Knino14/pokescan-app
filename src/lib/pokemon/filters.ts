// Card picker filters (Colecciones → Nueva colección / Nuevo mazo).
import type { CardSummary } from "./types";

export const ENERGY_FILTERS: { value: string; label: string }[] = [
  { value: "Fire", label: "Fuego" },
  { value: "Water", label: "Agua" },
  { value: "Grass", label: "Planta" },
  { value: "Lightning", label: "Eléctrico" },
  { value: "Psychic", label: "Psíquico" },
  { value: "Fighting", label: "Lucha" },
  { value: "Darkness", label: "Siniestro" },
  { value: "Metal", label: "Metálico" },
  { value: "Dragon", label: "Dragón" },
  { value: "Colorless", label: "Incoloro" },
  { value: "Fairy", label: "Hada" },
];

export type Subtype = "basic" | "evolution" | "rulebox" | "trainer" | "energy";

export const SUBTYPE_FILTERS: { value: Subtype; label: string }[] = [
  { value: "basic", label: "Básico" },
  { value: "evolution", label: "Evolución" },
  { value: "rulebox", label: "ex / V / VMAX" },
  { value: "trainer", label: "Entrenador" },
  { value: "energy", label: "Energía" },
];

const RULE_BOX = /(\s|-)(ex|EX|GX|V|VMAX|VSTAR|V-UNION|BREAK)(\s|$)/;

/** Subtype of a card; null while a Pokémon's stage is still unknown (older saved snapshot). */
export function subtypeOf(card: Pick<CardSummary, "name" | "category" | "stage">): Subtype | null {
  if (card.category === "Trainer") return "trainer";
  if (card.category === "Energy") return "energy";
  if (RULE_BOX.test(card.name)) return "rulebox";
  if (card.stage == null) return null;
  return /^(basic|restored)$/i.test(card.stage) ? "basic" : "evolution";
}

export const REGIONS: { name: string; last: number }[] = [
  { name: "Kanto", last: 151 },
  { name: "Johto", last: 251 },
  { name: "Hoenn", last: 386 },
  { name: "Sinnoh", last: 493 },
  { name: "Teselia", last: 649 },
  { name: "Kalos", last: 721 },
  { name: "Alola", last: 809 },
  { name: "Galar", last: 905 },
  { name: "Paldea", last: 1025 },
];

/** Region where a National Pokédex number debuted. */
export function regionOfDex(dexId: number | null | undefined): string | null {
  if (!dexId || dexId < 1) return null;
  return REGIONS.find((r) => dexId <= r.last)?.name ?? null;
}
