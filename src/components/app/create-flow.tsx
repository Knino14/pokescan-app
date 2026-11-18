import { type Context, createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useQueries } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Check, ImageUp, Loader2, Minus, Plus, Search, Sparkles, Trash2, Wand2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/app/auth";
import { useLibrary } from "@/lib/app/library";
import { cardBatchQuery } from "@/lib/app/queries";
import { cardImage } from "@/lib/pokemon/labels";
import { chunk } from "@/lib/pokemon/sets";
import { countOwned, DECK_SIZE, deckTotal, maxDeckCopies, mergeDeckLines, setDeckQuantity } from "@/lib/pokemon/deck";
import { ENERGY_FILTERS, REGIONS, regionOfDex, SUBTYPE_FILTERS, subtypeOf } from "@/lib/pokemon/filters";
import { localCollectionName } from "@/lib/pokemon/naming";
import { suggestNameFn } from "@/lib/pokemon/naming.functions";
import { recommendDeckFn } from "@/lib/pokemon/deck.functions";
import type { DeckReport } from "@/lib/pokemon/deck.server";
import type { CardSummary, Deck, DeckEntry, LangCode } from "@/lib/pokemon/types";
import { CardArt } from "./card-thumb";
import { fileToWallpaper } from "./wallpaper";

export type FlowMode = "binder" | "deck";

export interface CreateFlowInput {
  mode: FlowMode;
  /** Cards pre-selected (e.g. the card open in Card Detail). */
  preselect?: { card: CardSummary; language: LangCode }[];
  /** Existing deck to edit. */
  deck?: Deck;
  /** Open the new binder after saving (only from the Colecciones tab). */
  openAfterSave?: boolean;
}

type Api = { openCreate: (input: CreateFlowInput) => void };
// One context instance across hot module reloads (see settings.tsx).
const g_Ctx = globalThis as typeof globalThis & { __pkdx_CreateFlow?: Context<Api> };
const Ctx = (g_Ctx.__pkdx_CreateFlow ??= createContext<Api>({ openCreate: () => {} }));
export const useCreateFlow = () => useContext(Ctx);

export function CreateFlowProvider({ children }: { children: ReactNode }) {
  const [input, setInput] = useState<CreateFlowInput | null>(null);
  const [open, setOpen] = useState(false);
  const [nonce, setNonce] = useState(0);
  const openCreate = useCallback((next: CreateFlowInput) => {
    setInput(next);
    setNonce((n) => n + 1);
    setOpen(true);
  }, []);
  return (
    <Ctx.Provider value={{ openCreate }}>
      {children}
      <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-[60] bg-background/95 backdrop-blur-2xl data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
          <DialogPrimitive.Content
            aria-describedby={undefined}
            className="fixed inset-0 z-[60] overflow-y-auto overscroll-contain outline-none duration-300 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-bottom-8"
          >
            {input && <FlowBody key={nonce} input={input} onClose={() => setOpen(false)} />}
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </Ctx.Provider>
  );
}

interface PoolCard {
  card: CardSummary;
  language: LangCode;
}

const ALL = "__all";

