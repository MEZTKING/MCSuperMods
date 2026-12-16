/**
 * Export for Bedrock's main service (B1311; ADR 0155 D8, D9): each `bedrockExport:*` channel over
 * a made-up mod in a scratch folder, with the built-in targets' real add-on facts and tables, the
 * real assembler and fake dialogs. Nothing of Mojang's: the mod's picture is MSM's own.
 */

import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  BEDROCK_RECORD_SETTING,
  type BedrockAddonElement,
  REPORT_FILE,
  recordJson,
} from '@msm/exporters/bedrock-addon';
import type { BedrockAddonFacts, BedrockLowering } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { placeAddon } from '../src/main/bedrock-export/build';
import { type ProjectFiles, readAssets } from '../src/main/bedrock-export/plan';
import {
  type BedrockExportDeps,
  type BedrockExportService,
  createBedrockExportService,
  projectFilesOf,
} from '../src/main/platform/bedrock-export';
import { createLazyBedrockExportService } from '../src/main/platform/bedrock-export-lazy';
import {
  BEDROCK_EXPORT_RECORD_SETTING,
  type BedrockExportBuildSuccess,
  type BedrockExportRequest,
} from '../src/shared/bedrock-export';
import { makePng } from './helpers/synthetic-jar';
import { targetsWithout } from './helpers/target-with';

const UUIDS = {
  behaviour: '11111111-1111-4111-8111-111111111111',
  behaviourData: '22222222-2222-4222-8222-222222222222',
  resources: '33333333-3333-4333-8333-333333333333',
  resourcesModule: '44444444-4444-4444-8444-444444444444',
};

/** The built-in targets with Bedrock facts; the first is used where one target is enough. */
const TARGETS = builtInTargets
  .map(({ target }) => target)
  .filter((target) => target.loadBedrockAddonFacts !== undefined);
const TARGET = TARGETS[0]?.id ?? '';

const PICTURE = 'assets/ruby_mod/textures/block/ruby_block.png';

let base: string;
let root: string;
let out: string;
let opened: string[];
let shown: string[];
let chosen: () => string | null;
let services: BedrockExportService[];

function service(extra: Partial<BedrockExportDeps> = {}): BedrockExportService {
  const made = createBedrockExportService({
    currentRoot: async () => root,
    msmVersion: '1.5.32',
    dialogs: {
      saveFilePath: async () => chosen(),
      pickDirectory: async () => chosen(),
      pickExportFolder: async () => chosen(),
    },
    openPath: async (path) => {
      opened.push(path);
      return '';
    },
    showItemInFolder: (path) => {
      shown.push(path);
    },
    platform: 'linux',
    ...extra,
  });
  services.push(made);
  return made;
}

/** A made-up block's lowering: its block file, its picture and its name. */
function blockLowering(facts: BedrockAddonFacts): BedrockLowering {
  return {
    files: [
      {
        pack: 'behaviour',
        path: `${facts.paths.behaviour.blocks}/ruby_mod/ruby_block.json`,
        contents: {
          json: {
            format_version: facts.formatVersions.block,
            'minecraft:block': {
              description: { identifier: 'ruby_mod:ruby_block' },
              components: {},
            },
          },
        },
      },
    ],
    entries: [
      { kind: 'picture', list: 'terrain', name: 'ruby_mod:ruby_block', java: PICTURE },
      {
        kind: 'language',
        pack: 'resources',
        code: 'en_US',
        key: facts.languages.keys.block.replace('<identifier>', 'ruby_mod:ruby_block'),
        text: 'Ruby block',
      },
    ],
    leftOut: [
      {
        element: { id: 'ruby_mod:ruby_block', kind: 'msm:block' },
        part: 'its glow',
        reason: 'no-component',
        words: 'Its glow does not go.',
      },
    ],
  };
}

/** A request over the target's facts: the block, and a thing of another plugin's kind. */
async function requestFor(
  targetId = TARGET,
  extra: { [K in keyof BedrockExportRequest]?: BedrockExportRequest[K] | undefined } = {},
): Promise<BedrockExportRequest> {
  const answer = await service().facts({ targetId });
  if (!answer.ok) throw new Error(answer.message);
  const elements: BedrockAddonElement[] = [
    {
      element: { id: 'ruby_mod:ruby_block', kind: 'msm:block' },
      name: 'Ruby block',
      lowering: blockLowering(answer.facts),
    },
    {
      element: { id: 'other_mod:thing', kind: 'other_mod:widget' },
      leftOut: "Things made by another plugin's kinds do not go to Bedrock yet.",
    },
  ];
  const request: Record<string, unknown> = {
    targetId,
    projectName: 'Ruby Mod',
    description: 'Rubies and more.',
    elements,
    assets: [PICTURE],
    packPicture: 'assets/ruby_mod/pack.png',
    output: 'mcaddon',
    uuids: UUIDS,
    ...extra,
  };
  for (const key of Object.keys(request)) if (request[key] === undefined) delete request[key];
  return request as unknown as BedrockExportRequest;
}

