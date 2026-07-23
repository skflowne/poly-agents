import { afterEach, describe, expect, it } from "vitest";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { CONFIG_DIR_NAME } from "@earendil-works/pi-coding-agent";
import { getProjectConfigPath } from "../../src/config/paths.js";
import { loadGlobalConfig, loadProjectConfig } from "../../src/config/load.js";
import { makeValidGlobal } from "../fixtures/global-config.js";
import { makeValidSparseProject } from "../fixtures/project-config.js";
import { makeTmp, removeTmp, writeJson } from "../helpers/tmp.js";

const temps: string[] = [];

afterEach(async () => {
  while (temps.length > 0) {
    const dir = temps.pop();
    if (dir) await removeTmp(dir);
  }
});

async function twinDirs() {
  const agentDir = await makeTmp("poly-agent-");
  const cwd = await makeTmp("poly-cwd-");
  temps.push(agentDir, cwd);
  return { agentDir, cwd };
}

describe("config load (M3)", () => {
  it("M3-7 loads a present valid global config", async () => {
    const { agentDir } = await twinDirs();
    await writeJson(join(agentDir, "model-tiers.json"), makeValidGlobal());
    const loaded = await loadGlobalConfig({ getAgentDir: () => agentDir });
    expect(loaded.present).toBe(true);
    if (!loaded.present) return;
    expect(loaded.result.ok).toBe(true);
    if (!loaded.result.ok) return;
    expect(loaded.result.value.activeProfile).toBe("openai");
  });

  it("M3-8 missing global returns present:false without throwing", async () => {
    const { agentDir } = await twinDirs();
    const loaded = await loadGlobalConfig({ getAgentDir: () => agentDir });
    expect(loaded).toEqual({
      present: false,
      path: join(agentDir, "model-tiers.json"),
    });
  });

  it("M3-9 malformed global JSON returns present:true with parse errors", async () => {
    const { agentDir } = await twinDirs();
    await writeJson(join(agentDir, "model-tiers.json"), "{not json");
    const loaded = await loadGlobalConfig({ getAgentDir: () => agentDir });
    expect(loaded.present).toBe(true);
    if (!loaded.present) return;
    expect(loaded.result.ok).toBe(false);
    if (loaded.result.ok) return;
    expect(loaded.result.errors.length).toBeGreaterThan(0);
  });

  it("M3-10 empty global file is a present parse failure", async () => {
    const { agentDir } = await twinDirs();
    await writeJson(join(agentDir, "model-tiers.json"), "");
    const loaded = await loadGlobalConfig({ getAgentDir: () => agentDir });
    expect(loaded.present).toBe(true);
    if (!loaded.present) return;
    expect(loaded.result.ok).toBe(false);
  });

  it("M3-11 trusted project loads sparse project config", async () => {
    const { cwd } = await twinDirs();
    await writeJson(join(cwd, CONFIG_DIR_NAME, "model-tiers.json"), makeValidSparseProject());
    const loaded = await loadProjectConfig({ cwd, trusted: true });
    expect(loaded.present).toBe(true);
    if (!loaded.present) return;
    expect(loaded.result.ok).toBe(true);
  });

  it("M3-12 trusted missing project returns present:false", async () => {
    const { cwd } = await twinDirs();
    const loaded = await loadProjectConfig({ cwd, trusted: true });
    expect(loaded).toEqual({
      present: false,
      path: getProjectConfigPath(cwd),
    });
  });

  it("M3-13 untrusted ignores project and does not read it", async () => {
    const { cwd } = await twinDirs();
    await writeJson(join(cwd, CONFIG_DIR_NAME, "model-tiers.json"), "{not json");
    const loaded = await loadProjectConfig({ cwd, trusted: false });
    expect(loaded).toEqual({
      present: false,
      path: getProjectConfigPath(cwd),
      ignored: true,
      reason: "untrusted",
    });
  });

  it("M3-14 defaults to untrusted when trusted omitted", async () => {
    const { cwd } = await twinDirs();
    await writeJson(join(cwd, CONFIG_DIR_NAME, "model-tiers.json"), "{not json");
    const loaded = await loadProjectConfig({ cwd });
    expect(loaded.present).toBe(false);
    if (loaded.present) return;
    expect(loaded.ignored).toBe(true);
    expect(loaded.reason).toBe("untrusted");
  });

  it("M3-15 does not traverse ancestors for project config", async () => {
    const root = await makeTmp("poly-root-");
    temps.push(root);
    const cwd = join(root, "a", "b", "c");
    await mkdir(cwd, { recursive: true });
    await writeJson(join(root, "a", CONFIG_DIR_NAME, "model-tiers.json"), makeValidSparseProject());
    const loaded = await loadProjectConfig({ cwd, trusted: true });
    expect(loaded.present).toBe(false);
    expect(getProjectConfigPath(cwd)).toBe(join(cwd, CONFIG_DIR_NAME, "model-tiers.json"));
  });

  it("M3-16 uses explicit cwd, not process.cwd()", async () => {
    const a = await makeTmp("poly-a-");
    const b = await makeTmp("poly-b-");
    temps.push(a, b);
    await writeJson(join(a, CONFIG_DIR_NAME, "model-tiers.json"), makeValidSparseProject());
    const loadedA = await loadProjectConfig({ cwd: a, trusted: true });
    const loadedB = await loadProjectConfig({ cwd: b, trusted: true });
    expect(loadedA.present).toBe(true);
    expect(loadedB.present).toBe(false);
    expect(getProjectConfigPath(a)).not.toBe(getProjectConfigPath(b));
  });

  it("M3-17 injected getAgentDir isolates global loads from env", async () => {
    const first = await makeTmp("poly-g1-");
    const second = await makeTmp("poly-g2-");
    temps.push(first, second);
    await writeJson(join(first, "model-tiers.json"), makeValidGlobal());
    const a = await loadGlobalConfig({ getAgentDir: () => first });
    const b = await loadGlobalConfig({ getAgentDir: () => second });
    expect(a.present).toBe(true);
    expect(b.present).toBe(false);
  });
});
