/**
 * Make a world writes designs (ADR 0139 D8; B924). Since B924 the five Make a world flows write one
 * `msm:world_design` with their answers mapped onto its controls; the worldgen plugin's lowering
 * of that design must write the bytes the flows wrote before, for every answer of every flow on
 * every built-in target. Those bytes are kept in `fixtures/world-flows-design/<target>.json`,
 * taken from the flows before B924 (commit eb797c76): a short SHA-256 of each answer's world files
 * (every file but the pack, by path, as the exporters write them with sorted keys), and of the five
 * world examples. They are frozen: `UPDATE_WORLD_FLOW_BYTES=1` rewrites them only once the
 * orchestrator has accepted a changed byte (never `UPDATE_GOLDENS`, which rewrites the examples
 * mirror from the designs).
 *
 * The recogniser (`world-recognise.ts` in the library, which takes the lowering as a parameter)
 * finds the flow and answers of the old projects in `fixtures/world-flows-design/before/` (the
 * five world examples and the five flows' starter projects as the `examples/` mirror held them
 * before B924), of every answer's files, and nothing in `fixtures/worldgen-parity`.
 *
 * This test lives in the app, which depends on both the library and the worldgen plugin; the
 * library may not depend on another built-in plugin (`tools/check-deps/layers.json`).
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement, ElementKindRegistry, registerPlugin, stableStringify } from '@msm/core';
import type {
  ContentBundle,
  Element,
  Json,
  OutputFile,
  ProjectStarter,
  StarterParameter,
  TargetFacts,
} from '@msm/plugin-api';
import datapackPlugin from '@msm/plugin-datapack';
import {
  libraryStarters,
  WORLD_DESIGN_KIND,
  WORLD_DESIGN_PRESETS,
  WORLD_DESIGNER_FLOW_ID,
  WORLD_FLOW_IDS,
  type WorldFlowId,
  worldDesignFromPreset,
  worldExamples,
  worldFlowDesign,
} from '@msm/plugin-library';
import {
  recogniseWorld,
  recogniseWorlds,
  type WorldElement,
  worldFlowTable,
} from '@msm/plugin-library/world-recognise';
import resourcePackPlugin from '@msm/plugin-resourcepack';
import worldgenPlugin, {
  isFlowPreset,
  lowerWorldDesign,
  WORLD_DESIGN_BLANK,
  type WorldDesignData,
} from '@msm/plugin-worldgen';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import { dataRegistryIds } from '../src/renderer/src/session/schema-context';

const here = dirname(fileURLToPath(import.meta.url));
const FIXTURES = join(here, 'fixtures', 'world-flows-design');
const REPO = join(here, '..', '..');
const UPDATE = process.env.UPDATE_WORLD_FLOW_BYTES === '1';

const registry = new ElementKindRegistry();
for (const plugin of [resourcePackPlugin, datapackPlugin, worldgenPlugin]) {
  registerPlugin(registry, plugin);
}

const TARGETS = builtInTargets.map((bundle) => bundle.target);

interface Golden {
  about: string;
  target: string;
  flows: Record<string, string[]>;
  examples: Record<string, string>;
}

function goldenOf(target: TargetFacts): Golden {
  return JSON.parse(readFileSync(join(FIXTURES, `${target.id}.json`), 'utf8')) as Golden;
}

function starter(id: string): ProjectStarter {
  const found = libraryStarters.find((entry) => entry.id === id);
  if (found === undefined) throw new Error(`no starter ${id}`);
  return found;
}

/** Every answer of a flow: each choice, each non-empty set, the name its default. */
function everyAnswer(parameters: readonly StarterParameter[]): Record<string, Json>[] {
  let out: Record<string, Json>[] = [{}];
  for (const parameter of parameters) {
    let options: Json[];
    if (parameter.type === 'choice') options = parameter.choices.map((choice) => choice.value);
    else if (parameter.type === 'set') {
      const all = parameter.choices.map((choice) => choice.value);
      options = [];
      for (let mask = 1; mask < 1 << all.length; mask++) {
        options.push(all.filter((_, index) => (mask & (1 << index)) !== 0));
      }
    } else options = [parameter.default as Json];
    out = out.flatMap((values) => options.map((option) => ({ ...values, [parameter.id]: option })));
  }
  return out;
}

