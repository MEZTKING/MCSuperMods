import { readFile } from 'node:fs/promises';
import type { PackFormat, PackHistory, Target } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import { builtInTargets } from '../src/index';

const targets = builtInTargets.map((bundle) => bundle.target);

async function historyOf(target: Target): Promise<PackHistory> {
  const history = await target.loadPackHistory?.();
  if (history === undefined) throw new Error(`${target.id} has no pack history`);
  return history;
}

function compare(a: PackFormat, b: PackFormat): number {
  return a.major - b.major || a.minor - b.minor;
}

/** The registries of a target's vendored mcmeta summary, without namespace. */
async function registriesOf(target: Target): Promise<Set<string>> {
  const url = new URL(`../../${target.id}/vendor/mcmeta/registries.json`, import.meta.url);
  return new Set(Object.keys(JSON.parse(await readFile(url, 'utf8')) as object));
}

describe('the pack history of the built-in targets (ADR 0151 D15)', () => {
  it('every target gives it, outside its plain facts', async () => {
    expect(targets.length).toBeGreaterThanOrEqual(2);
    for (const target of targets) {
      expect(typeof target.loadPackHistory, target.id).toBe('function');
      expect(Object.keys(target), target.id).not.toContain('loadPackHistory');
      expect(await target.loadPackHistory?.(), target.id).toBe(await target.loadPackHistory?.());
    }
  });

  it("ends at each target's own version and formats", async () => {
    for (const target of targets) {
      const [own] = (await historyOf(target)).releases;
      expect(own?.name, target.id).toBe(target.mcVersion);
      expect(own?.data, target.id).toEqual(target.packFormats.data);
      expect(own?.resource, target.id).toEqual(target.packFormats.resource);
    }
  });

  it('lists releases newest first, older formats never above newer ones', async () => {
    for (const target of targets) {
      const { releases } = await historyOf(target);
      expect(releases.length, target.id).toBeGreaterThanOrEqual(20);
      expect(new Set(releases.map((release) => release.name)).size, target.id).toBe(
        releases.length,
      );
      for (const [index, release] of releases.entries()) {
        expect(release.released, release.name).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        const older = releases[index + 1];
        if (older === undefined) continue;
        expect(release.released >= older.released, release.name).toBe(true);
        expect(compare(release.data, older.data), release.name).toBeGreaterThanOrEqual(0);
        expect(compare(release.resource, older.resource), release.name).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('gives the older target a history that is the newer one cut at its version', async () => {
    const [older, newer] = await Promise.all(
      ['mc-26.3', 'mc-26.4'].map((id) => {
        const target = targets.find((one) => one.id === id);
        if (target === undefined) throw new Error(`no target ${id}`);
        return historyOf(target);
      }),
    );
    const cut = newer?.releases.findIndex((release) => release.name === older?.releases[0]?.name);
    expect(cut).toBeGreaterThan(0);
    expect(newer?.releases.slice(cut)).toEqual(older?.releases);
    expect(newer?.renames).toEqual(older?.renames);
  });

  it('renames only to folders the target has, from formats it covers', async () => {
    for (const target of targets) {
      const { releases, renames } = await historyOf(target);
      const folders = new Set(Object.values(target.folders.data));
      const registries = await registriesOf(target);
      const oldest = releases.at(-1)?.data;
      expect(renames.length, target.id).toBeGreaterThan(0);
      expect(
        renames.map((rename) => rename.from),
        target.id,
      ).toEqual([...renames.map((rename) => rename.from)].sort());
      for (const rename of renames) {
        const [first, second] = rename.to.split('/');
        if (second === undefined) {
          expect(folders.has(rename.to), `${target.id} ${rename.to}`).toBe(true);
        } else {
          expect(first, rename.to).toBe(target.folders.data.tags);
          expect(folders.has(second) || registries.has(second), `${target.id} ${rename.to}`).toBe(
            true,
          );
        }
        expect(rename.from, rename.to).not.toBe(rename.to);
        // The old name is no folder of the target, so a pack's files are never moved twice.
        expect(folders.has(rename.from), rename.from).toBe(false);
        if (oldest === undefined) continue;
        expect(compare(rename.since, oldest), rename.from).toBeGreaterThan(0);
        expect(compare(rename.since, target.packFormats.data), rename.from).toBeLessThanOrEqual(0);
      }
    }
  });

  it('keeps the loader the same file in every target', async () => {
    const sources = await Promise.all(
      targets.map((target) =>
        readFile(new URL(`../../${target.id}/src/pack-history.ts`, import.meta.url), 'utf8'),
      ),
    );
    expect(new Set(sources).size).toBe(1);
  });
});
