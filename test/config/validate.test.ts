import { describe, it, expect } from "vitest";
import {
  FALLBACK_MODES,
  HEADLESS_FALLBACK_MODES,
  MODEL_TIERS,
  THINKING_LEVELS,
  parseGlobalConfig,
} from "../../src/config/parse.js";
import type { GlobalConfig, ModelSelection, Profile } from "../../src/config/types.js";
import { makeValidGlobal } from "../fixtures/global-config.js";

function expectErrorPath(
  result: { ok: false; errors: { path: string; message: string }[] },
  path: string,
) {
  expect(result.ok).toBe(false);
  expect(
    result.errors.some((e) => e.path === path),
    `expected error path ${path}, got ${JSON.stringify(result.errors)}`,
  ).toBe(true);
}

function openaiProfile(input: GlobalConfig): Profile {
  const profile = input.profiles.openai;
  if (!profile) throw new Error("expected openai profile fixture");
  return profile;
}

describe("parseGlobalConfig (M2 structural)", () => {
  it("R1 accepts a valid document without mutating or coercing", () => {
    const input = makeValidGlobal();
    const snapshot = structuredClone(input);
    const result = parseGlobalConfig(input);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toEqual(snapshot);
    expect(input).toEqual(snapshot);
    expect(result.warnings).toEqual([]);
  });

  it("R2 rejects missing/wrong version and schemaVersion alias", () => {
    const missing = makeValidGlobal() as unknown as Record<string, unknown>;
    delete missing.version;
    expectErrorPath(
      parseGlobalConfig(missing) as { ok: false; errors: { path: string; message: string }[] },
      "/version",
    );

    const wrong = makeValidGlobal();
    (wrong as { version: unknown }).version = 2;
    expectErrorPath(
      parseGlobalConfig(wrong) as { ok: false; errors: { path: string; message: string }[] },
      "/version",
    );

    const aliased = makeValidGlobal() as unknown as Record<string, unknown>;
    delete aliased.version;
    aliased.schemaVersion = 1;
    const aliasedResult = parseGlobalConfig(aliased);
    expect(aliasedResult.ok).toBe(false);
    if (aliasedResult.ok) return;
    expect(aliasedResult.errors.some((e) => e.path === "/version")).toBe(true);
    expect(aliasedResult.errors.some((e) => e.path === "/schemaVersion")).toBe(true);
  });

  it.each(MODEL_TIERS)("R3 rejects missing tier %s", (tier) => {
    const input = makeValidGlobal();
    const tiers = openaiProfile(input).tiers as Partial<Profile["tiers"]>;
    delete tiers[tier];
    expectErrorPath(
      parseGlobalConfig(input) as { ok: false; errors: { path: string; message: string }[] },
      `/profiles/openai/tiers/${tier}`,
    );
  });

  it("R3 rejects unknown tier keys", () => {
    const input = makeValidGlobal();
    (openaiProfile(input).tiers as Record<string, ModelSelection>).SUPER = {
      provider: "x",
      model: "y",
      thinking: "high",
    };
    expectErrorPath(
      parseGlobalConfig(input) as { ok: false; errors: { path: string; message: string }[] },
      "/profiles/openai/tiers/SUPER",
    );
  });

  it.each(["provider", "model", "thinking"] as const)(
    "R4 rejects incomplete ModelSelection missing %s",
    (field) => {
      const input = makeValidGlobal();
      const selection = openaiProfile(input).tiers.MAX as Partial<ModelSelection>;
      delete selection[field];
      expectErrorPath(
        parseGlobalConfig(input) as { ok: false; errors: { path: string; message: string }[] },
        `/profiles/openai/tiers/MAX/${field}`,
      );
    },
  );

  it("R5 accepts all ThinkingLevel values and rejects unknowns", () => {
    for (const thinking of THINKING_LEVELS) {
      const input = makeValidGlobal();
      openaiProfile(input).tiers.MAX.thinking = thinking;
      const result = parseGlobalConfig(input);
      expect(result.ok, `thinking ${thinking}`).toBe(true);
    }
    const bad = makeValidGlobal();
    (openaiProfile(bad).tiers.MAX as { thinking: string }).thinking = "ultra";
    expectErrorPath(
      parseGlobalConfig(bad) as { ok: false; errors: { path: string; message: string }[] },
      "/profiles/openai/tiers/MAX/thinking",
    );
  });

  it("R6 validates fallbackProfiles shape but not reference integrity", () => {
    const nonArray = makeValidGlobal();
    (openaiProfile(nonArray) as { fallbackProfiles: unknown }).fallbackProfiles = "anthropic";
    expectErrorPath(
      parseGlobalConfig(nonArray) as { ok: false; errors: { path: string; message: string }[] },
      "/profiles/openai/fallbackProfiles",
    );

    const badElem = makeValidGlobal();
    (openaiProfile(badElem) as { fallbackProfiles: unknown }).fallbackProfiles = [1];
    expectErrorPath(
      parseGlobalConfig(badElem) as { ok: false; errors: { path: string; message: string }[] },
      "/profiles/openai/fallbackProfiles/0",
    );

    const selfAndMissing = makeValidGlobal();
    openaiProfile(selfAndMissing).fallbackProfiles = ["openai", "kimi"];
    const ok = parseGlobalConfig(selfAndMissing);
    expect(ok.ok).toBe(true);
  });

  it("R7 requires lowercase role keys and ModelTier values", () => {
    const badKey = makeValidGlobal();
    const roles = { ...badKey.roles } as Record<string, string>;
    delete roles.planner;
    roles.Planner = "MAX";
    badKey.roles = roles as GlobalConfig["roles"];
    expectErrorPath(
      parseGlobalConfig(badKey) as { ok: false; errors: { path: string; message: string }[] },
      "/roles/Planner",
    );

    const profileAsRole = makeValidGlobal();
    (profileAsRole.roles as Record<string, string>).planner = "openai";
    expectErrorPath(
      parseGlobalConfig(profileAsRole) as {
        ok: false;
        errors: { path: string; message: string }[];
      },
      "/roles/planner",
    );

    const lowercaseTier = makeValidGlobal();
    (lowercaseTier.roles as Record<string, string>).planner = "max";
    expectErrorPath(
      parseGlobalConfig(lowercaseTier) as {
        ok: false;
        errors: { path: string; message: string }[];
      },
      "/roles/planner",
    );

    for (const tier of MODEL_TIERS) {
      const input = makeValidGlobal();
      input.roles.planner = tier;
      expect(parseGlobalConfig(input).ok).toBe(true);
    }
  });

  it("R8 validates fallback modes and applies documented defaults with warnings", () => {
    for (const mode of FALLBACK_MODES) {
      const input = makeValidGlobal();
      input.fallbackMode = mode;
      expect(parseGlobalConfig(input).ok).toBe(true);
    }
    for (const mode of HEADLESS_FALLBACK_MODES) {
      const input = makeValidGlobal();
      input.headlessFallbackMode = mode;
      expect(parseGlobalConfig(input).ok).toBe(true);
    }

    const bad = makeValidGlobal();
    (bad as { fallbackMode: string }).fallbackMode = "nope";
    expectErrorPath(
      parseGlobalConfig(bad) as { ok: false; errors: { path: string; message: string }[] },
      "/fallbackMode",
    );

    const badHeadless = makeValidGlobal();
    (badHeadless as { headlessFallbackMode: string }).headlessFallbackMode = "nope";
    expectErrorPath(
      parseGlobalConfig(badHeadless) as {
        ok: false;
        errors: { path: string; message: string }[];
      },
      "/headlessFallbackMode",
    );

    const omitted = makeValidGlobal() as unknown as Record<string, unknown>;
    delete omitted.fallbackMode;
    delete omitted.headlessFallbackMode;
    const result = parseGlobalConfig(omitted);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.fallbackMode).toBe("ask");
    expect(result.value.headlessFallbackMode).toBe("off");
    expect(result.warnings.length).toBeGreaterThan(0);
    expect(result.warnings.every((w) => "path" in w && "message" in w)).toBe(true);
  });

  it("R9 does not consult a model registry", () => {
    const input = makeValidGlobal();
    openaiProfile(input).tiers.MAX.provider = "nope";
    openaiProfile(input).tiers.MAX.model = "does-not-exist";
    expect(parseGlobalConfig(input).ok).toBe(true);
  });

  it("R10 does not require activeProfile to exist in profiles", () => {
    const input = makeValidGlobal();
    input.activeProfile = "ghost";
    expect(parseGlobalConfig(input).ok).toBe(true);
  });

  it("R11 rejects unknown and credential-like keys", () => {
    const root = makeValidGlobal() as unknown as Record<string, unknown>;
    root.apiKey = "secret";
    root.foo = 1;
    const rootResult = parseGlobalConfig(root);
    expect(rootResult.ok).toBe(false);
    if (rootResult.ok) return;
    expect(rootResult.errors.some((e) => e.path === "/apiKey")).toBe(true);
    expect(rootResult.errors.some((e) => e.path === "/foo")).toBe(true);

    const nested = makeValidGlobal();
    (openaiProfile(nested).tiers.MAX as unknown as Record<string, unknown>).token = "x";
    expectErrorPath(
      parseGlobalConfig(nested) as { ok: false; errors: { path: string; message: string }[] },
      "/profiles/openai/tiers/MAX/token",
    );
  });

  it("R12 is total over malformed roots", () => {
    for (const input of [null, [], "str", 42, undefined]) {
      const result = parseGlobalConfig(input);
      expect(result.ok).toBe(false);
      if (result.ok) continue;
      expect(result.errors.some((e) => e.path === "/" || e.path === "")).toBe(true);
    }

    const withFn = { ...makeValidGlobal(), fn: () => {} };
    const nonCloneable = parseGlobalConfig(withFn);
    expect(nonCloneable.ok).toBe(false);
    if (nonCloneable.ok) return;
    expect(nonCloneable.errors.some((e) => e.path === "/" || e.path === "")).toBe(true);
  });

  it("R13 surfaces structural failures as errors, not warnings", () => {
    const input = makeValidGlobal();
    const tiers = openaiProfile(input).tiers as Partial<Profile["tiers"]>;
    delete tiers.LOW;
    const result = parseGlobalConfig(input);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors.every((e) => e.message.length > 0)).toBe(true);
    expect(result.errors.some((e) => e.path === "/profiles/openai/tiers/LOW")).toBe(true);
  });

  it("R14 emits full JSON-pointer paths for nested failures", () => {
    const input = makeValidGlobal();
    const selection = openaiProfile(input).tiers.MAX as Partial<ModelSelection>;
    delete selection.model;
    const result = parseGlobalConfig(input);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((e) => e.path === "/profiles/openai/tiers/MAX/model")).toBe(true);
    expect(result.errors.every((e) => e.path === "" || e.path.startsWith("/"))).toBe(true);
  });
});
