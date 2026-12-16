/**
 * Every file of each built-in target's Minecraft is either offered by the catalogue (a kind or an
 * asset role) or on the named list of files not offered (ADR 0150 D1): the paths of each target's
 * vendored `files.json` (paths and short hashes only; no Minecraft file is read). A folder a newer
 * Minecraft adds fails here until it is placed or named.
 */

import { readFile } from 'node:fs/promises';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import { placeOf } from '../../src/renderer/src/minecraft-files/catalogue';
import { NOT_OFFERED } from '../../src/renderer/src/minecraft-files/not-offered';
import { placesFor } from './fixture';

interface FilesJson {
  files: Record<string, string>;
  leftOut: string[];
  version: string;
}

async function filesOf(bundle: (typeof builtInTargets)[number]): Promise<FilesJson> {
  const url = new URL('files.json', bundle.vendored.mcmetaVersion);
  return JSON.parse(await readFile(url, 'utf8')) as FilesJson;
}

/** The folder a path is in, two levels below its namespace, for a readable failure. */
function folderOf(path: string): string {
  return path.split('/').slice(0, 4).join('/');
}

describe('every file of Minecraft is offered or named (ADR 0150 D1)', () => {
  for (const bundle of builtInTargets) {
    it(`accounts for every path of ${bundle.target.id}'s files.json`, async () => {
      const files = await filesOf(bundle);
      const places = await placesFor(bundle.target);
      const unplaced = new Set<string>();
      const usedRules = new Set<string>();
      let offered = 0;
      for (const path of Object.keys(files.files)) {
        const place = placeOf(path, places);
        if (place === null) unplaced.add(folderOf(path));
        else if ('notOffered' in place) usedRules.add(place.notOffered.id);
        else offered += 1;
      }
      // The structure templates `files.json` leaves out are placed too.
      for (const pattern of files.leftOut) {
        const path = pattern.replace('<namespace>', 'minecraft').replace('<path>', 'village/house');
        expect(placeOf(path, places), path).toMatchObject({
          kind: { kindId: 'minecraft:structure_template' },
        });
      }
      expect([...unplaced].sort()).toEqual([]);
      // An older version has fewer files (1.21.11: 16,741 of 21,240 offered, B1378).
      if (bundle.target.support === 'older') {
        expect(offered).toBeGreaterThan(Object.keys(files.files).length * 0.75);
      } else {
        expect(offered).toBeGreaterThan(20_000);
      }
      // Every rule but the newer targets' own is used on some target.
      expect(usedRules.has('sound-files')).toBe(true);
    });
  }

  it('uses every named rule on at least one target', async () => {
    const used = new Set<string>();
    for (const bundle of builtInTargets) {
      const places = await placesFor(bundle.target);
      for (const path of Object.keys((await filesOf(bundle)).files)) {
        const place = placeOf(path, places);
        if (place !== null && 'notOffered' in place) used.add(place.notOffered.id);
      }
    }
    expect(NOT_OFFERED.map((rule) => rule.id).filter((id) => !used.has(id))).toEqual([]);
  });
});
