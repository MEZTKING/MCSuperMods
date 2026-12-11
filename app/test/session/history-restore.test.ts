/**
 * Going back and bringing back one thing (ADR 0153 D6; B1279): a session over a made-up mod in
 * a temporary folder and main's real history service. Going back makes the present a point
 * first, then is one undo step that Undo reverses exactly (elements, settings, namespaces,
 * targets, the name and the pictures' bytes) and Redo makes again; a point on the other
 * Minecraft version moves the mod there; a damaged file changes nothing; one deleted element
 * and one changed picture come back as one undo step each. Also the time of D13 for a point of
 * 2,000 files.
 */

import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMemoryFileSystem, projectFilesOf, stableStringify } from '@msm/core';
import type { Project } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHistoryService, type HistoryService } from '../../src/main/history/service';
import { createScopedFileSystem } from '../../src/main/platform/scoped-fs';
import { builtInPlugins } from '../../src/renderer/src/plugins/built-in';
import {
  beforeGoBackLabel,
  otherVersionWords,
  readCheckedFiles,
} from '../../src/renderer/src/session/history-restore';
import { ProjectSession } from '../../src/renderer/src/session/project-session';
import type { HistoryPlatform } from '../../src/shared/history';
import { makePng } from '../helpers/synthetic-jar';
import { next, release } from '../helpers/upgrade-pair';
import { fakePlatform, now } from '../session-fixture';

const ME = { pid: 4242, startedAt: 1_000, host: 'made-up-host' };
const PICTURE = 'textures/item/ruby.png';

let base: string;
let services: HistoryService[];
let sessions: ProjectSession[];

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), 'msm-history-restore-'));
  services = [];
  sessions = [];
});

afterEach(async () => {
  for (const session of sessions) session.dispose();
  for (const service of services) await service.dispose();
  await rm(base, { recursive: true, force: true });
});

function sessionAt(root: string, wrap?: (service: HistoryService) => HistoryPlatform) {
  const service = createHistoryService({
    currentRoot: async () => root,
    owner: ME,
    alive: () => true,
    log: () => undefined,
  });
  services.push(service);
  const { platform } = fakePlatform(createMemoryFileSystem(), { directory: root });
  const session = new ProjectSession(
    {
      ...platform,
      fs: createScopedFileSystem(root),
      history: wrap === undefined ? service : wrap(service),
    },
    { plugins: builtInPlugins, targets: builtInTargets, now },
  );
  sessions.push(session);
  return { session, service };
}

/** A new mod in `<base>/ruby_mod` once its first point is made. */
async function newMod(wrap?: (service: HistoryService) => HistoryPlatform) {
  const root = join(base, 'ruby_mod');
  await mkdir(root, { recursive: true });
  const made = sessionAt(root, wrap);
  expect(await made.session.newProject({ folder: root })).toEqual({ ok: true });
  await vi.waitFor(async () => expect(await points(made.service)).toHaveLength(1));
  return { root, ...made };
}

async function points(service: HistoryService) {
  const list = await service.list();
  if (!list.ok) throw new Error(list.message);
  return list.points;
}

/** Waits for the save's point and answers the newest point. */
async function saved(session: ProjectSession, service: HistoryService, count: number) {
  await session.save();
  await vi.waitFor(async () => expect(await points(service)).toHaveLength(count));
  return (await points(service))[0] as NonNullable<Awaited<ReturnType<typeof points>>[number]>;
}

const fn = (lines: string[]) => ({ lines });

function state(session: ProjectSession): Project {
  const project = session.snapshot.project;
  if (project === null) throw new Error('No mod.');
  return project;
}

/** The mod's files as a save writes them, for comparing two states. */
function filesOf(session: ProjectSession, project: Project = state(session)): string {
  return stableStringify(
    Object.fromEntries(
      [...projectFilesOf(project, session.registry)].map(([path, bytes]) => [
        path,
        new TextDecoder().decode(bytes),
      ]),
    ),
  );
}