/** A bundle's files but the pack's, lowered by the built-in plugins. */
async function filesOf(bundle: ContentBundle, target: TargetFacts): Promise<OutputFile[]> {
  const out: OutputFile[] = [];
  for (const entry of bundle.elements) {
    if (entry.kind === 'minecraft:pack_mcmeta') continue;
    const kind = registry.get(entry.kind);
    if (kind === undefined) throw new Error(`no kind ${entry.kind}`);
    out.push(
      ...(await kind.lower(
        createElement({ id: entry.id, kind: entry.kind, data: entry.data }),
        target,
      )),
    );
  }
  return out;
}

/** The short hash of files: each path and its contents with sorted keys, in path order. */
function hashOf(files: readonly OutputFile[]): string {
  const sorted = files
    .map((file) => ({ path: file.path, text: stableStringify(file.contents as Json) }))
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const hash = createHash('sha256');
  for (const file of sorted) hash.update(`${file.path}\n${file.text}\n`);
  return hash.digest('hex').slice(0, 12);
}

function build(
  entry: { build: ProjectStarter['build'] },
  target: TargetFacts,
  values: Readonly<Record<string, Json>> = {},
): ContentBundle {
  return entry.build({ namespace: 'demo', projectName: 'Demo', target, values }) as ContentBundle;
}

/** A design's files turned back into the loose elements the flows wrote before B924. */
function looseElements(files: readonly OutputFile[], target: TargetFacts): WorldElement[] {
  const out: WorldElement[] = [];
  const worldgen = target.folders.data.worldgen;
  for (const file of files) {
    const data = file.contents as Json;
    let match = new RegExp(`^data/([^/]+)/${worldgen}/([^/]+)/(.+)\\.json$`).exec(file.path);
    if (match !== null) {
      out.push({ kind: `minecraft:worldgen/${match[2]}`, id: `${match[1]}:${match[3]}`, data });
      continue;
    }
    match = /^data\/([^/]+)\/dimension_type\/(.+)\.json$/.exec(file.path);
    if (match !== null) {
      out.push({ kind: 'minecraft:dimension_type', id: `${match[1]}:${match[2]}`, data });
      continue;
    }
    match = /^data\/minecraft\/tags\/worldgen\/world_preset\/(.+)\.json$/.exec(file.path);
    if (match !== null) {
      out.push({ kind: 'minecraft:tag/worldgen/world_preset', id: `minecraft:${match[1]}`, data });
      continue;
    }
    match = /^assets\/([^/]+)\/lang\/(.+)\.json$/.exec(file.path);
    if (match !== null) {
      out.push({ kind: 'minecraft:lang', id: `${match[1]}:${match[2]}`, data });
      continue;
    }
    throw new Error(`unexpected file ${file.path}`);
  }
  return out;
}

/** The element files of a mirror project folder. */
function projectElements(folder: string): WorldElement[] {
  const out: WorldElement[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (name.endsWith('.json')) {
        const element = JSON.parse(readFileSync(path, 'utf8')) as WorldElement;
        out.push({ id: element.id, kind: element.kind, data: element.data });
      }
    }
  };
  walk(join(folder, 'content'));
  return out;
}

const lower = (design: Element, target: TargetFacts) => lowerWorldDesign(design, target);

const median = (values: number[]): number =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] as number;

