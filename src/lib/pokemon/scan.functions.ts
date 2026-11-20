import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { ScanResult } from "./types";
import { toStampKind } from "./stamps";

const inputSchema = z.object({
  image: z
    .string()
    .max(7_000_000)
    .regex(/^data:image\/(jpeg|png|webp);base64,/),
  /** false: return the match only; the scanner then loads prices itself as a visible progress step. */
  withPrices: z.boolean().optional(),
});

export const scanCard = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: { image: string; withPrices?: boolean }) => inputSchema.parse(input))
  .handler(async ({ data }): Promise<ScanResult> => {
    const { detectCard, matchCard } = await import("./scan.server");
    const { geminiErrorMessage } = await import("@/lib/ai/gemini.server");
    const empty: ScanResult["detected"] = { name: "", number: null, setName: null, rarity: null, foil: null, stamp: null };
    let detection;
    try {
      detection = await detectCard(data.image);
    } catch (err) {
      console.error("scan detect failed", err);
      const msg = geminiErrorMessage(err, "No pudimos analizar la imagen. Intenta con mejor luz y la carta centrada.");
      return { card: null, language: "EN", confidence: 0, detected: empty, error: msg };
    }

    const detected = {
      name: detection.name_printed || detection.name_en,
      number: detection.number,
      setName: detection.set_name,
      rarity: detection.rarity,
      foil: detection.foil,
      stamp: toStampKind(detection.stamp),
    };

    if (!detection.is_pokemon_card || !detection.name_en) {
      return { card: null, language: "EN", confidence: 0, detected, error: "No detectamos una carta Pokémon en la imagen." };
    }

    const { card, language } = await matchCard(detection);
    const confidence = Math.max(0, Math.min(1, detection.confidence));

    let comparison: ScanResult["comparison"] = null;
    if (card) {
      const { buildComparison } = await import("./prices.server");
      const withPrices = data.withPrices !== false;
      // Cache write and cross-language prices run in parallel.
      const [, comp] = await Promise.allSettled([
        (async () => {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { error } = await supabaseAdmin
            .from("cards_cache")
            .upsert({ id: card.id, locale: card.locale, data: card as never, updated_at: new Date().toISOString() });
          if (error) console.error("cache write failed", error.message);
        })(),
        withPrices ? buildComparison(card) : Promise.resolve(null),
      ]);
      comparison = comp.status === "fulfilled" ? comp.value : null;
    }

    return {
      // The stamp belongs to the user's copy, so it travels in the card snapshot saved to Historial / colecciones.
      card: card ? { ...card, stamp: detected.stamp } : null,
      language,
      confidence,
      detected,
      comparison,
      error: card ? null : `Detectamos “${detected.name}”, pero no encontramos la carta exacta en el catálogo.`,
    };
  });
