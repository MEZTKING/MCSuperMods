/**
 * Bedrock packs in the bring-in process (ADR 0151 R4, B1260): the open job opens a Bedrock pack
 * and an add-on (a `.mcpack` inside read one level deep, inside D2's limits counted together),
 * the read job answers a file inside a `.mcpack`, and the write job turns a TGA into a PNG and
 * writes a flipbook's sidecar. MSM's own made-up packs only.
 */
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import { readPngHeader } from '@msm/interop';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  inFolder,
  madeUpBedrockBehaviourPack,
  madeUpBedrockForms,
  madeUpBedrockResourcePack,
  madeUpPixel,
  madeUpTga,
  zipOf,
} from '../../../../packages/interop/test/helpers/made-up-packs';
import { type BringInJobs, createBringInJobs } from '../../../src/main/bring-in/jobs';
import type { BringInOpened } from '../../../src/shared/bring-in';
import { addonFacts } from './facts';

let temp: string;
const made: BringInJobs[] = [];

function newJobs(options: Parameters<typeof createBringInJobs>[0] = {}): BringInJobs {
  const jobs = createBringInJobs(options);
  made.push(jobs);
  return jobs;
}

beforeEach(async () => {
  temp = await mkdtemp(join(tmpdir(), 'msm-bring-in-bedrock-'));
});

afterEach(async () => {
  for (const jobs of made.splice(0)) await jobs.closeAll();
  await rm(temp, { recursive: true, force: true });
});

async function fileOf(name: string, bytes: Uint8Array): Promise<string> {
  const path = join(temp, name);
  await writeFile(path, bytes);
  return path;
}

async function openedOf(jobs: BringInJobs, path: string, name: string): Promise<BringInOpened> {
  const answer = await jobs.run({ type: 'open', path, name });
  if (!answer.ok) throw new Error(`expected an opened pack, got: ${answer.reason}`);
  return answer.opened;
}

const PROJECT = { path: 'msm.project.json', text: '{}\n' };

describe('the open job and Bedrock packs (ADR 0151 R4)', () => {
  it('opens a Bedrock resource pack inside one folder and names it from its manifest', async () => {
    const facts = await addonFacts();
    const files = inFolder('MSM looks', madeUpBedrockResourcePack(facts));
    const jobs = newJobs();
    const pack = await openedOf(jobs, await fileOf('looks.mcpack', zipOf(files)), 'looks.mcpack');
    expect(pack.identity.kind).toBe('bedrock-pack');
    expect(pack.rootPrefix).toBe('MSM looks/');
    expect(pack.mod).toBeNull();
    expect(pack.packMeta).toBeNull();
    expect(pack.bedrock).toEqual({
      addon: false,
      packs: [
        {
          folder: '',
          from: 'folder',
          name: 'MSM made-up looks',
          description: 'Made up by MSM for its tests',
          uuid: expect.any(String),
          version: '1.2.3',
          minEngineVersion: facts.minEngineVersion.join('.'),
          moduleTypes: [facts.manifest.modules.resources],
          authors: [],
          generatedWith: [],
        },
      ],
      refused: [],
    });
    expect(pack.entries.map((entry) => entry.path)).toContain(facts.paths.manifest);
    expect(pack.originalKeepable).toBe(true);
    expect(jobs.handles()).toHaveLength(1);
  });

  it('opens an add-on of two .mcpack files, lists their files below them and reads one', async () => {
    const facts = await addonFacts();
    const ending = facts.paths.extensions.pack;
    const addon = zipOf({
      [`Looks${ending}`]: zipOf(madeUpBedrockResourcePack(facts)),
      [`Rules${ending}`]: zipOf(madeUpBedrockBehaviourPack(facts)),
    });
    const jobs = newJobs();
    const name = `made-up${facts.paths.extensions.addon}`;
    const pack = await openedOf(jobs, await fileOf(name, addon), name);
    expect(pack.identity.kind).toBe('bedrock-pack');
    expect(pack.bedrock?.addon).toBe(true);
    expect(pack.bedrock?.packs.map((one) => [one.folder, one.from])).toEqual([
      [`Looks${ending}/`, 'mcpack'],
      [`Rules${ending}/`, 'mcpack'],
    ]);
    const paths = pack.entries.map((entry) => entry.path);
    expect(paths).not.toContain(`Looks${ending}`);
    const lang = `Looks${ending}/${facts.paths.texts}/${madeUpBedrockForms(facts).english}${facts.paths.extensions.lang}`;
    expect(paths).toContain(lang);
    expect(pack.entries.every((entry) => !entry.nested)).toBe(true);
    const [answer] = await jobs.run({ type: 'read', handle: pack.handle, files: [{ path: lang }] });
    expect(answer?.ok && new TextDecoder().decode(answer.bytes)).toContain('Soft stone');
  });

  it('refuses an add-on over the limits counted together, and nothing known', async () => {
    const facts = await addonFacts();
    const ending = facts.paths.extensions.pack;
    const addon = zipOf({
      [`Looks${ending}`]: zipOf(madeUpBedrockResourcePack(facts)),
      [`Rules${ending}`]: zipOf(madeUpBedrockBehaviourPack(facts)),
    });
    const limited = newJobs({ limits: { maxEntries: 12 } });
    const answer = await limited.run({
      type: 'open',
      path: await fileOf('limited.zip', addon),
      name: 'limited.zip',
    });
    expect(answer).toMatchObject({ ok: false, kind: null });
    if (!answer.ok) expect(answer.reason).toMatch(/more than 12 files/);
    const loose = await newJobs().run({
      type: 'open',
      path: await fileOf('loose.zip', zipOf({ 'notes.txt': 'MSM made-up words' })),
      name: 'loose.zip',
    });
    expect(loose).toMatchObject({ ok: false, kind: 'unknown' });
  });

  it('says it cannot read a Bedrock pack when the facts are not there', async () => {
    const facts = await addonFacts();
    const answer = await newJobs({ bedrockFacts: async () => null }).run({
      type: 'open',
      path: await fileOf('looks.zip', zipOf(madeUpBedrockResourcePack(facts))),
      name: 'looks.zip',
    });
    expect(answer).toEqual({
      ok: false,
      kind: 'bedrock-pack',
      reason: 'This is a Bedrock pack, but MSM could not read it.',
    });
  });
});

