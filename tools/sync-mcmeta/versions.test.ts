import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  compactVersions,
  type FetchFile,
  PACK_HISTORY_NAME,
  PACK_HISTORY_PATH,
  RELEASE_COLUMNS,
  REPOSITORY,
  syncPackHistory,
} from './index.ts';

/** A made-up version list in mcmeta's shape, newest first; `count` releases below `top`. */
function versionList(top: string, count = 24): unknown[] {
  const entries: unknown[] = [
    {
      id: `${top}-rc-1`,
      type: 'snapshot',
      data_pack_version: 90,
      data_pack_version_minor: 0,
      resource_pack_version: 80,
      resource_pack_version_minor: 0,
      release_time: '2030-02-02T10:00:00+00:00',
    },
    {
      id: top,
      type: 'release',
      data_pack_version: 90,
      data_pack_version_minor: 1,
      resource_pack_version: 80,
      resource_pack_version_minor: 2,
      release_time: '2030-02-01T10:00:00+00:00',
    },
    {
      id: '9.9-snapshot-1',
      type: 'snapshot',
      data_pack_version: 89,
      resource_pack_version: 79,
      release_time: '2030-01-15T10:00:00+00:00',
    },
  ];
  for (let i = 0; i < count; i++) {
    entries.push({
      id: `1.${count - i}`,
      type: 'release',
      data_pack_version: 60 - i,
      data_pack_version_minor: 0,
      resource_pack_version: 50 - i,
      resource_pack_version_minor: 0,
      release_time: `20${String(29 - i).padStart(2, '0')}-01-01T00:00:00+00:00`,
    });
  }
  // An old release without pack formats is left out.
  entries.push({ id: '1.0', type: 'release', release_time: '2000-01-01T00:00:00+00:00' });
  return entries;
}

describe('compactVersions', () => {
  it('keeps releases from the version down, newest first, with minors and the day', () => {
    const history = compactVersions(versionList('9.9'), '9.9');
    expect(history.version).toBe('9.9');
    expect(history.releases).toHaveLength(25);
    expect(history.columns).toEqual([...RELEASE_COLUMNS]);
    expect(history.releases[0]).toEqual(['9.9', 90, 1, 80, 2, '2030-02-01']);
    expect(history.releases[1]).toEqual(['1.24', 60, 0, 50, 0, '2029-01-01']);
    expect(history.releases.map(([name]) => name)).not.toContain('1.0');
  });

  it('refuses a list without the version, too short or out of order', () => {
    expect(() => compactVersions(versionList('9.9'), '9.8')).toThrow(/no entry for "9.8"/);
    expect(() => compactVersions(versionList('9.9', 3), '9.9')).toThrow(/4 releases/);
    const shuffled = versionList('9.9');
    [shuffled[4], shuffled[5]] = [shuffled[5], shuffled[4]];
    expect(() => compactVersions(shuffled, '9.9')).toThrow(/released after the entry above it/);
    const broken = versionList('9.9');
    (broken[1] as Record<string, unknown>).data_pack_version = 'x';
    expect(() => compactVersions(broken, '9.9')).toThrow(/not a whole number/);
    expect(() => compactVersions({}, '9.9')).toThrow(/expected a JSON array/);
  });
});

describe('syncPackHistory', () => {
  const dirs: string[] = [];
  afterEach(async () => {
    await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
  });

  it('writes versions.json and records its source beside the other SOURCE.json fields', async () => {
    const out = await mkdtemp(join(tmpdir(), 'msm-pack-history-'));
    dirs.push(out);
    await writeFile(join(out, 'SOURCE.json'), `${JSON.stringify({ fetchedAt: 'then' })}\n`);
    const requests: string[] = [];
    const fetchFile: FetchFile = async (repository, ref, path) => {
      requests.push(`${repository}@${ref}/${path}`);
      return { text: JSON.stringify(versionList('9.9')), url: `mock://${path}` };
    };
    await syncPackHistory({ version: '9.9', out, fetchFile });
    expect(requests).toEqual([`${REPOSITORY}@9.9-summary/${PACK_HISTORY_PATH}`]);
    const written = JSON.parse(await readFile(join(out, PACK_HISTORY_NAME), 'utf8'));
    expect(written.releases[0][0]).toBe('9.9');
    const source = JSON.parse(await readFile(join(out, 'SOURCE.json'), 'utf8'));
    expect(source.fetchedAt).toBe('then');
    expect(source.versions.ref).toBe('9.9-summary');
    expect(source.versions.path).toBe(PACK_HISTORY_PATH);
  });
});
