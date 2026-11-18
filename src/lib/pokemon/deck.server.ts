import { z } from "zod";
import { geminiJson, parseJsonText } from "@/lib/ai/gemini.server";
import { buildOwnedDeck, isBasicEnergy, toCategory, type DeckLine, type OwnedCard } from "./deck";
import { fetchRawCard } from "./tcgdex.server";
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

const SYSTEM = `Eres un jugador experto y juez del Juego de Cartas Coleccionables Pokémon (Pokémon TCG).
Recibirás la lista de cartas que tiene un usuario (con id, copias disponibles y datos de juego).
Construye el MEJOR mazo posible usando SOLO esas cartas, respetando las reglas oficiales:
- Un mazo tiene exactamente 60 cartas.
- Máximo 4 copias de cartas con el mismo nombre (excepto Energía Básica, sin límite).
- Debe incluir al menos un Pokémon Básico; las evoluciones necesitan su forma previa.
- No puedes usar más copias de las que el usuario tiene.
Responde SIEMPRE en español neutro y claro.
Campos:
- veredicto: 1–2 frases sobre si con estas cartas se puede jugar un mazo de 60 y qué tan competitivo sería. No menciones conteos exactos de cartas (la app los calcula).
- arquetipo: nombre corto del arquetipo/estrategia (ej. "Charizard ex Fuego agresivo").
- formato: "Estándar", "Expandido" o "Casual" según la legalidad aproximada de las cartas (marcas de regulación).
- resumen: 1–2 frases sobre el plan del mazo.
- mazo: cartas del usuario que entran en el mazo, cada una con card_id EXACTO de la lista, cantidad (≤ copias disponibles) y rol breve. Incluye solo cartas útiles para la estrategia.
- como_funciona: explicación de 3–5 frases de cómo se juega el mazo turno a turno y su combo principal.
- combos: 2–4 combos o sinergias clave, en frases cortas.
- recomendaciones: cartas concretas y reales (nombres oficiales en inglés) para conseguir y completar un mazo competitivo de 60: Pokémon de soporte, entrenadores clave (ej. Ultra Ball, Professor's Research, Boss's Orders, Rare Candy) y energías. Indica cantidad, motivo breve en español y prioridad (alta, media, baja). La suma de cantidades debe acercarse a las cartas que faltan para llegar a 60.`;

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
    recommendations: ai.recomendaciones
      .filter((r) => r.nombre.trim())
      .map((r) => ({ ...r, quantity: Math.max(1, Math.min(MAX_REC, Math.round(r.cantidad))) }))
      .map(({ nombre, categoria, quantity, motivo, prioridad }) => ({
        name: nombre,
        category: categoria,
        quantity,
        reason: motivo,
        priority: prioridad,
      })),
  };
}

const MAX_REC = 20;
