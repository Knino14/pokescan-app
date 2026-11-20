import { describe, expect, it } from "vitest";
import { normCollectorNumber, parseCardQuery } from "./search";
import { ebaySoldUrl, facebookMarketplaceUrl, mercadoLibreUrl, priceChartingUrl } from "./market";

describe("quick search parsing", () => {
  it("searches by name only", () => {
    expect(parseCardQuery("Charizard ex")).toEqual({ name: "Charizard ex", number: null, total: null, typed: null });
  });

  it("splits a name and a collector number with set size", () => {
    expect(parseCardQuery("charizard 199/165")).toEqual({ name: "charizard", number: "199", total: "165", typed: "199" });
  });

  it("accepts a number on its own, with leading zeros or a prefix", () => {
    expect(parseCardQuery("006/165")).toMatchObject({ name: null, number: "6", total: "165" });
    expect(parseCardQuery("#TG05")).toMatchObject({ name: null, number: "TG5", total: null, typed: "TG05" });
  });

  it("normalizes collector numbers the same way for comparison", () => {
    expect(normCollectorNumber("006")).toBe(normCollectorNumber("6"));
  });
});

describe("market links", () => {
  const card = { name: "Charizard ex", number: "199", setTotal: 165 };
  it("opens eBay sold listings", () => {
    expect(ebaySoldUrl(card, "EN")).toContain("LH_Sold=1");
    expect(ebaySoldUrl(card, "EN")).toContain(encodeURIComponent("199/165"));
  });
  it("marks Japanese prints on PriceCharting", () => {
    expect(priceChartingUrl(card, "JP")).toContain("japanese");
  });
  it("builds working, fully encoded links for all three stores", () => {
    expect(mercadoLibreUrl(card, "ES")).toBe("https://listado.mercadolibre.com.mx/pokemon-charizard-ex-199-165-espanol");
    expect(ebaySoldUrl(card, "EN")).toBe("https://www.ebay.com/sch/i.html?_nkw=pokemon%20Charizard%20ex%20199%2F165%20english&LH_Sold=1&LH_Complete=1");
    expect(priceChartingUrl(card, "EN")).toBe("https://www.pricecharting.com/search-products?q=pokemon%20Charizard%20ex%20199%2F165&type=prices");
  });
  it("encodes names with symbols", () => {
    const odd = { name: "Farfetch'd & Mr. Mime δ", number: "TG05", setTotal: null };
    expect(mercadoLibreUrl(odd, "EN")).toBe("https://listado.mercadolibre.com.mx/pokemon-farfetch-d-mr-mime-tg05-ingles");
    expect(new URL(ebaySoldUrl(odd, "EN")).searchParams.get("_nkw")).toBe("pokemon Farfetch'd & Mr. Mime δ TG05 english");
  });
});

describe("Facebook Marketplace quick search", () => {
  it("searches Marketplace for the card name and collector number", () => {
    expect(facebookMarketplaceUrl({ name: "Charizard ex", number: "199", setTotal: 165 }, "EN")).toBe(
      `https://www.facebook.com/marketplace/search/?query=${encodeURIComponent("pokemon Charizard ex 199/165")}`,
    );
  });
});
