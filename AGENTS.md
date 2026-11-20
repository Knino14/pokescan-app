<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Card catalog and prices come from TCGdex (api.tcgdex.net) via server-only helpers in `src/lib/pokemon/tcgdex.server.ts`; pokemontcg.io was unreachable and TCGdex also covers Japanese/Spanish prints.
- All card data is normalized to `CardSummary` (`src/lib/pokemon/types.ts`) and stored as a JSON snapshot in `scans` / `collection_cards`, so history renders without re-fetching.
- Price math (source fallback, currency conversion) lives only in `src/lib/pokemon/pricing.ts` and is covered by `pricing.test.ts`.
- `useLibrary()` is the single data API for history/binders: guest mode uses localStorage with demo seed, signed-in mode uses the database with RLS; UI must not branch on mode for CRUD.
- All AI calls (card recognition in `scanCard`, deck advice in `recommendDeckFn`) go through `src/lib/ai/gemini.server.ts`, calling Google's Gemini REST API directly with the user's `GEMINI_API_KEY` (user's choice; no key-prefix validation since service-account keys start with `AQ.`); both require sign-in, guests get a simulated demo scan / sign-in prompt to avoid unauthenticated AI spend.
- `geminiJson` rotates `GEMINI_MODELS` (Flash-Lite first; order from tested `src/lib/ai/model-order.ts`): a model answering 429/5xx gets a short cooldown so concurrent scans start on a free model, 404 models are skipped per server instance, at most two rounds with jittered pause; no `thinkingConfig`; only real 500/503 may be reported as "saturado", since false overload errors were the user's main complaint.
- Deck legality (60 cards, 4-copy limit, owned-copies cap) is computed in `src/lib/pokemon/deck.ts` (tested in `deck.test.ts`), never trusted from the AI output.
- PWA is manifest-only (no service worker) — installable, not offline.
- Set explorer (`/expansion/$id`) loads the checklist from one TCGdex set request, then fetches rarity/prices in batches of 20 via `getCardsByIds` (TCGdex GraphQL lacks pricing; one request per card keeps each server call small). Pinned special sets live in `FEATURED_SET_IDS` (`src/lib/pokemon/sets.ts`).
- Multi-select uses `useSelection` + `SelectionBar` (`src/components/app/selection.tsx`) and the batch methods on `useLibrary()` (`removeScans`, `addManyToBinder`, `removeManyFromBinder`).
- The app wallpaper is a `wallpaper` setting (https card-art URL or a ≤640px JPEG data URL) saved with the other preferences in `profiles` / localStorage and rendered once by `WallpaperLayer` in `__root.tsx`; keeps uploads out of storage buckets for a purely cosmetic layer.
- `cards_cache` is server-only (no anon/authenticated grants or policies); read and write it only from server handlers via the server client.
- Owned physical copies live in `owned_cards` (per user + card id; guests in the guest localStorage blob) exposed as `useLibrary().owned` / `setOwned`; a card without a row counts as 1 (`ownedQty`). Binder and portfolio values use `collectionValueUsd`, which dedupes by card id so a card in several binders is counted once.
- The scanner calls `scanCard` with `withPrices: false` and loads prices itself, so its 3-step progress bar reflects real work instead of a timer.
- Foil effects are chosen by `holoTier` (`src/lib/pokemon/holo.ts`, tested): none / holo sheen / premium foil.
- Card detail shows standard (`low`) artwork; HD is downloaded on demand into Cache Storage (`src/lib/app/hd-cache.ts`) trying `hdCandidates` (high.webp → png → jpg of the same card); none available means "Máx. calidad", never an error. Kept separate from the in-memory catalog cache so Ajustes can clear each independently.
- Mexico market: `getMexicoMarketFn` tries Mercado Libre MX's API, then MXN prices parsed from search snippets of Facebook Marketplace / Mercado Libre pages (`mxsnippets.ts`, tested; fetched in `mxsnippets.server.ts` via Firecrawl search when `FIRECRAWL_API_KEY` is linked, else DuckDuckGo HTML, which usually bot-blocks and is remembered 10 min), and only then falls back to the `mexicoMarketRangeMxn` heuristic in `pricing.ts`.
- Scan matching first looks up the exact print by collector number + official set size (`set.cardCount.official` TCGdex filter) before the name search, since that is both faster and more precise.
- Card search (Inicio inline + `/buscar` full screen) runs `searchCatalog` (`search.server.ts`) on `parseCardQuery`; zero-hit typos get `suggestQuery` (`fuzzy.ts`, tested) over PokéAPI species names.
- The card detail dialog uses a near-opaque overlay and re-renders `WallpaperLayer` inside itself, so the wallpaper stays visible without the page behind bleeding through.
- Sets missing a TCGdex `logo` get official artwork from `SET_LOGO_FALLBACKS` (`src/lib/pokemon/sets.ts`), applied in `toSetSummary` / `normalizeCard`; TCGdex-hosted PNGs are linked directly, other logos are bundled as app assets.
- Rarity symbols come from `rarityMark` (`src/lib/pokemon/labels.ts`, tested in `rarity.test.ts`) and render through `RaritySymbol` / `RarityBadge`; never hardcode a glyph next to a rarity label.
- Top safe-area padding uses `pt-safe-<n>` (status bar + spacing in one property); never combine `pt-safe` with another `pt-*` on the same element.
- "Ficha Pokédex" calls PokéAPI from the browser by TCGdex `dexId` (`pokedex.ts`); renders nothing for Trainer/Energy or on failure.
- New binders/decks go through `CreateFlowProvider` (`create-flow.tsx`, two steps); decks are a JSON `cards` list in `decks` via `useLibrary()`; copy limits in `deck.ts`.
- Missing artwork never shows another card: Japanese prints without an image borrow the same card's English art (same dexId + illustrator, `findReferenceArt`, flagged `imageSource: "en"`), then the user's cropped scan photo (`imageSource: "photo"`), then `CardSilhouette`; `CardArt`/`HoloCard` switch on `onError`.
- Stamped editions (`stamps.ts`, tested): `CardSummary.stamp` is the user's own copy's stamp (Gemini reads it at scan time) and lives in the JSON snapshot, so it persists in `scans` / `collection_cards` without a column; `stampVariants` comes from TCGdex `variants_detailed[].stamp` and drives the search filter. Prices shown are always the standard print's.
- Deck recommendations are resolved to the newest English TCGdex print by exact name (`withThumbnails` in `deck.server.ts`) for thumbnails and `legal.standard`; a print without regulation mark is treated as unknown legality because TCGdex marks brand-new sets "not legal" provisionally.
- iOS auto-zoom: viewport disables user scaling and `styles.css` forces 16px on input/textarea/select under 768px; keep new fields at `text-base` on phones.
