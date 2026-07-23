import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

export async function makeTmp(prefix = "poly-m3-"): Promise<string> {
  return mkdtemp(join(tmpdir(), prefix));
}

export async function writeJson(file: string, data: unknown): Promise<void> {
  await mkdir(dirname(file), { recursive: true });
  await writeFile(
    file,
    typeof data === "string" ? data : `${JSON.stringify(data, null, 2)}\n`,
    "utf8",
  );
}

export async function removeTmp(dir: string): Promise<void> {
  await rm(dir, { recursive: true, force: true });
}
