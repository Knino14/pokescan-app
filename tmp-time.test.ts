import { readFileSync } from "node:fs";
import { test } from "vitest";
import { detectCard, matchCard } from "@/lib/pokemon/scan.server";
import { buildComparison } from "@/lib/pokemon/prices.server";
test("timing", async () => {
  for (const f of ["g", "c"]) {
    const img = "data:image/jpeg;base64," + readFileSync(`/tmp/scan/${f}.jpg`).toString("base64");
    const t0 = Date.now();
    const d = await detectCard(img);
    const t1 = Date.now();
    const { card, language } = await matchCard(d);
    const t2 = Date.now();
    const comp = card ? await buildComparison(card) : null;
    const t3 = Date.now();
    console.log(f, d.name_en, d.number, language, card?.id, `detect ${t1 - t0}ms match ${t2 - t1}ms prices ${t3 - t2}ms`, JSON.stringify(comp?.rows.map((r) => [r.lang, r.amount])));
  }
}, 120000);
