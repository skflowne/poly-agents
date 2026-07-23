import { createHash } from "node:crypto";
import { open, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { GlobalConfig, ProjectConfig } from "./types.js";

export type ConfigRevision = string;

export class ConcurrentModificationError extends Error {
  readonly code = "E_CONCURRENT_MODIFICATION" as const;
  readonly path: string;
  readonly expectedRevision: ConfigRevision;
  readonly actualRevision: ConfigRevision | null;

  constructor(
    path: string,
    expectedRevision: ConfigRevision,
    actualRevision: ConfigRevision | null,
  ) {
    super(`concurrent modification detected for ${path}`);
    this.name = "ConcurrentModificationError";
    this.path = path;
    this.expectedRevision = expectedRevision;
    this.actualRevision = actualRevision;
  }
}

export function hashConfigBytes(bytes: string | Buffer): ConfigRevision {
  return createHash("sha256").update(bytes).digest("hex");
}

export async function readConfigRevision(path: string): Promise<{
  present: boolean;
  revision: ConfigRevision | null;
  text: string | null;
}> {
  try {
    const text = await readFile(path, "utf8");
    return { present: true, revision: hashConfigBytes(text), text };
  } catch (error) {
    const err = error as NodeJS.ErrnoException;
    if (err.code === "ENOENT") {
      return { present: false, revision: null, text: null };
    }
    throw error;
  }
}

function serializeConfig(config: GlobalConfig | ProjectConfig): string {
  return `${JSON.stringify(config, null, 2)}\n`;
}

export interface WriteConfigOptions {
  path: string;
  config: GlobalConfig | ProjectConfig;
  /** Revision observed at read time; null/undefined means expect file absent. */
  expectedRevision?: ConfigRevision | null;
}

export interface WriteConfigResult {
  path: string;
  revision: ConfigRevision;
  bytes: string;
}

async function flushFile(path: string): Promise<void> {
  const handle = await open(path, "r+");
  try {
    await handle.sync();
  } finally {
    await handle.close();
  }
}

/**
 * Atomically write config using same-directory temp file + rename.
 * Detects concurrent modification via content hash revision.
 */
export async function writeConfigFile(options: WriteConfigOptions): Promise<WriteConfigResult> {
  const { path, config } = options;
  const expected = options.expectedRevision === undefined ? null : options.expectedRevision;
  const dir = dirname(path);
  const tempPath = join(dir, `.model-tiers.${process.pid}.${Date.now()}.tmp`);
  const bytes = serializeConfig(config);
  const nextRevision = hashConfigBytes(bytes);

  let current = await readConfigRevision(path);
  const actual = current.revision;
  const matches =
    expected === null || expected === undefined ? actual === null : actual === expected;
  if (!matches) {
    throw new ConcurrentModificationError(path, expected ?? "<absent>", actual);
  }

  try {
    await writeFile(tempPath, bytes, "utf8");
    try {
      await flushFile(tempPath);
    } catch {
      // fsync may be unsupported on some FS; best-effort.
    }

    // Re-check immediately before rename to close the TOCTOU window.
    current = await readConfigRevision(path);
    const stillMatches =
      expected === null || expected === undefined
        ? current.revision === null
        : current.revision === expected;
    if (!stillMatches) {
      throw new ConcurrentModificationError(path, expected ?? "<absent>", current.revision);
    }

    await rename(tempPath, path);
  } catch (error) {
    try {
      await unlink(tempPath);
    } catch {
      // ignore cleanup failures
    }
    throw error;
  }

  return { path, revision: nextRevision, bytes };
}
