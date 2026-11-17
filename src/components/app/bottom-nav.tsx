import { Link, useRouterState } from "@tanstack/react-router";
import { History, Home, Library, Settings } from "lucide-react";
import { cn } from "@/lib/utils";
import { Pokeball } from "./pokeball";

const tabs = [
  { to: "/", label: "Inicio", icon: Home },
  { to: "/historial", label: "Historial", icon: History },
  { to: "/escaner", label: "Escáner", icon: null },
  { to: "/colecciones", label: "Colecciones", icon: Library },
  { to: "/ajustes", label: "Ajustes", icon: Settings },
] as const;

export function BottomNav() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const isActive = (to: string) => (to === "/" ? pathname === "/" : pathname.startsWith(to) || (to === "/colecciones" && pathname.startsWith("/coleccion/")));

  return (
    <nav className="pb-safe pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4">
      <div className="glass-strong specular pointer-events-auto flex w-full max-w-md items-center justify-between rounded-[2rem] px-2 py-2">
        {tabs.map((tab) => {
          const active = isActive(tab.to);
          if (!tab.icon) {
            return (
              <Link key={tab.to} to={tab.to} aria-label={tab.label} className="-mt-8 flex flex-col items-center gap-1">
                <span
                  className={cn(
                    "glass-strong grid size-16 place-items-center rounded-full transition-transform active:scale-95",
                    active ? "energy-glow" : "",
                  )}
                >
                  <Pokeball className={cn("size-10 transition-transform duration-700", active && "rotate-[360deg]")} />
                </span>
                <span className={cn("text-[10px] font-semibold", active ? "text-foreground" : "text-muted-foreground")}>{tab.label}</span>
              </Link>
            );
          }
          const Icon = tab.icon;
          return (
            <Link
              key={tab.to}
              to={tab.to}
              className={cn(
                "flex min-w-14 flex-col items-center gap-1 rounded-2xl px-2 py-1.5 transition-colors",
                active ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="size-5" />
              <span className="text-[10px] font-semibold">{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
