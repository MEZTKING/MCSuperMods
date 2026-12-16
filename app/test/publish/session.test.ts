/**
 * The publish plan over a real session (B1264): the files built for each route, the version
 * written into the mod as one undo step, and the plan B1261's `publishRequests` turns into
 * requests. Nothing is sent: no `fetch` exists here.
 */

import { planHash, publishRequests } from '@msm/interop';
import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { modJsonOf, neoforgeJarFactsOf } from '../../src/renderer/src/publish/build-files';
import { publishChecks } from '../../src/renderer/src/publish/checks';
import {
  neoforgeNestsRuntime,
  routeDependencies,
} from '../../src/renderer/src/publish/dependencies';
import {
  currentModId,
  modElementChange,
  modElementOf,
  modFacts,
  SET_VERSION_LABEL,
  setVersionForModrinth,
} from '../../src/renderer/src/publish/mod-element';
import { buildPublishPlan, type PublishForm } from '../../src/renderer/src/publish/plan';
import { targetWith } from '../helpers/target-with';
import {
  NEOFORGE_RUNTIME_BYTES,
  openMod,
  projectOf,
  RUNTIME_BYTES,
  withGeckolib,
} from './publish-fixture';

const bytes = (text: string) => new TextEncoder().encode(text);

describe('ProjectSession.buildPublishFiles', () => {
  it('builds the Fabric mod with the runtime inside, whatever the export dialog chose', async () => {
    const { session } = await openMod({ blocks: true });
    const [built] = await session.buildPublishFiles(['fabric-mod']);
    expect(built?.report.ok, JSON.stringify(built?.report.problems)).toBe(true);
    const entries = unzipSync(built?.data ?? new Uint8Array());
    expect(Object.values(entries).some((entry) => entry.length === RUNTIME_BYTES.length)).toBe(
      true,
    );
    expect(built?.modJson?.jars).toEqual([{ file: 'META-INF/jars/msm_runtime-0.1.0-test.jar' }]);
  });

  it('builds a pack-only mod’s data pack with its resource pack as the second file', async () => {
    const { session } = await openMod({ data: true, looks: true });
    const [data] = await session.buildPublishFiles(['data-pack']);
    expect(data?.report.ok).toBe(true);
    expect(data?.data).toBeInstanceOf(Uint8Array);
    expect(data?.resources?.data).toBeInstanceOf(Uint8Array);
    expect(Object.keys(unzipSync(data?.resources?.data ?? new Uint8Array()))).toEqual(
      expect.arrayContaining([expect.stringMatching(/^assets\/.+\/lang\/en_us\.json$/)]),
    );
  });

  it('leaves out the resource pack of a data pack when the mod has no looks of its own', async () => {
    const { session } = await openMod({ data: true });
    const [data] = await session.buildPublishFiles(['data-pack']);
    expect(data?.resources).toBeUndefined();
  });

  it('builds a pack as its export does, without asking where to save it', async () => {
    const { session } = await openMod({ looks: true });
    const pack = await session.buildPack('resource');
    expect(pack.report.ok).toBe(true);
    expect(pack.fileName.endsWith('.zip')).toBe(true);
    const [built] = await session.buildPublishFiles(['resource-pack']);
    expect(built?.data).toEqual(pack.data);
  });

  it('carries GeckoLib inside a mob mod where the target has it, and not in one whose mobs are all vanilla', async () => {
    const gecko = withGeckolib();
    const { session } = await openMod({ mob: true, targetId: gecko.id });
    const [built] = await session.buildPublishFiles(['fabric-mod']);
    expect(built?.report.ok, JSON.stringify(built?.report.problems)).toBe(true);
    const types = routeDependencies('fabric-mod', gecko, built?.modJson ?? null).dependencies.map(
      (entry) => entry.type,
    );
    expect(types).toEqual(['required', 'embedded']);

    // Every built-in target has GeckoLib since B1219: a mod whose mobs are all `vanilla` never
    // carries it (ADR 0072 D5).
    const other = await openMod({ mob: true, mobRenderer: 'vanilla', targetId: gecko.id });
    const [vanilla] = await other.session.buildPublishFiles(['fabric-mod']);
    expect(vanilla?.report.ok, JSON.stringify(vanilla?.report.problems)).toBe(true);
    expect(
      routeDependencies('fabric-mod', gecko, vanilla?.modJson ?? null).dependencies.map(
        (entry) => entry.type,
      ),
    ).toEqual(['required']);
  });

  it('builds the NeoForge mod with its runtime nested, as Export as a mod… builds it (ADR 0159 D6)', async () => {
    const { session } = await openMod({ blocks: true, targetId: targetWith('neoforge') });
    const [built] = await session.buildPublishFiles(['neoforge-mod']);
    expect(built?.report.ok, JSON.stringify(built?.report.problems)).toBe(true);
    const entries = unzipSync(built?.data ?? new Uint8Array());
    expect(entries['META-INF/neoforge.mods.toml']).toBeInstanceOf(Uint8Array);
    expect(entries['fabric.mod.json']).toBeUndefined();
    expect(built?.neoforge?.dependsOn).toEqual(
      expect.arrayContaining(['neoforge', 'minecraft', 'msm_runtime']),
    );
    expect(built?.neoforge && neoforgeNestsRuntime(built.neoforge)).toBe(true);
    const nested = built?.neoforge?.nested.find((path) => path.includes('msm_runtime-')) ?? '';
    expect(entries[nested]).toEqual(NEOFORGE_RUNTIME_BYTES);
    expect(
      routeDependencies('neoforge-mod', session.target, null, built?.neoforge ?? null),
    ).toEqual({ dependencies: [], missing: [] });
  });

  it('carries GeckoLib’s NeoForge build inside a mob mod and names its Modrinth project as embedded', async () => {
    const { session } = await openMod({ mob: true, targetId: targetWith('neoforge') });
    const [built] = await session.buildPublishFiles(['neoforge-mod']);
    expect(built?.report.ok, JSON.stringify(built?.report.problems)).toBe(true);
    const target = session.target;
    expect(built?.neoforge?.dependsOn).toContain(target.geckolib?.modId);
    expect(
      routeDependencies('neoforge-mod', target, null, built?.neoforge ?? null).dependencies,
    ).toEqual([{ projectId: expect.any(String), type: 'embedded' }]);
  });

  it('blocks a NeoForge mod that does not carry the runtime, and reads nothing from bytes that are not a jar', () => {
    expect(neoforgeJarFactsOf(bytes('not a zip'))).toBeNull();
    expect(neoforgeJarFactsOf(undefined)).toBeNull();
    const checks = publishChecks({
      form: {
        where: { kind: 'recorded', projectId: 'AbCd1234' },
        version: { number: '1.0.0', changelog: '', type: 'release' },
        routes: ['neoforge-mod'],
      },
      target: withGeckolib(),
      built: [
        {
          route: 'neoforge-mod',
          report: { ok: true, problems: [], files: [] },
          data: bytes('jar'),
          neoforge: { dependsOn: ['neoforge'], nested: [] },
        },
      ],
      licence: null,
      taken: new Set(),
      icon: null,
      gallery: [],
      modrinthGameVersions: null,
    });
    expect(checks.find((check) => check.id === 'neoforge-mod.runtime')).toMatchObject({
      level: 'blocks',
      sentence:
        'The NeoForge mod does not carry MCSuperMods’ runtime inside, so players could not play it.',
    });
  });

  it('reads no fabric.mod.json from bytes that are not a jar', () => {
    expect(modJsonOf(bytes('not a zip'))).toBeNull();
    expect(modJsonOf(undefined)).toBeNull();
  });
});

