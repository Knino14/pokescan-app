// Direct Google Gemini REST client using the user's own GEMINI_API_KEY.
// Any key format is accepted (classic "AIza…" or service-account "AQ." keys); no prefix checks.
// No thinkingConfig is sent: every model uses its default and simply answers with JSON.

import { cooldownMs, orderModels } from "./model-order";

// Fast models rotated on the same GEMINI_API_KEY: Flash-Lite answers card photos in about a second, the others
// take over when it is busy. A model that answers 429/503 is put aside for a few seconds (cooldown) so the next
// scans start on a free one; a model that returns 404 is skipped for the life of the server instance.
const GEMINI_MODELS = ["gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-3.8-flash"] as const;
const endpoint = (model: string) => `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
const unavailable = new Set<string>();
const cooldownUntil = new Map<string, number>();
const BUSY = new Set([429, 500, 503]);
/** Each attempt gets at most this long before we move on to the next model. */
const PER_MODEL_TIMEOUT_MS = 6_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class GeminiError extends Error {
  constructor(
    message: string,
    public statusCode: number,
  ) {
    super(message);
  }
}

export interface GeminiJsonRequest {
  system: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  parts: any[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  responseSchema: any;
  temperature?: number;
  /** Total time budget across all model attempts. */
  timeoutMs?: number;
  /** Max time for a single model before falling back to the next one. */
  perModelTimeoutMs?: number;
}

/** Calls Gemini with JSON output and model fallbacks. Returns raw text. */
export async function geminiJson(req: GeminiJsonRequest): Promise<string> {
  const apiKey = process.env["GEMINI_API_KEY"]?.trim();
  if (!apiKey) throw new GeminiError("AI_NOT_CONFIGURED", 503);

  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: req.system }] },
    contents: [{ role: "user", parts: req.parts }],
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: req.responseSchema,
      temperature: req.temperature ?? 0.1,
    },
  });

  const deadline = Date.now() + (req.timeoutMs ?? 30_000);
  let res: Response | null = null;
  let lastBusy: Response | null = null;
  let timedOut = false;
  // Up to two rounds over the models; the second round only happens when every model was busy (429/5xx),
  // after a short jittered pause. Any other error status is final.
  rounds: for (let round = 0; round < 2; round++) {
    let sawBusy = false;
    for (const model of orderModels(GEMINI_MODELS, Date.now(), cooldownUntil)) {
      if (unavailable.has(model)) continue;
      const remaining = deadline - Date.now();
      if (remaining < 1_500) break rounds;
      try {
        res = await fetch(endpoint(model), {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
          body,
          signal: AbortSignal.timeout(Math.min(remaining, req.perModelTimeoutMs ?? PER_MODEL_TIMEOUT_MS)),
        });
      } catch (err) {
        console.error(`Gemini ${model} request failed`, (err as Error)?.name);
        timedOut = true;
        res = null;
        continue;
      }
      if (res.ok) {
        cooldownUntil.delete(model);
        break rounds;
      }
      if (res.status === 404) {
        unavailable.add(model);
        console.warn(`Gemini ${model} not available for this key, skipping it from now on`);
        res = null;
        continue;
      }
      if (!BUSY.has(res.status)) break rounds;
      const status = res.status;
      sawBusy = true;
      lastBusy = res;
      res = null;
      cooldownUntil.set(model, Date.now() + cooldownMs(lastBusy.headers.get("retry-after")));
      console.error(`Gemini ${model} busy (${status}), rotating to the next model`);
    }
    if (!sawBusy || round === 1 || deadline - Date.now() < 2_500) break;
    await sleep(400 + Math.random() * 400);
  }
  res ??= lastBusy;
  if (!res) throw new GeminiError(timedOut ? "GEMINI_TIMEOUT" : "GEMINI_NO_MODEL", timedOut ? 504 : 404);

  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    console.error(`Gemini API error ${res.status}: ${errBody.slice(0, 500)}`);
    throw new GeminiError(`GEMINI_HTTP_${res.status}`, res.status);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const json: any = await res.json();
  const parts: Array<{ text?: string; thought?: boolean }> = json?.candidates?.[0]?.content?.parts ?? [];
  const text = parts
    .filter((p) => !p.thought && typeof p.text === "string")
    .map((p) => p.text)
    .join("");
  if (!text) {
    console.error("Gemini returned no text", json?.promptFeedback ?? json?.candidates?.[0]?.finishReason);
    throw new GeminiError("EMPTY_AI_RESPONSE", 502);
  }
  return text;
}

/** Parses Gemini JSON text (tolerating stray prose around the object) with a zod-like parser. */
export function parseJsonText<T>(text: string, parse: (v: unknown) => T | null): T {
  const attempt = (raw: string) => {
    try {
      return parse(JSON.parse(raw));
    } catch {
      return null;
    }
  };
  const direct = attempt(text);
  if (direct) return direct;
  const match = text.match(/\{[\s\S]*\}/);
  const fallback = match ? attempt(match[0]) : null;
  if (fallback) return fallback;
  throw new GeminiError("INVALID_AI_RESPONSE", 502);
}

/** Spanish user-facing message for a Gemini failure; only real overload responses say "saturado". */
export function geminiErrorMessage(err: unknown, fallback: string): string {
  const status = (err as { statusCode?: number })?.statusCode;
  const code = (err as Error)?.message;
  if (code === "AI_NOT_CONFIGURED") return "Falta configurar la clave de Gemini (GEMINI_API_KEY).";
  if (code === "GEMINI_TIMEOUT") return "Gemini tardó demasiado en responder. Inténtalo de nuevo.";
  if (code === "GEMINI_NO_MODEL" || status === 404) return "Ningún modelo de Gemini está disponible para tu clave en este momento.";
  if (status === 429) return "Demasiadas solicitudes seguidas o se agotó la cuota de Gemini. Espera unos segundos e inténtalo de nuevo.";
  if (status === 401 || status === 403) return "La clave de Gemini no es válida o no tiene permiso para usar el modelo.";
  if (status === 500 || status === 503) return "Gemini está saturado en este momento. Inténtalo de nuevo en unos segundos.";
  return fallback;
}
