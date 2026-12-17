/**
 * The template's check (ADR 0161 D3, D4; B1458): at Save, the placeholders, the references
 * rebuilt under other names and lowering on the mod's versions, refused in words; at adding, the
 * four fit steps in order. The mods are the library's examples (MSM's own pictures).
 */

import { createHash } from 'node:crypto';
import type { Problem, Reference } from '@msm/core';
import { fromPlaceholders, readTemplateEntries } from '@msm/core/template';
import type { ContentBundle, ElementTemplate, TargetFacts } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import {
  bundleProject,
  checkTemplate,
  kindSupportsFrom,
  templateFit,
} from '../../src/renderer/src/templates/check';
import { assetId } from '../../src/renderer/src/templates/gather';
import { checkPorts, exampleMod, fitPorts, saveTemplate, TARGETS } from './fixture';

const AMBER_ORE = [{ id: 'demo:amber_ore', kind: 'msm:block' }];
const target = (id: string) => TARGETS.get(id) as TargetFacts;
const sha256 = (entries: readonly { path: string; bytes: Uint8Array }[]) => {
  const hash = createHash('sha256');
  for (const entry of entries) hash.update(entry.path).update(entry.bytes);
  return hash.digest('hex');
};

/** The references to the mod's own things that resolve, as `from -> to`. */
async function resolvedOwn(
  bundle: ContentBundle,
  namespace: string,
  ports: ReturnType<typeof checkPorts>,
): Promise<string[]> {
  const known = new Set([
    ...bundle.elements.map((entry) => entry.id),
    ...bundle.assets.map(assetId),
  ]);
  const references = await ports.references(bundleProject(bundle, []));
  return references
    .filter((reference) => reference.to.startsWith(`${namespace}:`) && known.has(reference.to))
    .map((reference) => `${reference.from} -> ${reference.to}`)
    .sort();
}

describe('the check at Save (ADR 0161 D3 as found)', () => {
  it('saves a block with its item, loot table and pictures, the same bytes each time', async () => {
    const { session } = await exampleMod('example_popular_amber_realm');
    const made = await saveTemplate(session, AMBER_ORE, 'amber');
    if (!made.ok) throw new Error(made.problems.map((problem) => problem.sentence).join(' '));
    expect(made.problems).toEqual([]);
    expect(made.manifest).toMatchObject({
      targets: ['mc-26.4'],
      editions: ['java'],
      hasScripts: false,
      elements: { 'minecraft:loot_table': 1, 'minecraft:model': 2, 'msm:block': 1, 'msm:item': 1 },
    });
    expect(made.entries.map((entry) => entry.path)).toContain(
      'elements/{{namespace}}/msm/block/{{name}}_ore.json',
    );
    expect(made.entries.map((entry) => entry.path)).toContain(
      'assets/{{namespace}}/textures/block/{{name}}_ore.png',
    );
    const again = await saveTemplate(session, AMBER_ORE, 'amber');
    if (!again.ok) throw new Error('The second save was refused.');
    expect(sha256(again.entries)).toBe(sha256(made.entries));
  });

  it('keeps every reference between its things once added under another namespace and name', async () => {
    const { session, project } = await exampleMod('example_popular_amber_realm');
    const ports = checkPorts(session);
    const made = await saveTemplate(session, AMBER_ORE, 'amber');
    if (!made.ok) throw new Error('Refused.');
    const read = readTemplateEntries(made.entries);
    const added = fromPlaceholders(read.bundle, 'gems', 'opal');
    expect(added.elements.map((entry) => entry.id).sort()).toEqual([
      'gems:block/opal_ore',
      'gems:blocks/opal_ore',
      'gems:item/opal',
      'gems:opal',
      'gems:opal_ore',
    ]);
    const before = await resolvedOwn(fromPlaceholders(read.bundle, 'demo', 'amber'), 'demo', ports);
    const after = await resolvedOwn(added, 'gems', ports);
    expect(before.length).toBeGreaterThan(0);
    expect(after).toEqual(
      before.map((line) => line.replaceAll('demo:', 'gems:').replaceAll('amber', 'opal')).sort(),
    );
    expect(after).toContain('gems:opal_ore -> gems:blocks/opal_ore');
    expect(after).toContain('gems:blocks/opal_ore -> gems:opal');
    expect(project.namespaces[0]?.name).toBe('demo');
  });

  it('marks a template with a function as having scripts', async () => {
    const { session } = await exampleMod('example_popular_amber_realm');
    const made = await saveTemplate(
      session,
      [{ id: 'demo:amber_realm/travel', kind: 'minecraft:function' }],
      'amber_realm',
    );
    if (!made.ok) throw new Error(made.problems.map((problem) => problem.sentence).join(' '));
    expect(made.manifest.hasScripts).toBe(true);
  });

  it('refuses a template one of whose names stops being found under other names', async () => {
    const { session } = await exampleMod('example_popular_amber_realm');
    const ports = checkPorts(session);
    // A use the placeholders would not move, as one the rule missed would be: the loot table's
    // reference keeps the mod's own name after the template is added elsewhere.
    const references = async (project: Parameters<typeof ports.references>[0]) =>
      (await ports.references(project)).map(
        (reference): Reference =>
          reference.from.endsWith(':amber_ore') && reference.to.endsWith(':blocks/amber_ore')
            ? reference
            : reference.from.endsWith(':msm_probe_ore') &&
                reference.to.endsWith(':blocks/msm_probe_ore')
              ? { ...reference, to: 'demo:blocks/amber_ore' }
              : reference,
      );
    const project = session.snapshot.project;
    if (project === null) throw new Error('No mod.');
    const { gatherWithDefaults, templateBundle } = await import(
      '../../src/renderer/src/templates/gather'
    );
    const bundle = await templateBundle(gatherWithDefaults(project, AMBER_ORE), (ns, path) =>
      session.readAsset(ns, path),
    );
    const check = await checkTemplate(
      { bundle, namespace: 'demo', name: 'amber', targets: [target('mc-26.4')] },
      { ...ports, references },
    );
    expect(check.problems).toEqual([
      {
        severity: 'error',
        sentence:
          'Amber Ore refers to demo:blocks/amber_ore, which would not be found once the template is added to another mod.',
        element: { id: 'demo:amber_ore', kind: 'msm:block' },
      },
    ]);
  });

  it('refuses a thing that does not work on one of the mod’s versions, in words', async () => {
    const { session } = await exampleMod('example_popular_amber_realm');
    const ports = checkPorts(session);
    const lower = async (): Promise<Problem[]> => [
      {
        severity: 'error',
        code: 'made-up.refused',
        message: 'msm_template_check:msm_probe_ore has no form here.',
        elementId: 'msm_template_check:msm_probe_ore' as never,
        elementKind: 'msm:block',
      },
    ];
    const check = await checkTemplate(
      {
        bundle: {
          elements: [{ id: 'demo:amber_ore' as never, kind: 'msm:block', data: {} }],
          assets: [],
        },
        namespace: 'demo',
        name: 'amber',
        targets: [target('mc-1.21.11')],
      },
      { ...ports, lower },
    );
    expect(check.problems.map((problem) => problem.sentence)).toEqual([
      'Amber ore does not work on Minecraft 1.21.11: demo:amber_ore has no form here.',
    ]);
  });

  it('refuses a source that already holds a placeholder, in words', async () => {
    const { session } = await exampleMod('example_popular_amber_realm');
    const check = await checkTemplate(
      {
        bundle: {
          elements: [{ id: 'demo:odd' as never, kind: 'msm:item', data: { name: '{{name}}' } }],
          assets: [],
        },
        namespace: 'demo',
        name: 'odd',
        targets: [target('mc-26.4')],
      },
      checkPorts(session),
    );
    expect(check.placeheld).toBeNull();
    expect(check.problems[0]?.sentence).toMatch(/^The template cannot be used: /);
  });
});

