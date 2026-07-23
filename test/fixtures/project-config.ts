/** Sparse trusted-project override fixtures (structural only). */
export function makeValidSparseProject() {
  return structuredClone({
    version: 1 as const,
    profiles: {
      openai: {
        tiers: {
          MAX: {
            provider: "openai-codex",
            model: "gpt-5.6-sol",
            thinking: "high" as const,
          },
        },
      },
    },
  });
}

export function makeProjectWithProfileTombstone() {
  return structuredClone({
    version: 1 as const,
    profiles: {
      anthropic: null,
    },
  });
}

export function makeProjectWithRoleTombstone() {
  return structuredClone({
    version: 1 as const,
    roles: {
      planner: null,
    },
  });
}
