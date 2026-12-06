// @vitest-environment happy-dom
/**
 * **Open in the World designer** (ADR 0139 D8 and D9; B925 part 2): a world one of the five old
 * Make a world flows wrote (loose worldgen elements, before B924) gets a banner in its Studios;
 * the button puts one `msm:world_design` in place of the elements (core's
 * `collapseIntoWorldDesign`, one undo step) and opens it. The project then lowers to exactly the
 * files it lowered to before (the canonical JSON compare the recogniser uses), and undo restores
 * the old elements byte for byte. An edited flow world (no flow's any more) gets no banner, even
 * with the worker's table.
 *
 * The old worlds are the five flows' starter projects as the `examples/` mirror held them before
 * B924 (`app/test/fixtures/world-flows-design/before/world-*`, on 26.3), and on 26.4 the same
 * flows' worlds made loose by Hand off's **Make them my own files** (`planMakeOwn`).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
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
import type { ContentBundle, Target, TargetFacts } from '@msm/plugin-api';
import { libraryStarters, WORLD_FLOW_IDS } from '@msm/plugin-library';
import { recogniseWorld, worldFlowTable } from '@msm/plugin-library/world-recognise';
import { lowerWorldDesign } from '@msm/plugin-worldgen';
import { builtInTargets } from '@msm/targets';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { StructureStudioHostContext } from '../../src/renderer/src/studios/structures/host';
import {
  findFlowWorlds,
  flowTitle,
  flowWorldFor,
  planFlowWorld,
} from '../../src/renderer/src/studios/world-designer/flow-world';
import {
  designLowering,
  recogniseFlowWorlds,
} from '../../src/renderer/src/studios/world-designer/flow-world.worker';
import {
  plainFacts,
  setFlowWorldSource,
} from '../../src/renderer/src/studios/world-designer/flow-world-client';
import {
  handOffKinds,
  planMakeOwn,
} from '../../src/renderer/src/studios/world-designer/hand-off-files';
import {
  type FlowWorldChange,
  WorldDesignerHostContext,
} from '../../src/renderer/src/studios/world-designer/host';
import {
  FlowWorldBanner,
  OPEN_IN_DESIGNER_LABEL,
} from '../../src/renderer/src/studios/worldgen/MadeByDesign';

const here = dirname(fileURLToPath(import.meta.url));
const BEFORE = join(here, '..', 'fixtures', 'world-flows-design', 'before');
const NOW = () => '2026-12-06T12:00:00.000Z';
const PRESET_KIND = 'minecraft:worldgen/world_preset';

const targetOf = (id: string): Target => {
  const found = builtInTargets.find((bundle) => bundle.target.id === id)?.target;
  if (found === undefined) throw new Error(`no target ${id}`);
  return found;
};

/** A mirror project folder as a project (its element files, by namespace). */
function projectOf(folder: string): Project {
  const meta = JSON.parse(readFileSync(join(folder, 'msm.project.json'), 'utf8')) as {
    name: string;
    targets: string[];
  };
  const project = createEmptyProject(meta.name, { targets: meta.targets });
  const byNamespace = new Map<string, Element[]>();
  const walk = (dir: string) => {
    for (const name of readdirSync(dir).sort()) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (name.endsWith('.json')) {
        const element = JSON.parse(readFileSync(path, 'utf8')) as Element;
        const namespace = element.id.slice(0, element.id.indexOf(':'));
        byNamespace.set(namespace, [...(byNamespace.get(namespace) ?? []), element]);
      }
    }
  };
  walk(join(folder, 'content'));
  for (const name of [...byNamespace.keys()].sort()) {
    const elements = (byNamespace.get(name) ?? []).sort((a, b) => (a.id < b.id ? -1 : 1));
    project.namespaces.push({ name, elements, assets: [] });
  }
  return project;
}

/**
 * A flow's world on `target` as the flows wrote it before B924: the flow's design (today's
 * starter) made loose by Hand off's Make them my own files.
 */
async function looseFlowWorld(flowId: string, target: TargetFacts): Promise<Project> {
  const starter = libraryStarters.find((entry) => entry.id === flowId);
  if (starter === undefined) throw new Error(`no flow ${flowId}`);
  const bundle = (await starter.build({
    namespace: 'msm_starter',
    projectName: 'Demo',
    target,
    values: {},
  })) as ContentBundle;
  const project = createEmptyProject('Demo', { targets: [target.id] });
  project.namespaces.push({
    name: 'msm_starter',
    elements: bundle.elements.map((entry) =>
      createElement({
        id: entry.id as Element['id'],
        kind: entry.kind,
        data: entry.data,
        now: NOW,
      }),
    ),
    assets: [],
  });
  const design = project.namespaces[0]?.elements.find((entry) => entry.kind === 'msm:world_design');
  if (design === undefined) throw new Error(`${flowId} wrote no design`);
  const plan = await planMakeOwn(project, design, target);
  if (!plan.ok) throw new Error(plan.reason);
  const stack = new CommandStack(project);
  stack.execute(
    commands.expandWorldDesign(
      design.id,
      plan.elements.map((entry) =>
        createElement({ id: entry.id, kind: entry.kind, data: entry.data, now: NOW }),
      ),
    ),
  );
  return stack.state;
}

