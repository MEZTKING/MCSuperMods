import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import {
  describeRequests,
  ModrinthError,
  modrinthProjectOfUrl,
  NEW_PROJECT_REF,
  type PublishPlan,
  planHash,
  publishRequests,
} from '../../src/index';
import { at, madeUpPlan as newProjectPlan, STUB_TOKEN } from '../helpers/modrinth-stub';
import { GAME } from './fake';

/** Changes one bit of `bytes[index]`. */
function flip(bytes: Uint8Array, index: number): void {
  bytes[index] = (bytes[index] ?? 0) ^ 1;
}

describe('publishRequests', () => {
  it('plans a new draft project, two versions and two pictures in order', async () => {
    const requests = await publishRequests(newProjectPlan());
    expect(requests.map((request) => `${request.method} ${request.path}`)).toEqual([
      'POST /project',
      'POST /version',
      'POST /version',
      `POST /project/${NEW_PROJECT_REF}/gallery`,
      `POST /project/${NEW_PROJECT_REF}/gallery`,
    ]);
    const [project, mod, pack, first, second] = requests;
    expect(project?.data).toMatchObject({
      slug: 'msm-made-up-mod',
      title: 'Made-up Mod',
      description: 'Blocks MSM made up for this test.',
      is_draft: true,
      project_type: 'mod',
      license_id: 'MIT',
      source_url: 'https://example.com/source',
      client_side: 'required',
      server_side: 'required',
    });
    expect(project?.data).not.toHaveProperty('license_url');
    expect(project?.files.map((file) => [file.part, file.fileName, file.mediaType])).toEqual([
      ['icon', 'icon.png', 'image/png'],
    ]);
    expect(mod?.data).toMatchObject({
      project_id: NEW_PROJECT_REF,
      loaders: ['fabric'],
      environment: 'client_and_server',
      file_parts: ['file-0'],
      primary_file: 'file-0',
      dependencies: [{ project_id: 'FABRIC01', dependency_type: 'required' }],
      game_versions: [GAME],
    });
    expect(mod?.scope).toBe('VERSION_CREATE');
    expect(pack?.data).toMatchObject({
      file_parts: ['file-0', 'file-1'],
      file_types: { 'file-1': 'required-resource-pack' },
    });
    expect(pack?.data).not.toHaveProperty('environment');
    expect(pack?.files.map((file) => [file.primary, file.mediaType])).toEqual([
      [true, 'application/zip'],
      [false, 'application/zip'],
    ]);
    expect(pack?.files[0]?.sha512).toMatch(/^[0-9a-f]{128}$/);
    expect(pack?.files[0]?.sha1).toMatch(/^[0-9a-f]{40}$/);
    expect(first?.query).toEqual([
      ['ext', 'png'],
      ['featured', 'true'],
      ['title', 'A block'],
      ['description', 'In Try it'],
    ]);
    expect(second?.query).toEqual([
      ['ext', 'png'],
      ['featured', 'false'],
      ['ordering', '2'],
    ]);
    expect(first?.bodyLength).toBe(4);
    expect(first?.scope).toBe('PROJECT_WRITE');
  });

  it('plans a recorded project’s new version against its id', async () => {
    const plan = newProjectPlan();
    const requests = await publishRequests({
      project: { kind: 'recorded', projectId: 'PROJ0042' },
      versions: [plan.versions[0] as PublishPlan['versions'][number]],
      gallery: [],
    });
    expect(requests).toHaveLength(1);
    expect(requests[0]?.path).toBe('/version');
    expect(requests[0]?.data?.project_id).toBe('PROJ0042');
  });

  it('refuses what Modrinth would refuse before anything is sent', async () => {
    const bad = (change: (plan: PublishPlan) => void) => {
      const plan = newProjectPlan();
      change(plan);
      return publishRequests(plan);
    };
    await expect(bad((plan) => Object.assign(plan.project, { slug: 'a' }))).rejects.toThrow(
      ModrinthError,
    );
    await expect(bad((plan) => (at(plan.versions, 0).files = []))).rejects.toThrow(
      /at least one file/,
    );
    await expect(
      bad((plan) => (at(at(plan.versions, 0).files, 0).fileName = 'mod.exe')),
    ).rejects.toThrow(/.jar and .zip/);
    await expect(
      bad((plan) => (at(plan.versions, 0).data.versionNumber = 'has space')),
    ).rejects.toThrow(/version number/);
    await expect(
      bad((plan) => (at(plan.gallery, 0).bytes = new Uint8Array(5 * 1024 * 1024 + 1))),
    ).rejects.toThrow(/larger than Modrinth takes/);
    await expect(
      bad((plan) => {
        if (plan.project.kind === 'new')
          plan.project.icon = { ext: 'png', bytes: new Uint8Array(256 * 1024 + 1) };
      }),
    ).rejects.toThrow(/icon/);
    await expect(
      bad((plan) => {
        plan.gallery = Array.from({ length: 64 }, () => ({ ...at(plan.gallery, 0) }));
      }),
    ).rejects.toMatchObject({ code: 'too-large' });
  });

  it('gives each request a body length equal to the bytes sent', async () => {
    const requests = await publishRequests(newProjectPlan());
    const { multipartBody } = await import('../../src/index');
    const project = at(requests, 0);
    expect(multipartBody(project.parts ?? []).body.byteLength).toBe(project.bodyLength);
  });
});

