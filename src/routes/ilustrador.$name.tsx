import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Brush } from "lucide-react";
import { artistQuery } from "@/lib/app/queries";
import { useCardDetail } from "@/components/app/card-detail";
import { CardArt } from "@/components/app/card-thumb";
import { PageHeader } from "@/components/app/page-header";
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/ilustrador/$name")({
  head: ({ params }) => ({
    meta: [
      { title: `${params.name} · Ilustrador · PokéScan TCG` },
      { name: "description", content: `Cartas Pokémon TCG ilustradas por ${params.name}.` },
      { property: "og:title", content: `${params.name} — Ilustrador Pokémon TCG` },
      { property: "og:description", content: `Explora las cartas ilustradas por ${params.name}.` },
      { property: "og:type", content: "profile" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ArtistPage,
});

function ArtistPage() {
  const { name } = Route.useParams();
  const { data, isLoading } = useQuery(artistQuery(name));
  const { openCard } = useCardDetail();

  return (
    <div>
      <div className="px-5 pt-6">
        <Link to="/" className="glass inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold">
          <ArrowLeft className="size-3.5" /> Inicio
        </Link>
      </div>
      <PageHeader
        eyebrow="Ilustrador"
        title={name}
        action={<span className="glass grid size-11 place-items-center rounded-full"><Brush className="size-5" /></span>}
      />
      <p className="-mt-2 px-5 pb-4 text-sm text-muted-foreground">
        {isLoading ? "Cargando obras…" : `${data?.cards.length ?? 0} cartas en el catálogo`}
      </p>
      <div className="grid grid-cols-3 gap-3 px-5 sm:grid-cols-4">
        {isLoading && Array.from({ length: 9 }).map((_, i) => <Skeleton key={i} className="aspect-[63/88] rounded-xl" />)}
        {data?.cards.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => openCard({ id: c.id, locale: "en" })}
            className="transition-transform active:scale-95 hover:-translate-y-1"
          >
            <CardArt image={c.image} name={c.name} />
            <p className="mt-1 truncate text-xs font-medium">{c.name}</p>
          </button>
        ))}
      </div>
      {data?.error && <p className="px-5 text-sm text-destructive">{data.error}</p>}
    </div>
  );
}
