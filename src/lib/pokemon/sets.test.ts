import { describe, expect, it } from "vitest";
import { chunk, formatSetNumber, sortByLocalId } from "./sets";

describe("set checklist", () => {
  it("sorts cards by printed number, secret rares after, lettered cards last", () => {
    const ids = ["G", "010", "129", "2", "TG01", "001", "R"].map((localId) => ({ localId }));
    expect(sortByLocalId(ids).map((c) => c.localId)).toEqual(["001", "2", "010", "129", "G", "R", "TG01"]);
  });

  it("formats numbers as 001/XXX using the official count", () => {
    expect(formatSetNumber("1", 128)).toBe("001/128");
    expect(formatSetNumber("161", 128)).toBe("161/128");
    expect(formatSetNumber("G", 128)).toBe("G");
  });

  it("splits a checklist into detail batches of 20", () => {
    expect(chunk(Array.from({ length: 161 }, (_, i) => i), 20).map((c) => c.length)).toEqual([20, 20, 20, 20, 20, 20, 20, 20, 1]);
  });
});
