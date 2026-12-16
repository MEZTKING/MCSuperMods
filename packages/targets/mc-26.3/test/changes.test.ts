/**
 * This target's change set from `mc-1.21.11` (ADR 0136 D2, ADR 0158 A6, B1381): the vendored
 * generated half is what `tools/diff-targets` writes from both targets' vendored data today
 * (`--check`), `curated.ts` passes the engine's checks over it, and `loadChanges` reads and merges
 * the set through the host's reader, never `changes` beside it.
 */
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { TargetChangeSet, TargetChangeSetFile } from '@msm/plugin-api';
import { curatedErrors } from '@msm/target-migrate';
import { beforeAll, describe, expect, it } from 'vitest';
import { curatedFor, TYPE_REGISTRIES } from '../src/changes/curated';
import { target, vendored } from '../src/index';

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));

/** Reads one file of the set from disk, as a host's reader does. */
async function readJson(file: TargetChangeSetFile): Promise<unknown> {
  const url =
    file === 'generated'
      ? vendored.changesGenerated
      : file === 'vanillaFiles'
        ? vendored.changesVanillaFiles
        : undefined;
  if (url === undefined) throw new Error(`no file ${file}`);
  return JSON.parse(await readFile(url, 'utf8')) as unknown;
}

let generated: TargetChangeSet;

beforeAll(async () => {
  generated = (await readJson('generated')) as TargetChangeSet;
});

describe('the generated change set from mc-1.21.11', () => {
  it('is what tools/diff-targets writes from the vendored data today (--check)', () => {
    const args = [
      'tools/diff-targets/index.ts',
      '--from',
      'packages/targets/mc-1.21.11',
      '--to',
      'packages/targets/mc-26.3',
      '--out',
      'packages/targets/mc-26.3/vendor/changes/generated.json',
      '--draft',
      'packages/targets/mc-26.3/CHANGES-draft.md',
      '--check',
    ];
    // Throws (exit 1) when the set, its additions list, its vanilla files or the draft differs.
    const out = execFileSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8' });
    expect(out).toContain('Up to date.');
  }, 60_000);

  it('runs from the previous target to this one, with both pins', () => {
    expect(generated.from).toBe(target.previous);
    expect(generated.to).toBe(target.id);
    expect(generated.refs.to).toEqual({ mcdoc: target.mcdocRef, mcmeta: target.mcmetaRef });
    expect(generated.changes.length).toBeGreaterThan(0);
  });
});

describe('the curated half', () => {
  it('passes the engine checks over the generated half', () => {
    expect(curatedErrors(generated, curatedFor(generated))).toEqual([]);
  });

  it('confirms only the renames the diff names with certainty, none of them applied', () => {
    const renames = curatedFor(generated).changes.filter((entry) => entry.rename !== undefined);
    expect(renames.length).toBeGreaterThan(0);
    for (const entry of renames) {
      const candidate = generated.changes.find((change) => change.id === entry.id)?.candidate;
      expect(candidate?.name, entry.id).toBe(1);
      expect(candidate?.ambiguous, entry.id).toBeUndefined();
      // No shape: never rewritten, only reported with its new name.
      expect(entry.rename, entry.id).toEqual({ to: candidate?.to, shape: 'none' });
      expect(entry.hint, entry.id).toContain(`minecraft:${candidate?.to}, its new name`);
    }
    expect(renames.map((entry) => entry.id)).toContain(
      'ids:recipe/chiseled_stone_bricks_stone_from_stonecutting',
    );
  });

  it('says every removed member of a type registry is one no project holds', () => {
    const curated = curatedFor(generated);
    const removed = generated.changes.filter(
      (change) =>
        change.area === 'ids' &&
        change.what === 'member-removed' &&
        (change.registry ?? '') in TYPE_REGISTRIES,
    );
    expect(removed.length).toBeGreaterThan(0);
    for (const change of removed) {
      const entry = curated.changes.find((one) => one.id === change.id);
      expect(entry?.handling, change.id).toBe('none');
      expect(entry?.sentence, change.id).toMatch(/^Minecraft 26\.3 has no /);
    }
  });

  it('gives each pack format change a sentence and an in-game check', () => {
    const curated = curatedFor(generated);
    for (const id of ['packs:data_pack_format', 'packs:resource_pack_format']) {
      const entry = curated.changes.find((one) => one.id === id);
      expect(entry?.sentence, id).toContain('26.3');
      expect(entry?.inGameCheck, id).toBeDefined();
    }
  });

  it('is the same for the same generated half', () => {
    expect(curatedFor(generated)).toEqual(curatedFor(structuredClone(generated)));
  });
});

describe('loadChanges', () => {
  it('is the only way to the set: no changes fact beside it', () => {
    expect(target.previous).toBe('mc-1.21.11');
    expect(target.changes).toBeUndefined();
    expect(typeof target.loadChanges).toBe('function');
  });

  it('reads the generated half and the vanilla files through the reader, and merges', async () => {
    const asked: TargetChangeSetFile[] = [];
    const set = await target.loadChanges?.((file) => {
      asked.push(file);
      return readJson(file);
    });
    expect(asked.sort()).toEqual(['generated', 'vanillaFiles']);
    expect(set?.from).toBe('mc-1.21.11');
    expect(set?.to).toBe('mc-26.3');
    expect(set?.changes.length).toBe(generated.changes.length);
    expect(set?.vanillaFiles?.from).toBe('mc-1.21.11');
    expect(set?.vanillaFiles?.to).toBe('mc-26.3');
    const ids = (set?.changes ?? []).map((change) => change.id);
    expect(ids).toEqual([...ids].sort());
    const formatFamily = set?.changes.find((change) => change.id.startsWith('packs:data_pack'));
    expect(formatFamily?.sentence).toContain('new data pack format');
  });

  it('resolves to an equal set on every call', async () => {
    const one = await target.loadChanges?.(readJson);
    const two = await target.loadChanges?.(readJson);
    expect(two).toEqual(one);
  });

  it('rejects when a file cannot be read', async () => {
    await expect(
      target.loadChanges?.(async () => {
        throw new Error('gone');
      }),
    ).rejects.toThrow('gone');
  });
});