describe('the version written into the mod (ADR 0152 D5)', () => {
  it('creates the mod’s settings when missing, with the id its jar already had, in one undo step', async () => {
    const { session } = await openMod({ blocks: true, folder: '/projects/Ruby Things!' });
    const [before] = await session.buildPublishFiles(['fabric-mod']);
    const idBefore = before?.modJson?.id;
    expect(typeof idBefore).toBe('string');
    const project = projectOf(session);
    expect(modElementOf(project)).toBeUndefined();
    expect(currentModId(project)).toBe(idBefore);
    const undoBefore = session.snapshot.undoLabel;

    await setVersionForModrinth(session, project, { version: '2.0.0', licence: 'MIT' });
    const after = projectOf(session);
    expect(modElementOf(after)?.data).toEqual({
      licence: 'MIT',
      mod_id: idBefore,
      name: 'Ruby Things!',
      version: '2.0.0',
    });
    expect(modFacts(after)).toEqual({ version: '2.0.0', licence: 'MIT' });
    expect(session.snapshot.undoLabel).toBe(SET_VERSION_LABEL);
    const [built] = await session.buildPublishFiles(['fabric-mod']);
    expect(built?.modJson).toMatchObject({ id: idBefore, version: '2.0.0', license: 'MIT' });

    expect(session.undo()).toBe(true);
    expect(modElementOf(projectOf(session))).toBeUndefined();
    expect(session.snapshot.undoLabel).toBe(undoBefore);
  });

  it('changes the existing settings’ version and keeps the rest; nothing when they say the same', async () => {
    const { session, ns } = await openMod({ blocks: true });
    session.addElement({
      id: `${ns}:mod`,
      kind: 'msm:mod',
      data: { authors: ['Ann'], mod_id: 'gems', version: '1.0.0' },
    });
    await setVersionForModrinth(session, projectOf(session), { version: '1.0.1' });
    expect(modElementOf(projectOf(session))?.data).toEqual({
      authors: ['Ann'],
      mod_id: 'gems',
      version: '1.0.1',
    });
    expect(currentModId(projectOf(session))).toBe('gems');
    expect(modElementChange(projectOf(session), { version: '1.0.1' })).toBeNull();
    expect(
      await setVersionForModrinth(session, projectOf(session), { version: '1.0.1' }),
    ).toBeNull();
  });
});

