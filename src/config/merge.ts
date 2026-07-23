import type { GlobalConfig, ProjectConfig } from "./types.js";

/** Raw post-merge object: GlobalConfig-shaped but not yet effectively validated. */
export type RawEffectiveConfig = {
  version: GlobalConfig["version"];
  activeProfile: string;
  fallbackMode: string;
  headlessFallbackMode: string;
  profiles: Record<string, unknown>;
  roles: Record<string, unknown>;
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function mergeValue(base: unknown, overlay: unknown): unknown {
  if (overlay === undefined) {
    return structuredClone(base);
  }
  if (Array.isArray(overlay)) {
    return structuredClone(overlay);
  }
  if (isPlainObject(base) && isPlainObject(overlay)) {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(base)) {
      result[key] = structuredClone(value);
    }
    for (const [key, value] of Object.entries(overlay)) {
      if (value === null) {
        delete result[key];
        continue;
      }
      if (key in result) {
        result[key] = mergeValue(result[key], value);
      } else {
        result[key] = structuredClone(value);
      }
    }
    return result;
  }
  return structuredClone(overlay);
}

/**
 * Layered merge of a complete global config with an optional sparse project override.
 * Applies tombstones and array replacement; does not perform effective validation.
 *
 * Precondition: `global` and `project` must already be M2-structurally valid
 * (`parseGlobalConfig` / `parseProjectConfig`). Tombstone `null` deletion is applied
 * at every object depth; only profiles/roles values are permitted to be null by M2.
 */
export function mergeConfigs(
  global: GlobalConfig,
  project?: ProjectConfig | null,
): RawEffectiveConfig {
  if (project == null) {
    return structuredClone(global) as unknown as RawEffectiveConfig;
  }

  const base = structuredClone(global) as unknown as Record<string, unknown>;
  const overlay = structuredClone(project) as unknown as Record<string, unknown>;

  // version is required on project docs but merge still treats omitted scalars as keep-global.
  const merged = mergeValue(base, overlay) as Record<string, unknown>;
  return merged as unknown as RawEffectiveConfig;
}
