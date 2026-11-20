// "Buscar mazo": natural-language query → current Standard decklists from real Limitless TCG tournaments.
// Gemini only interprets the query (which archetypes / which player) and explains the deck in Spanish; the 60 cards
// always come from an actual tournament list, so they are real, current and legal.
import { z } from "zod";
import { geminiJson, parseJsonText } from "@/lib/ai/gemini.server";
import { isBasicEnergy } from "./deck";
import { listTotal, matchArchetypesLocally, type LimitlessCard, type ListRef, type MetaArchetype } from "./limitless";
import { archetypeLists, decklist, limitlessImage, listUrl, playerLists, standardMeta, tcgdexIdFor } from "./limitless.server";
import { fetchRawCard, normalizeCard } from "./tcgdex.server";
import type { CardSummary } from "./types";

export interface MetaDeckCard {
  name: string;
  qty: number;
  category: "Pokemon" | "Trainer" | "Energy";
  /** TCGdex print when found (tap opens the card detail); otherwise a snapshot built from the Limitless list. */
  card: CardSummary;
  found: boolean;
  standardLegal: boolean | null;
}

export interface MetaDeck {
  listId: string;
  url: string;
  title: string;
  archetype: string;
  summary: string;
  strategy: string;
  keyCards: string[];
  player: string | null;
  place: string | null;
  tournament: string | null;
  date: string | null;
  /** Archetype share of the Standard meta, percent. */
  share: number | null;
  total: number;
  cards: MetaDeckCard[];
}

export interface DeckSearchResult {
  decks: MetaDeck[];
  /** How the query was understood, in Spanish (e.g. "Mazos de Calvin Connor"). */
  note: string | null;
}

export class DeckSearchError extends Error {}

const MAX_DECKS = 3;

// ---------- 1. Understand the query ----------

const INTENT_SYSTEM = `Interpretas búsquedas de mazos del Juego de Cartas Coleccionables Pokémon (formato Estándar actual).
Recibes la búsqueda del usuario y la lista del meta Estándar actual de Limitless TCG (id | nombre del arquetipo | % de uso | Pokémon del arquetipo).
- Si la búsqueda es el nombre de una persona (jugador profesional), responde tipo "jugador" y en "jugador" su nombre tal como lo escribiría Limitless (nombre y apellido).
- En cualquier otro caso responde tipo "arquetipo" y en "arquetipos" hasta 3 ids de la lista, del que mejor coincide al que menos: por nombre de Pokémon o arquetipo, por estrategia (ej. "hide and seek" → Hide n' Sneak; control, molino, spread, aggro, stall), por tipo de Pokémon o energía (eléctrico = Rayo, fuego, agua, psíquico, planta, lucha, oscuro, metal, dragón, incoloro) o por cartas clave del mazo.
- Usa SOLO ids que estén en la lista. Si nada coincide, deja "arquetipos" vacío.
- "nota": frase muy corta en español de cómo entendiste la búsqueda (ej. "Mazos de tipo Eléctrico del meta").`;

const INTENT_SCHEMA = {
  type: "OBJECT",
  properties: {
    tipo: { type: "STRING", enum: ["arquetipo", "jugador"] },
    jugador: { type: "STRING" },
    arquetipos: { type: "ARRAY", items: { type: "STRING" } },
    nota: { type: "STRING" },
  },
  required: ["tipo", "arquetipos", "nota"],
} as const;

const intentSchema = z.object({
  tipo: z.enum(["arquetipo", "jugador"]).catch("arquetipo"),
  jugador: z.string().nullish(),
  arquetipos: z.array(z.string()).catch([]),
  nota: z.string().nullish(),
});
type Intent = z.infer<typeof intentSchema>;

async function interpret(query: string, meta: MetaArchetype[]): Promise<Intent> {
  const list = meta.map((a) => `${a.id} | ${a.name} | ${a.share ?? "?"}% | ${a.icons.join(", ")}`).join("\n");
  const text = await geminiJson({
    system: INTENT_SYSTEM,
    parts: [{ text: `Búsqueda: "${query}"\n\nMeta Estándar actual:\n${list}` }],
    responseSchema: INTENT_SCHEMA,
    temperature: 0.1,
    timeoutMs: 15_000,
    perModelTimeoutMs: 8_000,
  });
  return parseJsonText(text, (v) => {
    const p = intentSchema.safeParse(v);
    return p.success ? p.data : null;
  });
}

// ---------- 2. Real decklists ----------