/** The project's lowered files, canonical, in order. */
async function filesOf(project: Project, target: TargetFacts): Promise<string[]> {
  const result = await lowerProjectAsync(project, handOffKinds(), target);
  expect(result.problems).toEqual([]);
  return result.files.map((file) =>
    stableStringify({ contents: file.contents as Json, layer: file.layer, path: file.path }),
  );
}

async function savedBytes(project: Project): Promise<Record<string, string>> {
  const fs = createMemoryFileSystem();
  await saveProject(fs, project, handOffKinds());
  return Object.fromEntries(
    Object.entries(fs.snapshot()).map(([path, bytes]) => [path, new TextDecoder().decode(bytes)]),
  );
}

const elementsOf = (project: Project) => project.namespaces.flatMap((entry) => entry.elements);

/** Renders the banner for `element` with hosts that run the change on a command stack. */
function renderBanner(project: Project, element: Element, target: Target) {
  const stack = new CommandStack(project);
  const opened: string[] = [];
  const host = {
    makeOwnFiles: vi.fn(),
    openFlowWorld: (change: FlowWorldChange) => {
      stack.execute(
        commands.collapseIntoWorldDesign(
          createElement({
            id: change.design.id,
            kind: change.design.kind,
            data: change.design.data,
            ...(change.design.notes === undefined ? {} : { notes: change.design.notes }),
            now: NOW,
          }),
          change.removes,
          change.updates,
        ),
      );
    },
  };
  const structureHost = {
    replaceFromFile: vi.fn(),
    exportStructures: vi.fn(),
    openElement: (id: string) => opened.push(id),
  };
  render(
    <StructureStudioHostContext.Provider value={structureHost}>
      <WorldDesignerHostContext.Provider value={host}>
        <FlowWorldBanner project={project} element={element} target={target} />
      </WorldDesignerHostContext.Provider>
    </StructureStudioHostContext.Provider>,
  );
  return { stack, opened };
}

/** The five old worlds: the mirror's on 26.3, Hand off's on 26.4. */
const CASES: readonly [string, string, string][] = WORLD_FLOW_IDS.flatMap((flowId) => [
  [flowId, 'mc-26.3', 'mirror'] as [string, string, string],
  [flowId, 'mc-26.4', 'loose'] as [string, string, string],
]);

async function oldWorld(flowId: string, targetId: string, from: string): Promise<Project> {
  return from === 'mirror'
    ? projectOf(join(BEFORE, flowId))
    : looseFlowWorld(flowId, targetOf(targetId));
}

/** The worker's answer, computed here as the worker computes it (the target as plain data). */
const asTheWorker = (request: Parameters<typeof recogniseFlowWorlds>[0]) =>
  recogniseFlowWorlds({ ...request, target: plainFacts(request.target) });

beforeAll(() => {
  // The worker's table, built here as the worker builds it (from the target as plain data).
  setFlowWorldSource(asTheWorker);
});
afterAll(() => setFlowWorldSource(null));
afterEach(cleanup);

