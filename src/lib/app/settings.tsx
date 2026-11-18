import { createContext, useCallback, useContext, useEffect, useMemo, useState, type Context, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./auth";
import { ratesQuery } from "./queries";
import { FALLBACK_RATES } from "@/lib/pokemon/pricing";
import type { Currency, PriceSource, Rates } from "@/lib/pokemon/types";

export type Theme = "dark" | "light";

export interface Settings {
  theme: Theme;
  currency: Currency;
  priceSource: PriceSource;
  /** Background wallpaper: card artwork URL (https) or a small uploaded JPEG data URL; null = default aurora. */
  wallpaper: string | null;
  /** Wallpaper layer opacity as a percent (10–80). */
  wallpaperOpacity: number;
  /** Load and cache HD artwork automatically whenever a card detail opens. */
  autoHd: boolean;
  /** Initial state of the "Brillo Holo" toggle each time a card opens. */
  holoDefault: boolean;
}

const DEFAULTS: Settings = {
  theme: "dark",
  currency: "MXN",
  priceSource: "tcgplayer",
  wallpaper: null,
  wallpaperOpacity: 35,
  autoHd: false,
  holoDefault: true,
};
const LS_KEY = "pkdx-settings";

interface SettingsState {
  settings: Settings;
  trainerName: string | null;
  update: (patch: Partial<Settings> & { trainerName?: string }) => Promise<void>;
  rates: Rates;
  ratesLive: boolean;
  ratesUpdated: string | null;
}

// Keep one context instance across hot module reloads; a re-created context leaves
// already-mounted consumers outside the (old) provider and blanks the screen.
const globalCtx = globalThis as typeof globalThis & { __pkdxSettingsCtx?: Context<SettingsState | null> };
const SettingsContext = (globalCtx.__pkdxSettingsCtx ??= createContext<SettingsState | null>(null));

interface RawSettings {
  theme?: unknown;
  currency?: unknown;
  priceSource?: unknown;
  price_source?: unknown;
  trainer_name?: unknown;
  wallpaper?: unknown;
  wallpaperOpacity?: unknown;
  wallpaper_opacity?: unknown;
  autoHd?: unknown;
  auto_hd?: unknown;
  holoDefault?: unknown;
  holo_default?: unknown;
}

function cleanWallpaper(v: unknown): string | null {
  if (typeof v !== "string" || v.length > 400_000) return null;
  return v.startsWith("https://") || v.startsWith("data:image/") ? v : null;
}

function sanitize(raw: RawSettings | null | undefined): Settings {
  const theme = raw?.theme === "light" ? "light" : "dark";
  const currency = (["MXN", "USD", "EUR", "JPY"] as const).includes(raw?.currency as Currency)
    ? (raw!.currency as Currency)
    : DEFAULTS.currency;
  const priceSource = raw?.priceSource === "cardmarket" || raw?.price_source === "cardmarket" ? "cardmarket" : "tcgplayer";
  const rawOpacity = raw?.wallpaperOpacity ?? raw?.wallpaper_opacity;
  const wallpaperOpacity =
    typeof rawOpacity === "number" && Number.isFinite(rawOpacity) ? Math.min(80, Math.max(10, Math.round(rawOpacity))) : DEFAULTS.wallpaperOpacity;
  const autoHd = (raw?.autoHd ?? raw?.auto_hd) === true;
  const holoDefault = (raw?.holoDefault ?? raw?.holo_default) !== false;
  return { theme, currency, priceSource, wallpaper: cleanWallpaper(raw?.wallpaper), wallpaperOpacity, autoHd, holoDefault };
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [local, setLocal] = useState<Settings>(DEFAULTS);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(LS_KEY);
      if (stored) setLocal(sanitize(JSON.parse(stored)));
    } catch {
      /* ignore */
    }
  }, []);

  const profile = useQuery({
    queryKey: ["cloud", "profile", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("*").eq("id", user!.id).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const settings = useMemo<Settings>(() => {
    if (user && profile.data) return sanitize(profile.data as never);
    return local;
  }, [user, profile.data, local]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", settings.theme === "dark");
    document.documentElement.style.colorScheme = settings.theme;
    try {
      localStorage.setItem("pkdx-theme", settings.theme);
    } catch {
      /* ignore */
    }
  }, [settings.theme]);

  const mutation = useMutation({
    mutationFn: async (patch: Partial<Settings> & { trainerName?: string }) => {
      if (!user) return;
      const row: {
        theme?: string; currency?: string; price_source?: string; trainer_name?: string; wallpaper?: string | null; wallpaper_opacity?: number;
        auto_hd?: boolean;
        holo_default?: boolean;
      } = {};
      if (patch.theme) row.theme = patch.theme;
      if (patch.currency) row.currency = patch.currency;
      if (patch.priceSource) row.price_source = patch.priceSource;
      if (patch.wallpaper !== undefined) row.wallpaper = patch.wallpaper;
      if (patch.wallpaperOpacity !== undefined) row.wallpaper_opacity = patch.wallpaperOpacity;
      if (patch.autoHd !== undefined) row.auto_hd = patch.autoHd;
      if (patch.holoDefault !== undefined) row.holo_default = patch.holoDefault;
      if (patch.trainerName !== undefined) row.trainer_name = patch.trainerName.trim().slice(0, 40) || "Entrenador";
      const { error } = await supabase.from("profiles").upsert({ id: user.id, ...row });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["cloud", "profile"] }),
  });

  const update = useCallback(
    async (patch: Partial<Settings> & { trainerName?: string }) => {
      const { trainerName: _t, ...rest } = patch;
      const next = { ...settings, ...rest };
      setLocal(next);
      try {
        localStorage.setItem(LS_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      if (user) {
        qc.setQueryData(["cloud", "profile", user.id], (old: RawSettings | undefined) =>
          old
            ? {
                ...old,
                ...(rest.theme ? { theme: rest.theme } : {}),
                ...(rest.currency ? { currency: rest.currency } : {}),
                ...(rest.priceSource ? { price_source: rest.priceSource } : {}),
                ...(rest.wallpaper !== undefined ? { wallpaper: rest.wallpaper } : {}),
                ...(rest.wallpaperOpacity !== undefined ? { wallpaper_opacity: rest.wallpaperOpacity } : {}),
                ...(rest.autoHd !== undefined ? { auto_hd: rest.autoHd } : {}),
                ...(rest.holoDefault !== undefined ? { holo_default: rest.holoDefault } : {}),
                ...(patch.trainerName !== undefined ? { trainer_name: patch.trainerName } : {}),
              }
            : old,
        );
        await mutation.mutateAsync(patch);
      }
    },
    [settings, user, mutation, qc],
  );

  const rates = useQuery(ratesQuery());

  return (
    <SettingsContext.Provider
      value={{
        settings,
        trainerName: user ? ((profile.data?.trainer_name as string | undefined) ?? null) : null,
        update,
        rates: rates.data?.rates ?? FALLBACK_RATES,
        ratesLive: rates.data?.live ?? false,
        ratesUpdated: rates.data?.updated ?? null,
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error("useSettings must be used inside SettingsProvider");
  return ctx;
}
