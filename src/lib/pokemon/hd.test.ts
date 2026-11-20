import { describe, expect, it } from "vitest";
import { cardImage, hdCandidates } from "./labels";

const BASE = "https://assets.tcgdex.net/en/swsh/swshp/SWSH199";

describe("HD artwork for the exact card", () => {
  it("tries high.webp, then high.png, then high.jpg of the same card", () => {
    expect(hdCandidates(BASE)).toEqual([`${BASE}/high.webp`, `${BASE}/high.png`, `${BASE}/high.jpg`]);
  });

  it("has nothing above the standard image for a scan photo or a missing image", () => {
    expect(hdCandidates("data:image/jpeg;base64,AAAA")).toEqual([]);
    expect(hdCandidates(null)).toEqual([]);
  });

  it("shows a scan photo as-is instead of building a TCGdex URL", () => {
    expect(cardImage("data:image/jpeg;base64,AAAA", "low")).toBe("data:image/jpeg;base64,AAAA");
    expect(cardImage(BASE, "low")).toBe(`${BASE}/low.webp`);
  });

  it("shows a finished image file (Limitless decklist art) as-is", () => {
    const url = "https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpci/MEE/MEE_013_R_EN_SM.png";
    expect(cardImage(url, "low")).toBe(url);
    expect(hdCandidates(url)).toEqual([]);
  });
});