describe('planHash', () => {
  it('is stable across runs and changed by any byte of a file or word', async () => {
    const first = await planHash(newProjectPlan());
    expect(first).toMatch(/^[0-9a-f]{64}$/);
    expect(await planHash(newProjectPlan())).toBe(first);

    const fileByte = newProjectPlan();
    flip(at(at(fileByte.versions, 1).files, 1).bytes, 0);
    expect(await planHash(fileByte)).not.toBe(first);

    const picture = newProjectPlan();
    flip(at(picture.gallery, 1).bytes, 3);
    expect(await planHash(picture)).not.toBe(first);

    const icon = newProjectPlan();
    if (icon.project.kind === 'new' && icon.project.icon !== null) flip(icon.project.icon.bytes, 0);
    expect(await planHash(icon)).not.toBe(first);

    const words = newProjectPlan();
    at(words.versions, 0).data.changelog += '.';
    expect(await planHash(words)).not.toBe(first);
  });
});

describe('describeRequests', () => {
  it('lists every request, its data and files, and shows only the token’s ending', async () => {
    const requests = await publishRequests(newProjectPlan());
    const lines = describeRequests(requests, { tokenTail: STUB_TOKEN.slice(-4) });
    const all = lines.join('\n');
    expect(all).toContain('POST https://api.modrinth.com/v2/project');
    expect(all).toContain(`POST https://api.modrinth.com/v2/project/${NEW_PROJECT_REF}/gallery?`);
    expect(all).toContain('Sent with: Your token (ending …abcd)');
    expect(all).toContain('"is_draft": true');
    expect(all).toContain('required-resource-pack');
    expect(all).toContain('?ext=png&featured=true&title=A%20block&description=In%20Try%20it');
    expect(all).toContain(at(at(requests, 1).files, 0).sha512);
    expect(all).not.toContain(STUB_TOKEN);
    expect(describeRequests(requests, { tokenTail: 'not a tail' }).join('\n')).toContain(
      'Sent with: Your token\n',
    );
  });
});

describe('modrinthProjectOfUrl', () => {
  it('reads the project of each target’s Fabric API and GeckoLib addresses', () => {
    expect(builtInTargets.length).toBeGreaterThan(1);
    for (const { target } of builtInTargets) {
      const api = target.fabric?.apiModrinth;
      expect(api).toBeDefined();
      expect(modrinthProjectOfUrl(api?.url ?? '')).toBe('P7dR8mSH');
      if (target.geckolib !== undefined) {
        expect(modrinthProjectOfUrl(target.geckolib.url)).toBe('8BmcQJ2H');
      }
    }
    expect(builtInTargets.some(({ target }) => target.geckolib !== undefined)).toBe(true);
  });

  it('answers null for any other address', () => {
    for (const url of [
      'http://cdn.modrinth.com/data/P7dR8mSH/versions/x/y.jar',
      'https://cdn.modrinth.com.example.com/data/P7dR8mSH/versions/x/y.jar',
      'https://api.modrinth.com/data/P7dR8mSH/versions/x/y.jar',
      'https://cdn.modrinth.com/files/P7dR8mSH/y.jar',
      'https://cdn.modrinth.com/data/P7dR8mSH',
      'https://cdn.modrinth.com/data/../x/y.jar',
      'not an address',
    ]) {
      expect(modrinthProjectOfUrl(url)).toBeNull();
    }
  });
});
