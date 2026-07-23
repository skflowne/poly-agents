import { describe, it, expect } from "vitest";
import { parseProjectConfig } from "../../src/config/parse.js";
import {
  makeProjectWithProfileTombstone,
  makeProjectWithRoleTombstone,
  makeValidSparseProject,
} from "../fixtures/project-config.js";

describe("parseProjectConfig (M2 structural)", () => {
  it("P1 accepts sparse partial profiles without requiring four tiers", () => {
    const result = parseProjectConfig(makeValidSparseProject());
    expect(result.ok).toBe(true);
  });

  it("P2 accepts null tombstones at profile and role slots", () => {
    expect(parseProjectConfig(makeProjectWithProfileTombstone()).ok).toBe(true);
    expect(parseProjectConfig(makeProjectWithRoleTombstone()).ok).toBe(true);
  });

  it("P3 still validates version", () => {
    const missing = makeValidSparseProject() as Record<string, unknown>;
    delete missing.version;
    const result = parseProjectConfig(missing);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((e) => e.path === "/version")).toBe(true);
  });

  it("P4 validates role values/keys when present", () => {
    const badValue = {
      version: 1,
      roles: { planner: "openai" },
    };
    const valueResult = parseProjectConfig(badValue);
    expect(valueResult.ok).toBe(false);
    if (valueResult.ok) return;
    expect(valueResult.errors.some((e) => e.path === "/roles/planner")).toBe(true);

    const badKey = {
      version: 1,
      roles: { Planner: "MAX" },
    };
    const keyResult = parseProjectConfig(badKey);
    expect(keyResult.ok).toBe(false);
    if (keyResult.ok) return;
    expect(keyResult.errors.some((e) => e.path === "/roles/Planner")).toBe(true);
  });

  it("P5 rejects credential-like unknown keys", () => {
    const input = { ...makeValidSparseProject(), apiKey: "secret" };
    const result = parseProjectConfig(input);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((e) => e.path === "/apiKey")).toBe(true);
  });
});
