import { describe, expect, it } from "vitest";
import { cooldownMs, orderModels } from "./model-order";

const MODELS = ["gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-2.0-flash"] as const;

describe("Gemini model rotation", () => {
  it("tries Flash-Lite, then Flash, then 2.0 Flash when nothing is busy", () => {
    expect(orderModels(MODELS, 1000, new Map())).toEqual(["gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-2.0-flash"]);
  });

  it("moves a model that just answered 429/503 to the end of the line", () => {
    const busy = new Map([["gemini-3.5-flash-lite", 5000]]);
    expect(orderModels(MODELS, 1000, busy)).toEqual(["gemini-3.5-flash", "gemini-2.0-flash", "gemini-3.5-flash-lite"]);
  });

  it("puts the model back first once its cooldown is over", () => {
    const busy = new Map([["gemini-3.5-flash-lite", 5000]]);
    expect(orderModels(MODELS, 5000, busy)[0]).toBe("gemini-3.5-flash-lite");
  });

  it("uses Retry-After when present (max 60 s) and 15 s otherwise", () => {
    expect(cooldownMs("3")).toBe(3000);
    expect(cooldownMs("600")).toBe(60_000);
    expect(cooldownMs(null)).toBe(15_000);
  });
});
