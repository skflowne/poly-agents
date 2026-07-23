import { Type, type TSchema } from "typebox";
import { FALLBACK_MODES, HEADLESS_FALLBACK_MODES, MODEL_TIERS, THINKING_LEVELS } from "./types.js";

const NAME_PATTERN = "^[a-z][a-z0-9-]*$";

const ThinkingSchema = Type.Union(THINKING_LEVELS.map((v) => Type.Literal(v)));
const ModelTierSchema = Type.Union(MODEL_TIERS.map((v) => Type.Literal(v)));
const FallbackModeSchema = Type.Union(FALLBACK_MODES.map((v) => Type.Literal(v)));
const HeadlessFallbackModeSchema = Type.Union(HEADLESS_FALLBACK_MODES.map((v) => Type.Literal(v)));

export const ModelSelectionSchema = Type.Object(
  {
    provider: Type.String({ minLength: 1 }),
    model: Type.String({ minLength: 1 }),
    thinking: ThinkingSchema,
  },
  { additionalProperties: false },
);

const CompleteTiersSchema = Type.Object(
  {
    MAX: ModelSelectionSchema,
    TOP: ModelSelectionSchema,
    MID: ModelSelectionSchema,
    LOW: ModelSelectionSchema,
  },
  { additionalProperties: false },
);

export const ProfileSchema = Type.Object(
  {
    fallbackProfiles: Type.Array(Type.String({ minLength: 1 })),
    tiers: CompleteTiersSchema,
  },
  { additionalProperties: false },
);

const NameKey = Type.String({ pattern: NAME_PATTERN });

export const GlobalConfigSchema = Type.Object(
  {
    version: Type.Literal(1),
    activeProfile: Type.String({ minLength: 1 }),
    fallbackMode: Type.Optional(FallbackModeSchema),
    headlessFallbackMode: Type.Optional(HeadlessFallbackModeSchema),
    profiles: Type.Record(NameKey, ProfileSchema),
    roles: Type.Record(NameKey, ModelTierSchema),
  },
  { additionalProperties: false },
);

const ProjectModelSelectionSchema = Type.Object(
  {
    provider: Type.Optional(Type.String({ minLength: 1 })),
    model: Type.Optional(Type.String({ minLength: 1 })),
    thinking: Type.Optional(ThinkingSchema),
  },
  { additionalProperties: false },
);

const ProjectTiersSchema = Type.Object(
  {
    MAX: Type.Optional(ProjectModelSelectionSchema),
    TOP: Type.Optional(ProjectModelSelectionSchema),
    MID: Type.Optional(ProjectModelSelectionSchema),
    LOW: Type.Optional(ProjectModelSelectionSchema),
  },
  { additionalProperties: false },
);

const ProjectProfileSchema = Type.Object(
  {
    fallbackProfiles: Type.Optional(Type.Array(Type.String({ minLength: 1 }))),
    tiers: Type.Optional(ProjectTiersSchema),
  },
  { additionalProperties: false },
);

export const ProjectConfigSchema = Type.Object(
  {
    version: Type.Literal(1),
    activeProfile: Type.Optional(Type.String({ minLength: 1 })),
    fallbackMode: Type.Optional(FallbackModeSchema),
    headlessFallbackMode: Type.Optional(HeadlessFallbackModeSchema),
    profiles: Type.Optional(Type.Record(NameKey, Type.Union([Type.Null(), ProjectProfileSchema]))),
    roles: Type.Optional(Type.Record(NameKey, Type.Union([Type.Null(), ModelTierSchema]))),
  },
  { additionalProperties: false },
);

export type { TSchema };
