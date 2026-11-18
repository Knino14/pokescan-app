/** Pure helpers for set checklists (ETB player's guide view). */
import deltaReignLogo from "@/assets/delta-reign-logo.webp.asset.json";

/** Sets pinned at the start of "Nuevas Expansiones", even when TCGdex has no logo for them yet. */
export const FEATURED_SET_IDS = ["30th"] as const;

/**
 * Official logos for sets whose TCGdex record has no `logo` yet. 30th Celebration's artwork already lives on
 * the TCGdex asset CDN (PNG only); Delta Reign's official logo is bundled as an app asset.
 */
export const SET_LOGO_FALLBACKS: Record<string, string> = {
  "30th": "https://assets.tcgdex.net/en/me/30th/logo.png",
  me06: deltaReignLogo.url,
};

function parts(localId: string): { pureNumber: boolean; prefix: string; n: number } {
  const id = localId.trim();
  if (/^\d+$/.test(id)) return { pureNumber: true, prefix: "", n: Number(id) };
  const m = /^([^\d]*)(\d+)?/.exec(id);
  const prefix = (m?.[1] ?? id).toUpperCase();
  const n = m?.[2] ? Number(m[2]) : -1;
  return { pureNumber: false, prefix, n };
}

/** Orders printed card numbers: 001, 002 … 128, 129 (secret rares), then lettered subsets (G, R, TG01…). */
export function compareLocalId(a: string, b: string): number {
  const pa = parts(a);
  const pb = parts(b);
  if (pa.pureNumber !== pb.pureNumber) return pa.pureNumber ? -1 : 1;
  if (pa.prefix !== pb.prefix) return pa.prefix < pb.prefix ? -1 : 1;
  if (pa.n !== pb.n) return pa.n - pb.n;
  return a.localeCompare(b);
}

export function sortByLocalId<T extends { localId: string }>(cards: T[]): T[] {
  return [...cards].sort((x, y) => compareLocalId(x.localId, y.localId));
}

/** "1" with 128 official cards → "001/128". Lettered numbers are shown as printed. */
export function formatSetNumber(localId: string, official: number | null): string {
  if (!/^\d+$/.test(localId)) return localId;
  const width = Math.max(3, official ? String(official).length : 0);
  const padded = localId.padStart(width, "0");
  return official ? `${padded}/${String(official).padStart(width, "0")}` : padded;
}

export function chunk<T>(list: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}
