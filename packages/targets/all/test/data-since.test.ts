import { readFile } from 'node:fs/promises';
import type { TargetFacts, VersionedDataFolderKey } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import { builtInTargets } from '../src/index';

/**
 * `folders.dataSince` against each target's vendored mcmeta data (ADR 0158 A4, plugin API 1.54.0):
 * every key a target lists is a registry of its `registries.json` with files of Minecraft's own in
 * that folder of `files.json`, and a current target lists the fifteen folders an older version
 * lacks with the names `folders.data` gives the twelve top-level ones.
 */

/** The fifteen keys of plugin API 1.54.0: the folders an older version lacks. */
const OLDER_LACKS: readonly VersionedDataFolderKey[] = [
  'villager_trade',
  'trade_set',
  'cat_sound_variant',
  'pig_sound_variant',
  'cow_sound_variant',
  'chicken_sound_variant',
  'world_clock',
  'decorated_pot_pattern',
  'block_transformer',
  'sulfur_cube_archetype',
  'context_int_provider',
  'context_float_provider',
  'worldgen/block_state_provider',
  'worldgen/material_condition',
  'worldgen/material_rule',
];

const vendored = async (target: TargetFacts, file: string): Promise<Record<string, unknown>> =>
  JSON.parse(
    await readFile(new URL(`../../${target.id}/vendor/${file}`, import.meta.url), 'utf8'),
  ) as Record<string, unknown>;

/** The folder of `key` under `data/<namespace>/` on `target`. */
const folderOf = (target: TargetFacts, key: string, value: string): string =>
  key.startsWith('worldgen/') ? `${target.folders.data.worldgen}/${value}` : value;

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle.target] as const))(
  'folders.dataSince of %s',
  (_id, target) => {
    const since = (target.folders.dataSince ?? {}) as Readonly<Record<string, string>>;

    it('names folders the game reads, each value one path segment', async () => {
      const registries = await vendored(target, 'mcmeta/registries.json');
      const files = Object.keys(
        (await vendored(target, 'mcmeta/files.json')).files as Record<string, string>,
      );
      for (const [key, value] of Object.entries(since)) {
        expect(value, key).toMatch(/^[a-z_]+$/);
        expect(registries[key], `${key} in registries.json`).toBeDefined();
        const folder = `data/minecraft/${folderOf(target, key, value)}/`;
        expect(
          files.some((path) => path.startsWith(folder)),
          `${folder} in files.json`,
        ).toBe(true);
      }
    });

    it('lists none of the fifteen on an older target, whose game lacks them', () => {
      if (target.support !== 'older') return;
      for (const key of OLDER_LACKS) expect(since[key], key).toBeUndefined();
    });

    it('renames only folders its own data has under the new name, not the old (ADR 0158 A4)', async () => {
      const renamed = target.folders.dataRenamed ?? {};
      if (target.support !== 'older') {
        expect(target.folders.dataRenamed).toBeUndefined();
        return;
      }
      const files = Object.keys(
        (await vendored(target, 'mcmeta/files.json')).files as Record<string, string>,
      );
      const has = (folder: string): boolean =>
        files.some((path) => path.startsWith(`data/minecraft/${folder}/`));
      for (const [from, to] of Object.entries(renamed)) {
        expect(from, from).not.toBe(to);
        expect(has(from), `${from} on ${target.id}`).toBe(false);
        // A tag folder is renamed with its folder; 1.21.11 ships no feature tags of its own.
        if (!to.startsWith('tags/')) expect(has(to), `${to} on ${target.id}`).toBe(true);
      }
    });

    it('lists the fifteen folders an older version lacks on a current target', () => {
      if (target.support === 'older') return;
      for (const key of OLDER_LACKS) {
        expect(since[key], key).toBeDefined();
        const plain = target.folders.data as Readonly<Record<string, string>>;
        if (!key.startsWith('worldgen/')) expect(since[key], key).toBe(plain[key]);
      }
    });
  },
);
