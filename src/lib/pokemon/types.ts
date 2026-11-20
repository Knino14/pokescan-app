import type { StampKind } from "./stamps";
export type Locale = "en" | "ja";

export type LangCode = "EN" | "JP" | "ES" | "FR" | "DE" | "IT" | "PT" | "KO" | "ZH";

export type Currency = "MXN" | "USD" | "EUR" | "JPY";

export type PriceSource = "tcgplayer" | "cardmarket";

/** Units of each currency per 1 USD. */
export type Rates = Record<Currency, number>;

/** Normalized card snapshot stored in history/collections. */
export interface CardSummary {
  id: string;
  locale: Locale;
  name: string;
  /** Base asset URL without quality suffix, or a small JPEG data URL of the user's own scan photo. */
  image: string | null;
  /** Where `image` comes from when it is not this print's own art: the same card's English art, or the scan photo. */
  imageSource?: "en" | "photo" | null;
  setId: string;
  setName: string;
  setLogo: string | null;
  number: string;
  setTotal: number | null;
  rarity: string | null;
  types: string[];
  illustrator: string | null;
  hp: number | null;
  category: string | null;
  dexId: number | null;
  /** TCGdex stage ("Basic", "Stage1", "VMAX"…); missing on older saved snapshots. */
  stage?: string | null;
  /** Stamp on the user's own copy (read from the photo when scanning); absent/null = regular print. */
  stamp?: StampKind | null;
  /** Stamped editions TCGdex lists for this print (Pre-release, Staff, Pokémon Center…); missing on older snapshots. */
  stampVariants?: StampKind[];
  /** TCGplayer market price (USD). */
  priceUsd: number | null;
  /** Cardmarket trend price (EUR). */
  priceEur: number | null;
}

export interface SetSummary {
  id: string;
  name: string;
  logo: string | null;
  symbol: string | null;
  total: number | null;
  official: number | null;
  releaseDate: string | null;
  /** Pinned special expansions (e.g. 30th Anniversary). */
  featured: boolean;
}

/** Minimal checklist entry for a set; full details are loaded in batches. */
export interface SetChecklistCard {
  id: string;
  localId: string;
  name: string;
  image: string | null;
}

export interface SetDetail {
  set: SetSummary & { serieName: string | null };
  cards: SetChecklistCard[];
}

export interface ArtistFeature {
  name: string;
  query: string;
  cover: CardSummary | null;
}

export interface HomeFeed {
  sets: SetSummary[];
  trending: CardSummary[];
  artists: ArtistFeature[];
}

export interface PriceRow {
  lang: LangCode;
  source: "TCGplayer" | "Cardmarket";
  amount: number | null;
  unit: "USD" | "EUR";
  localName: string | null;
  cardId: string | null;
}

export interface PriceComparison {
  rows: PriceRow[];
}

export interface ScanResult {
  card: CardSummary | null;
  language: LangCode;
  confidence: number;
  detected: { name: string; number: string | null; setName: string | null; rarity: string | null; foil: string | null; stamp: StampKind | null };
  error: string | null;
  /** EN/ES/JP price rows fetched alongside the match, so the detail view opens without another request. */
  comparison?: PriceComparison | null;
}

export interface SavedCard {
  id: string;
  cardId: string;
  card: CardSummary;
  language: LangCode;
  createdAt: string;
}

export interface Binder {
  id: string;
  name: string;
  createdAt: string;
  /** Cover art: an https card image or a small JPEG data URL; null = stacked card previews. */
  cover?: string | null;
  cards: SavedCard[];
}

/** One card line in a saved deck. */
export interface DeckEntry {
  cardId: string;
  card: CardSummary;
  language: LangCode;
  quantity: number;
}

export interface Deck {
  id: string;
  name: string;
  cover: string | null;
  createdAt: string;
  updatedAt: string;
  cards: DeckEntry[];
}

/** One search result from the TCGdex catalog (name / collector-number search). */
export interface CatalogHit {
  id: string;
  name: string;
  number: string;
  setId: string;
  setName: string;
  image: string | null;
}
