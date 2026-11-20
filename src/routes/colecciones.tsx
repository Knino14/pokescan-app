import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { FolderPlus, Layers, Swords } from "lucide-react";
import { useLibrary } from "@/lib/app/library";
import { useCreateFlow } from "@/components/app/create-flow";
import { useMoney } from "@/lib/app/money";
import { PageHeader } from "@/components/app/page-header";
import { CardArt } from "@/components/app/card-thumb";
import { DeckSearch } from "@/components/app/deck-search";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { collectionValueUsd } from "@/lib/pokemon/pricing";
import { DECK_SIZE, deckTotal } from "@/lib/pokemon/deck";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/colecciones")({
  head: () => ({
    meta: [
      { title: "Colecciones · PokéScan TCG" },
      {
        name: "description",
        content:
          "Tus carpetas digitales y mazos de 60 cartas Pokémon, con el valor total de tu portafolio.",
      },
      { property: "og:title", content: "Mis colecciones — PokéScan TCG" },
      {
        property: "og:description",
        content: "Organiza tus cartas Pokémon en carpetas y sigue su valor.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CollectionsPage,
});

function CollectionsPage() {
  const lib = useLibrary();
  const { fmtUsd, rates, source, currency } = useMoney();
  const { openCreate } = useCreateFlow();
  const [view, setView] = useState<"binders" | "decks">("binders");
  const newBinder = () => openCreate({ mode: "binder", openAfterSave: true });
  const newDeck = () => openCreate({ mode: "deck" });

  // Deduplicated across binders: a card placed in two binders counts once (times copies owned).
  const allEntries = lib.binders.flatMap((b) => b.cards);
  const total = collectionValueUsd(allEntries, lib.owned, source, rates);
  const uniqueCards = new Set(allEntries.map((c) => c.cardId)).size;

  return (
    <div>
      <PageHeader
        eyebrow={view === "decks" ? "Mazos" : "Carpetas"}
        title="Colecciones"
        action={
          view === "binders" ? (
            <Button variant="hero" size="icon" onClick={newBinder} aria-label="Nueva colección">
              <FolderPlus />
            </Button>
          ) : (
            <Button variant="hero" size="icon" onClick={newDeck} aria-label="Crear nuevo mazo">
              <Swords />
            </Button>
          )
        }
      />

      <section className="px-5">
        <div className="glass specular relative overflow-hidden rounded-3xl p-6">
          <div className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-gold opacity-25 blur-3xl" />
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            Valor total del portafolio
          </p>
          <p className="tabular mt-2 font-display text-4xl font-bold">{fmtUsd(total)}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {uniqueCards} {uniqueCards === 1 ? "carta única" : "cartas únicas"} ·{" "}
            {lib.binders.length} colecciones{currency !== "USD" ? ` · ${fmtUsd(total, "USD")}` : ""}
          </p>
        </div>
      </section>

      <div className="px-5 pt-5">
        <div
          className="glass grid grid-cols-2 rounded-full p-1"
          role="tablist"
          aria-label="Carpetas o mazos"
        >
          {(
            [
              ["binders", "Carpetas", lib.binders.length],
              ["decks", "Mazos", lib.decks.length],
            ] as const
          ).map(([key, label, n]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={view === key}
              onClick={() => setView(key)}
              className={cn(
                "h-10 rounded-full text-sm font-semibold transition-colors duration-300",
                view === key ? "bg-secondary text-foreground shadow-sm" : "text-muted-foreground",
              )}
            >
              {label} <span className="tabular text-xs text-muted-foreground">{n}</span>
            </button>
          ))}
        </div>
      </div>

      {view === "decks" ? (
        <DecksList onNew={newDeck} />
      ) : (
        <>
          <div className="mt-5 grid grid-cols-1 gap-4 px-5 sm:grid-cols-2">
            {!lib.ready && [0, 1].map((i) => <Skeleton key={i} className="h-44 rounded-3xl" />)}
            {lib.binders.map((b) => {
              const value = collectionValueUsd(b.cards, lib.owned, source, rates);
              const covers = b.cards.slice(0, 3);
              return (
                <Link
                  key={b.id}
                  to="/coleccion/$id"
                  params={{ id: b.id }}
                  className="glass specular group flex items-center gap-5 rounded-3xl p-4"
                >
                  <div className="relative h-32 w-28 shrink-0">
                    {b.cover && (
                      <div className="h-full w-[5.5rem] overflow-hidden rounded-xl shadow-xl">
                        <img
                          src={b.cover}
                          alt=""
                          className="h-full w-full scale-[1.35] object-cover object-[50%_28%]"
                          draggable={false}
                        />
                      </div>
                    )}
                    {!b.cover && covers.length === 0 && (
                      <div className="grid h-full w-[5.5rem] place-items-center rounded-xl border-2 border-dashed border-glass-border">
                        <Layers className="size-6 text-muted-foreground" />
                      </div>
                    )}
                    {!b.cover &&
                      covers.map((c, i) => (
                        <div
                          key={c.id}
                          className="absolute inset-0 transition-transform duration-500"
                          style={{
                            transform: `translateX(${i * 10}px) rotate(${(i - 1) * 6}deg)`,
                            zIndex: 3 - i,
                          }}
                        >
                          <CardArt
                            image={c.card.image}
                            name={c.card.name}
                            className="w-[5.5rem] shadow-xl"
                          />
                        </div>
                      ))}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-lg font-bold">{b.name}</p>
                    <p className="text-sm text-muted-foreground">{b.cards.length} cartas</p>
                    <p className="tabular mt-2 font-semibold">{fmtUsd(value)}</p>
                  </div>
                </Link>
              );
            })}
          </div>

          {lib.ready && lib.binders.length === 0 && (
            <div className="glass mx-5 mt-4 rounded-3xl p-8 text-center">
              <p className="font-semibold">Crea tu primera carpeta</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Agrupa tus cartas por set, tipo o lo que quieras.
              </p>
              <Button variant="hero" className="mt-4" onClick={newBinder}>
                <FolderPlus /> Nueva colección
              </Button>
            </div>
          )}
          {lib.ready && lib.binders.length > 0 && (
            <div className="flex justify-center px-5 pt-4">
              <Button variant="glass" onClick={newBinder}>
                <FolderPlus /> Nueva colección
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function DecksList({ onNew }: { onNew: () => void }) {
  const lib = useLibrary();
  const { openCreate } = useCreateFlow();
  return (
    <div className="px-5 pt-5">
      <DeckSearch />
      {lib.decks.length > 0 && (
        <p className="mb-3 mt-6 px-1 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Mis mazos</p>
      )}
      <div className={cn("grid grid-cols-1 gap-4 sm:grid-cols-2", lib.decks.length === 0 && "mt-4")}>
        {lib.decks.map((d) => {
          const total = deckTotal(d.cards);
          const complete = total === DECK_SIZE;
          return (
            <button
              key={d.id}
              type="button"
              onClick={() => openCreate({ mode: "deck", deck: d })}
              className="glass specular group overflow-hidden rounded-3xl text-left transition-transform duration-300 ease-spring active:scale-[0.98]"
            >
              <div className="relative aspect-[16/7] overflow-hidden bg-muted">
                {d.cover && (
                  <img
                    src={d.cover}
                    alt=""
                    className="h-full w-full scale-[1.4] object-cover object-[50%_26%]"
                    draggable={false}
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-background/85 via-background/20 to-transparent" />
                <span
                  className={cn(
                    "tabular absolute right-3 top-3 rounded-full px-2.5 py-1 text-[11px] font-bold",
                    complete ? "bg-success text-background" : "glass-strong text-foreground",
                  )}
                >
                  {complete ? "Completo · 60" : `${total}/${DECK_SIZE}`}
                </span>
                <p className="absolute inset-x-4 bottom-3 truncate text-lg font-bold">{d.name}</p>
              </div>
              <div className="flex items-center justify-between px-4 py-3 text-xs text-muted-foreground">
                <span>
                  {d.cards.length} {d.cards.length === 1 ? "carta distinta" : "cartas distintas"}
                </span>
                <span className="font-semibold text-foreground">Editar</span>
              </div>
            </button>
          );
        })}
      </div>
      {lib.ready && lib.decks.length === 0 && (
        <div className="glass mt-1 rounded-3xl p-8 text-center">
          <Swords className="mx-auto size-8 text-scanner" />
          <p className="mt-3 font-semibold">Arma tu primer mazo</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Elige cartas de tu inventario (1–4 copias) o deja que la IA lo complete hasta 60.
          </p>
        </div>
      )}
      <div className="flex justify-center pt-4">
        <Button variant="hero" onClick={onNew}>
          <Swords /> Crear nuevo mazo
        </Button>
      </div>
    </div>
  );
}
