import { NoObjectGeneratedError, Output, streamText } from "ai";
import { z } from "zod";
import { createLovableAiGatewayProvider } from "@/lib/ai/gateway.server";
import { normalizeLang } from "./labels";
import type { CardSummary, LangCode } from "./types";
import { fetchCard, listCards } from "./tcgdex.server";

const detectionSchema = z.object({
  is_pokemon_card: z.boolean().catch(true),
  name_en: z.string().catch(""),
  name_printed: z.string().nullish().transform((v) => v ?? ""),
  number: z.union([z.string(), z.number()]).nullish().transform((v) => (v == null ? null : String(v))),
  set_total: z.union([z.string(), z.number()]).nullish().transform((v) => (v == null ? null : String(v))),
  set_name: z.string().nullish().transform((v) => v ?? null),
  set_code: z.string().nullish().transform((v) => v ?? null),
  language: z.string().nullish().transform((v) => v ?? "EN"),
  rarity: z.string().nullish().transform((v) => v ?? null),
  foil: z.string().nullish().transform((v) => v ?? null),
  hp: z.union([z.number(), z.string()]).nullish().transform((v) => (v == null || v === "" ? null : Number(v) || null)),
  illustrator: z.string().nullish().transform((v) => v ?? null),
  confidence: z.number().nullish().transform((v) => v ?? 0.6),
});

export type Detection = z.infer<typeof detectionSchema>;

const SYSTEM = `Eres un experto en el Juego de Cartas Coleccionables Pokémon (Pokémon TCG).
Analiza la foto de UNA carta y extrae sus datos impresos con precisión.
Reglas:
- name_en: nombre oficial en inglés de la carta tal como aparece en las ediciones en inglés (incluye sufijos como "ex", "V", "VMAX", "VSTAR", "GX"). Si la carta está en otro idioma, tradúcelo al nombre oficial en inglés.
- name_printed: el nombre exactamente como está impreso.
- number: solo el número de colección a la izquierda de la barra (ej. "199" de "199/165", o "TG05", "SWSH050"). null si no se ve.
- set_total: el número a la derecha de la barra (ej. "165"). null si no existe.
- set_code: código de expansión impreso (ej. "MEW", "SV2a", "PAL") si es visible.
- language: idioma impreso de la carta como código: EN, JA, ES, FR, DE, IT, PT, KO o ZH.
- rarity: rareza en inglés (Common, Uncommon, Rare, Double Rare, Ultra Rare, Illustration Rare, Special Illustration Rare, Hyper Rare, Secret Rare...).
- foil: tipo de acabado (Holo, Reverse Holo, Full Art, Textured, Gold, Non-holo).
- illustrator: nombre del ilustrador ("Illus. ...") si es visible.
- confidence: de 0 a 1 qué tan seguro estás de la identificación.
- Si la imagen no es una carta Pokémon, is_pokemon_card=false y deja los textos vacíos.`;

export async function detectCard(imageDataUrl: string): Promise<Detection> {
  const m = imageDataUrl.match(/^data:(image\/[a-z+]+);base64,(.+)$/);
  if (!m) throw new Error("INVALID_IMAGE");
  const [, mediaType, base64] = m as unknown as [string, string, string];
  const apiKey = process.env["LOVABLE_API_KEY"];
  if (!apiKey) throw new Error("AI_NOT_CONFIGURED");
  const provider = createLovableAiGatewayProvider(apiKey, undefined, { baseURL: "https://ai.gateway.lovable.dev/v1" });
  const result = streamText({
    model: provider("google/gemini-2.5-flash"),
    system: SYSTEM,
    maxRetries: 0,
    output: Output.object({ schema: detectionSchema }),
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: "Identifica esta carta Pokémon y devuelve los datos solicitados." },
          { type: "file", mediaType, data: { type: "data", data: base64 } },
        ],
      },
    ],
  });
  try {
    return await result.output;
  } catch (error) {
    if (NoObjectGeneratedError.isInstance(error) && error.text) {
      const match = error.text.match(/\{[\s\S]*\}/);
      if (match) {
        const parsed = detectionSchema.safeParse(JSON.parse(match[0]));
        if (parsed.success) return parsed.data;
      }
    }
    throw error;
  }
}

const normNum = (s: string | null | undefined) => (s ?? "").trim().toUpperCase().replace(/^0+(?=\w)/, "");

function score(card: CardSummary, d: Detection): number {
  let s = 0;
  if (d.number && normNum(card.number) === normNum(d.number)) s += 5;
  if (d.set_total && card.setTotal && Number(d.set_total) === card.setTotal) s += 3;
  if (d.illustrator && card.illustrator && card.illustrator.toLowerCase() === d.illustrator.toLowerCase()) s += 2;
  if (d.hp && card.hp === d.hp) s += 1;
  if (d.set_name && card.setName && card.setName.toLowerCase().includes(d.set_name.toLowerCase())) s += 2;
  if (d.rarity && card.rarity && card.rarity.toLowerCase() === d.rarity.toLowerCase()) s += 1;
  return s;
}

async function searchLocale(locale: "en" | "ja", name: string, d: Detection): Promise<CardSummary | null> {
  if (!name.trim()) return null;
  let list = await listCards(locale, { name: name.trim(), "pagination:itemsPerPage": "250" });
  if (!list.length && locale === "en") {
    const base = name.trim().split(/\s+/)[0];
    if (base && base !== name.trim()) list = await listCards(locale, { name: base, "pagination:itemsPerPage": "250" });
  }
  if (!list.length) return null;
  const byNumber = d.number ? list.filter((c) => normNum(c.localId) === normNum(d.number)) : [];
  const candidates = (byNumber.length ? byNumber : list).slice(0, byNumber.length ? 8 : 6);
  const full = (await Promise.all(candidates.map((c) => fetchCard(c.id, locale).catch(() => null)))).filter(
    (c): c is CardSummary => !!c,
  );
  if (!full.length) return null;
  full.sort((a, b) => score(b, d) - score(a, d));
  return full[0] ?? null;
}

export async function matchCard(d: Detection): Promise<{ card: CardSummary | null; language: LangCode }> {
  const language = normalizeLang(d.language);
  let card: CardSummary | null = null;
  if (language === "JP") {
    card = await searchLocale("ja", d.name_printed, d).catch(() => null);
    if (!card) card = await searchLocale("en", d.name_en, d).catch(() => null);
  } else {
    card = await searchLocale("en", d.name_en, d).catch(() => null);
  }
  return { card, language };
}
