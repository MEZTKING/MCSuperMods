/**
 * Adding a template to a mod (ADR 0161 D4, D7; B1458): the mod's names in the placeholders, one
 * undo step that Undo takes back byte for byte, clashes renamed with every use, CC BY's maker in
 * Credit once, and a thing that does not fit the mod's version left out and named. The templates
 * are saved from the library's examples (MSM's own pictures).
 */

import { type Project, stableStringify } from '@msm/core';
import {
  readTemplateEntries,
  type TemplateManifest,
  templateEntries,
  toPlaceholders,
} from '@msm/core/template';
import type { TargetFacts } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import { sourceRecordsOf } from '../../src/renderer/src/bring-in/add-to-mod';
import type { ProjectSession } from '../../src/renderer/src/session/project-session';
import {
  addTemplate,
  planTemplateAdd,
  templateSha512,
} from '../../src/renderer/src/templates/add-template';
import {
  elementIn,
  emptyMod,
  exampleMod,
  fitPorts,
  saveTemplate,
  TARGETS,
  thingsOf,
} from './fixture';

const AMBER_ORE = [{ id: 'demo:amber_ore', kind: 'msm:block' }];
const NOW = () => '2026-12-17T00:00:00.000Z';

/** The amber ore saved as a template from the Amber realm example. */
async function amberTemplate(licence: TemplateManifest['licence'] = 'CC-BY-4.0') {
  const { session } = await exampleMod('example_popular_amber_realm');
  const made = await saveTemplate(session, AMBER_ORE, 'amber', { details: { licence } });
  if (!made.ok) throw new Error(made.problems.map((problem) => problem.sentence).join(' '));
  const picture = await session.readAsset('demo', 'textures/block/amber_ore.png');
  return {
    template: readTemplateEntries(made.entries),
    sha512: await templateSha512(made.entries),
    picture,
  };
}

/** The mod's files as saved, without MSM's own folder (points, the trash). */
async function savedFiles(session: ProjectSession, fs: { snapshot(): Record<string, Uint8Array> }) {
  await session.flushAssetFiles();
  await session.save();
  return Object.fromEntries(
    Object.entries(fs.snapshot())
      .filter(([path]) => !path.startsWith('.msm/'))
      .map(([path, bytes]) => [path, Buffer.from(bytes).toString('base64')]),
  );
}

const targetsOf = (session: ProjectSession): TargetFacts[] =>
  (session.snapshot.project as Project).targets.map((id) => TARGETS.get(id) as TargetFacts);

