import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const pkg = JSON.parse(
  readFileSync(fileURLToPath(new URL("../package.json", import.meta.url)), "utf8"),
);

describe("package manifest (M1 scaffold)", () => {
  it("is an ESM TypeScript package with identity fields", () => {
    expect(pkg.name).toBeTruthy();
    expect(pkg.version).toMatch(/^\d+\.\d+\.\d+/);
    expect(pkg.type).toBe("module");
    expect(pkg.types ?? pkg.exports?.["."]?.types).toBeTruthy();
  });

  it("declares the required CI-ready scripts", () => {
    for (const s of ["test", "typecheck", "lint", "format", "build", "ci"]) {
      expect(pkg.scripts?.[s], `missing script: ${s}`).toBeTruthy();
    }
  });

  it("declares Pi runtime + typebox as PEER deps, not bundled dependencies", () => {
    const peers = pkg.peerDependencies ?? {};
    expect(peers["@earendil-works/pi-coding-agent"]).toBeTruthy();
    expect(peers["@earendil-works/pi-agent-core"]).toBeTruthy();
    expect(peers["typebox"]).toBe("*");
    const deps = pkg.dependencies ?? {};
    expect(deps["@earendil-works/pi-coding-agent"]).toBeUndefined();
    expect(deps["@earendil-works/pi-agent-core"]).toBeUndefined();
    expect(deps["typebox"]).toBeUndefined();
  });

  it("includes the pi-package keyword", () => {
    expect(pkg.keywords ?? []).toContain("pi-package");
  });

  it("ships only build output (files whitelist present)", () => {
    expect(Array.isArray(pkg.files) && pkg.files.length > 0).toBe(true);
    expect(pkg.files).toContain("dist");
  });
});
