/**
 * The calls against Modrinth itself, only when `MSM_MODRINTH_LIVE=1` asks for them (never in CI):
 * the shapes the hand-written answers of the other tests copy are still Modrinth's. MCSuperMods'
 * generic user agent; the words sent are MSM's own; nothing is downloaded and only counts are
 * printed.
 */

import { describe, expect, it } from 'vitest';
import {
  createModrinthFetch,
  licenceFamily,
  modrinthProject,
  modrinthVersionByHash,
  modrinthVersions,
  primaryFile,
  searchModrinth,
} from '../../src/index';

const live = process.env.MSM_MODRINTH_LIVE === '1';

describe.skipIf(!live)('Modrinth itself (MSM_MODRINTH_LIVE=1)', () => {
  it('searches data packs, reads the first project, its versions and a file by its hash', async () => {
    const api = { get: createModrinthFetch() };
    const page = await searchModrinth(api, {
      query: '',
      type: 'datapack',
      sort: 'downloads',
      limit: 5,
    });
    expect(page.hits.length).toBeGreaterThan(0);
    expect(page.total).toBeGreaterThanOrEqual(page.hits.length);
    const first = page.hits[0];
    if (first === undefined) return;
    expect(first.types).toContain('datapack');
    const project = await modrinthProject(api, first.projectId);
    expect(project?.projectId).toBe(first.projectId);
    const versions = await modrinthVersions(api, first.projectId, { loaders: ['datapack'] });
    expect(versions.length).toBeGreaterThan(0);
    const file = versions[0] === undefined ? null : primaryFile(versions[0]);
    expect(file?.sha512).toMatch(/^[0-9a-f]{128}$/);
    const back = await modrinthVersionByHash(api, file?.sha1 ?? '');
    expect(back?.projectId).toBe(first.projectId);
    console.log(
      `Modrinth: ${page.total} data packs, ${versions.length} versions of the first, ` +
        `licence family ${licenceFamily(first.licenceId)}, ${project?.members.length ?? 0} members.`,
    );
  }, 30_000);
});