describe('fit on the mod’s version (ADR 0161 D4 as found)', () => {
  const thing = (id: string, kind: string, data: unknown = {}) => ({
    id: id as never,
    kind,
    data: data as never,
  });

  it('names a thing whose kind MCSuperMods does not have', async () => {
    const { session } = await exampleMod('example_popular_amber_realm');
    const misfits = await templateFit(
      { elements: [thing('demo:x', 'made_up:thing')], assets: [] },
      ['mc-26.4'],
      [target('mc-26.4')],
      fitPorts(session),
    );
    expect(misfits.map((misfit) => [misfit.step, misfit.sentence])).toEqual([
      ['kind', 'X is not added: it needs a plugin this copy of MCSuperMods does not have.'],
    ]);
  });

  it('names a thing not checked on the version whose kind does not work there', async () => {
    const { session } = await exampleMod('example_popular_amber_realm');
    const ports = {
      ...fitPorts(session),
      kindSupports: kindSupportsFrom([
        { id: 'made', kind: 'msm:item', supports: (facts: TargetFacts) => facts.id !== 'mc-26.3' },
      ] as unknown as ElementTemplate[]),
    };
    const bundle = {
      elements: [thing('demo:gem', 'msm:item', { display_name: 'Gem' })],
      assets: [],
    };
    const off = await templateFit(bundle, ['mc-26.4'], [target('mc-26.3')], ports);
    expect(off.map((misfit) => [misfit.step, misfit.sentence])).toEqual([
      ['target', 'Gem is not added: it was not made for Minecraft 26.3.'],
    ]);
    // Checked on that version, it is the lowering that decides.
    const checked = await templateFit(bundle, ['mc-26.3'], [target('mc-26.3')], ports);
    expect(checked.map((misfit) => misfit.step)).not.toContain('target');
  });

  it('names a thing whose data folder is newer than the version', async () => {
    const { session } = await exampleMod('example_popular_amber_realm', 'mc-26.3');
    const misfits = await templateFit(
      { elements: [thing('demo:sprinkle', 'minecraft:dispense_behavior')], assets: [] },
      // Said to be checked there, so the second step passes and the third decides.
      ['mc-26.3', 'mc-26.4'],
      [target('mc-26.3')],
      fitPorts(session),
    );
    expect(misfits.map((misfit) => [misfit.step, misfit.sentence])).toEqual([
      [
        'folder',
        'Sprinkle is not added: Minecraft 26.3 does not have it; it is new in a later version.',
      ],
    ]);
  });

  it('names a thing whose lowering gives an error, and keeps the rest', async () => {
    const { session } = await exampleMod('example_popular_amber_realm');
    const ports = {
      ...fitPorts(session),
      lower: async (): Promise<Problem[]> => [
        {
          severity: 'error',
          code: 'made-up.refused',
          message: 'No form.',
          elementId: 'demo:gem' as never,
          elementKind: 'msm:item',
        },
      ],
    };
    const misfits = await templateFit(
      {
        elements: [
          thing('demo:gem', 'msm:item', { display_name: 'Gem' }),
          thing('demo:stone', 'msm:item'),
        ],
        assets: [],
      },
      ['mc-1.21.11'],
      [target('mc-1.21.11')],
      ports,
    );
    expect(misfits.map((misfit) => [misfit.step, misfit.element.id, misfit.sentence])).toEqual([
      ['lowering', 'demo:gem', 'Gem is not added: it does not work on Minecraft 1.21.11.'],
    ]);
  });
});
