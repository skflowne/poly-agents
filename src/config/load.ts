import { readFile } from "node:fs/promises";
import type { ParseResult } from "./types.js";
import type { GlobalConfig, ProjectConfig } from "./types.js";
import { parseGlobalConfig, parseProjectConfig } from "./parse.js";
import { getGlobalConfigPath, getProjectConfigPath, type PathDeps } from "./paths.js";

export type LoadAbsent = {
  present: false;
  path: string;
  ignored?: true;
  reason?: "untrusted";
};

export type LoadPresent<T> = {
  present: true;
  path: string;
  result: ParseResult<T>;
};

export type LoadResult<T> = LoadAbsent | LoadPresent<T>;

async function readConfigFile(
  path: string,
): Promise<
  { present: false } | { present: true; text: string } | { present: true; jsonError: string }
> {
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch (error) {
    const err = error as NodeJS.ErrnoException;
    if (err.code === "ENOENT") return { present: false };
    return { present: true, jsonError: err.message || "failed to read config file" };
  }
  return { present: true, text };
}

function parseJsonText(
  text: string,
): { ok: true; value: unknown } | { ok: false; message: string } {
  if (text.trim() === "") {
    return { ok: false, message: "config file is empty" };
  }
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch (error) {
    const message = error instanceof Error ? error.message : "invalid JSON";
    return { ok: false, message };
  }
}

export async function loadGlobalConfig(deps: PathDeps = {}): Promise<LoadResult<GlobalConfig>> {
  const path = getGlobalConfigPath(deps);
  const file = await readConfigFile(path);
  if (!file.present) return { present: false, path };
  if ("jsonError" in file) {
    return {
      present: true,
      path,
      result: {
        ok: false,
        errors: [{ path: "/", message: file.jsonError }],
        warnings: [],
      },
    };
  }
  const json = parseJsonText(file.text);
  if (!json.ok) {
    return {
      present: true,
      path,
      result: {
        ok: false,
        errors: [{ path: "/", message: json.message }],
        warnings: [],
      },
    };
  }
  return { present: true, path, result: parseGlobalConfig(json.value) };
}

export interface LoadProjectOptions {
  cwd: string;
  trusted?: boolean;
}

export async function loadProjectConfig(
  options: LoadProjectOptions,
): Promise<LoadResult<ProjectConfig>> {
  const path = getProjectConfigPath(options.cwd);
  if (!options.trusted) {
    return { present: false, path, ignored: true, reason: "untrusted" };
  }

  const file = await readConfigFile(path);
  if (!file.present) return { present: false, path };
  if ("jsonError" in file) {
    return {
      present: true,
      path,
      result: {
        ok: false,
        errors: [{ path: "/", message: file.jsonError }],
        warnings: [],
      },
    };
  }
  const json = parseJsonText(file.text);
  if (!json.ok) {
    return {
      present: true,
      path,
      result: {
        ok: false,
        errors: [{ path: "/", message: json.message }],
        warnings: [],
      },
    };
  }
  return { present: true, path, result: parseProjectConfig(json.value) };
}
