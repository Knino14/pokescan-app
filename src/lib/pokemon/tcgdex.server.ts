import type { CardSummary, Locale, SetChecklistCard, SetDetail, SetSummary } from "./types";
import { FEATURED_SET_IDS, SET_LOGO_FALLBACKS, sortByLocalId } from "./sets";
import { stampVariantsFrom } from "./stamps";

const BASE = "https://api.tcgdex.net/v2";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = any;

export async function tcgdex<T = Raw>(path: string, params?: Record<string, string>): Promise<T | null> {
  const url = new URL(`${BASE}/${path}`);
  if (params) for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(9000), headers: { accept: "application/json" } });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`TCGdex ${res.status}`);
    return (await res.json()) as T;
  } catch (err) {
    console.error("tcgdex fetch failed", url.pathname, err);
    throw err;
  }
}

function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null;
}

function pickTcgplayer(p: Raw | null | undefined): number | null {
  if (!p) return null;
  const order = ["holofoil", "normal", "1st-edition-holofoil", "reverse-holofoil", "1st-edition", "unlimited-holofoil", "unlimited"];
  for (const key of order) {
    const v = p[key];
    if (v && typeof v === "object") {
      const m = num(v.marketPrice) ?? num(v.midPrice);
      if (m) return m;
    }
  }
  for (const v of Object.values(p)) {
    if (v && typeof v === "object") {
      const m = num((v as Raw).marketPrice) ?? num((v as Raw).midPrice);
      if (m) return m;
    }
  }
  return null;
}

function pickCardmarket(p: Raw | null | undefined): number | null {
  if (!p) return null;
  return num(p.trend) ?? num(p.avg) ?? num(p.avg30) ?? num(p["trend-holo"]) ?? num(p["avg-holo"]);
}

export function isPocket(idOrImage: string | undefined | null): boolean {
  if (!idOrImage) return false;
  return idOrImage.includes("/tcgp/") || /^(A\d|B\d|P-A|P-B)/.test(idOrImage);
}

export function normalizeCard(raw: Raw, locale: Locale): CardSummary {
  const set = raw.set ?? {};
  return {
    id: String(raw.id),
    locale,
    name: String(raw.name ?? "Carta"),
    image: raw.image ?? null,
    setId: String(set.id ?? ""),
    setName: String(set.name ?? ""),
    setLogo: set.logo ? `${set.logo}.webp` : (SET_LOGO_FALLBACKS[String(set.id ?? "")] ?? null),
    number: String(raw.localId ?? ""),
    setTotal: num(set.cardCount?.official) ?? num(set.cardCount?.total),
    rarity: raw.rarity ?? null,
    types: Array.isArray(raw.types) ? raw.types : [],
    illustrator: raw.illustrator ?? null,
    hp: num(raw.hp),
    category: raw.category ?? null,
    dexId: Array.isArray(raw.dexId) && raw.dexId.length ? Number(raw.dexId[0]) : null,
    stage: raw.stage ?? null,
    stampVariants: stampVariantsFrom(raw.variants_detailed),
    priceUsd: pickTcgplayer(raw.pricing?.tcgplayer),
    priceEur: pickCardmarket(raw.pricing?.cardmarket),
  };
}

export async function fetchRawCard(id: string, locale: Locale | "es"): Promise<Raw | null> {
  return tcgdex<Raw>(`${locale}/cards/${encodeURIComponent(id)}`);
}

export async function fetchCard(id: string, locale: Locale, opts: { referenceArt?: boolean } = {}): Promise<CardSummary | null> {
  const raw = await fetchRawCard(id, locale);
  if (!raw) return null;
  const card = normalizeCard(raw, locale);
  return opts.referenceArt === false ? card : withReferenceArt(card);
}

/** Japanese prints often have no image yet in TCGdex: borrow the exact same card's English art when it exists. */
export async function withReferenceArt(card: CardSummary): Promise<CardSummary> {
  if (card.locale !== "ja" || card.image) return card;
  const ref = await findReferenceArt(card).catch(() => null);
  return ref ? { ...card, image: ref, imageSource: "en" } : card;
}

/**
 * English artwork of the exact same card (same Pokédex number AND same illustrator, i.e. the same illustration),
 * preferring the print with matching HP and rarity. Returns null rather than guessing when nothing matches.
 */
