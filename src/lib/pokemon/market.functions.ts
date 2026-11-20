import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { mlQuery, summarizeListings, type MlRange } from "./mlmarket";
import { snippetQueries, summarizeSnippets } from "./mxsnippets";

const LANGS = ["EN", "JP", "ES", "FR", "DE", "IT", "PT", "KO", "ZH"] as const;

export interface MexicoMarket {
  /** Real MXN range, or null when no listing / indexed price was found (the UI then shows the local estimate). */
  range: MlRange | null;
  /** Where `range` comes from: Mercado Libre's listing API, or prices read from indexed search snippets. */
  source: "mercadolibre" | "snippets" | null;
  status: "ok" | "blocked" | "error";
}

/**
 * Mexico secondary market for one card: Mercado Libre MX listings first; otherwise MXN prices written in
 * public search snippets of Facebook Marketplace and Mercado Libre pages. All requests run in parallel.
 */
export const getMexicoMarketFn = createServerFn({ method: "GET" })
  .validator((input: { name: string; number: string; setTotal: number | null; lang: (typeof LANGS)[number] }) =>
    z
      .object({
        name: z.string().trim().min(1).max(80),
        number: z.string().trim().max(20),
        setTotal: z.number().int().positive().max(2000).nullable(),
        lang: z.enum(LANGS),
      })
      .parse(input),
  )
  .handler(async ({ data }): Promise<MexicoMarket> => {
    const [{ fetchMlListings }, { searchSnippets }] = await Promise.all([import("./mlmarket.server"), import("./mxsnippets.server")]);
    const [ml, ...snips] = await Promise.all([
      fetchMlListings(mlQuery(data, data.lang)),
      ...snippetQueries(data).map((s) => searchSnippets(s.q)),
    ]);
    const mlRange = ml.status === "ok" ? summarizeListings(ml.listings, data.name) : null;
    if (mlRange) return { range: mlRange, source: "mercadolibre", status: "ok" };
    const snippetRange = summarizeSnippets(
      snips.flatMap((s) => s.snippets),
      data,
    );
    if (snippetRange) return { range: snippetRange, source: "snippets", status: "ok" };
    const anyOk = ml.status === "ok" || snips.some((s) => s.status === "ok");
    return { range: null, source: null, status: anyOk ? "ok" : snips.every((s) => s.status === "blocked") ? "blocked" : "error" };
  });
