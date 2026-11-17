import { describe, expect, it } from "vitest";
import { cardValueUsd, convertUsd, portfolioValueUsd } from "./pricing";
import { normalizeLang } from "./labels";

const rates = { USD: 1, MXN: 20, EUR: 0.8, JPY: 150 };

describe("card pricing", () => {
  it("uses TCGplayer price when TCGplayer is the preferred source", () => {
    expect(cardValueUsd({ priceUsd: 100, priceEur: 40 }, "tcgplayer", rates)).toBe(100);
  });

  it("uses Cardmarket price converted from EUR when Cardmarket is preferred", () => {
    expect(cardValueUsd({ priceUsd: 100, priceEur: 40 }, "cardmarket", rates)).toBe(50);
  });

  it("falls back to the other source when the preferred one has no price", () => {
    expect(cardValueUsd({ priceUsd: null, priceEur: 40 }, "tcgplayer", rates)).toBe(50);
    expect(cardValueUsd({ priceUsd: 12, priceEur: null }, "cardmarket", rates)).toBe(12);
  });

  it("converts USD to MXN with the live rate", () => {
    expect(convertUsd(10, "MXN", rates)).toBe(200);
  });

  it("sums portfolio value skipping cards without price", () => {
    expect(
      portfolioValueUsd([{ priceUsd: 10, priceEur: null }, { priceUsd: null, priceEur: null }, { priceUsd: 5, priceEur: null }], "tcgplayer", rates),
    ).toBe(15);
  });
});

describe("language detection", () => {
  it("maps Japanese codes to JP", () => {
    expect(normalizeLang("ja")).toBe("JP");
    expect(normalizeLang("Japanese")).toBe("JP");
  });
  it("defaults to EN when unknown", () => {
    expect(normalizeLang("")).toBe("EN");
  });
});
