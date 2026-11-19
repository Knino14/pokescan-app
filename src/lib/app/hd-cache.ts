// On-demand HD card artwork stored in the browser's Cache Storage (separate from the app data cache),
// so standard images are used by default and HD downloads can be cleared on their own from Ajustes.
import { cardImage, hdCandidates } from "@/lib/pokemon/labels";

const HD_CACHE = "pkdx-hd-v1";
const hasCaches = () => typeof window !== "undefined" && "caches" in window;
/** Cache key per card: always the high.webp URL, whichever format was actually downloaded. */
const keyFor = (image: string | null) => (hdCandidates(image).length ? cardImage(image, "high") : null);

/** Returns a blob URL for an already-downloaded HD image, or null. */
export async function cachedHd(image: string | null): Promise<string | null> {
  const key = keyFor(image);
  if (!key || !hasCaches()) return null;
  const hit = await (await caches.open(HD_CACHE)).match(key);
  return hit ? URL.createObjectURL(await hit.blob()) : null;
}

/**
 * Downloads the highest resolution TCGdex has for this exact card (high.webp → high.png → high.jpg),
 * stores it and returns a blob URL. Returns null when no file above the standard image exists
 * (the standard image is then already the maximum quality).
 */
export async function downloadHd(image: string | null): Promise<string | null> {
  const key = keyFor(image);
  if (!key) return null;
  for (const url of hdCandidates(image)) {
    try {
      const res = await fetch(url, { mode: "cors" });
      if (!res.ok) continue;
      const blob = await res.blob();
      if (!blob.type.startsWith("image/") || blob.size < 1024) continue;
      if (hasCaches()) {
        await (await caches.open(HD_CACHE)).put(key, new Response(blob, { headers: { "content-type": blob.type } })).catch(() => {});
      }
      return URL.createObjectURL(blob);
    } catch {
      // try the next format
    }
  }
  return null;
}

export async function countHd(): Promise<number> {
  if (!hasCaches()) return 0;
  return (await (await caches.open(HD_CACHE)).keys()).length;
}

/** Deletes every downloaded HD image; returns how many were removed. */
export async function clearHd(): Promise<number> {
  const n = await countHd();
  if (hasCaches()) await caches.delete(HD_CACHE);
  return n;
}