describe('the write job and Bedrock pictures (ADR 0151 R4)', () => {
  it('turns a TGA into a PNG, writes a flipbook sidecar and leaves out a TGA it cannot read', async () => {
    const facts = await addonFacts();
    const f = madeUpBedrockForms(facts);
    const blocks = facts.paths.resources.blockTextures;
    const files = {
      ...madeUpBedrockResourcePack(facts),
      [`${blocks}/big${f.tga}`]: madeUpTga(3, 2, { rle: true, depth: 24 }),
      [`${blocks}/grey${f.tga}`]: madeUpTga(2, 2, { imageType: 3 }),
    };
    const jobs = newJobs();
    const pack = await openedOf(jobs, await fileOf('looks.zip', zipOf(files)), 'looks.zip');
    const parent = join(temp, 'mods');
    await mkdir(parent);
    const answer = await jobs.run({
      type: 'write',
      handle: pack.handle,
      target: join(parent, 'Looks'),
      files: [
        PROJECT,
        {
          path: `assets/msm_made_up/textures/block/glow_stone_msm${f.png}.mcmeta`,
          text: '{"animation":{"frametime":4}}\n',
        },
      ],
      copies: [
        {
          from: `${blocks}/big${f.tga}`,
          to: `assets/msm_made_up/textures/block/big${f.png}`,
          convert: 'tga-to-png',
        },
        {
          from: `${blocks}/grey${f.tga}`,
          to: `assets/msm_made_up/textures/block/grey${f.png}`,
          convert: 'tga-to-png',
        },
        {
          from: `${blocks}/glow_stone_msm${f.png}`,
          to: `assets/msm_made_up/textures/block/glow_stone_msm${f.png}`,
        },
      ],
      original: null,
    });
    expect(answer).toMatchObject({ ok: true, files: 2, copied: 2 });
    if (!answer.ok) return;
    expect(answer.leftOut).toEqual([
      {
        to: `assets/msm_made_up/textures/block/grey${f.png}`,
        reason: expect.stringContaining('greyscale'),
      },
    ]);
    const folder = join(parent, 'Looks', 'assets', 'msm_made_up', 'textures', 'block');
    expect((await readdir(folder)).sort()).toEqual([
      `big${f.png}`,
      `glow_stone_msm${f.png}`,
      `glow_stone_msm${f.png}.mcmeta`,
    ]);
    const png = new Uint8Array(await readFile(join(folder, `big${f.png}`)));
    expect(readPngHeader(png)).toMatchObject({ width: 3, height: 2, bitDepth: 8, colorType: 6 });
    // The pixels, rows from the top: MSM's writer stores one IDAT without filters.
    const view = new DataView(png.buffer, png.byteOffset);
    const idatLength = view.getUint32(33);
    const raw = inflateSync(png.subarray(41, 41 + idatLength));
    for (let y = 0; y < 2; y += 1) {
      for (let x = 0; x < 3; x += 1) {
        const at = y * (3 * 4 + 1) + 1 + x * 4;
        const [r, g, b] = madeUpPixel(x, y);
        expect([...raw.subarray(at, at + 4)]).toEqual([r, g, b, 255]);
      }
    }
  });

  it('still refuses any other text file below assets', async () => {
    const facts = await addonFacts();
    const jobs = newJobs();
    const pack = await openedOf(
      jobs,
      await fileOf('looks.zip', zipOf(madeUpBedrockResourcePack(facts))),
      'looks.zip',
    );
    await mkdir(join(temp, 'mods'));
    const answer = await jobs.run({
      type: 'write',
      handle: pack.handle,
      target: join(temp, 'mods', 'Looks'),
      files: [PROJECT, { path: 'assets/msm_made_up/x.json', text: '{}' }],
      copies: [],
      original: null,
    });
    expect(answer.ok).toBe(false);
    expect(await readdir(join(temp, 'mods'))).toEqual([]);
  });
});
