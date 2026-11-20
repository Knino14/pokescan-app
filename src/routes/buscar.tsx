import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { useQueries, useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { ArrowLeft, Check } from "lucide-react";
import { cardBatchQuery, searchAllQuery } from "@/lib/app/queries";
import { useLibrary } from "@/lib/app/library";
import { useMoney } from "@/lib/app/money";
import { useCardDetail } from "@/components/app/card-detail";
import { CardArt } from "@/components/app/card-thumb";
import { RaritySymbol, StampIcon } from "@/components/app/badges";
import { StampFilterSelect } from "@/components/app/stamp-filter";
import { STAMP_KINDS, matchesStamp, type StampFilter, type StampKind } from "@/lib/pokemon/stamps";
import { DidYouMean } from "@/components/app/did-you-mean";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { chunk } from "@/lib/pokemon/sets";
import { rarityLabel } from "@/lib/pokemon/labels";
import { parseCardQuery } from "@/lib/pokemon/search";
import type { CardSummary } from "@/lib/pokemon/types";

export const Route = createFileRoute("/buscar")({
  validateSearch: (s: Record<string, unknown>): { q: string } => ({ q: typeof s["q"] === "string" ? s["q"].slice(0, 60) : "" }),
  head: () => ({
    meta: [
      { title: "Resultados de búsqueda · PokéScan TCG" },
      { name: "description", content: "Todas las cartas Pokémon TCG de un Pokémon, con filtros por expansión y rareza." },
      { property: "og:title", content: "Buscar cartas — PokéScan TCG" },
      { property: "og:description", content: "Encuentra todas las impresiones de tu Pokémon favorito en el TCG." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SearchResultsPage,
});

const ALL = "__all";
const titleCase = (s: string) => s.replace(/(^|\s)(\p{L})/gu, (_, sp: string, c: string) => sp + c.toUpperCase());

function SearchResultsPage() {
  const { q } = Route.useSearch();
  // Keyed by query so filters reset on a new search.
  return <SearchResults key={q} q={q} />;
}

function SearchResults({ q }: { q: string }) {
  const navigate = useNavigate();
  const router = useRouter();
  const { openCard } = useCardDetail();
  const { fmtCard } = useMoney();
  const lib = useLibrary();
  const [setFilter, setSetFilter] = useState(ALL);
  const [rarityFilter, setRarityFilter] = useState(ALL);
  const [stampFilter, setStampFilter] = useState<StampFilter>("all");

  const parsed = parseCardQuery(q);
  const title = parsed.name && !parsed.number ? `Todas las cartas de ${titleCase(parsed.name)}` : `Resultados para “${q}”`;

  const search = useQuery({ ...searchAllQuery(q), enabled: q.trim().length > 0 });
  const hits = useMemo(() => search.data?.hits ?? [], [search.data]);
  const batches = useMemo(() => chunk(hits.map((h) => h.id), 20), [hits]);
  const details = useQueries({ queries: batches.map((ids) => cardBatchQuery(ids)) });
  const byId = useMemo(() => {
    const m = new Map<string, CardSummary>();
    details.forEach((d) => d.data?.forEach((c) => m.set(c.id, c)));
    return m;
  }, [details]);

  const sets = useMemo(() => {
    const m = new Map<string, string>();
    hits.forEach((h) => m.set(h.setId, h.setName));
    return [...m.entries()];
  }, [hits]);
  const rarities = useMemo(() => {
    const s = new Set<string>();
    byId.forEach((c) => s.add(rarityLabel(c.rarity)));
    return [...s].sort((a, b) => a.localeCompare(b, "es"));
  }, [byId]);

  // Stamped editions TCGdex lists for the loaded results (Pre-release, Staff, Pokémon Center…).
  const stampKinds = useMemo(() => {
    const s = new Set<StampKind>();
    byId.forEach((c) => c.stampVariants?.forEach((k) => s.add(k)));
    return STAMP_KINDS.filter((k) => s.has(k));
  }, [byId]);

  const owned = useMemo(() => {
    const s = new Set<string>();
    lib.scans.forEach((c) => s.add(c.cardId));
    lib.binders.forEach((b) => b.cards.forEach((c) => s.add(c.cardId)));
    return s;
  }, [lib.scans, lib.binders]);

  const visible = hits.filter(
    (h) => (setFilter === ALL || h.setId === setFilter) && (rarityFilter === ALL || rarityLabel(byId.get(h.id)?.rarity ?? null) === rarityFilter && byId.has(h.id)) &&
      (stampFilter === "all" || (byId.has(h.id) && matchesStamp(byId.get(h.id)?.stampVariants ?? [], stampFilter))),
  );
  const total = search.data?.total ?? 0;
  const goBack = () => (router.history.canGoBack() ? router.history.back() : navigate({ to: "/" }));

  return (
    <div className="pb-4">
      <div className="pt-safe-6 px-5">
        <button type="button" onClick={goBack} className="glass inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold">
          <ArrowLeft className="size-3.5" /> Volver
        </button>
      </div>

      <header className="px-5 pt-5">
        <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-scanner">Búsqueda en el catálogo</p>
        <h1 className="mt-1 text-3xl font-bold leading-tight">{title}</h1>
        <p className="tabular mt-1 text-sm text-muted-foreground">
          {search.isLoading
            ? "Buscando todas las cartas…"
            : total === 0
              ? "Sin resultados"
              : visible.length === total
                ? `${total} ${total === 1 ? "carta" : "cartas"}`
                : `Mostrando ${visible.length} de ${total} cartas`}
        </p>
      </header>

      {hits.length > 0 && (
        <div className="grid grid-cols-2 gap-2 px-5 pt-4">
          <Select value={setFilter} onValueChange={setSetFilter}>
            <SelectTrigger className="glass rounded-full border-0" aria-label="Filtrar por expansión">
              <SelectValue placeholder="Expansión" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todas las expansiones</SelectItem>
              {sets.map(([id, name]) => (
                <SelectItem key={id} value={id}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={rarityFilter} onValueChange={setRarityFilter}>
            <SelectTrigger className="glass rounded-full border-0" aria-label="Filtrar por rareza">
              <SelectValue placeholder="Rareza" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todas las rarezas</SelectItem>
              {rarities.map((r) => (
                <SelectItem key={r} value={r}>
                  {r}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <StampFilterSelect value={stampFilter} onChange={setStampFilter} kinds={stampKinds} className="col-span-2 h-10 w-full justify-between text-sm font-normal" />
        </div>
      )}

      <div className="grid grid-cols-3 gap-3 px-5 pt-5 sm:grid-cols-4 lg:grid-cols-6">
        {search.isLoading && Array.from({ length: 12 }).map((_, i) => <Skeleton key={i} className="aspect-[63/88] rounded-xl" />)}
        {visible.map((h) => {
          const full = byId.get(h.id);
          return (
            <button
              key={h.id}
              type="button"
              onClick={() => openCard(full ? { id: h.id, locale: "en", snapshot: full } : { id: h.id, locale: "en" })}
              className="group text-left transition-transform active:scale-[0.97]"
            >
              <div className="glass specular relative rounded-xl p-1 transition-shadow group-hover:energy-glow">
                <CardArt image={h.image} name={h.name} className="rounded-lg" />
                {owned.has(h.id) && (
                  <span className="absolute right-2 top-2 grid size-5 place-items-center rounded-full bg-success text-background" aria-label="En tu colección">
                    <Check className="size-3" />
                  </span>
                )}
              </div>
              <p className="mt-1.5 truncate text-xs font-semibold">{h.name}</p>
              <p className="truncate text-[10px] text-muted-foreground">
                {h.setName} · #{h.number}
              </p>
              {full ? (
                <div className="flex items-center justify-between gap-1">
                  <span className="flex min-w-0 items-center gap-1 text-[10px] text-muted-foreground">
                    <RaritySymbol rarity={full.rarity} name={full.name} />
                    {full.stampVariants?.[0] && <StampIcon stamp={full.stampVariants[0]} />}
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

      {!search.isLoading && total === 0 && (
        <div className="space-y-3 px-5 py-10 text-center">
          <p className="text-sm text-muted-foreground">{search.data?.error ?? "No encontramos cartas con esa búsqueda."}</p>
          <DidYouMean text={q} onPick={(fixed) => navigate({ to: "/buscar", search: { q: fixed }, replace: true })} />
        </div>
      )}
      {hits.length > 0 && visible.length === 0 && (
        <p className="px-5 py-10 text-center text-sm text-muted-foreground">Ninguna carta coincide con estos filtros.</p>
      )}
      {total > hits.length && (
        <p className="px-5 pt-6 text-center text-xs text-muted-foreground">Se muestran las {hits.length} más recientes. Añade un número para afinar la búsqueda.</p>
      )}
    </div>
  );
}
