import { cn } from "@/lib/utils";

export function Pokeball({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={cn("size-6", className)} aria-hidden="true">
      <defs>
        <linearGradient id="pb-top" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--primary)" stopOpacity="1" />
          <stop offset="1" stopColor="var(--primary)" stopOpacity="0.75" />
        </linearGradient>
      </defs>
      <path d="M4 24a20 20 0 0 1 40 0H31a7 7 0 0 0-14 0Z" fill="url(#pb-top)" />
      <path d="M4 24a20 20 0 0 0 40 0H31a7 7 0 0 1-14 0Z" fill="var(--foreground)" fillOpacity="0.92" />
      <circle cx="24" cy="24" r="20" fill="none" stroke="var(--background)" strokeOpacity="0.6" strokeWidth="2.5" />
      <path d="M4 24h13M31 24h13" stroke="var(--background)" strokeOpacity="0.7" strokeWidth="2.5" />
      <circle cx="24" cy="24" r="5.5" fill="var(--background)" stroke="var(--scanner)" strokeWidth="2" />
    </svg>
  );
}
