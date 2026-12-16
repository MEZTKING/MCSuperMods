/**
 * A project on an older Minecraft version (ADR 0158 A2; B1379): the session loads the version
 * before a project on it is made or opened, and says in words when it cannot. The older version is
 * made up (`mc-1.90.1`) from a current target's facts, so the test does not depend on the real
 * older target's facts.
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createMemoryFileSystem } from '@msm/core';
import type { Target } from '@msm/plugin-api';
import { builtInTargets, type TargetBundle } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import type {
  ProjectSession,
  SessionTargetChoice,
} from '../src/renderer/src/session/project-session';
import { newSession } from './session-fixture';

const current = builtInTargets.filter((bundle) => bundle.target.support !== 'older');
const base = current.at(-1) as TargetBundle;
const older: TargetBundle = {
  target: { ...base.target, id: 'mc-1.90.1', mcVersion: '1.90.1', support: 'older' } as Target,
  vendored: base.vendored,
};
const choices: SessionTargetChoice[] = [
  ...current.map(({ target }) => ({
    id: target.id,
    mcVersion: target.mcVersion,
    channel: target.channel,
  })),
  { id: older.target.id, mcVersion: '1.90.1', channel: 'release', support: 'older' },
];

/** A session whose older version loads through `load`, with the vendored files of `base`. */
function session(
  fs: ReturnType<typeof createMemoryFileSystem>,
  load: (id: string) => Promise<TargetBundle | undefined>,
): { session: ProjectSession; loads: string[] } {
  const loads: string[] = [];
  const made = newSession(
    fs,
    {},
    {
      targets: current,
      targetChoices: choices,
      loadTarget: (id) => {
        loads.push(id);
        return load(id);
      },
    },
  );
  made.platform.targets.readVendored = async (_targetId, key) => {
    const url = base.vendored[key];
    if (url === undefined) throw new Error(`No vendored file ${key}`);
    const buffer = await readFile(fileURLToPath(url));
    return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  };
  return { session: made.session, loads };
}

describe('ProjectSession on an older version (ADR 0158 A2)', () => {
  it('lists every version but loads the older one only when a project needs it', async () => {
    const fs = createMemoryFileSystem();
    const { session: made, loads } = session(fs, async () => older);
    expect(made.targetChoices.map((choice) => choice.id)).toEqual(choices.map((one) => one.id));
    expect(made.availableTargets.map((facts) => facts.id)).not.toContain(older.target.id);
    expect(loads).toEqual([]);
    const outcome = await made.newProject({ targetId: older.target.id, folder: '/projects/demo' });
    expect(outcome).toEqual({ ok: true });
    expect(loads).toEqual([older.target.id]);
    expect(made.target.id).toBe(older.target.id);
    expect(made.availableTargets.at(-1)?.id).toBe(older.target.id);
    // Loading again answers from what is loaded.
    expect((await made.loadTarget(older.target.id))?.support).toBe('older');
    expect(loads).toEqual([older.target.id]);
  });

  it('loads the older version before the session takes the project it opens', async () => {
    const fs = createMemoryFileSystem();
    const first = session(fs, async () => older).session;
    await first.newProject({ targetId: older.target.id, folder: '/projects/demo' });
    await first.save();

    let openWhenLoaded: unknown = 'not loaded';
    const second: { session: ProjectSession; loads: string[] } = session(fs, async () => {
      openWhenLoaded = second.session.snapshot.project;
      return older;
    });
    expect(await second.session.openPath('/projects/demo')).toEqual({ ok: true });
    expect(second.loads).toEqual([older.target.id]);
    expect(openWhenLoaded).toBeNull();
    expect(second.session.target.id).toBe(older.target.id);
    expect(second.session.snapshot.project?.targets).toEqual([older.target.id]);
  });

  it('says in words when the older version cannot be loaded, and opens nothing', async () => {
    const fs = createMemoryFileSystem();
    const first = session(fs, async () => older).session;
    await first.newProject({ targetId: older.target.id, folder: '/projects/demo' });
    await first.save();

    const failing = session(fs, async () => {
      throw new Error('the file is missing');
    }).session;
    expect(await failing.openPath('/projects/demo')).toEqual({
      ok: false,
      reason:
        'Minecraft 1.90.1 (older version) could not be loaded, so this project cannot open: the file is missing.',
    });
    expect(failing.snapshot.project).toBeNull();
    expect(await failing.newProject({ targetId: older.target.id, folder: '/other' })).toEqual({
      ok: false,
      reason:
        'Minecraft 1.90.1 (older version) could not be loaded, so the project cannot be made: the file is missing.',
    });
    expect(failing.snapshot.project).toBeNull();
  });
});
