import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { CameraOff, ImageUp, Loader2, ScanLine, Sparkles } from "lucide-react";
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

  const runScan = async (image: string) => {
    setBusy(true);
    setLastError(null);
    try {
      if (!user) {
        // Demo mode: simulate recognition with a sample card.
        await new Promise((r) => setTimeout(r, 1400));
        const id = DEMO_SCAN_IDS[Math.floor(Math.random() * DEMO_SCAN_IDS.length)] ?? "sv03.5-199";
        const [card] = await getCardsByIds({ data: { ids: [id] } });
        if (!card) throw new Error("demo");
        toast("Modo demo: inicia sesión para reconocer tus cartas reales con IA");
        openCard({ id: card.id, locale: card.locale, snapshot: card, language: "EN", scan: { confidence: 0.97, foil: "Holo" } });
        return;
      }
      const res = await scan({ data: { image } });
      if (res.card) {
        if (res.comparison?.rows.length) {
          queryClient.setQueryData(comparisonQuery(res.card.id, res.card.locale).queryKey, res.comparison);
        }
        openCard({
          id: res.card.id,
          locale: res.card.locale,
          snapshot: res.card,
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
    }
  };

  const capture = async () => {
    const v = videoRef.current;
    if (!v || cam !== "live" || !v.videoWidth) {
      fileRef.current?.click();
      return;
    }
    const image = downscale(v, v.videoWidth, v.videoHeight);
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
      <div className="pt-safe absolute inset-x-0 top-0 flex items-start justify-between gap-3 px-5 pt-5">
        <div className="glass-strong rounded-2xl px-4 py-2.5">
          <p className="font-display text-sm font-bold">Escáner</p>
          <p className="text-[11px] text-muted-foreground">{busy ? "Analizando con IA…" : "Encuadra la carta dentro del marco"}</p>
        </div>
        {!user && (
          <Link to="/auth" className="glass-strong inline-flex items-center gap-1.5 rounded-2xl px-3 py-2.5 text-xs font-semibold">
            <Sparkles className="size-3.5 text-gold" /> Demo · Entrar
          </Link>
        )}
      </div>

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
