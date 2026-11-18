import { describe, expect, it } from "vitest";
import { normCollectorNumber, parseCardQuery } from "./search";
import { ebaySoldUrl, priceChartingUrl } from "./market";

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
});
