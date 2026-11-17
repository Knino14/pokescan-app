import { useState } from "react";
import { Check, FolderPlus, Plus } from "lucide-react";
import { toast } from "sonner";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLibrary } from "@/lib/app/library";
import type { CardSummary, LangCode } from "@/lib/pokemon/types";

export function AddToBinderButton({ card, language }: { card: CardSummary; language: LangCode }) {
  const lib = useLibrary();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  const add = async (binderId: string, binderName: string) => {
    setBusy(true);
    try {
      await lib.addToBinder(binderId, card, language);
      toast.success(`Añadida a “${binderName}”`);
      setOpen(false);
    } catch {
      toast.error("No se pudo añadir la carta.");
    } finally {
      setBusy(false);
    }
  };

  const createAndAdd = async () => {
    if (!name.trim()) return;
    setBusy(true);
    try {
      const binder = await lib.createBinder(name);
      await lib.addToBinder(binder.id, card, language);
      toast.success(`Añadida a “${binder.name}”`);
      setName("");
      setOpen(false);
    } catch {
      toast.error("No se pudo crear la colección.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="glass" size="lg" className="w-full">
          <FolderPlus /> Añadir a Colección
        </Button>
      </PopoverTrigger>
      <PopoverContent align="center" side="top" className="glass-strong w-72 rounded-3xl border-0 p-3">
        <p className="px-2 pb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Tus carpetas</p>
        <div className="max-h-52 space-y-1 overflow-y-auto">
          {lib.binders.length === 0 && <p className="px-2 py-2 text-sm text-muted-foreground">Aún no tienes colecciones.</p>}
          {lib.binders.map((b) => {
            const has = b.cards.some((c) => c.cardId === card.id);
            return (
              <button
                key={b.id}
                type="button"
                disabled={busy}
                onClick={() => add(b.id, b.name)}
                className="flex w-full items-center justify-between rounded-2xl px-3 py-2.5 text-left text-sm font-medium hover:bg-secondary"
              >
                <span className="truncate">{b.name}</span>
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  {has && <Check className="size-3.5 text-success" />}
                  {b.cards.length}
                </span>
              </button>
            );
          })}
        </div>
        <form
          className="mt-2 flex gap-2 border-t pt-3"
          onSubmit={(e) => {
            e.preventDefault();
            createAndAdd();
          }}
        >
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nueva colección" maxLength={50} className="h-10" />
          <Button type="submit" size="icon" variant="hero" disabled={busy || !name.trim()} aria-label="Crear colección">
            <Plus />
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}
