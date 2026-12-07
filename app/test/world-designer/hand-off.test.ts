/**
 * Hand off's plan (ADR 0139 D9; B925, `hand-off-files.ts`) with the real kinds on both built-in
 * targets: every preset of the strip and a design of its own (Blank) map to elements of the
 * existing kinds; after **Make them my own files** (core's `expandWorldDesign`) the project
 * lowers to exactly the files it lowered to with the design; one undo puts the design back byte
 * for byte; an element the project already has (the World Type list, the language file) takes
 * the merged data; a clash refuses.
 */
import {
  CommandStack,
  commands,
  createElement,
  createEmptyProject,
  createMemoryFileSystem,
  type Element,
  type Json,
  lowerProjectAsync,
  type Project,
  saveProject,
  stableStringify,
} from '@msm/core';
import type { TargetFacts } from '@msm/plugin-api';
import { WORLD_DESIGN_BLANK } from '@msm/plugin-worldgen';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import {
  designFiles,
  elementOfFile,
  handOffKinds,
  kindWords,
  planMakeOwn,
} from '../../src/renderer/src/studios/world-designer/hand-off-files';
import { PRESETS } from '../../src/renderer/src/studios/world-designer/presets';

const NOW = () => '2026-12-06T12:00:00.000Z';
const DESIGN_KIND = 'msm:world_design';

/** A project holding the design `isles:sunny` with `data`, and one unrelated element. */
function designProject(data: Json, targetId: string): Project {
  const project = createEmptyProject('Sunny', { targets: [targetId] });
  project.namespaces.push({
    name: 'isles',
    elements: [
      createElement({
        id: 'isles:a_biome',
        kind: 'minecraft:worldgen/biome',
        data: { temperature: 0.5 },
        now: NOW,
      }),
      createElement({ id: 'isles:sunny', kind: DESIGN_KIND, data, now: NOW }),
    ],
    assets: [],
  });
  return project;
}

const designOf = (project: Project): Element =>
  project.namespaces
    .flatMap((namespace) => namespace.elements)
    .find((element) => element.id === 'isles:sunny') as Element;

/** What the session does: the plan's elements made and the command executed. */
function expand(
  stack: CommandStack,
  elements: readonly { id: string; kind: string; data: Json }[],
) {
  stack.execute(
    commands.expandWorldDesign(
      'isles:sunny',
      elements.map((entry) =>
        createElement({
          id: entry.id as Element['id'],
          kind: entry.kind,
          data: entry.data,
          now: NOW,
        }),
      ),
    ),
  );
}

async function savedBytes(project: Project): Promise<Record<string, string>> {
  const fs = createMemoryFileSystem();
  await saveProject(fs, project, handOffKinds());
  return Object.fromEntries(
    Object.entries(fs.snapshot()).map(([path, bytes]) => [path, new TextDecoder().decode(bytes)]),
  );
}