export async function findReferenceArt(card: CardSummary): Promise<string | null> {
  if (!card.dexId || !card.illustrator) return null;
  const list = (
    await listCards("en", { dexId: `eq:${card.dexId}`, illustrator: card.illustrator, "pagination:itemsPerPage": "12" })
  ).filter((c) => c.image && c.name.length > 0);
  if (!list.length) return null;
  if (list.length === 1) return list[0]!.image ?? null;
  const full = (await Promise.all(list.slice(0, 4).map((c) => fetchCard(c.id, "en").catch(() => null)))).filter(
    (c): c is CardSummary => !!c?.image,
  );
  const rarity = card.rarity?.toLowerCase();
  const pick =
    full.find((c) => c.hp === card.hp && c.rarity?.toLowerCase() === rarity) ??
    full.find((c) => c.hp === card.hp) ??
    full[0];
  return pick?.image ?? null;
}

export interface BriefCard {
  id: string;
  localId: string;
  name: string;
  image?: string;
}

export async function listCards(locale: Locale, params: Record<string, string>): Promise<BriefCard[]> {
  const res = await tcgdex<BriefCard[]>(`${locale}/cards`, params);
  return (res ?? []).filter((c) => !isPocket(c.id) && !isPocket(c.image));
}

function toSetSummary(s: Raw, featured: boolean): SetSummary {
  return {
    id: String(s.id),
    name: String(s.name),
    logo: s.logo ? `${s.logo}.webp` : (SET_LOGO_FALLBACKS[String(s.id)] ?? null),
    symbol: s.symbol ? `${s.symbol}.webp` : null,
    total: num(s.cardCount?.total),
    official: num(s.cardCount?.official),
    releaseDate: typeof s.releaseDate === "string" ? s.releaseDate : null,
    featured,
  };
}

/** Latest physical-TCG sets, with pinned special sets (FEATURED_SET_IDS) first. Logo-less sets are kept when they are full expansions. */
export async function fetchLatestSets(limit: number): Promise<SetSummary[]> {
  const featuredIds = new Set<string>(FEATURED_SET_IDS);
  const [res, ...pinned] = await Promise.all([
    tcgdex<Raw[]>("en/sets", {
      "sort:field": "releaseDate",
      "sort:order": "DESC",
      "pagination:itemsPerPage": "40",
    }),
    ...FEATURED_SET_IDS.map((id) => tcgdex<Raw>(`en/sets/${id}`).catch(() => null)),
  ]);
  const featured = pinned.filter((s): s is Raw => !!s).map((s) => toSetSummary(s, true));
  const latest = (res ?? [])
    .filter((s) => !featuredIds.has(String(s.id)) && !isPocket(s.id) && (s.logo || (num(s.cardCount?.official) ?? 0) >= 60))
    .slice(0, Math.max(0, limit - featured.length))
    .map((s) => toSetSummary(s, false));
  return [...featured, ...latest];
}

export async function fetchSetDetail(id: string): Promise<SetDetail | null> {
  const raw = await tcgdex<Raw>(`en/sets/${encodeURIComponent(id)}`);
  if (!raw || isPocket(raw.id)) return null;
  const cards: SetChecklistCard[] = (Array.isArray(raw.cards) ? raw.cards : [])
    .filter((c: Raw) => c && c.id)
    .map((c: Raw) => ({ id: String(c.id), localId: String(c.localId ?? ""), name: String(c.name ?? ""), image: c.image ?? null }));
  return {
    set: { ...toSetSummary(raw, FEATURED_SET_IDS.includes(String(raw.id) as never)), serieName: raw.serie?.name ?? null },
    cards: sortByLocalId(cards),
  };
}

/** Finds the same print in another language: same Pokédex number + illustrator, preferring same rarity. */
export async function findCounterpart(card: CardSummary, target: Locale): Promise<CardSummary | null> {
  if (!card.dexId || !card.illustrator) return null;
  const list = await listCards(target, {
    dexId: `eq:${card.dexId}`,
    illustrator: card.illustrator,
    "pagination:itemsPerPage": "12",
  }).catch(() => []);
  if (!list.length) return null;
  const full = (
    await Promise.all(list.slice(0, 4).map((c) => fetchCard(c.id, target).catch(() => null)))
  ).filter((c): c is CardSummary => !!c);
  const rarity = card.rarity?.toLowerCase();
  return full.find((c) => c.rarity?.toLowerCase() === rarity && c.priceEur) ?? full.find((c) => c.rarity?.toLowerCase() === rarity) ?? full[0] ?? null;
}
