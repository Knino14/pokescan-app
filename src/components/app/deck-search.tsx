import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { Check, ExternalLink, Loader2, Search, Sparkles, Swords, Trophy, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/app/auth";
import { useLibrary } from "@/lib/app/library";
import { searchDecksFn } from "@/lib/pokemon/deck-search.functions";
import type { MetaDeck, MetaDeckCard } from "@/lib/pokemon/deck-search.server";
import { compareWithInventory, countOwned, DECK_SIZE } from "@/lib/pokemon/deck";
import { cardImage } from "@/lib/pokemon/labels";
import { CardArt } from "./card-thumb";
import { useCardDetail } from "./card-detail";
import { Pokeball } from "./pokeball";

const PLACEHOLDER = "Buscar mazo (ej. Dragapult ex, eléctrico, hide and seek, jugador...)";

/** Natural-language deck search over real current Standard tournament lists (Colecciones → Mazos). */
export function DeckSearch() {
  const { user } = useAuth();
  const search = useServerFn(searchDecksFn);
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const q = useQuery({
    queryKey: ["deck-search", user?.id ?? "guest", query.toLowerCase()],
    queryFn: () => search({ data: { query } }),
    enabled: !!user && query.length >= 2,
    staleTime: 1000 * 60 * 30,
    gcTime: 1000 * 60 * 30,
    retry: false,
  });

  const submit = () => {
    const v = text.trim();
    (document.activeElement as HTMLElement | null)?.blur();
    if (v.length < 2) return;
    if (v === query) q.refetch();
    else setQuery(v);
  };

  return (
    <div>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="glass specular flex items-center gap-2 rounded-full p-1.5 pl-4 transition-shadow focus-within:ring-2 focus-within:ring-ring/60"
      >
        <Search className="size-4 shrink-0 text-muted-foreground" />
        <input
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={PLACEHOLDER}
          aria-label="Buscar mazo"
          enterKeyHint="search"
          maxLength={120}
          className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground/80 [&::-webkit-search-cancel-button]:hidden"
        />
        {text && (
          <button
            type="button"
            onClick={() => {
              setText("");
              setQuery("");
            }}
            aria-label="Borrar búsqueda"
            className="grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground"
          >
            <X className="size-4" />
          </button>
        )}
        <Button type="submit" variant="hero" className="h-9 shrink-0 rounded-full px-4 text-sm" disabled={text.trim().length < 2 || q.isFetching}>
          {q.isFetching ? <Loader2 className="animate-spin" /> : null} Buscar mazo
        </Button>
      </form>

      {query && !user && (
        <section className="glass mt-4 rounded-3xl p-6 text-center">
          <Sparkles className="mx-auto size-7 text-gold" />
          <p className="mt-2 font-semibold">Inicia sesión para buscar mazos</p>
          <p className="mt-1 text-sm text-muted-foreground">Consultamos las listas de torneo más recientes del formato Estándar y las comparamos con tus cartas.</p>
          <Button asChild variant="hero" className="mt-4">
            <Link to="/auth">Entrar o crear cuenta</Link>
          </Button>
        </section>
      )}

      {query && user && q.isLoading && (
        <section className="glass specular mt-4 flex flex-col items-center rounded-3xl px-6 py-10 text-center" aria-live="polite">
          <span className="relative grid size-20 place-items-center">
            <span className="animate-pulse-ring absolute inset-0 rounded-full border-2 border-scanner" />
            <Pokeball className="animate-spin-slow size-14" />
          </span>
          <p className="mt-5 font-display text-lg font-bold">Buscando “{query}”…</p>
          <p className="mt-1 max-w-xs text-sm text-muted-foreground">Revisando las listas de torneo más recientes del formato Estándar en Limitless TCG.</p>
        </section>
      )}

      {query && user && q.data && (
        <div className={cn("mt-4 space-y-5 transition-opacity", q.isFetching && "opacity-50")}>
          {q.data.error ? (
            <section className="glass rounded-3xl p-6 text-center">
              <p className="font-semibold">No pudimos buscar mazos</p>
              <p className="mt-1 text-sm text-muted-foreground">{q.data.error}</p>
              <Button variant="glass" className="mt-4" onClick={() => q.refetch()}>
                Reintentar
              </Button>
            </section>
          ) : q.data.decks.length === 0 ? (
            <section className="glass rounded-3xl p-6 text-center">
              <p className="font-semibold">Sin mazos del meta para “{query}”</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Prueba con un Pokémon (Dragapult ex), un tipo (fuego, eléctrico), una estrategia (control, hide and seek) o el nombre de un jugador.
              </p>
            </section>
          ) : (
            <>
              <p className="flex items-center gap-2 px-1 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                <Trophy className="size-3.5 text-gold" />
                {q.data.note || "Listas de torneo del formato Estándar"} · {q.data.decks.length}
              </p>
              {q.data.decks.map((d) => (
                <MetaDeckView key={d.listId} deck={d} />
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}

const PLACE: Record<string, string> = { "1st": "1.º", "2nd": "2.º", "3rd": "3.º" };
const placeEs = (p: string | null) => (p ? (PLACE[p] ?? p.replace(/(st|nd|rd|th)$/i, ".º")) + " lugar" : null);
const dateEs = (iso: string | null) =>
  iso ? new Date(`${iso}T12:00:00`).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" }) : null;

const GROUPS: { key: MetaDeckCard["category"]; title: string }[] = [
  { key: "Pokemon", title: "Pokémon" },
  { key: "Trainer", title: "Entrenadores" },
  { key: "Energy", title: "Energías" },
];

function MetaDeckView({ deck }: { deck: MetaDeck }) {
  const lib = useLibrary();
  const { openCard } = useCardDetail();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  // The user's inventory: every card in Historial + Colecciones with its physical copies.
  const inventory = useMemo(
    () =>
      countOwned([...lib.scans, ...lib.binders.flatMap((b) => b.cards)], lib.owned)
        .filter(({ card }) => card.locale === "en")
        .map(({ card, count }) => ({ id: card.id, name: card.name, count })),
    [lib.scans, lib.binders, lib.owned],
  );
  const cmp = useMemo(
    () => compareWithInventory(deck.cards.map((c) => ({ cardId: c.card.id, name: c.name, qty: c.qty })), inventory),
    [deck.cards, inventory],
  );
  const pct = Math.round((cmp.have / DECK_SIZE) * 100);
  const cover =
    deck.cards.find((c) => deck.keyCards[0] && c.name.toLowerCase() === deck.keyCards[0].toLowerCase())?.card.image ??
    deck.cards.find((c) => c.category === "Pokemon")?.card.image ??
    null;
  const meta = [placeEs(deck.place), deck.tournament, dateEs(deck.date)].filter(Boolean).join(" · ");

  const save = async () => {
    setSaving(true);
    try {
      await lib.createDeck({
        name: deck.title.slice(0, 50),
        cover: cardImage(cover, "low"),
        cards: deck.cards.map((c) => ({ cardId: c.card.id, card: c.card, language: "EN", quantity: c.qty })),
      });
      setSaved(true);
      toast.success("Mazo guardado en Mis Mazos");
    } catch (err) {
      console.error(err);
      toast.error("No pudimos guardar el mazo. Inténtalo de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <article className="glass specular overflow-hidden rounded-3xl">
      <div className="relative overflow-hidden px-5 pb-4 pt-5">
        {cover && (
          <img
            src={cardImage(cover, "low") ?? undefined}
            alt=""
            aria-hidden
            className="pointer-events-none absolute inset-0 h-full w-full scale-150 object-cover object-[50%_25%] opacity-25 blur-2xl"
            draggable={false}
          />
        )}
        <div className="relative">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-semibold text-accent-foreground">{deck.archetype}</span>
            {deck.share != null && (
              <span className="tabular rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
                {deck.share.toLocaleString("es-MX", { maximumFractionDigits: 1 })}% del meta
              </span>
            )}
            <span className="rounded-full bg-success/15 px-2.5 py-0.5 text-[11px] font-semibold text-success">Estándar</span>
          </div>
          <h3 className="mt-2 font-display text-xl font-bold leading-tight">{deck.title}</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            {deck.player && <span className="font-semibold text-foreground">{deck.player}</span>}
            {deck.player && meta ? " · " : ""}
            {meta}
          </p>
          {deck.summary && <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{deck.summary}</p>}
        </div>
      </div>

      <div className="space-y-4 px-5 pb-5">
        {deck.strategy && (
          <div className="flex gap-3 rounded-2xl bg-secondary/60 p-3.5">
            <Swords className="mt-0.5 size-5 shrink-0 text-scanner" />
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Estrategia</p>
              <p className="mt-1 text-sm leading-relaxed">{deck.strategy}</p>
            </div>
          </div>
        )}
        {deck.keyCards.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {deck.keyCards.map((k) => (
              <span key={k} className="rounded-full bg-gold/15 px-2.5 py-1 text-[11px] font-semibold text-gold">
                {k}
              </span>
            ))}
          </div>
        )}

        <div>
          <p className="font-display text-lg font-bold">
            Tienes <span className="tabular text-scanner">{cmp.have}</span> de {DECK_SIZE} cartas
          </p>
          <div
            className="mt-2 h-2.5 overflow-hidden rounded-full bg-secondary"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={DECK_SIZE}
            aria-valuenow={cmp.have}
            aria-label="Cartas que ya tienes de este mazo"
          >
            <div
              className={cn("h-full rounded-full transition-[width] duration-700", cmp.have >= DECK_SIZE ? "bg-success" : "bg-scanner")}
              style={{ width: `${Math.max(2, pct)}%` }}
            />
          </div>
          <p className="mt-1.5 text-xs text-muted-foreground">
            {cmp.missing === 0 ? "¡Tienes el mazo completo!" : `Te faltan ${cmp.missing} cartas para completarlo.`}
          </p>
        </div>

        {GROUPS.map(({ key, title }) => {
          const items = deck.cards.map((c, i) => ({ c, have: cmp.owned[i] ?? 0 })).filter(({ c }) => c.category === key);
          if (!items.length) return null;
          return (
            <div key={key}>
              <div className="mb-2 flex items-baseline justify-between">
                <p className="text-sm font-semibold">{title}</p>
                <span className="tabular text-xs text-muted-foreground">{items.reduce((n, x) => n + x.c.qty, 0)}</span>
              </div>
              <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                {items.map(({ c, have }) => (
                  <li key={c.card.id}>
                    <button
                      type="button"
                      disabled={!c.found}
                      onClick={() => c.found && openCard({ id: c.card.id, locale: "en", snapshot: c.card, language: "EN" })}
                      className="group block w-full text-left transition-transform active:scale-[0.97] disabled:cursor-default"
                      aria-label={`${c.qty} × ${c.name}`}
                    >
                      <div className="relative">
                        <CardArt image={c.card.image} name={c.name} number={c.card.number} className="rounded-lg transition-shadow group-hover:energy-glow" />
                        <span className="tabular absolute bottom-1 left-1 rounded-full bg-scanner px-1.5 py-px text-[11px] font-bold text-background shadow-sm">
                          x{c.qty}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-[11px] font-semibold">{c.name}</p>
                      <OwnBadge need={c.qty} have={have} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}

        <div className="flex flex-col items-center gap-2 pt-1">
          <Button variant="hero" className="w-full sm:w-auto" onClick={save} disabled={saving || saved}>
            {saving ? <Loader2 className="animate-spin" /> : saved ? <Check /> : <Swords />}
            {saved ? "Guardado en Mis Mazos" : "Guardar en Mis Mazos"}
          </Button>
          <a
            href={deck.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted-foreground underline-offset-2 hover:underline"
          >
            Lista original en Limitless TCG <ExternalLink className="size-3" />
          </a>
        </div>
      </div>
    </article>
  );
}

function OwnBadge({ need, have }: { need: number; have: number }) {
  if (have >= need)
    return <span className="mt-0.5 inline-block rounded-full bg-success/15 px-1.5 py-px text-[10px] font-semibold text-success">Ya tienes x{need}</span>;
  return (
    <span className="mt-0.5 flex flex-wrap gap-1">
      <span className="rounded-full bg-gold/15 px-1.5 py-px text-[10px] font-semibold text-gold">Te faltan x{need - have}</span>
      {have > 0 && <span className="rounded-full bg-success/15 px-1.5 py-px text-[10px] font-semibold text-success">Tienes x{have}</span>}
    </span>
  );
}
