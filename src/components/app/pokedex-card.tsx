import { useQuery } from "@tanstack/react-query";
import { BookOpen } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchPokedexEntry, pokedexIdForCard } from "@/lib/pokemon/pokedex";
import type { CardSummary } from "@/lib/pokemon/types";

const fmt = (n: number, unit: string) => `${n.toLocaleString("es-MX", { maximumFractionDigits: 1 })} ${unit}`;

/** "Ficha Pokédex" from PokéAPI in Spanish. Renders nothing for Trainer/Energy cards or when PokéAPI fails. */
export function PokedexCard({ card }: { card: CardSummary }) {
  const dexId = pokedexIdForCard(card);
  const q = useQuery({
    queryKey: ["pokeapi", dexId],
    enabled: dexId != null,
    queryFn: () => fetchPokedexEntry(dexId!),
    staleTime: Infinity,
    gcTime: 24 * 60 * 60 * 1000,
    retry: 1,
  });
  if (dexId == null || q.isError) return null;
  const d = q.data;

  return (
    <section className="glass specular mt-4 rounded-3xl p-5" aria-labelledby="pokedex-title">
      <div className="flex items-center justify-between gap-3">
        <p id="pokedex-title" className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          <BookOpen className="size-3.5" /> Ficha Pokédex
        </p>
        <span className="tabular rounded-full bg-accent px-2.5 py-1 text-xs font-bold text-accent-foreground">
          #{String(dexId).padStart(4, "0")}
        </span>
      </div>
      {!d ? (
        <div className="mt-3 space-y-2">
          <Skeleton className="h-6 w-1/2" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : (
        <>
          <p className="mt-2 text-xl font-bold">{d.name || card.name}</p>
          {d.category && <p className="text-sm text-muted-foreground">{d.category}</p>}
          <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
            {[
              { k: "Región", v: d.region ?? "—" },
              { k: "Altura", v: fmt(d.heightM, "m") },
              { k: "Peso", v: fmt(d.weightKg, "kg") },
            ].map((x) => (
              <div key={x.k} className="rounded-2xl bg-secondary px-2 py-2.5">
                <dt className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{x.k}</dt>
                <dd className="tabular mt-0.5 text-sm font-bold">{x.v}</dd>
              </div>
            ))}
          </dl>
          {d.flavor && <p className="mt-4 rounded-2xl border px-4 py-3 text-sm leading-relaxed text-foreground/90">{d.flavor}</p>}
          <p className="mt-2 text-[10px] text-muted-foreground">Datos: PokéAPI</p>
        </>
      )}
    </section>
  );
}
