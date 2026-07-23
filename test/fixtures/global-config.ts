import type { GlobalConfig, ThinkingLevel } from "../../src/config/types.js";

function completeTiers(
  provider: string,
  models: { MAX: string; TOP: string; MID: string; LOW: string },
  thinking: ThinkingLevel = "medium",
): GlobalConfig["profiles"][string]["tiers"] {
  return {
    MAX: { provider, model: models.MAX, thinking: "high" },
    TOP: { provider, model: models.TOP, thinking },
    MID: { provider, model: models.MID, thinking },
    LOW: { provider, model: models.LOW, thinking },
  };
}

/** Factory so mutation cannot bleed across tests. */
export function makeValidGlobal(): GlobalConfig {
  return structuredClone({
    version: 1,
    activeProfile: "openai",
    fallbackMode: "ask",
    headlessFallbackMode: "off",
    profiles: {
      openai: {
        fallbackProfiles: ["anthropic", "kimi"],
        tiers: completeTiers("openai-codex", {
          MAX: "gpt-5.6-sol",
          TOP: "gpt-5.6-sol",
          MID: "gpt-5.6-terra",
          LOW: "gpt-5.6-luna",
        }),
      },
      anthropic: {
        fallbackProfiles: [],
        tiers: completeTiers("anthropic", {
          MAX: "claude-fable-5",
          TOP: "claude-opus-4-8",
          MID: "claude-sonnet-5",
          LOW: "claude-sonnet-5",
        }),
      },
    },
    roles: {
      planner: "MAX",
      reviewer: "TOP",
    },
  });
}
