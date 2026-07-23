import type { GlobalConfig } from "../../src/config/types.js";

/** Complete consistent global suitable for effective validation (no dangling fallbacks). */
export function makeValidEffective(): GlobalConfig {
  return structuredClone({
    version: 1 as const,
    activeProfile: "openai",
    fallbackMode: "ask" as const,
    headlessFallbackMode: "off" as const,
    profiles: {
      openai: {
        fallbackProfiles: ["anthropic"],
        tiers: {
          MAX: { provider: "openai-codex", model: "gpt-5.6-sol", thinking: "high" as const },
          TOP: { provider: "openai-codex", model: "gpt-5.6-sol", thinking: "medium" as const },
          MID: { provider: "openai-codex", model: "gpt-5.6-terra", thinking: "medium" as const },
          LOW: { provider: "openai-codex", model: "gpt-5.6-luna", thinking: "medium" as const },
        },
      },
      anthropic: {
        fallbackProfiles: [],
        tiers: {
          MAX: { provider: "anthropic", model: "claude-fable-5", thinking: "medium" as const },
          TOP: { provider: "anthropic", model: "claude-opus-4-8", thinking: "high" as const },
          MID: { provider: "anthropic", model: "claude-sonnet-5", thinking: "high" as const },
          LOW: { provider: "anthropic", model: "claude-sonnet-5", thinking: "low" as const },
        },
      },
    },
    roles: {
      planner: "MAX" as const,
      reviewer: "TOP" as const,
    },
  });
}