function FlowBody({ input, onClose }: { input: CreateFlowInput; onClose: () => void }) {
  const lib = useLibrary();
  const { user } = useAuth();
  const navigate = useNavigate();
  const isDeck = input.mode === "deck";
  const [step, setStep] = useState<"pick" | "customize">(input.deck ? "customize" : "pick");
  const [selected, setSelected] = useState<DeckEntry[]>(() =>
    input.deck
      ? input.deck.cards
      : (input.preselect ?? []).map((p) => ({ cardId: p.card.id, card: p.card, language: p.language, quantity: 1 })),
  );
  const [name, setName] = useState(input.deck?.name ?? "");
  const [cover, setCover] = useState<string | null>(input.deck?.cover ?? null);
  const [saving, setSaving] = useState(false);

  // Inventory: every unique card in Historial + Colecciones, plus pre-selected / deck cards.
  const pool = useMemo(() => {
    const m = new Map<string, PoolCard>();
    const add = (card: CardSummary, language: LangCode) => !m.has(card.id) && m.set(card.id, { card, language });
    selected.forEach((s) => add(s.card, s.language));
    lib.scans.forEach((s) => add(s.card, s.language));
    lib.binders.forEach((b) => b.cards.forEach((c) => add(c.card, c.language)));
    return [...m.values()];
    // Selected cards are only seeded once; the pool must not reshuffle while picking.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lib.scans, lib.binders]);

  // Older snapshots lack stage / Pokédex number: refresh those in batches for the Categoría / Región filters.
  const missing = useMemo(() => pool.filter((p) => p.card.stage === undefined && p.card.locale === "en").map((p) => p.card.id).slice(0, 200), [pool]);
  const batches = useQueries({ queries: chunk(missing, 20).map((ids) => cardBatchQuery(ids)) });
  const fresh = useMemo(() => {
    const m = new Map<string, CardSummary>();
    batches.forEach((b) => b.data?.forEach((c) => m.set(c.id, c)));
    return m;
  }, [batches]);
  const enriched = useCallback(
    (c: CardSummary): CardSummary => {
      const f = fresh.get(c.id);
      return f ? { ...c, stage: f.stage ?? null, dexId: c.dexId ?? f.dexId } : c;
    },
    [fresh],
  );

  const toggle = (p: PoolCard) =>
    setSelected((cur) => (cur.some((c) => c.cardId === p.card.id) ? cur.filter((c) => c.cardId !== p.card.id) : setDeckQuantity(cur, { cardId: p.card.id, card: p.card, language: p.language }, 1)));
  const setQty = (p: PoolCard, q: number) => setSelected((cur) => setDeckQuantity(cur, { cardId: p.card.id, card: p.card, language: p.language }, q));

  const save = async () => {
    if (!selected.length || !name.trim()) return;
    setSaving(true);
    try {
      const finalCover = cover ?? cardImage(selected[0]?.card.image, "low");
      if (isDeck) {
        const draft = { name, cover: finalCover, cards: selected };
        if (input.deck) await lib.updateDeck(input.deck.id, draft);
        else await lib.createDeck(draft);
        toast.success(input.deck ? "Mazo actualizado" : "Mazo guardado");
        onClose();
      } else {
        const binder = await lib.createBinder(name, finalCover);
        await lib.addManyToBinder(
          binder.id,
          selected.map((s) => ({ card: s.card, language: s.language })),
        );
        toast.success(`Colección “${binder.name}” creada`);
        onClose();
        if (input.openAfterSave) navigate({ to: "/coleccion/$id", params: { id: binder.id } });
      }
    } catch {
      toast.error(isDeck ? "No se pudo guardar el mazo." : "No se pudo crear la colección.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!input.deck) return;
    try {
      await lib.deleteDeck(input.deck.id);
      toast.success("Mazo eliminado");
      onClose();
    } catch {
      toast.error("No se pudo eliminar el mazo.");
    }
  };

  return step === "pick" ? (
    <PickStep
      isDeck={isDeck}
      pool={pool}
      enriched={enriched}
      selected={selected}
      onToggle={toggle}
      onQty={setQty}
      onClose={onClose}
      onDone={() => setStep("customize")}
    />
  ) : (
    <CustomizeStep
      isDeck={isDeck}
      editing={!!input.deck}
      signedIn={!!user}
      pool={pool}
      selected={selected}
      setSelected={setSelected}
      name={name}
      setName={setName}
      cover={cover}
      setCover={setCover}
      saving={saving}
      onBack={() => setStep("pick")}
      onClose={onClose}
      onSave={save}
      onDelete={remove}
    />
  );
}

/* ---------------- Step 1: card picker ---------------- */

function PickStep({
  isDeck,
  pool,
  enriched,
  selected,
  onToggle,
  onQty,
  onClose,
  onDone,
}: {
  isDeck: boolean;
  pool: PoolCard[];
  enriched: (c: CardSummary) => CardSummary;
  selected: DeckEntry[];
  onToggle: (p: PoolCard) => void;
  onQty: (p: PoolCard, q: number) => void;
  onClose: () => void;
  onDone: () => void;
}) {
  const [text, setText] = useState("");
  const [energy, setEnergy] = useState(ALL);
  const [subtype, setSubtype] = useState(ALL);
  const [region, setRegion] = useState(ALL);
  const [set, setSet] = useState(ALL);

  const sets = useMemo(() => {
    const m = new Map<string, string>();
    pool.forEach((p) => p.card.setName && m.set(p.card.setId || p.card.setName, p.card.setName));
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1], "es"));
  }, [pool]);

  const qtyOf = (id: string) => selected.find((s) => s.cardId === id)?.quantity ?? 0;
  const total = deckTotal(selected);
  const needle = text.trim().toLowerCase();
  const visible = pool.filter((p) => {
    const c = enriched(p.card);
    if (needle && !c.name.toLowerCase().includes(needle)) return false;
    if (energy !== ALL && !c.types.includes(energy)) return false;
    if (subtype !== ALL && subtypeOf(c) !== subtype) return false;
    if (region !== ALL && regionOfDex(c.dexId) !== region) return false;
    if (set !== ALL && (c.setId || c.setName) !== set) return false;
    return true;
  });
  const anyFilter = energy !== ALL || subtype !== ALL || region !== ALL || set !== ALL || !!needle;

  return (
    <div className="mx-auto min-h-full max-w-3xl pb-40">
      <div className="pt-safe-3 sticky top-0 z-10 bg-background/60 px-5 pb-3 backdrop-blur-xl">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-scanner">Paso 1 de 2</p>
            <DialogPrimitive.Title className="truncate text-xl font-bold">{isDeck ? "Elige las cartas del mazo" : "Elige tus cartas"}</DialogPrimitive.Title>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="glass-strong grid size-10 shrink-0 place-items-center rounded-full">
            <X className="size-5" />
          </button>
        </div>
        <div className="glass mt-3 flex h-11 items-center gap-2 rounded-full px-4">
          <Search className="size-4 text-muted-foreground" />
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Buscar en tu inventario"
            aria-label="Buscar en tu inventario"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <FilterSelect label="Tipo de Energía" value={energy} onChange={setEnergy} options={ENERGY_FILTERS} />
          <FilterSelect label="Categoría" value={subtype} onChange={setSubtype} options={SUBTYPE_FILTERS} />
          <FilterSelect label="Región" value={region} onChange={setRegion} options={REGIONS.map((r) => ({ value: r.name, label: r.name }))} />
          <FilterSelect label="Expansión" value={set} onChange={setSet} options={sets.map(([value, label]) => ({ value, label }))} />
        </div>
      </div>

      <p className="tabular px-5 pb-3 pt-1 text-xs text-muted-foreground">
        {pool.length === 0
          ? "Tu inventario está vacío."
          : anyFilter
            ? `${visible.length} de ${pool.length} cartas`
            : `${pool.length} cartas en tu Historial y Colecciones`}
      </p>

      <div className="grid grid-cols-3 gap-3 px-5 sm:grid-cols-4 lg:grid-cols-5">
        {visible.map((p) => {
          const q = qtyOf(p.card.id);
          const on = q > 0;
          const max = on ? maxDeckCopies(selected, p.card) : 0;
          return (
            <div key={p.card.id}>
              <button
                type="button"
                onClick={() => onToggle(p)}
                aria-pressed={on}
                aria-label={`${on ? "Quitar" : "Elegir"} ${p.card.name}`}
                className={cn(
                  "glass specular relative block w-full rounded-xl p-1 transition-transform duration-300 ease-spring active:scale-95",
                  on && "ring-2 ring-scanner",
                )}
              >
                <CardArt image={p.card.image} name={p.card.name} className={cn("rounded-lg transition-opacity", !on && selected.length > 0 && "opacity-80")} />
                <span
                  className={cn(
                    "absolute right-2 top-2 grid size-6 place-items-center rounded-full border-2 transition-colors",
                    on ? "border-scanner bg-scanner text-background" : "border-foreground/50 bg-background/50",
                  )}
                >
                  {on && <Check className="size-3.5" />}
                </span>
                {isDeck && on && (
                  <span className="tabular absolute bottom-2 left-2 rounded-full bg-scanner px-2 py-0.5 text-[11px] font-bold text-background">x{q}</span>
                )}
              </button>
              <p className="mt-1 truncate text-xs font-semibold">{p.card.name}</p>
              {isDeck && on ? (
                <div className="glass mt-1 flex items-center justify-between rounded-full p-0.5" role="group" aria-label={`Copias de ${p.card.name}`}>
                  <button type="button" onClick={() => onQty(p, q - 1)} aria-label="Una copia menos" className="grid size-7 place-items-center rounded-full hover:bg-secondary">
                    <Minus className="size-3.5" />
                  </button>
                  <span className="tabular text-xs font-bold">{q}</span>
                  <button
                    type="button"
                    onClick={() => onQty(p, q + 1)}
                    disabled={q >= max}
                    aria-label="Una copia más"
                    className="grid size-7 place-items-center rounded-full hover:bg-secondary disabled:opacity-30"
                  >
                    <Plus className="size-3.5" />
                  </button>
                </div>
              ) : (
                <p className="truncate text-[10px] text-muted-foreground">{p.card.setName}</p>
              )}
            </div>
          );
        })}
      </div>
      {pool.length > 0 && visible.length === 0 && <p className="px-5 py-10 text-center text-sm text-muted-foreground">Ninguna carta coincide con estos filtros.</p>}
      {pool.length === 0 && (
        <p className="px-5 py-10 text-center text-sm text-muted-foreground">Escanea o guarda cartas en tu Historial para poder elegirlas aquí.</p>
      )}

      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex justify-center px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
        <div className="glass-strong specular pointer-events-auto flex w-full max-w-md items-center justify-between gap-3 rounded-[1.75rem] p-2.5 pl-5">
          <p className="tabular text-sm font-semibold">
            {isDeck ? (
              <>
                {total}/{DECK_SIZE} cartas
              </>
            ) : (
              <>
                {selected.length} {selected.length === 1 ? "seleccionada" : "seleccionadas"}
              </>
            )}
          </p>
          <Button variant="hero" className="h-11 px-7" disabled={selected.length === 0} onClick={onDone}>
            Listo
          </Button>
        </div>
      </div>
    </div>
  );
}

function FilterSelect({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={label} className={cn("glass h-10 rounded-full border-0 text-xs", value !== ALL && "ring-2 ring-scanner/60")}>
        <SelectValue placeholder={label} />
      </SelectTrigger>
      <SelectContent className="z-[70]">
        <SelectItem value={ALL}>{label}: todos</SelectItem>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/* ---------------- Step 2: customize ---------------- */

function CustomizeStep({
  isDeck,
  editing,
  signedIn,
  pool,
  selected,
  setSelected,
  name,
  setName,
  cover,
  setCover,
  saving,
  onBack,
  onClose,
  onSave,
  onDelete,
}: {
  isDeck: boolean;
  editing: boolean;
  signedIn: boolean;
  pool: PoolCard[];
  selected: DeckEntry[];
  setSelected: (fn: (cur: DeckEntry[]) => DeckEntry[]) => void;
  name: string;
  setName: (v: string) => void;
  cover: string | null;
  setCover: (v: string | null) => void;
  saving: boolean;
  onBack: () => void;
  onClose: () => void;
  onSave: () => void;
  onDelete: () => void;
}) {
  const suggest = useServerFn(suggestNameFn);
  const recommend = useServerFn(recommendDeckFn);
  const lib = useLibrary();
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const [tried, setTried] = useState<string[]>([]);
  const [naming, setNaming] = useState(false);
  const [optimizing, setOptimizing] = useState(false);
  const [report, setReport] = useState<DeckReport | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const shownCover = cover ?? cardImage(selected[0]?.card.image, "low");
  const total = deckTotal(selected);

  const recommendName = async () => {
    setNaming(true);
    const avoid = [...tried, name].filter(Boolean).slice(-12);
    let next: string | null = null;
    if (signedIn) {
      const res = await suggest({
        data: {
          kind: isDeck ? "deck" : "binder",
          cards: selected.slice(0, 40).map((s) => ({ name: s.card.name.slice(0, 80), types: s.card.types.slice(0, 4), setName: s.card.setName.slice(0, 80) })),
          avoid,
        },
      }).catch(() => null);
      next = res?.name && !avoid.some((a) => a.toLowerCase() === res.name!.toLowerCase()) ? res.name : null;
    }
    next ??= localCollectionName(selected.map((s) => s.card), isDeck ? "deck" : "binder", avoid);
    setTried((t) => [...t, next!]);
    setName(next);
    setNaming(false);
  };

  const optimize = async () => {
    if (!signedIn) {
      toast("Inicia sesión para usar la IA", { action: { label: "Entrar", onClick: () => (onClose(), navigate({ to: "/auth" })) } });
      return;
    }
    setOptimizing(true);
    try {
      const inventory = [...lib.scans, ...lib.binders.flatMap((b) => b.cards), ...selected.map((s) => ({ cardId: s.cardId, card: s.card }))];
      const counted = countOwned(inventory, lib.owned).slice(0, 150);
      const res = await recommend({
        data: {
          cards: counted.map(({ card, count }) => ({
            id: card.id,
            locale: card.locale,
            count: Math.min(Math.max(count, selected.find((s) => s.cardId === card.id)?.quantity ?? 1), 99),
            name: card.name.slice(0, 120),
            category: card.category,
            types: card.types.slice(0, 4),
            hp: card.hp,
            setName: card.setName.slice(0, 120),
            number: card.number.slice(0, 30),
            image: card.image,
          })),
          focus: selected.map((s) => s.cardId).slice(0, 60),
        },
      });
      if (!res.report) {
        toast.error(res.error ?? "No pudimos optimizar el mazo.");
        return;
      }
      const lookup = new Map<string, Omit<DeckEntry, "quantity">>();
      pool.forEach((p) => lookup.set(p.card.id, { cardId: p.card.id, card: p.card, language: p.language }));
      selected.forEach((s) => lookup.set(s.cardId, { cardId: s.cardId, card: s.card, language: s.language }));
      const lines = [...res.report.groups.pokemon, ...res.report.groups.trainers, ...res.report.groups.energy];
      const merged = mergeDeckLines(selected, lines, lookup);
      setSelected(() => merged);
      setReport(res.report);
      const added = deckTotal(merged) - total;
      toast.success(added > 0 ? "La IA completó tu mazo con tus cartas" : "Tu mazo ya usa tus mejores cartas");
    } catch {
      toast.error("No pudimos contactar a la IA.");
    } finally {
      setOptimizing(false);
    }
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      setCover(await fileToWallpaper(file));
    } catch {
      toast.error("No pudimos usar esa imagen.");
    }
  };

  return (
    <div className="mx-auto min-h-full max-w-xl px-5 pb-36">
      <div className="pt-safe-3 sticky top-0 z-10 -mx-5 flex items-center justify-between gap-3 bg-background/60 px-5 pb-3 backdrop-blur-xl">
        <button type="button" onClick={onBack} aria-label="Volver a elegir cartas" className="glass-strong grid size-10 place-items-center rounded-full">
          <ArrowLeft className="size-5" />
        </button>
        <div className="min-w-0 flex-1 text-center">
          <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-scanner">{editing ? "Editar mazo" : "Paso 2 de 2"}</p>
          <DialogPrimitive.Title className="truncate text-base font-bold">{isDeck ? "Personaliza tu mazo" : "Personaliza tu colección"}</DialogPrimitive.Title>
        </div>
        <button type="button" onClick={onClose} aria-label="Cerrar" className="glass-strong grid size-10 place-items-center rounded-full">
          <X className="size-5" />
        </button>
      </div>

      <section className="glass-strong specular mt-2 rounded-[2rem] p-4">
        {/* 1. Cover */}
        <p className="px-1 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Portada</p>
        <div className="relative mt-2 aspect-[16/9] overflow-hidden rounded-3xl bg-muted">
          {shownCover && <img src={shownCover} alt="Portada" className="h-full w-full scale-[1.4] object-cover object-[50%_26%]" draggable={false} />}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-background/80 to-transparent p-3">
            <p className="truncate text-lg font-bold">{name || (isDeck ? "Mi mazo" : "Mi colección")}</p>
          </div>
        </div>
        <div className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="grid w-14 shrink-0 place-items-center rounded-lg border-2 border-dashed border-glass-border text-muted-foreground"
            aria-label="Subir imagen de portada"
          >
            <ImageUp className="size-5" />
          </button>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
          {selected.map((s) => {
            const src = cardImage(s.card.image, "low");
            const on = shownCover === src;
            return (
              <button
                key={s.cardId}
                type="button"
                onClick={() => setCover(src)}
                aria-label={`Usar ${s.card.name} como portada`}
                aria-pressed={on}
                className={cn("w-14 shrink-0 rounded-lg transition-transform active:scale-95", on && "ring-2 ring-scanner ring-offset-2 ring-offset-background")}
              >
                <CardArt image={s.card.image} name={s.card.name} className="rounded-md" />
              </button>
            );
          })}
        </div>

        {/* 2. Name */}
        <label htmlFor="flow-name" className="mt-5 block px-1 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          Nombre
        </label>
        <Input
          id="flow-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={isDeck ? "Ej. Furia Dragón" : "Ej. Kanto clásico"}
          maxLength={50}
          className="mt-2 h-12 rounded-2xl text-base"
        />
        <Button variant="glass" className="mt-2 h-10 gap-2" onClick={recommendName} disabled={naming}>
          {naming ? <Loader2 className="animate-spin" /> : <Sparkles className="text-gold" />} Nombre recomendado
        </Button>

        {isDeck && (
          <div className="mt-5 rounded-3xl bg-secondary/50 p-4">
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold">Cartas del mazo</span>
              <span className={cn("tabular font-bold", total === DECK_SIZE ? "text-success" : "text-foreground")}>
                {total}/{DECK_SIZE}
              </span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-background/60">
              <div className={cn("h-full rounded-full transition-[width] duration-500", total === DECK_SIZE ? "bg-success" : "bg-scanner")} style={{ width: `${(total / DECK_SIZE) * 100}%` }} />
            </div>
            <p className="mt-2 text-[11px] text-muted-foreground">Máximo 4 copias por nombre (la Energía básica no tiene límite).</p>
            <Button variant="hero" className="mt-3 h-11 w-full gap-2" onClick={optimize} disabled={optimizing}>
              {optimizing ? <Loader2 className="animate-spin" /> : <Wand2 />} {optimizing ? "Optimizando…" : "Optimizar / Completar con IA"}
            </Button>
            {report && (
              <div className="mt-3 space-y-2 text-xs">
                <p>
                  <span className="font-semibold">{report.archetype}</span> · {report.format}
                </p>
                {report.summary && <p className="text-muted-foreground">{report.summary}</p>}
                {total < DECK_SIZE && report.recommendations.length > 0 && (
                  <div>
                    <p className="font-semibold">Para llegar a 60 te faltan:</p>
                    <ul className="mt-1 space-y-0.5 text-muted-foreground">
                      {report.recommendations.slice(0, 6).map((r, i) => (
                        <li key={`${r.name}-${i}`}>
                          <span className="tabular font-semibold text-foreground">{r.quantity}×</span> {r.name}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* 3. Selected cards + add slot */}
        <p className="mt-5 px-1 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          {selected.length} {selected.length === 1 ? "carta elegida" : "cartas elegidas"}
        </p>
        <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-5">
          {selected.map((s) => (
            <div key={s.cardId} className="relative">
              <CardArt image={s.card.image} name={s.card.name} className="rounded-md" />
              {isDeck && (
                <span className="tabular absolute bottom-1 left-1 rounded-full bg-scanner px-1.5 py-px text-[10px] font-bold text-background">x{s.quantity}</span>
              )}
            </div>
          ))}
          <button
            type="button"
            onClick={onBack}
            aria-label="Añadir más cartas"
            className="grid aspect-[63/88] place-items-center rounded-md border-2 border-dashed border-glass-border text-muted-foreground transition-colors hover:border-scanner hover:text-scanner"
          >
            <Plus className="size-7" />
          </button>
        </div>

        {editing && (
          <div className="mt-6 border-t pt-4">
            {confirmDelete ? (
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm">¿Eliminar este mazo?</p>
                <div className="flex gap-2">
                  <Button variant="glass" size="sm" onClick={() => setConfirmDelete(false)}>
                    Cancelar
                  </Button>
                  <Button variant="destructive" size="sm" onClick={onDelete}>
                    Eliminar
                  </Button>
                </div>
              </div>
            ) : (
              <Button variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setConfirmDelete(true)}>
                <Trash2 /> Eliminar mazo
              </Button>
            )}
          </div>
        )}
      </section>

      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex justify-center px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
        <Button
          variant="hero"
          size="lg"
          className="pointer-events-auto h-12 w-full max-w-md"
          onClick={onSave}
          disabled={saving || !name.trim() || selected.length === 0}
        >
          {saving ? <Loader2 className="animate-spin" /> : <Check />} {isDeck ? "Guardar mazo" : "Guardar colección"}
        </Button>
      </div>
    </div>
  );
}
