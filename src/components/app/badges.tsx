import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import { LANGUAGES, TYPE_LABELS, rarityLabel, rarityMark, typeToken } from "@/lib/pokemon/labels";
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

/** The printed rarity symbol (●, ◆, ★, silver ☆☆, gold ★/★★/★★★). */
export function RaritySymbol({ rarity, name, className }: { rarity: string | null | undefined; name?: string | undefined; className?: string }) {
  const mark = rarityMark(rarity, name);
  if (!mark) return null;
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block shrink-0 leading-none tracking-[-0.12em]",
        mark.tone === "gold" ? "rarity-gold" : mark.tone === "silver" ? "rarity-silver" : "text-foreground",
        mark.glyph === "●" || mark.glyph === "◆" ? "text-[0.8em]" : "",
        className,
      )}
    >
      {mark.glyph}
    </span>
  );
}

export function RarityBadge({ rarity, name, className }: { rarity: string | null; name?: string | undefined; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold text-foreground", className)}>
      <RaritySymbol rarity={rarity} name={name} className="text-[13px]" />
      {rarityLabel(rarity)}
    </span>
  );
}
