import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { STAMP_INFO, type StampFilter, type StampKind } from "@/lib/pokemon/stamps";

/** "Sellos / Ediciones especiales" filter pill shared by Historial, colecciones and the search results. */
export function StampFilterSelect({
  value,
  onChange,
  kinds,
  className,
}: {
  value: StampFilter;
  onChange: (v: StampFilter) => void;
  /** Stamp kinds to offer (usually the ones present in the list). */
  kinds: StampKind[];
  className?: string;
}) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as StampFilter)}>
      <SelectTrigger
        aria-label="Sellos / Ediciones especiales"
        className={cn("glass h-9 w-auto min-w-28 shrink-0 gap-2 rounded-full border-0 px-4 text-xs font-semibold", className)}
      >
        <SelectValue placeholder="Sellos" />
      </SelectTrigger>
      <SelectContent className="glass-strong rounded-2xl border-0">
        <SelectItem value="all">Sellos / Ediciones: todas</SelectItem>
        <SelectItem value="any">Cualquier sello</SelectItem>
        {kinds.map((k) => (
          <SelectItem key={k} value={k}>
            {STAMP_INFO[k].label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