describe('buildPublishPlan', () => {
  const form = (where: PublishForm['where'], routes: PublishForm['routes']): PublishForm => ({
    where,
    version: { number: '1.0.0', changelog: 'First version.', type: 'release' },
    routes,
  });
  const NEW: PublishForm['where'] = {
    kind: 'new',
    slug: 'ruby-things',
    title: 'Ruby Things',
    summary: 'Adds rubies.',
    body: '# Ruby Things\n\nMade with MCSuperMods.',
    categories: ['decoration'],
    additionalCategories: [],
    licenceId: 'MIT',
    licenceUrl: null,
  };

  it('plans a new project with two versions and two pictures that B1261 turns into requests', async () => {
    const { session } = await openMod({ blocks: true, data: true, looks: true });
    const built = await session.buildPublishFiles(['fabric-mod', 'data-pack']);
    const result = buildPublishPlan({
      form: form(NEW, ['data-pack', 'fabric-mod']),
      target: session.target,
      modId: 'ruby',
      modName: 'Ruby Things',
      built,
      icon: { ext: 'png', bytes: bytes('icon') },
      gallery: [
        { ext: 'png', bytes: bytes('one'), title: 'A ruby block', description: '' },
        { ext: 'png', bytes: bytes('two'), title: '', description: 'In a cave' },
      ],
    });
    if (!result.ok) throw new Error(result.reason);
    const { plan } = result;
    expect(plan.versions.map((version) => version.route)).toEqual(['fabric-mod', 'data-pack']);
    expect(plan.versions[0]?.files.map((file) => file.fileName)).toEqual(['ruby-1.0.0.jar']);
    expect(plan.versions[1]?.files.map((file) => [file.fileName, file.fileType ?? null])).toEqual([
      ['ruby-1.0.0-data-pack.zip', null],
      ['ruby-1.0.0-resource-pack.zip', 'required-resource-pack'],
    ]);
    expect(plan.versions[0]?.data).toMatchObject({
      name: 'Ruby Things 1.0.0 (Fabric mod)',
      gameVersions: [session.target.mcVersion],
      loaders: ['fabric'],
      environment: 'client_and_server',
    });
    expect(plan.versions[1]?.data).toMatchObject({ loaders: ['datapack'], dependencies: [] });
    expect(plan.gallery.map((item) => item.featured)).toEqual([true, false]);

    const requests = await publishRequests(plan);
    expect(requests.map((request) => request.kind)).toEqual([
      'create-project',
      'create-version',
      'create-version',
      'add-gallery-image',
      'add-gallery-image',
    ]);
    expect(requests[0]?.data).toMatchObject({
      is_draft: true,
      license_id: 'MIT',
      slug: 'ruby-things',
    });
    expect(requests[1]?.data?.dependencies).toEqual([
      expect.objectContaining({ dependency_type: 'required' }),
    ]);
  });

  it('plans the NeoForge mod as its own version in the same project, its hash the same for the same files', async () => {
    const { session } = await openMod({ blocks: true, targetId: targetWith('neoforge') });
    const built = await session.buildPublishFiles(['fabric-mod', 'neoforge-mod']);
    const input = {
      form: form({ kind: 'recorded', projectId: 'AbCd1234' }, ['neoforge-mod', 'fabric-mod']),
      target: session.target,
      modId: 'ruby',
      modName: 'Ruby Things',
      built,
      icon: null,
      gallery: [],
    };
    const result = buildPublishPlan(input);
    if (!result.ok) throw new Error(result.reason);
    const { plan } = result;
    expect(plan.versions.map((version) => version.route)).toEqual(['fabric-mod', 'neoforge-mod']);
    expect(plan.versions[1]?.files.map((file) => file.fileName)).toEqual([
      'ruby-1.0.0+neoforge.jar',
    ]);
    expect(plan.versions[1]?.data).toMatchObject({
      name: 'Ruby Things 1.0.0 (NeoForge mod)',
      loaders: ['neoforge'],
      gameVersions: [session.target.mcVersion],
      dependencies: [],
      environment: 'client_and_server',
    });
    const requests = await publishRequests(plan);
    expect(requests.map((request) => [request.kind, request.route])).toEqual([
      ['create-version', 'fabric-mod'],
      ['create-version', 'neoforge-mod'],
    ]);
    const again = buildPublishPlan(input);
    if (!again.ok) throw new Error(again.reason);
    expect(await planHash(again.plan)).toBe(await planHash(plan));
  });

  it('plans a recorded project’s new version without a project request', async () => {
    const { session } = await openMod({ blocks: true });
    const built = await session.buildPublishFiles(['fabric-mod']);
    const result = buildPublishPlan({
      form: form({ kind: 'recorded', projectId: 'AbCd1234' }, ['fabric-mod']),
      target: session.target,
      modId: 'ruby',
      modName: 'Ruby Things',
      built,
      icon: { ext: 'png', bytes: bytes('ignored') },
      gallery: [],
    });
    if (!result.ok) throw new Error(result.reason);
    expect(result.plan.project).toEqual({ kind: 'recorded', projectId: 'AbCd1234' });
    const requests = await publishRequests(result.plan);
    expect(requests.map((request) => [request.kind, request.data?.project_id])).toEqual([
      ['create-version', 'AbCd1234'],
    ]);
  });

  it('makes no plan for a ticked route that was not built', () => {
    const result = buildPublishPlan({
      form: form(NEW, ['paper-plugin']),
      target: withGeckolib(),
      modId: 'ruby',
      modName: 'Ruby Things',
      built: [{ route: 'paper-plugin', report: { ok: false, problems: [], files: [] } }],
      icon: null,
      gallery: [],
    });
    expect(result).toEqual({ ok: false, reason: 'The Paper plugin could not be built.' });
    expect(
      buildPublishPlan({
        form: form(NEW, []),
        target: withGeckolib(),
        modId: 'ruby',
        modName: 'Ruby',
        built: [],
        icon: null,
        gallery: [],
      }),
    ).toEqual({ ok: false, reason: 'Tick at least one way to publish.' });
  });
});