async function built(answer: Awaited<ReturnType<BedrockExportService['build']>>) {
  if (!answer.ok) throw new Error(`${answer.code}: ${answer.message}`);
  return answer as BedrockExportBuildSuccess;
}

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), 'msm-bedrock-export-'));
  root = join(base, 'Ruby Mod');
  out = join(base, 'out');
  await mkdir(join(root, 'assets/ruby_mod/textures/block'), { recursive: true });
  await mkdir(out, { recursive: true });
  await writeFile(join(root, PICTURE), makePng(16, 16));
  await writeFile(join(root, 'assets/ruby_mod/pack.png'), makePng(64, 64));
  opened = [];
  shown = [];
  chosen = () => join(out, 'My rubies.mcaddon');
  services = [];
});

afterEach(async () => {
  await rm(base, { recursive: true, force: true });
});

describe('bedrockExport:facts', () => {
  it('answers each built-in target its own add-on facts, as plain data', async () => {
    expect(TARGETS.length).toBeGreaterThan(0);
    for (const target of TARGETS) {
      const answer = await service().facts({ targetId: target.id });
      expect(answer.ok).toBe(true);
      if (!answer.ok) continue;
      expect(answer.facts).toEqual(await target.loadBedrockAddonFacts?.());
      expect(structuredClone(answer.facts)).toEqual(answer.facts);
    }
  });

  it('refuses a built-in target without add-on facts, in words (ADR 0158 D9)', async () => {
    for (const { target } of targetsWithout((one) => one.loadBedrockAddonFacts)) {
      expect(await service().facts({ targetId: target.id }), target.id).toEqual({
        ok: false,
        code: 'no-facts',
        message: 'This version of Minecraft cannot export for Bedrock yet.',
      });
    }
  });

  it('refuses a target it does not know, in words', async () => {
    const answer = await service().facts({ targetId: 'mc-0.0' });
    expect(answer).toEqual({
      ok: false,
      code: 'no-facts',
      message: 'This version of Minecraft cannot export for Bedrock yet.',
    });
  });
});

describe('bedrockExport:plan', () => {
  it('says what goes on every target, writes nothing, and names the other plugin’s thing', async () => {
    for (const target of TARGETS) {
      const answer = await service().plan(await requestFor(target.id));
      if (!answer.ok) throw new Error(answer.message);
      expect(answer.plan.goesWithChanges).toEqual([
        { id: 'ruby_mod:ruby_block', kind: 'msm:block' },
      ]);
      expect(answer.plan.counts.blocks).toBe(1);
      expect(answer.plan.shared.pictures).toBe(1);
      expect(answer.plan.record?.uuids).toEqual(UUIDS);
      expect(answer.plan.leftOut).toContainEqual(
        expect.objectContaining({
          element: { id: 'other_mod:thing', kind: 'other_mod:widget' },
          words: "Things made by another plugin's kinds do not go to Bedrock yet.",
        }),
      );
    }
    expect(await readdir(out)).toEqual([]);
  });

  it('needs the project open only when it names files to read', async () => {
    const closed = service({ currentRoot: async () => null });
    const answer = await closed.plan(await requestFor());
    expect(answer).toMatchObject({ ok: false, code: 'no-project' });
    const bare = await closed.plan(
      await requestFor(TARGET, { assets: [], packPicture: undefined }),
    );
    expect(bare.ok).toBe(true);
  });
});

