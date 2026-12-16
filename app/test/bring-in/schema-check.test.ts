/**
 * D6 against MSM's own schemas (B1242): the app's schema context for the default target checks
 * the made-up pack's elements through `schemaValidator`, as Things to fix would.
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { Target } from '@msm/plugin-api';
import { targetById } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import { mapPack, schemaValidator } from '../../src/renderer/src/bring-in/map';
import { loadSchemaContext } from '../../src/renderer/src/session/schema-context';
import { DEFAULT_TARGET, mapOptions, openMadeUp, packMcmeta } from './fixture';

async function schemaFor(target: Target) {
  return loadSchemaContext(
    {
      targets: {
        readVendored: async (targetId, key) => {
          const bundle = targetById(targetId);
          if (bundle === undefined) throw new Error(`Unknown target ${targetId}`);
          const url = bundle.vendored[key];
          if (url === undefined) throw new Error(`No vendored file ${key}`);
          const buffer = await readFile(fileURLToPath(url));
          return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
        },
      },
    },
    target,
  );
}

describe('the elements checked with MSM’s schemas (ADR 0151 D6)', () => {
  it('keeps a mod’s own recipe type and brings in a model with an unknown field', async () => {
    const schema = await schemaFor(DEFAULT_TARGET as Target);
    const { opened, read } = openMadeUp({
      'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.data),
      'data/msm_test/recipe/twigs.json': {
        json: {
          type: 'minecraft:crafting_shapeless',
          ingredients: ['minecraft:stick'],
          result: { id: 'minecraft:stick', count: 2 },
        },
      },
      'data/msm_test/recipe/crushed.json': {
        json: { type: 'msm_machines:crushing', input: 'minecraft:stone' },
      },
      'assets/msm_test/models/block/moss.json': {
        json: { credit: 'Made with a made-up tool', parent: 'minecraft:block/cube_all' },
      },
    });
    const plan = await mapPack(
      opened,
      read,
      await mapOptions({ validate: schemaValidator(schema) }),
    );
    const of = (path: string) => plan.files.find((each) => each.path === path);
    expect(of('data/msm_test/recipe/twigs.json')).toMatchObject({ outcome: 'element' });
    expect(of('data/msm_test/recipe/crushed.json')).toMatchObject({
      outcome: 'kept',
      reason: { id: 'mod-type', words: 'Made for the mod “msm_machines”’s own kind of recipe.' },
    });
    expect(of('assets/msm_test/models/block/moss.json')).toMatchObject({
      outcome: 'element',
      notes: { unknownFields: { fields: ['/credit'] } },
    });
  });
});