const DESIGNS: readonly [string, Json][] = [
  ['Blank (a design of its own)', structuredClone(WORLD_DESIGN_BLANK) as Json],
  ...PRESETS.map((preset): [string, Json] => [
    preset.id,
    { display_name: 'Sunny Isles', ...(structuredClone(preset.data) as Record<string, Json>) },
  ]),
];

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle.target] as const))(
  'Hand off on %s',
  (_id, target: TargetFacts) => {
    it.each(DESIGNS)(
      '%s: the elements lower to the same files, and undo restores the design',
      async (_name, data) => {
        const project = designProject(data, target.id);
        const kinds = handOffKinds();
        const before = await lowerProjectAsync(project, kinds, target);
        expect(before.problems).toEqual([]);

        const plan = await planMakeOwn(project, designOf(project), target);
        if (!plan.ok) throw new Error(plan.reason);
        expect(plan.merged).toEqual([]);
        // The World Type keeps the design's id; nothing is named by the kind's id.
        expect(plan.elements.find((entry) => entry.id === 'isles:sunny')?.kind).toBe(
          'minecraft:worldgen/world_preset',
        );
        for (const entry of plan.entries) expect(kindWords(entry.kind)).not.toBe(entry.kind);

        const saved = await savedBytes(project);
        const stack = new CommandStack(project);
        expand(stack, plan.elements);
        expect(
          stack.state.namespaces
            .flatMap((namespace) => namespace.elements)
            .some((e) => e.kind === DESIGN_KIND),
        ).toBe(false);
        const after = await lowerProjectAsync(stack.state, kinds, target);
        expect(after.problems).toEqual([]);
        expect(stableStringify(after.files as unknown as Json)).toBe(
          stableStringify(before.files as unknown as Json),
        );

        expect(stack.undo()).toBe(true);
        expect(stableStringify(stack.state as unknown as Json)).toBe(
          stableStringify(project as unknown as Json),
        );
        expect(await savedBytes(stack.state)).toEqual(saved);
      },
    );

    it('merges into the World Type list and the language file the mod already has', async () => {
      const project = designProject(structuredClone(WORLD_DESIGN_BLANK) as Json, target.id);
      project.namespaces[0]?.elements.push(
        createElement({
          id: 'isles:en_us',
          kind: 'minecraft:lang',
          data: { 'item.isles.shell': 'Shell' },
          now: NOW,
        }),
      );
      project.namespaces.push({
        name: 'minecraft',
        elements: [
          createElement({
            id: 'minecraft:normal',
            kind: 'minecraft:tag/worldgen/world_preset',
            data: { values: ['other:world'] },
            now: NOW,
            notes: 'Mine',
          }),
        ],
        assets: [],
      });
      const kinds = handOffKinds();
      const before = await lowerProjectAsync(project, kinds, target);
      expect(before.problems).toEqual([]);
      const plan = await planMakeOwn(project, designOf(project), target);
      if (!plan.ok) throw new Error(plan.reason);
      expect([...plan.merged].sort()).toEqual(['isles:en_us', 'minecraft:normal']);
      const stack = new CommandStack(project);
      expand(stack, plan.elements);
      const after = await lowerProjectAsync(stack.state, kinds, target);
      expect(after.problems).toEqual([]);
      expect(stableStringify(after.files as unknown as Json)).toBe(
        stableStringify(before.files as unknown as Json),
      );
      const tag = stack.state.namespaces
        .find((namespace) => namespace.name === 'minecraft')
        ?.elements.find((element) => element.id === 'minecraft:normal');
      expect(tag?.meta.notes).toBe('Mine');
    });

    it('refuses when the mod uses one of its ids for another kind', async () => {
      const project = designProject(structuredClone(WORLD_DESIGN_BLANK) as Json, target.id);
      const entries = await designFiles(designOf(project), target);
      const taken = entries.find((entry) => entry.kind === 'minecraft:worldgen/noise_settings');
      expect(taken).toBeDefined();
      project.namespaces[0]?.elements.push(
        createElement({
          id: taken?.id as Element['id'],
          kind: 'minecraft:worldgen/biome',
          data: {},
          now: NOW,
        }),
      );
      const plan = await planMakeOwn(project, designOf(project), target);
      expect(plan.ok).toBe(false);
      if (!plan.ok) expect(plan.reason).toMatch(/already has .* as a Biome; rename it first/);
    });
  },
);

describe('elementOfFile', () => {
  const target = builtInTargets[0]?.target as TargetFacts;
  const data = target.folders.data;
  it('maps each folder a design writes, and nothing else', () => {
    expect(elementOfFile({ path: `data/a/${data.worldgen}/noise/b/c.json` }, target)).toEqual({
      id: 'a:b/c',
      kind: 'minecraft:worldgen/noise',
    });
    expect(
      elementOfFile(
        { path: `data/minecraft/${data.tags}/worldgen/biome/has_structure/x.json` },
        target,
      ),
    ).toEqual({ id: 'minecraft:has_structure/x', kind: 'minecraft:tag/worldgen/biome' });
    expect(elementOfFile({ path: `data/a/${data.dimension_type}/b.json` }, target)).toEqual({
      id: 'a:b',
      kind: 'minecraft:dimension_type',
    });
    expect(
      elementOfFile({ path: `assets/a/${target.folders.resource.lang}/en_us.json` }, target),
    ).toEqual({ id: 'a:en_us', kind: 'minecraft:lang' });
    expect(elementOfFile({ path: 'data/a/function/b.mcfunction' }, target)).toBeNull();
    expect(elementOfFile({ path: 'pack.mcmeta' }, target)).toBeNull();
  });
});
