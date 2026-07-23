import { afterEach, describe, expect, it } from "vitest";
import { homedir } from "node:os";
import { join, sep } from "node:path";
import { CONFIG_DIR_NAME, getAgentDir } from "@earendil-works/pi-coding-agent";
import { getGlobalConfigPath, getProjectConfigPath } from "../../src/config/paths.js";
import { makeTmp, removeTmp } from "../helpers/tmp.js";

/** Pi's agent-dir override env (not re-exported from the public package entry). */
const PI_CODING_AGENT_DIR = "PI_CODING_AGENT_DIR";

const temps: string[] = [];

afterEach(async () => {
  while (temps.length > 0) {
    const dir = temps.pop();
    if (dir) await removeTmp(dir);
  }
});

describe("config paths (M3)", () => {
  it("M3-1 project path is cwd/.pi/model-tiers.json via CONFIG_DIR_NAME", () => {
    expect(getProjectConfigPath("/tmp/x")).toBe(
      join("/tmp/x", CONFIG_DIR_NAME, "model-tiers.json"),
    );
  });

  it("M3-2 uses CONFIG_DIR_NAME rather than a hard-coded literal drift", () => {
    const path = getProjectConfigPath("/proj");
    expect(path.endsWith(join(CONFIG_DIR_NAME, "model-tiers.json"))).toBe(true);
    expect(path.includes(`${sep}${CONFIG_DIR_NAME}${sep}`)).toBe(true);
  });

  it("M3-3 global default delegates to Pi getAgentDir", () => {
    expect(getGlobalConfigPath()).toBe(join(getAgentDir(), "model-tiers.json"));
  });

  it("M3-4 global honors PI_CODING_AGENT_DIR", async () => {
    const agentDir = await makeTmp("poly-agent-");
    temps.push(agentDir);
    const previous = process.env[PI_CODING_AGENT_DIR];
    try {
      process.env[PI_CODING_AGENT_DIR] = agentDir;
      expect(getGlobalConfigPath()).toBe(join(agentDir, "model-tiers.json"));
      expect(getGlobalConfigPath()).toBe(join(getAgentDir(), "model-tiers.json"));
    } finally {
      if (previous === undefined) delete process.env[PI_CODING_AGENT_DIR];
      else process.env[PI_CODING_AGENT_DIR] = previous;
    }
  });

  it("M3-5 global falls back to homedir/.pi/agent", () => {
    const previous = process.env[PI_CODING_AGENT_DIR];
    try {
      delete process.env[PI_CODING_AGENT_DIR];
      expect(getGlobalConfigPath()).toBe(
        join(homedir(), CONFIG_DIR_NAME, "agent", "model-tiers.json"),
      );
    } finally {
      if (previous === undefined) delete process.env[PI_CODING_AGENT_DIR];
      else process.env[PI_CODING_AGENT_DIR] = previous;
    }
  });

  it("M3-6 global path supports getAgentDir injection", () => {
    expect(getGlobalConfigPath({ getAgentDir: () => "/custom" })).toBe(
      join("/custom", "model-tiers.json"),
    );
  });
});
