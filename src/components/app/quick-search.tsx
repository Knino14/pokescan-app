import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Search, X } from "lucide-react";
import { quickSearchQuery } from "@/lib/app/queries";
import { useCardDetail } from "./card-detail";
import { CardArt } from "./card-thumb";

/** Apple-style search field on Inicio: any card by name or collector number, straight from TCGdex. */
export function QuickSearch() {
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const { openCard } = useCardDetail();

  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 320);
    return () => clearTimeout(t);
  }, [text]);

  const enabled = q.length >= 2 || /\d/.test(q);
  const search = useQuery({ ...quickSearchQuery(q), enabled });
  const hits = search.data?.hits ?? [];
  const showPanel = enabled && text.trim().length > 0;

  return (
    <div className="px-5">
      <div role="search" className="glass flex h-11 items-center gap-2 rounded-full px-4 transition-shadow focus-within:ring-2 focus-within:ring-ring/60">
        <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <input
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Buscar carta por nombre o número"
          aria-label="Buscar carta por nombre o número"
          enterKeyHint="search"
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
        />
        {search.isFetching && enabled ? (
          <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" aria-hidden />
        ) : (
          text && (
            <button type="button" onClick={() => setText("")} aria-label="Borrar búsqueda" className="grid size-6 place-items-center rounded-full bg-muted text-muted-foreground">
              <X className="size-3.5" />
            </button>
          )
        )}
      </div>

      {showPanel && (
        <div className="glass specular mt-3 rounded-3xl p-3" aria-live="polite">
          {search.isLoading ? (
            <p className="px-1 py-2 text-sm text-muted-foreground">Buscando…</p>
          ) : search.data?.error ? (
            <p className="px-1 py-2 text-sm text-muted-foreground">{search.data.error}</p>
          ) : hits.length === 0 ? (
            <p className="px-1 py-2 text-sm text-muted-foreground">Sin resultados. Prueba con el nombre en inglés o “199/165”.</p>
          ) : (
            <>
              <p className="mb-2 px-1 text-xs text-muted-foreground">
                {hits.length === 24 ? "Más de 24" : hits.length} {hits.length === 1 ? "resultado" : "resultados"}
              </p>
              <div className="no-scrollbar flex snap-x gap-3 overflow-x-auto pb-1">
                {hits.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => openCard({ id: h.id, locale: "en" })}
                    className="w-24 shrink-0 snap-start text-left transition-transform active:scale-95"
                  >
                    <CardArt image={h.image} name={h.name} />
                    <p className="mt-1.5 truncate text-xs font-semibold">{h.name}</p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {h.setId.toUpperCase()} · #{h.number}
                    </p>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