interface Candidate {
  ref: ListRef;
  archetype: MetaArchetype | null;
}

async function candidatesFor(intent: Intent, query: string, meta: MetaArchetype[]): Promise<{ list: Candidate[]; note: string | null }> {
  const byId = new Map(meta.map((a) => [a.id, a]));
  if (intent.tipo === "jugador" && intent.jugador?.trim()) {
    const found = await playerLists(intent.jugador);
    if (found) {
      const seen = new Set<string>();
      const list = found.lists
        // Only lists of archetypes in the current Standard meta (older formats are rotated).
        .filter((l) => l.deckId && byId.has(l.deckId) && !seen.has(l.listId) && seen.add(l.listId))
        .slice(0, MAX_DECKS + 2)
        .map((ref) => ({ ref, archetype: byId.get(ref.deckId!) ?? null }));
      if (list.length) return { list, note: `Mazos recientes de ${found.player}` };
    }
  }
  let ids = intent.arquetipos.filter((id) => byId.has(id));
  if (!ids.length) ids = matchArchetypesLocally(query, meta).map((a) => a.id);
  ids = ids.slice(0, MAX_DECKS);
  if (!ids.length) return { list: [], note: intent.nota ?? null };
  const results = await Promise.all(ids.map((id) => archetypeLists(id)));
  // One list per archetype first (best newest result), then more players of the top match to fill three decks.
  const list: Candidate[] = [];
  const seen = new Set<string>();
  const push = (ref: ListRef | undefined, id: string) => {
    if (ref && !seen.has(ref.listId)) {
      seen.add(ref.listId);
      list.push({ ref, archetype: byId.get(id) ?? null });
    }
  };
  ids.forEach((id, i) => push(results[i]![0], id));
  for (let i = 1; list.length < MAX_DECKS + 2 && i < 8; i++) ids.forEach((id, k) => push(results[k]![i], id));
  return { list, note: intent.nota ?? null };
}

// ---------- 3. TCGdex prints ----------

const printCache = new Map<string, Promise<Omit<MetaDeckCard, "qty">>>();

function resolvePrint(lc: LimitlessCard): Promise<Omit<MetaDeckCard, "qty">> {
  const key = `${lc.setCode}-${lc.number}-${lc.name}`;
  let hit = printCache.get(key);
  if (!hit) {
    hit = (async () => {
      const basic = isBasicEnergy(lc.name, lc.category);
      const id = await tcgdexIdFor(lc.setCode, lc.number);
      const raw = id ? await fetchRawCard(id, "en").catch(() => null) : null;
      if (raw) {
        const card = normalizeCard(raw, "en");
        // TCGdex has no art for some prints (new energies, promos): show this exact print's Limitless image.
        if (!card.image) card.image = limitlessImage(lc.image);
        const legal = raw.legal?.standard;
        const known = typeof legal === "boolean" && (legal || !!raw.regulationMark);
        return { name: lc.name, category: lc.category, card, found: true, standardLegal: basic ? true : known ? legal : null };
      }
      const card: CardSummary = {
        id: `limitless-${lc.setCode}-${lc.number}`,
        locale: "en",
        name: lc.name,
        image: limitlessImage(lc.image),
        setId: lc.setCode.toLowerCase(),
        setName: lc.setCode,
        setLogo: null,
        number: lc.number,
        setTotal: null,
        rarity: null,
        types: [],
        illustrator: null,
        hp: null,
        category: lc.category,
        dexId: null,
        priceUsd: null,
        priceEur: null,
      };
      return { name: lc.name, category: lc.category, card, found: false, standardLegal: basic ? true : null };
    })();
    hit.catch(() => printCache.delete(key));
    printCache.set(key, hit);
    if (printCache.size > 2000) printCache.delete(printCache.keys().next().value!);
  }
  return hit;
}

// ---------- 4. Spanish explanation ----------

const EXPLAIN_SYSTEM = `Eres un jugador competitivo experto de Pokémon TCG. Recibes listas reales de 60 cartas de torneos del formato Estándar (Limitless TCG).
Para cada mazo, en español neutro y claro:
- titulo: nombre corto y atractivo (ej. "Dragapult ex · Control de Phantom Dive").
- resumen: 1–2 frases sobre el arquetipo y su lugar en el meta.
- estrategia: 3–5 frases sobre cómo se juega turno a turno, su motor de robo/búsqueda y su forma de ganar.
- cartas_clave: 3–5 nombres EXACTOS de cartas de esa lista que hacen funcionar el mazo.`;

