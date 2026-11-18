import { describe, expect, it } from "vitest";
import { mlQuery, summarizeListings } from "./mlmarket";

const l = (title: string, price: number, currency = "MXN") => ({ title, price, currency });

describe("Mercado Libre MX range", () => {
  it("builds the search with name, number and printed language", () => {
    expect(mlQuery({ name: "Charizard ex", number: "199", setTotal: 165 }, "JP")).toBe("pokemon Charizard ex 199/165 japones");
  });

  it("drops lots, sealed product, digital codes and non-MXN listings", () => {
    const r = summarizeListings(
      [
        l("Charizard ex 199/165 Pokemon 151", 2000),
        l("Charizard ex 199/165 SIR inglés", 2400),
        l("Lote 50 cartas Pokemon Charizard", 300),
        l("Lata Charizard ex Pokemon", 450),
        l("Código online Charizard ex", 20),
        l("Charizard ex 199/165", 120, "USD"),
      ],
      "Charizard ex",
    );
    expect(r).toEqual({ min: 2000, max: 2400, median: 2200, count: 2 });
  });

  it("removes price outliers around the median", () => {
    const r = summarizeListings(
      [l("Pikachu 25", 100), l("Pikachu 25", 120), l("Pikachu 25", 140), l("Pikachu 25 graded", 5000), l("Pikachu 25", 10)],
      "Pikachu",
    );
    expect(r).toEqual({ min: 100, max: 140, median: 120, count: 3 });
  });

  it("returns null when nothing usable is listed", () => {
    expect(summarizeListings([l("Lote pokemon", 200)], "Pikachu")).toBeNull();
  });
});
