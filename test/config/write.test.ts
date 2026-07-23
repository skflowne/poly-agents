import { afterEach, describe, expect, it } from "vitest";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  ConcurrentModificationError,
  hashConfigBytes,
  readConfigRevision,
  writeConfigFile,
} from "../../src/config/write.js";
import { makeValidEffective } from "../fixtures/effective-config.js";
import { makeTmp, removeTmp, writeJson } from "../helpers/tmp.js";
import { parseGlobalConfig } from "../../src/config/parse.js";

const temps: string[] = [];

afterEach(async () => {
  while (temps.length) {
    const dir = temps.pop();
    if (dir) await removeTmp(dir);
  }
});

describe("atomic config writes (M7)", () => {
  it("leaves no temp files after a successful write", async () => {
    const dir = await makeTmp("poly-write-");
    temps.push(dir);
    const path = join(dir, "model-tiers.json");
    await writeConfigFile({ path, config: makeValidEffective(), expectedRevision: null });
    const { readdir } = await import("node:fs/promises");
    const leftovers = (await readdir(dir)).filter((name) => name.includes(".tmp"));
    expect(leftovers).toEqual([]);
    expect(await readdir(dir)).toEqual(["model-tiers.json"]);
  });

  it("writes a new file and returns its revision", async () => {
    const dir = await makeTmp("poly-write-");
    temps.push(dir);
    const path = join(dir, "model-tiers.json");
    const config = makeValidEffective();
    const result = await writeConfigFile({ path, config, expectedRevision: null });
    const text = await readFile(path, "utf8");
    expect(result.revision).toBe(hashConfigBytes(text));
    const parsed = parseGlobalConfig(JSON.parse(text));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.value).toEqual(config);
  });

  it("round-trips without semantic change", async () => {
    const dir = await makeTmp("poly-write-");
    temps.push(dir);
    const path = join(dir, "model-tiers.json");
    const config = makeValidEffective();
    const first = await writeConfigFile({ path, config, expectedRevision: null });
    const second = await writeConfigFile({
      path,
      config,
      expectedRevision: first.revision,
    });
    const parsed = parseGlobalConfig(JSON.parse(await readFile(path, "utf8")));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.value).toEqual(config);
    expect(second.revision).toBe(hashConfigBytes(await readFile(path, "utf8")));
  });

  it("detects concurrent modification and preserves the external edit", async () => {
    const dir = await makeTmp("poly-write-");
    temps.push(dir);
    const path = join(dir, "model-tiers.json");
    const config = makeValidEffective();
    const first = await writeConfigFile({ path, config, expectedRevision: null });

    const external = { ...config, activeProfile: "anthropic" };
    await writeJson(path, external);
    const externalText = await readFile(path, "utf8");

    await expect(
      writeConfigFile({
        path,
        config: { ...config, activeProfile: "openai" },
        expectedRevision: first.revision,
      }),
    ).rejects.toBeInstanceOf(ConcurrentModificationError);

    expect(await readFile(path, "utf8")).toBe(externalText);
  });

  it("fails when expecting absence but file exists", async () => {
    const dir = await makeTmp("poly-write-");
    temps.push(dir);
    const path = join(dir, "model-tiers.json");
    await writeConfigFile({ path, config: makeValidEffective(), expectedRevision: null });
    await expect(
      writeConfigFile({ path, config: makeValidEffective(), expectedRevision: null }),
    ).rejects.toBeInstanceOf(ConcurrentModificationError);
  });

  it("cleans up temp files after a failed concurrent write", async () => {
    const dir = await makeTmp("poly-write-");
    temps.push(dir);
    const path = join(dir, "model-tiers.json");
    const first = await writeConfigFile({
      path,
      config: makeValidEffective(),
      expectedRevision: null,
    });
    await writeFile(path, '{"version":1}\n', "utf8");
    await expect(
      writeConfigFile({
        path,
        config: makeValidEffective(),
        expectedRevision: first.revision,
      }),
    ).rejects.toBeInstanceOf(ConcurrentModificationError);

    const { readdir } = await import("node:fs/promises");
    const leftovers = (await readdir(dir)).filter((name) => name.includes(".tmp"));
    expect(leftovers).toEqual([]);
  });

  it("readConfigRevision reports absent files", async () => {
    const dir = await makeTmp("poly-write-");
    temps.push(dir);
    const path = join(dir, "missing.json");
    await expect(readConfigRevision(path)).resolves.toEqual({
      present: false,
      revision: null,
      text: null,
    });
  });
});