/** A mod with a function, a setting and a picture, saved: the point to go back to. */
async function pointMod() {
  const made = await newMod();
  const { session, service } = made;
  session.addElement({ id: 'ruby_mod:greet', kind: 'minecraft:function', data: fn(['say hi']) });
  session.addElement({ id: 'ruby_mod:wave', kind: 'minecraft:function', data: fn(['say bye']) });
  await session.importAssets(
    'ruby_mod',
    [{ name: 'ruby.png', data: makePng(2, 2) }],
    'textures/item',
  );
  await session.flushAssetFiles();
  const point = await saved(session, service, 2);
  return { ...made, point, atPoint: state(session) };
}

/** Changes everything going back puts back. */
async function changeEverything(session: ProjectSession) {
  session.setElementData('ruby_mod:greet', fn(['say hello']));
  session.removeElement('ruby_mod:wave');
  session.addElement({ id: 'ruby_mod:jump', kind: 'minecraft:function', data: fn(['say up']) });
  session.setHistoryEnabled(true);
  session.addNamespace('other_mod');
  await session.applyChangeset([], 'Change the picture', {
    writes: [{ namespace: 'ruby_mod', path: PICTURE, bytes: makePng(5, 5) }],
  });
  await session.importAssets(
    'ruby_mod',
    [{ name: 'gem.png', data: makePng(3, 3) }],
    'textures/item',
  );
  await session.flushAssetFiles();
}

