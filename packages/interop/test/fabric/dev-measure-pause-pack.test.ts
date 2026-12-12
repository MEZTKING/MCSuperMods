import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEV_MEASURE_PAUSE_PACK, MAP_MEASURE_PAUSE_PACK_PATH } from '../../src/index';

/** The runtime's source that names the pause pack (ADR 0154 D7). */
const DEV_MEASURE_JAVA = join(
  import.meta.dirname,
  '..',
  '..',
  '..',
  '..',
  'engine-mod',
  'src',
  'main',
  'java',
  'dev',
  'mcsupermods',
  'runtime',
  'dev',
  'DevMeasure.java',
);

describe("Measure in Minecraft's pause pack (ADR 0154 F7)", () => {
  it("has the name of the runtime's DevMeasure.PAUSE_PACK", async () => {
    const java = await readFile(DEV_MEASURE_JAVA, 'utf8');
    const match = /public static final String PAUSE_PACK = "([^"]+)";/.exec(java);
    expect(match?.[1]).toBe(DEV_MEASURE_PAUSE_PACK);
    expect(MAP_MEASURE_PAUSE_PACK_PATH).toBe(`datapacks/${DEV_MEASURE_PAUSE_PACK}`);
  });
});
