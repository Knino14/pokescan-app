// Mercado Libre MX public search. Since 2025 ML answers this endpoint with 403 for most callers;
// when that happens we remember it for a while so card details don't wait on a refused request.
import type { MlListing } from "./mlmarket";

const SEARCH = "https://api.mercadolibre.com/sites/MLM/search";
let blockedUntil = 0;

export async function fetchMlListings(query: string): Promise<{ listings: MlListing[]; status: "ok" | "blocked" | "error" }> {
  if (Date.now() < blockedUntil) return { listings: [], status: "blocked" };
  const url = new URL(SEARCH);
  url.searchParams.set("q", query);
  url.searchParams.set("limit", "15");
  const headers: Record<string, string> = { accept: "application/json" };
  const token = process.env["MERCADOLIBRE_ACCESS_TOKEN"];
  if (token) headers["authorization"] = `Bearer ${token}`;
  try {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(3500) });
    if (res.status === 401 || res.status === 403) {
      blockedUntil = Date.now() + 10 * 60 * 1000;
      return { listings: [], status: "blocked" };
    }
    if (!res.ok) return { listings: [], status: "error" };
    const json = (await res.json()) as { results?: { title?: string; price?: number; currency_id?: string }[] };
    const listings = (json.results ?? []).map((r) => ({ title: String(r.title ?? ""), price: Number(r.price), currency: String(r.currency_id ?? "") }));
    return { listings, status: "ok" };
  } catch (err) {
    console.error("mercadolibre search failed", err);
    return { listings: [], status: "error" };
  }
}
