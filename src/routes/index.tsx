import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ChevronRight, Flame, ScanLine } from "lucide-react";
import { homeFeedQuery } from "@/lib/app/queries";
import { useAuth } from "@/lib/app/auth";
import { useSettings } from "@/lib/app/settings";
import { useCardDetail } from "@/components/app/card-detail";
import { CardArt, CardThumb } from "@/components/app/card-thumb";
import { SectionTitle } from "@/components/app/page-header";
import { Pokeball } from "@/components/app/pokeball";
import { SetLogo } from "@/components/app/set-logo";
import { QuickSearch } from "@/components/app/quick-search";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Inicio · PokéScan TCG" },
      { name: "description", content: "Nuevas expansiones, las cartas Pokémon más buscadas e ilustradores destacados." },
      { property: "og:title", content: "PokéScan TCG — Inicio" },
      { property: "og:description", content: "Descubre nuevas expansiones y las cartas Pokémon más buscadas del momento." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(homeFeedQuery()),
  pendingComponent: HomeSkeleton,
  component: Home,
});

function Greeting() {
  const { user } = useAuth();
  const { trainerName } = useSettings();
  return (
    <header className="pt-safe px-5 pt-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Pokeball className="size-7" />
          <span className="font-display text-sm font-bold tracking-tight">PokéScan</span>
        </div>
        {!user && (
          <Link to="/auth" className="glass rounded-full px-3 py-1.5 text-xs font-semibold">
            Modo invitado · Entrar
          </Link>
        )}
      </div>
      <div className="-mx-5 mt-5">
        <QuickSearch />
      </div>
      <h1 className="mt-5 text-4xl font-bold leading-tight">
        Hola, {user ? (trainerName ?? "Entrenador") : "Entrenador"}
        <span className="block text-gradient-pastel">¿Qué carta atrapamos hoy?</span>
      </h1>
      <Link to="/escaner" className="mt-5 block">
        <div className="glass specular flex items-center gap-4 rounded-3xl p-4">
          <span className="grid size-12 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-[0_10px_30px_-10px_var(--primary)]">
            <ScanLine className="size-6" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Escanear una carta</p>
            <p className="text-xs text-muted-foreground">Identifica nombre, expansión, idioma y precio al instante</p>
          </div>
          <ChevronRight className="size-5 text-muted-foreground" />
        </div>
      </Link>
    </header>
  );
}

function Home() {
  const { data } = useSuspenseQuery(homeFeedQuery());
  const { openCard } = useCardDetail();

  return (
    <div className="space-y-9 pb-4">
      <Greeting />

      <section>
        <SectionTitle title="Nuevas Expansiones" hint={`${data.sets.length} sets`} />
        <div className="no-scrollbar flex snap-x gap-3 overflow-x-auto px-5 pb-2">
          {data.sets.map((s) => (
            <Link
              key={s.id}
              to="/expansion/$id"
              params={{ id: s.id }}
              className={cn(
                "glass specular relative flex h-32 w-52 shrink-0 snap-start flex-col justify-between rounded-3xl p-4 transition-transform active:scale-[0.97] hover:-translate-y-0.5",
                s.featured && "ring-1 ring-gold/60",
              )}
            >
              {s.featured && (
                <span className="absolute right-3 top-3 rounded-full bg-gold px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-background">Especial</span>
              )}
              <div className="flex h-16 items-center justify-center">
                <SetLogo set={s} />
              </div>
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-sm font-semibold">{s.name}</p>
                {s.total && <span className="shrink-0 text-xs text-muted-foreground">{s.total} cartas</span>}
              </div>
            </Link>
          ))}
          {data.sets.length === 0 && <p className="text-sm text-muted-foreground">No pudimos cargar las expansiones.</p>}
        </div>
      </section>

      <section>
        <SectionTitle title="Cartas más buscadas del momento" hint={<Flame className="size-4 text-primary" />} />
        <div className="no-scrollbar flex snap-x gap-4 overflow-x-auto px-5 pb-2">
          {data.trending.map((c, i) => (
            <div key={c.id} className="relative w-40 shrink-0 snap-start">
              <span className="absolute -left-1 -top-2 z-10 font-display text-3xl font-extrabold text-foreground/80 drop-shadow">{i + 1}</span>
              <CardThumb card={c} onClick={() => openCard({ id: c.id, locale: c.locale, snapshot: c })} />
            </div>
          ))}
        </div>
      </section>

      <section>
        <SectionTitle title="Ilustradores destacados" />
        <div className="no-scrollbar flex snap-x gap-3 overflow-x-auto px-5 pb-2">
          {data.artists.map((a) => (
            <Link
              key={a.name}
              to="/ilustrador/$name"
              params={{ name: a.query }}
              className="glass specular group flex w-44 shrink-0 snap-start flex-col gap-3 rounded-3xl p-3"
            >
              <div className="relative h-36 overflow-hidden rounded-2xl">
                <CardArt image={a.cover?.image ?? null} name={a.name} quality="high" className="absolute inset-x-0 top-0 rounded-none transition-transform duration-500 group-hover:scale-105" />
                <div className="absolute inset-0 bg-gradient-to-t from-background/80 to-transparent" />
              </div>
              <div className="px-1">
                <p className="truncate font-semibold">{a.name}</p>
                <p className="text-xs text-muted-foreground">Ver obras →</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <div className="px-5">
        <Button asChild variant="glass" size="lg" className="w-full">
          <Link to="/colecciones">Ver mis colecciones</Link>
        </Button>
      </div>
    </div>
  );
}

function HomeSkeleton() {
  return (
    <div className="space-y-8 px-5 pt-10">
      <Skeleton className="h-10 w-2/3 rounded-2xl" />
      <Skeleton className="h-20 w-full rounded-3xl" />
      <div className="flex gap-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-32 w-52 shrink-0 rounded-3xl" />
        ))}
      </div>
      <div className="flex gap-4">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="aspect-[63/88] w-40 shrink-0 rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
