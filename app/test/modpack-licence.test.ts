/**
 * A modpack member holding brought-in files says so in the build's problems (ADR 0151 D13,
 * B1253): one warning naming the member, the source, its author and its licence, which never
 * blocks the build; a member whose sources are open says nothing.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createMemoryFileSystem, createModpack } from '@msm/core';
import { describe, expect, it } from 'vitest';
import { sourceRecordJson } from '../src/renderer/src/bring-in/source-record';
import { buildModpackJars } from '../src/renderer/src/modpacks/build';
import type { ModpackView, ProjectSnapshotFile } from '../src/shared/platform';
import { newSession } from './session-fixture';

const SAMPLE_MOD = join(import.meta.dirname, '..', '..', 'fixtures', 'sample-mod');
const runtime = new Uint8Array([0x50, 0x4b, 0x05, 0x06, 1, 2, 3]);

/** The sample mod's files, its settings holding a made-up record under `licenceId`. */
function snapshot(licenceId: string): ProjectSnapshotFile[] {
  const header = JSON.parse(readFileSync(join(SAMPLE_MOD, 'msm.project.json'), 'utf8'));
  header.settings = {
    ...header.settings,
    'msm.source': sourceRecordJson({
      name: 'Made-up Pack',
      authors: ['Test Author'],
      licence: { id: licenceId },
      sha512: 'ab'.repeat(64),
      fileName: 'made-up-pack.zip',
      kind: 'datapack',
      broughtIn: '2026-12-11T12:00:00.000Z',
    }),
  };
  const files: ProjectSnapshotFile[] = [
    { path: 'msm.project.json', data: new TextEncoder().encode(JSON.stringify(header)) },
  ];
  const walk = (dir: string, rel: string) => {
    for (const name of readdirSync(dir)) {
      const abs = join(dir, name);
      if (statSync(abs).isDirectory()) walk(abs, `${rel}/${name}`);
      else files.push({ path: `${rel}/${name}`, data: new Uint8Array(readFileSync(abs)) });
    }
  };
  for (const folder of ['content', 'assets']) {
    try {
      walk(join(SAMPLE_MOD, folder), folder);
    } catch {
      // No such folder.
    }
  }
  return files;
}

async function build(licenceId: string) {
  const { session, platform } = newSession(createMemoryFileSystem());
  platform.exports = { ...platform.exports, runtimeJar: async () => runtime };
  delete (platform as { mcfunction?: unknown }).mcfunction;
  const modpacks = {
    readProject: async () => snapshot(licenceId),
  } as unknown as NonNullable<Parameters<typeof buildModpackJars>[1]>;
  const view: ModpackView = {
    root: '/packs/made-up',
    modpack: { ...createModpack('Made-up pack', 'mc-26.3'), projects: [{ path: '../sample-mod' }] },
    members: [
      {
        path: '../sample-mod',
        root: '/projects/sample-mod',
        found: true,
        name: 'MSM Sample Mod',
        targetId: 'mc-26.3',
      },
    ],
  };
  return buildModpackJars(session, modpacks, view);
}

describe('modpack builds and brought-in files', { timeout: 60_000 }, () => {
  it('warns for a member whose source asks something, and still builds it', async () => {
    const result = await build('LicenseRef-All-Rights-Reserved');
    expect(result.ok).toBe(true);
    expect(result.jars).toHaveLength(1);
    expect(result.problems).toEqual([
      {
        severity: 'warning',
        code: 'import.licence-share',
        message:
          'MSM Sample Mod: This mod holds files from Made-up Pack by Test Author (All rights reserved). Ask Test Author before you share what you made from it.',
      },
    ]);
  });

  it('says nothing for a member whose source is open', async () => {
    const result = await build('MIT');
    expect(result.ok).toBe(true);
    expect(result.problems).toEqual([]);
  });
});