describe('Open in the World designer', () => {
  it.each(CASES)(
    '%s on %s (%s): the banner offers the button, which puts one design in place of the world',
    async (flowId, targetId, from) => {
      const target = targetOf(targetId);
      const project = await oldWorld(flowId, targetId, from);
      expect(project.targets[0]).toBe(targetId);
      const before = await filesOf(project, target);
      const saved = await savedBytes(project);

      const worlds = await findFlowWorlds(project, target);
      expect(worlds.map((world) => [world.flowId, world.via])).toEqual([[flowId, 'parse']]);
      const world = worlds[0];
      if (world === undefined) throw new Error('not recognised');
      // Every element it replaces gets the banner; the language file does not.
      for (const entry of world.replaces) expect(flowWorldFor(worlds, entry)).toBe(world);
      expect(flowWorldFor(worlds, { id: world.shared.lang.id, kind: 'minecraft:lang' })).toBe(null);

      const preset = elementsOf(project).find((entry) => entry.kind === PRESET_KIND) as Element;
      const { stack, opened } = renderBanner(project, preset, target);
      const banner = await screen.findByTestId('flow-world');
      expect(banner.getAttribute('data-flow')).toBe(flowId);
      expect(banner.textContent).toContain(`Make a world > ${flowTitle(flowId)}`);
      const button = screen.getByTestId('flow-world-open');
      expect(button.textContent).toBe(OPEN_IN_DESIGNER_LABEL);
      await act(async () => {
        fireEvent.click(button);
      });
      await waitFor(() => expect(opened).toEqual([world.presetId]));
      expect(screen.queryByTestId('flow-world-problem')).toBe(null);

      // One design in the world's place, nothing it replaced left.
      const after = elementsOf(stack.state);
      const designs = after.filter((entry) => entry.kind === 'msm:world_design');
      expect(designs.map((entry) => entry.id)).toEqual([world.presetId]);
      for (const entry of world.replaces) {
        expect(after.some((e) => e.id === entry.id && e.kind === entry.kind)).toBe(false);
      }
      // The same files byte for byte.
      expect(await filesOf(stack.state, target)).toEqual(before);

      // One undo puts the old elements back byte for byte.
      expect(stack.undo()).toBe(true);
      expect(stableStringify(stack.state as unknown as Json)).toBe(
        stableStringify(project as unknown as Json),
      );
      expect(await savedBytes(stack.state)).toEqual(saved);
      expect(stack.undo()).toBe(false);
    },
    60_000,
  );

  it('keeps the World Type list and the language file when they hold other entries', async () => {
    const target = targetOf('mc-26.3');
    const project = projectOf(join(BEFORE, 'world-islands'));
    for (const element of elementsOf(project)) {
      if (element.kind === 'minecraft:tag/worldgen/world_preset') {
        element.data = { values: ['msm_other:far', 'msm_starter:sunny_isles'] };
      }
      if (element.kind === 'minecraft:lang') {
        element.data = { ...(element.data as Record<string, Json>), 'item.msm.thing': 'Thing' };
      }
    }
    const [world] = await findFlowWorlds(project, target);
    if (world === undefined) throw new Error('not recognised');
    const plan = await planFlowWorld(project, world, target);
    if (!plan.ok) throw new Error(plan.reason);
    expect(plan.change.updates.map((entry) => entry.id).sort()).toEqual([
      'minecraft:normal',
      'msm_starter:en_us',
    ]);
    const stack = new CommandStack(project);
    stack.execute(
      commands.collapseIntoWorldDesign(
        createElement({ ...plan.change.design, now: NOW }),
        plan.change.removes,
        plan.change.updates,
      ),
    );
    expect(await filesOf(stack.state, target)).toEqual(await filesOf(project, target));
  });

  it('an edited flow world gets no banner, even with the worker table', async () => {
    const target = targetOf('mc-26.3');
    const project = projectOf(join(BEFORE, 'world-islands'));
    const land = elementsOf(project).find(
      (entry) => entry.kind === 'minecraft:worldgen/noise' && entry.id.endsWith('/noise/land'),
    ) as Element;
    land.data = { ...(land.data as Record<string, Json>), firstOctave: -6 };
    let answered = 0;
    setFlowWorldSource(async (request) => {
      const worlds = await asTheWorker(request);
      answered += 1;
      return worlds;
    });
    try {
      // The fast path finds nothing, so the worker builds its table: still nothing.
      expect(await findFlowWorlds(project, target, { recognise: asTheWorker })).toEqual([]);
      const preset = elementsOf(project).find((entry) => entry.kind === PRESET_KIND) as Element;
      render(<FlowWorldBanner project={project} element={preset} target={target} />);
      await waitFor(() => expect(answered).toBe(1), { timeout: 30_000 });
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
      });
      expect(screen.queryByTestId('flow-world')).toBe(null);
    } finally {
      setFlowWorldSource(asTheWorker);
    }
  }, 60_000);

  it('the worker lowers with the kind registered lower(), and its table finds a world without the parse', async () => {
    expect(handOffKinds().get('msm:world_design')?.lower).toBe(lowerWorldDesign);
    const target = targetOf('mc-26.4');
    const project = await looseFlowWorld('world-caves', target);
    const facts = plainFacts(target);
    const table = await worldFlowTable(facts, designLowering);
    const elements = elementsOf(project).map(({ id, kind, data }) => ({ id, kind, data }));
    const preset = elements.find((entry) => entry.kind === PRESET_KIND);
    const found = await recogniseWorld(elements, preset?.id ?? '', facts, designLowering, {
      parse: false,
      prebuilt: table,
    });
    expect([found?.flowId, found?.via]).toEqual(['world-caves', 'table']);
  }, 60_000);

  it('a world design and a project without a flow world have no banner', async () => {
    const target = targetOf('mc-26.3');
    const starter = libraryStarters.find((entry) => entry.id === 'world-islands');
    const bundle = (await starter?.build({
      namespace: 'msm_starter',
      projectName: 'Demo',
      target,
      values: {},
    })) as ContentBundle;
    const project = createEmptyProject('Demo', { targets: [target.id] });
    project.namespaces.push({
      name: 'msm_starter',
      elements: bundle.elements.map((entry) =>
        createElement({
          id: entry.id as Element['id'],
          kind: entry.kind,
          data: entry.data,
          now: NOW,
        }),
      ),
      assets: [],
    });
    expect(await findFlowWorlds(project, target)).toEqual([]);
  });
});
