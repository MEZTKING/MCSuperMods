/**
 * Timing of a large Bedrock pack (ADR 0151 R4, the plan's budget: 2,000 pictures within 15 s):
 * a made-up resource pack of 1,000 PNG and 1,000 TGA pictures opened by the jobs, its lists read,
 * placed and written with every TGA turned into a PNG. The full write through a session is
 * B1344's; a miss is a finding, not a failure, so the time is printed and what came in checked.
 */
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readBedrockTextureList } from '@msm/interop';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  jsonText,
  madeUpBedrockForms,
  madeUpBedrockManifest,
  madeUpTga,
  zipOf,
} from '../../../../packages/interop/test/helpers/made-up-packs';
import { makePng } from '../../../../packages/interop/test/helpers/synthetic-jar';
import { createBringInJobs } from '../../../src/main/bring-in/jobs';
import { placeBedrockPacks } from '../../../src/renderer/src/bring-in/bedrock/places';
import { addonFacts } from './facts';

let temp: string;

beforeAll(async () => {
  temp = await mkdtemp(join(tmpdir(), 'msm-bedrock-timing-'));
});

afterAll(async () => {
  await rm(temp, { recursive: true, force: true });
});

describe('bringing in a large Bedrock pack (ADR 0151 R4)', () => {
  it('opens, places and writes 2,000 pictures', { timeout: 300_000 }, async () => {
    const facts = await addonFacts();
    const f = madeUpBedrockForms(facts);
    const r = facts.paths.resources;
    const fields = facts.textures.listFields;
    const png = makePng(16, 16);
    const tga = madeUpTga(16, 16, { rle: true });
    const data: Record<string, { textures: string }> = {};
    const files: Record<string, string | Uint8Array> = {
      [facts.paths.manifest]: madeUpBedrockManifest(facts, 'resources'),
    };
    for (let index = 0; index < 2_000; index += 1) {
      const name = `thing_${index}`;
      files[`${r.blockTextures}/${name}${index % 2 === 0 ? f.png : f.tga}`] =
        index % 2 === 0 ? png : tga;
      data[name] = { textures: `${r.blockTextures}/${name}` };
    }
    files[r.terrainTextureList] = jsonText({ [fields.data]: data });
    const path = join(temp, 'large.mcpack');
    await writeFile(path, zipOf(files));

    const jobs = createBringInJobs();
    const started = performance.now();
    const answer = await jobs.run({ type: 'open', path, name: 'large.mcpack' });
    if (!answer.ok) throw new Error(answer.reason);
    const opened = answer.opened;
    const afterOpen = performance.now();
    const [list] = await jobs.run({
      type: 'read',
      handle: opened.handle,
      files: [{ path: r.terrainTextureList }],
    });
    if (!list?.ok) throw new Error('the list was not read');
    const plan = placeBedrockPacks({
      facts,
      entries: opened.entries,
      bedrock: opened.bedrock ?? { addon: false, packs: [], refused: [] },
      read: {
        '': {
          terrain: readBedrockTextureList(JSON.parse(new TextDecoder().decode(list.bytes)), facts),
        },
      },
      namespace: 'msm_large',
      listing: null,
    });
    const afterPlace = performance.now();
    await mkdir(join(temp, 'mods'));
    const written = await jobs.run({
      type: 'write',
      handle: opened.handle,
      target: join(temp, 'mods', 'Large'),
      files: [{ path: 'msm.project.json', text: '{}\n' }],
      copies: plan.pictures.map((picture) => ({
        from: picture.from,
        to: `assets/${picture.namespace}/${picture.assetPath}`,
        ...(picture.convert ? { convert: 'tga-to-png' as const } : {}),
      })),
      original: null,
    });
    const done = performance.now();
    await jobs.closeAll();
    const seconds = (ms: number) => (ms / 1000).toFixed(2);
    // The report's numbers (B1260): printed, not asserted, as the plan's budget says.
    console.log(
      `[B1260 timing] 2000 pictures: open ${seconds(afterOpen - started)} s, place ${seconds(afterPlace - afterOpen)} s, ` +
        `write ${seconds(done - afterPlace)} s, in all ${seconds(done - started)} s (budget 15 s)`,
    );
    expect(plan.pictures).toHaveLength(2_000);
    expect(written).toMatchObject({ ok: true, copied: 2_000 });
    const folder = join(temp, 'mods', 'Large', 'assets', 'msm_large', 'textures');
    const [group] = await readdir(folder);
    expect(await readdir(join(folder, group as string))).toHaveLength(2_000);
  });
});
