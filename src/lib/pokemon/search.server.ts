import { listCards, tcgdex } from "./tcgdex.server";
import { normCollectorNumber, parseCardQuery } from "./search";
import type { CatalogHit } from "./types";


// Set names + release order (TCGdex lists sets oldest → newest), cached per server instance.
let setsCache: { at: number; map: Map<string, { name: string; order: number }> } | null = null;
export async function setIndex() {
  if (setsCache && Date.now() - setsCache.at < 6 * 60 * 60 * 1000) return setsCache.map;
  const list = (await tcgdex<{ id: string; name: string }[]>("en/sets").catch(() => null)) ?? [];
  const map = new Map(list.map((s, i) => [String(s.id), { name: String(s.name), order: i }]));
  if (map.size) setsCache = { at: Date.now(), map };
  return map;
}

const setOf = (id: string) => id.slice(0, id.lastIndexOf("-"));

/** Cards by name and/or collector number, newest sets first. `limit` null = every match (capped at `cap`). */
export async function searchCatalog(text: string, limit: number | null, cap = 400): Promise<{ hits: CatalogHit[]; total: number }> {
  const q = parseCardQuery(text);
  if (!q.name && !q.number) return { hits: [], total: 0 };
  const params: Record<string, string> = {};
  if (!q.name) params["pagination:itemsPerPage"] = "250";
  else if (limit != null) params["pagination:itemsPerPage"] = "120";
  if (q.name) params["name"] = q.name;
  if (q.typed) params["localId"] = /^\d+$/.test(q.typed) ? String(Number(q.typed)) : q.typed;
  if (q.total) params["set.cardCount.official"] = q.total;
  const [list0, sets] = await Promise.all([listCards("en", params), setIndex()]);
  let list = list0.filter((c) => c.image);
  if (q.number) list = list.filter((c) => normCollectorNumber(c.localId) === q.number);
  const order = (id: string) => sets.get(setOf(id))?.order ?? -1;
  list.sort((a, b) => order(b.id) - order(a.id) || a.localId.localeCompare(b.localId, undefined, { numeric: true }));
  const total = list.length;
  const hits = list.slice(0, limit ?? cap).map((c) => {
    const setId = setOf(c.id);
    return { id: c.id, name: c.name, number: c.localId, setId, setName: sets.get(setId)?.name ?? setId.toUpperCase(), image: c.image ?? null };
  });
  return { hits, total };
}
