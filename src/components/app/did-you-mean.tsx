import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import { speciesNamesQuery } from "@/lib/app/species";
import { suggestQuery } from "@/lib/pokemon/fuzzy";
import { cn } from "@/lib/utils";

/** "¿Quisiste decir: Pikachu?" pill, rendered only when a search returned nothing and a close species name exists. */
export function DidYouMean({ text, onPick, className }: { text: string; onPick: (fixed: string) => void; className?: string }) {
  const names = useQuery(speciesNamesQuery());
  const fix = useMemo(() => (names.data ? suggestQuery(text, names.data) : null), [names.data, text]);
  if (!fix) return null;
  return (
    <button
      type="button"
      onClick={() => onPick(fix)}
      className={cn(
        "glass-strong inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm transition-transform duration-300 ease-spring active:scale-95",
        className,
      )}
    >
      <Sparkles className="size-4 text-gold" />
      <span>
        ¿Quisiste decir: <span className="font-bold">{fix}</span>?
      </span>
    </button>
  );
}
