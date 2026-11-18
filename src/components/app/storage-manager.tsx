import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ImageOff, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { clearHd, countHd } from "@/lib/app/hd-cache";

/** Temporary catalog / price data kept in memory; collections, history and settings are never touched. */
const CACHE_KEYS = new Set(["card", "comparison", "card-batch", "set", "artist", "home-feed", "rates", "deck"]);

export function StorageManager() {
  const qc = useQueryClient();
  const [hdCount, setHdCount] = useState<number | null>(null);
  const [busy, setBusy] = useState<"cache" | "hd" | null>(null);

  useEffect(() => {
    countHd().then(setHdCount).catch(() => setHdCount(0));
  }, []);

  const clearCache = async () => {
    setBusy("cache");
    try {
      const predicate = (q: { queryKey: readonly unknown[] }) => CACHE_KEYS.has(String(q.queryKey[0]));
      const n = qc.getQueryCache().findAll({ predicate }).length;
      await qc.resetQueries({ predicate });
      try {
        sessionStorage.clear();
      } catch {
        /* ignore */
      }
      toast.success(n ? `Caché limpiada (${n} ${n === 1 ? "elemento" : "elementos"})` : "La caché ya estaba vacía");
    } finally {
      setBusy(null);
    }
  };

  const clearDownloads = async () => {
    setBusy("hd");
    try {
      const n = await clearHd();
      setHdCount(0);
      toast.success(n ? `${n} ${n === 1 ? "imagen HD borrada" : "imágenes HD borradas"}` : "No había descargas HD");
    } catch {
      toast.error("No se pudieron borrar las descargas HD.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-3 py-4">
      <div>
        <p className="font-semibold">Almacenamiento</p>
        <p className="text-xs text-muted-foreground">
          Las cartas se muestran en resolución estándar para ahorrar datos. Tus colecciones e historial no se borran.
        </p>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <Button variant="glass" className="w-full" onClick={clearCache} disabled={busy !== null}>
          {busy === "cache" ? <Loader2 className="animate-spin" /> : <Trash2 />} Limpiar caché de la app
        </Button>
        <Button variant="glass" className="w-full" onClick={clearDownloads} disabled={busy !== null}>
          {busy === "hd" ? <Loader2 className="animate-spin" /> : <ImageOff />} Borrar descargas HD
          {hdCount ? <span className="tabular rounded-full bg-scanner px-1.5 text-[10px] font-bold text-background">{hdCount}</span> : null}
        </Button>
      </div>
    </div>
  );
}
