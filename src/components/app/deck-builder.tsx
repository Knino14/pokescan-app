import { useMemo, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { CheckCircle2, Layers, RefreshCw, ShoppingBag, Sparkles, Swords, X, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/app/auth";
import { useLibrary } from "@/lib/app/library";
import { recommendDeckFn } from "@/lib/pokemon/deck.functions";
import { countOwned, DECK_SIZE, type DeckLine } from "@/lib/pokemon/deck";
import type { DeckRecommendation, DeckReport } from "@/lib/pokemon/deck.server";
import type { SavedCard } from "@/lib/pokemon/types";
import { CardArt } from "./card-thumb";
import { useCardDetail } from "./card-detail";
import { Pokeball } from "./pokeball";

export function DeckBuilderButton({
  entries,
  sourceLabel,
  className,
}: {
  entries: SavedCard[];
  /** e.g. "Historial" or the binder name. */
  sourceLabel: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="glass"
        className={cn("h-11 gap-2 px-5 font-semibold", className)}
        onClick={() => setOpen(true)}
        disabled={entries.length === 0}
      >
        <Layers className="text-scanner" /> Crear mazo recomendado
      </Button>
      <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-background/70 backdrop-blur-xl data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
          <DialogPrimitive.Content className="fixed inset-0 z-50 overflow-y-auto overscroll-contain outline-none duration-300 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-bottom-8">
            {open && <DeckBuilderBody entries={entries} sourceLabel={sourceLabel} onClose={() => setOpen(false)} />}
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </>
  );
}

function DeckBuilderBody({ entries, sourceLabel, onClose }: { entries: SavedCard[]; sourceLabel: string; onClose: () => void }) {
  const { user } = useAuth();
  const recommend = useServerFn(recommendDeckFn);
  const { owned } = useLibrary();
  const cards = useMemo(
    () =>
      // Real physical copies from the card detail counter; falls back to how many times the card was saved.
      countOwned(entries, owned)
        .slice(0, 150)
        .map(({ card, count }) => ({
          id: card.id,
          locale: card.locale,
          count: Math.min(count, 99),
          name: card.name.slice(0, 120),
          category: card.category,
          types: card.types.slice(0, 4),
          hp: card.hp,
          setName: card.setName.slice(0, 120),
          number: card.number.slice(0, 30),
          image: card.image,
        })),
    [entries, owned],
  );
  const signature = useMemo(() => cards.map((c) => `${c.locale}:${c.id}x${c.count}`).sort().join(","), [cards]);
  const q = useQuery({
    queryKey: ["deck", user?.id ?? "guest", signature],
    queryFn: () => recommend({ data: { cards } }),
    enabled: !!user && cards.length > 0,
    staleTime: Infinity,
    gcTime: 1000 * 60 * 30,
    retry: false,
  });

  return (
    <div className="aurora min-h-full">
      <div className="mx-auto max-w-xl px-5 pb-16">
        <div className="pt-safe-3 sticky top-0 z-10 -mx-5 flex items-center justify-between gap-3 bg-background/40 px-5 pb-3 backdrop-blur-xl">
          <div className="min-w-0">
            <DialogPrimitive.Title className="font-display text-base font-bold leading-tight">Recomendador de Mazos Pokémon TCG</DialogPrimitive.Title>
            <DialogPrimitive.Description className="truncate text-xs text-muted-foreground">
              {sourceLabel} · {entries.length} cartas analizadas
            </DialogPrimitive.Description>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="glass grid size-10 shrink-0 place-items-center rounded-full">
            <X className="size-5" />
          </button>
        </div>

        {!user ? (
          <section className="glass specular mt-6 rounded-3xl p-6 text-center">
            <Sparkles className="mx-auto size-8 text-gold" />
            <p className="mt-3 font-semibold">Inicia sesión para crear tu mazo con IA</p>
            <p className="mt-1 text-sm text-muted-foreground">
              El recomendador analiza tus cartas con Gemini según las reglas oficiales de 60 cartas. En modo demo no está disponible.
            </p>
            <Button asChild variant="hero" className="mt-5" onClick={onClose}>
              <Link to="/auth">Entrar o crear cuenta</Link>
            </Button>
          </section>
        ) : q.isLoading ? (
          <Analyzing count={entries.length} />
        ) : q.data?.report ? (
          <Report report={q.data.report} entries={entries} onRegenerate={() => q.refetch()} refreshing={q.isFetching} />
        ) : (
          <section className="glass mt-6 rounded-3xl p-6 text-center">
            <p className="font-semibold">No pudimos crear el mazo</p>
            <p className="mt-1 text-sm text-muted-foreground">{q.data?.error ?? "Algo falló al contactar a la IA."}</p>
            <Button variant="hero" className="mt-5" onClick={() => q.refetch()} disabled={q.isFetching}>
              <RefreshCw className={cn(q.isFetching && "animate-spin")} /> Reintentar
            </Button>
          </section>
        )}
      </div>
    </div>
  );
}

function Analyzing({ count }: { count: number }) {
  return (
    <section className="glass specular mt-6 flex flex-col items-center rounded-3xl px-6 py-12 text-center">
      <span className="relative grid size-24 place-items-center">
        <span className="animate-pulse-ring absolute inset-0 rounded-full border-2 border-scanner" />
        <Pokeball className="animate-spin-slow size-16" />
      </span>
      <p className="mt-6 font-display text-lg font-bold">Analizando tus {count} cartas…</p>
      <p className="mt-1 max-w-xs text-sm text-muted-foreground">
        Revisando etapas, ataques y sinergias para armar el mejor mazo de 60 cartas posible.
      </p>
    </section>
  );
}

function Report({
  report,
  entries,
  onRegenerate,
  refreshing,
}: {
  report: DeckReport;
  entries: SavedCard[];
  onRegenerate: () => void;
  refreshing: boolean;
}) {
  const { openCard } = useCardDetail();
  const byId = useMemo(() => new Map(entries.map((e) => [e.cardId, e])), [entries]);
  const openOwned = (cardId: string) => {
    const e = byId.get(cardId);
    if (e) openCard({ id: cardId, locale: e.card.locale, snapshot: e.card, language: e.language });
  };
  const pct = Math.round((report.have / DECK_SIZE) * 100);
  const recTotal = report.recommendations.reduce((n, r) => n + r.quantity, 0);
  return (
    <div className={cn("space-y-5 pt-4 transition-opacity", refreshing && "opacity-50")}>
      {/* 1. Viabilidad */}
      <section className="glass specular rounded-3xl p-5">
        <SectionEyebrow n={1} label="Veredicto de viabilidad" />
        <p className="mt-2 font-display text-2xl font-bold leading-tight">
          Tienes <span className="tabular text-scanner">{report.have}</span> de {DECK_SIZE} cartas necesarias
        </p>
        <div className="mt-4 h-3 overflow-hidden rounded-full bg-secondary">
          <div
            className={cn("h-full rounded-full transition-[width] duration-700", report.viable ? "bg-success" : "bg-scanner")}
            style={{ width: `${Math.max(3, pct)}%` }}
          />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {report.viable ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-success/15 px-3 py-1 text-xs font-semibold text-success">
              <CheckCircle2 className="size-3.5" /> Mazo jugable de 60 cartas
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/15 px-3 py-1 text-xs font-semibold text-primary">
              Faltan {report.missing} cartas
            </span>
          )}
          <span className="text-xs text-muted-foreground">
            {report.have} de tus {report.ownedTotal} cartas encajan en este mazo
          </span>
        </div>
        {report.verdict && <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{report.verdict}</p>}
      </section>

      {/* 2. Mazo base */}
      <section className="glass rounded-3xl p-5">
        <SectionEyebrow n={2} label="Mazo base sugerido" />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <h3 className="text-xl font-bold">{report.archetype}</h3>
          <span className="rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-semibold text-accent-foreground">{report.format}</span>
        </div>
        {report.summary && <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{report.summary}</p>}
        <div className="mt-4 space-y-4">
          <DeckGroup title="Pokémon" lines={report.groups.pokemon} onOpen={openOwned} empty="Aún no tienes Pokémon para este mazo." />
          <DeckGroup title="Entrenadores" lines={report.groups.trainers} onOpen={openOwned} empty="Aún no tienes cartas de Entrenador." />
          <DeckGroup title="Energías" lines={report.groups.energy} onOpen={openOwned} empty="Aún no tienes Energías; revisa las recomendaciones." />
        </div>
      </section>

      {/* 3. Estrategia y faltantes */}
      <section className="glass rounded-3xl p-5">
        <SectionEyebrow n={3} label="Cómo funcionaría y qué te falta" />
        {report.howItWorks && (
          <div className="mt-3 flex gap-3">
            <Swords className="mt-0.5 size-5 shrink-0 text-scanner" />
            <p className="text-sm leading-relaxed">{report.howItWorks}</p>
          </div>
        )}
        {report.combos.length > 0 && (
          <ul className="mt-4 space-y-2">
            {report.combos.map((c) => (
              <li key={c} className="flex gap-2.5 rounded-2xl bg-secondary/60 px-3 py-2.5 text-sm">
                <Zap className="mt-0.5 size-4 shrink-0 text-gold" />
                <span>{c}</span>
              </li>
            ))}
          </ul>
        )}

        {report.recommendations.length > 0 && (
          <>
            <div className="mt-5 flex items-baseline justify-between gap-2">
              <p className="flex items-center gap-1.5 text-sm font-semibold">
                <ShoppingBag className="size-4 text-primary" /> Cartas para conseguir
              </p>
              <span className="tabular text-xs text-muted-foreground">{recTotal} cartas sugeridas</span>
            </div>
            <RecommendedCards recs={report.recommendations} className="mt-3" />
          </>
        )}
      </section>

      <div className="flex flex-col items-center gap-2">
        <Button variant="glass" onClick={onRegenerate} disabled={refreshing}>
          <RefreshCw className={cn(refreshing && "animate-spin")} /> Generar otra propuesta
        </Button>
        <p className="text-center text-[11px] text-muted-foreground">Sugerencia generada con IA. Verifica la legalidad del formato antes de un torneo.</p>
      </div>
    </div>
  );
}

function SectionEyebrow({ n, label }: { n: number; label: string }) {
  return (
    <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
      <span className="grid size-5 place-items-center rounded-full bg-scanner/20 text-[11px] text-scanner">{n}</span>
      {label}
    </p>
  );
}

/** Copies badge on a card thumbnail ("x1"–"x4"; Basic Energy may go higher). */
function QtyBadge({ n }: { n: number }) {
  return (
    <span className="tabular absolute bottom-1 left-1 rounded-full bg-scanner px-1.5 py-px text-[11px] font-bold text-background shadow-sm">x{n}</span>
  );
}

function DeckGroup({ title, lines, empty, onOpen }: { title: string; lines: DeckLine[]; empty: string; onOpen: (cardId: string) => void }) {
  const total = lines.reduce((n, l) => n + l.quantity, 0);
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between">
        <p className="text-sm font-semibold">{title}</p>
        <span className="tabular text-xs text-muted-foreground">{total}</span>
      </div>
      {lines.length === 0 ? (
        <p className="rounded-2xl border border-dashed px-3 py-3 text-xs text-muted-foreground">{empty}</p>
      ) : (
        <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
          {lines.map((l) => (
            <li key={l.cardId}>
              <button type="button" onClick={() => onOpen(l.cardId)} className="group block w-full text-left transition-transform active:scale-[0.97]">
                <div className="relative">
                  <CardArt image={l.image} name={l.name} className="rounded-lg transition-shadow group-hover:energy-glow" />
                  <QtyBadge n={l.quantity} />
                </div>
                <p className="mt-1 truncate text-[11px] font-semibold">{l.name}</p>
                {l.note && <p className="line-clamp-2 text-[10px] leading-snug text-muted-foreground">{l.note}</p>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const PRIORITY: Record<DeckRecommendation["priority"], { label: string; cls: string }> = {
  alta: { label: "Alta", cls: "bg-primary/15 text-primary" },
  media: { label: "Media", cls: "bg-gold/15 text-gold" },
  baja: { label: "Baja", cls: "bg-secondary text-muted-foreground" },
};

/** Cards to acquire as tappable TCGdex thumbnails with copies badge; tapping opens the 3D card detail. */
export function RecommendedCards({ recs, className }: { recs: DeckRecommendation[]; className?: string }) {
  const { openCard } = useCardDetail();
  return (
    <ul className={cn("grid grid-cols-3 gap-2.5 sm:grid-cols-4", className)}>
      {recs.map((r, i) => {
        const p = PRIORITY[r.priority];
        return (
          <li key={`${r.name}-${i}`}>
            <button
              type="button"
              disabled={!r.cardId}
              onClick={() => r.cardId && openCard({ id: r.cardId, locale: "en" })}
              className="group block w-full text-left transition-transform active:scale-[0.97] disabled:cursor-default"
              aria-label={`${r.quantity} × ${r.name}`}
            >
              <div className="relative">
                <CardArt image={r.image} name={r.name} className="rounded-lg transition-shadow group-hover:energy-glow" />
                <QtyBadge n={r.quantity} />
                <span className={cn("absolute right-1 top-1 rounded-full px-1.5 py-px text-[9px] font-bold backdrop-blur-md", p.cls)}>{p.label}</span>
              </div>
              <p className="mt-1 truncate text-[11px] font-semibold">{r.name}</p>
              {r.standardLegal === false && <p className="text-[10px] font-semibold text-destructive">No legal en Estándar</p>}
              {r.reason && <p className="line-clamp-2 text-[10px] leading-snug text-muted-foreground">{r.reason}</p>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
