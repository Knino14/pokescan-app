import { describe, expect, it } from "vitest";
import { extractMxnPrices, snippetQueries, summarizeSnippets } from "./mxsnippets";

describe("MXN prices in search snippets", () => {
  it("reads peso amounts in the usual Mexican formats", () => {
    expect(extractMxnPrices("Charizard ex 199/165 $1,250 MXN, envío gratis")).toEqual([1250]);
    expect(extractMxnPrices("Precio: 450 pesos")).toEqual([450]);
    expect(extractMxnPrices("MXN 2,000.00 o mejor oferta")).toEqual([2000]);
    expect(extractMxnPrices("$ 900")).toEqual([900]);
  });

  it("skips dollar prices and the collector number", () => {
    expect(extractMxnPrices("US$45 or USD 50 · 199/165")).toEqual([]);
  });

  it("builds one Facebook Marketplace and one Mercado Libre search", () => {
    const qs = snippetQueries({ name: "Charizard ex", number: "199", setTotal: 165 });
    expect(qs.map((q) => q.q)).toEqual([
      '"Charizard ex" "199/165" pokemon MXN site:facebook.com/marketplace',
      '"Charizard ex" "199/165" pokemon MXN site:mercadolibre.com.mx',
    ]);
  });

  it("only counts snippets about this card and print, without lots", () => {
    const range = summarizeSnippets(
      [
        { title: "Charizard ex 199/165 SIR", text: "$1,200 MXN", url: "a" },
        { title: "Charizard ex 199/165", text: "Vendo en $1,500", url: "b" },
        { title: "Charizard ex 006/165", text: "$80", url: "c" },
        { title: "Lote Charizard ex 199/165", text: "$5,000", url: "d" },
        { title: "Pikachu 025/165", text: "$300", url: "e" },
      ],
      { name: "Charizard ex", number: "199" },
    );
    expect(range).toEqual({ min: 1200, max: 1500, median: 1350, count: 2 });
  });
});
