import { describe, it, expect } from "vitest";

describe("built package entry", () => {
  it("imports without throwing and yields a module namespace", async () => {
    const mod = await import("../dist/index.js");
    expect(mod).toBeTypeOf("object");
  });
});
