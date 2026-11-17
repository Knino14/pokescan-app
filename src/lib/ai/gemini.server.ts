// Direct Google Gemini REST client using the user's own GEMINI_API_KEY.
// Any key format is accepted (classic "AIza…" or service-account "AQ." keys); no prefix checks.

// gemini-2.5-flash is closed to new Google accounts (404). Try these in order;
// later models are fallbacks for when one is overloaded (500/503), missing (404) or slow.
const GEMINI_MODELS = ["gemini-3.5-flash", "gemini-3.8-flash", "gemini-3.7-flash"] as const;
const endpoint = (model: string) => `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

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
  /** Thinking token budget; 0 disables thinking for instant answers. Omit to use the model default. */
  thinkingBudget?: number;
  timeoutMs?: number;
}

/** Calls Gemini with JSON output, model fallbacks and a retry without thinkingConfig if a model rejects it. Returns raw text. */
export async function geminiJson(req: GeminiJsonRequest): Promise<string> {
  const apiKey = process.env["GEMINI_API_KEY"]?.trim();
  if (!apiKey) throw new GeminiError("AI_NOT_CONFIGURED", 503);

  const buildBody = (withThinking: boolean) =>
    JSON.stringify({
      systemInstruction: { parts: [{ text: req.system }] },
      contents: [{ role: "user", parts: req.parts }],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: req.responseSchema,
        temperature: req.temperature ?? 0.1,
        ...(withThinking && req.thinkingBudget != null ? { thinkingConfig: { thinkingBudget: req.thinkingBudget } } : {}),
      },
    });

  const post = (model: string, withThinking: boolean) =>
    fetch(endpoint(model), {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: buildBody(withThinking),
      signal: AbortSignal.timeout(req.timeoutMs ?? 30_000),
    });

  let res: Response | null = null;
  for (const model of GEMINI_MODELS) {
    try {
      res = await post(model, true);
      // Graceful fallback: some models reject a thinking budget of 0 — retry once without it.
      if (res.status === 400 && req.thinkingBudget != null) {
        const errText = await res.clone().text().catch(() => "");
        if (/thinking/i.test(errText)) {
          console.warn(`Gemini ${model} rejected thinkingConfig, retrying without it`);
          res = await post(model, false);
        }
      }
    } catch (err) {
      console.error(`Gemini ${model} request failed`, (err as Error)?.name);
      res = null;
      continue;
    }
    if (res.ok || ![404, 500, 503].includes(res.status)) break;
    console.error(`Gemini ${model} unavailable (${res.status}), trying next model`);
  }
  if (!res) throw new GeminiError("GEMINI_TIMEOUT", 503);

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

/** Spanish user-facing message for a Gemini failure. */
export function geminiErrorMessage(err: unknown, fallback: string): string {
  const status = (err as { statusCode?: number })?.statusCode;
  if (status === 429) return "Demasiadas solicitudes seguidas o se agotó la cuota de Gemini. Espera unos segundos e inténtalo de nuevo.";
  if (status === 503 && (err as Error).message === "AI_NOT_CONFIGURED") return "Falta configurar la clave de Gemini (GEMINI_API_KEY).";
  if (status === 401 || status === 403) return "La clave de Gemini no es válida o no tiene permiso para usar el modelo.";
  if (status === 500 || status === 503) return "Gemini está saturado en este momento. Inténtalo de nuevo en unos segundos.";
  return fallback;
}
