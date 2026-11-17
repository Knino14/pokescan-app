import type { ReactNode } from "react";

export function PageHeader({ eyebrow, title, action }: { eyebrow?: string; title: ReactNode; action?: ReactNode }) {
  return (
    <header className="pt-safe flex items-end justify-between gap-4 px-5 pb-4 pt-6">
      <div className="min-w-0">
        {eyebrow && <p className="text-xs font-semibold uppercase tracking-[0.2em] text-scanner">{eyebrow}</p>}
        <h1 className="mt-1 truncate text-3xl font-bold">{title}</h1>
      </div>
      {action}
    </header>
  );
}

export function SectionTitle({ title, hint }: { title: string; hint?: ReactNode }) {
  return (
    <div className="mb-3 flex items-baseline justify-between px-5">
      <h2 className="text-lg font-bold">{title}</h2>
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </div>
  );
}
