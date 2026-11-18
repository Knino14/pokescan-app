import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { mlQuery, summarizeListings, type MlRange } from "./mlmarket";

const LANGS = ["EN", "JP", "ES", "FR", "DE", "IT", "PT", "KO", "ZH"] as const;

/** Real active MXN listings on Mercado Libre MX for one card; `range` is null when none were found or ML refused. */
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
  .handler(async ({ data }): Promise<{ range: MlRange | null; status: "ok" | "blocked" | "error" }> => {
    const { fetchMlListings } = await import("./mlmarket.server");
    const { listings, status } = await fetchMlListings(mlQuery(data, data.lang));
    return { range: status === "ok" ? summarizeListings(listings, data.name) : null, status };
  });
