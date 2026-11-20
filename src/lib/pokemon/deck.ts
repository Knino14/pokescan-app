// Pure deck-building rules shared by the AI deck recommender (server) and its tests.
import type { CardSummary, DeckEntry, SavedCard } from "./types";

/** Official Pokémon TCG constructed deck size. */
export const DECK_SIZE = 60;
/** Max copies of a card with the same name, except Basic Energy. */
export const MAX_COPIES = 4;

export type DeckCategory = "Pokemon" | "Trainer" | "Energy";

export interface OwnedCard {
  id: string;
  name: string;
  category: DeckCategory;
  basicEnergy: boolean;
  count: number;
  image: string | null;
}

export interface DeckPick {
  cardId: string;
  quantity: number;
  note?: string | null;
}

export interface DeckLine {
  cardId: string;
  name: string;
  image: string | null;
  category: DeckCategory;
  quantity: number;
  note: string | null;
}

export interface OwnedDeck {
  lines: DeckLine[];
  /** Cards from the user's own collection that fit in the suggested deck. */
  have: number;
  /** Cards still needed to reach 60. */
  missing: number;
  viable: boolean;
}

const BASIC_ENERGY = /^(basic\s+)?(grass|fire|water|lightning|psychic|fighting|darkness|metal|fairy)\s+energy$/i;

export function isBasicEnergy(name: string, category: string | null | undefined, energyType?: string | null): boolean {
  if (category !== "Energy") return false;
  if (energyType && /^(basic|normal)$/i.test(energyType)) return true;
  return BASIC_ENERGY.test(name.trim());
}

export function toCategory(category: string | null | undefined): DeckCategory {
  return category === "Trainer" ? "Trainer" : category === "Energy" ? "Energy" : "Pokemon";
}

/**
 * Collapses saved entries (history or binder) into unique cards with how many copies the user owns.
 * An explicit owned quantity (card detail stepper) wins over the number of saved entries.
 */
export function countOwned(
  saved: Pick<SavedCard, "cardId" | "card">[],
  owned?: Record<string, number>,
): { card: CardSummary; count: number }[] {
  const map = new Map<string, { card: CardSummary; count: number }>();
  for (const s of saved) {
    const key = `${s.card.locale}:${s.cardId}`;
    const hit = map.get(key);
    if (hit) hit.count += 1;
    else map.set(key, { card: s.card, count: 1 });
  }
  const list = [...map.values()];
  if (owned) for (const item of list) item.count = owned[item.card.id] ?? item.count;
  return list;
}

/**
 * Turns AI picks into a legal deck made only of owned cards:
 * never more copies than owned, max 4 per card name (Basic Energy exempt), max 60 total.
 */
export function buildOwnedDeck(owned: OwnedCard[], picks: DeckPick[]): OwnedDeck {
  const byId = new Map(owned.map((c) => [c.id, c]));
  const used = new Map<string, number>();
  const perName = new Map<string, number>();
  const lines = new Map<string, DeckLine>();
  let total = 0;

  for (const pick of picks) {
    const card = byId.get(pick.cardId);
    if (!card) continue;
    const wanted = Math.max(0, Math.floor(Number(pick.quantity) || 0));
    const nameKey = card.name.trim().toLowerCase();
    const ownedLeft = card.count - (used.get(card.id) ?? 0);
    const nameLeft = card.basicEnergy ? Infinity : MAX_COPIES - (perName.get(nameKey) ?? 0);
    const qty = Math.min(wanted, ownedLeft, nameLeft, DECK_SIZE - total);
    if (qty <= 0) continue;
    used.set(card.id, (used.get(card.id) ?? 0) + qty);
    perName.set(nameKey, (perName.get(nameKey) ?? 0) + qty);
    total += qty;
    const line = lines.get(card.id);
    if (line) line.quantity += qty;
    else
      lines.set(card.id, {
        cardId: card.id,
        name: card.name,
        image: card.image,
        category: card.category,
        quantity: qty,
        note: pick.note?.trim() || null,
      });
  }

  return { lines: [...lines.values()], have: total, missing: DECK_SIZE - total, viable: total === DECK_SIZE };
}

