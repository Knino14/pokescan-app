import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { BookmarkPlus, Brush, Check, ScanLine, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { HoloCard } from "./holo-card";
import { AddToBinderButton } from "./add-to-binder";
import { LangBadge, RarityBadge, TypeBadge, typeVar } from "./badges";
import { cardQuery, comparisonQuery } from "@/lib/app/queries";
import { useMoney } from "@/lib/app/money";
import { useLibrary } from "@/lib/app/library";
import { LANGUAGES } from "@/lib/pokemon/labels";
import { eurToUsd } from "@/lib/pokemon/pricing";
import type { CardSummary, LangCode, Locale } from "@/lib/pokemon/types";

export interface OpenCardInput {
  id: string;
  locale: Locale;
  snapshot?: CardSummary;
  language?: LangCode;
  scan?: { confidence: number; foil: string | null };
}

const Ctx = createContext<{ openCard: (input: OpenCardInput) => void }>({ openCard: () => {} });
export const useCardDetail = () => useContext(Ctx);

export function CardDetailProvider({ children }: { children: ReactNode }) {
  const [current, setCurrent] = useState<OpenCardInput | null>(null);
  const [open, setOpen] = useState(false);
  const openCard = useCallback((input: OpenCardInput) => {
    setCurrent(input);
    setOpen(true);
  }, []);
  return (
    <Ctx.Provider value={{ openCard }}>
      {children}
      <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-background/70 backdrop-blur-xl data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
          <DialogPrimitive.Content className="fixed inset-0 z-50 overflow-y-auto overscroll-contain outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-bottom-8 duration-300">
            {current && <CardDetailBody input={current} onClose={() => setOpen(false)} />}
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </Ctx.Provider>
  );
}

function CardDetailBody({ input, onClose }: { input: OpenCardInput; onClose: () => void }) {
  const lib = useLibrary();
  const { fmtUsd, cardUsd, currency, source } = useMoney();
  const cardQ = useQuery(
    input.snapshot
      ? { ...cardQuery(input.id, input.locale), initialData: input.snapshot, initialDataUpdatedAt: 0 }
      : cardQuery(input.id, input.locale),
  );
  const compQ = useQuery(comparisonQuery(input.id, input.locale));
  const { rates } = useMoney();
  const card = cardQ.data ?? input.snapshot ?? null;
  const language: LangCode = input.language ?? (input.locale === "ja" ? "JP" : "EN");
  const [saved, setSaved] = useState(false);

  const save = async () => {
    if (!card) return;
    try {
      await lib.addScan(card, language);
      setSaved(true);
      toast.success("Guardada en tu historial");
    } catch {
      toast.error("No se pudo guardar la carta.");
    }
  };

  const valueUsd = card ? cardUsd(card) : null;
  const glow = card?.types[0];
  const rarity = (card?.rarity ?? "").toLowerCase();
  const intensity = /secret|special|hyper|ultra|illustration|holo|rare/.test(rarity) ? 1 : 0.55;

  return (
    <div className="aurora min-h-full" style={typeVar(glow)}>
      <div className="mx-auto max-w-xl px-5 pb-16">
        <div className="pt-safe sticky top-0 z-10 flex items-center justify-between py-3">
          <DialogPrimitive.Title className="glass rounded-full px-3 py-1.5 text-xs font-semibold">
            {input.scan ? "Resultado del escaneo" : "Detalle de carta"}
          </DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">Información, visor 3D y precios de la carta</DialogPrimitive.Description>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="glass grid size-10 place-items-center rounded-full">
            <X className="size-5" />
          </button>
        </div>

        <div className="relative mt-2 flex justify-center">
          <div className="pointer-events-none absolute inset-x-10 top-10 bottom-10 rounded-full bg-[var(--glow)] opacity-30 blur-3xl" />
          {card ? <HoloCard image={card.image} name={card.name} intensity={intensity} /> : <Skeleton className="aspect-[63/88] w-[min(72vw,320px)] rounded-2xl" />}
        </div>

        {card && (
          <>
            <div className="mt-6 text-center">
              <div className="flex flex-wrap items-center justify-center gap-2">
                <LangBadge lang={language} long />
                {input.scan && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-1 text-xs font-semibold text-accent-foreground">
                    <ScanLine className="size-3.5" /> {Math.round(input.scan.confidence * 100)}% de coincidencia
                  </span>
                )}
              </div>
              <h2 className="mt-3 text-3xl font-bold">{card.name}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {card.setName} · #{card.number}
                {card.setTotal ? `/${card.setTotal}` : ""}
                {card.hp ? ` · ${card.hp} PS` : ""}
              </p>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                {card.types.map((t) => (
                  <TypeBadge key={t} type={t} />
                ))}
                <RarityBadge rarity={card.rarity} />
                {input.scan?.foil && <span className="rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold">{input.scan.foil}</span>}
              </div>
              {card.illustrator && (
                <Link
                  to="/ilustrador/$name"
                  params={{ name: card.illustrator }}
                  onClick={onClose}
                  className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  <Brush className="size-3.5" /> Ilus. {card.illustrator}
                </Link>
              )}
            </div>

            <section className="glass specular mt-6 rounded-3xl p-5">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                Valor de mercado · {source === "tcgplayer" ? "TCGplayer" : "Cardmarket"}
              </p>
              <div className="mt-1 flex flex-wrap items-baseline gap-x-3">
                <span className="tabular text-4xl font-bold font-display">{fmtUsd(valueUsd)}</span>
                {currency !== "USD" && <span className="tabular text-sm text-muted-foreground">{fmtUsd(valueUsd, "USD")}</span>}
              </div>

              <div className="mt-5">
                <p className="mb-2 text-sm font-semibold">Comparativa por idioma</p>
                <div className="overflow-hidden rounded-2xl border">
                  <table className="w-full text-sm">
                    <thead className="bg-muted text-xs text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2 text-left font-semibold">Idioma</th>
                        <th className="px-3 py-2 text-left font-semibold">Fuente</th>
                        <th className="px-3 py-2 text-right font-semibold">{currency}</th>
                        {currency !== "USD" && <th className="px-3 py-2 text-right font-semibold">USD</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {compQ.isLoading &&
                        [0, 1, 2].map((i) => (
                          <tr key={i} className="border-t">
                            <td colSpan={4} className="px-3 py-3">
                              <Skeleton className="h-4 w-full" />
                            </td>
                          </tr>
                        ))}
                      {compQ.data?.rows.map((row) => {
                        const usd = row.amount == null ? null : row.unit === "USD" ? row.amount : eurToUsd(row.amount, rates);
                        const isCurrent = row.lang === language || (language !== "JP" && language !== "EN" && row.lang === "ES");
                        return (
                          <tr key={row.lang} className={isCurrent ? "border-t bg-accent/60" : "border-t"}>
                            <td className="px-3 py-2.5">
                              <div className="flex items-center gap-2">
                                <LangBadge lang={row.lang} />
                                <span className="truncate text-xs text-muted-foreground">{row.localName ?? LANGUAGES[row.lang]}</span>
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-xs text-muted-foreground">{row.source}</td>
                            <td className="tabular px-3 py-2.5 text-right font-semibold">{usd == null ? "No disponible" : fmtUsd(usd)}</td>
                            {currency !== "USD" && <td className="tabular px-3 py-2.5 text-right text-xs text-muted-foreground">{usd == null ? "—" : fmtUsd(usd, "USD")}</td>}
                          </tr>
                        );
                      })}
                      {compQ.data && compQ.data.rows.length === 0 && (
                        <tr className="border-t">
                          <td colSpan={4} className="px-3 py-3 text-center text-xs text-muted-foreground">
                            Precios comparativos no disponibles por ahora.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                  Cardmarket agrupa las impresiones europeas (ES, FR, DE, IT) en un mismo listado. La versión japonesa se busca por Pokémon e ilustrador.
                </p>
              </div>
            </section>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <Button variant="hero" size="lg" className="w-full" onClick={save} disabled={saved}>
                {saved ? <Check /> : <BookmarkPlus />} {saved ? "Guardada" : "Guardar en Historial"}
              </Button>
              <AddToBinderButton card={card} language={language} />
            </div>
          </>
        )}
        {!card && !cardQ.isLoading && <p className="mt-8 text-center text-sm text-muted-foreground">No pudimos cargar esta carta.</p>}
      </div>
    </div>
  );
}
