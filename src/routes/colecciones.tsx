import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { FolderPlus, Layers } from "lucide-react";
import { toast } from "sonner";
import { useLibrary } from "@/lib/app/library";
import { useMoney } from "@/lib/app/money";
import { PageHeader } from "@/components/app/page-header";
import { CardArt } from "@/components/app/card-thumb";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { portfolioValueUsd } from "@/lib/pokemon/pricing";

export const Route = createFileRoute("/colecciones")({
  head: () => ({
    meta: [
      { title: "Colecciones · PokéScan TCG" },
      { name: "description", content: "Tus carpetas digitales de cartas Pokémon y el valor total de tu portafolio." },
      { property: "og:title", content: "Mis colecciones — PokéScan TCG" },
      { property: "og:description", content: "Organiza tus cartas Pokémon en carpetas y sigue su valor." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CollectionsPage,
});

function CollectionsPage() {
  const lib = useLibrary();
  const navigate = useNavigate();
  const { fmtUsd, rates, source, currency } = useMoney();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");

  const allCards = lib.binders.flatMap((b) => b.cards.map((c) => c.card));
  const total = portfolioValueUsd(allCards, source, rates);

  const create = async () => {
    if (!name.trim()) return;
    try {
      const b = await lib.createBinder(name);
      setOpen(false);
      setName("");
      toast.success("Colección creada");
      navigate({ to: "/coleccion/$id", params: { id: b.id } });
    } catch {
      toast.error("No se pudo crear la colección");
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Carpetas"
        title="Colecciones"
        action={
          <Button variant="hero" size="icon" onClick={() => setOpen(true)} aria-label="Nueva colección">
            <FolderPlus />
          </Button>
        }
      />

      <section className="px-5">
        <div className="glass specular relative overflow-hidden rounded-3xl p-6">
          <div className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-gold opacity-25 blur-3xl" />
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Valor total del portafolio</p>
          <p className="tabular mt-2 font-display text-4xl font-bold">{fmtUsd(total)}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {allCards.length} cartas · {lib.binders.length} colecciones{currency !== "USD" ? ` · ${fmtUsd(total, "USD")}` : ""}
          </p>
        </div>
      </section>

      <div className="mt-6 grid grid-cols-1 gap-4 px-5 sm:grid-cols-2">
        {!lib.ready && [0, 1].map((i) => <Skeleton key={i} className="h-44 rounded-3xl" />)}
        {lib.binders.map((b) => {
          const value = portfolioValueUsd(b.cards.map((c) => c.card), source, rates);
          const covers = b.cards.slice(0, 3);
          return (
            <Link key={b.id} to="/coleccion/$id" params={{ id: b.id }} className="glass specular group flex items-center gap-5 rounded-3xl p-4">
              <div className="relative h-32 w-28 shrink-0">
                {covers.length === 0 && (
                  <div className="grid h-full w-[5.5rem] place-items-center rounded-xl border-2 border-dashed border-glass-border">
                    <Layers className="size-6 text-muted-foreground" />
                  </div>
                )}
                {covers.map((c, i) => (
                  <CardArt
                    key={c.id}
                    image={c.card.image}
                    name={c.card.name}
                    className="absolute top-0 w-[5.5rem] shadow-xl transition-transform duration-500"
                    // fan layout
                  />
                )).map((el, i) => (
                  <div
                    key={i}
                    className="absolute inset-0 transition-transform duration-500 group-hover:translate-x-1"
                    style={{ transform: `translateX(${i * 10}px) rotate(${(i - 1) * 6}deg)`, zIndex: 3 - i }}
                  >
                    {el}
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
          <p className="mt-1 text-sm text-muted-foreground">Agrupa tus cartas por set, tipo o lo que quieras.</p>
          <Button variant="hero" className="mt-4" onClick={() => setOpen(true)}>
            <FolderPlus /> Nueva colección
          </Button>
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="w-[calc(100%-2rem)]">
          <DialogHeader>
            <DialogTitle>Nueva colección</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              create();
            }}
            className="space-y-4"
          >
            <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Kanto clásico" maxLength={50} />
            <DialogFooter>
              <Button type="submit" variant="hero" disabled={!name.trim()} className="w-full">
                Crear
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
