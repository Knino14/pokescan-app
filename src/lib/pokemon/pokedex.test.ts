import { describe, expect, it } from "vitest";
import { cleanFlavorText, pokedexIdForCard, regionFromGeneration, toPokedexEntry } from "./pokedex";

describe("Ficha Pokédex", () => {
  it("maps the debut generation to its region in Spanish", () => {
    expect(regionFromGeneration("generation-ii")).toBe("Johto");
    expect(regionFromGeneration("generation-v")).toBe("Teselia");
    expect(regionFromGeneration("generation-ix")).toBe("Paldea");
  });

  it("converts PokéAPI height and weight to meters and kg and picks Spanish texts", () => {
    const entry = toPokedexEntry(
      { id: 197, height: 10, weight: 270 },
      {
        id: 197,
        names: [{ name: "Umbreon", language: { name: "en" } }, { name: "Umbreon", language: { name: "es" } }],
        genera: [{ genus: "Moonlight Pokémon", language: { name: "en" } }, { genus: "Pokémon Luz Lunar", language: { name: "es" } }],
        flavor_text_entries: [
          { flavor_text: "Old text", language: { name: "es" } },
          { flavor_text: "English", language: { name: "en" } },
          { flavor_text: "Cuando se enfada,\nsuda\fveneno.", language: { name: "es" } },
        ],
        generation: { name: "generation-ii" },
      },
    );
    expect(entry).toEqual({
      id: 197,
      name: "Umbreon",
      region: "Johto",
      category: "Pokémon Luz Lunar",
      heightM: 1,
      weightKg: 27,
      flavor: "Cuando se enfada, suda veneno.",
    });
  });

  it("cleans soft hyphens and line breaks from game text", () => {
    expect(cleanFlavorText("Pokémon de ti\u00ad\npo agua")).toBe("Pokémon de tipo agua");
  });

  it("hides the Ficha for Trainer and Energy cards", () => {
    expect(pokedexIdForCard({ dexId: 197, category: "Pokemon" })).toBe(197);
    expect(pokedexIdForCard({ dexId: null, category: "Trainer" })).toBeNull();
    expect(pokedexIdForCard({ dexId: null, category: "Energy" })).toBeNull();
  });
});
