// Official Pokémon species names (Spanish + English) for "¿Quisiste decir…?", loaded once and kept in localStorage.
import { queryOptions } from "@tanstack/react-query";

const LS_KEY = "pkdx-species-v1";

async function loadSpeciesNames(): Promise<string[]> {
  try {
    const cached = localStorage.getItem(LS_KEY);
    if (cached) {
      const list = JSON.parse(cached) as unknown;
      if (Array.isArray(list) && list.length > 800) return list as string[];
    }
  } catch {
    /* ignore */
  }
  let names: string[] = [];
  try {
    // Spanish (7) and English (9) names in one request.
    const res = await fetch("https://graphql.pokeapi.co/v1beta2", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query: "{ pokemonspecies(order_by:{id:asc}){ pokemonspeciesnames(where:{language_id:{_in:[7,9]}}){ name } } }" }),
    });
    const json = (await res.json()) as { data?: { pokemonspecies?: { pokemonspeciesnames: { name: string }[] }[] } };
    names = (json.data?.pokemonspecies ?? []).flatMap((s) => s.pokemonspeciesnames.map((n) => n.name));
  } catch {
    /* fall back to REST below */
  }
  if (names.length < 800) {
    const res = await fetch("https://pokeapi.co/api/v2/pokemon-species?limit=1050");
    const json = (await res.json()) as { results?: { name: string }[] };
    names = (json.results ?? []).map((r) => r.name.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" "));
  }
  const unique = [...new Set(names.filter(Boolean))];
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(unique));
  } catch {
    /* ignore */
  }
  return unique;
}

export const speciesNamesQuery = () =>
  queryOptions({ queryKey: ["species-names"], queryFn: loadSpeciesNames, staleTime: Infinity, gcTime: Infinity, retry: 1 });
