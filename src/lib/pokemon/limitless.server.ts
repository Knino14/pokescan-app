// Server-only access to limitlesstcg.com (current Standard meta + real tournament decklists) and the mapping of
// Limitless set codes (TWM, MEG…) to TCGdex prints. Small in-memory caches keep repeat searches fast per instance.
import {
  parseArchetypeResults,
  parseDecklist,
  parseMetaTable,
  parsePlayerResults,
  parsePlayerSearch,
  type ListRef,
  type LimitlessList,
  type MetaArchetype,
} from "./limitless";
import { tcgdex } from "./tcgdex.server";

const SITE = "https://limitlesstcg.com";
const HOUR = 3_600_000;
const pageCache = new Map<string, { at: number; html: Promise<string | null> }>();

async function page(path: string, ttl: number): Promise<string | null> {
  const hit = pageCache.get(path);
  if (hit && Date.now() - hit.at < ttl) return hit.html;
  const html = (async () => {
    try {
      const res = await fetch(`${SITE}${path}`, {
        signal: AbortSignal.timeout(8_000),
        headers: {
          "user-agent": "Mozilla/5.0 (compatible; PokeScanTCG/1.0; +https://pokescan-app.lovable.app)",
          accept: "text/html",
          "accept-language": "en",
        },
      });
      if (!res.ok) {
        console.error(`Limitless ${path} → ${res.status}`);
        return null;
      }
      return await res.text();
    } catch (err) {
      console.error(`Limitless ${path} failed`, (err as Error)?.name);
      return null;
    }
  })();
  pageCache.set(path, { at: Date.now(), html });
  if (pageCache.size > 300) pageCache.delete(pageCache.keys().next().value!);
  const out = await html;
  if (out === null) pageCache.delete(path);
  return out;
}

/** Current Standard meta (past 3 months), most played first. */
export async function standardMeta(): Promise<MetaArchetype[]> {
  const html = await page("/decks?format=standard&time=3months&show=50", 3 * HOUR);
  return html ? parseMetaTable(html) : [];
}

/** Newest Standard results of one archetype that come with a decklist. */
export async function archetypeLists(id: string): Promise<ListRef[]> {
  const html = await page(`/decks/${encodeURIComponent(id)}?format=standard&time=3months`, HOUR);
  return html ? parseArchetypeResults(html) : [];
}

/** A player's newest results with lists; null when no player matches the name. */
export async function playerLists(name: string): Promise<{ player: string; lists: ListRef[] } | null> {
  const search = await page(`/players?q=${encodeURIComponent(name.trim())}`, HOUR);
  const found = search ? parsePlayerSearch(search) : [];
  const want = name.trim().toLowerCase();
  const best = found.find((p) => p.name.toLowerCase() === want) ?? found[0];
  if (!best) return null;
  const html = await page(`/players/${best.id}`, HOUR);
  const lists = html ? parsePlayerResults(html).map((l) => ({ ...l, player: best.name })) : [];
  return { player: best.name, lists };
}

export async function decklist(listId: string): Promise<LimitlessList | null> {
  const html = await page(`/decks/list/${encodeURIComponent(listId)}`, 24 * HOUR);
  return html ? parseDecklist(html) : null;
}

export const listUrl = (listId: string) => `${SITE}/decks/list/${listId}`;

// ---- Limitless set code → TCGdex print ----

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = any;
interface SetMap {
  setId: string;
  /** Collector number without leading zeros → TCGdex card id. */
  cards: Map<string, string>;
}
let codeMap: { at: number; map: Promise<Map<string, SetMap>> } | null = null;

const bareNumber = (n: string) => n.replace(/^0+(?=\d)/, "").toUpperCase();

/** Every Standard-era set (Scarlet & Violet + Mega Evolution series) keyed by its official abbreviation. */
async function setCodes(): Promise<Map<string, SetMap>> {
  if (codeMap && Date.now() - codeMap.at < 12 * HOUR) return codeMap.map;
  const map = (async () => {
    const series = await Promise.all(["sv", "me"].map((s) => tcgdex<Raw>(`en/series/${s}`).catch(() => null)));
    const ids: string[] = series.flatMap((s) => (s?.sets ?? []).map((x: Raw) => String(x.id)));
    const sets = await Promise.all(ids.map((id) => tcgdex<Raw>(`en/sets/${id}`).catch(() => null)));
    const out = new Map<string, SetMap>();
    // Two sets can share a code (30th Celebration and its 30-card Classic Collection are both "30C"): the bigger set wins.
    sets.sort((a, b) => (b?.cards?.length ?? 0) - (a?.cards?.length ?? 0));
    for (const set of sets) {
      const code = set?.abbreviation?.official;
      if (!code || out.has(String(code).toUpperCase())) continue;
      const cards = new Map<string, string>();
      for (const c of set.cards ?? []) cards.set(bareNumber(String(c.localId)), String(c.id));
      out.set(String(code).toUpperCase(), { setId: String(set.id), cards });
    }
    return out;
  })();
  codeMap = { at: Date.now(), map };
  const done = await map;
  if (done.size === 0) codeMap = null;
  return done;
}

/** TCGdex card id of the exact Limitless print (set code + collector number), or null. */
export async function tcgdexIdFor(setCode: string, number: string): Promise<string | null> {
  const sets = await setCodes().catch(() => new Map<string, SetMap>());
  return sets.get(setCode.toUpperCase())?.cards.get(bareNumber(number)) ?? null;
}

/** Limitless CDN images come in XS/SM/LG; SM is sharp enough for thumbnails. */
export const limitlessImage = (url: string | null) => (url ? url.replace(/_XS\.png$/i, "_SM.png") : null);
