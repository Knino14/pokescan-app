import { describe, expect, it } from "vitest";
import { collectionValueUsd, mexicoMarketRangeMxn, ownedQty } from "./pricing";
import { countOwned } from "./deck";
import { holoTier } from "./holo";
import type { CardSummary } from "./types";

const rates = { USD: 1, MXN: 20, EUR: 0.8, JPY: 150 };
const card = (id: string, priceUsd: number) => ({ id, locale: "en", priceUsd, priceEur: null }) as unknown as CardSummary;

describe("owned quantities and valuation", () => {
  it("counts a card without an explicit quantity as 1 copy", () => {
    expect(ownedQty({}, "a")).toBe(1);
    expect(ownedQty({ a: 3 }, "a")).toBe(3);
  });

  it("multiplies a binder's card value by the copies owned", () => {
    const entries = [{ cardId: "a", card: card("a", 10) }, { cardId: "b", card: card("b", 5) }];
    expect(collectionValueUsd(entries, { a: 3 }, "tcgplayer", rates)).toBe(35);
  });

  it("counts a card placed in two binders only once in the portfolio total", () => {
    const binderA = [{ cardId: "a", card: card("a", 10) }];
    const binderB = [{ cardId: "a", card: card("a", 10) }, { cardId: "b", card: card("b", 5) }];
    expect(collectionValueUsd([...binderA, ...binderB], { a: 1 }, "tcgplayer", rates)).toBe(15);
  });

  it("passes the owned quantity to the deck builder instead of the number of saves", () => {
    const saved = [{ cardId: "a", card: card("a", 1) }, { cardId: "a", card: card("a", 1) }];
    expect(countOwned(saved)[0]?.count).toBe(2);
    expect(countOwned(saved, { a: 4 })[0]?.count).toBe(4);
  });
});

describe("Mexican secondary market estimate", () => {
  it("prices above the straight USD→MXN conversion", () => {
    // $10 × 20 = 200 MXN → 220–290 MXN
    expect(mexicoMarketRangeMxn(10, rates)).toEqual({ low: 220, high: 290 });
  });

  it("has a minimum range for bulk cards and none without a reference price", () => {
    expect(mexicoMarketRangeMxn(0.05, rates)).toEqual({ low: 5, high: 15 });
    expect(mexicoMarketRangeMxn(null, rates)).toBeNull();
  });
});

describe("holo tier by rarity", () => {
  it("gives common and uncommon cards no foil", () => {
    expect(holoTier("Common", "Pidgey")).toBe("none");
    expect(holoTier("Uncommon", "Pidgeotto")).toBe("none");
  });

  it("gives standard holo rares the subtle sheen", () => {
    expect(holoTier("Rare Holo", "Charizard")).toBe("holo");
    expect(holoTier("Rare", "Pikachu")).toBe("holo");
  });

  it("gives ex / V / VMAX / full art / SIR cards the rich foil", () => {
    expect(holoTier("Double Rare", "Charizard ex")).toBe("premium");
    expect(holoTier("Rare", "Pikachu VMAX")).toBe("premium");
    expect(holoTier("Special illustration rare", "Mew ex")).toBe("premium");
    expect(holoTier("Rare", "Boss", "Full Art")).toBe("premium");
  });

  it("respects a scanned non-holo finish", () => {
    expect(holoTier("Rare", "Pikachu", "Non-holo")).toBe("none");
  });
});
