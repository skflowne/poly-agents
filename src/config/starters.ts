import type { GlobalConfig, Profile } from "./types.js";

export type StarterId = "openai" | "anthropic" | "kimi";

export const STARTER_IDS = ["openai", "anthropic", "kimi"] as const;

const openaiProfile: Profile = {
  fallbackProfiles: [],
  tiers: {
    MAX: { provider: "openai-codex", model: "gpt-5.6-sol", thinking: "high" },
    TOP: { provider: "openai-codex", model: "gpt-5.6-sol", thinking: "medium" },
    MID: { provider: "openai-codex", model: "gpt-5.6-terra", thinking: "medium" },
    LOW: { provider: "openai-codex", model: "gpt-5.6-luna", thinking: "medium" },
  },
};

const anthropicProfile: Profile = {
  fallbackProfiles: [],
  tiers: {
    MAX: { provider: "anthropic", model: "claude-fable-5", thinking: "medium" },
    TOP: { provider: "anthropic", model: "claude-opus-4-8", thinking: "high" },
    MID: { provider: "anthropic", model: "claude-sonnet-5", thinking: "high" },
    LOW: { provider: "anthropic", model: "claude-sonnet-5", thinking: "low" },
  },
};

const kimiProfile: Profile = {
  fallbackProfiles: [],
  tiers: {
    MAX: { provider: "moonshotai", model: "kimi-k3", thinking: "max" },
    TOP: { provider: "moonshotai", model: "kimi-k3", thinking: "high" },
    MID: { provider: "moonshotai", model: "kimi-k2.7-code", thinking: "high" },
    LOW: { provider: "moonshotai", model: "kimi-k2.5", thinking: "medium" },
  },
};

/** Exact copyable starter profiles. Not a merge layer. */
export const STARTER_PROFILES: Readonly<Record<StarterId, Profile>> = {
  openai: openaiProfile,
  anthropic: anthropicProfile,
  kimi: kimiProfile,
};

/** Recommended fallback order among starters the user actually selects. */
export const STARTER_FALLBACK_ORDERS: Readonly<Record<StarterId, StarterId[]>> = {
  openai: ["anthropic", "kimi"],
  anthropic: ["openai", "kimi"],
  kimi: ["openai", "anthropic"],
};

export function getStarterProfile(id: StarterId): Profile {
  return structuredClone(STARTER_PROFILES[id]);
}

export interface BuildStartersOptions {
  /** Starter ids to copy, in selection order. First becomes activeProfile. */
  selected: StarterId[];
  /** Optional explicit fallback order limited to selected profiles. */
  fallbackOrder?: StarterId[];
}

/**
 * Build a complete GlobalConfig by copying selected starters.
 * Deleted starters never reappear unless explicitly selected again.
 */
export function buildGlobalConfigFromStarters(options: BuildStartersOptions): GlobalConfig {
  if (options.selected.length === 0) {
    throw new Error("at least one starter must be selected");
  }
  const selected = [...options.selected];
  const unique = new Set(selected);
  if (unique.size !== selected.length) {
    throw new Error("selected starters must be unique");
  }

  const profiles: GlobalConfig["profiles"] = {};
  for (const id of selected) {
    profiles[id] = getStarterProfile(id);
  }

  const order =
    options.fallbackOrder?.filter((id) => unique.has(id)) ??
    (STARTER_FALLBACK_ORDERS[selected[0]!].filter((id) => unique.has(id)) as StarterId[]);

  for (const id of selected) {
    profiles[id]!.fallbackProfiles = order.filter((other) => other !== id);
  }

  return {
    version: 1,
    activeProfile: selected[0]!,
    fallbackMode: "ask",
    headlessFallbackMode: "off",
    profiles,
    roles: {},
  };
}
