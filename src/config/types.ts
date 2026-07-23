import type { ThinkingLevel as PiThinkingLevel } from "@earendil-works/pi-agent-core";

/** Schema version literal for model-tiers.json documents. */
export const SCHEMA_VERSION = 1 as const;

export const MODEL_TIERS = ["MAX", "TOP", "MID", "LOW"] as const;
export type ModelTier = (typeof MODEL_TIERS)[number];

export const THINKING_LEVELS = ["off", "minimal", "low", "medium", "high", "xhigh", "max"] as const;
export type ThinkingLevel = (typeof THINKING_LEVELS)[number];

/** Compile-time drift guard against Pi's ThinkingLevel. */
type _AssertThinkingLevel = ThinkingLevel extends PiThinkingLevel
  ? PiThinkingLevel extends ThinkingLevel
    ? true
    : never
  : never;
const _thinkingLevelOk: _AssertThinkingLevel = true;
void _thinkingLevelOk;

export const FALLBACK_MODES = ["ask", "auto", "off"] as const;
export type FallbackMode = (typeof FALLBACK_MODES)[number];

export const HEADLESS_FALLBACK_MODES = ["auto", "off", "require-confirmation"] as const;
export type HeadlessFallbackMode = (typeof HEADLESS_FALLBACK_MODES)[number];

export interface ModelSelection {
  provider: string;
  model: string;
  thinking: ThinkingLevel;
}

export interface Profile {
  fallbackProfiles: string[];
  tiers: Record<ModelTier, ModelSelection>;
}

export interface GlobalConfig {
  version: typeof SCHEMA_VERSION;
  activeProfile: string;
  fallbackMode: FallbackMode;
  headlessFallbackMode: HeadlessFallbackMode;
  profiles: Record<string, Profile>;
  roles: Record<string, ModelTier>;
}

/** Sparse project override: deep-partial with null tombstones for profiles/roles. */
export type ProjectModelSelection = Partial<ModelSelection>;

export interface ProjectProfileOverride {
  fallbackProfiles?: string[];
  tiers?: Partial<Record<ModelTier, ProjectModelSelection>>;
}

export interface ProjectConfig {
  version: typeof SCHEMA_VERSION;
  activeProfile?: string;
  fallbackMode?: FallbackMode;
  headlessFallbackMode?: HeadlessFallbackMode;
  profiles?: Record<string, ProjectProfileOverride | null>;
  roles?: Record<string, ModelTier | null>;
}

/** Structural validation failure with a JSON-pointer path. */
export interface ConfigError {
  path: string;
  message: string;
  phase?: "structural";
}

/** Recoverable warning channel (distinct from ConfigError). */
export interface ConfigWarning {
  path: string;
  message: string;
}

export type ParseSuccess<T> = {
  ok: true;
  value: T;
  warnings: ConfigWarning[];
};

export type ParseFailure = {
  ok: false;
  errors: ConfigError[];
  warnings: ConfigWarning[];
};

export type ParseResult<T> = ParseSuccess<T> | ParseFailure;
