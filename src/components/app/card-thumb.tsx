import { useState } from "react";
import { cn } from "@/lib/utils";
import { cardImage } from "@/lib/pokemon/labels";
import { LangBadge, RaritySymbol, StampIcon, typeVar } from "./badges";
import type { CardSummary, LangCode } from "@/lib/pokemon/types";
import { useMoney } from "@/lib/app/money";
import { Pokeball } from "./pokeball";

/**
 * Card artwork. When there is no image, or the image fails to load, a Liquid Glass card silhouette with the
 * card's name, number and a Poké Ball is shown instead — never another card's art.
 */
export function CardArt({
  image,
  name,
  number,
  className,
  quality = "low",
}: {
  image: string | null;
  name: string;
  /** Shown on the silhouette, e.g. "B/128". */
  number?: string | undefined;
  className?: string;
  quality?: "low" | "high";
}) {
  const src = cardImage(image, quality);
  const [failed, setFailed] = useState<string | null>(null);
  const ok = src && failed !== src;
  return (
    <div className={cn("@container relative aspect-[63/88] overflow-hidden rounded-[4.5%/3.3%] bg-muted", className)}>
      {ok ? (
        <img src={src} alt={name} loading="lazy" onError={() => setFailed(src)} className="h-full w-full object-cover" draggable={false} />
      ) : (
        <CardSilhouette name={name} number={number} />
      )}
    </div>
  );
}

/** Placeholder card face: glass panel, inner frame, Poké Ball emblem, name and number. */
export function CardSilhouette({ name, number, className }: { name: string; number?: string | undefined; className?: string }) {
  return (
    <div className={cn("card-silhouette absolute inset-0 flex flex-col items-center justify-between p-[7%] text-center", className)} role="img" aria-label={`${name}${number ? ` · ${number}` : ""} (sin imagen)`}>
      <span aria-hidden className="pointer-events-none absolute inset-[4%] rounded-[4%/3%] border border-foreground/15" />
      <span className="line-clamp-2 w-full text-[clamp(8px,9cqw,13px)] font-bold leading-tight text-foreground/85">{name}</span>
      <Pokeball className="size-[42%] opacity-70 drop-shadow-sm" />
      <span className="tabular text-[clamp(7px,7cqw,11px)] font-semibold tracking-wider text-muted-foreground">{number ?? ""}</span>
    </div>
  );
}

export function CardThumb({
  card,
  language,
  onClick,
  className,
  showPrice = true,
  quantity = 1,
}: {
  card: CardSummary;
  language?: LangCode;
  onClick?: () => void;
  className?: string;
  showPrice?: boolean;
  /** Copies owned; shown as an "x2" badge when more than one. */
  quantity?: number;
}) {
  const { fmtCard } = useMoney();
  return (
    <button
      type="button"
      onClick={onClick}
      style={typeVar(card.types[0])}
      className={cn(
        "group relative block w-full text-left transition-transform duration-300 active:scale-[0.97] hover:-translate-y-1",
        className,
      )}
    >
      <div className="relative rounded-2xl p-1.5 glass specular transition-shadow group-hover:energy-glow">
        <CardArt image={card.image} name={card.name} number={`${card.number}${card.setTotal ? `/${card.setTotal}` : ""}`} />
        {language && <LangBadge lang={language} className="absolute left-3 top-3" />}
        {quantity > 1 && (
          <span className="tabular absolute bottom-3 left-3 rounded-full bg-scanner px-2 py-0.5 text-[11px] font-bold text-background" aria-label={`${quantity} copias`}>
            x{quantity}
          </span>
        )}
        {showPrice && (
          <span className="glass-strong tabular absolute bottom-3 right-3 rounded-full px-2.5 py-1 text-[11px] font-bold text-foreground">
            {fmtCard(card)}
          </span>
        )}
      </div>
      <div className="mt-2 px-1">
        <p className="truncate text-sm font-semibold">{card.name}</p>
        <p className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
          <RaritySymbol rarity={card.rarity} name={card.name} className="text-[11px]" />
          {card.stamp && <StampIcon stamp={card.stamp} />}
          <span className="truncate">
            {card.setName} · {card.number}
            {card.setTotal ? `/${card.setTotal}` : ""}
          </span>
        </p>
      </div>
    </button>
  );
}
