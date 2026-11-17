import { describe, expect, it } from "vitest";
import { buildOwnedDeck, countOwned, isBasicEnergy, type OwnedCard } from "./deck";
import type { CardSummary } from "./types";

const owned = (id: string, name: string, count: number, extra: Partial<OwnedCard> = {}): OwnedCard => ({
  id,
  name,
  count,
  category: "Pokemon",
  basicEnergy: false,
  image: null,
  ...extra,
});

describe("buildOwnedDeck", () => {
  it("reports how many of the 60 cards the user already has", () => {
    const deck = buildOwnedDeck([owned("a", "Pikachu", 4), owned("b", "Raichu", 2)], [
      { cardId: "a", quantity: 4 },
      { cardId: "b", quantity: 2 },
    ]);
    expect(deck.have).toBe(6);
    expect(deck.missing).toBe(54);
    expect(deck.viable).toBe(false);
  });

  it("never uses more copies than the user owns", () => {
    const deck = buildOwnedDeck([owned("a", "Pikachu", 1)], [{ cardId: "a", quantity: 4 }]);
    expect(deck.have).toBe(1);
  });

  it("caps cards with the same name at 4 copies, across different prints", () => {
    const deck = buildOwnedDeck([owned("a", "Charizard ex", 3), owned("b", "Charizard ex", 3)], [
      { cardId: "a", quantity: 3 },
      { cardId: "b", quantity: 3 },
    ]);
    expect(deck.have).toBe(4);
  });

  it("lets Basic Energy exceed 4 copies", () => {
    const fire = owned("e", "Fire Energy", 12, { category: "Energy", basicEnergy: true });
    expect(buildOwnedDeck([fire], [{ cardId: "e", quantity: 12 }]).have).toBe(12);
  });

  it("ignores cards the user does not own", () => {
    expect(buildOwnedDeck([owned("a", "Pikachu", 2)], [{ cardId: "zzz", quantity: 4 }]).have).toBe(0);
  });

  it("is viable only at exactly 60 cards and never goes over", () => {
    const fire = owned("e", "Fire Energy", 70, { category: "Energy", basicEnergy: true });
    const deck = buildOwnedDeck([fire], [{ cardId: "e", quantity: 70 }]);
    expect(deck.have).toBe(60);
    expect(deck.missing).toBe(0);
    expect(deck.viable).toBe(true);
  });
});

describe("helpers", () => {
  it("detects Basic Energy by name or energy type", () => {
    expect(isBasicEnergy("Basic Water Energy", "Energy")).toBe(true);
    expect(isBasicEnergy("Jet Energy", "Energy", "Special")).toBe(false);
    expect(isBasicEnergy("Fire Energy", "Pokemon")).toBe(false);
  });

  it("counts duplicate saved cards as copies", () => {
    const card = { id: "a", locale: "en" } as CardSummary;
    expect(countOwned([{ cardId: "a", card }, { cardId: "a", card }])).toEqual([{ card, count: 2 }]);
  });
});
