// Pure helper for geminiJson's model rotation (kept separate so it can be unit-tested).

/**
 * Order to try models in: ones that are not cooling down after a 429/503 keep their configured order
 * (fastest first); models still cooling down go last, the one that recovers soonest first.
 */
export function orderModels<T extends string>(models: readonly T[], now: number, cooldownUntil: ReadonlyMap<string, number>): T[] {
  const ready = models.filter((m) => (cooldownUntil.get(m) ?? 0) <= now);
  const cooling = models
    .filter((m) => (cooldownUntil.get(m) ?? 0) > now)
    .sort((a, b) => (cooldownUntil.get(a) ?? 0) - (cooldownUntil.get(b) ?? 0));
  return [...ready, ...cooling];
}

/** How long a busy model is put aside: Retry-After when Google sends one (capped at 60 s), otherwise 15 s. */
export function cooldownMs(retryAfter: string | null): number {
  const secs = retryAfter ? Number(retryAfter) : NaN;
  if (Number.isFinite(secs) && secs > 0) return Math.min(secs, 60) * 1000;
  return 15_000;
}
