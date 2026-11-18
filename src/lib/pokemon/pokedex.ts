// Official Pokédex data from the free PokéAPI (pokeapi.co), shown in Spanish in the card detail "Ficha Pokédex".

export interface PokedexEntry {
  id: number;
  name: string;
  region: string | null;
  category: string | null;
  heightM: number;
  weightKg: number;
  flavor: string | null;
}

interface Named {
  name: string;
}
interface PokeApiPokemon {
  id: number;
  height: number; // decimeters
  weight: number; // hectograms
}
interface PokeApiSpecies {
  id: number;
  names?: { name: string; language: Named }[];
  genera?: { genus: string; language: Named }[];
  flavor_text_entries?: { flavor_text: string; language: Named; version?: Named }[];
  generation?: Named;
}

/** Region where each generation debuted (Spanish names). */
const GENERATION_REGION: Record<string, string> = {
  "generation-i": "Kanto",
  "generation-ii": "Johto",
  "generation-iii": "Hoenn",
  "generation-iv": "Sinnoh",
  "generation-v": "Teselia",
  "generation-vi": "Kalos",
  "generation-vii": "Alola",
  "generation-viii": "Galar",
  "generation-ix": "Paldea",
};

export function regionFromGeneration(generation: string | null | undefined): string | null {
  return generation ? (GENERATION_REGION[generation] ?? null) : null;
}

/** PokéAPI flavor texts contain hard line breaks, form feeds and soft hyphens from the game text boxes. */
export function cleanFlavorText(text: string): string {
  return text
    .replace(/\u00ad\s*/g, "")
    .replace(/[\f\n\r\t\v]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function toPokedexEntry(pokemon: PokeApiPokemon, species: PokeApiSpecies): PokedexEntry {
  const es = <T extends { language: Named }>(list: T[] | undefined) => (list ?? []).filter((x) => x.language.name === "es");
  const flavors = es(species.flavor_text_entries);
  // The latest Spanish entry is the most recent game's text.
  const last = flavors[flavors.length - 1];
  const flavor = last ? cleanFlavorText(last.flavor_text) : null;
  return {
    id: species.id ?? pokemon.id,
    name: es(species.names)[0]?.name ?? "",
    region: regionFromGeneration(species.generation?.name),
    category: es(species.genera)[0]?.genus ?? null,
    heightM: Math.round(pokemon.height) / 10,
    weightKg: Math.round(pokemon.weight) / 10,
    flavor: flavor || null,
  };
}

const API = "https://pokeapi.co/api/v2";

export async function fetchPokedexEntry(dexId: number): Promise<PokedexEntry> {
  const [p, s] = await Promise.all([fetch(`${API}/pokemon/${dexId}`), fetch(`${API}/pokemon-species/${dexId}`)]);
  if (!p.ok || !s.ok) throw new Error(`PokéAPI ${p.status}/${s.status}`);
  return toPokedexEntry(await p.json(), await s.json());
}

/** Only Pokémon cards carry a National Pokédex number; Trainer and Energy cards get no Ficha. */
export function pokedexIdForCard(card: { dexId: number | null; category: string | null }): number | null {
  if (card.category && /trainer|energy|entrenador|energía|エネルギー|トレーナー/i.test(card.category)) return null;
  return card.dexId && card.dexId > 0 ? card.dexId : null;
}
