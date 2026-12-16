import { describe, expect, it } from "vitest";
import { parsePyJson } from "./pyjson";

describe("parsePyJson", () => {
  it("reads NaN and Infinity as those numbers, as the original page's script does", () => {
    const v = parsePyJson<{ std_dev: number; max: number; min: number; n: number[] }>('{"std_dev": NaN, "max": Infinity, "min": -Infinity, "n": [1, NaN]}');
    expect(v.std_dev).toBeNaN();
    expect(v.max).toBe(Infinity);
    expect(v.min).toBe(-Infinity);
    expect(v.n[0]).toBe(1);
    expect(v.n[1]).toBeNaN();
  });
  it("leaves the words alone inside strings, escaped quotes included", () => {
    expect(parsePyJson('{"note": "NaN \\"Infinity\\" -Infinity", "x": 1.5}')).toEqual({ note: 'NaN "Infinity" -Infinity', x: 1.5 });
  });
  it("still rejects what is not JSON", () => {
    expect(() => parsePyJson("{bad")).toThrow();
  });
});
