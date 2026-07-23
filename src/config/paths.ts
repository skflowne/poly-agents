import { isAbsolute, join, resolve } from "node:path";
import { CONFIG_DIR_NAME, getAgentDir as piGetAgentDir } from "@earendil-works/pi-coding-agent";

export const CONFIG_FILE_NAME = "model-tiers.json";

export interface PathDeps {
  getAgentDir?: () => string;
}

export function getGlobalConfigPath(deps: PathDeps = {}): string {
  const resolveAgentDir = deps.getAgentDir ?? piGetAgentDir;
  return join(resolveAgentDir(), CONFIG_FILE_NAME);
}

export function getProjectConfigPath(cwd: string): string {
  const absoluteCwd = isAbsolute(cwd) ? cwd : resolve(cwd);
  return join(absoluteCwd, CONFIG_DIR_NAME, CONFIG_FILE_NAME);
}
