import { describe, it, expectTypeOf } from "vitest";
import type {
  FallbackMode,
  GlobalConfig,
  HeadlessFallbackMode,
  ModelTier,
  Profile,
  ProjectConfig,
  ThinkingLevel,
} from "../src/config/types.js";
import { SCHEMA_VERSION } from "../src/config/types.js";

describe("config types (M2)", () => {
  it("ModelTier is exactly the four fixed tiers", () => {
    expectTypeOf<ModelTier>().toEqualTypeOf<"MAX" | "TOP" | "MID" | "LOW">();
  });

  it("ThinkingLevel matches Pi agent-core", () => {
    expectTypeOf<ThinkingLevel>().toEqualTypeOf<
      import("@earendil-works/pi-agent-core").ThinkingLevel
    >();
  });

  it("Profile requires all four tiers and fallbackProfiles", () => {
    expectTypeOf<Profile["tiers"]>().toEqualTypeOf<
      Record<ModelTier, Profile["tiers"][ModelTier]>
    >();
    expectTypeOf<Profile>().toHaveProperty("fallbackProfiles");

    type MissingLow = Omit<Profile["tiers"], "LOW"> & {
      MAX: Profile["tiers"]["MAX"];
      TOP: Profile["tiers"]["TOP"];
      MID: Profile["tiers"]["MID"];
    };
    expectTypeOf<MissingLow>().not.toMatchTypeOf<Profile["tiers"]>();

    type IncompleteSelection = Omit<Profile["tiers"]["MAX"], "thinking">;
    expectTypeOf<IncompleteSelection>().not.toMatchTypeOf<Profile["tiers"]["MAX"]>();
  });

  it("roles map to ModelTier, not profile names", () => {
    expectTypeOf<GlobalConfig["roles"][string]>().toEqualTypeOf<ModelTier>();
    expectTypeOf<"openai">().not.toMatchTypeOf<ModelTier>();
    expectTypeOf<"max">().not.toMatchTypeOf<ModelTier>();
  });

  it("ProjectConfig is sparse and allows null tombstones; GlobalConfig does not", () => {
    expectTypeOf<{
      version: 1;
      profiles: { openai: { tiers: { MAX: Profile["tiers"]["MAX"] } }; anthropic: null };
      roles: { planner: null; reviewer: "TOP" };
    }>().toMatchTypeOf<ProjectConfig>();

    expectTypeOf<null>().not.toMatchTypeOf<Profile>();
  });

  it("SCHEMA_VERSION and mode unions are exact", () => {
    expectTypeOf<typeof SCHEMA_VERSION>().toEqualTypeOf<1>();
    expectTypeOf<FallbackMode>().toEqualTypeOf<"ask" | "auto" | "off">();
    expectTypeOf<HeadlessFallbackMode>().toEqualTypeOf<"auto" | "off" | "require-confirmation">();
  });
});
