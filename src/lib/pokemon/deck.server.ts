import { z } from "zod";
import { geminiJson, parseJsonText } from "@/lib/ai/gemini.server";
import { buildOwnedDeck, isBasicEnergy, toCategory, type DeckLine, type OwnedCard } from "./deck";
import { fetchRawCard, listCards } from "./tcgdex.server";
import type { Locale } from "./types";

export interface DeckInputCard {
  id: string;
  locale: Locale;
  count: number;
  name: string;
  category: string | null;
  types: string[];
  hp: number | null;
  setName: string;
  number: string;
  image: string | null;
}

export interface DeckRecommendation {
  name: string;
  /** TCGdex print used for the thumbnail (newest English print of that name); null when not found. */
  cardId: string | null;
  image: string | null;
  /** From TCGdex `legal.standard` of that print; null when unknown. */
  standardLegal: boolean | null;
  category: "Pokémon" | "Entrenador" | "Energía";
  quantity: number;
  reason: string;
  priority: "alta" | "media" | "baja";
}

export interface DeckReport {
  have: number;
  missing: number;
  viable: boolean;
  ownedTotal: number;
  verdict: string;
  archetype: string;
  format: string;
  summary: string;
  groups: { pokemon: DeckLine[]; trainers: DeckLine[]; energy: DeckLine[] };
  howItWorks: string;
  combos: string[];
  recommendations: DeckRecommendation[];
}

const SYSTEM = `Eres un jugador competitivo experto y juez del Juego de Cartas Coleccionables Pokémon (Pokémon TCG).
Conoces a fondo el meta del formato Estándar tal como lo reflejan los resultados de torneos en Limitless TCG (limitlesstcg.com):
los arquetipos más jugados, sus listas base de 60 cartas, sus motores de robo/búsqueda y sus Partidarios clave.
Recibirás la lista de cartas que tiene un usuario (con id, copias disponibles, datos de juego, marca de regulación y si es legal en Estándar).
Construye el MEJOR mazo competitivo posible con esas cartas, alineado con un arquetipo real del meta de Limitless cuando sea posible, respetando las reglas oficiales:
- Un mazo tiene exactamente 60 cartas.
- Máximo 4 copias de cartas con el mismo nombre (excepto Energía Básica, sin límite).
- Debe incluir al menos un Pokémon Básico; las evoluciones necesitan su forma previa.
- No puedes usar más copias de las que el usuario tiene.
- Prioriza cartas legales en Estándar (estandar=sí; marcas de regulación vigentes: H, I y posteriores — la G y anteriores ya rotaron, por ejemplo Pidgeot ex de Obsidian Flames, Arven, Iono, Rotom V, Radiant Charizard y Luminous Energy, salvo reimpresión legal). Si casi nada es legal, arma el mejor mazo Expandido o Casual y dilo en "formato".
Responde SIEMPRE en español neutro y claro.
Campos:
- veredicto: 1–2 frases sobre si con estas cartas se puede jugar un mazo de 60 y qué tan competitivo sería frente al meta actual. No menciones conteos exactos de cartas (la app los calcula).
- arquetipo: nombre corto del arquetipo como se le conoce en Limitless (ej. "Dragapult ex", "Gardevoir ex", "Charizard ex / Pidgeot ex", "Raging Bolt ex").
- formato: "Estándar", "Expandido" o "Casual".
- resumen: 1–2 frases sobre el plan del mazo y su lugar en el meta.
- mazo: cartas del usuario que entran en el mazo, cada una con card_id EXACTO de la lista, cantidad (≤ copias disponibles) y rol breve. Incluye solo cartas útiles para la estrategia.
- como_funciona: explicación de 3–5 frases de cómo se juega el mazo turno a turno, su motor (ej. Pidgeot ex, Bibarel, Dudunsparce, Fezandipiti ex) y su combo principal.
- combos: 2–4 combos o sinergias clave, en frases cortas.
- recomendaciones: cartas concretas, reales y legales en Estándar (nombre oficial EXACTO en inglés tal como aparece en la carta, sin número ni expansión) que las listas de Limitless usan para completar este arquetipo hasta 60: línea de Pokémon del arquetipo y de soporte, Partidarios y Objetos del motor actual (ej. Arven, Iono, Boss's Orders, Professor's Research, Lillie's Determination, Ultra Ball, Nest Ball, Buddy-Buddy Poffin, Rare Candy, Night Stretcher), Estadios y energías. Indica cantidad (1–4, salvo Energía Básica), motivo breve en español y prioridad (alta, media, baja). La suma de cantidades debe acercarse a las cartas que faltan para llegar a 60.`;