describe.each(TARGETS.map((target) => [target.id, target] as const))(
  'Make a world flows as designs (%s)',
  (_id, target) => {
    // The World designer is a fact of the target (`worldgen.designer`; ADR 0158 D9).
    const designer = target.worldgen.designer !== undefined;
    it.runIf(designer)(
      'lower every answer of every flow to the bytes the flows wrote before B924',
      async () => {
        const golden = goldenOf(target);
        const flows: Record<string, string[]> = {};
        const counts: Record<string, number> = {};
        const differences: string[] = [];
        for (const flowId of WORLD_FLOW_IDS) {
          const flow = starter(flowId);
          const answers = everyAnswer(flow.parameters ?? []);
          const hashes: string[] = [];
          for (const [index, values] of answers.entries()) {
            const bundle = build(flow, target, values);
            expect(
              bundle.elements.map((entry) => entry.kind),
              flowId,
            ).toEqual(['minecraft:pack_mcmeta', WORLD_DESIGN_KIND]);
            const hash = hashOf(await filesOf(bundle, target));
            hashes.push(hash);
            if (hash !== golden.flows[flowId]?.[index] && differences.length < 10) {
              differences.push(`${flowId} ${JSON.stringify(values)}`);
            }
          }
          flows[flowId] = hashes;
          counts[flowId] = answers.length;
        }
        const examples: Record<string, string> = {};
        for (const example of worldExamples) {
          if (
            !example.id.startsWith('example_world_') ||
            example.id === 'example_world_four_climes'
          )
            continue;
          examples[example.id] = hashOf(await filesOf(build(example, target), target));
        }
        if (UPDATE) {
          writeFileSync(
            join(FIXTURES, `${target.id}.json`),
            `${JSON.stringify({ ...golden, flows, examples }, null, 2)}\n`,
          );
          return;
        }
        expect(differences, 'answers whose files differ from the flows before B924').toEqual([]);
        expect(flows).toEqual(golden.flows);
        expect(examples).toEqual(golden.examples);
        // 4,689 answers: Islands 2,286, Tall mountains 2,268, One biome everywhere 39, Caves only
        // 90, Empty sky 6.
        expect(counts).toEqual({
          'world-islands': 2286,
          'world-mountains': 2268,
          'world-one-biome': 39,
          'world-caves': 90,
          'world-empty-sky': 6,
        });
      },
      120_000,
    ); // About 3 s a target on the cloud machine (4,689 designs lowered and hashed).

    it('writes flow presets only (no cell cache, no term of a design of its own)', () => {
      for (const flowId of WORLD_FLOW_IDS) {
        for (const values of everyAnswer(starter(flowId).parameters ?? [])) {
          const design = worldFlowDesign(flowId, values) as unknown as WorldDesignData;
          expect(isFlowPreset(design), `${flowId} ${JSON.stringify(values)}`).toBe(true);
        }
      }
    });

    it.runIf(designer)(
      'nine pairs of Islands answers write the same files: mushroom fields only, few or many trees',
      () => {
        const golden = goldenOf(target);
        const answers = everyAnswer(starter('world-islands').parameters ?? []);
        const byHash = new Map<string, Record<string, Json>[]>();
        (golden.flows['world-islands'] ?? []).forEach((hash, index) => {
          byHash.set(hash, [...(byHash.get(hash) ?? []), answers[index] as Record<string, Json>]);
        });
        const pairs = [...byHash.values()].filter((group) => group.length > 1);
        expect(pairs).toHaveLength(9);
        for (const pair of pairs) {
          expect(pair.map((values) => values.trees)).toEqual(['few', 'many']);
          for (const values of pair) expect(values.biomes).toEqual(['mushroom']);
        }
      },
    );

    it.runIf(designer)(
      'the recogniser finds the flow and answers of every answer, by the fast path',
      async () => {
        const times: number[] = [];
        for (const flowId of WORLD_FLOW_IDS) {
          for (const values of everyAnswer(starter(flowId).parameters ?? [])) {
            const bundle = build(starter(flowId), target, values);
            const elements = looseElements(await filesOf(bundle, target), target);
            const presetId = (bundle.elements[1] as { id: string }).id;
            const start = performance.now();
            const found = await recogniseWorld(elements, presetId, target, lower, {
              table: false,
            });
            times.push(performance.now() - start);
            const label = `${flowId} ${JSON.stringify(values)}`;
            expect(found?.flowId, label).toBe(flowId);
            expect(found?.via, label).toBe('parse');
            // The mushroom-only Islands pairs: the first (few trees) is reported.
            const expected =
              flowId === 'world-islands' && JSON.stringify(values.biomes) === '["mushroom"]'
                ? { ...values, trees: 'few' }
                : values;
            expect(found?.values, label).toEqual(expected);
            expect(found?.design, label).toEqual(worldFlowDesign(flowId, expected));
          }
        }
        // Well under a millisecond each on the cloud machine (one lowering and a comparison);
        // the brief's budget is 200 ms a project.
        expect(median(times)).toBeLessThan(200);
      },
      120_000,
    ); // About 4 s a target on the cloud machine.

    it('the recogniser finds the five world examples and the five flows of the old mirror', async () => {
      const expected: Record<string, [WorldFlowId, Record<string, Json>]> = {
        coral_isles: [
          'world-islands',
          {
            world_name: 'Coral Isles',
            island_size: 'small',
            sea: 'lots',
            biomes: ['jungle', 'dry'],
            trees: 'many',
          },
        ],
        frost_peaks: [
          'world-mountains',
          {
            world_name: 'Frost Peaks',
            height: 'tallest',
            jagged: 'jagged',
            snow_line: 'low',
            biomes: ['snowy_pine', 'stony'],
          },
        ],
        endless_blossom: [
          'world-one-biome',
          { world_name: 'Endless Blossom', biome: 'minecraft:cherry_grove', shape: 'hills' },
        ],
        ember_caverns: [
          'world-caves',
          {
            world_name: 'Ember Caverns',
            top: 'roof',
            rock: 'minecraft:deepslate',
            lakes: 'lava',
            glow: 'shroomlight',
          },
        ],
        cloud_realm: [
          'world-empty-sky',
          { world_name: 'Cloud Realm', biome: 'minecraft:cherry_grove' },
        ],
      };
      for (const flowId of WORLD_FLOW_IDS) {
        const flow = starter(flowId);
        expected[flowId] = [
          flowId,
          Object.fromEntries(
            (flow.parameters ?? []).map((parameter) => [parameter.id, parameter.default as Json]),
          ),
        ];
      }
      for (const [folder, [flowId, values]] of Object.entries(expected)) {
        const path = join(FIXTURES, 'before', folder);
        expect(existsSync(path), folder).toBe(true);
        const project = JSON.parse(readFileSync(join(path, 'msm.project.json'), 'utf8')) as {
          targets: string[];
        };
        // The mirror projects were written for the default target; the recogniser reads them on it.
        if (project.targets[0] !== target.id) continue;
        // The fastest of three runs: one run's wall time also counts a pause of the machine
        // (another test file's worker, a collection), which made one run 212 ms under the whole
        // suite while each takes about a millisecond (B1213).
        let time = Number.POSITIVE_INFINITY;
        let found: Awaited<ReturnType<typeof recogniseWorlds>> = [];
        for (let run = 0; run < 3; run += 1) {
          const start = performance.now();
          found = await recogniseWorlds(projectElements(path), target, lower, { table: false });
          time = Math.min(time, performance.now() - start);
        }
        expect(
          found.map((entry) => [entry.flowId, entry.values]),
          folder,
        ).toEqual([[flowId, values]]);
        expect(found[0]?.via, folder).toBe('parse');
        expect(time, folder).toBeLessThan(200);
        // It names every element the design replaces and the shared entries it writes again.
        const kinds = new Set(found[0]?.replaces.map((entry) => entry.kind));
        expect(kinds.has('minecraft:worldgen/world_preset'), folder).toBe(true);
        expect(found[0]?.shared.tag.id, folder).toBe('minecraft:normal');
      }
    });

    it.runIf(designer)(
      'the recogniser finds nothing in fixtures/worldgen-parity, nor in an edited world, even with the table',
      async () => {
        const start = performance.now();
        const table = await worldFlowTable(target, lower);
        const tableTime = performance.now() - start;
        // About a second a target on the cloud machine; built lazily, in a worker in the app.
        expect(table.entries.size).toBeGreaterThan(4600);
        expect(tableTime).toBeLessThan(30_000);
        const parity = join(REPO, 'fixtures', 'worldgen-parity', target.id);
        const found = await recogniseWorlds(projectElements(parity), target, lower, {
          prebuilt: table,
        });
        expect(found).toEqual([]);

        // A flow world with one number changed by hand is no flow's any more.
        const bundle = build(starter('world-islands'), target);
        const elements = looseElements(await filesOf(bundle, target), target).map((entry) =>
          entry.kind === 'minecraft:worldgen/noise' && entry.id.endsWith('/noise/land')
            ? { ...entry, data: { ...(entry.data as Record<string, Json>), base_octave: -6 } }
            : entry,
        );
        const presetId = (bundle.elements[1] as { id: string }).id;
        expect(await recogniseWorld(elements, presetId, target, lower, { prebuilt: table })).toBe(
          null,
        );
        // An extra element in the World Type's own folder would be lost: no match.
        const extra = [
          ...looseElements(await filesOf(bundle, target), target),
          {
            kind: 'minecraft:worldgen/noise',
            id: `${presetId}/noise/extra`,
            data: { base_octave: -4, amplitudes: [1] } as Json,
          },
        ];
        expect(await recogniseWorld(extra, presetId, target, lower, { prebuilt: table })).toBe(
          null,
        );
        // The table alone (as a worker asks once the fast path found nothing) finds every flow's
        // first answers and the world examples too.
        for (const flowId of WORLD_FLOW_IDS) {
          const flowBundle = build(starter(flowId), target);
          const id = (flowBundle.elements[1] as { id: string }).id;
          const plain = looseElements(await filesOf(flowBundle, target), target);
          const viaTable = await recogniseWorld(plain, id, target, lower, {
            parse: false,
            prebuilt: table,
          });
          expect(viaTable?.via, flowId).toBe('table');
          expect(viaTable?.flowId, flowId).toBe(flowId);
          expect(viaTable?.design, flowId).toEqual(worldFlowDesign(flowId));
        }
      },
      60_000,
    ); // The table: about a second a target on the cloud machine.
  },
);

