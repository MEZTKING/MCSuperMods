/**
 * A template's `editions` at Save (ADR 0161 D3 as found, B1450 KQ10; B1458): Export for
 * Bedrock's own plan over the template's things, the window's gather and main's plan run in
 * place over the mod's files written to a temporary folder. The mods are the library's examples
 * (MSM's own pictures).
 */

import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { Element, Project } from '@msm/core';
import type { TargetFacts } from '@msm/plugin-api';
import { afterEach, describe, expect, it } from 'vitest';
import { createBedrockExportService } from '../../src/main/platform/bedrock-export';
import { bedrockPlan, templateEditions } from '../../src/renderer/src/templates/editions';
import { gatherWithDefaults } from '../../src/renderer/src/templates/gather';
import type { BedrockExportPlatform } from '../../src/shared/bedrock-export';
import { exampleMod, TARGETS } from './fixture';

const folders: string[] = [];
afterEach(async () => {
  for (const folder of folders.splice(0)) await rm(folder, { recursive: true, force: true });
});

/** Main's `bedrockExport:*` over the mod's files written to a temporary folder. */
async function mainOver(files: Record<string, Uint8Array>): Promise<BedrockExportPlatform> {
  const root = await mkdtemp(join(tmpdir(), 'msm-b1458-'));
  folders.push(root);
  for (const [path, bytes] of Object.entries(files)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), bytes);
  }
  return createBedrockExportService({
    currentRoot: async () => root,
    msmVersion: '9.9.0',
    dialogs: {
      saveFilePath: async () => null,
      pickDirectory: async () => null,
      pickExportFolder: async () => null,
    },
    openPath: async () => '',
    showItemInFolder: () => {},
    platform: 'linux',
  });
}

const planned = (statuses: Record<string, string>) => async () =>
  Object.entries(statuses).map(([key, status]) => {
    const [kind, id] = key.split(' ') as [string, string];
    return { id, kind, status };
  });

const things = [
  { id: 'demo:a', kind: 'msm:block' },
  { id: 'demo:b', kind: 'minecraft:recipe' },
  { id: 'demo:c', kind: 'minecraft:model' },
] as unknown as Element[];
const mod = { namespaces: [{ name: 'demo', elements: [], assets: [] }] } as unknown as Project;

describe('a template’s editions (ADR 0161 D3 as found)', () => {
  it('works on Java and Bedrock when the plan leaves nothing out', async () => {
    const editions = await templateEditions(
      mod,
      things,
      planned({
        'msm:block demo:a': 'goes',
        'minecraft:recipe demo:b': 'changes',
        'minecraft:model demo:c': 'carried',
      }),
    );
    expect(editions).toEqual({
      editions: ['java', 'bedrock'],
      words: 'Java and Bedrock',
      leftOut: 0,
      total: 3,
      sentence: null,
    });
  });

  it('works on Java and says how many things Bedrock leaves out', async () => {
    const editions = await templateEditions(
      mod,
      things,
      planned({
        'msm:block demo:a': 'goes',
        'minecraft:recipe demo:b': 'left-out',
        'msm:block demo:z': 'left-out',
      }),
    );
    expect(editions.editions).toEqual(['java']);
    expect(editions.words).toBe('Java');
    expect(editions.sentence).toBe('On Bedrock, 1 of its 3 things are left out.');
  });

  it('works on Java alone when the version has no Bedrock facts or the plan fails', async () => {
    for (const plan of [async () => null, async () => Promise.reject(new Error('No.'))]) {
      const editions = await templateEditions(mod, things, plan);
      expect(editions.editions).toEqual(['java']);
      expect(editions.sentence).toBeNull();
    }
  });

  it('asks main’s plan through Export for Bedrock’s gather, with the mod’s pictures', async () => {
    const { session, fs, project } = await exampleMod('example_popular_amber_realm');
    await session.save();
    const platform = await mainOver(fs.snapshot());
    const target = TARGETS.get(project.targets[0] as string) as TargetFacts;
    const plan = bedrockPlan(platform, {
      target,
      kindOf: (kind) => session.registry.get(kind),
      isPluginKind: () => false,
    });
    const gathered = gatherWithDefaults(project, [{ id: 'demo:amber_ore', kind: 'msm:block' }]);
    const editions = await templateEditions(project, gathered.elements, plan);
    expect(editions).toEqual({
      editions: ['java', 'bedrock'],
      words: 'Java and Bedrock',
      leftOut: 0,
      total: 5,
      sentence: null,
    });
    // A world of its own has no Bedrock form: Java alone, and the card says so.
    const realm = gatherWithDefaults(project, [
      { id: 'demo:amber_realm', kind: 'minecraft:dimension' },
    ]);
    const java = await templateEditions(project, realm.elements, plan);
    expect(java.editions).toEqual(['java']);
    expect(java.sentence).toBe(
      `On Bedrock, ${java.leftOut} of its ${realm.elements.length} things are left out.`,
    );
    expect(java.leftOut).toBeGreaterThan(0);
    // A version without Bedrock facts answers Java alone.
    const none = bedrockPlan(
      {
        ...platform,
        facts: async () => ({ ok: false, code: 'no-facts', message: 'No.' }),
      } as never,
      { target: { ...target, id: 'mc-99.0' }, kindOf: () => undefined, isPluginKind: () => false },
    );
    expect((await templateEditions(project, gathered.elements, none)).editions).toEqual(['java']);
  });
});