describe('bedrockExport:build', () => {
  it('writes one .mcaddon where the user chose, the report beside it, and returns the record', async () => {
    const answer = await built(await service().build(await requestFor()));
    expect(answer.output).toBe('mcaddon');
    expect(answer.written.map((file) => file.name)).toEqual(
      [REPORT_FILE, 'My rubies.mcaddon'].sort(),
    );
    expect((await readdir(out)).sort()).toEqual([REPORT_FILE, 'My rubies.mcaddon'].sort());
    const addon = await readFile(join(out, 'My rubies.mcaddon'));
    expect([...addon.subarray(0, 2)]).toEqual([0x50, 0x4b]);
    expect(await readFile(join(out, REPORT_FILE), 'utf8')).toBe(answer.report);
    expect(answer.record).toEqual({ uuids: UUIDS, version: [1, 0, 0] });
    expect(answer.recordJson).toEqual(recordJson(answer.record));
    expect(answer.canOpenInMinecraft).toBe(false);
    expect(JSON.stringify(answer)).not.toContain(base);
  });

  it('raises the patch on a re-export from the kept record, with the same UUIDs', async () => {
    const first = await built(await service().build(await requestFor()));
    const again = await built(
      await service().build(
        await requestFor(TARGET, { record: first.recordJson, uuids: undefined }),
      ),
    );
    expect(again.record).toEqual({ uuids: UUIDS, version: [1, 0, 1] });
  });

  it('writes nothing when the save dialog is closed', async () => {
    chosen = () => null;
    const answer = await service().build(await requestFor());
    expect(answer).toEqual({ ok: false, code: 'cancelled', message: 'Nothing was saved.' });
    expect(await readdir(out)).toEqual([]);
  });

  it('writes two .mcpack files in the chosen folder', async () => {
    chosen = () => out;
    const answer = await built(
      await service().build(await requestFor(TARGET, { output: 'mcpacks' })),
    );
    expect(answer.written.map((file) => file.name)).toEqual(
      [REPORT_FILE, 'Ruby Mod behaviour.mcpack', 'Ruby Mod resources.mcpack'].sort(),
    );
    expect((await readdir(out)).sort()).toEqual(answer.written.map((file) => file.name));
  });

  it('writes two folders, replaces an earlier export of the add-on, and never a folder of its own', async () => {
    chosen = () => out;
    const request = await requestFor(TARGET, { output: 'folders' });
    const first = await built(await service().build(request));
    expect(first.written.map((file) => file.name)).toEqual(
      [REPORT_FILE, 'Ruby Mod behaviour', 'Ruby Mod resources'].sort(),
    );
    const facts = await service().facts({ targetId: TARGET });
    const manifestPath = facts.ok ? facts.facts.paths.manifest : '';
    const manifest = JSON.parse(
      await readFile(join(out, 'Ruby Mod behaviour', ...manifestPath.split('/')), 'utf8'),
    ) as { header: { uuid: string } };
    expect(manifest.header.uuid).toBe(UUIDS.behaviour);
    // A file the earlier export did not have goes with the folder it replaced.
    await writeFile(join(out, 'Ruby Mod behaviour', 'stale.json'), '{}');
    await built(await service().build({ ...request, record: first.recordJson }));
    expect(await readdir(join(out, 'Ruby Mod behaviour'))).not.toContain('stale.json');
    expect((await readdir(out)).filter((name) => name.startsWith('.'))).toEqual([]);

    // Someone else's folder of that name stays as it is, and nothing is written.
    await rm(join(out, 'Ruby Mod resources'), { recursive: true });
    await mkdir(join(out, 'Ruby Mod resources'));
    await writeFile(join(out, 'Ruby Mod resources', 'mine.txt'), 'keep');
    await rm(join(out, REPORT_FILE));
    const refused = await service().build({ ...request, record: first.recordJson });
    expect(refused).toMatchObject({ ok: false, code: 'exists' });
    expect(refused.ok ? '' : refused.message).toContain('“Ruby Mod resources”');
    expect(await readdir(join(out, 'Ruby Mod resources'))).toEqual(['mine.txt']);
    expect(await readdir(out)).not.toContain(REPORT_FILE);
  });

  it('reads the pictures only inside the open project', async () => {
    const secret = join(base, 'secret');
    await mkdir(secret);
    await writeFile(join(secret, 'stolen.png'), makePng(16, 16));
    await symlink(
      join(secret, 'stolen.png'),
      join(root, 'assets/ruby_mod/textures/block/stolen.png'),
    );
    const files = projectFilesOf(root);
    expect(await files.read('assets/ruby_mod/textures/block/stolen.png', 1 << 20)).toBeNull();
    expect(await files.read(PICTURE, 1 << 20)).not.toBeNull();
    expect(await files.read(PICTURE, 10)).toBeNull();
    expect(files.tooLarge?.(PICTURE)).toBe(true);
  });
});

