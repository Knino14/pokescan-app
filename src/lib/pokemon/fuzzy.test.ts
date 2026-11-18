import { describe, expect, it } from "vitest";
import { levenshtein, suggestName, suggestQuery } from "./fuzzy";

const NAMES = ["Pikachu", "Raichu", "Charizard", "Charmander", "Mr. Mime", "Umbreon", "Mew", "Mewtwo"];

describe("¿Quisiste decir…?", () => {
  it("measures edit distance", () => {
    expect(levenshtein("pikacjo", "pikachu")).toBe(2);
    expect(levenshtein("charisar", "charizard")).toBe(2);
  });

  it("corrects the examples from the brief", () => {
    expect(suggestQuery("Pikacjo", NAMES)).toBe("Pikachu");
    expect(suggestQuery("Charisar", NAMES)).toBe("Charizard");
  });

  it("keeps the rest of the query when one word is misspelled", () => {
    expect(suggestQuery("charisar ex 199/165", NAMES)).toBe("Charizard ex 199/165");
    expect(suggestQuery("mr mine", NAMES)).toBe("Mr. Mime");
  });

  it("does not suggest for exact names or unrelated words", () => {
    expect(suggestName("Pikachu", NAMES)).toBeNull();
    expect(suggestQuery("zzzzzz", NAMES)).toBeNull();
  });
});
