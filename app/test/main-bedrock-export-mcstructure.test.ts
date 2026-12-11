/**
 * The structure writer main passes the assembler (B1311 for B1310; ADR 0155 D8, ADR 0146 A8):
 * `@msm/interop`'s real `javaToMcstructure` and `writeMcstructure` over each built-in target's
 * measured tables, on a made-up template, read back with `@msm/interop`'s reader; then the same
 * through the whole service into a pack folder. MSM's own blocks only, nothing of Mojang's files.
 */

import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import { mcstructureIndex, readMcstructure } from '@msm/interop';
import type { BedrockStructureJob } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type BedrockGround, loadGround, mcstructureWriter } from '../src/main/bedrock-export/jobs';
import { createBedrockExportService } from '../src/main/platform/bedrock-export';

const TARGETS = builtInTargets
  .map(({ target }) => target.id)
  .filter(
    (id) => builtInTargets.find((bundle) => bundle.target.id === id)?.target.loadBedrockAddonFacts,
  );

/** A made-up template, 2 by 2 by 1: stone, east-facing stairs (defaults left out), nothing, air. */
const TEMPLATE: BedrockStructureJob = {
  size: [2, 2, 1],
  palette: ['minecraft:stone', 'minecraft:oak_stairs[facing=east]', 'minecraft:air'],
  // Positions in the order (x * sizeY + y) * sizeZ + z: (0,0) stone, (0,1) stairs, (1,0) nothing,
  // (1,1) air.
  blocks: Int32Array.from([0, 1, -1, 2]),
};

async function groundOf(targetId: string): Promise<BedrockGround> {
  const ground = await loadGround(targetId);
  if (ground === null) throw new Error(`${targetId} has no Bedrock ground`);
  return ground;
}

function read(bytes: Uint8Array) {
  const result = readMcstructure(bytes, { inflate: (data) => inflateSync(data) });
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

describe('the structure writer', () => {
  it('writes a made-up template through the measured tables, on every target', async () => {
    expect(TARGETS.length).toBeGreaterThan(0);
    for (const targetId of TARGETS) {
      const ground = await groundOf(targetId);
      const structure = read(mcstructureWriter(ground)(TEMPLATE));
      expect(structure.size).toEqual([2, 2, 1]);
      const nameAt = (x: number, y: number) => {
        const at = mcstructureIndex(structure.size, x, y, 0);
        const index = structure.layers[0][at] as number;
        return index < 0 ? null : structure.palette[index]?.name;
      };
      // The Bedrock names the target's measured table gives, never written here.
      expect(nameAt(0, 0)).toBe(ground.blockTables.toBedrock['minecraft:stone']?.name);
      expect(nameAt(0, 1)).toBe(
        ground.blockTables.toBedrock['minecraft:oak_stairs[facing=east]']?.name,
      );
      expect(nameAt(1, 0)).toBeNull();
      expect(nameAt(1, 1)).toBe(ground.blockTables.toBedrock['minecraft:air']?.name);
      for (const entry of structure.palette) expect(entry.version).toBe(ground.paletteVersion);
    }
  });

  it('refuses a job whose blocks do not fit its size', async () => {
    const ground = await groundOf(TARGETS[0] as string);
    expect(() =>
      mcstructureWriter(ground)({ ...TEMPLATE, blocks: Int32Array.from([0, 1, 2]) }),
    ).toThrow(/positions/);
  });
});

describe('a structure through the service', () => {
  let base: string;
  beforeEach(async () => {
    base = await mkdtemp(join(tmpdir(), 'msm-bedrock-structure-'));
  });
  afterEach(async () => {
    await rm(base, { recursive: true, force: true });
  });

  it('writes the template into the behaviour pack folder as a .mcstructure', async () => {
    const targetId = TARGETS[0] as string;
    const ground = await groundOf(targetId);
    const { paths } = ground.facts;
    const path = `${paths.behaviour.structures}/ruby_mod/hut${paths.extensions.structure}`;
    const service = createBedrockExportService({
      currentRoot: async () => null,
      msmVersion: '1.5.32',
      dialogs: {
        saveFilePath: async () => null,
        pickDirectory: async () => base,
        pickExportFolder: async () => base,
      },
      openPath: async () => '',
      showItemInFolder: () => undefined,
    });
    const answer = await service.build({
      targetId,
      projectName: 'Ruby Mod',
      description: '',
      elements: [
        {
          element: { id: 'ruby_mod:hut', kind: 'minecraft:structure_template' },
          lowering: {
            files: [{ pack: 'behaviour', path, contents: { structure: TEMPLATE } }],
            entries: [],
            leftOut: [],
          },
        },
      ],
      assets: [],
      output: 'folders',
    });
    if (!answer.ok) throw new Error(answer.message);
    expect(answer.plan.goes).toEqual([
      { id: 'ruby_mod:hut', kind: 'minecraft:structure_template' },
    ]);
    const bytes = await readFile(join(base, 'Ruby Mod behaviour', ...path.split('/')));
    const structure = read(new Uint8Array(bytes));
    expect(structure.size).toEqual([2, 2, 1]);
    expect(structure.palette.map((entry) => entry.name)).toContain(
      ground.blockTables.toBedrock['minecraft:stone']?.name,
    );
  });
});
