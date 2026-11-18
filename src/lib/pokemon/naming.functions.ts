import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const inputSchema = z.object({
  kind: z.enum(["binder", "deck"]),
  cards: z
    .array(z.object({ name: z.string().max(80), types: z.array(z.string().max(20)).max(4), setName: z.string().max(80) }))
    .min(1)
    .max(40),
  avoid: z.array(z.string().max(60)).max(12),
});

/** "Nombre recomendado": one creative Spanish name for a binder/deck, distinct from previous suggestions. */
export const suggestNameFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: z.input<typeof inputSchema>) => inputSchema.parse(input))
  .handler(async ({ data }): Promise<{ name: string | null; error: string | null }> => {
    const { geminiJson, parseJsonText, geminiErrorMessage } = await import("@/lib/ai/gemini.server");
    const what = data.kind === "deck" ? "un mazo de Pokémon TCG" : "una carpeta (colección) de cartas Pokémon";
    const list = data.cards.map((c) => `${c.name} (${c.types.join("/") || "sin tipo"}, ${c.setName})`).join("; ");
    try {
      const text = await geminiJson({
        system: `Inventas nombres cortos, creativos y evocadores en español para ${what}. Máximo 4 palabras y 32 caracteres, sin comillas ni emojis. Inspírate en los Pokémon, tipos de energía, regiones o expansiones de las cartas. Nunca repitas ni imites de cerca un nombre de la lista "evitar".`,
        parts: [{ text: `Cartas: ${list}\nEvitar: ${data.avoid.join(" | ") || "(ninguno)"}` }],
        responseSchema: { type: "OBJECT", properties: { nombre: { type: "STRING" } }, required: ["nombre"] },
        temperature: 1.1,
        timeoutMs: 12_000,
        perModelTimeoutMs: 8_000,
      });
      const out = parseJsonText(text, (v) => {
        const r = z.object({ nombre: z.string() }).safeParse(v);
        return r.success ? r.data.nombre : null;
      });
      const name = out.replace(/["“”«»]/g, "").trim().slice(0, 50);
      return { name: name || null, error: null };
    } catch (err) {
      console.error("suggest name failed", err);
      return { name: null, error: geminiErrorMessage(err, "No pudimos sugerir un nombre.") };
    }
  });
