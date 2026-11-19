import { useCallback, useEffect, useRef, useState } from "react";
import { Smartphone, Sparkles } from "lucide-react";
import { cardImage } from "@/lib/pokemon/labels";
import type { HoloTier } from "@/lib/pokemon/holo";
import { cn } from "@/lib/utils";
import { CardSilhouette } from "./card-thumb";

type OrientationPermission = { requestPermission?: () => Promise<"granted" | "denied"> };

/**
 * Interactive 3D card that follows pointer, touch-drag and gyroscope. The foil depends on `tier`:
 * none = plain tilt with a soft light reflection, holo = subtle vertical sheen, premium = rainbow foil + sparkles + texture.
 */
export function HoloCard({
  image,
  name,
  tier = "holo",
  src: srcOverride,
  defaultHoloOn = true,
  number,
  fallbackSrc,
  onArtError,
}: {
  image: string | null;
  name: string;
  tier?: HoloTier;
  /** e.g. a downloaded HD blob URL; defaults to the standard-resolution artwork. */
  src?: string | null;
  /** Initial "Brillo Holo" state (from Ajustes); the user can still toggle it per card. */
  defaultHoloOn?: boolean;
  /** Card number for the silhouette shown when no artwork loads. */
  number?: string | undefined;
  /** Shown when the artwork is missing or fails to load, e.g. the user's own scan photo. */
  fallbackSrc?: string | null;
  /** Called once per artwork URL that fails to load. */
  onArtError?: () => void;
}) {
  const intensity = tier === "premium" ? 1 : tier === "holo" ? 0.8 : 0.6;
  const ref = useRef<HTMLDivElement>(null);
  const target = useRef({ x: 0.5, y: 0.5, o: 0 });
  const current = useRef({ x: 0.5, y: 0.5, o: 0 });
  const frame = useRef<number | null>(null);
  const [needsGyroPermission, setNeedsGyroPermission] = useState(false);
  const [gyroOn, setGyroOn] = useState(false);
  /** Off = plain artwork with no foil/glare overlays, to inspect the clean print. Tilt keeps working. */
  const [holoOn, setHoloOn] = useState(defaultHoloOn);

  const tick = useCallback(() => {
    const c = current.current;
    const t = target.current;
    c.x += (t.x - c.x) * 0.12;
    c.y += (t.y - c.y) * 0.12;
    c.o += (t.o - c.o) * 0.1;
    const el = ref.current;
    if (el) {
      el.style.setProperty("--rx", `${(0.5 - c.y) * 26}deg`);
      el.style.setProperty("--ry", `${(c.x - 0.5) * 30}deg`);
      el.style.setProperty("--mx", `${c.x * 100}%`);
      el.style.setProperty("--my", `${c.y * 100}%`);
      el.style.setProperty("--o", `${Math.min(1, c.o * intensity)}`);
    }
    const settled = Math.abs(t.x - c.x) < 0.001 && Math.abs(t.y - c.y) < 0.001 && Math.abs(t.o - c.o) < 0.001;
    frame.current = settled ? null : requestAnimationFrame(tick);
  }, [intensity]);

  const kick = useCallback(() => {
    if (frame.current == null) frame.current = requestAnimationFrame(tick);
  }, [tick]);

  const setFromPoint = (clientX: number, clientY: number) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    target.current = {
      x: Math.min(1, Math.max(0, (clientX - r.left) / r.width)),
      y: Math.min(1, Math.max(0, (clientY - r.top) / r.height)),
      o: 1,
    };
    kick();
  };

  const reset = () => {
    if (gyroOn) return;
    target.current = { x: 0.5, y: 0.5, o: 0 };
    kick();
  };

  // Gyroscope
  useEffect(() => {
    if (typeof window === "undefined" || !("DeviceOrientationEvent" in window)) return;
    const DOE = window.DeviceOrientationEvent as unknown as OrientationPermission;
    if (typeof DOE.requestPermission === "function" && !gyroOn) {
      setNeedsGyroPermission(true);
      return;
    }
    const onOrient = (e: DeviceOrientationEvent) => {
      if (e.beta == null || e.gamma == null) return;
      const x = 0.5 + Math.max(-1, Math.min(1, e.gamma / 35)) * 0.5;
      const y = 0.5 + Math.max(-1, Math.min(1, (e.beta - 45) / 35)) * 0.5;
      target.current = { x, y, o: 1 };
      kick();
    };
    window.addEventListener("deviceorientation", onOrient);
    return () => window.removeEventListener("deviceorientation", onOrient);
  }, [gyroOn, kick]);

  useEffect(() => () => {
    if (frame.current) cancelAnimationFrame(frame.current);
  }, []);

  // Gentle intro shimmer
  useEffect(() => {
    target.current = { x: 0.7, y: 0.3, o: 0.8 };
    kick();
    const t = setTimeout(() => {
      target.current = { x: 0.5, y: 0.5, o: 0.15 };
      kick();
    }, 700);
    return () => clearTimeout(t);
  }, [image, kick]);

  const enableGyro = async () => {
    const DOE = window.DeviceOrientationEvent as unknown as OrientationPermission;
    try {
      const res = await DOE.requestPermission?.();
      if (res === "granted") {
        setGyroOn(true);
        setNeedsGyroPermission(false);
      }
    } catch {
      setNeedsGyroPermission(false);
    }
  };

  const wanted = srcOverride ?? cardImage(image, "low");
  const [failed, setFailed] = useState<string | null>(null);
  const src = wanted && wanted !== failed ? wanted : (fallbackSrc ?? null);

  return (
    <div className="flex flex-col items-center gap-3">
      <div
        ref={ref}
        data-tier={tier}
        className="holo-card relative w-[min(72vw,320px)] touch-none select-none"
        onPointerMove={(e) => setFromPoint(e.clientX, e.clientY)}
        onPointerDown={(e) => setFromPoint(e.clientX, e.clientY)}
        onPointerLeave={reset}
        onPointerUp={(e) => e.pointerType !== "mouse" && reset()}
      >
        <div className="holo-emboss relative overflow-hidden rounded-[4.5%/3.3%]">
          {src ? (
            <img
              src={src}
              alt={name}
              onError={() => {
                if (src !== wanted) return;
                setFailed(src);
                onArtError?.();
              }}
              className="block aspect-[63/88] w-full object-cover"
              draggable={false}
            />
          ) : (
            <div className="@container relative aspect-[63/88] w-full">
              <CardSilhouette name={name} number={number} />
            </div>
          )}
          {holoOn && (
            <>
              {tier === "holo" && <div data-holo-layer className="holo-sheen pointer-events-none absolute inset-0" />}
              {tier === "premium" && (
                <>
                  <div data-holo-layer className="holo-foil pointer-events-none absolute inset-0" />
                  <div data-holo-layer className="holo-texture pointer-events-none absolute inset-0" />
                  <div data-holo-layer className="holo-sparkle pointer-events-none absolute inset-0" />
                </>
              )}
              <div data-holo-layer className={cn("pointer-events-none absolute inset-0", tier === "none" ? "holo-glare-soft" : "holo-glare")} />
            </>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        {needsGyroPermission && (
          <button type="button" onClick={enableGyro} className="glass inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold">
            <Smartphone className="size-3.5" /> Activar efecto con giroscopio
          </button>
        )}
        <button
          type="button"
          onClick={() => setHoloOn((v) => !v)}
          aria-pressed={holoOn}
          className={cn(
            "glass inline-flex items-center gap-2 rounded-full py-1.5 pl-3 pr-1.5 text-xs font-semibold transition-colors",
            !holoOn && "text-muted-foreground",
          )}
        >
          <Sparkles className={cn("size-3.5 transition-colors", holoOn && "text-gold")} /> Brillo Holo
          <span
            className={cn(
              "tabular rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wider transition-colors duration-300",
              holoOn ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
            )}
          >
            {holoOn ? "ON" : "OFF"}
          </span>
        </button>
      </div>
    </div>
  );
}
