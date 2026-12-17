/**
 * The project's Bedrock plan in main (ADR 0160 D3, D7; B1432): `bedrockExport:projectPlan` over
 * a made-up mod in a scratch folder with the built-in targets' real facts and the real assembler
 * (a change of one element changes its counts, the lines keep `at` and `section`, the identifier
 * lines), MSM's own Bedrock sample (the counts equal the export dialog's plan), and the asset
 * reads' cache (a changed picture read again, an unchanged one not). Nothing of Mojang's.
 */
import { mkdir, mkdtemp, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { BedrockAddonElement, BedrockAddonPlan } from '@msm/exporters/bedrock-addon';
import type { BedrockAddonFacts, BedrockLowering } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createAssetReadCache,
  type FileStamp,
  type ProjectFiles,
  readAssets,
} from '../src/main/bedrock-export/plan';
import { summarise } from '../src/main/bedrock-export/project-plan';
import {
  type BedrockExportService,
  createBedrockExportService,
  projectFilesOf,
} from '../src/main/platform/bedrock-export';
import { createLazyBedrockExportService } from '../src/main/platform/bedrock-export-lazy';
import type { BedrockExportRequest } from '../src/shared/bedrock-export';
import { checkTool, sampleRequest } from './helpers/bedrock-plan-projects';
import { makePng } from './helpers/synthetic-jar';

const TARGETS = builtInTargets
  .map(({ target }) => target)
  .filter((target) => target.loadBedrockAddonFacts !== undefined);
const TARGET = TARGETS[0]?.id ?? '';

const PICTURE = 'assets/ruby_mod/textures/block/ruby_block.png';

let base: string;
let root: string;

function service(currentRoot: () => string | null = () => root): BedrockExportService {
  const refuse = async () => null;
  return createBedrockExportService({
    currentRoot: async () => currentRoot(),
    msmVersion: '1.5.32',
    dialogs: { saveFilePath: refuse, pickDirectory: refuse, pickExportFolder: refuse },
    openPath: async () => '',
    showItemInFolder: () => undefined,
    platform: 'linux',
  });
}

function block(facts: BedrockAddonFacts, id: string, leftOut: BedrockLowering['leftOut'] = []) {
  const name = id.split(':')[1] as string;
  return {
    element: { id, kind: 'msm:block' },
    name,
    lowering: {
      files: [
        {
          pack: 'behaviour',
          path: `${facts.paths.behaviour.blocks}/ruby_mod/${name}.json`,
          contents: {
            json: {
              format_version: facts.formatVersions.block,
              'minecraft:block': { description: { identifier: id }, components: {} },
            },
          },
        },
      ],
      entries: [{ kind: 'picture', list: 'terrain', name: id, java: PICTURE }],
      leftOut,
    },
  } satisfies BedrockAddonElement;
}

async function requestOf(elements: BedrockAddonElement[]): Promise<BedrockExportRequest> {
  return {
    targetId: TARGET,
    projectName: 'Ruby Mod',
    description: 'Rubies.',
    elements,
    assets: [PICTURE],
    output: 'mcaddon',
  };
}

async function factsOf(made: BedrockExportService): Promise<BedrockAddonFacts> {
  const answer = await made.facts({ targetId: TARGET });
  if (!answer.ok) throw new Error(answer.message);
  return answer.facts;
}

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), 'msm-bedrock-project-plan-'));
  root = join(base, 'Ruby Mod');
  await mkdir(join(root, 'assets/ruby_mod/textures/block'), { recursive: true });
  await writeFile(join(root, PICTURE), makePng(16, 16));
});

afterEach(async () => {
  await rm(base, { recursive: true, force: true });
});

