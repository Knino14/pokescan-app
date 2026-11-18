// Offline "Nombre recomendado" generator (guests, or when the AI is unavailable).
import { regionOfDex } from "./filters";
import type { CardSummary } from "./types";

const TYPE_THEME: Record<string, string[]> = {
  Fire: ["Llamarada", "Brasas Eternas", "Corazón Volcánico"],
  Water: ["Marea Alta", "Oleaje Profundo", "Abismo Azul"],
  Grass: ["Bosque Esmeralda", "Raíces Salvajes", "Jardín Secreto"],
  Lightning: ["Tormenta Eléctrica", "Rayo Veloz", "Voltaje Máximo"],
  Psychic: ["Mente Maestra", "Visión Astral", "Eco Psíquico"],
  Fighting: ["Puño de Roca", "Dojo Invicto", "Fuerza Bruta"],
  Darkness: ["Sombra Lunar", "Noche Eterna", "Eclipse Siniestro"],
  Metal: ["Acero Forjado", "Coraza Plateada", "Engranaje Real"],
  Dragon: ["Furia Dragón", "Escamas Antiguas", "Rugido Celeste"],
  Colorless: ["Viento Libre", "Plumas al Cielo", "Ruta Abierta"],
  Fairy: ["Polvo de Hada", "Encanto Rosa", "Brillo Lunar"],
};

const BINDER_WORDS = ["Colección", "Archivo", "Álbum", "Tesoros"];
const DECK_WORDS = ["Mazo", "Estrategia", "Ofensiva", "Escuadrón"];

const baseName = (name: string) => name.replace(/\s+(ex|EX|GX|V|VMAX|VSTAR|V-UNION|BREAK)$/, "").trim();

function mostCommon(values: (string | null | undefined)[]): string | null {
  const counts = new Map<string, number>();
  values.forEach((v) => v && counts.set(v, (counts.get(v) ?? 0) + 1));
  let best: string | null = null;
  let n = 0;
  counts.forEach((c, v) => {
    if (c > n) {
      n = c;
      best = v;
    }
  });
  return best;
}

/** Distinct Spanish name ideas for the selected cards; skips anything in `avoid` (previous suggestions). */
export function localCollectionName(
  cards: Pick<CardSummary, "name" | "types" | "dexId" | "category">[],
  kind: "binder" | "deck",
  avoid: string[] = [],
): string {
  const type = mostCommon(cards.flatMap((c) => c.types)) ?? "Colorless";
  const region = mostCommon(cards.map((c) => regionOfDex(c.dexId)));
  const star = baseName(cards.find((c) => c.category !== "Trainer" && c.category !== "Energy")?.name ?? cards[0]?.name ?? "Pokémon");
  const themes = TYPE_THEME[type] ?? TYPE_THEME["Colorless"]!;
  const words = kind === "deck" ? DECK_WORDS : BINDER_WORDS;
  const ideas = [
    `${themes[0]} de ${star}`,
    region ? `${words[0]} ${region}` : `${words[0]} ${themes[1]}`,
    `${star} y compañía`,
    `${themes[1]}`,
    region ? `Leyendas de ${region}` : `${words[1]} ${star}`,
    `${words[2]} ${themes[2]}`,
    `${themes[2]}: ${star}`,
    `${words[3]} de ${star}`,
  ];
  const seen = new Set(avoid.map((a) => a.toLowerCase()));
  const fresh = ideas.filter((i) => !seen.has(i.toLowerCase()));
  return (fresh[0] ?? `${ideas[avoid.length % ideas.length]} ${avoid.length + 1}`).slice(0, 50);
}