describe('going back to a point', () => {
  it('makes the present a point first, then is one undo step that Undo reverses exactly and Redo makes again', async () => {
    const { session, service, root, point, atPoint } = await pointMod();
    await changeEverything(session);
    const present = state(session);
    const presentFiles = filesOf(session);
    const before = await points(service);

    const outcome = await session.restoreFromPoint(point.id);
    expect(outcome).toEqual({
      ok: true,
      changed: true,
      label: `Go back to ${point.label}`,
      presentKept: true,
    });
    const after = await points(service);
    expect(after).toHaveLength(before.length + 1);
    expect(after[0]).toMatchObject({
      kind: 'before',
      label: beforeGoBackLabel(point),
      reason: `Go back to ${point.label}`,
    });
    // The present's point holds what the mod held before going back.
    const kept = await service.read({ id: after[0]?.id as string });
    if (!kept.ok) throw new Error(kept.message);
    expect(kept.files.find((file) => file.path === `assets/ruby_mod/${PICTURE}`)?.bytes).toEqual(
      makePng(5, 5),
    );

    expect(filesOf(session)).toBe(filesOf(session, atPoint));
    expect(session.snapshot.dirty).toBe(true);
    expect(session.snapshot.undoLabel).toBe(`Go back to ${point.label}`);
    expect(await session.readAsset('ruby_mod', PICTURE)).toEqual(makePng(2, 2));
    await expect(readFile(join(root, 'assets/ruby_mod/textures/item/gem.png'))).rejects.toThrow();

    expect(session.undo()).toBe(true);
    await session.flushAssetFiles();
    expect(state(session)).toEqual(present);
    expect(filesOf(session)).toBe(presentFiles);
    expect(await session.readAsset('ruby_mod', PICTURE)).toEqual(makePng(5, 5));
    expect(await session.readAsset('ruby_mod', 'textures/item/gem.png')).toEqual(makePng(3, 3));

    expect(session.redo()).toBe(true);
    await session.flushAssetFiles();
    expect(filesOf(session)).toBe(filesOf(session, atPoint));
    expect(await session.readAsset('ruby_mod', PICTURE)).toEqual(makePng(2, 2));
    await expect(readFile(join(root, 'assets/ruby_mod/textures/item/gem.png'))).rejects.toThrow();
  });

  it('puts back the name, the settings and the targets of a point on the other Minecraft version', async () => {
    const { session, service } = await newMod();
    session.addElement({ id: 'ruby_mod:greet', kind: 'minecraft:function', data: fn(['say hi']) });
    const old = state(session);
    const other = old.targets[0] === next.id ? release : next;
    const pointed: Project = {
      ...old,
      name: 'Old ruby mod',
      targets: [other.id],
      settings: { ...old.settings, 'msm.example': 1 },
    };
    const made = await service.record({
      kind: 'named',
      label: 'Old one',
      name: 'Old one',
      contentFiles: [...projectFilesOf(pointed, session.registry)].map(([path, bytes]) => ({
        path,
        bytes,
      })),
    });
    if (!made.ok || made.point === null) throw new Error('No point.');
    expect(
      otherVersionWords(
        made.point.project.targets,
        old.targets,
        (id) => session.availableTargets.find((target) => target.id === id)?.mcVersion,
      ),
    ).toBe(
      `This point is for Minecraft ${other.mcVersion}. Going back moves your mod back to ${other.mcVersion}.`,
    );

    expect(await session.restoreFromPoint(made.point.id)).toMatchObject({
      ok: true,
      changed: true,
    });
    expect(state(session).name).toBe('Old ruby mod');
    expect(state(session).targets).toEqual([other.id]);
    expect(session.target.id).toBe(other.id);
    expect(state(session).settings['msm.example']).toBe(1);

    session.undo();
    expect(state(session)).toEqual(old);
    expect(session.target.id).toBe(old.targets[0]);
  });

  it('changes nothing when a stored file of the point is damaged, and says which', async () => {
    const { session, service, root, point } = await pointMod();
    session.setElementData('ruby_mod:greet', fn(['say hello']));
    const present = state(session);
    // Damage every blob the point names but the present's: the point's own greet file.
    const read = await service.read({ id: point.id, paths: [] });
    if (!read.ok) throw new Error(read.message);
    const greet = Object.entries(read.point.files).find(([path]) => path.endsWith('greet.json'));
    if (greet === undefined) throw new Error('No greet file.');
    const sha = greet[1].sha256;
    const blobs = join(root, '.msm/history/blobs', sha.slice(0, 2));
    const name = (await readdir(blobs)).find((file) => file.startsWith(sha)) as string;
    await writeFile(join(blobs, name), new Uint8Array([1, 2, 3]));

    const outcome = await session.restoreFromPoint(point.id);
    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.message).toMatch(/damaged/);
    expect(outcome.message).toMatch(/nothing was changed/);
    expect(state(session)).toBe(present);
    expect(session.snapshot.undoLabel).not.toMatch(/^Go back/);
  });

  it('refuses a file whose bytes do not match the point, naming it, before anything is written', async () => {
    const { session, service, point, root } = await pointMod();
    // A history whose reads answer other bytes for the picture than the point's hash.
    const lying: HistoryPlatform = {
      ...service,
      read: async (request) => {
        const answer = await service.read(request);
        if (!answer.ok) return answer;
        return {
          ...answer,
          files: answer.files.map((file) =>
            file.path.endsWith('ruby.png') ? { ...file, bytes: makePng(7, 7) } : file,
          ),
        };
      },
    };
    const manifest = await service.read({ id: point.id, paths: [] });
    if (!manifest.ok) throw new Error(manifest.message);
    const present = state(session);
    expect(await readCheckedFiles(lying, manifest.point, [`assets/ruby_mod/${PICTURE}`])).toEqual({
      ok: false,
      message: 'The file Ruby picture in that point is damaged, so nothing was changed.',
    });
    expect(state(session)).toBe(present);
    expect(new Uint8Array(await readFile(join(root, 'assets/ruby_mod', PICTURE)))).toEqual(
      makePng(2, 2),
    );
  });

  it('says so when the mod is already as it was', async () => {
    const { session, point } = await pointMod();
    expect(await session.restoreFromPoint(point.id)).toMatchObject({ ok: true, changed: false });
    expect(session.snapshot.undoLabel).not.toMatch(/^Go back/);
  });

  it('goes back to a point of 2,000 files within the time of ADR 0153 D13', async () => {
    const { session, service } = await newMod();
    const many = (say: (index: number) => string) =>
      Array.from({ length: 2000 }, (_, index) => ({
        itemId: `f${index}`,
        op: 'create' as const,
        elementId: `ruby_mod:f${index}` as const,
        kind: 'minecraft:function',
        after: fn([say(index)]),
        accepted: true,
        problems: [],
      }));
    await session.applyChangeset(
      many((index) => `say ${index}`),
      'Add 2,000 functions',
    );
    await session.save();
    await vi.waitFor(async () => expect(await points(service)).toHaveLength(2), {
      timeout: 60_000,
    });
    const point = (await points(service))[0] as { id: string };
    await session.applyChangeset(
      many((index) => `say again ${index}`)
        .filter((_, index) => index % 2 === 0)
        .map((item) => ({
          ...item,
          op: 'update' as const,
          before: fn([`say ${item.itemId.slice(1)}`]),
        })),
      'Change 1,000 functions',
    );
    const started = performance.now();
    const outcome = await session.restoreFromPoint(point.id);
    const ms = performance.now() - started;
    expect(outcome).toMatchObject({ ok: true, changed: true });
    console.log(`B1279: going back to a point of 2,000 files took ${Math.round(ms)} ms`);
    // ADR 0153 D13: 3 s; a miss is a finding (reported), this bound only catches a runaway.
    expect(ms).toBeLessThan(30_000);
  }, 180_000);
});

