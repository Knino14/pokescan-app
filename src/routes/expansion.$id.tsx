import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useQueries, useSuspenseQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { ArrowLeft, Check, LayoutGrid, List } from "lucide-react";
import { cardBatchQuery, setDetailQuery } from "@/lib/app/queries";
import { useLibrary } from "@/lib/app/library";
import { useMoney } from "@/lib/app/money";
import { useCardDetail } from "@/components/app/card-detail";
import { CardArt } from "@/components/app/card-thumb";
import { SetLogo } from "@/components/app/set-logo";
import { RaritySymbol } from "@/components/app/badges";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { chunk, formatSetNumber } from "@/lib/pokemon/sets";
import { rarityLabel } from "@/lib/pokemon/labels";
import { portfolioValueUsd } from "@/lib/pokemon/pricing";
import { cn } from "@/lib/utils";
import type { CardSummary, SetChecklistCard } from "@/lib/pokemon/types";

export const Route = createFileRoute("/expansion/$id")({
  loader: async ({ context, params }) => {
    const data = await context.queryClient.ensureQueryData(setDetailQuery(params.id));
    if (!data) throw notFound();
    return { name: data.set.name, total: data.set.total };
  },
  head: ({ loaderData }) => {
    const name = loaderData?.name ?? "Expansión";
    return {
      meta: [
        { title: `${name} · Explorador de Expansión · PokéScan TCG` },
        { name: "description", content: `Lista completa de las ${loaderData?.total ?? ""} cartas de ${name}, ordenadas por número, con rareza y precio de mercado.` },
        { property: "og:title", content: `${name} — Explorador de Expansión` },
        { property: "og:description", content: `Checklist de ${name} estilo Guía del Jugador: arte, rareza y precio de cada carta.` },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary" },
      ],
    };
  },
  pendingComponent: ExplorerSkeleton,
  notFoundComponent: () => (
    <div className="px-5 pt-10 text-center">
      <p className="text-muted-foreground">No encontramos esta expansión.</p>
      <Button asChild variant="glass" className="mt-4">
        <Link to="/">Volver al inicio</Link>
      </Button>
    </div>
  ),
  errorComponent: () => (
    <div className="px-5 pt-10 text-center">
      <p className="text-muted-foreground">No pudimos cargar la lista de cartas. Inténtalo de nuevo en un momento.</p>
      <Button asChild variant="glass" className="mt-4">
        <Link to="/">Volver al inicio</Link>
      </Button>
    </div>
  ),
  component: ExplorerPage,
});

