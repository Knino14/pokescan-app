import { Link, useRouterState } from "@tanstack/react-router";
import { History, Home, Library, Settings } from "lucide-react";
import { cn } from "@/lib/utils";
import { tapHaptic } from "@/lib/app/haptics";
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
    <nav aria-label="Navegación principal" className="pb-safe pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-6">
      <div className="glass-strong specular pointer-events-auto flex w-full max-w-[22rem] items-center justify-between rounded-full p-1">
        {tabs.map((tab) => {
          const active = isActive(tab.to);
          if (!tab.icon) {
            return (
              <Link
                key={tab.to}
                to={tab.to}
                aria-label={tab.label}
                aria-current={active ? "page" : undefined}
                onClick={() => tapHaptic()}
                className="-my-3 flex flex-1 justify-center"
              >
                <span
                  className={cn(
                    "glass-strong grid size-[3.25rem] place-items-center rounded-full transition-transform duration-500 ease-spring active:scale-90",
                    active ? "energy-glow scale-105" : "",
                  )}
                >
                  <Pokeball className={cn("size-8 transition-transform duration-700 ease-spring", active && "rotate-[360deg]")} />
                </span>
              </Link>
            );
          }
          const Icon = tab.icon;
          return (
            <Link
              key={tab.to}
              to={tab.to}
              aria-current={active ? "page" : undefined}
              onClick={() => tapHaptic()}
              className={cn(
                "relative flex flex-1 flex-col items-center gap-0.5 rounded-full py-1.5 transition-colors duration-200 active:scale-95",
                active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "absolute inset-0 rounded-full bg-secondary transition-[transform,opacity] duration-500 ease-spring",
                  active ? "scale-100 opacity-100" : "scale-50 opacity-0",
                )}
              />
              <Icon className={cn("relative size-[1.15rem] transition-transform duration-500 ease-spring", active && "-translate-y-px scale-110")} strokeWidth={active ? 2.4 : 2} />
              <span className="relative text-[10px] font-medium leading-none tracking-tight">{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
