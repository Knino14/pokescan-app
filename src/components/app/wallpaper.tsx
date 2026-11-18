import { useMemo, useRef, useState } from "react";
import { Check, ImageUp, Images, Ban } from "lucide-react";
import { toast } from "sonner";
import { useSettings } from "@/lib/app/settings";
import { useLibrary } from "@/lib/app/library";
import { cardImage } from "@/lib/pokemon/labels";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

/** Fixed, subtle full-screen artwork behind the glass UI. Zoomed toward the art box so card borders fall off-screen. */
export function WallpaperLayer() {
  const { settings } = useSettings();
  if (!settings.wallpaper) return null;
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
      <img
        src={settings.wallpaper}
        alt=""
        className="h-full w-full scale-[1.35] object-cover object-[50%_30%] blur-md"
        style={{ opacity: settings.wallpaperOpacity / 100 }}
        draggable={false}
      />
    </div>
  );
}

/** Small JPEG: the layer is blurred at 20% opacity, so 640px is plenty and keeps the saved preference light. */
export async function fileToWallpaper(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, 640 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.7);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function WallpaperPicker() {
  const { settings, update } = useSettings();
  const lib = useLibrary();
  const [open, setOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const cards = useMemo(() => {
    const seen = new Map<string, { id: string; name: string; src: string }>();
    for (const s of [...lib.scans, ...lib.binders.flatMap((b) => b.cards)]) {
      const src = cardImage(s.card.image, "high");
      if (src && !seen.has(s.cardId)) seen.set(s.cardId, { id: s.cardId, name: s.card.name, src });
    }
    return [...seen.values()];
  }, [lib.scans, lib.binders]);

  const current = settings.wallpaper;
  const currentLabel = !current
    ? "Ninguno (Por defecto)"
    : current.startsWith("data:")
      ? "Imagen personalizada"
      : (cards.find((c) => c.src === current)?.name ?? "Arte de carta");

  const choose = async (wallpaper: string | null) => {
    setOpen(false);
    try {
      await update({ wallpaper });
      toast.success(wallpaper ? "Fondo de pantalla actualizado" : "Fondo restablecido");
    } catch {
      toast.error("No se pudo guardar el fondo");
    }
  };

  return (
    <div className="flex items-center justify-between gap-4 py-4">
      <div className="min-w-0">
        <p className="font-semibold">Fondo de pantalla (Arte de carta)</p>
        <p className="truncate text-xs text-muted-foreground">{currentLabel}</p>
      </div>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <button
            type="button"
            aria-label="Elegir fondo de pantalla"
            className="relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-2xl bg-secondary ring-1 ring-border"
          >
            {current ? <img src={current} alt="" className="h-full w-full scale-125 object-cover object-[50%_30%]" /> : <Images className="size-5 text-muted-foreground" />}
          </button>
        </SheetTrigger>
        <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-3xl">
          <SheetHeader>
            <SheetTitle>Fondo de pantalla</SheetTitle>
            <SheetDescription>Elige el arte de una carta de tu historial o colecciones, o sube una imagen.</SheetDescription>
          </SheetHeader>
          <div className="grid grid-cols-2 gap-2 px-4">
            <Button variant={current ? "secondary" : "default"} className="h-auto min-w-0 whitespace-normal py-2.5 text-xs" onClick={() => choose(null)}>
              <Ban /> Ninguno (Por defecto)
            </Button>
            <Button variant="secondary" className="h-auto min-w-0 whitespace-normal py-2.5 text-xs" onClick={() => fileRef.current?.click()}>
              <ImageUp /> Subir imagen
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                try {
                  await choose(await fileToWallpaper(file));
                } catch {
                  toast.error("No se pudo leer la imagen");
                }
              }}
            />
          </div>
          {cards.length === 0 ? (
            <p className="px-4 pb-6 pt-4 text-center text-sm text-muted-foreground">Escanea o guarda cartas para usarlas como fondo.</p>
          ) : (
            <div className="grid grid-cols-4 gap-2 px-4 pb-6 pt-4 sm:grid-cols-6">
              {cards.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => choose(c.src)}
                  aria-label={`Usar ${c.name} como fondo`}
                  className={cn(
                    "relative aspect-[63/88] overflow-hidden rounded-lg ring-2 transition-transform active:scale-95",
                    current === c.src ? "ring-primary" : "ring-transparent",
                  )}
                >
                  <img src={cardImage(c.src.replace(/\/high\.webp$/, ""), "low") ?? c.src} alt={c.name} loading="lazy" className="h-full w-full object-cover" />
                  {current === c.src && (
                    <span className="absolute right-1 top-1 grid size-5 place-items-center rounded-full bg-primary text-primary-foreground">
                      <Check className="size-3" />
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
