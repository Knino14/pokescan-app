import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { LogOut, Moon, RefreshCw, Sun, UserRound } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/app/auth";
import { useSettings } from "@/lib/app/settings";
import { useLibrary } from "@/lib/app/library";
import { WallpaperPicker } from "@/components/app/wallpaper";
import { StorageManager } from "@/components/app/storage-manager";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { CURRENCIES } from "@/lib/pokemon/pricing";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/ajustes")({
  head: () => ({
    meta: [
      { title: "Ajustes · PokéScan TCG" },
      { name: "description", content: "Tema, moneda preferida, fuente de precios y tu cuenta de entrenador." },
      { property: "og:title", content: "Ajustes — PokéScan TCG" },
      { property: "og:description", content: "Personaliza moneda, fuente de precios y tema." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SettingsPage,
});

function Row({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-4">
      <div className="min-w-0">
        <p className="font-semibold">{title}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex rounded-full bg-secondary p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cn(
            "rounded-full px-3 py-1.5 text-xs font-bold transition-all",
            value === o.value ? "glass-strong text-foreground" : "text-muted-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function SettingsPage() {
  const { user, signOut } = useAuth();
  const { settings, update, rates, ratesLive, ratesUpdated, trainerName } = useSettings();
  const lib = useLibrary();
  const [name, setName] = useState(trainerName ?? "");
  useEffect(() => setName(trainerName ?? ""), [trainerName]);
  const [opacity, setOpacity] = useState(settings.wallpaperOpacity);
  useEffect(() => setOpacity(settings.wallpaperOpacity), [settings.wallpaperOpacity]);

  return (
    <div>
      <PageHeader eyebrow="Preferencias" title="Ajustes" />

      <section className="glass specular mx-5 rounded-3xl px-5">
        <Row title="Modo oscuro" hint="Interfaz Liquid Glass clara u oscura">
          <div className="flex items-center gap-2">
            <Sun className="size-4 text-muted-foreground" />
            <Switch checked={settings.theme === "dark"} onCheckedChange={(v) => update({ theme: v ? "dark" : "light" })} aria-label="Modo oscuro" />
            <Moon className="size-4 text-muted-foreground" />
          </div>
        </Row>
        <div className="border-t" />
        <WallpaperPicker />
        <div className="border-t" />
        <div className="py-4">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="font-semibold">Opacidad del fondo</p>
              <p className="text-xs text-muted-foreground">Qué tan visible es el arte detrás de la interfaz</p>
            </div>
            <span className="tabular shrink-0 rounded-full bg-secondary px-2.5 py-1 text-xs font-bold">{opacity}%</span>
          </div>
          <Slider
            className="mt-3"
            value={[opacity]}
            min={10}
            max={80}
            step={5}
            disabled={!settings.wallpaper}
            onValueChange={(vals) => setOpacity(vals[0] ?? settings.wallpaperOpacity)}
            onValueCommit={(vals) => update({ wallpaperOpacity: vals[0] ?? settings.wallpaperOpacity })}
            aria-label="Opacidad del fondo"
          />
        </div>
        <div className="border-t" />
        <div className="py-4">
          <p className="font-semibold">Moneda de visualización</p>
          <p className="text-xs text-muted-foreground">
            {ratesLive ? "Tipos de cambio en vivo" : "Tipos de cambio aproximados"}
            {ratesUpdated ? ` · ${new Date(ratesUpdated).toLocaleDateString("es-MX", { day: "numeric", month: "short" })}` : ""}
          </p>
          <div className="mt-3 grid grid-cols-4 gap-2">
            {CURRENCIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => update({ currency: c })}
                className={cn(
                  "rounded-2xl px-2 py-3 text-center transition-all",
                  settings.currency === c ? "bg-primary text-primary-foreground shadow-[0_10px_24px_-10px_var(--primary)]" : "bg-secondary",
                )}
              >
                <span className="block text-sm font-bold">{c}</span>
                <span className={cn("tabular block text-[10px]", settings.currency === c ? "opacity-80" : "text-muted-foreground")}>
                  {c === "USD" ? "base" : `1 USD = ${rates[c].toFixed(c === "JPY" ? 0 : 2)}`}
                </span>
              </button>
            ))}
          </div>
        </div>
        <div className="border-t" />
        <div className="space-y-3 py-4">
          <div>
            <p className="font-semibold">Fuente de precios</p>
            <p className="text-xs text-muted-foreground">Precio de referencia en todas las cartas</p>
          </div>
          <Segmented
            value={settings.priceSource}
            onChange={(v) => update({ priceSource: v })}
            options={[
              { value: "tcgplayer", label: "TCGplayer" },
              { value: "cardmarket", label: "Cardmarket" },
            ]}
          />
        </div>
        <div className="border-t" />
        <Row title="Descargar ilustraciones en HD automáticamente" hint="Al abrir una carta se carga y guarda su arte en alta resolución">
          <Switch checked={settings.autoHd} onCheckedChange={(v) => update({ autoHd: v })} aria-label="Descargar ilustraciones en HD automáticamente" />
        </Row>
        <div className="border-t" />
        <Row title="Efecto holográfico por defecto" hint="Estado inicial de «Brillo Holo» al abrir cada carta">
          <Switch checked={settings.holoDefault} onCheckedChange={(v) => update({ holoDefault: v })} aria-label="Efecto holográfico por defecto" />
        </Row>
        <div className="border-t" />
        <StorageManager />
      </section>

      <h2 className="px-5 pb-3 pt-8 text-lg font-bold">Cuenta de entrenador</h2>
      <section className="glass specular mx-5 rounded-3xl p-5">
        {user ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <span className="grid size-12 place-items-center rounded-full bg-primary text-primary-foreground">
                <UserRound className="size-6" />
              </span>
              <div className="min-w-0">
                <p className="truncate font-semibold">{trainerName ?? "Entrenador"}</p>
                <p className="truncate text-xs text-muted-foreground">{user.email}</p>
              </div>
            </div>
            <form
              className="flex gap-2"
              onSubmit={async (e) => {
                e.preventDefault();
                await update({ trainerName: name });
                toast.success("Nombre de entrenador actualizado");
              }}
            >
              <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Nombre de entrenador" />
              <Button type="submit" variant="secondary" disabled={!name.trim() || name === trainerName}>
                Guardar
              </Button>
            </form>
            <p className="text-xs text-muted-foreground">Tu historial, colecciones y preferencias se sincronizan en la nube.</p>
            <Button variant="glass" className="w-full" onClick={() => signOut().then(() => toast("Sesión cerrada"))}>
              <LogOut /> Cerrar sesión
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <p className="font-semibold">Estás en Modo Invitado</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Tus cartas se guardan solo en este dispositivo. Crea una cuenta para sincronizar y usar el reconocimiento real con IA.
              </p>
            </div>
            <Button asChild variant="hero" size="lg" className="w-full">
              <Link to="/auth">Iniciar sesión o crear cuenta</Link>
            </Button>
            <Button
              variant="ghost"
              className="w-full"
              onClick={async () => {
                await lib.resetDemo();
                toast("Cartas de demostración restauradas");
              }}
            >
              <RefreshCw /> Restaurar cartas de demostración
            </Button>
          </div>
        )}
      </section>
      <p className="px-5 pt-6 text-center text-[11px] text-muted-foreground">
        Datos de cartas y precios: TCGdex (TCGplayer y Cardmarket). Pokémon y sus marcas pertenecen a sus respectivos dueños.
      </p>
    </div>
  );
}
