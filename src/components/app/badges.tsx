import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import { LANGUAGES, TYPE_LABELS, rarityLabel, typeToken } from "@/lib/pokemon/labels";
import type { LangCode } from "@/lib/pokemon/types";

export function typeVar(type: string | null | undefined): CSSProperties {
  return { ["--glow" as string]: `var(--type-${typeToken(type)})` };
}

export function TypeBadge({ type, className }: { type: string; className?: string }) {
  return (
    <span
      style={typeVar(type)}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold",
        "bg-[color-mix(in_oklab,var(--glow)_22%,transparent)] text-foreground ring-1 ring-[color-mix(in_oklab,var(--glow)_45%,transparent)]",
        className,
      )}
    >
      <span className="size-2 rounded-full bg-[var(--glow)] shadow-[0_0_8px_var(--glow)]" />
      {TYPE_LABELS[type] ?? type}
    </span>
  );
}

export function LangBadge({ lang, long = false, className }: { lang: LangCode; long?: boolean; className?: string }) {
  return (
    <span
      className={cn(
        "glass-strong inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wider text-foreground",
        className,
      )}
      title={LANGUAGES[lang]}
    >
      {long ? `${lang} · ${LANGUAGES[lang]}` : lang}
    </span>
  );
}

export function RarityBadge({ rarity, className }: { rarity: string | null; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold text-gold", className)}>
      ✦ {rarityLabel(rarity)}
    </span>
  );
}
