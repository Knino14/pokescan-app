import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { ScanResult } from "./types";

const inputSchema = z.object({
  image: z
    .string()
    .max(7_000_000)
    .regex(/^data:image\/(jpeg|png|webp);base64,/),
});

export const scanCard = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: { image: string }) => inputSchema.parse(input))
  .handler(async ({ data }): Promise<ScanResult> => {
    const { detectCard, matchCard } = await import("./scan.server");
    const empty: ScanResult["detected"] = { name: "", number: null, setName: null, rarity: null, foil: null };
    let detection;
    try {
      detection = await detectCard(data.image);
    } catch (err) {
      console.error("scan detect failed", err);
      const status = (err as { statusCode?: number })?.statusCode;
      const msg =
        status === 429
          ? "Demasiados escaneos seguidos o se agotó la cuota de Gemini. Espera unos segundos e inténtalo de nuevo."
          : status === 503 && (err as Error).message === "AI_NOT_CONFIGURED"
            ? "Falta configurar la clave de Gemini (GEMINI_API_KEY)."
            : status === 401 || status === 403
              ? "La clave de Gemini no es válida o no tiene permiso para usar el modelo."
              : status === 500 || status === 503
                ? "Gemini está saturado en este momento. Inténtalo de nuevo en unos segundos."
                : "No pudimos analizar la imagen. Intenta con mejor luz y la carta centrada.";
      return { card: null, language: "EN", confidence: 0, detected: empty, error: msg };
    }

    const detected = {
      name: detection.name_printed || detection.name_en,
      number: detection.number,
      setName: detection.set_name,
      rarity: detection.rarity,
      foil: detection.foil,
    };

    if (!detection.is_pokemon_card || !detection.name_en) {
      return { card: null, language: "EN", confidence: 0, detected, error: "No detectamos una carta Pokémon en la imagen." };
    }

    const { card, language } = await matchCard(detection);
    const confidence = Math.max(0, Math.min(1, detection.confidence));

    if (card) {
      try {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        await supabaseAdmin
          .from("cards_cache")
          .upsert({ id: card.id, locale: card.locale, data: card as never, updated_at: new Date().toISOString() });
      } catch (err) {
        console.error("cache write failed", err);
      }
    }

    return {
      card,
      language,
      confidence,
      detected,
      error: card ? null : `Detectamos “${detected.name}”, pero no encontramos la carta exacta en el catálogo.`,
    };
  });
