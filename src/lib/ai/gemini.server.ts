// Direct Google Gemini REST client using the user's own GEMINI_API_KEY.
// Any key format is accepted (classic "AIza…" or service-account "AQ." keys); no prefix checks.
// No thinkingConfig is sent: every model uses its default and simply answers with JSON.

// Preferred stable models first. Google closes some models to newer keys (404 "no longer available
// to new users"); those are remembered per server instance and skipped instantly on later calls,
// so the chain falls through to the next model that answers instead of reporting a false "saturado".
const GEMINI_MODELS = ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-3.5-flash-lite", "gemini-3.5-flash"] as const;
const endpoint = (model: string) => `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
const unavailable = new Set<string>();
/** Each model gets at most this long before we move on, so one slow model never eats the whole budget. */
const PER_MODEL_TIMEOUT_MS = 12_000;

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
  let timedOut = false;
  for (const model of GEMINI_MODELS) {
    if (unavailable.has(model)) continue;
    const remaining = deadline - Date.now();
    if (remaining < 1_500) break;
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
    if (res.ok) break;
    if (res.status === 404) {
      unavailable.add(model);
      console.warn(`Gemini ${model} not available for this key, skipping it from now on`);
      continue;
    }
    if (![429, 500, 503].includes(res.status)) break;
    console.error(`Gemini ${model} busy (${res.status}), trying next model`);
  }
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
