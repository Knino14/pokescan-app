import { describe, expect, it } from "vitest";
import { rarityLabel, rarityMark } from "./labels";
import { SET_LOGO_FALLBACKS } from "./sets";

describe("official rarity symbols", () => {
  it("shows a circle for Common and a diamond for Uncommon (Infrecuente)", () => {
    expect(rarityMark("Common")).toEqual({ glyph: "●", tone: "plain" });
    expect(rarityMark("Uncommon")).toEqual({ glyph: "◆", tone: "plain" });
    expect(rarityLabel("Uncommon")).toBe("Infrecuente");
  });

  it("shows a single star for Rare and Rare Holo", () => {
    expect(rarityMark("Rare")).toEqual({ glyph: "★", tone: "plain" });
    expect(rarityMark("Rare Holo")).toEqual({ glyph: "★", tone: "plain" });
  });

  it("shows silver double stars for Double Rare, ex and V cards", () => {
    expect(rarityMark("Double rare")).toEqual({ glyph: "☆☆", tone: "silver" });
    expect(rarityMark("Holo Rare V")).toEqual({ glyph: "☆☆", tone: "silver" });
    expect(rarityMark("Rare", "Charizard ex")).toEqual({ glyph: "☆☆", tone: "silver" });
  });

  it("shows gold stars for Illustration, Special Illustration, Secret and Hyper rares", () => {
    expect(rarityMark("Illustration rare")).toEqual({ glyph: "★", tone: "gold" });
    expect(rarityMark("Special illustration rare")).toEqual({ glyph: "★★", tone: "gold" });
    expect(rarityMark("Secret Rare")).toEqual({ glyph: "★★", tone: "gold" });
    expect(rarityMark("Hyper rare")).toEqual({ glyph: "★★★", tone: "gold" });
  });

  it("shows nothing without a rarity", () => {
    expect(rarityMark(null)).toBeNull();
  });
});

describe("set logo fallbacks", () => {
  it("has official logos for 30th Celebration and Delta Reign", () => {
    expect(SET_LOGO_FALLBACKS["30th"]).toMatch(/30th\/logo\.png$/);
    expect(SET_LOGO_FALLBACKS["me06"]).toMatch(/delta-reign-logo\.webp$/);
  });
});
