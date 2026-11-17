import { useState, type ReactNode } from "react";
import { Check, FolderPlus, Plus } from "lucide-react";
import { toast } from "sonner";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLibrary } from "@/lib/app/library";
import type { CardSummary, LangCode } from "@/lib/pokemon/types";

export interface BinderItem {
  card: CardSummary;
  language: LangCode;
}

/** Popover listing the user's binders; adds every item to the chosen (or newly created) binder in one go. */
export function BinderPicker({
  items,
  trigger,
  excludeBinderId,
  onDone,
}: {
  items: BinderItem[];
  trigger: ReactNode;
  excludeBinderId?: string | undefined;
  onDone?: (() => void) | undefined;
}) {
  const lib = useLibrary();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const binders = lib.binders.filter((b) => b.id !== excludeBinderId);
  const label = items.length === 1 ? "Añadida" : `${items.length} cartas añadidas`;

  const addTo = async (binderId: string, binderName: string) => {
    if (items.length === 1) await lib.addToBinder(binderId, items[0]!.card, items[0]!.language);
    else await lib.addManyToBinder(binderId, items);
    toast.success(`${label} a “${binderName}”`);
    setOpen(false);
    onDone?.();
  };

  const add = async (binderId: string, binderName: string) => {
    setBusy(true);
    try {
      await addTo(binderId, binderName);
    } catch {
      toast.error("No se pudieron añadir las cartas.");
    } finally {
      setBusy(false);
    }
  };

  const createAndAdd = async () => {
    if (!name.trim()) return;
    setBusy(true);
    try {
      const binder = await lib.createBinder(name);
      await addTo(binder.id, binder.name);
      setName("");
    } catch {
      toast.error("No se pudo crear la colección.");
    } finally {
      setBusy(false);
    }
  };

  const ids = new Set(items.map((i) => i.card.id));

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent align="center" side="top" className="glass-strong z-50 w-72 rounded-3xl border-0 p-3">
        <p className="px-2 pb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {items.length > 1 ? `Añadir ${items.length} cartas a…` : "Tus carpetas"}
        </p>
        <div className="max-h-52 space-y-1 overflow-y-auto">
          {binders.length === 0 && <p className="px-2 py-2 text-sm text-muted-foreground">Aún no tienes otras colecciones.</p>}
          {binders.map((b) => {
            const has = b.cards.some((c) => ids.has(c.cardId));
            return (
              <button
                key={b.id}
                type="button"
                disabled={busy || items.length === 0}
                onClick={() => add(b.id, b.name)}
                className="flex w-full items-center justify-between rounded-2xl px-3 py-2.5 text-left text-sm font-medium hover:bg-secondary disabled:opacity-60"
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
          <Button type="submit" size="icon" variant="hero" disabled={busy || !name.trim() || items.length === 0} aria-label="Crear colección">
            <Plus />
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}

export function AddToBinderButton({ card, language }: { card: CardSummary; language: LangCode }) {
  return (
    <BinderPicker
      items={[{ card, language }]}
      trigger={
        <Button variant="glass" size="lg" className="w-full">
          <FolderPlus /> Añadir a Colección
        </Button>
      }
    />
  );
}