const SCHEMA = {
  type: "OBJECT",
  properties: {
    veredicto: { type: "STRING" },
    arquetipo: { type: "STRING" },
    formato: { type: "STRING" },
    resumen: { type: "STRING" },
    mazo: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { card_id: { type: "STRING" }, cantidad: { type: "INTEGER" }, rol: { type: "STRING" } },
        required: ["card_id", "cantidad"],
      },
    },
    como_funciona: { type: "STRING" },
    combos: { type: "ARRAY", items: { type: "STRING" } },
    recomendaciones: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          nombre: { type: "STRING" },
          categoria: { type: "STRING", enum: ["Pokémon", "Entrenador", "Energía"] },
          cantidad: { type: "INTEGER" },
          motivo: { type: "STRING" },
          prioridad: { type: "STRING", enum: ["alta", "media", "baja"] },
        },
        required: ["nombre", "categoria", "cantidad", "motivo", "prioridad"],
      },
    },
  },
  required: ["veredicto", "arquetipo", "formato", "resumen", "mazo", "como_funciona", "combos", "recomendaciones"],
} as const;

const str = z.string().nullish().transform((v) => v ?? "");
const aiSchema = z.object({
  veredicto: str,
  arquetipo: str,
  formato: str,
  resumen: str,
  mazo: z
    .array(z.object({ card_id: z.string(), cantidad: z.coerce.number().catch(0), rol: str }))
    .catch([]),
  como_funciona: str,
  combos: z.array(z.string()).catch([]),
  recomendaciones: z
    .array(
      z.object({
        nombre: z.string(),
        categoria: z.enum(["Pokémon", "Entrenador", "Energía"]).catch("Entrenador"),
        cantidad: z.coerce.number().catch(1),
        motivo: str,
        prioridad: z.enum(["alta", "media", "baja"]).catch("media"),
      }),
    )
    .catch([]),
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = any;

function describe(c: DeckInputCard, raw: Raw | null): string {
  const bits: string[] = [`id=${c.id}`, `copias=${c.count}`, `nombre=${raw?.name ?? c.name}`, `categoria=${raw?.category ?? c.category ?? "?"}`];
  if (raw?.stage) bits.push(`etapa=${raw.stage}`);
  if (raw?.evolveFrom) bits.push(`evoluciona_de=${raw.evolveFrom}`);
  if (raw?.suffix) bits.push(`sufijo=${raw.suffix}`);
  const types = raw?.types ?? c.types;
  if (types?.length) bits.push(`tipos=${types.join("/")}`);
  if (raw?.hp ?? c.hp) bits.push(`PS=${raw?.hp ?? c.hp}`);
  if (raw?.trainerType) bits.push(`entrenador=${raw.trainerType}`);
  if (raw?.energyType) bits.push(`energia=${raw.energyType}`);
  if (raw?.regulationMark) bits.push(`regulacion=${raw.regulationMark}`);
  if (raw?.legal && typeof raw.legal.standard === "boolean") bits.push(`estandar=${raw.legal.standard ? "sí" : "no"}`);
  if (Array.isArray(raw?.abilities) && raw.abilities.length)
    bits.push(`habilidades=${raw.abilities.map((a: Raw) => a.name).join(", ")}`);
  if (Array.isArray(raw?.attacks) && raw.attacks.length)
    bits.push(
      `ataques=${raw.attacks
        .map((a: Raw) => `${a.name}${a.damage ? ` (${a.damage})` : ""}[${(a.cost ?? []).length}E]`)
        .join(", ")}`,
    );
  if (c.category === "Trainer" && typeof raw?.effect === "string") bits.push(`efecto=${raw.effect.slice(0, 140)}`);
  bits.push(`set=${c.setName} #${c.number}`);
  return bits.join(" | ");
}

export async function recommendDeck(cards: DeckInputCard[], focus: string[] = []): Promise<DeckReport> {
  // Enrich every unique card with gameplay data (stage, attacks, abilities…) in parallel.
  const raws = await Promise.allSettled(cards.map((c) => fetchRawCard(c.id, c.locale)));
  const rawOf = (i: number): Raw | null => {
    const r = raws[i];
    return r && r.status === "fulfilled" ? r.value : null;
  };

  const owned: OwnedCard[] = cards.map((c, i) => {
    const raw = rawOf(i);
    const name = String(raw?.name ?? c.name);
    const category = raw?.category ?? c.category;
    return {
      id: c.id,
      name,
      category: toCategory(category),
      basicEnergy: isBasicEnergy(name, category, raw?.energyType),
      count: c.count,
      image: c.image,
    };
  });

  const list = cards.map((c, i) => describe(c, rawOf(i))).join("\n");
  const text = await geminiJson({
    system: SYSTEM,
    parts: [
      {
        text:
          `Cartas del usuario (${cards.reduce((n, c) => n + c.count, 0)} en total):\n${list}` +
          (focus.length
            ? `\n\nEl usuario ya eligió estas cartas para su mazo; construye y completa el mazo alrededor de ellas: ${focus.join(", ")}`
            : ""),
      },
    ],
    responseSchema: SCHEMA,
    temperature: 0.4,
    // A small reasoning budget improves deck quality while keeping the answer fast.
    timeoutMs: 45_000,
    perModelTimeoutMs: 25_000,
  });
  const ai = parseJsonText(text, (v) => {
    const parsed = aiSchema.safeParse(v);
    return parsed.success ? parsed.data : null;
  });

  const deck = buildOwnedDeck(
    owned,
    ai.mazo.map((m) => ({ cardId: m.card_id, quantity: m.cantidad, note: m.rol })),
  );

  return {
    have: deck.have,
    missing: deck.missing,
    viable: deck.viable,
    ownedTotal: cards.reduce((n, c) => n + c.count, 0),
    verdict: ai.veredicto,
    archetype: ai.arquetipo || "Mazo sugerido",
    format: ai.formato || "Casual",
    summary: ai.resumen,
    groups: {
      pokemon: deck.lines.filter((l) => l.category === "Pokemon"),
      trainers: deck.lines.filter((l) => l.category === "Trainer"),
      energy: deck.lines.filter((l) => l.category === "Energy"),
    },
    howItWorks: ai.como_funciona,
    combos: ai.combos.filter(Boolean).slice(0, 6),
    recommendations: await withThumbnails(
      ai.recomendaciones
        .filter((r) => r.nombre.trim())
        .slice(0, MAX_REC_LINES)
        .map((r) => ({ ...r, quantity: Math.max(1, Math.min(MAX_REC, Math.round(r.cantidad))) }))
        .map(({ nombre, categoria, quantity, motivo, prioridad }) => ({
          name: nombre.trim(),
          category: categoria,
          quantity,
          reason: motivo,
          priority: prioridad,
        })),
    ),
  };
}

const MAX_REC_LINES = 24;

/** Card name → its newest English TCGdex print (thumbnail + Standard legality), looked up for every recommendation in parallel. */
async function withThumbnails(recs: Omit<DeckRecommendation, "cardId" | "image" | "standardLegal">[]): Promise<DeckRecommendation[]> {
  const { setIndex } = await import("./search.server");
  const sets = await setIndex().catch(() => new Map<string, { name: string; order: number }>());
  const order = (id: string) => sets.get(id.slice(0, id.lastIndexOf("-")))?.order ?? -1;
  const cache = new Map<string, Promise<{ cardId: string; image: string | null; standardLegal: boolean | null } | null>>();
  const resolve = (name: string) => {
    const key = name.toLowerCase();
    if (!cache.has(key))
      cache.set(
        key,
        (async () => {
          const list = (await listCards("en", { name: `eq:${name}` }).catch(() => [])).filter((c) => c.image);
          const newest = list.sort((a, b) => order(b.id) - order(a.id))[0];
          if (!newest) return null;
          const raw = await fetchRawCard(newest.id, "en").catch(() => null);
          const legal = raw?.legal?.standard;
          // Brand-new sets come without a regulation mark and a provisional "not legal"; treat that as unknown.
          const known = typeof legal === "boolean" && (legal || !!raw?.regulationMark);
          return { cardId: newest.id, image: newest.image ?? null, standardLegal: known ? legal : null };
        })(),
      );
    return cache.get(key)!;
  };
  const resolved = await Promise.all(
    recs.map(async (r) => {
      const hit = await resolve(r.name);
      return { ...r, cardId: hit?.cardId ?? null, image: hit?.image ?? null, standardLegal: hit?.standardLegal ?? null };
    }),
  );
  // Rotated cards (TCGdex says not Standard-legal) go last, flagged in the UI.
  return [...resolved.filter((r) => r.standardLegal !== false), ...resolved.filter((r) => r.standardLegal === false)];
}

const MAX_REC = 20;
