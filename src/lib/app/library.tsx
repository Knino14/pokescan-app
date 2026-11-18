import { type Context, createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./auth";
import { getCardsByIds } from "@/lib/pokemon/catalog.functions";
import type { Binder, CardSummary, Deck, DeckEntry, LangCode, SavedCard } from "@/lib/pokemon/types";

const GUEST_KEY = "pkdx-guest-v1";
const DEMO_HISTORY: { id: string; lang: LangCode }[] = [
  { id: "sv03.5-173", lang: "EN" },
  { id: "sv06-214", lang: "EN" },
  { id: "me01-180", lang: "EN" },
  { id: "sv02-269", lang: "ES" },
  { id: "sv03.5-205", lang: "EN" },
  { id: "base1-4", lang: "EN" },
  { id: "sv08.5-161", lang: "JP" },
];
const DEMO_BINDER = ["base1-4", "sv08.5-161", "sv03.5-173"];

interface GuestData {
  scans: SavedCard[];
  binders: Binder[];
  /** Physical copies owned per card id (missing = 1). */
  owned?: Record<string, number>;
  decks?: Deck[];
}

export interface DeckDraft {
  name: string;
  cover: string | null;
  cards: DeckEntry[];
}

const clampQty = (q: number) => Math.min(99, Math.max(1, Math.round(q)));

export interface Library {
  mode: "guest" | "cloud";
  ready: boolean;
  scans: SavedCard[];
  binders: Binder[];
  /** Physical copies owned per card id; a card without an entry counts as 1 (see ownedQty). */
  owned: Record<string, number>;
  setOwned: (cardId: string, quantity: number) => Promise<void>;
  addScan: (card: CardSummary, language: LangCode) => Promise<void>;
  removeScan: (id: string) => Promise<void>;
  createBinder: (name: string, cover?: string | null) => Promise<Binder>;
  renameBinder: (id: string, name: string) => Promise<void>;
  deleteBinder: (id: string) => Promise<void>;
  addToBinder: (binderId: string, card: CardSummary, language: LangCode) => Promise<void>;
  removeFromBinder: (binderId: string, entryId: string) => Promise<void>;
  /** Batch versions used by multi-select. */
  removeScans: (ids: string[]) => Promise<void>;
  addManyToBinder: (binderId: string, items: { card: CardSummary; language: LangCode }[]) => Promise<void>;
  removeManyFromBinder: (binderId: string, entryIds: string[]) => Promise<void>;
  resetDemo: () => Promise<void>;
  /** Saved 60-card decks (Colecciones → Mazos). */
  decks: Deck[];
  createDeck: (draft: DeckDraft) => Promise<Deck>;
  updateDeck: (id: string, draft: DeckDraft) => Promise<void>;
  deleteDeck: (id: string) => Promise<void>;
}

// One context instance across hot module reloads (see settings.tsx).
const g_LibraryContext = globalThis as typeof globalThis & { __pkdx_LibraryContext?: Context<Library | null> };
const LibraryContext = (g_LibraryContext.__pkdx_LibraryContext ??= createContext<Library | null>(null));

const uid = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const cleanName = (n: string) => n.trim().slice(0, 50) || "Mi colección";
const cleanDeckName = (n: string) => n.trim().slice(0, 50) || "Mi mazo";
const cleanDeckCards = (cards: DeckEntry[]) =>
  cards.filter((c) => c.quantity > 0).map((c) => ({ cardId: c.cardId, card: c.card, language: c.language, quantity: Math.min(60, Math.round(c.quantity)) }));

async function buildDemo(): Promise<GuestData> {
  const ids = Array.from(new Set([...DEMO_HISTORY.map((d) => d.id), ...DEMO_BINDER]));
  const cards = await getCardsByIds({ data: { ids } }).catch(() => [] as CardSummary[]);
  const byId = new Map(cards.map((c) => [c.id, c]));
  const t = Date.now();
  const scans: SavedCard[] = DEMO_HISTORY.flatMap((d, i) => {
    const card = byId.get(d.id);
    return card ? [{ id: uid(), cardId: card.id, card, language: d.lang, createdAt: new Date(t - i * 3600_000 * 7).toISOString() }] : [];
  });
  const binderCards: SavedCard[] = DEMO_BINDER.flatMap((id) => {
    const card = byId.get(id);
    return card ? [{ id: uid(), cardId: id, card, language: "EN" as LangCode, createdAt: now() }] : [];
  });
  return {
    scans,
    binders: [
      { id: uid(), name: "Favoritos", createdAt: now(), cards: binderCards },
      { id: uid(), name: "Para intercambio", createdAt: now(), cards: [] },
    ],
  };
}

function rowToSaved(r: { id: string; card_id: string; card: unknown; language: string; created_at: string }): SavedCard {
  return { id: r.id, cardId: r.card_id, card: r.card as CardSummary, language: r.language as LangCode, createdAt: r.created_at };
}

export function LibraryProvider({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const qc = useQueryClient();
  const [guest, setGuest] = useState<GuestData | null>(null);

  // Guest storage
  useEffect(() => {
    if (user || loading) return;
    let cancelled = false;
    (async () => {
      try {
        const raw = localStorage.getItem(GUEST_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as GuestData;
          if (!cancelled) setGuest(parsed);
          return;
        }
      } catch {
        /* ignore */
      }
      const demo = await buildDemo();
      if (cancelled) return;
      setGuest(demo);
      if (demo.scans.length) localStorage.setItem(GUEST_KEY, JSON.stringify(demo));
    })();
    return () => {
      cancelled = true;
    };
  }, [user, loading]);

  const writeGuest = useCallback((fn: (g: GuestData) => GuestData) => {
    setGuest((prev) => {
      const next = fn(prev ?? { scans: [], binders: [] });
      try {
        localStorage.setItem(GUEST_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  // Cloud
  const scansQ = useQuery({
    queryKey: ["cloud", "scans", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("scans")
        .select("id, card_id, card, language, created_at")
        .order("created_at", { ascending: false })
        .limit(1000);
      if (error) throw error;
      return (data ?? []).map(rowToSaved);
    },
  });

  const bindersQ = useQuery({
    queryKey: ["cloud", "binders", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("collections")
        .select("id, name, cover, created_at, collection_cards(id, card_id, card, language, created_at)")
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []).map(
        (c): Binder => ({
          id: c.id,
          name: c.name,
          createdAt: c.created_at,
          cover: c.cover ?? null,
          cards: (c.collection_cards ?? [])
            .map(rowToSaved)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        }),
      );
    },
  });

  const decksQ = useQuery({
    queryKey: ["cloud", "decks", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("decks")
        .select("id, name, cover, cards, created_at, updated_at")
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []).map(
        (d): Deck => ({
          id: d.id,
          name: d.name,
          cover: d.cover ?? null,
          createdAt: d.created_at,
          updatedAt: d.updated_at,
          cards: Array.isArray(d.cards) ? (d.cards as unknown as DeckEntry[]) : [],
        }),
      );
    },
  });

  const ownedQ = useQuery({
    queryKey: ["cloud", "owned", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("owned_cards").select("card_id, quantity").limit(5000);
      if (error) throw error;
      return Object.fromEntries((data ?? []).map((r) => [r.card_id, r.quantity])) as Record<string, number>;
    },
  });

  const refresh = useCallback(() => qc.invalidateQueries({ queryKey: ["cloud"] }), [qc]);

  const value = useMemo<Library>(() => {
    if (user) {
      return {
        mode: "cloud",
        ready: scansQ.isSuccess && bindersQ.isSuccess,
        scans: scansQ.data ?? [],
        binders: bindersQ.data ?? [],
        owned: ownedQ.data ?? {},
        setOwned: async (cardId, quantity) => {
          const q = clampQty(quantity);
          const key = ["cloud", "owned", user.id];
          const prev = qc.getQueryData<Record<string, number>>(key);
          qc.setQueryData<Record<string, number>>(key, { ...(prev ?? {}), [cardId]: q });
          const { error } = await supabase
            .from("owned_cards")
            .upsert({ user_id: user.id, card_id: cardId, quantity: q }, { onConflict: "user_id,card_id" });
          if (error) {
            qc.setQueryData(key, prev);
            throw error;
          }
        },
        addScan: async (card, language) => {
          const { error } = await supabase.from("scans").insert({ user_id: user.id, card_id: card.id, card: card as never, language });
          if (error) throw error;
          await refresh();
        },
        removeScan: async (id) => {
          const { error } = await supabase.from("scans").delete().eq("id", id);
          if (error) throw error;
          await refresh();
        },
        createBinder: async (name, cover) => {
          const { data, error } = await supabase
            .from("collections")
            .insert({ user_id: user.id, name: cleanName(name), cover: cover ?? null })
            .select("id, name, cover, created_at")
            .single();
          if (error) throw error;
          await refresh();
          return { id: data.id, name: data.name, createdAt: data.created_at, cover: data.cover ?? null, cards: [] };
        },
        renameBinder: async (id, name) => {
          const { error } = await supabase.from("collections").update({ name: cleanName(name) }).eq("id", id);
          if (error) throw error;
          await refresh();
        },
        deleteBinder: async (id) => {
          const { error } = await supabase.from("collections").delete().eq("id", id);
          if (error) throw error;
          await refresh();
        },
        addToBinder: async (binderId, card, language) => {
          const { error } = await supabase
            .from("collection_cards")
            .insert({ user_id: user.id, collection_id: binderId, card_id: card.id, card: card as never, language });
          if (error) throw error;
          await refresh();
        },
        removeFromBinder: async (_binderId, entryId) => {
          const { error } = await supabase.from("collection_cards").delete().eq("id", entryId);
          if (error) throw error;
          await refresh();
        },
        removeScans: async (ids) => {
          if (!ids.length) return;
          const { error } = await supabase.from("scans").delete().in("id", ids);
          if (error) throw error;
          await refresh();
        },
        addManyToBinder: async (binderId, items) => {
          if (!items.length) return;
          const { error } = await supabase.from("collection_cards").insert(
            items.map(({ card, language }) => ({ user_id: user.id, collection_id: binderId, card_id: card.id, card: card as never, language })),
          );
          if (error) throw error;
          await refresh();
        },
        removeManyFromBinder: async (_binderId, entryIds) => {
          if (!entryIds.length) return;
          const { error } = await supabase.from("collection_cards").delete().in("id", entryIds);
          if (error) throw error;
          await refresh();
        },
        resetDemo: async () => {},
        decks: decksQ.data ?? [],
        createDeck: async (draft) => {
          const { data, error } = await supabase
            .from("decks")
            .insert({ user_id: user.id, name: cleanDeckName(draft.name), cover: draft.cover, cards: cleanDeckCards(draft.cards) as never })
            .select("id, name, cover, created_at, updated_at")
            .single();
          if (error) throw error;
          await refresh();
          return { id: data.id, name: data.name, cover: data.cover ?? null, createdAt: data.created_at, updatedAt: data.updated_at, cards: cleanDeckCards(draft.cards) };
        },
        updateDeck: async (id, draft) => {
          const { error } = await supabase
            .from("decks")
            .update({ name: cleanDeckName(draft.name), cover: draft.cover, cards: cleanDeckCards(draft.cards) as never })
            .eq("id", id);
          if (error) throw error;
          await refresh();
        },
        deleteDeck: async (id) => {
          const { error } = await supabase.from("decks").delete().eq("id", id);
          if (error) throw error;
          await refresh();
        },
      };
    }
    return {
      mode: "guest",
      ready: guest !== null,
      scans: guest?.scans ?? [],
      binders: guest?.binders ?? [],
      owned: guest?.owned ?? {},
      setOwned: async (cardId, quantity) =>
        writeGuest((g) => ({ ...g, owned: { ...(g.owned ?? {}), [cardId]: clampQty(quantity) } })),
      addScan: async (card, language) =>
        writeGuest((g) => ({ ...g, scans: [{ id: uid(), cardId: card.id, card, language, createdAt: now() }, ...g.scans] })),
      removeScan: async (id) => writeGuest((g) => ({ ...g, scans: g.scans.filter((s) => s.id !== id) })),
      createBinder: async (name, cover) => {
        const binder: Binder = { id: uid(), name: cleanName(name), createdAt: now(), cover: cover ?? null, cards: [] };
        writeGuest((g) => ({ ...g, binders: [...g.binders, binder] }));
        return binder;
      },
      renameBinder: async (id, name) =>
        writeGuest((g) => ({ ...g, binders: g.binders.map((b) => (b.id === id ? { ...b, name: cleanName(name) } : b)) })),
      deleteBinder: async (id) => writeGuest((g) => ({ ...g, binders: g.binders.filter((b) => b.id !== id) })),
      addToBinder: async (binderId, card, language) =>
        writeGuest((g) => ({
          ...g,
          binders: g.binders.map((b) =>
            b.id === binderId ? { ...b, cards: [{ id: uid(), cardId: card.id, card, language, createdAt: now() }, ...b.cards] } : b,
          ),
        })),
      removeFromBinder: async (binderId, entryId) =>
        writeGuest((g) => ({
          ...g,
          binders: g.binders.map((b) => (b.id === binderId ? { ...b, cards: b.cards.filter((c) => c.id !== entryId) } : b)),
        })),
      removeScans: async (ids) => {
        const drop = new Set(ids);
        writeGuest((g) => ({ ...g, scans: g.scans.filter((s) => !drop.has(s.id)) }));
      },
      addManyToBinder: async (binderId, items) => {
        const t = Date.now();
        const entries: SavedCard[] = items.map(({ card, language }, i) => ({
          id: uid(),
          cardId: card.id,
          card,
          language,
          createdAt: new Date(t - i).toISOString(),
        }));
        writeGuest((g) => ({
          ...g,
          binders: g.binders.map((b) => (b.id === binderId ? { ...b, cards: [...entries, ...b.cards] } : b)),
        }));
      },
      removeManyFromBinder: async (binderId, entryIds) => {
        const drop = new Set(entryIds);
        writeGuest((g) => ({
          ...g,
          binders: g.binders.map((b) => (b.id === binderId ? { ...b, cards: b.cards.filter((c) => !drop.has(c.id)) } : b)),
        }));
      },
      resetDemo: async () => {
        const demo = await buildDemo();
        writeGuest(() => demo);
      },
      decks: guest?.decks ?? [],
      createDeck: async (draft) => {
        const deck: Deck = { id: uid(), name: cleanDeckName(draft.name), cover: draft.cover, createdAt: now(), updatedAt: now(), cards: cleanDeckCards(draft.cards) };
        writeGuest((g) => ({ ...g, decks: [...(g.decks ?? []), deck] }));
        return deck;
      },
      updateDeck: async (id, draft) =>
        writeGuest((g) => ({
          ...g,
          decks: (g.decks ?? []).map((d) =>
            d.id === id ? { ...d, name: cleanDeckName(draft.name), cover: draft.cover, cards: cleanDeckCards(draft.cards), updatedAt: now() } : d,
          ),
        })),
      deleteDeck: async (id) => writeGuest((g) => ({ ...g, decks: (g.decks ?? []).filter((d) => d.id !== id) })),
    };
  }, [user, scansQ.isSuccess, scansQ.data, bindersQ.isSuccess, bindersQ.data, decksQ.data, ownedQ.data, guest, writeGuest, refresh, qc]);

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
}

export function useLibrary() {
  const ctx = useContext(LibraryContext);
  if (!ctx) throw new Error("useLibrary must be used inside LibraryProvider");
  return ctx;
}
