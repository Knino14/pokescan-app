import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { DeckSearchResult } from "./deck-search.server";

const inputSchema = z.object({ query: z.string().trim().min(2).max(120) });

/** "Buscar mazo" (Colecciones → Mazos): signed-in only, since it spends Gemini quota. */
export const searchDecksFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: { query: string }) => inputSchema.parse(input))
  .handler(async ({ data }): Promise<DeckSearchResult & { error: string | null }> => {
    const { searchMetaDecks, DeckSearchError } = await import("./deck-search.server");
    try {
      return { ...(await searchMetaDecks(data.query)), error: null };
    } catch (err) {
      console.error("deck search failed", err);
      return {
        decks: [],
        note: null,
        error: err instanceof DeckSearchError ? err.message : "No pudimos buscar mazos en este momento. Inténtalo de nuevo.",
      };
    }
  });
