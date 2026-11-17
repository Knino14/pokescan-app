import { cn } from "@/lib/utils";
import type { SetSummary } from "@/lib/pokemon/types";

/** Set logo, or a typographic emblem when TCGdex has no logo yet (e.g. 30th Celebration). */
export function SetLogo({ set, className }: { set: Pick<SetSummary, "id" | "name" | "logo" | "featured">; className?: string }) {
  if (set.logo) return <img src={set.logo} alt={set.name} loading="lazy" className={cn("max-h-16 max-w-full object-contain drop-shadow-lg", className)} />;
  const anniversary = /^30th/.test(set.id);
  if (anniversary) {
    return (
      <div className={cn("flex items-center gap-2", className)} aria-label={set.name}>
        <span className="bg-gradient-to-b from-gold via-gold to-primary bg-clip-text font-display text-5xl font-extrabold leading-none text-transparent drop-shadow">30</span>
        <span className="text-left font-display text-[11px] font-bold uppercase leading-tight tracking-[0.18em] text-gold">
          Aniver-
          <br />
          sario
        </span>
      </div>
    );
  }
  return <span className={cn("text-center font-display text-lg font-bold leading-tight", className)}>{set.name}</span>;
}
