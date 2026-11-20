import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowLeft, MoreHorizontal, Pencil, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { useLibrary } from "@/lib/app/library";
import { useMoney } from "@/lib/app/money";
import { useCardDetail } from "@/components/app/card-detail";
import { CardThumb } from "@/components/app/card-thumb";
import { PageHeader } from "@/components/app/page-header";
import { DeckBuilderButton } from "@/components/app/deck-builder";
import { SelectableTile, SelectToggle, SelectionBar, useSelection } from "@/components/app/selection";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StampFilterSelect } from "@/components/app/stamp-filter";
import { STAMP_KINDS, matchesStamp, type StampFilter } from "@/lib/pokemon/stamps";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { collectionValueUsd, ownedQty } from "@/lib/pokemon/pricing";

export const Route = createFileRoute("/coleccion/$id")({
  head: () => ({
    meta: [
      { title: "Colección · PokéScan TCG" },
      { name: "description", content: "Cartas Pokémon guardadas en esta carpeta y su valor." },
      { property: "og:title", content: "Carpeta de cartas — PokéScan TCG" },
      { property: "og:description", content: "Una carpeta digital de cartas Pokémon TCG." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: BinderPage,
});

function BinderPage() {
  const { id } = Route.useParams();
  const lib = useLibrary();
  const navigate = useNavigate();
  const { openCard } = useCardDetail();
  const { fmtUsd, rates, source } = useMoney();
  const binder = lib.binders.find((b) => b.id === id);
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [name, setName] = useState("");
  const selection = useSelection();
  const [stamp, setStamp] = useState<StampFilter>("all");

  if (!binder) {
    return (
      <div className="px-5 pt-10 text-center">
        <p className="text-muted-foreground">{lib.ready ? "Esta colección no existe." : "Cargando…"}</p>
        <Button asChild variant="glass" className="mt-4">
          <Link to="/colecciones">Volver a colecciones</Link>
        </Button>
      </div>
    );
  }

  // Each card counted once, times the copies the user owns.
  const value = collectionValueUsd(binder.cards, lib.owned, source, rates);
  const shown = binder.cards.filter((c) => matchesStamp([c.card.stamp], stamp));

  return (
    <div>
      <div className="px-5 pt-6">
        <Link to="/colecciones" className="glass inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold">
          <ArrowLeft className="size-3.5" /> Colecciones
        </Link>
      </div>
      <PageHeader
        eyebrow={`${binder.cards.length} cartas · ${fmtUsd(value)}`}
        title={binder.name}
        action={
          <div className="flex items-center gap-2">
          {binder.cards.length > 0 && <SelectToggle selection={selection} />}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="glass" size="icon" aria-label="Opciones">
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="glass-strong rounded-2xl border-0">
              <DropdownMenuItem
                onSelect={() => {
                  setName(binder.name);
                  setRenameOpen(true);
                }}
              >
                <Pencil /> Renombrar
              </DropdownMenuItem>
              <DropdownMenuItem className="text-destructive" onSelect={() => setDeleteOpen(true)}>
                <Trash2 /> Eliminar
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          </div>
        }
      />

      {binder.cards.length > 0 && (
        <div className="px-5 pb-4">
          <DeckBuilderButton entries={binder.cards} sourceLabel={`Colección: ${binder.name}`} className="w-full" />
        </div>
      )}

      {binder.cards.length > 0 && (
        <div className="flex items-center gap-3 px-5 pb-4">
          <StampFilterSelect value={stamp} onChange={setStamp} kinds={STAMP_KINDS} />
          {stamp !== "all" && (
            <span className="tabular text-xs text-muted-foreground">
              {shown.length} de {binder.cards.length} cartas
            </span>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 px-5 sm:grid-cols-3">
        {shown.map((c) => (
          <SelectableTile
            key={c.id}
            active={selection.active}
            selected={selection.has(c.id)}
            onToggle={() => selection.toggle(c.id)}
            label={c.card.name}
          >
            <CardThumb
              card={c.card}
              language={c.language}
              quantity={ownedQty(lib.owned, c.cardId)}
              onClick={() => openCard({ id: c.cardId, locale: c.card.locale, snapshot: c.card, language: c.language })}
            />
            {!selection.active && (
              <button
                type="button"
                aria-label="Quitar de la colección"
                onClick={async () => {
                  await lib.removeFromBinder(binder.id, c.id);
                  toast("Quitada de la colección");
                }}
                className="glass-strong absolute right-3 top-3 grid size-8 place-items-center rounded-full text-muted-foreground hover:text-destructive"
              >
                <X className="size-4" />
              </button>
            )}
          </SelectableTile>
        ))}
      </div>
      {selection.active && <div className="h-28" aria-hidden />}
      {binder.cards.length === 0 && (
        <div className="glass mx-5 rounded-3xl p-8 text-center">
          <p className="font-semibold">Carpeta vacía</p>
          <p className="mt-1 text-sm text-muted-foreground">Abre cualquier carta y toca “Añadir a Colección”.</p>
          <Button asChild variant="hero" className="mt-4">
            <Link to="/historial">Ir al historial</Link>
          </Button>
        </div>
      )}

      <SelectionBar
        selection={selection}
        visibleIds={shown.map((c) => c.id)}
        items={binder.cards.filter((c) => selection.ids.has(c.id)).map((c) => ({ card: c.card, language: c.language }))}
        excludeBinderId={binder.id}
        deleteTitle={`¿Quitar ${selection.ids.size} ${selection.ids.size === 1 ? "carta" : "cartas"} de “${binder.name}”?`}
        deleteDescription="Se quitarán de esta carpeta. Tu historial no se modifica."
        onDelete={async () => {
          try {
            await lib.removeManyFromBinder(binder.id, [...selection.ids]);
            toast(`${selection.ids.size} ${selection.ids.size === 1 ? "carta quitada" : "cartas quitadas"} de la colección`);
          } catch {
            toast.error("No se pudieron quitar las cartas.");
          }
        }}
      />

      <Dialog open={renameOpen} onOpenChange={setRenameOpen}>
        <DialogContent className="w-[calc(100%-2rem)]">
          <DialogHeader>
            <DialogTitle>Renombrar colección</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!name.trim()) return;
              await lib.renameBinder(binder.id, name);
              setRenameOpen(false);
              toast.success("Nombre actualizado");
            }}
          >
            <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={50} />
            <DialogFooter>
              <Button type="submit" variant="hero" className="w-full" disabled={!name.trim()}>
                Guardar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent className="w-[calc(100%-2rem)]">
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar “{binder.name}”?</AlertDialogTitle>
            <AlertDialogDescription>Se quitarán sus {binder.cards.length} cartas de esta carpeta. Tu historial no se modifica.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-full">Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="rounded-full bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async () => {
                await lib.deleteBinder(binder.id);
                toast("Colección eliminada");
                navigate({ to: "/colecciones" });
              }}
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
