/**
 * The mob look pictures 26.x renamed (B1396): the table is the change set's moves in the variant
 * folders, a variant lowered for 1.21.11 names the 1.21.11 picture, and one raised names the
 * current picture again.
 */
import { readFile } from 'node:fs/promises';
import type { Json } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import { convertLowered, convertRaised } from '../src/formats/index';
import { RENAMED_MOB_TEXTURES, textureDown, textureUp } from '../src/formats/textures';

const FOLDERS = ['cat', 'chicken', 'cow', 'frog', 'pig', 'wolf'];
const PREFIX = 'assets/minecraft/textures/';

describe('the renamed mob look pictures', () => {
  it('are exactly the change set moves of the variant folders', async () => {
    const url = new URL(
      '../../mc-26.3/vendor/changes/generated.vanilla-files.json',
      import.meta.url,
    );
    const files = JSON.parse(await readFile(url, 'utf8')) as { moved: Record<string, string> };
    const expected: Record<string, string> = {};
    for (const [then, now] of Object.entries(files.moved)) {
      if (!then.startsWith(`${PREFIX}entity/`) || !then.endsWith('.png')) continue;
      if (!FOLDERS.includes(then.split('/')[4] ?? '')) continue;
      expected[now.slice(PREFIX.length, -4)] = then.slice(PREFIX.length, -4);
    }
    expect(RENAMED_MOB_TEXTURES).toEqual(expected);
  });

  it('renames an id either way and leaves other ids and namespaces alone', () => {
    expect(textureDown('minecraft:entity/cat/cat_tabby')).toBe('minecraft:entity/cat/tabby');
    expect(textureDown('entity/pig/pig_cold')).toBe('entity/pig/cold_pig');
    expect(textureUp('minecraft:entity/cat/tabby')).toBe('minecraft:entity/cat/cat_tabby');
    expect(textureDown('minecraft:entity/wolf/wolf')).toBe('minecraft:entity/wolf/wolf');
    expect(textureDown('demo:entity/cat/cat_tabby')).toBe('demo:entity/cat/cat_tabby');
  });

  it('names a variant picture as 1.21.11 has it, and back as the current versions do', () => {
    const current: Json = {
      asset_id: 'minecraft:entity/cat/cat_tabby',
      spawn_conditions: [],
    };
    const file = { path: 'data/demo/cat_variant/striped.json', layer: 'datapack' as const };
    const down = convertLowered([{ ...file, contents: current }]);
    expect(down.problems).toEqual([]);
    expect(down.files[0]?.contents).toEqual({
      asset_id: 'minecraft:entity/cat/tabby',
      spawn_conditions: [],
    });
    const up = convertRaised([{ ...file, contents: down.files[0]?.contents as Json }]);
    expect(up[0]?.contents).toEqual(current);
  });
});