describe('adding a template (ADR 0161 D4)', () => {
  it('adds it with the mod’s names as one undo step, and Undo puts the mod back byte for byte', async () => {
    const { template, sha512, picture } = await amberTemplate();
    const { session, fs } = await emptyMod();
    const namespace = session.snapshot.project?.namespaces[0]?.name as string;
    const before = await savedFiles(session, fs);
    const beforeProject = stableStringify(session.snapshot.project as never);
    const result = await addTemplate(session, {
      template,
      name: 'opal',
      targets: targetsOf(session),
      fit: fitPorts(session),
      sha512,
      now: NOW,
    });
    expect(result.leftOut).toEqual([]);
    expect(result.renamed).toEqual([]);
    const project = session.snapshot.project;
    expect(thingsOf(project).filter((line) => !line.startsWith('minecraft:pack_mcmeta'))).toEqual(
      [
        `minecraft:loot_table ${namespace}:blocks/opal_ore`,
        `minecraft:model ${namespace}:block/opal_ore`,
        `minecraft:model ${namespace}:item/opal`,
        `msm:block ${namespace}:opal_ore`,
        `msm:item ${namespace}:opal`,
      ].sort(),
    );
    const block = elementIn(project, `${namespace}:opal_ore`, 'msm:block')?.data as Record<
      string,
      unknown
    >;
    expect(block.display_name).toBe('Opal Ore');
    expect(block.loot).toBe(`${namespace}:blocks/opal_ore`);
    expect(await session.readAsset(namespace, 'textures/block/opal_ore.png')).toEqual(picture);
    expect(sourceRecordsOf(project?.settings ?? {})).toEqual([
      {
        name: 'Amber ore',
        authors: ['MSM tests'],
        licence: {
          id: 'CC-BY-4.0',
          name: 'Creative Commons Attribution 4.0 International',
          url: 'https://creativecommons.org/licenses/by/4.0/',
        },
        version: '1.0.0',
        sha512,
        fileName: 'msmtests.amber_ore-1.0.0.msmtemplate',
        kind: 'template',
        broughtIn: NOW(),
      },
    ]);
    expect(session.snapshot.undoLabel).toBe('Add Amber ore');

    expect(session.undo()).toBe(true);
    expect(stableStringify(session.snapshot.project as never)).toBe(beforeProject);
    expect(await savedFiles(session, fs)).toEqual(before);
  });

  it('renames names the mod already has, with every use, and credits the maker once', async () => {
    const { template, sha512 } = await amberTemplate();
    const { session } = await emptyMod();
    const namespace = session.snapshot.project?.namespaces[0]?.name as string;
    const request = {
      template,
      name: 'opal',
      targets: targetsOf(session),
      fit: fitPorts(session),
      sha512,
      now: NOW,
    };
    await addTemplate(session, request);
    const second = await addTemplate(session, request);
    expect(second.renamed.map((entry) => [entry.from, entry.to])).toEqual([
      [`${namespace}:block/opal_ore`, `${namespace}:block/opal_ore_2`],
      [`${namespace}:blocks/opal_ore`, `${namespace}:blocks/opal_ore_2`],
      [`${namespace}:item/opal`, `${namespace}:item/opal_2`],
      [`${namespace}:opal`, `${namespace}:opal_2`],
      [`${namespace}:opal_ore`, `${namespace}:opal_ore_2`],
    ]);
    expect(second.renamed.find((entry) => entry.to.endsWith(':opal_ore_2'))?.sentence).toBe(
      'Opal Ore is called opal_ore_2 in your mod, which already had a thing of its name.',
    );
    const project = session.snapshot.project;
    const block = elementIn(project, `${namespace}:opal_ore_2`, 'msm:block')?.data as Record<
      string,
      unknown
    >;
    expect(block.loot).toBe(`${namespace}:blocks/opal_ore_2`);
    expect(block.model).toBe(`${namespace}:block/opal_ore_2`);
    const model = elementIn(project, `${namespace}:block/opal_ore_2`, 'minecraft:model')?.data;
    expect(model).toMatchObject({ textures: { all: `${namespace}:block/opal_ore_2` } });
    const loot = stableStringify(
      elementIn(project, `${namespace}:blocks/opal_ore_2`, 'minecraft:loot_table')?.data as never,
    );
    expect(loot).toContain(`"${namespace}:opal_2"`);
    const files = project?.namespaces[0]?.assets.map((asset) => asset.path).sort();
    expect(files).toEqual([
      'textures/block/opal_ore.png',
      'textures/block/opal_ore_2.png',
      'textures/item/opal.png',
      'textures/item/opal_2.png',
    ]);
    // The first one's things are as they were.
    expect(elementIn(project, `${namespace}:opal_ore`, 'msm:block')?.data).toMatchObject({
      loot: `${namespace}:blocks/opal_ore`,
    });
    expect(sourceRecordsOf(project?.settings ?? {})).toHaveLength(1);
  });

  it('writes no credit for a CC0 template', async () => {
    const { template, sha512 } = await amberTemplate('CC0-1.0');
    const { session } = await emptyMod();
    const plan = await planTemplateAdd(session, {
      template,
      name: 'opal',
      targets: targetsOf(session),
      fit: fitPorts(session),
      sha512,
    });
    expect(plan.credit).toBeNull();
    expect(plan.added.length).toBe(5);
  });

  it('leaves out a thing that does not fit the mod’s version and names it', async () => {
    const bundle = toPlaceholders(
      {
        elements: [
          {
            id: 'demo:sprinkler_charge' as never,
            kind: 'minecraft:dispense_behavior',
            data: { item: 'demo:sprinkler' },
          },
          { id: 'demo:sprinkler' as never, kind: 'msm:item', data: { display_name: 'Sprinkler' } },
        ],
        assets: [],
      },
      'demo',
      'sprinkler',
    );
    const manifest: TemplateManifest = {
      formatVersion: 1,
      id: 'msmtests.sprinkler',
      title: 'Sprinkler',
      description: 'A made-up dispenser charge.',
      category: 'Items',
      version: '1.0.0',
      author: 'MSM tests',
      licence: 'MIT',
      madeWith: '9.9.0',
      targets: ['mc-26.4'],
      editions: ['java'],
      plugins: {},
      elements: { 'minecraft:dispense_behavior': 1, 'msm:item': 1 },
      hasScripts: false,
    };
    const entries = templateEntries(bundle, manifest, null);
    const { session } = await emptyMod('mc-26.3');
    const namespace = session.snapshot.project?.namespaces[0]?.name as string;
    const result = await addTemplate(session, {
      template: readTemplateEntries(entries),
      name: 'mist',
      targets: targetsOf(session),
      fit: fitPorts(session),
      sha512: await templateSha512(entries),
    });
    expect(result.leftOut.map((misfit) => misfit.sentence)).toEqual([
      'Mist charge is not added: it was not made for Minecraft 26.3.',
    ]);
    expect(result.added).toEqual([{ id: `${namespace}:mist`, kind: 'msm:item' }]);
    expect(
      elementIn(
        session.snapshot.project,
        `${namespace}:mist_charge`,
        'minecraft:dispense_behavior',
      ),
    ).toBeUndefined();
  });
});