// ---- Manual deck building (Colecciones → Mazos) ----

export const deckTotal = (cards: Pick<DeckEntry, "quantity">[]) => cards.reduce((n, c) => n + c.quantity, 0);

const nameKey = (name: string) => name.trim().toLowerCase();

/** Most copies this card may have in the deck: 4 per card name (Basic Energy exempt) and 60 cards in total. */
export function maxDeckCopies(cards: DeckEntry[], card: Pick<CardSummary, "id" | "name" | "category">): number {
  const own = cards.find((c) => c.cardId === card.id)?.quantity ?? 0;
  const roomInDeck = DECK_SIZE - (deckTotal(cards) - own);
  if (isBasicEnergy(card.name, card.category)) return Math.max(0, roomInDeck);
  const sameName = cards.filter((c) => c.cardId !== card.id && nameKey(c.card.name) === nameKey(card.name));
  return Math.max(0, Math.min(MAX_COPIES - deckTotal(sameName), roomInDeck));
}

/** Sets one card's copies (clamped to the legal maximum); 0 removes it. */
export function setDeckQuantity(cards: DeckEntry[], entry: Omit<DeckEntry, "quantity">, quantity: number): DeckEntry[] {
  const q = Math.min(Math.max(0, Math.floor(quantity)), maxDeckCopies(cards, entry.card));
  const exists = cards.some((c) => c.cardId === entry.cardId);
  if (q <= 0) return cards.filter((c) => c.cardId !== entry.cardId);
  if (exists) return cards.map((c) => (c.cardId === entry.cardId ? { ...c, quantity: q } : c));
  return [...cards, { ...entry, quantity: q }];
}

/** Applies AI deck lines on top of the current deck: never lowers a chosen count, always stays legal. */
export function mergeDeckLines(
  cards: DeckEntry[],
  lines: Pick<DeckLine, "cardId" | "quantity">[],
  lookup: Map<string, Omit<DeckEntry, "quantity">>,
): DeckEntry[] {
  let next = cards;
  for (const line of lines) {
    const entry = lookup.get(line.cardId);
    if (!entry) continue;
    const current = next.find((c) => c.cardId === line.cardId)?.quantity ?? 0;
    if (line.quantity > current) next = setDeckQuantity(next, entry, line.quantity);
  }
  return next;
}

// ---- Tournament decklists vs. the user's inventory (Colecciones → Mazos → Buscar mazo) ----

export interface InventoryCard {
  id: string;
  name: string;
  count: number;
}

/** Same card name across prints: case, accents, apostrophes and a leading "Basic" on energies don't matter. */
export const cardNameKey = (name: string) =>
  name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’'`]/g, "")
    .replace(/^basic\s+/, "")
    .replace(/\s+/g, " ")
    .trim();

/**
 * How many copies of each deck line the user already owns. The exact print counts first, then any print with the
 * same name (they play the same); each owned copy is used for one line only.
 */
export function compareWithInventory(
  lines: { cardId: string; name: string; qty: number }[],
  inventory: InventoryCard[],
): { owned: number[]; have: number; missing: number; total: number } {
  const left = inventory.map((c) => ({ id: c.id, key: cardNameKey(c.name), n: Math.max(0, Math.floor(c.count)) }));
  const owned = lines.map(() => 0);
  const take = (i: number, match: (c: (typeof left)[number]) => boolean) => {
    for (const c of left) {
      const need = lines[i]!.qty - owned[i]!;
      if (need <= 0) return;
      if (c.n > 0 && match(c)) {
        const used = Math.min(need, c.n);
        c.n -= used;
        owned[i]! += used;
      }
    }
  };
  lines.forEach((l, i) => take(i, (c) => c.id === l.cardId));
  lines.forEach((l, i) => take(i, (c) => c.key === cardNameKey(l.name)));
  const total = lines.reduce((n, l) => n + l.qty, 0);
  const have = owned.reduce((n, x) => n + x, 0);
  return { owned, have, missing: total - have, total };
}