const EXPLAIN_SCHEMA = {
  type: "OBJECT",
  properties: {
    mazos: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          indice: { type: "INTEGER" },
          titulo: { type: "STRING" },
          resumen: { type: "STRING" },
          estrategia: { type: "STRING" },
          cartas_clave: { type: "ARRAY", items: { type: "STRING" } },
        },
        required: ["indice", "titulo", "resumen", "estrategia", "cartas_clave"],
      },
    },
  },
  required: ["mazos"],
} as const;

const explainSchema = z.object({
  mazos: z
    .array(
      z.object({
        indice: z.coerce.number(),
        titulo: z.string().catch(""),
        resumen: z.string().catch(""),
        estrategia: z.string().catch(""),
        cartas_clave: z.array(z.string()).catch([]),
      }),
    )
    .catch([]),
});

async function explain(decks: { archetype: string; cards: LimitlessCard[] }[]) {
  const body = decks
    .map((d, i) => `Mazo ${i} — arquetipo ${d.archetype}:\n${d.cards.map((c) => `${c.qty} ${c.name}`).join("; ")}`)
    .join("\n\n");
  const text = await geminiJson({
    system: EXPLAIN_SYSTEM,
    parts: [{ text: body }],
    responseSchema: EXPLAIN_SCHEMA,
    temperature: 0.3,
    timeoutMs: 25_000,
    perModelTimeoutMs: 15_000,
  });
  return parseJsonText(text, (v) => {
    const p = explainSchema.safeParse(v);
    return p.success ? p.data : null;
  }).mazos;
}

// ---------- Entry point ----------

export async function searchMetaDecks(query: string): Promise<DeckSearchResult> {
  const meta = await standardMeta();
  if (!meta.length) throw new DeckSearchError("No pudimos consultar el meta de Limitless TCG en este momento. Inténtalo de nuevo.");

  const intent = await interpret(query, meta).catch((err) => {
    console.error("deck search: AI interpretation failed, using name matching", err?.message ?? err);
    return { tipo: "arquetipo", arquetipos: [], jugador: null, nota: null } satisfies Intent;
  });
  const { list, note } = await candidatesFor(intent, query, meta);
  if (!list.length) return { decks: [], note };

  const lists = await Promise.all(list.map((c) => decklist(c.ref.listId)));
  const picked: { c: Candidate; cards: LimitlessCard[]; title: string; label: string | null; resolved: MetaDeckCard[] }[] = [];
  const resolvedAll = await Promise.all(
    lists.map((l) => (l ? Promise.all(l.cards.map(async (lc) => ({ ...(await resolvePrint(lc)), qty: lc.qty }))) : null)),
  );
  lists.forEach((l, i) => {
    const resolved = resolvedAll[i];
    if (!l || !resolved || picked.length >= MAX_DECKS) return;
    // Real 60-card lists only, and never one with a rotated card.
    if (listTotal(l.cards) !== 60 || resolved.some((r) => r.standardLegal === false)) return;
    picked.push({ c: list[i]!, cards: l.cards, title: l.title, label: l.label, resolved });
  });
  if (!picked.length) return { decks: [], note };

  const texts = await explain(picked.map((p) => ({ archetype: p.c.archetype?.name ?? p.title, cards: p.cards }))).catch((err) => {
    console.error("deck search: AI explanation failed", err?.message ?? err);
    return [];
  });

  return {
    note,
    decks: picked.map((p, i) => {
      const t = texts.find((x) => x.indice === i);
      const archetype = p.c.archetype?.name ?? p.title;
      const [labelPlayer, labelEvent] = (p.label ?? "").split(", ");
      return {
        listId: p.c.ref.listId,
        url: listUrl(p.c.ref.listId),
        title: t?.titulo?.trim() || archetype,
        archetype,
        summary: t?.resumen?.trim() ?? "",
        strategy: t?.estrategia?.trim() ?? "",
        keyCards: (t?.cartas_clave ?? []).filter((n) => p.cards.some((c) => c.name.toLowerCase() === n.toLowerCase())).slice(0, 5),
        player: p.c.ref.player ?? labelPlayer ?? null,
        place: p.c.ref.place,
        tournament: p.c.ref.tournament ?? labelEvent ?? null,
        date: p.c.ref.date,
        share: p.c.archetype?.share ?? null,
        total: listTotal(p.cards),
        cards: p.resolved,
      };
    }),
  };
}
