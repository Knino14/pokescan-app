// Pure parsers for limitlesstcg.com pages (Standard meta, archetype results, player results, decklists).
// Kept free of fetch so they run in tests and on the Worker alike; the HTML is parsed with small regexes.

export type LimitlessCategory = "Pokemon" | "Trainer" | "Energy";

export interface MetaArchetype {
  id: string;
  name: string;
  /** Share of the Standard meta in percent (e.g. 36.51). */
  share: number | null;
  /** Pokémon shown as icons for the archetype (lowercase species slugs). */
  icons: string[];
}

export interface ListRef {
  listId: string;
  player: string | null;
  place: string | null;
  tournament: string | null;
  date: string | null;
  /** Limitless archetype id when known (player pages). */
  deckId?: string | null;
}

export interface LimitlessCard {
  name: string;
  qty: number;
  category: LimitlessCategory;
  setCode: string;
  number: string;
  image: string | null;
}

export interface LimitlessList {
  title: string;
  label: string | null;
  cards: LimitlessCard[];
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** "14th November 2026" (archetype pages) or "14 Nov 26" (player pages) → "2026-11-14"; null when unreadable. */
export function parseLimitlessDate(s: string | null | undefined): string | null {
  const m = s?.trim().match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3})[a-z]*\s+(\d{2}|\d{4})$/i);
  if (!m) return null;
  const month = MONTHS.indexOf(m[2]!.toLowerCase());
  if (month < 0) return null;
  const year = m[3]!.length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  return `${year}-${String(month + 1).padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

export function decodeEntities(s: string): string {
  return s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, code: string) => {
    if (code[0] === "#") {
      const n = code[1]?.toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[code.toLowerCase()] ?? m;
  });
}

const text = (html: string) => decodeEntities(html.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
const rows = (html: string) => html.split(/<tr[\s>]/i).slice(1);

/** /decks?format=standard — the meta share table. */
export function parseMetaTable(html: string): MetaArchetype[] {
  const table = html.match(/<table class="data-table[^"]*">([\s\S]*?)<\/table>/i)?.[1] ?? "";
  const out: MetaArchetype[] = [];
  for (const row of rows(table)) {
    const link = row.match(/<a href="\/decks\/(\d+)"[^>]*>([\s\S]*?)<\/a>/i);
    if (!link) continue;
    const share = row.match(/([\d.]+)%/);
    out.push({
      id: link[1]!,
      name: text(link[2]!),
      share: share ? Number(share[1]) : null,
      icons: [...row.matchAll(/<img class="pokemon"[^>]*alt="([^"]+)"/gi)].map((m) => m[1]!.toLowerCase()),
    });
  }
  return out;
}

/** /decks/{id}?format=standard — results grouped under tournament sub-headings, newest first. */
export function parseArchetypeResults(html: string): ListRef[] {
  const table = html.match(/<table class="data-table[^"]*">([\s\S]*?)<\/table>/i)?.[1] ?? "";
  const out: ListRef[] = [];
  let date: string | null = null;
  let tournament: string | null = null;
  for (const row of rows(table)) {
    const heading = row.match(/class="sub-heading"[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/i);
    if (heading) {
      const label = text(heading[1]!);
      const [d, ...rest] = label.split(" - ");
      date = rest.length ? d!.trim() : null;
      tournament = (rest.length ? rest.join(" - ") : label).trim();
      continue;
    }
    const list = row.match(/href="\/decks\/list\/(\d+)"/i);
    if (!list) continue;
    const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => m[1]!);
    const player = row.match(/<a href="\/players\/\d+"[^>]*>([\s\S]*?)<\/a>/i);
    out.push({
      listId: list[1]!,
      player: player ? text(player[1]!) : null,
      place: cells.map(text).find((c) => /^\d+(st|nd|rd|th)$/i.test(c)) ?? null,
      tournament,
      date: parseLimitlessDate(date),
    });
  }
  return out;
}

/** /players?q=… — first matching players. */
export function parsePlayerSearch(html: string): { id: string; name: string }[] {
  return [...html.matchAll(/<a href="\/players\/(\d+)">([^<]+)<\/a>/gi)].map((m) => ({ id: m[1]!, name: text(m[2]!) }));
}

/** /players/{id} — the player's tournament results with their lists, newest first. */
export function parsePlayerResults(html: string): ListRef[] {
  const table = html.match(/<table class="data-table[^"]*">([\s\S]*?)<\/table>/i)?.[1] ?? "";
  const name = html.match(/<div class="name">([\s\S]*?)<\/div>/i);
  const out: ListRef[] = [];
  for (const row of rows(table)) {
    const list = row.match(/href="\/decks\/list\/(\d+)"/i);
    if (!list) continue;
    const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => text(m[1]!));
    out.push({
      listId: list[1]!,
      player: name ? text(name[1]!) : null,
      date: parseLimitlessDate(cells[0]),
      tournament: cells[1] || null,
      place: cells[2] || null,
      deckId: row.match(/href="\/decks\/(\d+)/i)?.[1] ?? null,
    });
  }
  return out;
}

function attr(tag: string, name: string): string | null {
  const m = tag.match(new RegExp(`${name}="([^"]*)"`, "i"));
  return m ? decodeEntities(m[1]!) : null;
}

