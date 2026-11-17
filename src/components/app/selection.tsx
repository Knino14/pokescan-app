import { useCallback, useState, type ReactNode } from "react";
import { CheckCheck, FolderPlus, ListChecks, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { cn } from "@/lib/utils";
import { BinderPicker, type BinderItem } from "./add-to-binder";

export function useSelection() {
  const [active, setActive] = useState(false);
  const [ids, setIds] = useState<Set<string>>(() => new Set());
  const toggle = useCallback((id: string) => {
    setIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);
  const clear = useCallback(() => setIds(new Set()), []);
  const setMany = useCallback((list: string[]) => setIds(new Set(list)), []);
  const exit = useCallback(() => {
    setActive(false);
    setIds(new Set());
  }, []);
  return { active, start: () => setActive(true), exit, ids, toggle, clear, setMany, has: (id: string) => ids.has(id) };
}

export type Selection = ReturnType<typeof useSelection>;

export function SelectToggle({ selection, className }: { selection: Selection; className?: string }) {
  return selection.active ? (
    <Button variant="glass" size="sm" className={cn("h-9 gap-1.5 px-4", className)} onClick={selection.exit}>
      <X /> Cancelar
    </Button>
  ) : (
    <Button variant="glass" size="sm" className={cn("h-9 gap-1.5 px-4", className)} onClick={selection.start}>
      <ListChecks /> Seleccionar
    </Button>
  );
}

/** Wraps a card tile: in selection mode taps toggle the checkbox instead of opening the card. */
export function SelectableTile({
  selected,
  active,
  onToggle,
  label,
  children,
}: {
  selected: boolean;
  active: boolean;
  onToggle: () => void;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("relative rounded-[1.1rem] transition", active && selected && "ring-2 ring-scanner ring-offset-2 ring-offset-background")}>
      {children}
      {active && (
        <>
          <button type="button" aria-label={`Seleccionar ${label}`} onClick={onToggle} className="absolute inset-0 z-10 rounded-2xl" />
          <Checkbox
            checked={selected}
            onCheckedChange={onToggle}
            aria-label={`Seleccionar ${label}`}
            className="glass-strong absolute right-3 top-3 z-20 size-7 rounded-full border-2 border-foreground/40 data-[state=checked]:border-scanner data-[state=checked]:bg-scanner data-[state=checked]:text-background"
          />
        </>
      )}
    </div>
  );
}

/** Floating Liquid Glass bar shown above the bottom nav while cards are selected. */
export function SelectionBar({
  selection,
  items,
  visibleIds,
  excludeBinderId,
  deleteTitle,
  deleteDescription,
  onDelete,
}: {
  selection: Selection;
  items: BinderItem[];
  visibleIds: string[];
  excludeBinderId?: string | undefined;
  deleteTitle: string;
  deleteDescription: string;
  onDelete: () => Promise<void>;
}) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const count = selection.ids.size;
  if (!selection.active) return null;
  const allVisible = visibleIds.length > 0 && visibleIds.every((id) => selection.ids.has(id));

  return (
    <>
      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+6.5rem)] z-40 flex justify-center px-4 animate-in fade-in-0 slide-in-from-bottom-4">
        <div className="glass-strong specular pointer-events-auto w-full max-w-md rounded-[1.75rem] p-2.5">
          <div className="flex items-center justify-between px-2 pb-2">
            <p className="text-sm font-semibold">
              <span className="tabular">{count}</span> {count === 1 ? "carta seleccionada" : "cartas seleccionadas"}
            </p>
            <button
              type="button"
              onClick={() => (allVisible ? selection.clear() : selection.setMany(visibleIds))}
              className="inline-flex items-center gap-1 text-xs font-semibold text-scanner"
            >
              <CheckCheck className="size-3.5" /> {allVisible ? "Ninguna" : "Todas"}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <BinderPicker
              items={items}
              excludeBinderId={excludeBinderId}
              onDone={selection.exit}
              trigger={
                <Button variant="hero" className="h-11 w-full" disabled={count === 0}>
                  <FolderPlus /> Añadir a colección
                </Button>
              }
            />
            <Button
              variant="glass"
              className="h-11 w-full text-destructive hover:text-destructive"
              disabled={count === 0}
              onClick={() => setConfirm(true)}
            >
              <Trash2 /> Eliminar
            </Button>
          </div>
        </div>
      </div>

      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent className="w-[calc(100%-2rem)]">
          <AlertDialogHeader>
            <AlertDialogTitle>{deleteTitle}</AlertDialogTitle>
            <AlertDialogDescription>{deleteDescription}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-full">Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              className="rounded-full bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async () => {
                setBusy(true);
                try {
                  await onDelete();
                  selection.exit();
                } finally {
                  setBusy(false);
                }
              }}
            >
              Eliminar {count}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
