/**
 * Public entry for poly-agents.
 * Config types, schema constants, structural parsers, paths, and loaders.
 */

export {
  FALLBACK_MODES,
  HEADLESS_FALLBACK_MODES,
  MODEL_TIERS,
  SCHEMA_VERSION,
  THINKING_LEVELS,
  parseGlobalConfig,
  parseProjectConfig,
} from "./config/parse.js";

export { CONFIG_FILE_NAME, getGlobalConfigPath, getProjectConfigPath } from "./config/paths.js";

export { loadGlobalConfig, loadProjectConfig } from "./config/load.js";

export { mergeConfigs } from "./config/merge.js";

export { validateEffective } from "./config/effective.js";
export type { BuildStartersOptions, StarterId } from "./config/starters.js";

export {
  STARTER_FALLBACK_ORDERS,
  STARTER_IDS,
  STARTER_PROFILES,
  buildGlobalConfigFromStarters,
  getStarterProfile,
} from "./config/starters.js";

export type {
  ConfigError,
  ConfigWarning,
  FallbackMode,
  GlobalConfig,
  HeadlessFallbackMode,
  ModelSelection,
  ModelTier,
  ParseFailure,
  ParseResult,
  ParseSuccess,
  Profile,
  ProjectConfig,
  ProjectModelSelection,
  ProjectProfileOverride,
  ThinkingLevel,
} from "./config/types.js";

export type { PathDeps } from "./config/paths.js";
export type { LoadAbsent, LoadPresent, LoadProjectOptions, LoadResult } from "./config/load.js";
export type { RawEffectiveConfig } from "./config/merge.js";
export type {
  EffectiveConfig,
  EffectiveError,
  EffectiveFailure,
  EffectiveResult,
  EffectiveSuccess,
} from "./config/effective.js";

export {
  ConcurrentModificationError,
  hashConfigBytes,
  readConfigRevision,
  writeConfigFile,
} from "./config/write.js";
export type { ConfigRevision, WriteConfigOptions, WriteConfigResult } from "./config/write.js";
