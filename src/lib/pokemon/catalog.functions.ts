import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { ArtistFeature, CardSummary, HomeFeed, PriceComparison, PriceRow, Rates, SetSummary } from "./types";
import { FALLBACK_RATES } from "./pricing";
import { fetchCard, fetchLatestSets, fetchRawCard, findCounterpart, listCards, normalizeCard } from "./tcgdex.server";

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

async function readCache(id: string, locale: string): Promise<CardSummary | null> {
  try {
    const url = process.env["SUPABASE_URL"];
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
    if (!url || !key) return null;
    const { createClient } = await import("@supabase/supabase-js");
    const sb = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
      global: {
        fetch: (input, init) => {
          const h = new Headers(init?.headers);
          if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization");
          h.set("apikey", key);
          return fetch(input, { ...init, headers: h });
        },
      },
    });
    const { data } = await sb.from("cards_cache").select("data").eq("id", id).eq("locale", locale).maybeSingle();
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

export const getCardsByIds = createServerFn({ method: "GET" })
  .validator((input: { ids: string[] }) =>
    z.object({ ids: z.array(z.string().min(1).max(60)).max(20) }).parse(input),
  )
  .handler(async ({ data }): Promise<CardSummary[]> => {
    const cards = await Promise.all(data.ids.map((id) => fetchCard(id, "en").catch(() => null)));
    return cards.filter((c): c is CardSummary => !!c);
  });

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

export const getPriceComparison = createServerFn({ method: "GET" })
  .validator((input: { id: string; locale: "en" | "ja" }) =>
    z.object({ id: z.string().min(1).max(60), locale: localeSchema }).parse(input),
  )
  .handler(async ({ data }): Promise<PriceComparison> => {
    try {
      let en: CardSummary | null = null;
      let ja: CardSummary | null = null;
      if (data.locale === "en") {
        en = await fetchCard(data.id, "en");
        ja = en ? await findCounterpart(en, "ja") : null;
      } else {
        ja = await fetchCard(data.id, "ja");
        en = ja ? await findCounterpart(ja, "en") : null;
      }
      const esRaw = en ? await fetchRawCard(en.id, "es").catch(() => null) : null;
      const es = esRaw ? normalizeCard(esRaw, "en") : null;

      const rows: PriceRow[] = [
        { lang: "EN", source: "TCGplayer", amount: en?.priceUsd ?? null, unit: "USD", localName: en?.name ?? null, cardId: en?.id ?? null },
        { lang: "ES", source: "Cardmarket", amount: es?.priceEur ?? en?.priceEur ?? null, unit: "EUR", localName: es?.name ?? null, cardId: en?.id ?? null },
        { lang: "JP", source: "Cardmarket", amount: ja?.priceEur ?? null, unit: "EUR", localName: ja?.name ?? null, cardId: ja?.id ?? null },
      ];
      return { rows };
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
