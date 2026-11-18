// On-demand HD card artwork stored in the browser's Cache Storage (separate from the app data cache),
// so standard images are used by default and HD downloads can be cleared on their own from Ajustes.
import { cardImage } from "@/lib/pokemon/labels";

const HD_CACHE = "pkdx-hd-v1";
const hasCaches = () => typeof window !== "undefined" && "caches" in window;

/** Returns a blob URL for an already-downloaded HD image, or null. */
export async function cachedHd(image: string | null): Promise<string | null> {
  const url = cardImage(image, "high");
  if (!url || !hasCaches()) return null;
  const hit = await (await caches.open(HD_CACHE)).match(url);
  return hit ? URL.createObjectURL(await hit.blob()) : null;
}

/** Downloads the HD image, stores it and returns a blob URL. */
export async function downloadHd(image: string | null): Promise<string> {
  const url = cardImage(image, "high");
  if (!url) throw new Error("no image");
  const res = await fetch(url, { mode: "cors" });
  if (!res.ok) throw new Error(`HD ${res.status}`);
  if (hasCaches()) await (await caches.open(HD_CACHE)).put(url, res.clone());
  return URL.createObjectURL(await res.blob());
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
