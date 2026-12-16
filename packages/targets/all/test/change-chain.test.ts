/**
 * The chain of the built-in targets across both lines (ADR 0158 A6, B1381): every current
 * target follows another down to the older one, and a target whose change set is vendored data
 * names its files under the optional vendored keys, which `loadChanges` reads through a host's
 * reader. The moves themselves run in `@msm/core`, which this package may not depend on; their
 * test over these targets is `tools/check-project/move-chain.test.ts`.
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  builtInTargets,
  CHANGE_SET_VENDORED_KEYS,
  defaultTargetId,
  readVendoredJson,
  targetById,
} from '../src/index';

const readFromDisk = async (url: URL): Promise<Uint8Array> => readFile(fileURLToPath(url));

describe('the chain of targets', () => {
  it('runs from the default target down to the older one, one release at a time', () => {
    const chain: string[] = [];
    let next: string | undefined = defaultTargetId;
    while (next !== undefined) {
      chain.push(next);
      next = targetById(next)?.target.previous;
    }
    const older = builtInTargets.filter((bundle) => bundle.target.support === 'older');
    expect(chain).toHaveLength(builtInTargets.length);
    expect(chain.at(-1)).toBe(older.at(-1)?.target.id);
  });

  it('vendors a change set exactly where a target loads it, never beside a changes fact', () => {
    for (const { target, vendored } of builtInTargets) {
      const vendors = vendored.changesGenerated !== undefined;
      expect(vendors, target.id).toBe(target.loadChanges !== undefined);
      if (vendors) {
        expect(target.changes, target.id).toBeUndefined();
        expect(vendored.changesVanillaFiles, target.id).toBeDefined();
      }
    }
  });

  it('loads each vendored change set through the keys a host reads, from its previous target', async () => {
    const loading = builtInTargets.filter((bundle) => bundle.target.loadChanges !== undefined);
    expect(loading.map((bundle) => bundle.target.id)).toEqual(['mc-26.3']);
    for (const bundle of loading) {
      const set = await bundle.target.loadChanges?.((file) =>
        readVendoredJson(bundle, CHANGE_SET_VENDORED_KEYS[file], readFromDisk),
      );
      expect(set?.from).toBe(bundle.target.previous);
      expect(set?.to).toBe(bundle.target.id);
      expect(set?.vanillaFiles?.to).toBe(bundle.target.id);
    }
  });
});
