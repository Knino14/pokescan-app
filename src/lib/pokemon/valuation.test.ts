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

describe("Mexican player market estimate", () => {
  it("prices a playable staple with the strongest local markup", () => {
    // $10 × 20 = 200 MXN → ×1.25–1.7 = 250–340 MXN
    expect(mexicoMarketRangeMxn(10, rates, { rarity: "Uncommon", category: "Trainer" })).toMatchObject({ low: 250, high: 340, profile: "staple" });
  });

  it("keeps expensive collector cards close to the dollar conversion", () => {
    // $100 × 20 = 2000 MXN → ×1.05–1.35 = 2100–2700 MXN
    expect(mexicoMarketRangeMxn(100, rates, { rarity: "Special illustration rare" })).toMatchObject({ low: 2100, high: 2700, profile: "rare" });
  });

  it("treats promo sets as promos", () => {
    // $6 × 20 = 120 MXN → ×1.15–1.6 = 140–190 MXN
    expect(mexicoMarketRangeMxn(6, rates, { rarity: "Rare", setId: "svp" })).toMatchObject({ low: 140, high: 190, profile: "promo" });
  });

  it("sells bulk commons at the local per-piece floor", () => {
    expect(mexicoMarketRangeMxn(0.05, rates, { rarity: "Common" })).toMatchObject({ low: 5, high: 15, profile: "bulk" });
  });

  it("has no range without a reference price", () => {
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