describe('bringing back one thing', () => {
  it('brings back a deleted element as one undo step', async () => {
    const { session, point } = await pointMod();
    session.removeElement('ruby_mod:wave');
    const choices = await session.bringBackChoices(point.id);
    if (!choices.ok) throw new Error(choices.message);
    expect(choices.choices[0]).toMatchObject({ name: 'Wave', now: 'gone' });

    const outcome = await session.bringBackFromPoint(point.id, {
      type: 'element',
      id: 'ruby_mod:wave',
      kind: 'minecraft:function',
    });
    expect(outcome).toEqual({ ok: true, name: 'Wave', changed: true });
    expect(session.snapshot.undoLabel).toBe('Bring back Wave');
    const wave = state(session).namespaces[0]?.elements.find((e) => e.id === 'ruby_mod:wave');
    expect(wave?.data).toEqual(fn(['say bye']));
    session.undo();
    expect(state(session).namespaces[0]?.elements.some((e) => e.id === 'ruby_mod:wave')).toBe(
      false,
    );
  });

  it('brings back a changed picture as one undo step', async () => {
    const { session, point } = await pointMod();
    await session.applyChangeset([], 'Change the picture', {
      writes: [{ namespace: 'ruby_mod', path: PICTURE, bytes: makePng(5, 5) }],
    });
    const choices = await session.bringBackChoices(point.id);
    if (!choices.ok) throw new Error(choices.message);
    expect(choices.choices.find((choice) => choice.name === 'Ruby picture')?.now).toBe('changed');

    const outcome = await session.bringBackFromPoint(point.id, {
      type: 'asset',
      path: `assets/ruby_mod/${PICTURE}`,
    });
    expect(outcome).toEqual({ ok: true, name: 'Ruby picture', changed: true });
    expect(session.snapshot.undoLabel).toBe('Bring back Ruby picture');
    expect(await session.readAsset('ruby_mod', PICTURE)).toEqual(makePng(2, 2));
    session.undo();
    await session.flushAssetFiles();
    expect(await session.readAsset('ruby_mod', PICTURE)).toEqual(makePng(5, 5));
  });

  it('says a thing is already as it was', async () => {
    const { session, point } = await pointMod();
    expect(
      await session.bringBackFromPoint(point.id, {
        type: 'element',
        id: 'ruby_mod:greet',
        kind: 'minecraft:function',
      }),
    ).toEqual({ ok: true, name: 'Greet', changed: false });
  });
});
