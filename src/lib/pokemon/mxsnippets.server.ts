// Fetches public search-result snippets for the Mexico market lookup.
// With a linked Firecrawl connection (FIRECRAWL_API_KEY) its search API is used; otherwise DuckDuckGo's HTML page,
// which often answers automated requests with a bot check — that is remembered for 10 minutes so card details
// don't wait on it, and the app falls back to the local estimate.
import type { Snippet } from "./mxsnippets";

let ddgBlockedUntil = 0;

const strip = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();

async function firecrawlSearch(query: string, key: string): Promise<Snippet[]> {
  const gateway = key.startsWith("lovc_");
  const lovable = process.env["LOVABLE_API_KEY"];
  if (gateway && !lovable) throw new Error("LOVABLE_API_KEY missing for Firecrawl gateway");
  const url = gateway ? "https://connector-gateway.lovable.dev/firecrawl/v2/search" : "https://api.firecrawl.dev/v2/search";
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (gateway) {
    headers["Authorization"] = `Bearer ${lovable}`;
    headers["X-Connection-Api-Key"] = key;
  } else headers["Authorization"] = `Bearer ${key}`;
  const res = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify({ query, limit: 10, country: "MX", lang: "es" }),
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) throw new Error(`Firecrawl search ${res.status}: ${(await res.text().catch(() => "")).slice(0, 200)}`);
  const json = (await res.json()) as { data?: { web?: { url?: string; title?: string; description?: string }[] } };
  return (json.data?.web ?? []).map((r) => ({ title: String(r.title ?? ""), text: String(r.description ?? ""), url: String(r.url ?? "") }));
}

async function duckDuckGoSearch(query: string): Promise<Snippet[] | null> {
  if (Date.now() < ddgBlockedUntil) return null;
  const url = new URL("https://html.duckduckgo.com/html/");
  url.searchParams.set("q", query);
  url.searchParams.set("kl", "mx-es");
  const res = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
      "Accept-Language": "es-MX,es;q=0.9",
    },
    signal: AbortSignal.timeout(4000),
  });
  const html = await res.text();
  if (res.status !== 200 || /anomaly|challenge/i.test(html.slice(0, 20000))) {
    ddgBlockedUntil = Date.now() + 10 * 60 * 1000;
    return null;
  }
  const out: Snippet[] = [];
  const blocks = html.split(/<div class="result results_links/).slice(1);
  for (const b of blocks) {
    if (b.includes("ad_domain")) continue; // sponsored result
    const title = b.match(/class="result__a"[^>]*>([\s\S]*?)<\/a>/)?.[1] ?? "";
    const text = b.match(/class="result__snippet"[^>]*>([\s\S]*?)<\/a>/)?.[1] ?? "";
    const href = b.match(/class="result__a"[^>]*href="([^"]+)"/)?.[1] ?? "";
    out.push({ title: strip(title), text: strip(text), url: href });
  }
  return out;
}

/** Snippets for one query; `status` says whether a search engine actually answered. */
export async function searchSnippets(query: string): Promise<{ snippets: Snippet[]; status: "ok" | "blocked" | "error" }> {
  const key = process.env["FIRECRAWL_API_KEY"]?.trim();
  try {
    if (key) return { snippets: await firecrawlSearch(query, key), status: "ok" };
    const ddg = await duckDuckGoSearch(query);
    return ddg ? { snippets: ddg, status: "ok" } : { snippets: [], status: "blocked" };
  } catch (err) {
    console.error("mx snippet search failed", (err as Error)?.message);
    return { snippets: [], status: "error" };
  }
}