describe('the World designer flow', () => {
  it('is in the Worlds group after the five flows, with a preset for each strip entry', () => {
    const flow = starter(WORLD_DESIGNER_FLOW_ID);
    expect(flow.title).toBe('World designer');
    expect(flow.creator?.group).toBe('worlds');
    const ids = libraryStarters.map((entry) => entry.id);
    expect(ids.indexOf(WORLD_DESIGNER_FLOW_ID)).toBe(ids.indexOf('world-empty-sky') + 1);
    const preset = flow.parameters?.find((parameter) => parameter.id === 'preset');
    expect(preset?.type === 'choice' ? preset.choices.map((choice) => choice.value) : []).toEqual(
      WORLD_DESIGN_PRESETS.map((entry) => entry.value),
    );
  });

  it("its Blank is the kind's default data, named", () => {
    expect(worldDesignFromPreset('blank', 'My World')).toEqual(WORLD_DESIGN_BLANK);
    expect(worldDesignFromPreset('blank', 'Green Lands')).toEqual({
      ...(WORLD_DESIGN_BLANK as Record<string, Json>),
      display_name: 'Green Lands',
    });
  });

  it.each(
    TARGETS.filter((target) => target.worldgen.designer !== undefined).map(
      (target) => [target.id, target] as const,
    ),
  )(
    'lowers every preset on %s; the flow presets as their flows at the first answers',
    async (_id, target) => {
      for (const entry of WORLD_DESIGN_PRESETS) {
        const bundle = build(starter(WORLD_DESIGNER_FLOW_ID), target, {
          world_name: 'Test World',
          preset: entry.value,
        });
        expect(bundle.elements.map((element) => element.kind)).toEqual([
          'minecraft:pack_mcmeta',
          WORLD_DESIGN_KIND,
        ]);
        const files = await filesOf(bundle, target);
        expect(files.length, entry.value).toBeGreaterThan(2);
        if (entry.flow !== undefined) {
          const flowFiles = await filesOf(
            build(starter(entry.flow), target, { world_name: 'Test World' }),
            target,
          );
          expect(hashOf(files), entry.value).toBe(hashOf(flowFiles));
        }
      }
    },
  );
});

