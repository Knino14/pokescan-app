import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { ArtistFeature, CardSummary, HomeFeed, PriceComparison, Rates, SetDetail, SetSummary } from "./types";
import { FALLBACK_RATES } from "./pricing";
import { fetchCard, fetchLatestSets, fetchRawCard, fetchSetDetail, findReferenceArt, listCards, normalizeCard } from "./tcgdex.server";

const TRENDING_IDS = [
  "swsh7-215",
  "sv08.5-161",
  "swsh7-218",
  "base1-4",
  "swsh11-186",
  "sv03.5-199",
  "sv04.5-234",
  "sv08-238",
  "sv06-214",
  "sv03.5-173",
];

const ARTISTS: { name: string; query: string; coverId: string }[] = [
  { name: "Mitsuhiro Arita", query: "Mitsuhiro Arita", coverId: "base1-4" },
  { name: "Akira Egawa", query: "Akira Egawa", coverId: "sv04.5-234" },
  { name: "Shinji Kanda", query: "Shinji Kanda", coverId: "swsh11-186" },
  { name: "Yashiro Nanaco", query: "YASHIRO Nanaco", coverId: "sv08.5-161" },
  { name: "miki kudo", query: "miki kudo", coverId: "sv03.5-199" },
  { name: "GIDORA", query: "GIDORA", coverId: "sv08-238" },
];

const localeSchema = z.enum(["en", "ja"]);

/** Server-only cache read: cards_cache has no client grants, so it is read with the server client. */
async function readCache(id: string, locale: string): Promise<CardSummary | null> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin.from("cards_cache").select("data").eq("id", id).eq("locale", locale).maybeSingle();
    return (data?.data as unknown as CardSummary) ?? null;
  } catch {
    return null;
  }
}

export const getHomeFeed = createServerFn({ method: "GET" }).handler(async (): Promise<HomeFeed> => {
  const [sets, trending, covers] = await Promise.all([
    fetchLatestSets(10).catch((): SetSummary[] => []),
    Promise.all(TRENDING_IDS.map((id) => fetchCard(id, "en").catch(() => null))),
    Promise.all(ARTISTS.map((a) => fetchCard(a.coverId, "en").catch(() => null))),
  ]);
  const artists: ArtistFeature[] = ARTISTS.map((a, i) => ({ name: a.name, query: a.query, cover: covers[i] ?? null }));
  return {
    sets,
    trending: trending.filter((c): c is CardSummary => !!c),
    artists,
  };
});

export const getCard = createServerFn({ method: "GET" })
  .validator((input: { id: string; locale: "en" | "ja" }) =>
    z.object({ id: z.string().min(1).max(60), locale: localeSchema }).parse(input),
  )
  .handler(async ({ data }): Promise<CardSummary | null> => {
    try {
      const card = await fetchCard(data.id, data.locale);
      if (card) return card;
    } catch {
      // fall through to cache
    }
    return readCache(data.id, data.locale);
  });

/** When a Japanese print's own image fails to load in the browser: the exact same card's English art, or null. */
export const getReferenceArt = createServerFn({ method: "GET" })
  .validator((input: { id: string; locale: "en" | "ja" }) =>
    z.object({ id: z.string().min(1).max(60), locale: localeSchema }).parse(input),
  )
  .handler(async ({ data }): Promise<string | null> => {
    if (data.locale !== "ja") return null;
    try {
      const raw = await fetchRawCard(data.id, "ja");
      return raw ? await findReferenceArt(normalizeCard(raw, "ja")) : null;
    } catch {
      return null;
    }
  });

export const getCardsByIds = createServerFn({ method: "GET" })
  .validator((input: { ids: string[] }) =>
    z.object({ ids: z.array(z.string().min(1).max(60)).max(20) }).parse(input),
  )
  .handler(async ({ data }): Promise<CardSummary[]> => {
    const cards = await Promise.all(data.ids.map((id) => fetchCard(id, "en").catch(() => null)));
    return cards.filter((c): c is CardSummary => !!c);
  });

export const getSetDetail = createServerFn({ method: "GET" })
  .validator((input: { id: string }) => z.object({ id: z.string().trim().min(1).max(40) }).parse(input))
  .handler(async ({ data }): Promise<SetDetail | null> => fetchSetDetail(data.id));

export const getArtistCards = createServerFn({ method: "GET" })
  .validator((input: { name: string }) => z.object({ name: z.string().trim().min(2).max(60) }).parse(input))
  .handler(async ({ data }) => {
    try {
      const list = await listCards("en", { illustrator: data.name, "pagination:itemsPerPage": "120" });
      return {
        cards: list
          .filter((c) => c.image)
          .reverse()
          .map((c) => ({ id: c.id, name: c.name, number: c.localId, image: c.image ?? null })),
        error: null as string | null,
      };
    } catch {
      return { cards: [], error: "No pudimos cargar las cartas del ilustrador." };
    }
  });

export type { CatalogHit as QuickSearchHit } from "./types";

/** Inicio quick search: any card by name and/or collector number ("charizard 199/165", "TG05"). */
export const searchCardsFn = createServerFn({ method: "GET" })
  .validator((input: { q: string }) => z.object({ q: z.string().trim().min(1).max(60) }).parse(input))
  .handler(async ({ data }) => {
    const { searchCatalog } = await import("./search.server");
    try {
      const { hits, total } = await searchCatalog(data.q, 24);
      return { hits, total, error: null as string | null };
    } catch {
      return { hits: [], total: 0, error: "No pudimos buscar en el catálogo. Inténtalo de nuevo." as string | null };
    }
  });

/** Full-screen results: every card matching the search (up to 400), newest sets first. */
export const searchAllCardsFn = createServerFn({ method: "GET" })
  .validator((input: { q: string }) => z.object({ q: z.string().trim().min(1).max(60) }).parse(input))
  .handler(async ({ data }) => {
    const { searchCatalog } = await import("./search.server");
    try {
      const { hits, total } = await searchCatalog(data.q, null);
      return { hits, total, error: null as string | null };
    } catch {
      return { hits: [], total: 0, error: "No pudimos buscar en el catálogo. Inténtalo de nuevo." as string | null };
    }
  });

export const getPriceComparison = createServerFn({ method: "GET" })
  .validator((input: { id: string; locale: "en" | "ja" }) =>
    z.object({ id: z.string().min(1).max(60), locale: localeSchema }).parse(input),
  )
  .handler(async ({ data }): Promise<PriceComparison> => {
    try {
      const { comparisonById } = await import("./prices.server");
      return await comparisonById(data.id, data.locale);
    } catch {
      return { rows: [] };
    }
  });

export const getRates = createServerFn({ method: "GET" }).handler(async (): Promise<{ rates: Rates; live: boolean; updated: string | null }> => {
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/USD", { signal: AbortSignal.timeout(6000) });
    if (!res.ok) throw new Error(String(res.status));
    const json = (await res.json()) as { rates?: Record<string, number>; time_last_update_utc?: string };
    const r = (json.rates ?? {}) as Partial<Record<"MXN" | "EUR" | "JPY", number>>;
    if (!r.MXN || !r.EUR || !r.JPY) throw new Error("missing rates");
    return { rates: { USD: 1, MXN: r.MXN, EUR: r.EUR, JPY: r.JPY }, live: true, updated: json.time_last_update_utc ?? null };
  } catch (err) {
    console.error("rates fetch failed", err);
    return { rates: FALLBACK_RATES, live: false, updated: null };
  }
});