function ExplorerPage() {
  const { id } = Route.useParams();
  const { data } = useSuspenseQuery(setDetailQuery(id));
  const lib = useLibrary();
  const { openCard } = useCardDetail();
  const { fmtUsd, fmtCard, rates, source } = useMoney();
  const [view, setView] = useState<"grid" | "list">("grid");

  const cards = data?.cards ?? [];
  const batches = useMemo(() => chunk(cards.map((c) => c.id), 20), [cards]);
  const details = useQueries({ queries: batches.map((ids) => cardBatchQuery(ids)) });
  const byId = useMemo(() => {
    const m = new Map<string, CardSummary>();
    details.forEach((q) => q.data?.forEach((c) => m.set(c.id, c)));
    return m;
  }, [details]);
  const allLoaded = details.every((q) => !q.isPending);

  const owned = useMemo(() => {
    const s = new Set<string>();
    lib.scans.forEach((c) => s.add(c.cardId));
    lib.binders.forEach((b) => b.cards.forEach((c) => s.add(c.cardId)));
    return s;
  }, [lib.scans, lib.binders]);

  if (!data) return null;
  const { set } = data;
  const ownedCount = cards.filter((c) => owned.has(c.id)).length;
  const setValue = portfolioValueUsd([...byId.values()], source, rates);

  const open = (c: SetChecklistCard) => {
    const full = byId.get(c.id);
    openCard(full ? { id: c.id, locale: "en", snapshot: full } : { id: c.id, locale: "en" });
  };

  return (
    <div className="pb-4">
      <div className="pt-safe-6 px-5">
        <Link to="/" className="glass inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold">
          <ArrowLeft className="size-3.5" /> Inicio
        </Link>
      </div>

      {/* Player's Guide cover */}
      <header className="glass-strong specular relative mx-5 mt-4 overflow-hidden rounded-[2rem] p-5">
        <div className="pointer-events-none absolute -right-16 -top-16 size-48 rounded-full border-[18px] border-primary/15" />
        <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-scanner">Explorador de Expansión · Guía del Jugador</p>
        <div className="mt-4 flex h-20 items-center">
          <SetLogo set={set} className="max-h-20" />
        </div>
        <h1 className="mt-3 text-2xl font-bold leading-tight">{set.name}</h1>
        <p className="mt-1 text-xs text-muted-foreground">
          {[set.serieName, set.releaseDate ? new Date(`${set.releaseDate}T12:00:00`).toLocaleDateString("es-MX", { year: "numeric", month: "long", day: "numeric" }) : null]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <div className="mt-4 grid grid-cols-[1fr_1fr_1.7fr] gap-2 text-center">
          <Stat label="Oficiales" value={set.official ?? "—"} />
          <Stat label="Total" value={set.total ?? cards.length} />
          <Stat label="Valor del set" value={allLoaded ? fmtUsd(setValue) : "…"} />
        </div>
        <div className="mt-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold">Tu checklist</span>
            <span className="tabular text-muted-foreground">
              {ownedCount} / {cards.length}
            </span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-secondary">
            <div className="h-full rounded-full bg-gradient-to-r from-primary to-gold transition-all" style={{ width: `${cards.length ? (ownedCount / cards.length) * 100 : 0}%` }} />
          </div>
        </div>
      </header>

      <div className="flex items-center justify-between px-5 pb-3 pt-6">
        <h2 className="text-lg font-bold">Lista de cartas</h2>
        <div className="glass flex rounded-full p-1">
          <ViewButton active={view === "grid"} onClick={() => setView("grid")} label="Galería">
            <LayoutGrid className="size-4" />
          </ViewButton>
          <ViewButton active={view === "list"} onClick={() => setView("list")} label="Lista">
            <List className="size-4" />
          </ViewButton>
        </div>
      </div>

      {view === "grid" ? (
        <div className="grid grid-cols-3 gap-3 px-5 sm:grid-cols-4 lg:grid-cols-5">
          {cards.map((c) => {
            const full = byId.get(c.id);
            return (
              <button key={c.id} type="button" onClick={() => open(c)} className="group text-left transition-transform active:scale-[0.97]">
                <div className="glass specular relative rounded-xl p-1 transition-shadow group-hover:energy-glow">
                  <CardArt image={c.image} name={c.name} number={/^\d+$/.test(c.localId) || !set.official ? formatSetNumber(c.localId, set.official) : `${c.localId}/${set.official}`} className="rounded-lg" />
                  {owned.has(c.id) && (
                    <span className="absolute right-2 top-2 grid size-5 place-items-center rounded-full bg-success text-background" aria-label="En tu colección">
                      <Check className="size-3" />
                    </span>
                  )}
                </div>
                <p className="tabular mt-1.5 text-[10px] font-bold tracking-wider text-muted-foreground">{formatSetNumber(c.localId, set.official)}</p>
                <p className="truncate text-xs font-semibold">{c.name}</p>
                {full ? (
                  <div className="flex items-center justify-between gap-1">
                    <span className="flex min-w-0 items-center gap-1 text-[10px] text-muted-foreground">
                      <RaritySymbol rarity={full.rarity} name={full.name} />
                      <span className="truncate">{rarityLabel(full.rarity)}</span>
                    </span>
                    <span className="tabular shrink-0 text-[10px] font-bold">{fmtCard(full)}</span>
                  </div>
                ) : (
                  <Skeleton className="mt-0.5 h-3 w-full" />
                )}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="glass mx-5 divide-y overflow-hidden rounded-3xl">
          {cards.map((c) => {
            const full = byId.get(c.id);
            const has = owned.has(c.id);
            return (
              <button key={c.id} type="button" onClick={() => open(c)} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-secondary/60">
                <span
                  className={cn(
                    "grid size-5 shrink-0 place-items-center rounded-md border",
                    has ? "border-success bg-success text-background" : "border-foreground/30",
                  )}
                  aria-label={has ? "En tu colección" : "No la tienes"}
                >
                  {has && <Check className="size-3" />}
                </span>
                <span className="tabular w-16 shrink-0 text-xs font-bold text-muted-foreground">{formatSetNumber(c.localId, set.official)}</span>
                <CardArt image={c.image} name={c.name} number={c.localId} className="w-8 shrink-0 rounded-sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{c.name}</span>
                  <span className="flex min-w-0 items-center gap-1 text-[11px] text-muted-foreground">
                    {full ? (
                      <>
                        <RaritySymbol rarity={full.rarity} name={full.name} />
                        <span className="truncate">{rarityLabel(full.rarity)}</span>
                      </>
                    ) : (
                      " "
                    )}
                  </span>
                </span>
                <span className="tabular shrink-0 text-xs font-bold">{full ? fmtCard(full) : <Skeleton className="h-3 w-12" />}</span>
              </button>
            );
          })}
        </div>
      )}
      {cards.length === 0 && <p className="px-5 py-10 text-center text-sm text-muted-foreground">Esta expansión aún no tiene cartas publicadas.</p>}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-2xl bg-secondary/60 px-2 py-2">
      <p className="tabular truncate font-display text-base font-bold">{value}</p>
      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</p>
    </div>
  );
}

function ViewButton({ active, onClick, label, children }: { active: boolean; onClick: () => void; label: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={active}
      className={cn("grid size-8 place-items-center rounded-full transition-colors", active ? "bg-secondary text-foreground" : "text-muted-foreground")}
    >
      {children}
    </button>
  );
}

function ExplorerSkeleton() {
  return (
    <div className="space-y-6 px-5 pt-10">
      <Skeleton className="h-64 w-full rounded-[2rem]" />
      <div className="grid grid-cols-3 gap-3">
        {Array.from({ length: 9 }).map((_, i) => (
          <Skeleton key={i} className="aspect-[63/88] rounded-xl" />
        ))}
      </div>
    </div>
  );
}