describe('bedrockExport:projectPlan', () => {
  it('says the plan by element, and a change of one element changes its counts', async () => {
    const made = service();
    const facts = await factsOf(made);
    const first = await made.projectPlan(
      await requestOf([block(facts, 'ruby_mod:ruby_block'), block(facts, 'ruby_mod:jade_block')]),
    );
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.plan.counts).toEqual({ goes: 2, changes: 0, leftOut: 0, carried: 0 });
    expect(first.plan.elements.map((element) => [element.id, element.status])).toEqual([
      ['ruby_mod:jade_block', 'goes'],
      ['ruby_mod:ruby_block', 'goes'],
    ]);
    expect(first.plan.bedrockVersion).toMatch(/^\d+\.\d+$/);
    expect(first.plan.ms).toBeGreaterThanOrEqual(0);
    expect(structuredClone(first.plan)).toEqual(first.plan);

    // The ruby block now has a part Bedrock leaves out, at a place in its data.
    const second = await made.projectPlan(
      await requestOf([
        block(facts, 'ruby_mod:ruby_block', [
          {
            element: { id: 'ruby_mod:ruby_block', kind: 'msm:block' },
            part: 'its ageing',
            reason: 'no-component',
            words: 'Bedrock has no ageing for blocks.',
            at: '/components/msm:ageing',
          },
        ]),
        block(facts, 'ruby_mod:jade_block'),
      ]),
    );
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(second.plan.counts).toEqual({ goes: 1, changes: 1, leftOut: 0, carried: 0 });
    const ruby = second.plan.elements.find((element) => element.id === 'ruby_mod:ruby_block');
    expect(ruby?.status).toBe('changes');
    expect(ruby?.lines).toEqual([
      {
        part: 'its ageing',
        reason: 'no-component',
        words: 'Bedrock has no ageing for blocks.',
        at: '/components/msm:ageing',
      },
    ]);
    expect(second.plan.elements.find((e) => e.id === 'ruby_mod:jade_block')?.lines).toEqual([]);
  });

  it('lists the identifier lines: a name Bedrock changes and two things of one Bedrock name', async () => {
    const made = service();
    const facts = await factsOf(made);
    const answer = await made.projectPlan(
      await requestOf([
        block(facts, 'ruby_mod:gems/ruby'),
        block(facts, 'ruby_mod:same'),
        { ...block(facts, 'ruby_mod:same'), element: { id: 'ruby_mod:Same', kind: 'msm:block' } },
      ]),
    );
    expect(answer.ok).toBe(true);
    if (!answer.ok) return;
    const reasons = answer.plan.identifiers.map((line) => [line.element.id, line.reason]);
    expect(reasons).toContainEqual(['ruby_mod:gems/ruby', 'identifier-changed']);
    expect(answer.plan.identifiers.every((line) => line.reason.startsWith('identifier-'))).toBe(
      true,
    );
    expect(answer.plan.counts.goes + answer.plan.counts.changes).toBeGreaterThan(0);
  });

  it('refuses a target without Bedrock facts and a mod not open, in words', async () => {
    const made = service(() => null);
    const facts = await factsOf(made);
    expect(await made.projectPlan({ ...(await requestOf([])), targetId: 'mc-0.0' })).toEqual({
      ok: false,
      code: 'no-facts',
      message: 'This version of Minecraft cannot export for Bedrock yet.',
    });
    const answer = await made.projectPlan(await requestOf([block(facts, 'ruby_mod:ruby_block')]));
    expect(answer.ok === false && answer.code).toBe('no-project');
  });

  it('is served by the lazy service', async () => {
    const refuse = async () => null;
    const lazy = createLazyBedrockExportService({
      currentRoot: async () => root,
      msmVersion: '1.5.32',
      dialogs: { saveFilePath: refuse, pickDirectory: refuse },
      openPath: async () => '',
      showItemInFolder: () => undefined,
    });
    const answer = await lazy.projectPlan(await requestOf([]));
    expect(answer.ok).toBe(true);
  });

  it("gives the sample the export dialog's counts on every target with Bedrock facts", async () => {
    const tool = await checkTool();
    for (const target of TARGETS) {
      const { request, folder } = await sampleRequest(tool, target.id);
      const made = service(() => folder);
      const [card, editor] = await Promise.all([made.plan(request), made.projectPlan(request)]);
      if (!card.ok || !editor.ok) throw new Error('no plan');
      const plan: BedrockAddonPlan = card.plan;
      expect(editor.plan.counts, target.id).toEqual({
        goes: plan.goes.length,
        changes: plan.goesWithChanges.length,
        leftOut: plan.elements.filter((element) => element.status === 'left-out').length,
        carried: plan.elements.filter((element) => element.status === 'carried').length,
      });
      expect(editor.plan.counts.goes + editor.plan.counts.changes).toBeGreaterThan(20);
      const lines = editor.plan.elements.flatMap((element) => element.lines).length;
      expect(lines + editor.plan.others.length, target.id).toBe(plan.leftOut.length);
      // Summarised again from the card's plan, the editor's answer is the same but the time.
      expect({ ...summarise(plan, 0), ms: 0 }).toEqual({ ...editor.plan, ms: 0 });
    }
  });
});

/** Files of a made-up project whose reads and stamps are counted. */
function countedFiles(contents: Map<string, { bytes: Uint8Array; modified: number }>) {
  const reads: string[] = [];
  const files: ProjectFiles = {
    async read(path, max) {
      reads.push(path);
      const file = contents.get(path);
      if (file === undefined || file.bytes.byteLength > max) return null;
      return file.bytes;
    },
    async stamp(path): Promise<FileStamp | null> {
      const file = contents.get(path);
      return file === undefined ? null : { size: file.bytes.byteLength, modified: file.modified };
    },
  };
  return { files, reads };
}

