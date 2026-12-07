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
 *
 * B1038 (ADR 0139 D22): a World Type the recogniser does not match opens at the nearest preset.
 * The search runs as the worker runs it (`answerNearest`, the target as plain data) and the engine
 * in this thread (`@msm/terrain`, as the terrain worker runs it): an edited Islands world is
 * nearest Islands, a hand-made world of Blank's land with another sea level nearest Blank; flat
 * World Types and those with a Nether of their own are refused with a sentence; **Open as a
 * design** is one undo step that puts the old elements back byte for byte; a world on
 * Minecraft's own land without the Minecraft folder is picked from its settings alone.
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
import { lowerWorldDesignLazily } from '@msm/plugin-worldgen';
import { builtInTargets } from '@msm/targets';
import { createTerrainWorld, sampleBiomes, sampleHeights, seedFromText } from '@msm/terrain';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { StructureStudioHostContext } from '../../src/renderer/src/studios/structures/host';
import {
  findFlowWorlds,
  flowTitle,
  flowWorldCommand,
  flowWorldFor,
  planFlowWorld,
  planNearestWorld,
} from '../../src/renderer/src/studios/world-designer/flow-world';
import {
  answerNearest,
  designLowering,
  recogniseFlowWorlds,
} from '../../src/renderer/src/studios/world-designer/flow-world.worker';
import {
  plainFacts,
  setFlowWorldSource,
  setNearestSource,
} from '../../src/renderer/src/studios/world-designer/flow-world-client';
import {
  handOffKinds,
  planMakeOwn,
} from '../../src/renderer/src/studios/world-designer/hand-off-files';
import {
  type FlowWorldChange,
  WorldDesignerHostContext,
} from '../../src/renderer/src/studios/world-designer/host';
import NearestWorldCard from '../../src/renderer/src/studios/world-designer/NearestWorldCard';
import {
  findNearestWorld,
  MissingFilesError,
  NEAREST_REGION,
  type NearestResult,
  type NearestSampler,
  setNearestSampler,
} from '../../src/renderer/src/studios/world-designer/nearest-world';
import {
  FlowWorldBanner,
  OPEN_IN_DESIGNER_LABEL,
  OPEN_NEAREST_LABEL,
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

/** The engine in this thread, as the terrain worker runs it (B1038's sampler). */
const engineSampler: NearestSampler = {
  async map(world, seed) {
    const made = createTerrainWorld({
      files: { vanilla: world.vanilla, project: world.project },
      source: { preset: world.presetId, dimension: 'minecraft:overworld' },
      seed: seedFromText(seed),
      facts: world.facts,
    });
    const missing = made.unsupported().filter((part) => part.kind === 'file');
    if (missing.length > 0) throw new MissingFilesError(missing.map((part) => part.type));
    const grid = sampleBiomes(made, NEAREST_REGION);
    return {
      palette: grid.palette,
      cells: grid.cells,
      heights: sampleHeights(made, NEAREST_REGION, 'surface'),
    };
  },
};

/** The nearest requests answered as the worker answers them (the target as plain data). */
let nearestAsked = 0;
const nearestAsTheWorker = (request: Parameters<typeof answerNearest>[0]) => {
  nearestAsked += 1;
  return Promise.resolve(
    answerNearest(structuredClone({ ...request, target: plainFacts(request.target) })),
  );
};

beforeAll(() => {
  // The worker's table, built here as the worker builds it (from the target as plain data).
  setFlowWorldSource(asTheWorker);
  setNearestSource(nearestAsTheWorker);
  setNearestSampler(() => engineSampler);
});
afterAll(() => {
  setFlowWorldSource(null);
  setNearestSource(null);
  setNearestSampler(null);
});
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
    // The kind's lower() is the lazy door to lowerWorldDesign, which the worker imports itself (B1034b).
    expect(handOffKinds().get('msm:world_design')?.lower).toBe(lowerWorldDesignLazily);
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

/** No Minecraft folder: the stand-ins draw what a design of its own names (B937). */
const NO_FOLDER = { files: null, key: null, needsSetUp: true } as const;

/**
 * An edited Islands world: a noise of its own changed by hand, `noise` (`land`, whose lowest
 * octave one lower makes the islands twice as large, or `detail`, whose second octave is
 * softened).
 */
function editedIslands(noise: 'land' | 'detail' = 'detail'): Project {
  const project = projectOf(join(BEFORE, 'world-islands'));
  const element = elementsOf(project).find(
    (entry) => entry.kind === 'minecraft:worldgen/noise' && entry.id.endsWith(`/noise/${noise}`),
  ) as Element;
  const data = element.data as Record<string, Json>;
  element.data =
    noise === 'land'
      ? { ...data, base_octave: (data.base_octave as number) - 1 }
      : { ...data, amplitude_modifiers: [1, 0.3] };
  return project;
}

/** A hand-made world: Blank made loose, its sea level raised by hand and its name taken out. */
async function handMade(target: Target): Promise<Project> {
  const starter = libraryStarters.find((entry) => entry.id === 'world_designer');
  if (starter === undefined) throw new Error('no world designer flow');
  const bundle = (await starter.build({
    namespace: 'msm_starter',
    projectName: 'Demo',
    target,
    values: { world_name: 'Hand World', preset: 'blank' },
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
  const design = elementsOf(project).find((entry) => entry.kind === 'msm:world_design') as Element;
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
  const out = structuredClone(stack.state) as Project;
  for (const element of elementsOf(out)) {
    if (element.kind === 'minecraft:worldgen/noise_settings') {
      element.data = { ...(element.data as Record<string, Json>), sea_level: 70 };
    }
  }
  return out;
}

const presetOf = (project: Project) =>
  elementsOf(project).find((entry) => entry.kind === PRESET_KIND) as Element;

/** Renders the banner with hosts that run a nearest change on a command stack. */
function renderNearestBanner(project: Project, element: Element, target: Target) {
  const stack = new CommandStack(project);
  const opened: string[] = [];
  const host = {
    makeOwnFiles: vi.fn(),
    openFlowWorld: (change: FlowWorldChange) => stack.execute(flowWorldCommand(change, NOW)),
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

describe('Open in the World designer (nearest) (B1038)', () => {
  it('an edited flow world opens at its own preset, most of its map kept', async () => {
    const target = targetOf('mc-26.3');
    const project = editedIslands();
    const result = await findNearestWorld({
      project,
      presetId: presetOf(project).id,
      target,
      vanilla: NO_FOLDER,
      sampler: engineSampler,
    });
    if (!result.ok) throw new Error(result.refusal.reason);
    expect(result.drawn).toBe(true);
    expect(result.candidates[result.nearest]?.preset).toBe('islands');
    expect(result.share ?? 0).toBeGreaterThan(0.5);
    // Every candidate was drawn and scored; the nearest scored best.
    for (const entry of result.candidates) {
      expect(entry.share ?? 0).toBeLessThanOrEqual(result.share ?? 0);
    }
    expect(result.changes[0]).toBe('It starts from the Islands preset, on MCSuperMods land.');
  }, 120_000);

  it('islands made twice as large by hand: the nearest is the best-scoring preset, whichever it is', async () => {
    const target = targetOf('mc-26.3');
    const project = editedIslands('land');
    const result = await findNearestWorld({
      project,
      presetId: presetOf(project).id,
      target,
      vanilla: NO_FOLDER,
      sampler: engineSampler,
    });
    if (!result.ok) throw new Error(result.refusal.reason);
    const best = Math.max(...result.candidates.map((entry) => entry.share ?? 0));
    expect(result.share).toBe(best);
    expect(result.candidates[result.nearest]?.share).toBe(best);
    // Larger islands are not the Islands preset's any more: less of the map is kept.
    expect(best).toBeLessThan(1);
  }, 120_000);

  it.each(['mc-26.3', 'mc-26.4'])(
    'a hand-made world on %s opens at Blank with its sea level, as one undo step that restores it byte for byte',
    async (targetId) => {
      const target = targetOf(targetId);
      const project = await handMade(target);
      // The exact recogniser does not match it (its sea level was changed by hand).
      expect(await findFlowWorlds(project, target)).toEqual([]);
      const saved = await savedBytes(project);
      const result = (await findNearestWorld({
        project,
        presetId: presetOf(project).id,
        target,
        vanilla: NO_FOLDER,
        sampler: engineSampler,
      })) as Extract<NearestResult, { ok: true }>;
      expect(result.ok).toBe(true);
      const chosen = result.candidates[result.nearest];
      expect(chosen?.preset).toBe('blank');
      expect((chosen?.design.land_and_sea as Record<string, Json> | undefined)?.sea_level).toBe(70);
      expect(result.changes).toContain('The sea level stays at 70.');

      const plan = planNearestWorld(project, {
        presetId: result.reading.presetId,
        design: chosen?.design ?? {},
        title: chosen?.title ?? '',
        replaces: result.replaces,
        shared: result.shared,
      });
      if (!plan.ok) throw new Error(plan.reason);
      expect(plan.change.nearest).toBe(true);
      const stack = new CommandStack(project);
      const command = flowWorldCommand(plan.change, NOW);
      expect(command.label).toContain('at the nearest preset');
      stack.execute(command);
      const after = elementsOf(stack.state);
      expect(after.filter((entry) => entry.kind === 'msm:world_design').map((e) => e.id)).toEqual([
        result.reading.presetId,
      ]);
      for (const entry of result.replaces) {
        expect(after.some((e) => e.id === entry.id && e.kind === entry.kind)).toBe(false);
      }
      // The project lowers cleanly as a design, and the design is the card's.
      await filesOf(stack.state, target);
      expect(stack.undo()).toBe(true);
      expect(stableStringify(stack.state as unknown as Json)).toBe(
        stableStringify(project as unknown as Json),
      );
      expect(await savedBytes(stack.state)).toEqual(saved);
    },
    120_000,
  );

  it("a world on Minecraft's land without the Minecraft folder is picked from its settings alone", async () => {
    const target = targetOf('mc-26.3');
    const project = editedIslands();
    const preset = presetOf(project);
    const data = structuredClone(preset.data) as {
      dimensions: Record<string, Record<string, Json>>;
    };
    data.dimensions['minecraft:overworld'] = {
      type: 'minecraft:overworld',
      generator: {
        type: 'minecraft:noise',
        settings: 'minecraft:overworld',
        biome_source: { type: 'minecraft:multi_noise', preset: 'minecraft:overworld' },
      },
    };
    preset.data = data as unknown as Json;
    const result = await findNearestWorld({
      project,
      presetId: preset.id,
      target,
      vanilla: NO_FOLDER,
      sampler: engineSampler,
    });
    if (!result.ok) throw new Error(result.refusal.reason);
    expect(result.drawn).toBe(false);
    expect(result.share).toBe(null);
    expect(result.candidates[result.nearest]?.preset).toBe('like-minecraft');
    expect(result.why).toContain('need your Minecraft folder');
  }, 60_000);

  it('the banner offers the button on an unmatched World Type, and the card opens it as a design', async () => {
    const target = targetOf('mc-26.3');
    const project = editedIslands();
    const saved = await savedBytes(project);
    const asked = nearestAsked;
    const { stack, opened } = renderNearestBanner(project, presetOf(project), target);
    const banner = await screen.findByTestId('flow-world-nearest', {}, { timeout: 30_000 });
    expect(banner.getAttribute('data-offered')).toBe('yes');
    expect(screen.queryByTestId('flow-world')).toBe(null);
    const button = screen.getByTestId('flow-world-nearest-open');
    expect(button.textContent).toBe(OPEN_NEAREST_LABEL);
    await act(async () => {
      fireEvent.click(button);
    });
    const card = await screen.findByTestId('nearest-world-card', {}, { timeout: 30_000 });
    await waitFor(() => expect(card.getAttribute('data-state')).toBe('found'), {
      timeout: 90_000,
    });
    // Every step was asked of the worker, none run here.
    expect(nearestAsked - asked).toBeGreaterThanOrEqual(4);
    expect(card.getAttribute('data-preset')).toBe('islands');
    expect(screen.getByTestId('nearest-world-summary').textContent).toMatch(
      /About \d+ % of the map stays the same\./,
    );
    expect(screen.getAllByTestId('terrain-compare-view')).toHaveLength(2);
    expect(screen.getByTestId('nearest-world-changes').textContent).toContain('Islands preset');
    await act(async () => {
      fireEvent.click(screen.getByTestId('nearest-world-open'));
    });
    expect(screen.queryByTestId('nearest-world-problem')).toBe(null);
    expect(opened).toEqual([presetOf(project).id]);
    expect(elementsOf(stack.state).some((entry) => entry.kind === 'msm:world_design')).toBe(true);
    expect(stack.undo()).toBe(true);
    expect(await savedBytes(stack.state)).toEqual(saved);
  }, 150_000);

  it('Keep my files changes nothing; below half the card says it will look quite different', async () => {
    const target = targetOf('mc-26.3');
    const project = editedIslands();
    const onOpen = vi.fn();
    const onKeep = vi.fn();
    const found = await findNearestWorld({
      project,
      presetId: presetOf(project).id,
      target,
      vanilla: NO_FOLDER,
      sampler: engineSampler,
    });
    if (!found.ok) throw new Error('refused');
    const low: NearestResult = { ...found, share: 0.3 };
    const idle = {
      setWorld: () => new Promise(() => undefined),
      dispose: vi.fn(),
      cancel: vi.fn(),
    };
    render(
      <NearestWorldCard
        project={project}
        presetId={presetOf(project).id}
        target={target}
        onOpen={onOpen}
        onKeep={onKeep}
        find={async () => low}
        readVanilla={async () => null}
        clients={{ old: idle as never, design: idle as never }}
      />,
    );
    expect((await screen.findByTestId('nearest-world-different')).textContent).toBe(
      'This will look quite different.',
    );
    expect(screen.getByTestId('nearest-world-summary').textContent).toContain(
      'About 30 % of the map stays the same.',
    );
    fireEvent.click(screen.getByTestId('nearest-world-keep'));
    expect(onKeep).toHaveBeenCalledTimes(1);
    expect(onOpen).not.toHaveBeenCalled();
  }, 120_000);

  it('a flat World Type and one with a Nether of its own are refused with a sentence', async () => {
    const target = targetOf('mc-26.3');
    for (const [code, overworld, nether] of [
      [
        'flat',
        {
          type: 'minecraft:overworld',
          generator: { type: 'minecraft:flat', settings: { layers: [] } },
        },
        undefined,
      ],
      [
        'nether',
        undefined,
        {
          type: 'minecraft:the_nether',
          generator: {
            type: 'minecraft:noise',
            settings: 'msm_starter:my_nether',
            biome_source: { type: 'minecraft:fixed', biome: 'minecraft:basalt_deltas' },
          },
        },
      ],
    ] as const) {
      const project = editedIslands();
      const preset = presetOf(project);
      const data = structuredClone(preset.data) as { dimensions: Record<string, Json> };
      if (overworld !== undefined)
        data.dimensions['minecraft:overworld'] = overworld as unknown as Json;
      if (nether !== undefined) data.dimensions['minecraft:the_nether'] = nether as unknown as Json;
      preset.data = data as unknown as Json;
      renderNearestBanner(project, preset, target);
      const banner = await screen.findByTestId('flow-world-nearest', {}, { timeout: 30_000 });
      expect(banner.getAttribute('data-offered')).toBe('no');
      expect(banner.getAttribute('data-code')).toBe(code);
      expect(banner.textContent).toContain('so it stays with its files');
      expect(screen.queryByTestId('flow-world-nearest-open')).toBe(null);
      cleanup();
    }
  }, 120_000);
});
