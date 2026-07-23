import type { RawEffectiveConfig } from "./merge.js";
import {
  FALLBACK_MODES,
  HEADLESS_FALLBACK_MODES,
  MODEL_TIERS,
  SCHEMA_VERSION,
  THINKING_LEVELS,
  type GlobalConfig,
  type ModelSelection,
  type Profile,
} from "./types.js";

export type EffectiveConfig = GlobalConfig;

export type EffectiveError = {
  path: string;
  message: string;
  phase: "effective";
};

export type EffectiveSuccess = {
  ok: true;
  value: EffectiveConfig;
};

export type EffectiveFailure = {
  ok: false;
  errors: EffectiveError[];
};

export type EffectiveResult = EffectiveSuccess | EffectiveFailure;

const NAME_PATTERN = /^[a-z][a-z0-9-]*$/;
const MODEL_TIER_SET = new Set<string>(MODEL_TIERS);
const THINKING_SET = new Set<string>(THINKING_LEVELS);
const FALLBACK_SET = new Set<string>(FALLBACK_MODES);
const HEADLESS_SET = new Set<string>(HEADLESS_FALLBACK_MODES);

function err(path: string, message: string): EffectiveError {
  return { path, message, phase: "effective" };
}

function dedupeEffective(errors: EffectiveError[]): EffectiveError[] {
  const seen = new Set<string>();
  const out: EffectiveError[] = [];
  for (const error of errors) {
    const key = `${error.path}::${error.message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(error);
  }
  return out;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validateSelection(
  selection: unknown,
  path: string,
  errors: EffectiveError[],
): selection is ModelSelection {
  if (!isPlainObject(selection)) {
    errors.push(err(path, "must be a model selection object"));
    return false;
  }
  let ok = true;
  for (const field of ["provider", "model", "thinking"] as const) {
    if (!(field in selection)) {
      errors.push(err(`${path}/${field}`, `must have required property ${field}`));
      ok = false;
      continue;
    }
    const value = selection[field];
    if (typeof value !== "string" || value.length === 0) {
      errors.push(err(`${path}/${field}`, "must be a non-empty string"));
      ok = false;
    } else if (field === "thinking" && !THINKING_SET.has(value)) {
      errors.push(err(`${path}/${field}`, `must be a valid thinking level`));
      ok = false;
    }
  }
  return ok;
}

function validateProfile(
  name: string,
  profile: unknown,
  profileNames: Set<string>,
  errors: EffectiveError[],
): profile is Profile {
  const base = `/profiles/${name}`;
  if (!isPlainObject(profile)) {
    errors.push(err(base, "must be a profile object"));
    return false;
  }

  let ok = true;
  if (!Array.isArray(profile.fallbackProfiles)) {
    errors.push(err(`${base}/fallbackProfiles`, "must be an array of profile names"));
    ok = false;
  } else {
    const seen = new Set<string>();
    profile.fallbackProfiles.forEach((ref, index) => {
      const refPath = `${base}/fallbackProfiles/${index}`;
      if (typeof ref !== "string") {
        errors.push(err(refPath, "must be a string profile name"));
        ok = false;
        return;
      }
      if (ref === name) {
        errors.push(err(`${base}/fallbackProfiles`, "fallbackProfiles must not self-reference"));
        ok = false;
      }
      if (seen.has(ref)) {
        errors.push(err(`${base}/fallbackProfiles`, `duplicate fallback reference "${ref}"`));
        ok = false;
      }
      seen.add(ref);
      if (!profileNames.has(ref)) {
        errors.push(err(refPath, `fallback profile "${ref}" does not exist`));
        ok = false;
      }
    });
  }

  if (!isPlainObject(profile.tiers)) {
    errors.push(err(`${base}/tiers`, "must be an object with MAX/TOP/MID/LOW"));
    return false;
  }

  for (const tier of MODEL_TIERS) {
    if (!(tier in profile.tiers)) {
      errors.push(err(`${base}/tiers/${tier}`, `must have required property ${tier}`));
      ok = false;
      continue;
    }
    if (!validateSelection(profile.tiers[tier], `${base}/tiers/${tier}`, errors)) {
      ok = false;
    }
  }

  for (const key of Object.keys(profile.tiers)) {
    if (!MODEL_TIER_SET.has(key)) {
      errors.push(err(`${base}/tiers/${key}`, `unknown tier "${key}"`));
      ok = false;
    }
  }

  return ok;
}

/**
 * Validate a post-merge effective config.
 * Requires M2-structurally-valid inputs fed through mergeConfigs.
 */
export function validateEffective(raw: RawEffectiveConfig | GlobalConfig): EffectiveResult {
  const errors: EffectiveError[] = [];
  const input = raw as Record<string, unknown>;

  if (input.version !== SCHEMA_VERSION) {
    errors.push(err("/version", `must equal ${SCHEMA_VERSION}`));
  }
  if (typeof input.activeProfile !== "string" || input.activeProfile.length === 0) {
    errors.push(err("/activeProfile", "must be a non-empty profile name"));
  }
  if (typeof input.fallbackMode !== "string" || !FALLBACK_SET.has(input.fallbackMode)) {
    errors.push(err("/fallbackMode", "must be one of ask|auto|off"));
  }
  if (
    typeof input.headlessFallbackMode !== "string" ||
    !HEADLESS_SET.has(input.headlessFallbackMode)
  ) {
    errors.push(err("/headlessFallbackMode", "must be one of auto|off|require-confirmation"));
  }

  if (!isPlainObject(input.profiles)) {
    errors.push(err("/profiles", "must be an object"));
    return { ok: false, errors };
  }
  if (!isPlainObject(input.roles)) {
    errors.push(err("/roles", "must be an object"));
    return { ok: false, errors };
  }

  const profileNames = Object.keys(input.profiles);
  const normalizedProfiles = new Map<string, string[]>();
  for (const name of profileNames) {
    if (!NAME_PATTERN.test(name)) {
      errors.push(err(`/profiles/${name}`, "name must be lowercase kebab-case ([a-z][a-z0-9-]*)"));
    }
    const normalized = name.toLowerCase();
    const group = normalizedProfiles.get(normalized) ?? [];
    group.push(name);
    normalizedProfiles.set(normalized, group);
  }
  for (const [normalized, names] of normalizedProfiles) {
    if (names.length > 1) {
      errors.push(
        err(
          `/profiles/${names[0]}`,
          `profile name collision after normalization to "${normalized}": ${names.join(", ")}`,
        ),
      );
    }
  }

  const profileNameSet = new Set(profileNames);
  if (
    typeof input.activeProfile === "string" &&
    input.activeProfile.length > 0 &&
    !profileNameSet.has(input.activeProfile)
  ) {
    errors.push(err("/activeProfile", `active profile "${input.activeProfile}" does not exist`));
  }

  for (const name of profileNames) {
    validateProfile(name, input.profiles[name], profileNameSet, errors);
  }

  const normalizedRoles = new Map<string, string[]>();
  for (const [role, target] of Object.entries(input.roles)) {
    if (!NAME_PATTERN.test(role)) {
      errors.push(err(`/roles/${role}`, "name must be lowercase kebab-case ([a-z][a-z0-9-]*)"));
    }
    const normalized = role.toLowerCase();
    const group = normalizedRoles.get(normalized) ?? [];
    group.push(role);
    normalizedRoles.set(normalized, group);
    if (typeof target !== "string" || !MODEL_TIER_SET.has(target)) {
      errors.push(err(`/roles/${role}`, "must be one of MAX|TOP|MID|LOW"));
    }
  }
  for (const [normalized, names] of normalizedRoles) {
    if (names.length > 1) {
      errors.push(
        err(
          `/roles/${names[0]}`,
          `role name collision after normalization to "${normalized}": ${names.join(", ")}`,
        ),
      );
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors: dedupeEffective(errors) };
  }

  return {
    ok: true,
    value: structuredClone(raw) as EffectiveConfig,
  };
}