describe('the project files an add-on reads', () => {
  it('reads each path once with the .mcmeta beside a picture, and leaves out what is missing', async () => {
    const asked: string[] = [];
    const files: ProjectFiles = {
      async read(path) {
        asked.push(path);
        return path.endsWith('missing.png') ? null : new TextEncoder().encode(path);
      },
    };
    const assets = await readAssets(
      [
        'assets/a/textures/block/b.png',
        'assets/a/sounds/c.ogg',
        'assets/a/textures/block/b.png',
        'assets/a/missing.png',
      ],
      files,
    );
    expect(asked).toEqual([
      'assets/a/missing.png',
      'assets/a/missing.png.mcmeta',
      'assets/a/sounds/c.ogg',
      'assets/a/textures/block/b.png',
      'assets/a/textures/block/b.png.mcmeta',
    ]);
    expect(assets.map((asset) => asset.path)).toEqual([
      'assets/a/missing.png.mcmeta',
      'assets/a/sounds/c.ogg',
      'assets/a/textures/block/b.png',
      'assets/a/textures/block/b.png.mcmeta',
    ]);
  });

  it('refuses a file larger than an add-on takes', async () => {
    const files: ProjectFiles = { read: async () => null, tooLarge: () => true };
    await expect(readAssets(['assets/a/big.png'], files)).rejects.toThrow(/larger than/);
  });

  it('lays files only under the chosen place', () => {
    const bytes = new Uint8Array([1]);
    const extensions = { addon: '.mcaddon', pack: '.mcpack' };
    expect(() =>
      placeAddon('folders', [{ path: 'Ruby/../../evil.json', bytes }], out, extensions),
    ).toThrow(/will not write/);
    expect(() => placeAddon('folders', [{ path: '/evil.json', bytes }], out, extensions)).toThrow();
    const placed = placeAddon(
      'mcaddon',
      [
        { path: 'Ruby.mcaddon', bytes },
        { path: REPORT_FILE, bytes },
      ],
      join(out, 'x'),
      extensions,
    );
    expect(placed.writes.map((write) => write.path)).toEqual([
      join(out, 'x.mcaddon'),
      join(out, REPORT_FILE),
    ]);
  });
});

describe('bedrockExport:previewElement', () => {
  it('answers the element’s own files and lines, and writes nothing', async () => {
    const request = await requestFor();
    const answer = await service().previewElement({
      ...request,
      element: { id: 'ruby_mod:ruby_block', kind: 'msm:block' },
    });
    if (!answer.ok) throw new Error(answer.message);
    expect(answer.element).toMatchObject({ id: 'ruby_mod:ruby_block', status: 'changes' });
    const block = answer.files.find((file) => file.path.endsWith('ruby_block.json'));
    expect(block?.pack).toBe('behaviour');
    expect(block && 'text' in block ? JSON.parse(block.text) : null).toMatchObject({
      'minecraft:block': { description: { identifier: 'ruby_mod:ruby_block' } },
    });
    expect(answer.leftOut).toEqual([
      expect.objectContaining({ part: 'its glow', reason: 'no-component' }),
    ]);
    expect(await readdir(out)).toEqual([]);

    const other = await service().previewElement({
      ...request,
      element: { id: 'ruby_mod:nothing', kind: 'msm:block' },
    });
    expect(other).toMatchObject({ ok: true, element: null, files: [], leftOut: [] });
  });
});

describe('Show in folder and Open in Minecraft', () => {
  it('opens a written .mcaddon on Windows only, by the id it was given', async () => {
    const windows = service({ platform: 'win32' });
    const answer = await built(await windows.build(await requestFor()));
    expect(answer.canOpenInMinecraft).toBe(true);
    expect(await windows.openInMinecraft({ exportId: answer.exportId })).toEqual({ ok: true });
    expect(opened).toEqual([join(out, 'My rubies.mcaddon')]);
    expect(await windows.showInFolder({ exportId: answer.exportId })).toEqual({ ok: true });
    expect(shown).toEqual([join(out, 'My rubies.mcaddon')]);
    expect(await windows.openInMinecraft({ exportId: 'bedrock-99' })).toMatchObject({
      ok: false,
      code: 'unknown-export',
    });

    const linux = service();
    const there = await built(await linux.build(await requestFor()));
    expect(await linux.openInMinecraft({ exportId: there.exportId })).toMatchObject({
      ok: false,
      code: 'not-windows',
    });

    chosen = () => out;
    const folders = await built(
      await windows.build(await requestFor(TARGET, { output: 'folders' })),
    );
    expect(folders.canOpenInMinecraft).toBe(false);
    expect(await windows.openInMinecraft({ exportId: folders.exportId })).toMatchObject({
      ok: false,
      code: 'not-an-addon',
    });
    expect(opened).toHaveLength(1);
  });

  it('says so when the add-on was moved', async () => {
    const own = service();
    const answer = await built(await own.build(await requestFor()));
    await rm(join(out, 'My rubies.mcaddon'));
    expect(await own.showInFolder({ exportId: answer.exportId })).toMatchObject({
      ok: false,
      code: 'unknown-export',
    });
  });
});

describe('the lazy service', () => {
  it('loads the service on its first call and answers the same', async () => {
    const lazy = createLazyBedrockExportService({
      currentRoot: async () => root,
      msmVersion: '1.5.32',
      dialogs: { saveFilePath: async () => null, pickDirectory: async () => null },
      openPath: async () => '',
      showItemInFolder: () => undefined,
    });
    const answer = await lazy.facts({ targetId: TARGET });
    expect(answer.ok).toBe(true);
  });

  it('keeps the record under the exporter’s settings key', () => {
    expect(BEDROCK_EXPORT_RECORD_SETTING).toBe(BEDROCK_RECORD_SETTING);
  });
});