describe("the registry view of a flow's design (B924)", () => {
  it('names the ids its lowering writes, so the export finds them', () => {
    const target = TARGETS[0] as TargetFacts;
    const bundle = build(starter('world-caves'), target, {});
    const design = bundle.elements.find((element) => element.kind === WORLD_DESIGN_KIND);
    if (design === undefined) throw new Error('no design');
    const element = createElement({ id: design.id, kind: design.kind, data: design.data });
    const project = {
      formatVersion: 1,
      name: 'Demo',
      targets: [target.id],
      plugins: [],
      settings: {},
      namespaces: [{ name: 'msm_starter', elements: [element], assets: [] }],
    } as unknown as Parameters<typeof dataRegistryIds>[0];
    const ids = dataRegistryIds(project, undefined, target);
    expect(ids['worldgen/world_preset']).toEqual([design.id]);
    expect(ids['worldgen/noise_settings']?.length).toBeGreaterThan(0);
    expect(ids['worldgen/noise']?.length).toBeGreaterThan(0);
    // Caves only has a dimension type of its own (its roof), named after the design.
    expect(ids.dimension_type).toEqual([`${design.id}_type`]);
    // Without the target's full facts nothing is added (the lowering needs the designer).
    expect(dataRegistryIds(project)['worldgen/world_preset']).toBeUndefined();
  });
});
