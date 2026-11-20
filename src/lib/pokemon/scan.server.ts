import { z } from "zod";
import { normalizeLang } from "./labels";
import type { CardSummary, LangCode } from "./types";
import { fetchCard, listCards, withReferenceArt } from "./tcgdex.server";
import { geminiJson, parseJsonText } from "@/lib/ai/gemini.server";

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
  stamp: z.string().nullish().transform((v) => v ?? null),
  confidence: z.number().nullish().transform((v) => v ?? 0.6),
});

export type Detection = z.infer<typeof detectionSchema>;

const SYSTEM = `Eres un experto verificador del Juego de Cartas Coleccionables Pokémon (Pokémon TCG).
Analiza la foto de UNA carta y devuelve solo lo que puedas leer o comprobar en ella. Responde rápido y en JSON.

Verifica en este orden:
1. Número de colección (franja inferior, esquina inferior izquierda o derecha): lee el formato "XXX/XXX" dígito por dígito.
   - number = lo que está ANTES de la barra, tal cual (conserva ceros y prefijos: "006", "TG05", "GG12", "SWSH050", "SV-P 045").
   - set_total = lo que está DESPUÉS de la barra ("165"). null si no hay barra (promos).
   - No confundas el número con los PS, el daño de los ataques, el costo de retirada ni el año del copyright.
   - Si algún dígito es ilegible, pon number=null en lugar de adivinar.
2. Símbolo y código de expansión (junto al número, abajo): set_code con el código impreso ("MEW", "PAL", "SV2a", "sv4K"); set_name con el nombre de la expansión si lo reconoces por el símbolo.
3. Idioma impreso (no el idioma de la ilustración): revisa el nombre, los ataques y las reglas.
   - Kana/kanji → JA. "PS"/"Debilidad"/"Resistencia"/"Retirada" → ES. "HP"/"Weakness"/"Retreat" → EN.
   - Distingue FR ("PV", "Faiblesse"), DE ("KP", "Schwäche"), IT ("PS", "Debolezza"), PT ("PS", "Fraqueza"), KO (hangul), ZH (hanzi tradicional/simplificado).
   - language = EN, JA, ES, FR, DE, IT, PT, KO o ZH.

4. Sello o edición especial: revisa con cuidado la ILUSTRACIÓN y el MARCO (sobre todo la zona bajo la ilustración, junto al nombre y las esquinas) buscando un sello impreso o dorado:
   - "league": logo "Play! Pokémon" o sello de Liga / League / Regional / International Championships.
   - "prize-pack": sello "Play! Pokémon" de los Prize Pack Series (pokébola con estrella / logo Play! Pokémon en la ilustración de una carta de expansión normal).
   - "prerelease": sello "PRERELEASE" / "Pre-release" o el logo de la expansión estampado en la ilustración (promos de Build & Battle).
   - "pokemon-center": sello "Pokémon Center".
   - "staff": la palabra "STAFF" estampada (a veces junto a otro sello; en ese caso responde "staff").
   - "worlds": sello de "World Championships" / "Worlds" con año, o texto de Top 8 / Finalist.
   - "other": otro sello conmemorativo (25th Celebration, GameStop, etc.).
   - null si no hay ningún sello. No confundas el símbolo de expansión normal (abajo a la izquierda) ni la marca de regulación con un sello.

Además:
- name_en: nombre oficial en inglés tal como aparece en las ediciones en inglés (con sufijos "ex", "V", "VMAX", "VSTAR", "GX"). Si la carta está en otro idioma, tradúcelo al nombre oficial en inglés.
- name_printed: el nombre exactamente como está impreso.
- rarity: rareza en inglés según el símbolo/código (Common, Uncommon, Rare, Double Rare, Ultra Rare, Illustration Rare, Special Illustration Rare, Hyper Rare, Secret Rare, Promo...).
- foil: acabado (Holo, Reverse Holo, Full Art, Textured, Gold, Non-holo).
- hp: los PS impresos arriba a la derecha.
- illustrator: nombre tras "Illus." si es visible.
- confidence: de 0 a 1; bájala si el número o el idioma no se leen con claridad.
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
    stamp: {
      type: "STRING",
      nullable: true,
      enum: ["league", "prize-pack", "prerelease", "pokemon-center", "staff", "worlds", "other"],
    },
    confidence: { type: "NUMBER" },
  },
  required: ["is_pokemon_card", "name_en", "language", "confidence"],
} as const;

const settled = <T>(r: PromiseSettledResult<T>): T | null => (r.status === "fulfilled" ? r.value : null);

export async function detectCard(imageDataUrl: string): Promise<Detection> {
  const m = imageDataUrl.match(/^data:(image\/[a-z+]+);base64,(.+)$/);
  if (!m) throw new Error("INVALID_IMAGE");
  const [, mediaType, base64] = m as unknown as [string, string, string];
  const text = await geminiJson({
    system: SYSTEM,
    parts: [
      { text: "Identifica esta carta Pokémon y devuelve los datos solicitados." },
      { inlineData: { mimeType: mediaType, data: base64 } },
    ],
    responseSchema: GEMINI_RESPONSE_SCHEMA,
    temperature: 0.1,
    timeoutMs: 20_000,
    perModelTimeoutMs: 6_000,
  });
  return parseJsonText(text, (v) => {
    const parsed = detectionSchema.safeParse(v);
    return parsed.success ? parsed.data : null;
  });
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
  // Exact print lookup from the verified collector number ("199/165"): runs alongside the name search.
  const precise =
    d.number && d.set_total && Number(d.set_total) > 0
      ? listCards(locale, { localId: normNum(d.number), "set.cardCount.official": String(Number(d.set_total)) }).catch(() => [])
      : Promise.resolve([]);
  const [byPrint, byName] = await Promise.all([
    precise,
    listCards(locale, { name: name.trim(), "pagination:itemsPerPage": "250" }),
  ]);
  const base = name.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
  const printHits = byPrint.filter((c) => normNum(c.localId) === normNum(d.number) && (!base || c.name.toLowerCase().includes(base)));
  if (printHits.length) {
    const full = (await Promise.all(printHits.slice(0, 4).map((c) => fetchCard(c.id, locale, { referenceArt: false }).catch(() => null)))).filter(
      (c): c is CardSummary => !!c,
    );
    if (full.length) return full.sort((a, b) => score(b, d) - score(a, d))[0] ?? null;
  }
  let list = byName;
  if (!list.length && locale === "en") {
    const base = name.trim().split(/\s+/)[0];
    if (base && base !== name.trim()) list = await listCards(locale, { name: base, "pagination:itemsPerPage": "250" });
  }
  if (!list.length) return null;
  const byNumber = d.number ? list.filter((c) => normNum(c.localId) === normNum(d.number)) : [];
  const candidates = (byNumber.length ? byNumber : list).slice(0, byNumber.length ? 8 : 6);
  const full = (await Promise.all(candidates.map((c) => fetchCard(c.id, locale, { referenceArt: false }).catch(() => null)))).filter(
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
    // Search the Japanese and English catalogs at the same time; prefer the Japanese print.
    const [ja, en] = await Promise.allSettled([searchLocale("ja", d.name_printed, d), searchLocale("en", d.name_en, d)]);
    card = settled(ja) ?? settled(en);
    // Only the chosen print gets the English reference art lookup (keeps candidate scoring fast).
    if (card) card = await withReferenceArt(card);
  } else {
    card = await searchLocale("en", d.name_en, d).catch(() => null);
  }
  return { card, language };
}
