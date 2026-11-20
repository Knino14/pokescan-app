import { describe, expect, it } from "vitest";
import { stampVariantsFrom, toStampKind } from "./stamps";

describe("stamped editions", () => {
  it("reads the six special editions the scanner looks for", () => {
    expect(toStampKind("Play! Pokémon League")).toBe("league");
    expect(toStampKind("Prize Pack")).toBe("prize-pack");
    expect(toStampKind("Pre-release")).toBe("prerelease");
    expect(toStampKind("Pokémon Center")).toBe("pokemon-center");
    expect(toStampKind("Staff")).toBe("staff");
    expect(toStampKind("World Championships 2023")).toBe("worlds");
  });

  it("treats an empty or 'none' answer as no stamp", () => {
    expect(toStampKind(null)).toBeNull();
    expect(toStampKind("none")).toBeNull();
    expect(toStampKind("")).toBeNull();
  });

  it("collects the stamped editions TCGdex lists for a print", () => {
    const variants = [
      { type: "holo", stamp: ["set-logo"] },
      { type: "holo", stamp: ["set-logo", "staff"] },
      { type: "normal", stamp: ["worlds-2023", "top-eight"] },
      { type: "holo" },
    ];
    expect(stampVariantsFrom(variants)).toEqual(["prerelease", "staff", "worlds"]);
    expect(stampVariantsFrom(undefined)).toEqual([]);
  });
});

import { matchesStamp } from "./stamps";

describe("Sellos / Ediciones especiales filter", () => {
  it("keeps every card when no stamp filter is chosen", () => {
    expect(matchesStamp([], "all")).toBe(true);
  });
  it("'any' keeps only stamped cards", () => {
    expect(matchesStamp(["league"], "any")).toBe(true);
    expect(matchesStamp([null], "any")).toBe(false);
  });
  it("a specific stamp keeps only that edition", () => {
    expect(matchesStamp(["staff", "prerelease"], "staff")).toBe(true);
    expect(matchesStamp(["league"], "prize-pack")).toBe(false);
  });
});
