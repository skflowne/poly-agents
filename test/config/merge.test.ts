import { describe, expect, it } from "vitest";
import { mergeConfigs } from "../../src/config/merge.js";
import type { GlobalConfig, Profile, ProjectConfig } from "../../src/config/types.js";
import { makeValidGlobal } from "../fixtures/global-config.js";

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object") {
    for (const child of Object.values(value)) {
      deepFreeze(child);
    }
    Object.freeze(value);
  }
  return value;
}

function asProfile(value: unknown): Profile {
  return value as Profile;
}

describe("mergeConfigs (M4)", () => {
  it("M4-1 returns a deep clone when project is omitted", () => {
    const global = makeValidGlobal();
    const merged = mergeConfigs(global);
    expect(merged).toEqual(global);
    expect(merged).not.toBe(global);
    expect(merged.profiles).not.toBe(global.profiles);
    merged.activeProfile = "changed";
    expect(global.activeProfile).toBe("openai");
  });

  it("M4-2 replaces top-level scalars from project", () => {
    const global = makeValidGlobal();
    const project: ProjectConfig = {
      version: 1,
      activeProfile: "anthropic",
      fallbackMode: "auto",
      headlessFallbackMode: "require-confirmation",
    };
    const merged = mergeConfigs(global, project);
    expect(merged.activeProfile).toBe("anthropic");
    expect(merged.fallbackMode).toBe("auto");
    expect(merged.headlessFallbackMode).toBe("require-confirmation");
    expect(merged.profiles).toEqual(global.profiles);
  });

  it("M4-3 recursively merges profiles and keeps partial project-only profiles", () => {
    const global = makeValidGlobal();
    const project: ProjectConfig = {
      version: 1,
      profiles: {
        kimi: {
          tiers: {
            MAX: { provider: "moonshot", model: "kimi-k2", thinking: "high" },
          },
        },
      },
    };
    const merged = mergeConfigs(global, project);
    expect(merged.profiles.openai).toEqual(global.profiles.openai);
    expect(merged.profiles.anthropic).toEqual(global.profiles.anthropic);
    expect(merged.profiles.kimi).toEqual(project.profiles?.kimi);
  });

  it("M4-4 partially overrides nested tier scalars without wiping siblings", () => {
    const global = makeValidGlobal();
    const project: ProjectConfig = {
      version: 1,
      profiles: {
        openai: {
          tiers: {
            MID: { thinking: "high" },
          },
        },
      },
    };
    const merged = mergeConfigs(global, project);
    const openai = asProfile(merged.profiles.openai);
    expect(openai.tiers.MID.thinking).toBe("high");
    expect(openai.tiers.MID.provider).toBe(global.profiles.openai!.tiers.MID.provider);
    expect(openai.tiers.MID.model).toBe(global.profiles.openai!.tiers.MID.model);
    expect(openai.tiers.MAX).toEqual(global.profiles.openai!.tiers.MAX);
    expect(openai.fallbackProfiles).toEqual(global.profiles.openai!.fallbackProfiles);
  });

  it("M4-5 replaces only the overridden selection field", () => {
    const global = makeValidGlobal();
    const project: ProjectConfig = {
      version: 1,
      profiles: {
        openai: {
          tiers: {
            MAX: { model: "gpt-x" },
          },
        },
      },
    };
    const merged = mergeConfigs(global, project);
    expect(asProfile(merged.profiles.openai).tiers.MAX).toEqual({
      provider: global.profiles.openai!.tiers.MAX.provider,
      model: "gpt-x",
      thinking: global.profiles.openai!.tiers.MAX.thinking,
    });
  });

  it("M4-6 replaces arrays and never concatenates fallbackProfiles", () => {
    const global = makeValidGlobal();
    const replaced = mergeConfigs(global, {
      version: 1,
      profiles: { openai: { fallbackProfiles: ["anthropic"] } },
    });
    expect(asProfile(replaced.profiles.openai).fallbackProfiles).toEqual(["anthropic"]);

    const emptied = mergeConfigs(global, {
      version: 1,
      profiles: { openai: { fallbackProfiles: [] } },
    });
    expect(asProfile(emptied.profiles.openai).fallbackProfiles).toEqual([]);
  });

  it("M4-7 null tombstone removes an inherited profile", () => {
    const global = makeValidGlobal();
    const merged = mergeConfigs(global, {
      version: 1,
      profiles: { anthropic: null },
    });
    expect("anthropic" in merged.profiles).toBe(false);
    expect(merged.profiles.openai).toEqual(global.profiles.openai);
  });

  it("M4-8 null tombstone removes an inherited role", () => {
    const global = makeValidGlobal();
    const merged = mergeConfigs(global, {
      version: 1,
      roles: { reviewer: null },
    });
    expect(merged.roles).toEqual({ planner: "MAX" });
  });

  it("M4-9 adds roles via recursive merge", () => {
    const global = makeValidGlobal();
    const merged = mergeConfigs(global, {
      version: 1,
      roles: { coder: "MID" },
    });
    expect(merged.roles).toEqual({
      planner: "MAX",
      reviewer: "TOP",
      coder: "MID",
    });
  });

  it("M4-10 tombstone of a non-inherited key is a no-op", () => {
    const global = makeValidGlobal();
    const merged = mergeConfigs(global, {
      version: 1,
      profiles: { ghost: null },
      roles: { missing: null },
    });
    expect("ghost" in merged.profiles).toBe(false);
    expect("missing" in merged.roles).toBe(false);
    expect(Object.values(merged.profiles).every((v) => v !== null)).toBe(true);
    expect(Object.values(merged.roles).every((v) => v !== null)).toBe(true);
  });

  it("M4-11 applies a combined golden merge", () => {
    const global = makeValidGlobal();
    const project: ProjectConfig = {
      version: 1,
      activeProfile: "kimi",
      profiles: {
        kimi: {
          fallbackProfiles: ["openai"],
          tiers: {
            MAX: { provider: "moonshotai", model: "kimi-k3", thinking: "max" },
            TOP: { provider: "moonshotai", model: "kimi-k3", thinking: "high" },
            MID: { provider: "moonshotai", model: "kimi-k2.7-code", thinking: "high" },
            LOW: { provider: "moonshotai", model: "kimi-k2.5", thinking: "medium" },
          },
        },
        openai: {
          fallbackProfiles: ["kimi"],
          tiers: { MID: { thinking: "high" } },
        },
        anthropic: null,
      },
      roles: { reviewer: null, coder: "LOW" },
    };
    const merged = mergeConfigs(global, project);
    expect(merged).toEqual({
      version: 1,
      activeProfile: "kimi",
      fallbackMode: "ask",
      headlessFallbackMode: "off",
      profiles: {
        openai: {
          fallbackProfiles: ["kimi"],
          tiers: {
            ...global.profiles.openai!.tiers,
            MID: {
              ...global.profiles.openai!.tiers.MID,
              thinking: "high",
            },
          },
        },
        kimi: project.profiles!.kimi,
      },
      roles: {
        planner: "MAX",
        coder: "LOW",
      },
    });
  });

  it("M4-12 does not mutate frozen inputs or share mutable structure", () => {
    const global = deepFreeze(makeValidGlobal());
    const project = deepFreeze({
      version: 1 as const,
      profiles: { openai: { tiers: { LOW: { model: "mut" } } } },
    } satisfies ProjectConfig);
    const snapshot = structuredClone(global) as GlobalConfig;
    const merged = mergeConfigs(global, project);
    expect(global).toEqual(snapshot);
    asProfile(merged.profiles.openai).tiers.LOW.model = "z";
    expect(global.profiles.openai!.tiers.LOW.model).toBe(snapshot.profiles.openai!.tiers.LOW.model);
  });

  it("M4-13 performs no effective validation", () => {
    const global = makeValidGlobal();
    const project = {
      version: 1 as const,
      activeProfile: "ghost",
      fallbackMode: "nope",
      profiles: {
        openai: { fallbackProfiles: ["openai", "does-not-exist"] },
      },
    };
    const merged = mergeConfigs(global, project as unknown as ProjectConfig);
    expect(merged.activeProfile).toBe("ghost");
    expect(merged.fallbackMode).toBe("nope");
    expect(asProfile(merged.profiles.openai).fallbackProfiles).toEqual([
      "openai",
      "does-not-exist",
    ]);
  });

  it("M4-14 never leaves null profile/role values after merge", () => {
    const merged = mergeConfigs(makeValidGlobal(), {
      version: 1,
      profiles: { anthropic: null },
      roles: { reviewer: null },
    });
    expect(Object.values(merged.profiles).every((v) => v !== null)).toBe(true);
    expect(Object.values(merged.roles).every((v) => v !== null)).toBe(true);
  });

  it("M4-15 keeps global version when project omits it", () => {
    const global = makeValidGlobal();
    const omitted = mergeConfigs(global, {
      version: 1,
      activeProfile: "anthropic",
    });
    expect(omitted.version).toBe(1);
  });
});
