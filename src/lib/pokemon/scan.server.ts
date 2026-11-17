import { z } from "zod";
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

// Gemini REST response schema (OpenAPI subset). Mirrors detectionSchema.
const GEMINI_RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    is_pokemon_card: { type: "BOOLEAN" },
    name_en: { type: "STRING" },
    name_printed: { type: "STRING", nullable: true },
    number: { type: "STRING", nullable: true },
    set_total: { type: "STRING", nullable: true },
    set_name: { type: "STRING", nullable: true },
    set_code: { type: "STRING", nullable: true },
    language: { type: "STRING" },
    rarity: { type: "STRING", nullable: true },
    foil: { type: "STRING", nullable: true },
    hp: { type: "INTEGER", nullable: true },
    illustrator: { type: "STRING", nullable: true },
    confidence: { type: "NUMBER" },
  },
  required: ["is_pokemon_card", "name_en", "language", "confidence"],
} as const;

// gemini-2.5-flash is closed to new Google accounts (404). Try these in order;
// later models are fallbacks for when one is overloaded (500/503), missing (404) or slow.
const GEMINI_MODELS = ["gemini-3.5-flash", "gemini-3.8-flash", "gemini-3.7-flash"] as const;
const GEMINI_TIMEOUT_MS = 30_000;
const geminiEndpoint = (model: string) =>
  `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

class GeminiError extends Error {
  constructor(
    message: string,
    public statusCode: number,
  ) {
    super(message);
  }
}

function parseDetection(text: string): Detection {
  const tryParse = (raw: string) => {
    try {
      const parsed = detectionSchema.safeParse(JSON.parse(raw));
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  };
  const direct = tryParse(text);
  if (direct) return direct;
  const match = text.match(/\{[\s\S]*\}/);
  const fallback = match ? tryParse(match[0]) : null;
  if (fallback) return fallback;
  throw new GeminiError("INVALID_AI_RESPONSE", 502);
}

export async function detectCard(imageDataUrl: string): Promise<Detection> {
  const m = imageDataUrl.match(/^data:(image\/[a-z+]+);base64,(.+)$/);
  if (!m) throw new Error("INVALID_IMAGE");
  const [, mediaType, base64] = m as unknown as [string, string, string];
  // Any key format is accepted (classic "AIza…" or service-account "AQ." keys); no prefix checks.
  const apiKey = process.env["GEMINI_API_KEY"]?.trim();
  if (!apiKey) throw new GeminiError("AI_NOT_CONFIGURED", 503);

  const body = JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents: [
        {
          role: "user",
          parts: [
            { text: "Identifica esta carta Pokémon y devuelve los datos solicitados." },
            { inlineData: { mimeType: mediaType, data: base64 } },
          ],
        },
      ],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: GEMINI_RESPONSE_SCHEMA,
        temperature: 0.1,
      },
  });

  let res: Response | null = null;
  for (const model of GEMINI_MODELS) {
    try {
      res = await fetch(geminiEndpoint(model), {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body,
        signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
      });
    } catch (err) {
      console.error(`Gemini ${model} request failed`, (err as Error)?.name);
      res = null;
      continue;
    }
    if (res.ok || ![404, 500, 503].includes(res.status)) break;
    console.error(`Gemini ${model} unavailable (${res.status}), trying next model`);
  }
  if (!res) throw new GeminiError("GEMINI_TIMEOUT", 503);

  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    console.error(`Gemini API error ${res.status}: ${errBody.slice(0, 500)}`);
    throw new GeminiError(`GEMINI_HTTP_${res.status}`, res.status);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const json: any = await res.json();
  const parts: Array<{ text?: string; thought?: boolean }> = json?.candidates?.[0]?.content?.parts ?? [];
  const text = parts
    .filter((p) => !p.thought && typeof p.text === "string")
    .map((p) => p.text)
    .join("");
  if (!text) {
    console.error("Gemini returned no text", json?.promptFeedback ?? json?.candidates?.[0]?.finishReason);
    throw new GeminiError("EMPTY_AI_RESPONSE", 502);
  }
  return parseDetection(text);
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
