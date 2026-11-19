import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { CameraOff, Check, ImageUp, Loader2, ScanLine, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { scanCard } from "@/lib/pokemon/scan.functions";
import { getCardsByIds } from "@/lib/pokemon/catalog.functions";
import { useAuth } from "@/lib/app/auth";
import { comparisonQuery } from "@/lib/app/queries";
import { useCardDetail } from "@/components/app/card-detail";
import { Pokeball } from "@/components/app/pokeball";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/escaner")({
  head: () => ({
    meta: [
      { title: "Escáner · PokéScan TCG" },
      { name: "description", content: "Escanea tu carta Pokémon con la cámara y descubre su idioma, rareza y precio." },
      { property: "og:title", content: "Escáner de cartas Pokémon con IA" },
      { property: "og:description", content: "Apunta la cámara a tu carta y obtén su valor al instante." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Scanner,
});

const DEMO_SCAN_IDS = ["sv03.5-199", "swsh7-215", "sv08-238", "swsh11-186", "sv06-214"];
type CamState = "starting" | "live" | "denied" | "unsupported";

/** Visible scan progress: 1 photo frozen, 2 AI identification, 3 prices, 4 done. */
type Step = 0 | 1 | 2 | 3 | 4;
const STEPS = [
  { step: 1, label: "Foto capturada", pct: 25 },
  { step: 2, label: "Identificando carta con IA", pct: 60 },
  { step: 3, label: "Consultando precios y mercado", pct: 90 },
] as const;
const STEP_PCT: Record<Step, number> = { 0: 0, 1: 25, 2: 60, 3: 90, 4: 100 };
/** Longer transitions for the slow steps so the bar keeps moving while we wait. */
const STEP_MS: Record<Step, number> = { 0: 0, 1: 250, 2: 4500, 3: 1800, 4: 250 };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const PRICE_WAIT_MS = 8000;

/** Resize to at most 800px wide and JPEG 0.75: small enough to upload instantly, sharp enough for card text. */
const MAX_WIDTH = 800;
const JPEG_QUALITY = 0.75;

function downscale(source: CanvasImageSource, w: number, h: number): string {
  const scale = Math.min(1, MAX_WIDTH / w);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", JPEG_QUALITY);
}

/**
 * Small card-shaped (63:88) crop from the centre of the captured photo, where the viewfinder frames the card.
 * Used as the card picture when TCGdex has no artwork for it (e.g. brand-new Japan-only prints).
 */
function cropCardPhoto(dataUrl: string): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const ratio = 63 / 88;
      let h = img.height * 0.82;
      let w = h * ratio;
      if (w > img.width * 0.9) {
        w = img.width * 0.9;
        h = w / ratio;
      }
      const sx = (img.width - w) / 2;
      const sy = Math.max(0, (img.height - h) / 2 - img.height * 0.03);
      const canvas = document.createElement("canvas");
      canvas.width = 360;
      canvas.height = Math.round(360 / ratio);
      const ctx = canvas.getContext("2d");
      if (!ctx) return resolve(null);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, sx, sy, w, h, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", 0.72));
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

async function fileToDataUrl(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return downscale(img, img.naturalWidth, img.naturalHeight);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function Scanner() {
  const { user } = useAuth();
  const { openCard } = useCardDetail();
  const scan = useServerFn(scanCard);
  const queryClient = useQueryClient();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [cam, setCam] = useState<CamState>("starting");
  const [busy, setBusy] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);
  const [frozen, setFrozen] = useState<string | null>(null);
  const [step, setStep] = useState<Step>(0);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const start = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCam("unsupported");
      return;
    }
    setCam("starting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      streamRef.current = stream;
      const v = videoRef.current;
      if (v) {
        v.srcObject = stream;
        await v.play().catch(() => {});
      }
      setCam("live");
    } catch {
      setCam("denied");
    }
  }, []);

  useEffect(() => {
    start();
    return stop;
  }, [start, stop]);

  const resume = () => {
    setFrozen(null);
    setStep(0);
    const v = videoRef.current;
    if (v && streamRef.current) v.play().catch(() => {});
  };

  /** Step 3: load the EN/ES/JP prices into the cache before opening the card (capped so a slow price never blocks). */
  const loadPrices = async (id: string, locale: "en" | "ja") => {
    setStep(3);
    await Promise.race([queryClient.fetchQuery(comparisonQuery(id, locale)).catch(() => null), wait(PRICE_WAIT_MS)]);
    setStep(4);
    await wait(250);
  };

  const runScan = async (image: string) => {
    setBusy(true);
    setLastError(null);
    setFrozen(image);
    setStep(1);
    try {
      await wait(300);
      setStep(2);
      if (!user) {
        // Demo mode: simulate recognition with a sample card.
        await wait(1400);
        const id = DEMO_SCAN_IDS[Math.floor(Math.random() * DEMO_SCAN_IDS.length)] ?? "sv03.5-199";
        const [card] = await getCardsByIds({ data: { ids: [id] } });
        if (!card) throw new Error("demo");
        await loadPrices(card.id, card.locale);
        toast("Modo demo: inicia sesión para reconocer tus cartas reales con IA");
        openCard({ id: card.id, locale: card.locale, snapshot: card, language: "EN", scan: { confidence: 0.97, foil: "Holo" } });
        return;
      }
      const res = await scan({ data: { image, withPrices: false } });
      if (res.card) {
        const [photo] = await Promise.all([cropCardPhoto(image), loadPrices(res.card.id, res.card.locale)]);
        // No artwork anywhere in TCGdex (not even the English print): the user's own photo stands in for it.
        const snapshot = !res.card.image && photo ? { ...res.card, image: photo, imageSource: "photo" as const } : res.card;
        openCard({
          id: res.card.id,
          locale: res.card.locale,
          snapshot,
          photo: photo ?? undefined,
          language: res.language,
          scan: { confidence: res.confidence, foil: res.detected.foil },
        });
      } else {
        setLastError(res.error ?? "No reconocimos la carta.");
      }
    } catch (err) {
      console.error(err);
      setLastError("Algo falló al escanear. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
      resume();
    }
  };

  const capture = async () => {
    const v = videoRef.current;
    if (!v || cam !== "live" || !v.videoWidth) {
      fileRef.current?.click();
      return;
    }
    const image = downscale(v, v.videoWidth, v.videoHeight);
    // Freeze the captured frame right away; the live feed resumes when the scan finishes.
    v.pause();
    runScan(image);
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Elige una imagen");
      return;
    }
    try {
      const image = await fileToDataUrl(file);
      runScan(image);
    } catch {
      toast.error("No pudimos leer la imagen");
    }
  };

  return (
    <div className="fixed inset-0 z-30 overflow-hidden bg-background">
      <video ref={videoRef} playsInline muted autoPlay className="absolute inset-0 h-full w-full object-cover" />

      {cam !== "live" && (
        <div className={cn("aurora absolute inset-0", busy && "[&>*]:invisible")}>
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-8 text-center">
          {cam === "starting" ? (
            <>
              <Loader2 className="size-8 animate-spin text-scanner" />
              <p className="text-sm text-muted-foreground">Activando cámara…</p>
            </>
          ) : (
            <>
              <CameraOff className="size-10 text-muted-foreground" />
              <p className="font-semibold">{cam === "denied" ? "No tenemos acceso a la cámara" : "Tu navegador no permite usar la cámara"}</p>
              <p className="text-sm text-muted-foreground">Permite el acceso en los ajustes del navegador o sube una foto desde tu galería.</p>
              {cam === "denied" && (
                <button type="button" onClick={start} className="glass rounded-full px-4 py-2 text-sm font-semibold">
                  Reintentar
                </button>
              )}
            </>
          )}
        </div>
        </div>
      )}

      {frozen && <img src={frozen} alt="Foto capturada" className="absolute inset-0 h-full w-full object-cover" />}

      {/* Viewfinder */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center pb-40 pt-24">
        <div
          className="scanner-frame relative aspect-[63/88] h-[min(56vh,calc(78vw*88/63))] rounded-[1.6rem]"
          style={{ ["--frame-h" as string]: "min(56vh, calc(78vw * 88 / 63))" }}
        >
          {(["left-0 top-0 border-l-4 border-t-4 rounded-tl-[1.6rem]", "right-0 top-0 border-r-4 border-t-4 rounded-tr-[1.6rem]", "left-0 bottom-0 border-l-4 border-b-4 rounded-bl-[1.6rem]", "right-0 bottom-0 border-r-4 border-b-4 rounded-br-[1.6rem]"] as const).map((c) => (
            <span key={c} className={cn("absolute size-12 border-scanner", c)} />
          ))}
          {busy && (
            <>
              <div className="animate-scan-line absolute inset-x-3 top-0 h-1 rounded-full bg-scanner shadow-[0_0_24px_6px_var(--scanner)]" />
              <div className="absolute inset-0 grid place-items-center">
                <span className="relative grid size-20 place-items-center">
                  <span className="animate-pulse-ring absolute inset-0 rounded-full border-2 border-scanner" />
                  <Pokeball className="animate-spin-slow size-16" />
                </span>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Top bar */}
      <div className="pt-safe-5 absolute inset-x-0 top-0 flex items-start justify-between gap-3 px-5">
        <div className="glass-strong rounded-2xl px-4 py-2.5">
          <p className="font-display text-sm font-bold">Escáner</p>
          <p className="text-[11px] text-muted-foreground">{busy ? (STEPS.find((s) => s.step === step)?.label ?? "Listo") + "…" : "Encuadra la carta dentro del marco"}</p>
        </div>
        {!user && (
          <Link to="/auth" className="glass-strong inline-flex items-center gap-1.5 rounded-2xl px-3 py-2.5 text-xs font-semibold">
            <Sparkles className="size-3.5 text-gold" /> Demo · Entrar
          </Link>
        )}
      </div>

      {busy && step > 0 && (
        <div className="absolute inset-x-5 bottom-52 mx-auto max-w-md" role="status" aria-live="polite">
          <div className="glass-strong rounded-2xl px-4 py-3">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span>Analizando tu carta</span>
              <span className="tabular text-scanner">{STEP_PCT[step]}%</span>
            </div>
            <div
              className="mt-2 h-2 overflow-hidden rounded-full bg-secondary"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={STEP_PCT[step]}
              aria-label="Progreso del escaneo"
            >
              <div
                className="h-full rounded-full bg-scanner shadow-[0_0_12px_var(--scanner)] transition-[width] ease-out"
                style={{ width: `${STEP_PCT[step]}%`, transitionDuration: `${STEP_MS[step]}ms` }}
              />
            </div>
            <ol className="mt-3 space-y-1.5">
              {STEPS.map((s) => {
                const done = step > s.step;
                const current = step === s.step;
                return (
                  <li key={s.step} className={cn("flex items-center gap-2 text-xs", !done && !current && "text-muted-foreground")}>
                    <span className="grid size-4 place-items-center">
                      {done ? <Check className="size-3.5 text-scanner" /> : current ? <Loader2 className="size-3.5 animate-spin text-scanner" /> : <span className="size-1.5 rounded-full bg-muted-foreground/60" />}
                    </span>
                    <span className={cn(current && "font-semibold")}>
                      {s.step}. {s.label} ({s.pct}%)
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      )}

      {lastError && (
        <div className="absolute inset-x-5 bottom-52 mx-auto max-w-md">
          <div className="glass-strong rounded-2xl px-4 py-3 text-center text-sm">
            <p>{lastError}</p>
            <button type="button" className="mt-1 text-xs font-semibold text-scanner" onClick={() => setLastError(null)}>
              Entendido
            </button>
          </div>
        </div>
      )}

      {/* Controls */}
      <div className="absolute inset-x-0 bottom-28 flex items-center justify-center gap-10">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={busy}
          className="glass-strong grid size-14 place-items-center rounded-full"
          aria-label="Subir desde galería"
        >
          <ImageUp className="size-6" />
        </button>
        <button
          type="button"
          onClick={capture}
          disabled={busy}
          aria-label="Capturar carta"
          className="grid size-20 place-items-center rounded-full border-4 border-foreground/90 transition-transform active:scale-90 disabled:opacity-70"
        >
          <span className="grid size-[3.9rem] place-items-center rounded-full bg-scanner shadow-[0_0_30px_-4px_var(--scanner)]">
            {busy ? <Loader2 className="size-8 animate-spin text-background" /> : <ScanLine className="size-8 text-background" />}
          </span>
        </button>
        <span className="size-14" aria-hidden />
      </div>
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
    </div>
  );
}
