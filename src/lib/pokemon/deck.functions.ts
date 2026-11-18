import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { DeckInputCard, DeckReport } from "./deck.server";

const cardSchema = z.object({
  id: z.string().min(1).max(60),
  locale: z.enum(["en", "ja"]),
  count: z.number().int().min(1).max(99),
  name: z.string().max(120),
  category: z.string().max(30).nullable(),
  types: z.array(z.string().max(30)).max(4),
  hp: z.number().nullable(),
  setName: z.string().max(120),
  number: z.string().max(30),
  image: z.string().max(300).nullable(),
});

const inputSchema = z.object({ cards: z.array(cardSchema).min(1).max(150), focus: z.array(z.string().max(60)).max(60).optional() });

export const recommendDeckFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: { cards: DeckInputCard[]; focus?: string[] }) => inputSchema.parse(input))
  .handler(async ({ data }): Promise<{ report: DeckReport | null; error: string | null }> => {
    const { recommendDeck } = await import("./deck.server");
    const { geminiErrorMessage } = await import("@/lib/ai/gemini.server");
    try {
      return { report: await recommendDeck(data.cards, data.focus), error: null };
    } catch (err) {
      console.error("deck recommend failed", err);
      return { report: null, error: geminiErrorMessage(err, "No pudimos generar la recomendación. Inténtalo de nuevo.") };
    }
  });
