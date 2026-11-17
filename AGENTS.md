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
- Deck legality (60 cards, 4-copy limit, owned-copies cap) is computed in `src/lib/pokemon/deck.ts` (tested in `deck.test.ts`), never trusted from the AI output.
- PWA is manifest-only (no service worker) — installable, not offline.
- Set explorer (`/expansion/$id`) loads the checklist from one TCGdex set request, then fetches rarity/prices in batches of 20 via `getCardsByIds` (TCGdex GraphQL lacks pricing; one request per card keeps each server call small). Pinned special sets live in `FEATURED_SET_IDS` (`src/lib/pokemon/sets.ts`).
- Multi-select uses `useSelection` + `SelectionBar` (`src/components/app/selection.tsx`) and the batch methods on `useLibrary()` (`removeScans`, `addManyToBinder`, `removeManyFromBinder`).
- The app wallpaper is a `wallpaper` setting (https card-art URL or a ≤640px JPEG data URL) saved with the other preferences in `profiles` / localStorage and rendered once by `WallpaperLayer` in `__root.tsx`; keeps uploads out of storage buckets for a purely cosmetic layer.
- `cards_cache` is server-only (no anon/authenticated grants or policies); read and write it only from server handlers via the server client.
