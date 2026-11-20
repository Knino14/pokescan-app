import { type Context, createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { BookmarkPlus, Brush, Camera, Check, Download, ExternalLink, Globe, Loader2, Minus, Plus, ScanLine, X } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { HoloCard } from "./holo-card";
import { WallpaperLayer } from "./wallpaper";
import { AddToBinderButton } from "./add-to-binder";
import { PokedexCard } from "./pokedex-card";
import { useSettings } from "@/lib/app/settings";
import { LangBadge, RarityBadge, StampBadge, TypeBadge, typeVar } from "./badges";
import { STAMP_INFO, stampValueNote } from "@/lib/pokemon/stamps";
import { cardQuery, comparisonQuery, mexicoMarketQuery } from "@/lib/app/queries";
import { useMoney } from "@/lib/app/money";
import { useLibrary } from "@/lib/app/library";
import { LANGUAGES, cardImage, hdCandidates } from "@/lib/pokemon/labels";
import { getReferenceArt } from "@/lib/pokemon/catalog.functions";
import { eurToUsd, formatMoney, mexicoMarketRangeMxn, ownedQty } from "@/lib/pokemon/pricing";
import { holoTier } from "@/lib/pokemon/holo";
import { ebaySoldUrl, facebookMarketplaceUrl, mercadoLibreUrl, priceChartingUrl } from "@/lib/pokemon/market";
import { cachedHd, downloadHd } from "@/lib/app/hd-cache";
import type { CardSummary, LangCode, Locale } from "@/lib/pokemon/types";

export interface OpenCardInput {
  id: string;
  locale: Locale;
  snapshot?: CardSummary;
  language?: LangCode;
  scan?: { confidence: number; foil: string | null };
  /** The user's own cropped scan photo (data URL): shown when the card has no artwork that loads. */
  photo?: string | undefined;
}

// One context instance across hot module reloads (see settings.tsx).
const g_Ctx = globalThis as typeof globalThis & { __pkdx_Ctx?: Context<{ openCard: (input: OpenCardInput) => void }> };
const Ctx = (g_Ctx.__pkdx_Ctx ??= createContext<{ openCard: (input: OpenCardInput) => void }>({ openCard: () => {} }));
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
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-background/95 backdrop-blur-2xl data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
          <DialogPrimitive.Content className="fixed inset-0 z-50 overflow-y-auto overscroll-contain outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-bottom-8 duration-300">
            {current && <CardDetailBody key={current.id} input={current} onClose={() => setOpen(false)} />}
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
  const { settings } = useSettings();
  // Keep the snapshot's stand-in art (English reference or scan photo) when the fresh catalog data has no image.
  const base = cardQ.data ?? input.snapshot ?? null;
  const snapArt = input.snapshot?.image ? input.snapshot : null;
  const withArt = base && !base.image && snapArt ? { ...base, image: snapArt.image, imageSource: snapArt.imageSource ?? null } : base;
  // The stamp belongs to the user's copy (scan / saved snapshot), never to the fresh catalog data.
  const card = withArt && input.snapshot?.stamp ? { ...withArt, stamp: input.snapshot.stamp } : withArt;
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
  const tier = holoTier(card?.rarity, card?.name ?? "", input.scan?.foil);
  const qty = card ? ownedQty(lib.owned, card.id) : 1;
  const mx = mexicoMarketRangeMxn(valueUsd, rates, card);
  // Live Mercado Libre MX listings; the estimate above is only the fallback when none come back.
  const mlQ = useQuery({ ...mexicoMarketQuery(card ?? { id: input.id, name: "", number: "", setTotal: null }, language), enabled: !!card });
  const live = mlQ.data?.range ?? null;
  const liveFromSnippets = mlQ.data?.source === "snippets";

  // HD artwork: standard image by default; HD only once downloaded (kept in the HD cache).
  const [hdSrc, setHdSrc] = useState<string | null>(null);
  const [hdLoading, setHdLoading] = useState(false);
  /** No file above the standard image exists for this exact card: it is already the maximum quality. */
  const [hdMax, setHdMax] = useState(false);
  // Artwork fallbacks: a Japanese print whose own image fails borrows the exact same card's English art;
  // if there is none, the scan photo (or the silhouette) is shown by HoloCard.
  const fetchRefArt = useServerFn(getReferenceArt);
  const [refArt, setRefArt] = useState<string | null>(null);
  const [refTried, setRefTried] = useState(false);
  const [artFailed, setArtFailed] = useState(false);
  const image = refArt ?? card?.image ?? null;
  const autoHd = settings.autoHd;
  const onArtError = async () => {
    if (hdSrc) {
      setHdSrc(null); // a broken HD file falls back to the standard image of the same card
      return;
    }
    if (card?.locale === "ja" && !refTried && card.imageSource !== "en") {
      setRefTried(true);
      const u = await fetchRefArt({ data: { id: card.id, locale: "ja" } }).catch(() => null);
      if (u) {
        setRefArt(u);
        return;
      }
    }
    setArtFailed(true);
  };
  const artIsRef = !artFailed && (!!refArt || card?.imageSource === "en");
  const artIsPhoto = card?.imageSource === "photo" || ((artFailed || !image) && !!input.photo);
  useEffect(() => {
    let url: string | null = null;
    let cancelled = false;
    setHdSrc(null);
    setHdMax(!!image && hdCandidates(image).length === 0);
    (async () => {
      let u = await cachedHd(image).catch(() => null);
      // "Descargar ilustraciones en HD automáticamente": fetch + cache silently when not downloaded yet.
      if (!u && autoHd && hdCandidates(image).length && !cancelled) {
        setHdLoading(true);
        u = await downloadHd(image).catch(() => null);
        if (!cancelled) {
          setHdLoading(false);
          if (!u) setHdMax(true);
        }
      }
      url = u;
      if (cancelled) {
        if (u) URL.revokeObjectURL(u);
      } else setHdSrc(u);
    })();
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [image, autoHd]);
  // Ambient backdrop of this card's art; fades in once loaded and lives only inside the modal.
  const backdrop = cardImage(image, "low");
  const [backdropReady, setBackdropReady] = useState(false);
  const getHd = async () => {
    if (hdSrc || hdMax || !image) return;
    setHdLoading(true);
    try {
      const u = await downloadHd(image);
      if (u) {
        setHdSrc(u);
        toast.success("Arte HD descargado");
      } else {
        // TCGdex has nothing sharper for this exact card: keep its official image, no error.
        setHdMax(true);
        toast("Esta carta ya está en su máxima calidad disponible");
      }
    } finally {
      setHdLoading(false);
    }
  };

  const changeQty = async (next: number) => {
    if (!card || next < 1 || next > 99) return;
    try {
      await lib.setOwned(card.id, next);
    } catch {
      toast.error("No se pudo guardar la cantidad.");
    }
  };

  return (
    <div className="relative min-h-full" style={typeVar(glow)}>
      {/* The page behind is hidden by the overlay; the user's wallpaper is repeated here, under a mostly transparent energy-type wash. */}
      <WallpaperLayer />
      {backdrop && (
        <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
          <img
            src={backdrop}
            alt=""
            onLoad={() => setBackdropReady(true)}
            className="card-backdrop h-full w-full scale-[1.6] object-cover object-[50%_28%] blur-2xl transition-opacity duration-700 ease-out"
            style={{ opacity: backdropReady ? undefined : 0 }}
            draggable={false}
          />
        </div>
      )}
      <div aria-hidden className="energy-wash pointer-events-none fixed inset-0" />
      <div className="relative mx-auto max-w-xl px-5 pb-16">
        {/* Transparent header: the wash runs up to the screen edge; only the glass controls sit below the status bar. */}
        <div className="pointer-events-none sticky top-0 z-10 -mx-5 flex items-center justify-between px-5 pb-3 pt-[calc(env(safe-area-inset-top)+12px)] [&>*]:pointer-events-auto">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={getHd}
              disabled={!image || hdLoading || !!hdSrc || hdMax}
              aria-label={hdSrc ? "Arte HD descargado" : hdMax ? "Máx. calidad" : "Descargar arte en HD"}
              className="glass-strong relative grid size-10 place-items-center rounded-full disabled:opacity-100"
            >
              {hdLoading ? <Loader2 className="size-4 animate-spin" /> : hdSrc || hdMax ? <Check className="size-4 text-scanner" /> : <Download className="size-4" />}
              {hdSrc && (
                <span className="absolute -bottom-1 -right-1 rounded-full bg-scanner px-1.5 py-px text-[9px] font-bold leading-tight text-background">HD</span>
              )}
            </button>
            <DialogPrimitive.Title className="glass-strong rounded-full px-3 py-1.5 text-xs font-semibold">
              {input.scan ? "Resultado del escaneo" : "Detalle de carta"}
            </DialogPrimitive.Title>
            {hdMax && !hdSrc && (
              <span className="glass rounded-full px-2.5 py-1 text-[10px] font-bold tracking-wide text-scanner">Máx. calidad</span>
            )}
          </div>
          <DialogPrimitive.Description className="sr-only">Información, visor 3D y precios de la carta</DialogPrimitive.Description>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="glass-strong grid size-10 place-items-center rounded-full">
            <X className="size-5" />
          </button>
        </div>

        <div className="relative mt-2 flex justify-center">
          <div aria-hidden className="energy-aura pointer-events-none absolute inset-x-2 top-4 bottom-4 rounded-full" />
          {card ? (
            <HoloCard
              image={image}
              name={card.name}
              number={`${card.number}${card.setTotal ? `/${card.setTotal}` : ""}`}
              tier={tier}
              src={hdSrc}
              fallbackSrc={input.photo ?? null}
              onArtError={onArtError}
              defaultHoloOn={settings.holoDefault}
            />
          ) : (
            <Skeleton className="aspect-[63/88] w-[min(72vw,320px)] rounded-2xl" />
          )}
        </div>

        {card && (
          <>
            <div className="mt-6 text-center">
              <div className="flex flex-wrap items-center justify-center gap-2">
                <LangBadge lang={language} long />
                {artIsRef && (
                  <span className="glass inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                    <Globe className="size-3" /> Arte de referencia (EN)
                  </span>
                )}
                {!artIsRef && artIsPhoto && (
                  <span className="glass inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                    <Camera className="size-3" /> Foto de tu escaneo
                  </span>
                )}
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
                <RarityBadge rarity={card.rarity} name={card.name} />
                {card.stamp && <StampBadge stamp={card.stamp} />}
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

            <section className="glass specular mt-6 flex items-center justify-between gap-4 rounded-3xl px-5 py-4">
              <div className="min-w-0">
                <p className="text-sm font-semibold">Copias que tienes</p>
                <p className="tabular text-xs text-muted-foreground">
                  {qty > 1 && valueUsd != null ? `Tus ${qty} copias valen ${fmtUsd(valueUsd * qty)}` : "Se usa en tu portafolio y en el mazo recomendado"}
                </p>
              </div>
              <div className="glass-strong flex shrink-0 items-center gap-1 rounded-full p-1" role="group" aria-label="Copias que tienes">
                <button
                  type="button"
                  onClick={() => changeQty(qty - 1)}
                  disabled={qty <= 1}
                  aria-label="Quitar una copia"
                  className="grid size-9 place-items-center rounded-full hover:bg-accent disabled:opacity-40"
                >
                  <Minus className="size-4" />
                </button>
                <span className="tabular w-8 text-center text-lg font-bold" aria-live="polite">
                  {qty}
                </span>
                <button
                  type="button"
                  onClick={() => changeQty(qty + 1)}
                  disabled={qty >= 99}
                  aria-label="Añadir una copia"
                  className="grid size-9 place-items-center rounded-full hover:bg-accent disabled:opacity-40"
                >
                  <Plus className="size-4" />
                </button>
              </div>
            </section>

            <section className="glass specular mt-4 rounded-3xl p-5">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                Valor de mercado · {source === "tcgplayer" ? "TCGplayer" : "Cardmarket"}
              </p>
              <div className="mt-1 flex flex-wrap items-baseline gap-x-3">
                <span className="tabular text-4xl font-bold font-display">{fmtUsd(valueUsd)}</span>
                {currency !== "USD" && <span className="tabular text-sm text-muted-foreground">{fmtUsd(valueUsd, "USD")}</span>}
              </div>
              {card.stamp && (
                <p className="mt-2 rounded-2xl bg-gold/10 px-3 py-2 text-[11px] leading-relaxed text-foreground/85">
                  <span className="font-semibold text-gold">{STAMP_INFO[card.stamp].label}:</span> el precio de arriba es el de la versión
                  normal. {stampValueNote(card.stamp)}
                </p>
              )}
              {!card.stamp && card.stampVariants && card.stampVariants.length > 0 && (
                <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                  También existe con sello: {card.stampVariants.map((k) => STAMP_INFO[k].label).join(", ")}.
                </p>
              )}

              <div className="mt-5">
                <p className="mb-2 text-sm font-semibold">Comparativa por idioma</p>
                <div className="divide-y overflow-hidden rounded-2xl border">
                  {compQ.isLoading &&
                    [0, 1, 2].map((i) => (
                      <div key={i} className="px-3 py-3">
                        <Skeleton className="h-8 w-full" />
                      </div>
                    ))}
                  {compQ.data?.rows.map((row) => {
                    const usd = row.amount == null ? null : row.unit === "USD" ? row.amount : eurToUsd(row.amount, rates);
                    const isCurrent = row.lang === language || (language !== "JP" && language !== "EN" && row.lang === "ES");
                    return (
                      <div key={row.lang} className={isCurrent ? "flex items-center gap-3 bg-accent/60 px-3 py-3" : "flex items-center gap-3 px-3 py-3"}>
                        <LangBadge lang={row.lang} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{row.localName ?? LANGUAGES[row.lang]}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {LANGUAGES[row.lang]} · {row.source}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="tabular text-sm font-bold">{usd == null ? "No disponible" : fmtUsd(usd)}</p>
                          {currency !== "USD" && usd != null && <p className="tabular text-[11px] text-muted-foreground">{fmtUsd(usd, "USD")}</p>}
                        </div>
                      </div>
                    );
                  })}
                  {compQ.data && compQ.data.rows.length === 0 && (
                    <p className="px-3 py-3 text-center text-xs text-muted-foreground">Precios comparativos no disponibles por ahora.</p>
                  )}
                </div>
                <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                  Cardmarket agrupa las impresiones europeas (ES, FR, DE, IT) en un mismo listado. La versión japonesa se busca por Pokémon e ilustrador.
                </p>
              </div>
            </section>

            <section className="glass specular mt-4 rounded-3xl p-5" aria-labelledby="mx-market-title">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p id="mx-market-title" className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                    Mercado Secundario en México
                  </p>
                  <p className="text-xs text-muted-foreground">Referencia de jugadores</p>
                </div>
                {live ? (
                  <span className="shrink-0 rounded-full bg-success/20 px-2.5 py-1 text-[11px] font-semibold text-success">En vivo</span>
                ) : (
                  mx && <span className="shrink-0 rounded-full bg-accent px-2.5 py-1 text-[11px] font-semibold text-accent-foreground">{mx.label}</span>
                )}
              </div>
              {live ? (
                <>
                  <p className="mt-2 text-xs font-semibold">
                    {liveFromSnippets ? "Rango en México (Facebook Marketplace y Mercado Libre)" : "Rango en México (Mercado Libre MX)"}
                  </p>
                  <p className="font-display text-2xl font-bold">
                    <span className="whitespace-nowrap">{formatMoney(live.min, "MXN", true)}</span> –{" "}
                    <span className="whitespace-nowrap">{formatMoney(live.max, "MXN", true)}</span>
                  </p>
                  <p className="tabular mt-1 text-xs text-muted-foreground">
                    Mediana {formatMoney(live.median, "MXN", true)} · {live.count}{" "}
                    {liveFromSnippets ? (live.count === 1 ? "precio encontrado" : "precios encontrados") : live.count === 1 ? "publicación activa" : "publicaciones activas"}
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                    {liveFromSnippets
                      ? "Precios en pesos que aparecen en las vistas previas de búsqueda de publicaciones de esta carta (mismo número), sin lotes ni producto sellado. Pueden ser publicaciones antiguas; abre las búsquedas para confirmar:"
                      : "Precios de vendedores en Mercado Libre MX, sin lotes, producto sellado ni códigos digitales. Compara con ventas reales:"}
                  </p>
                </>
              ) : (
                <>
              <p className="mt-2 font-display text-2xl font-bold">
                {mx ? (
                  <>
                    <span className="whitespace-nowrap">{formatMoney(mx.low, "MXN", true)}</span> –{" "}
                    <span className="whitespace-nowrap">{formatMoney(mx.high, "MXN", true)}</span>
                  </>
                ) : (
                  "Sin referencia"
                )}
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                {mlQ.isLoading
                  ? "Buscando precios en Facebook Marketplace y Mercado Libre MX… "
                  : "No encontramos precios publicados de esta carta en México, así que mostramos una estimación de la comunidad. "}
                {mx?.profile === "staple"
                  ? "Las cartas jugables se pagan más en tiendas y grupos locales porque los jugadores buscan sus 4 copias."
                  : mx?.profile === "promo"
                    ? "Las promos llegan poco a México y suelen venderse por encima de la conversión del dólar."
                    : mx?.profile === "rare"
                      ? "Las cartas de colección se cotizan cerca de TCGplayer, más el envío e importación."
                      : mx?.profile === "bulk"
                        ? "Las comunes se venden por pieza o por lote a un precio mínimo."
                        : "Calculada sobre la conversión del dólar con el margen típico de envío e importación."}{" "}
                Compara con ventas reales:
              </p>
                </>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                {[
                  { label: "Facebook Marketplace", href: facebookMarketplaceUrl(card, language) },
                  { label: "Mercado Libre MX", href: mercadoLibreUrl(card, language) },
                  { label: "eBay (Vendidos)", href: ebaySoldUrl(card, language) },
                  { label: "PriceCharting", href: priceChartingUrl(card, language) },
                ].map((l) => (
                  <a
                    key={l.label}
                    href={l.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="glass-strong inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-transform duration-300 ease-spring hover:bg-secondary active:scale-95"
                  >
                    {l.label} <ExternalLink className="size-3.5 text-muted-foreground" />
                  </a>
                ))}
              </div>
            </section>

            <PokedexCard card={card} />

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