const CATEGORY: Record<string, LimitlessCategory> = { pokemon: "Pokemon", trainer: "Trainer", energy: "Energy" };

/** /decks/list/{id} — every card line of a decklist (duplicate lines merged). */
export function parseDecklist(html: string): LimitlessList | null {
  const top = html.match(/<div class="decklist"[^>]*>/i)?.[0];
  if (!top) return null;
  const merged = new Map<string, LimitlessCard>();
  for (const m of html.matchAll(/<div class="decklist-card"([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const tag = m[1]!;
    const name = attr(tag, "data-name");
    const qty = Number(m[2]!.match(/class="card-count">\s*(\d+)/i)?.[1] ?? 0);
    if (!name || qty <= 0) continue;
    const setCode = (attr(tag, "data-set") ?? "").toUpperCase();
    const number = attr(tag, "data-number") ?? "";
    const key = `${setCode}-${number}-${name}`;
    const hit = merged.get(key);
    if (hit) hit.qty += qty;
    else
      merged.set(key, {
        name,
        qty,
        category: CATEGORY[(attr(tag, "data-type") ?? "").toLowerCase()] ?? "Trainer",
        setCode,
        number,
        image: attr(tag, "data-image"),
      });
  }
  if (merged.size === 0) return null;
  return { title: attr(top, "data-title") ?? "Mazo", label: attr(top, "data-label"), cards: [...merged.values()] };
}

export const listTotal = (cards: Pick<LimitlessCard, "qty">[]) => cards.reduce((n, c) => n + c.qty, 0);

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * Offline fallback when the AI cannot interpret the query: archetypes whose name or Pokémon icons share words
 * with it ("dragapult" → Dragapult ex, "hide" → Dhelmise Hide n' Sneak), most played first.
 */
export function matchArchetypesLocally(query: string, meta: MetaArchetype[], limit = 3): MetaArchetype[] {
  const words = fold(query)
    .split(" ")
    .filter((w) => w.length >= 3 && !["deck", "mazo", "the", "and", "con", "para", "ex"].includes(w));
  if (!words.length) return [];
  const scored = meta
    .map((a) => {
      const hay = `${fold(a.name)} ${a.icons.join(" ")}`;
      return { a, score: words.filter((w) => hay.includes(w)).length };
    })
    .filter((s) => s.score > 0);
  return scored.sort((x, y) => y.score - x.score || (y.a.share ?? 0) - (x.a.share ?? 0)).slice(0, limit).map((s) => s.a);
}
