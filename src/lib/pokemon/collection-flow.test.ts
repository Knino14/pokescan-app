import { describe, expect, it } from "vitest";
import { deckTotal, maxDeckCopies, mergeDeckLines, setDeckQuantity } from "./deck";
import { regionOfDex, subtypeOf } from "./filters";
import { localCollectionName } from "./naming";
import type { CardSummary, DeckEntry } from "./types";

const card = (id: string, name: string, category = "Pokemon", extra: Partial<CardSummary> = {}): CardSummary => ({
  id, locale: "en", name, image: null, setId: "s", setName: "Set", setLogo: null, number: "1", setTotal: 100,
  rarity: null, types: ["Fire"], illustrator: null, hp: null, category, dexId: 6, priceUsd: null, priceEur: null, ...extra,
});
const entry = (c: CardSummary) => ({ cardId: c.id, card: c, language: "EN" as const });

describe("manual deck copies", () => {
  it("allows at most 4 copies of a card name, across different prints", () => {
    const a = card("a", "Charizard ex");
    const b = card("b", "Charizard ex");
    let deck: DeckEntry[] = setDeckQuantity([], entry(a), 3);
    deck = setDeckQuantity(deck, entry(b), 4);
    expect(deck.find((d) => d.cardId === "b")?.quantity).toBe(1);
    expect(maxDeckCopies(deck, a)).toBe(3);
  });

  it("lets Basic Energy go past 4 but never past 60 cards in total", () => {
    const fire = card("e", "Fire Energy", "Energy");
    const other = card("o", "Rare Candy", "Trainer");
    let deck = setDeckQuantity([], entry(other), 4);
    deck = setDeckQuantity(deck, entry(fire), 99);
    expect(deck.find((d) => d.cardId === "e")?.quantity).toBe(56);
    expect(deckTotal(deck)).toBe(60);
  });

  it("removes a card when its count goes to 0", () => {
    const a = card("a", "Pikachu");
    expect(setDeckQuantity(setDeckQuantity([], entry(a), 2), entry(a), 0)).toEqual([]);
  });

  it("AI lines only raise counts and stay legal", () => {
    const a = card("a", "Pikachu");
    const b = card("b", "Raichu");
    const lookup = new Map([a, b].map((c) => [c.id, entry(c)]));
    const deck = mergeDeckLines(setDeckQuantity([], entry(a), 3), [{ cardId: "a", quantity: 1 }, { cardId: "b", quantity: 9 }, { cardId: "zz", quantity: 2 }], lookup);
    expect(deck.map((d) => [d.cardId, d.quantity])).toEqual([["a", 3], ["b", 4]]);
  });
});

describe("picker filters", () => {
  it("classifies subtypes", () => {
    expect(subtypeOf({ name: "Charizard ex", category: "Pokemon", stage: "Stage2" })).toBe("rulebox");
    expect(subtypeOf({ name: "Charmander", category: "Pokemon", stage: "Basic" })).toBe("basic");
    expect(subtypeOf({ name: "Charmeleon", category: "Pokemon", stage: "Stage1" })).toBe("evolution");
    expect(subtypeOf({ name: "Ultra Ball", category: "Trainer", stage: null })).toBe("trainer");
    expect(subtypeOf({ name: "Fire Energy", category: "Energy" })).toBe("energy");
  });
  it("maps Pokédex numbers to regions", () => {
    expect(regionOfDex(151)).toBe("Kanto");
    expect(regionOfDex(197)).toBe("Johto");
    expect(regionOfDex(906)).toBe("Paldea");
    expect(regionOfDex(null)).toBeNull();
  });
});

describe("Nombre recomendado (offline)", () => {
  it("gives a fresh alternative each time", () => {
    const cards = [card("a", "Charizard ex"), card("b", "Charmander")];
    const first = localCollectionName(cards, "binder");
    const second = localCollectionName(cards, "binder", [first]);
    expect(second).not.toBe(first);
    expect(first).toContain("Charizard");
  });
});