describe('the asset reads’ cache', () => {
  const A = 'assets/ruby/textures/block/a.png';
  const B = 'assets/ruby/sounds/b.ogg';

  it('reads a file again only when its size or modified time changed', async () => {
    const contents = new Map([
      [A, { bytes: new Uint8Array([1, 2, 3]), modified: 10 }],
      [B, { bytes: new Uint8Array([4, 5]), modified: 10 }],
    ]);
    const { files, reads } = countedFiles(contents);
    const cache = createAssetReadCache();
    const round = async () => {
      const assets = await readAssets([A, B], cache.begin('/ruby', files));
      cache.end();
      return assets;
    };
    await round();
    expect(reads.sort()).toEqual([A, B].sort());
    reads.length = 0;
    await round();
    expect(reads).toEqual([]);
    expect(cache.size).toBe(2);
    expect(cache.bytes).toBe(5);
    // A picture saved again: same size, later time.
    contents.set(A, { bytes: new Uint8Array([9, 9, 9]), modified: 11 });
    const third = await round();
    expect(reads).toEqual([A]);
    expect(third.find((asset) => asset.path === A)?.bytes).toEqual(new Uint8Array([9, 9, 9]));
    // A sound of another size, same time.
    reads.length = 0;
    contents.set(B, { bytes: new Uint8Array([4, 5, 6]), modified: 10 });
    await round();
    expect(reads).toEqual([B]);
  });

  it('lets go of a file no round asked for, a file taken away, and everything for another project', async () => {
    const contents = new Map([
      [A, { bytes: new Uint8Array([1]), modified: 1 }],
      [B, { bytes: new Uint8Array([2]), modified: 1 }],
    ]);
    const { files, reads } = countedFiles(contents);
    const cache = createAssetReadCache();
    await readAssets([A, B], cache.begin('/ruby', files));
    cache.end();
    await readAssets([A], cache.begin('/ruby', files));
    cache.end();
    expect(cache.size).toBe(1);
    contents.delete(A);
    expect(await readAssets([A], cache.begin('/ruby', files))).toEqual([]);
    cache.end();
    expect(cache.size).toBe(0);
    contents.set(A, { bytes: new Uint8Array([1]), modified: 1 });
    await readAssets([A], cache.begin('/ruby', files));
    reads.length = 0;
    await readAssets([A], cache.begin('/jade', files));
    expect(reads).toEqual([A]);
  });

  it('keeps at most its bytes, says a file too large, and passes files without stamps through', async () => {
    const contents = new Map([[A, { bytes: new Uint8Array(8), modified: 1 }]]);
    const { files, reads } = countedFiles(contents);
    const small = createAssetReadCache(4);
    await readAssets([A], small.begin('/ruby', files));
    await readAssets([A], small.begin('/ruby', files));
    expect(reads).toEqual([A, A]);
    expect(small.size).toBe(0);
    const cached = createAssetReadCache().begin('/ruby', files);
    expect(await cached.read(A, 4)).toBeNull();
    expect(cached.tooLarge?.(A)).toBe(true);
    await expect(
      readAssets([A], { ...cached, read: (path) => cached.read(path, 4) }),
    ).rejects.toThrow(/larger than MCSuperMods puts in an add-on/);
    const plain: ProjectFiles = { read: files.read };
    expect(createAssetReadCache().begin('/ruby', plain)).toBe(plain);
  });

  it("keys the project's real files by size and modified time", async () => {
    const path = join(root, PICTURE);
    // A whole second, so the time set back below is the same to the nanosecond.
    const mtime = new Date(Math.floor(Date.now() / 1000) * 1000 - 60_000);
    await utimes(path, mtime, mtime);
    const cache = createAssetReadCache();
    const read = async () => {
      const files = cache.begin(root, projectFilesOf(root));
      const bytes = await files.read(PICTURE, 1024 * 1024);
      cache.end();
      return bytes;
    };
    const first = await read();
    // Other bytes of the same size with the old time: the cache does not read it again.
    const other = makePng(16, 16);
    other[other.length - 1] = (other[other.length - 1] as number) ^ 0xff;
    await writeFile(path, other);
    await utimes(path, mtime, mtime);
    expect(await read()).toEqual(first);
    // Saved again later: read again.
    const later = new Date(mtime.getTime() + 5000);
    await utimes(path, later, later);
    expect(await read()).toEqual(other);
    expect(await projectFilesOf(root).stamp?.('assets/../../outside.png')).toBeNull();
    expect(await projectFilesOf(root).stamp?.('assets/ruby_mod')).toBeNull();
  });
});
