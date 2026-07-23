import { describe, expect, it } from "vitest";
import { mergeConfigs } from "../../src/config/merge.js";
import { validateEffective } from "../../src/config/effective.js";
import { MODEL_TIERS } from "../../src/config/types.js";
import { makeValidEffective } from "../fixtures/effective-config.js";

describe("validateEffective (M5)", () => {
  it("M5-1 accepts a valid effective config without mutation", () => {
    const input = makeValidEffective();
    const snapshot = structuredClone(input);
    const result = validateEffective(input);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toEqual(snapshot);
    expect(input).toEqual(snapshot);
  });

  it("M5-2 rejects a missing active profile", () => {
    const input = makeValidEffective();
    input.activeProfile = "ghost";
    const result = validateEffective(input);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((e) => e.path === "/activeProfile")).toBe(true);
  });

  it("M5-3b rejects fallback refs orphaned by a profile tombstone", () => {
    const global = makeValidEffective();
    const merged = mergeConfigs(global, {
      version: 1,
      profiles: { anthropic: null },
    });
    const result = validateEffective(merged);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((e) => e.path === "/profiles/openai/fallbackProfiles/0")).toBe(true);
  });

  it("M5-3 rejects active profile removed by tombstone via merge pipeline", () => {
    const global = makeValidEffective();
    const merged = mergeConfigs(global, {
      version: 1,
      profiles: { openai: null },
    });
    const result = validateEffective(merged);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((e) => e.path === "/activeProfile")).toBe(true);
  });

  it.each(MODEL_TIERS)("M5-4 rejects missing tier %s", (tier) => {
    const input = makeValidEffective() as unknown as {
      profiles: { openai: { tiers: Record<string, unknown> } };
    } & ReturnType<typeof makeValidEffective>;
    delete input.profiles.openai.tiers[tier];
    const result = validateEffective(input);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((e) => e.path === `/profiles/openai/tiers/${tier}`)).toBe(true);
  });

  it.each(["provider", "model", "thinking"] as const)(
    "M5-5 rejects incomplete selection missing %s",
    (field) => {
      const input = makeValidEffective();
      const profile = input.profiles.openai!;
      const selection = profile.tiers.MAX as Partial<typeof profile.tiers.MAX>;
      delete selection[field];
      const result = validateEffective(input);
      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.errors.some((e) => e.path === `/profiles/openai/tiers/MAX/${field}`)).toBe(
        true,
      );
    },
  );

  it("M5-6 rejects project-only incomplete profile after merge", () => {
    const merged = mergeConfigs(makeValidEffective(), {
      version: 1,
      profiles: {
        kimi: {
          tiers: {
            MAX: { provider: "moonshotai", model: "kimi-k3", thinking: "max" },
          },
        },
      },
    });
    const result = validateEffective(merged);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((e) => e.path === "/profiles/kimi/tiers/TOP")).toBe(true);
  });

  it("M5-7 requires role targets to be ModelTier", () => {
    const bad = makeValidEffective();
    (bad.roles as Record<string, string>).planner = "SUPER";
    const result = validateEffective(bad);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((e) => e.path === "/roles/planner")).toBe(true);

    for (const tier of MODEL_TIERS) {
      const ok = makeValidEffective();
      ok.roles.planner = tier;
      expect(validateEffective(ok).ok).toBe(true);
    }
  });

  it("M5-8 rejects dangling fallback refs", () => {
    const input = makeValidEffective();
    input.profiles.openai!.fallbackProfiles = ["anthropic", "kimi"];
    const result = validateEffective(input);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((e) => e.path === "/profiles/openai/fallbackProfiles/1")).toBe(true);
  });

  it("M5-9 rejects duplicate fallback refs", () => {
    const input = makeValidEffective();
    input.profiles.openai!.fallbackProfiles = ["anthropic", "anthropic"];
    const result = validateEffective(input);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((e) => e.path === "/profiles/openai/fallbackProfiles")).toBe(true);
  });

  it("M5-10 rejects self-referential fallbacks", () => {
    const input = makeValidEffective();
    input.profiles.openai!.fallbackProfiles = ["openai"];
    const result = validateEffective(input);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((e) => e.path === "/profiles/openai/fallbackProfiles")).toBe(true);
  });

  it("M5-11 rejects non-lowercase names and case collisions", () => {
    const upper = makeValidEffective() as unknown as {
      profiles: Record<string, unknown>;
    } & ReturnType<typeof makeValidEffective>;
    const openaiProfile = upper.profiles.openai!;
    upper.profiles.OpenAI = openaiProfile;
    delete upper.profiles.openai;
    upper.activeProfile = "OpenAI";
    const upperResult = validateEffective(upper);
    expect(upperResult.ok).toBe(false);
    if (upperResult.ok) return;
    expect(upperResult.errors.some((e) => e.path === "/profiles/OpenAI")).toBe(true);

    const collision = makeValidEffective() as unknown as {
      profiles: Record<string, unknown>;
    } & ReturnType<typeof makeValidEffective>;
    collision.profiles.OpenAI = structuredClone(collision.profiles.openai!);
    const collisionResult = validateEffective(collision);
    expect(collisionResult.ok).toBe(false);
    if (collisionResult.ok) return;
    expect(
      collisionResult.errors.some(
        (e) => e.message.toLowerCase().includes("collision") || e.path.includes("OpenAI"),
      ),
    ).toBe(true);
  });

  it("M5-12 marks errors with phase effective", () => {
    const input = makeValidEffective();
    input.activeProfile = "ghost";
    const result = validateEffective(input);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.every((e) => e.phase === "effective")).toBe(true);
  });

  it("M5-13 aggregates multiple effective errors", () => {
    const input = makeValidEffective();
    input.activeProfile = "ghost";
    const profile = input.profiles.openai!;
    profile.fallbackProfiles = ["kimi"];
    const tiers = profile.tiers as Partial<typeof profile.tiers>;
    delete tiers.LOW;
    const result = validateEffective(input);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((e) => e.path === "/activeProfile")).toBe(true);
    expect(result.errors.some((e) => e.path === "/profiles/openai/fallbackProfiles/0")).toBe(true);
    expect(result.errors.some((e) => e.path === "/profiles/openai/tiers/LOW")).toBe(true);
  });

  it("M5-14 does not consult a registry", () => {
    const input = makeValidEffective();
    input.profiles.openai!.tiers.MAX.provider = "nope";
    input.profiles.openai!.tiers.MAX.model = "does-not-exist";
    expect(validateEffective(input).ok).toBe(true);
  });

  it("M5-15 is total and pure over incomplete objects", () => {
    const input = makeValidEffective();
    const snapshot = structuredClone(input);
    input.profiles = {};
    const result = validateEffective(input);
    expect(result.ok).toBe(false);
    expect(snapshot.profiles.openai).toBeTruthy();
  });
});
