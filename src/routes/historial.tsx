import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { useLibrary } from "@/lib/app/library";
import { useMoney } from "@/lib/app/money";
import { useCardDetail } from "@/components/app/card-detail";
import { CardThumb } from "@/components/app/card-thumb";
import { PageHeader } from "@/components/app/page-header";
import { DeckBuilderButton } from "@/components/app/deck-builder";
import { SelectableTile, SelectToggle, SelectionBar, useSelection } from "@/components/app/selection";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { TYPE_LABELS, rarityLabel } from "@/lib/pokemon/labels";
import { ownedQty, portfolioValueUsd } from "@/lib/pokemon/pricing";
import { STAMP_KINDS, matchesStamp, type StampFilter } from "@/lib/pokemon/stamps";
import { StampFilterSelect } from "@/components/app/stamp-filter";

export const Route = createFileRoute("/historial")({
  head: () => ({
    meta: [
      { title: "Historial · PokéScan TCG" },
      { name: "description", content: "Todas tus cartas Pokémon escaneadas, con filtros por tipo, rareza y expansión." },
      { property: "og:title", content: "Historial de escaneos — PokéScan TCG" },
      { property: "og:description", content: "Busca y filtra tus cartas Pokémon escaneadas." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: HistoryPage,
});

const ALL = "__all";

function HistoryPage() {
  const lib = useLibrary();
  const { openCard } = useCardDetail();
  const { fmtUsd, rates, source } = useMoney();
  const [q, setQ] = useState("");
  const [type, setType] = useState(ALL);
  const [rarity, setRarity] = useState(ALL);
  const [set, setSet] = useState(ALL);
  const [stamp, setStamp] = useState<StampFilter>("all");
  const selection = useSelection();

  const options = useMemo(() => {
    const types = new Set<string>();
    const rarities = new Set<string>();
    const sets = new Map<string, string>();
    lib.scans.forEach((s) => {
      s.card.types.forEach((t) => types.add(t));
      if (s.card.rarity) rarities.add(s.card.rarity);
      if (s.card.setId) sets.set(s.card.setId, s.card.setName);
    });
    return { types: [...types], rarities: [...rarities], sets: [...sets.entries()] };
  }, [lib.scans]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return lib.scans.filter((s) => {
      if (term && !`${s.card.name} ${s.card.setName} ${s.card.number}`.toLowerCase().includes(term)) return false;
      if (type !== ALL && !s.card.types.includes(type)) return false;
      if (rarity !== ALL && s.card.rarity !== rarity) return false;
      if (set !== ALL && s.card.setId !== set) return false;
      if (!matchesStamp([s.card.stamp], stamp)) return false;
      return true;
    });
  }, [lib.scans, q, type, rarity, set, stamp]);

  const selectedItems = lib.scans.filter((s) => selection.ids.has(s.id)).map((s) => ({ card: s.card, language: s.language }));
  const total = portfolioValueUsd(filtered.map((s) => s.card), source, rates);
  const hasFilters = q || type !== ALL || rarity !== ALL || set !== ALL || stamp !== "all";

  return (
    <div>
      <PageHeader
        eyebrow={lib.mode === "guest" ? "Modo invitado" : "Sincronizado"}
        title="Historial"
        action={lib.scans.length > 0 ? <SelectToggle selection={selection} /> : undefined}
      />
      {lib.scans.length > 0 && (
        <div className="px-5 pb-2">
          <DeckBuilderButton entries={lib.scans} sourceLabel="Historial" className="w-full" />
        </div>
      )}
      <div className="sticky top-0 z-20 space-y-3 px-5 pb-4 pt-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre, set o número" className="glass pl-10" />
        </div>
        <div className="no-scrollbar flex gap-2 overflow-x-auto">
          <FilterSelect value={type} onChange={setType} placeholder="Tipo" items={options.types.map((t) => [t, TYPE_LABELS[t] ?? t])} />
          <FilterSelect value={rarity} onChange={setRarity} placeholder="Rareza" items={options.rarities.map((r) => [r, rarityLabel(r)])} />
          <FilterSelect value={set} onChange={setSet} placeholder="Expansión" items={options.sets} />
          <StampFilterSelect value={stamp} onChange={setStamp} kinds={STAMP_KINDS} />
          {hasFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setQ("");
                setType(ALL);
                setRarity(ALL);
                setSet(ALL);
                setStamp("all");
              }}
            >
              <X /> Limpiar
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          {filtered.length} cartas · <span className="tabular font-semibold text-foreground">{fmtUsd(total)}</span>
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 px-5 sm:grid-cols-3">
        {!lib.ready && Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="aspect-[63/88] rounded-2xl" />)}
        {filtered.map((s) => (
          <SelectableTile
            key={s.id}
            active={selection.active}
            selected={selection.has(s.id)}
            onToggle={() => selection.toggle(s.id)}
            label={s.card.name}
          >
            <CardThumb
              card={s.card}
              language={s.language}
              quantity={ownedQty(lib.owned, s.cardId)}
              onClick={() => openCard({ id: s.cardId, locale: s.card.locale, snapshot: s.card, language: s.language })}
            />
            {!selection.active && (
              <button
                type="button"
                aria-label="Quitar del historial"
                onClick={async () => {
                  await lib.removeScan(s.id);
                  toast("Quitada del historial");
                }}
                className="glass-strong absolute right-3 top-3 grid size-8 place-items-center rounded-full text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="size-3.5" />
              </button>
            )}
          </SelectableTile>
        ))}
      </div>
      {selection.active && <div className="h-28" aria-hidden />}

      {lib.ready && lib.scans.length === 0 && (
        <div className="glass mx-5 rounded-3xl p-8 text-center">
          <p className="font-semibold">Aún no has guardado cartas</p>
          <p className="mt-1 text-sm text-muted-foreground">Escanea tu primera carta y guárdala en el historial.</p>
          <Button asChild variant="hero" className="mt-4">
            <Link to="/escaner">Ir al escáner</Link>
          </Button>
        </div>
      )}
      {lib.ready && lib.scans.length > 0 && filtered.length === 0 && (
        <p className="px-5 py-10 text-center text-sm text-muted-foreground">Ninguna carta coincide con tus filtros.</p>
      )}
      <SelectionBar
        selection={selection}
        visibleIds={filtered.map((s) => s.id)}
        items={selectedItems}
        deleteTitle={`¿Eliminar ${selection.ids.size} ${selection.ids.size === 1 ? "carta" : "cartas"} del historial?`}
        deleteDescription="Se quitarán de tu historial de escaneos. Tus colecciones no se modifican."
        onDelete={async () => {
          try {
            await lib.removeScans([...selection.ids]);
            toast(`${selection.ids.size} ${selection.ids.size === 1 ? "carta eliminada" : "cartas eliminadas"} del historial`);
          } catch {
            toast.error("No se pudieron eliminar las cartas.");
          }
        }}
      />
    </div>
  );
}

function FilterSelect({
  value,
  onChange,
  placeholder,
  items,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  items: [string, string][];
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="glass h-9 w-auto min-w-28 shrink-0 gap-2 rounded-full border-0 px-4 text-xs font-semibold">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent className="glass-strong rounded-2xl border-0">
        <SelectItem value={ALL}>{placeholder}: todas</SelectItem>
        {items.map(([v, label]) => (
          <SelectItem key={v} value={v}>
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
