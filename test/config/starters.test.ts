import { describe, expect, it } from "vitest";
import {
  STARTER_IDS,
  STARTER_PROFILES,
  buildGlobalConfigFromStarters,
  getStarterProfile,
} from "../../src/config/starters.js";
import { parseGlobalConfig } from "../../src/config/parse.js";
import { validateEffective } from "../../src/config/effective.js";
import { mergeConfigs } from "../../src/config/merge.js";

describe("starter templates (M6)", () => {
  it("exposes exactly the three starters", () => {
    expect([...STARTER_IDS]).toEqual(["openai", "anthropic", "kimi"]);
    expect(Object.keys(STARTER_PROFILES).sort()).toEqual(["anthropic", "kimi", "openai"]);
  });

  it("matches OpenAI starter values exactly", () => {
    expect(getStarterProfile("openai").tiers).toEqual({
      MAX: { provider: "openai-codex", model: "gpt-5.6-sol", thinking: "high" },
      TOP: { provider: "openai-codex", model: "gpt-5.6-sol", thinking: "medium" },
      MID: { provider: "openai-codex", model: "gpt-5.6-terra", thinking: "medium" },
      LOW: { provider: "openai-codex", model: "gpt-5.6-luna", thinking: "medium" },
    });
  });

  it("matches Anthropic starter values exactly", () => {
    expect(getStarterProfile("anthropic").tiers).toEqual({
      MAX: { provider: "anthropic", model: "claude-fable-5", thinking: "medium" },
      TOP: { provider: "anthropic", model: "claude-opus-4-8", thinking: "high" },
      MID: { provider: "anthropic", model: "claude-sonnet-5", thinking: "high" },
      LOW: { provider: "anthropic", model: "claude-sonnet-5", thinking: "low" },
    });
  });

  it("matches Moonshot-only Kimi starter values exactly", () => {
    expect(getStarterProfile("kimi").tiers).toEqual({
      MAX: { provider: "moonshotai", model: "kimi-k3", thinking: "max" },
      TOP: { provider: "moonshotai", model: "kimi-k3", thinking: "high" },
      MID: { provider: "moonshotai", model: "kimi-k2.7-code", thinking: "high" },
      LOW: { provider: "moonshotai", model: "kimi-k2.5", thinking: "medium" },
    });
  });

  it("copies starters into a parseable/effective global config", () => {
    const config = buildGlobalConfigFromStarters({ selected: ["anthropic"] });
    expect(Object.keys(config.profiles)).toEqual(["anthropic"]);
    expect(config.activeProfile).toBe("anthropic");
    const parsed = parseGlobalConfig(config);
    expect(parsed.ok).toBe(true);
    const effective = validateEffective(config);
    expect(effective.ok).toBe(true);
  });

  it("does not reintroduce deleted starters through merge", () => {
    const config = buildGlobalConfigFromStarters({ selected: ["openai", "anthropic", "kimi"] });
    delete config.profiles.kimi;
    config.profiles.openai!.fallbackProfiles = ["anthropic"];
    config.profiles.anthropic!.fallbackProfiles = ["openai"];
    const merged = mergeConfigs(config, { version: 1 });
    expect("kimi" in merged.profiles).toBe(false);
    // Starters are not a merge layer: merging again without selecting kimi keeps it gone.
    expect(validateEffective(merged).ok).toBe(true);
  });

  it("all three starters produce an effective config out of the box", () => {
    const config = buildGlobalConfigFromStarters({ selected: ["openai", "anthropic", "kimi"] });
    expect(validateEffective(config).ok).toBe(true);
    expect(JSON.stringify(config)).not.toMatch(/apiKey|authorization|credentials|"token"/i);
  });

  it("returns independent clones from getStarterProfile", () => {
    const a = getStarterProfile("openai");
    const b = getStarterProfile("openai");
    a.tiers.MAX.model = "mutated";
    expect(b.tiers.MAX.model).toBe("gpt-5.6-sol");
    expect(STARTER_PROFILES.openai.tiers.MAX.model).toBe("gpt-5.6-sol");
  });
});
