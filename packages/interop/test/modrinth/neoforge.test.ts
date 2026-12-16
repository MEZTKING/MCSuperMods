/**
 * B1406 (ADR 0159 D6): the NeoForge mod as a publish route beside the Fabric one, one version a
 * route in the same project, and the modpack update check asked with the modpack's loader.
 */

import { describe, expect, it } from 'vitest';
import {
  checkModrinthUpdates,
  describeRequests,
  MODRINTH_ROUTE_FACTS,
  MODRINTH_UPDATE_URL,
  type PublishPlan,
  planHash,
  publishRequests,
} from '../../src/index';
import { madeUpPlan, STUB_GAME_VERSION } from '../helpers/modrinth-stub';

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);

/** The made-up plan with a NeoForge version after the Fabric one. */
function bothLoadersPlan(): PublishPlan {
  const plan = madeUpPlan();
  plan.versions.splice(1, 0, {
    route: 'neoforge-mod',
    data: {
      name: 'Made-up Mod 1.0.0 (NeoForge)',
      versionNumber: '1.0.0+neoforge',
      changelog: 'Added: a made-up block.',
      dependencies: [],
      gameVersions: [STUB_GAME_VERSION],
      versionType: 'release',
      loaders: [...MODRINTH_ROUTE_FACTS['neoforge-mod'].loaders],
      featured: false,
      environment: MODRINTH_ROUTE_FACTS['neoforge-mod'].environment,
    },
    files: [{ fileName: 'made-up-mod-1.0.0+neoforge.jar', bytes: bytes('NEOFORGE JAR') }],
  });
  return plan;
}

describe('the NeoForge mod route', () => {
  it("sends Modrinth's loader neoforge for both sides", () => {
    expect(MODRINTH_ROUTE_FACTS['neoforge-mod']).toEqual({
      loaders: ['neoforge'],
      environment: 'client_and_server',
      words: 'the NeoForge mod',
    });
  });

  it("makes the NeoForge version's body in the same project as the Fabric one", async () => {
    const requests = await publishRequests(bothLoadersPlan());
    expect(requests.map((request) => `${request.method} ${request.path}`)).toEqual([
      'POST /project',
      'POST /version',
      'POST /version',
      'POST /version',
      'POST /project/{new project}/gallery',
      'POST /project/{new project}/gallery',
    ]);
    const [project, fabric, neoforge] = requests;
    expect(project?.data).toMatchObject({ client_side: 'required', server_side: 'required' });
    expect(fabric?.data).toMatchObject({ loaders: ['fabric'] });
    expect(neoforge?.route).toBe('neoforge-mod');
    expect(neoforge?.data).toEqual({
      changelog: 'Added: a made-up block.',
      dependencies: [],
      environment: 'client_and_server',
      featured: false,
      file_parts: ['file-0'],
      game_versions: [STUB_GAME_VERSION],
      loaders: ['neoforge'],
      name: 'Made-up Mod 1.0.0 (NeoForge)',
      primary_file: 'file-0',
      project_id: '{new project}',
      version_number: '1.0.0+neoforge',
      version_type: 'release',
    });
    expect(neoforge?.files.map((file) => [file.fileName, file.mediaType, file.primary])).toEqual([
      ['made-up-mod-1.0.0+neoforge.jar', 'application/java-archive', true],
    ]);
    expect(
      describeRequests(requests).some((line) =>
        line.includes('Upload the NeoForge mod as version 1.0.0+neoforge'),
      ),
    ).toBe(true);
  });

  it('asks a NeoForge-only project for both sides', async () => {
    const plan = bothLoadersPlan();
    plan.versions = plan.versions.filter((version) => version.route === 'neoforge-mod');
    const [project] = await publishRequests(plan);
    expect(project?.data).toMatchObject({ client_side: 'required', server_side: 'required' });
  });

  it("gives the dry run a hash of its own that the NeoForge jar's bytes move", async () => {
    const first = await planHash(bothLoadersPlan());
    expect(first).toMatch(/^[0-9a-f]{64}$/);
    expect(await planHash(bothLoadersPlan())).toBe(first);
    expect(first).not.toBe(await planHash(madeUpPlan()));
    const changed = bothLoadersPlan();
    const jar = changed.versions[1]?.files[0];
    if (jar === undefined) throw new Error('no NeoForge jar');
    jar.bytes = bytes('NEOFORGE JAS');
    expect(await planHash(changed)).not.toBe(first);
  });
});

describe('the update check by loader', () => {
  const hash = 'a'.repeat(40);

  function poster() {
    const asked: unknown[] = [];
    const post = async (url: string, body: string): Promise<Uint8Array> => {
      expect(url).toBe(MODRINTH_UPDATE_URL);
      asked.push(JSON.parse(body));
      return bytes('{}');
    };
    return { post, asked };
  }

  it("asks with the modpack's loader, Fabric when none is named", async () => {
    const { post, asked } = poster();
    await checkModrinthUpdates(post, [hash], '99.2');
    await checkModrinthUpdates(post, [hash], '99.2', 'neoforge');
    expect(asked).toEqual([
      { hashes: [hash], algorithm: 'sha1', loaders: ['fabric'], game_versions: ['99.2'] },
      { hashes: [hash], algorithm: 'sha1', loaders: ['neoforge'], game_versions: ['99.2'] },
    ]);
  });

  it('refuses a loader Modrinth does not know', async () => {
    const { post, asked } = poster();
    await expect(
      checkModrinthUpdates(post, [hash], '99.2', 'quilt' as unknown as 'fabric'),
    ).rejects.toThrow('That is not a mod loader Modrinth knows.');
    expect(asked).toEqual([]);
  });
});
