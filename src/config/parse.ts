import { Value } from "typebox/value";
import type { TSchema } from "typebox";
import { GlobalConfigSchema, ProjectConfigSchema } from "./schema.js";
import type {
  ConfigError,
  ConfigWarning,
  GlobalConfig,
  ParseResult,
  ProjectConfig,
} from "./types.js";
import {
  FALLBACK_MODES,
  HEADLESS_FALLBACK_MODES,
  MODEL_TIERS,
  SCHEMA_VERSION,
  THINKING_LEVELS,
} from "./types.js";

export { FALLBACK_MODES, HEADLESS_FALLBACK_MODES, MODEL_TIERS, SCHEMA_VERSION, THINKING_LEVELS };

type RawError = {
  instancePath?: string;
  message?: string;
  keyword?: string;
  params?: {
    additionalProperties?: string[];
    requiredProperties?: string[];
  };
};

function normalizePath(instancePath: string | undefined): string {
  if (!instancePath) return "/";
  return instancePath.startsWith("/") ? instancePath : `/${instancePath}`;
}

function joinPath(base: string, key: string): string {
  return base === "/" ? `/${key}` : `${base}/${key}`;
}

const NAME_PATTERN = /^[a-z][a-z0-9-]*$/;

function collectErrors(schema: TSchema, input: unknown): ConfigError[] {
  const errors: ConfigError[] = [];
  for (const raw of Value.Errors(schema, input) as Iterable<RawError>) {
    const basePath = normalizePath(raw.instancePath);
    if (raw.keyword === "additionalProperties" && raw.params?.additionalProperties?.length) {
      for (const key of raw.params.additionalProperties) {
        errors.push({
          path: joinPath(basePath, key),
          message: raw.message ?? "must not have additional properties",
          phase: "structural",
        });
      }
      continue;
    }
    if (raw.keyword === "required" && raw.params?.requiredProperties?.length) {
      for (const key of raw.params.requiredProperties) {
        errors.push({
          path: joinPath(basePath, key),
          message: `must have required property ${key}`,
          phase: "structural",
        });
      }
      continue;
    }
    errors.push({
      path: basePath,
      message: raw.message ?? "invalid value",
      phase: "structural",
    });
  }
  return dedupeErrors(errors);
}

function validateMapKeys(map: unknown, mapPath: string, errors: ConfigError[]): void {
  if (!map || typeof map !== "object" || Array.isArray(map)) return;
  for (const key of Object.keys(map)) {
    if (!NAME_PATTERN.test(key)) {
      errors.push({
        path: joinPath(mapPath, key),
        message: "name must be lowercase kebab-case ([a-z][a-z0-9-]*)",
        phase: "structural",
      });
    }
  }
}

function collectNameKeyErrors(input: unknown): ConfigError[] {
  if (!input || typeof input !== "object" || Array.isArray(input)) return [];
  const obj = input as Record<string, unknown>;
  const errors: ConfigError[] = [];
  validateMapKeys(obj.profiles, "/profiles", errors);
  validateMapKeys(obj.roles, "/roles", errors);
  return errors;
}

function dedupeErrors(errors: ConfigError[]): ConfigError[] {
  const seen = new Set<string>();
  const out: ConfigError[] = [];
  for (const error of errors) {
    const key = `${error.path}::${error.message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(error);
  }
  return out;
}

function rootTypeError(): ConfigError[] {
  return [{ path: "/", message: "expected a config object", phase: "structural" }];
}

function applyModeDefaults(
  value: Record<string, unknown>,
  warnings: ConfigWarning[],
  hadFallbackMode: boolean,
  hadHeadless: boolean,
): void {
  if (!hadFallbackMode) {
    value.fallbackMode = "ask";
    warnings.push({
      path: "/fallbackMode",
      message: 'defaulted missing fallbackMode to "ask"',
    });
  }
  if (!hadHeadless) {
    value.headlessFallbackMode = "off";
    warnings.push({
      path: "/headlessFallbackMode",
      message: 'defaulted missing headlessFallbackMode to "off"',
    });
  }
}

function parseWithSchema<T>(
  schema: TSchema,
  input: unknown,
  options: { applyDefaults: boolean },
): ParseResult<T> {
  const warnings: ConfigWarning[] = [];

  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, errors: rootTypeError(), warnings };
  }

  const original = input as Record<string, unknown>;
  const hadFallbackMode = Object.prototype.hasOwnProperty.call(original, "fallbackMode");
  const hadHeadless = Object.prototype.hasOwnProperty.call(original, "headlessFallbackMode");

  let candidate: Record<string, unknown>;
  try {
    // Work on a clone so we never mutate the caller's object.
    candidate = structuredClone(original);
  } catch {
    return {
      ok: false,
      errors: [
        { path: "/", message: "expected a JSON-compatible config object", phase: "structural" },
      ],
      warnings,
    };
  }

  const errors = filterUnionNoise([
    ...collectErrors(schema, candidate),
    ...collectNameKeyErrors(candidate),
  ]);
  if (errors.length > 0) {
    return { ok: false, errors: dedupeErrors(errors), warnings };
  }

  if (options.applyDefaults) {
    applyModeDefaults(candidate, warnings, hadFallbackMode, hadHeadless);
  }

  return { ok: true, value: candidate as T, warnings };
}

/** Drop unhelpful anyOf/null-branch noise when a concrete sibling error exists. */
function filterUnionNoise(errors: ConfigError[]): ConfigError[] {
  const concretePaths = errors
    .filter(
      (e) =>
        e.message !== "must be null" &&
        e.message !== "must match a schema in anyOf" &&
        e.message !== "must match exactly one schema in oneOf",
    )
    .map((e) => e.path);

  return errors.filter((e) => {
    if (e.message !== "must be null" && e.message !== "must match a schema in anyOf") {
      return true;
    }
    return !concretePaths.some(
      (path) => path === e.path || path.startsWith(`${e.path}/`) || e.path.startsWith(`${path}/`),
    );
  });
}

export function parseGlobalConfig(input: unknown): ParseResult<GlobalConfig> {
  return parseWithSchema<GlobalConfig>(GlobalConfigSchema, input, { applyDefaults: true });
}

export function parseProjectConfig(input: unknown): ParseResult<ProjectConfig> {
  return parseWithSchema<ProjectConfig>(ProjectConfigSchema, input, { applyDefaults: false });
}
