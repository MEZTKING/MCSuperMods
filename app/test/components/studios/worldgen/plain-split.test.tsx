// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * The worldgen Studios split into common sections and More options (ADR 0148 D1, plan B1193):
 * Biome, Placed feature, Tree and Dimension type, each over a real library example
 * (`examples/`) on both built-in targets.
 *
 * - The default view (every More options closed) is in plain words (`expectPlain`).
 * - With every More options open, no field is lost: the test ids and the labels of the form
 *   controls are those the Studio showed before the split (`BEFORE`, recorded on the base
 *   commit), plus only the More options buttons, the sections' whys and the parts named in
 *   `ADDED`.
 * - Each Studio's `common` list is not empty and holds its live view (the world map line).
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import {
  CommandStack,
  commands,
  type Element,
  type Project,
  type ResourceLocation,
} from '@msm/core';
import type { ElementKind } from '@msm/plugin-api';
import datapackPlugin from '@msm/plugin-datapack';
import worldgenPlugin from '@msm/plugin-worldgen';
import { createRegistryIndex } from '@msm/schemas';
import { builtInTargets, readVendoredJson, type TargetBundle } from '@msm/targets';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { useEffect, useReducer } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ElementForm } from '../../../../src/renderer/src/studios/ElementForm';
import type { SchemaContextState } from '../../../../src/renderer/src/studios/use-schema-context';
import { studios } from '../../../../src/renderer/src/studios/worldgen/studios';
import { schemaIndexFor } from '../../forms/schemas';
import { PRELOAD_TIMEOUT_MS, preloadChunks } from '../../lazy-chunks';
import { exampleProject, expectPlain } from '../../plain-sweep';

/** One Studio over a real example. */
interface Case {
  studio: string;
  entry: string;
  folder: string;
  id: string;
  /** The section holding the live view (the map line). */
  live: string;
  /** A test id there once the Studio's lazy parts are in. */
  ready: string;
}

const CASES: readonly Case[] = [
  {
    studio: 'Biome',
    entry: 'msm.worldgen.biome',
    folder: 'starters/custom_biome',
    id: 'msm_starter:amber_woods',
    live: 'biome-map',
    ready: 'biome-studio',
  },
  {
    studio: 'Placed feature',
    entry: 'msm.worldgen.placed-feature',
    folder: 'starters/custom_biome',
    id: 'msm_starter:amber_tree_placed',
    live: 'placed-feature-map',
    ready: 'placed-feature-studio',
  },
  {
    studio: 'Placed feature (ore)',
    entry: 'msm.worldgen.placed-feature',
    folder: 'starters/custom_ore',
    id: 'msm_starter:ore_ruby_placed',
    live: 'placed-feature-map',
    ready: 'placed-feature-studio',
  },
  {
    studio: 'Tree',
    entry: 'msm.worldgen.tree-feature',
    folder: 'starters/tree',
    id: 'msm_starter:rowan_tree',
    live: 'tree-map',
    ready: 'tree-feature-studio',
  },
  {
    studio: 'Dimension type',
    entry: 'msm.worldgen.dimension-type',
    folder: 'all-kinds',
    id: 'msm_examples:bright_lands',
    live: 'dimension-map',
    ready: 'dimension-type-studio',
  },
  {
    studio: 'Dimension type (frost realm)',
    entry: 'msm.worldgen.dimension-type',
    folder: 'flows/frost_realm',
    id: 'msm_examples:frost_realm_type',
    live: 'dimension-map',
    ready: 'dimension-type-studio',
  },
];

/** Under happy-dom, Vitest serves modules over HTTP (see `forms/schemas.ts`). */
function toPath(url: URL): string {
  if (url.protocol === 'file:') return fileURLToPath(url.href);
  const prefix = '/@fs/';
  if (url.pathname.startsWith(prefix))
    return decodeURIComponent(url.pathname.slice(prefix.length - 1));
  throw new Error(`Cannot read ${url.href} from the file system.`);
}

const states = new Map<TargetBundle, SchemaContextState>();
const projects = new Map<string, Project>();

beforeAll(async () => {
  for (const bundle of builtInTargets) {
    const vanilla = (await readVendoredJson(bundle, 'mcmetaRegistries', (url) =>
      readFile(toPath(url)),
    )) as Record<string, string[]>;
    const registries = createRegistryIndex({ vanilla });
    states.set(bundle, {
      status: 'ready',
      context: {
        target: bundle.target,
        schemaIndex: await schemaIndexFor(bundle),
        vanillaRegistries: vanilla,
        registries: () => registries,
      },
    });
  }
  for (const entry of CASES) {
    if (!projects.has(entry.folder)) projects.set(entry.folder, exampleProject(entry.folder));
  }
  await preloadChunks(
    () => import('../../../../src/renderer/src/studios/worldgen/BiomeStudio'),
    () => import('../../../../src/renderer/src/studios/worldgen/PlacedFeatureStudio'),
    () => import('../../../../src/renderer/src/studios/worldgen/TreeFeatureStudio'),
    () => import('../../../../src/renderer/src/studios/worldgen/DimensionTypeStudio'),
  );
}, PRELOAD_TIMEOUT_MS);
afterEach(() => {
  cleanup();
  globalThis.localStorage?.clear();
  window.msmMoreOptionsOpen = true;
});

function kindOf(id: string): ElementKind {
  const kind = [
    ...(worldgenPlugin.contributes.elementKinds ?? []),
    ...(datapackPlugin.contributes.elementKinds ?? []),
  ].find((entry) => entry.id === id);
  if (kind === undefined) throw new Error(`No kind ${id}.`);
  return kind;
}

function Harness(props: { stack: CommandStack; id: ResourceLocation; bundle: TargetBundle }) {
  const [, rerender] = useReducer((count: number) => count + 1, 0);
  useEffect(() => props.stack.subscribe(() => rerender()), [props.stack]);
  const subject = props.stack.state.namespaces
    .flatMap((namespace) => namespace.elements)
    .find((entry) => entry.id === props.id);
  if (subject === undefined) return null;
  return (
    <ElementForm
      project={props.stack.state}
      element={subject}
      kind={kindOf(subject.kind)}
      problems={[]}
      schema={states.get(props.bundle) as SchemaContextState}
      onChange={(pointer, value, options) =>
        props.stack.execute(commands.setElementValue(props.id, pointer, value, options ?? {}))
      }
      focusPointer={null}
      onFocused={vi.fn()}
    />
  );
}

/** Renders the case's Studio on `bundle` and waits until its lazy parts are in. */
async function show(entry: Case, bundle: TargetBundle): Promise<HTMLElement> {
  const project = projects.get(entry.folder) as Project;
  const subject = project.namespaces
    .flatMap((namespace) => namespace.elements)
    .find((element: Element) => element.id === entry.id);
  expect(subject, `${entry.id} in examples/${entry.folder}`).toBeDefined();
  const stack = new CommandStack(project);
  const { container } = render(
    <Harness stack={stack} id={entry.id as ResourceLocation} bundle={bundle} />,
  );
  await waitFor(
    () => {
      expect(container.textContent).not.toMatch(/Loading the|Loading…/);
      expect(container.querySelector(`[data-testid="${entry.ready}"]`)).not.toBeNull();
    },
    { timeout: 10_000 },
  );
  // Settle: parts sent to a More options arrive a render after their section (a portal).
  let before = '';
  for (let round = 0; round < 20; round += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
    });
    const now = container.innerHTML;
    if (now === before) break;
    before = now;
  }
  return container;
}

/** The label of a form control: its aria-label, its `<label for>` or the label around it. */
function controlLabel(control: globalThis.Element): string | null {
  const own = control.getAttribute('aria-label');
  if (own !== null) return own;
  const id = control.getAttribute('id');
  if (id !== null) {
    const label = control.ownerDocument.querySelector(`label[for="${CSS.escape(id)}"]`);
    if (label !== null) return label.textContent?.trim() ?? '';
  }
  const around = control.closest('label');
  return around === null ? null : (around.textContent?.trim() ?? '');
}

/**
 * Every test id and every form control's label outside Every setting (the schema form, the same
 * before and after), sorted.
 */
function fieldsOf(root: HTMLElement): string[] {
  const out = new Set<string>();
  const every = root.querySelector('[data-testid="every-setting"]');
  const outside = (node: globalThis.Element) =>
    every === null || node === every || !every.contains(node);
  for (const node of root.querySelectorAll('[data-testid]')) {
    if (outside(node)) out.add(`id:${node.getAttribute('data-testid')}`);
  }
  for (const node of root.querySelectorAll('input, select, textarea')) {
    if (!outside(node)) continue;
    const label = controlLabel(node);
    if (label !== null) out.add(`label:${label}`);
  }
  return [...out].sort();
}

const TARGETS = builtInTargets.map((bundle) => ({ name: bundle.target.mcVersion, bundle }));
const MATRIX = TARGETS.flatMap((target) =>
  CASES.map((entry) => ({ ...entry, target: target.name, bundle: target.bundle })),
);

describe('B1193: the common lists', () => {
  it.each(CASES)('$studio lists its sections and its map', (entry) => {
    const studio = studios.find((candidate) => candidate.id === entry.entry);
    expect(studio?.common?.length ?? 0).toBeGreaterThan(0);
    expect(studio?.common).toContain(entry.live);
  });
});

describe('B1193: the default view is plain', () => {
  it.each(MATRIX)('$studio on $target', async (entry) => {
    window.msmMoreOptionsOpen = false;
    const container = await show(entry, entry.bundle);
    expect(container.querySelector(`[data-testid="${entry.live}"]`)).not.toBeNull();
    expect(container.querySelector('[data-testid="studio-see-map"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="studio-walk-in-it"]')).not.toBeNull();
    expectPlain(container);
  });
});

describe('B1193: no field lost with every More options open', () => {
  it.each(MATRIX)('$studio on $target', async (entry) => {
    window.msmMoreOptionsOpen = true;
    const container = await show(entry, entry.bundle);
    const now = fieldsOf(container);
    if (process.env.B1193_DUMP_FILE !== undefined) {
      const { appendFileSync } = await import('node:fs');
      appendFileSync(
        process.env.B1193_DUMP_FILE,
        `${JSON.stringify({ key: `${entry.studio}@${entry.target}`, fields: now })}\n`,
      );
      return;
    }
    const before = beforeOf(entry.studio, entry.bundle);
    expect(before.length).toBeGreaterThan(0);
    const lost = before
      .map((field) => RENAMED[field] ?? field)
      .filter((field) => !now.includes(field));
    expect(lost).toEqual([]);
    const added = [...(ADDED[entry.studio] ?? []), ...Object.values(RENAMED)];
    const extra = now.filter(
      (field) => !before.includes(field) && !STRUCTURE.test(field) && !added.includes(field),
    );
    expect(extra).toEqual([]);
  });
});

/** What a split may add: More options buttons and contents, and the sections' whys. */
const STRUCTURE = /^id:(more-options-.*|.*-why)$/;

/** The spawn rows of the Biome example by name (the mob chips), four of each category. */
const SPAWN_CHIPS = ['creature', 'monster'].flatMap((category) =>
  [0, 1, 2, 3].map((index) => `id:biome-spawn-${category}-${index}-plain`),
);

/** The parts each Studio gained on purpose (beyond {@link STRUCTURE}): the map section, names. */
const ADDED: Readonly<Record<string, readonly string[]>> = {
  Biome: ['id:biome-map', ...SPAWN_CHIPS],
  'Placed feature': ['id:placed-feature-map', 'id:placed-feature-feature-plain'],
  'Placed feature (ore)': ['id:placed-feature-map', 'id:placed-feature-feature-plain'],
  Tree: [
    'id:tree-map',
    'id:tree-trunk_provider-block-plain',
    'id:tree-foliage_provider-block-plain',
    'id:tree-below_trunk_provider-reference-plain',
  ],
  'Dimension type': [
    'id:dimension-map',
    'id:dimension-default_clock-plain',
    'id:dimension-timelines-plain',
  ],
  'Dimension type (frost realm)': [
    'id:dimension-map',
    'id:dimension-default_clock-plain',
    'id:dimension-timelines-plain',
  ],
};

/** Labels said in words now (the key the label named before, B1193). */
const RENAMED: Readonly<Record<string, string>> = {
  'label:Lowest block (min y)': 'label:Lowest block',
  // The tree placers' schema sub-forms read words where the view is plain (B1195).
  'label:base_height': 'label:Base height',
  'label:base_height slider': 'label:Base height slider',
  'label:height': 'label:Height',
  'label:height slider': 'label:Height slider',
  'label:height_rand_a': 'label:Height rand a',
  'label:height_rand_a slider': 'label:Height rand a slider',
  'label:height_rand_b': 'label:Height rand b',
  'label:height_rand_b slider': 'label:Height rand b slider',
  'label:offset': 'label:Offset',
  'label:offset slider': 'label:Offset slider',
  'label:radius': 'label:Radius',
  'label:radius slider': 'label:Radius slider',
  'label:offset variant': 'label:Offset variant',
  'label:radius variant': 'label:Radius variant',
};

/** The fields each case showed before the split, every More options open (the base commit). */
/**
 * The record of `studio` on `bundle`'s version. An older version (ADR 0158) had no Studios before
 * the split: its record is the oldest current version's, less the fields its own schema does not
 * have (ADR 0158 D5: the dimension type's clock and two light attributes came after 1.21.11).
 */
function beforeOf(studio: string, bundle: TargetBundle): readonly string[] {
  const own = BEFORE[`${studio}@${bundle.target.mcVersion}`];
  if (own !== undefined || bundle.target.support !== 'older') return own ?? [];
  const current = builtInTargets.filter((one) => one.target.support !== 'older').at(-1);
  const record = BEFORE[`${studio}@${current?.target.mcVersion}`] ?? [];
  return record.filter((field) => !OLDER_LEFT_OUT.includes(field));
}

/** The fields of the 26.x dimension type that an older version's schema does not have. */
const OLDER_LEFT_OUT: readonly string[] = [
  'id:dimension-attr-ambient_light_color',
  'id:dimension-attr-block_light_tint',
  'id:dimension-default_clock',
  'id:dimension-default_clock-plain',
  'label:Ambient light colour',
  'label:Block light tint',
  'label:Clock',
];

const BEFORE: Readonly<Record<string, readonly string[]>> = {
  'Biome@26.3': [
    'id:biome-carvers',
    'id:biome-carvers-why',
    'id:biome-climate',
    'id:biome-climate-why',
    'id:biome-colour-dry_foliage_color',
    'id:biome-colour-fog_color',
    'id:biome-colour-foliage_color',
    'id:biome-colour-grass_color',
    'id:biome-colour-sky_color',
    'id:biome-colour-water_color',
    'id:biome-colour-water_fog_color',
    'id:biome-colours',
    'id:biome-colours-why',
    'id:biome-features',
    'id:biome-features-why',
    'id:biome-spawn-costs',
    'id:biome-spawns',
    'id:biome-spawns-ambient',
    'id:biome-spawns-axolotls',
    'id:biome-spawns-creature',
    'id:biome-spawns-misc',
    'id:biome-spawns-monster',
    'id:biome-spawns-underground_water_creature',
    'id:biome-spawns-water_ambient',
    'id:biome-spawns-water_creature',
    'id:biome-spawns-why',
    'id:biome-step-0',
    'id:biome-step-1',
    'id:biome-step-10',
    'id:biome-step-2',
    'id:biome-step-3',
    'id:biome-step-4',
    'id:biome-step-5',
    'id:biome-step-6',
    'id:biome-step-7',
    'id:biome-step-8',
    'id:biome-step-9',
    'id:biome-studio',
    'id:every-setting',
    'id:more-options-biome-features',
    'id:more-options-biome-features-content',
    'id:studio-map-line',
    'id:studio-see-map',
    'id:studio-walk-in-it',
    'label:Carvers item 1',
    'label:Carvers item 1 variant',
    'label:Carvers item 2',
    'label:Carvers item 2 variant',
    'label:Carvers item 3',
    'label:Carvers item 3 variant',
    'label:Carvers variant',
    'label:Creature spawn 1 entity',
    'label:Creature spawn 1 maximum count',
    'label:Creature spawn 1 minimum count',
    'label:Creature spawn 1 weight',
    'label:Creature spawn 2 entity',
    'label:Creature spawn 2 maximum count',
    'label:Creature spawn 2 minimum count',
    'label:Creature spawn 2 weight',
    'label:Creature spawn 3 entity',
    'label:Creature spawn 3 maximum count',
    'label:Creature spawn 3 minimum count',
    'label:Creature spawn 3 weight',
    'label:Creature spawn 4 entity',
    'label:Creature spawn 4 maximum count',
    'label:Creature spawn 4 minimum count',
    'label:Creature spawn 4 weight',
    'label:Downfall',
    'label:Dry foliage colour',
    'label:Fluid springs features 1',
    'label:Fluid springs features 2',
    'label:Fog colour',
    'label:Foliage colour',
    'label:Grass colour',
    'label:Grass colour modifier',
    'label:Lakes features 1',
    'label:Lakes features 2',
    'label:Local modifications features 1',
    'label:Monster spawn 1 entity',
    'label:Monster spawn 1 maximum count',
    'label:Monster spawn 1 minimum count',
    'label:Monster spawn 1 weight',
    'label:Monster spawn 2 entity',
    'label:Monster spawn 2 maximum count',
    'label:Monster spawn 2 minimum count',
    'label:Monster spawn 2 weight',
    'label:Monster spawn 3 entity',
    'label:Monster spawn 3 maximum count',
    'label:Monster spawn 3 minimum count',
    'label:Monster spawn 3 weight',
    'label:Monster spawn 4 entity',
    'label:Monster spawn 4 maximum count',
    'label:Monster spawn 4 minimum count',
    'label:Monster spawn 4 weight',
    'label:New entry in Fluid springs features',
    'label:New entry in Lakes features',
    'label:New entry in Local modifications features',
    'label:New entry in Raw generation features',
    'label:New entry in Strongholds features',
    'label:New entry in Surface structures features',
    'label:New entry in Top layer modification features',
    'label:New entry in Underground decoration features',
    'label:New entry in Underground ores features',
    'label:New entry in Underground structures features',
    'label:New entry in Vegetal decoration features',
    'label:New key in Spawn costs',
    'label:Precipitation',
    'label:Sky colour',
    'label:Temperature',
    'label:Temperature modifier',
    'label:Top layer modification features 1',
    'label:Underground ores features 1',
    'label:Underground ores features 10',
    'label:Underground ores features 11',
    'label:Underground ores features 12',
    'label:Underground ores features 13',
    'label:Underground ores features 14',
    'label:Underground ores features 15',
    'label:Underground ores features 16',
    'label:Underground ores features 17',
    'label:Underground ores features 18',
    'label:Underground ores features 19',
    'label:Underground ores features 2',
    'label:Underground ores features 20',
    'label:Underground ores features 21',
    'label:Underground ores features 22',
    'label:Underground ores features 23',
    'label:Underground ores features 24',
    'label:Underground ores features 25',
    'label:Underground ores features 26',
    'label:Underground ores features 3',
    'label:Underground ores features 4',
    'label:Underground ores features 5',
    'label:Underground ores features 6',
    'label:Underground ores features 7',
    'label:Underground ores features 8',
    'label:Underground ores features 9',
    'label:Underground structures features 1',
    'label:Underground structures features 2',
    'label:Vegetal decoration features 1',
    'label:Vegetal decoration features 2',
    'label:Vegetal decoration features 3',
    'label:Vegetal decoration features 4',
    'label:Vegetal decoration features 5',
    'label:Vegetal decoration features 6',
    'label:Vegetal decoration features 7',
    'label:Water colour',
    'label:Water fog colour',
  ],
  'Biome@26.4': [
    'id:biome-carvers',
    'id:biome-carvers-why',
    'id:biome-climate',
    'id:biome-climate-why',
    'id:biome-colour-dry_foliage_color',
    'id:biome-colour-fog_color',
    'id:biome-colour-foliage_color',
    'id:biome-colour-grass_color',
    'id:biome-colour-sky_color',
    'id:biome-colour-water_color',
    'id:biome-colour-water_fog_color',
    'id:biome-colours',
    'id:biome-colours-why',
    'id:biome-features',
    'id:biome-features-why',
    'id:biome-spawn-costs',
    'id:biome-spawns',
    'id:biome-spawns-ambient',
    'id:biome-spawns-axolotls',
    'id:biome-spawns-creature',
    'id:biome-spawns-misc',
    'id:biome-spawns-monster',
    'id:biome-spawns-underground_water_creature',
    'id:biome-spawns-water_ambient',
    'id:biome-spawns-water_creature',
    'id:biome-spawns-why',
    'id:biome-step-0',
    'id:biome-step-1',
    'id:biome-step-10',
    'id:biome-step-2',
    'id:biome-step-3',
    'id:biome-step-4',
    'id:biome-step-5',
    'id:biome-step-6',
    'id:biome-step-7',
    'id:biome-step-8',
    'id:biome-step-9',
    'id:biome-studio',
    'id:every-setting',
    'id:more-options-biome-features',
    'id:more-options-biome-features-content',
    'id:studio-map-line',
    'id:studio-see-map',
    'id:studio-walk-in-it',
    'label:Carvers item 1',
    'label:Carvers item 1 variant',
    'label:Carvers item 2',
    'label:Carvers item 2 variant',
    'label:Carvers item 3',
    'label:Carvers item 3 variant',
    'label:Carvers variant',
    'label:Creature spawn 1 entity',
    'label:Creature spawn 1 maximum count',
    'label:Creature spawn 1 minimum count',
    'label:Creature spawn 1 weight',
    'label:Creature spawn 2 entity',
    'label:Creature spawn 2 maximum count',
    'label:Creature spawn 2 minimum count',
    'label:Creature spawn 2 weight',
    'label:Creature spawn 3 entity',
    'label:Creature spawn 3 maximum count',
    'label:Creature spawn 3 minimum count',
    'label:Creature spawn 3 weight',
    'label:Creature spawn 4 entity',
    'label:Creature spawn 4 maximum count',
    'label:Creature spawn 4 minimum count',
    'label:Creature spawn 4 weight',
    'label:Downfall',
    'label:Dry foliage colour',
    'label:Fluid springs features 1',
    'label:Fluid springs features 2',
    'label:Fog colour',
    'label:Foliage colour',
    'label:Grass colour',
    'label:Grass colour modifier',
    'label:Lakes features 1',
    'label:Lakes features 2',
    'label:Local modifications features 1',
    'label:Monster spawn 1 entity',
    'label:Monster spawn 1 maximum count',
    'label:Monster spawn 1 minimum count',
    'label:Monster spawn 1 weight',
    'label:Monster spawn 2 entity',
    'label:Monster spawn 2 maximum count',
    'label:Monster spawn 2 minimum count',
    'label:Monster spawn 2 weight',
    'label:Monster spawn 3 entity',
    'label:Monster spawn 3 maximum count',
    'label:Monster spawn 3 minimum count',
    'label:Monster spawn 3 weight',
    'label:Monster spawn 4 entity',
    'label:Monster spawn 4 maximum count',
    'label:Monster spawn 4 minimum count',
    'label:Monster spawn 4 weight',
    'label:New entry in Fluid springs features',
    'label:New entry in Lakes features',
    'label:New entry in Local modifications features',
    'label:New entry in Raw generation features',
    'label:New entry in Strongholds features',
    'label:New entry in Surface structures features',
    'label:New entry in Top layer modification features',
    'label:New entry in Underground decoration features',
    'label:New entry in Underground ores features',
    'label:New entry in Underground structures features',
    'label:New entry in Vegetal decoration features',
    'label:New key in Spawn costs',
    'label:Precipitation',
    'label:Sky colour',
    'label:Temperature',
    'label:Temperature modifier',
    'label:Top layer modification features 1',
    'label:Underground ores features 1',
    'label:Underground ores features 10',
    'label:Underground ores features 11',
    'label:Underground ores features 12',
    'label:Underground ores features 13',
    'label:Underground ores features 14',
    'label:Underground ores features 15',
    'label:Underground ores features 16',
    'label:Underground ores features 17',
    'label:Underground ores features 18',
    'label:Underground ores features 19',
    'label:Underground ores features 2',
    'label:Underground ores features 20',
    'label:Underground ores features 21',
    'label:Underground ores features 22',
    'label:Underground ores features 23',
    'label:Underground ores features 24',
    'label:Underground ores features 25',
    'label:Underground ores features 26',
    'label:Underground ores features 3',
    'label:Underground ores features 4',
    'label:Underground ores features 5',
    'label:Underground ores features 6',
    'label:Underground ores features 7',
    'label:Underground ores features 8',
    'label:Underground ores features 9',
    'label:Underground structures features 1',
    'label:Underground structures features 2',
    'label:Vegetal decoration features 1',
    'label:Vegetal decoration features 2',
    'label:Vegetal decoration features 3',
    'label:Vegetal decoration features 4',
    'label:Vegetal decoration features 5',
    'label:Vegetal decoration features 6',
    'label:Vegetal decoration features 7',
    'label:Water colour',
    'label:Water fog colour',
  ],
  'Dimension type (frost realm)@26.3': [
    'id:dimension-ambient-particles',
    'id:dimension-attr-ambient_light_color',
    'id:dimension-attr-block_light_tint',
    'id:dimension-attr-can_pillager_patrol_spawn',
    'id:dimension-attr-can_start_raid',
    'id:dimension-attr-cloud_color',
    'id:dimension-attr-cloud_height',
    'id:dimension-attr-fast_lava',
    'id:dimension-attr-fog_color',
    'id:dimension-attr-increased_fire_burnout',
    'id:dimension-attr-monsters_burn',
    'id:dimension-attr-moon_angle',
    'id:dimension-attr-nether_portal_spawns_piglin',
    'id:dimension-attr-piglins_zombify',
    'id:dimension-attr-respawn_anchor_works',
    'id:dimension-attr-sky_color',
    'id:dimension-attr-sky_light_color',
    'id:dimension-attr-sky_light_factor',
    'id:dimension-attr-sky_light_level',
    'id:dimension-attr-snow_golem_melts',
    'id:dimension-attr-star_angle',
    'id:dimension-attr-star_brightness',
    'id:dimension-attr-sun_angle',
    'id:dimension-attr-sunrise_sunset_color',
    'id:dimension-attr-water_evaporates',
    'id:dimension-beds',
    'id:dimension-cardinal_light',
    'id:dimension-default_clock',
    'id:dimension-field-ambient_light',
    'id:dimension-field-coordinate_scale',
    'id:dimension-field-has_ceiling',
    'id:dimension-field-has_skylight',
    'id:dimension-field-height',
    'id:dimension-field-logical_height',
    'id:dimension-field-min_y',
    'id:dimension-field-monster_spawn_block_light_limit',
    'id:dimension-height',
    'id:dimension-height-why',
    'id:dimension-light',
    'id:dimension-light-why',
    'id:dimension-rules',
    'id:dimension-rules-why',
    'id:dimension-sky',
    'id:dimension-sky-sun',
    'id:dimension-sky-swatch',
    'id:dimension-sky-why',
    'id:dimension-skybox',
    'id:dimension-spawn-light-max',
    'id:dimension-spawn-light-min',
    'id:dimension-spawning',
    'id:dimension-spawning-why',
    'id:dimension-time',
    'id:dimension-time-mode',
    'id:dimension-time-why',
    'id:dimension-timelines',
    'id:dimension-type-studio',
    'id:every-setting',
    'id:studio-map-line',
    'id:studio-see-map',
    'id:studio-walk-in-it',
    'label:Ambient light',
    'label:Ambient light colour',
    'label:Beds',
    'label:Block light limit',
    'label:Block light tint',
    'label:Ceiling (a roof of bedrock)',
    'label:Clock',
    'label:Cloud colour',
    'label:Cloud colour opacity',
    'label:Cloud height',
    'label:Distance scale',
    'label:Fire burns out faster',
    'label:Fog colour',
    'label:Height',
    'label:Highest monster spawn light',
    'label:Lava flows fast',
    'label:Light on block sides',
    'label:Logical height',
    'label:Lowest block (min y)',
    'label:Lowest monster spawn light',
    'label:Monsters burn in daylight',
    'label:Moon angle',
    'label:Piglins turn into zombies',
    'label:Pillager patrols',
    'label:Portals spawn zombified piglins',
    'label:Raids can start',
    'label:Respawn anchors work',
    'label:Sky colour',
    'label:Sky light',
    'label:Sky light colour',
    'label:Sky light level',
    'label:Sky light strength',
    'label:Sky picture',
    'label:Snow golems melt',
    'label:Star angle',
    'label:Star brightness',
    'label:Sun angle',
    'label:Sunrise colour',
    'label:Time of day',
    'label:Timelines',
    'label:Water evaporates',
  ],
  'Dimension type (frost realm)@26.4': [
    'id:dimension-ambient-particles',
    'id:dimension-attr-ambient_light_color',
    'id:dimension-attr-block_light_tint',
    'id:dimension-attr-can_pillager_patrol_spawn',
    'id:dimension-attr-can_start_raid',
    'id:dimension-attr-cloud_color',
    'id:dimension-attr-cloud_height',
    'id:dimension-attr-fast_lava',
    'id:dimension-attr-fog_color',
    'id:dimension-attr-has_sky_occluder',
    'id:dimension-attr-increased_fire_burnout',
    'id:dimension-attr-monsters_burn',
    'id:dimension-attr-moon_angle',
    'id:dimension-attr-nether_portal_spawns_piglin',
    'id:dimension-attr-piglins_zombify',
    'id:dimension-attr-respawn_anchor_works',
    'id:dimension-attr-sky_color',
    'id:dimension-attr-sky_light_color',
    'id:dimension-attr-sky_light_factor',
    'id:dimension-attr-sky_light_level',
    'id:dimension-attr-snow_golem_melts',
    'id:dimension-attr-star_angle',
    'id:dimension-attr-star_brightness',
    'id:dimension-attr-sun_angle',
    'id:dimension-attr-sunrise_sunset_color',
    'id:dimension-attr-water_evaporates',
    'id:dimension-beds',
    'id:dimension-cardinal_light',
    'id:dimension-default_clock',
    'id:dimension-field-ambient_light',
    'id:dimension-field-coordinate_scale',
    'id:dimension-field-has_ceiling',
    'id:dimension-field-has_skylight',
    'id:dimension-field-height',
    'id:dimension-field-logical_height',
    'id:dimension-field-min_y',
    'id:dimension-field-monster_spawn_block_light_limit',
    'id:dimension-height',
    'id:dimension-height-why',
    'id:dimension-light',
    'id:dimension-light-why',
    'id:dimension-rules',
    'id:dimension-rules-why',
    'id:dimension-sky',
    'id:dimension-sky-sun',
    'id:dimension-sky-swatch',
    'id:dimension-sky-why',
    'id:dimension-skybox',
    'id:dimension-spawn-light-max',
    'id:dimension-spawn-light-min',
    'id:dimension-spawning',
    'id:dimension-spawning-why',
    'id:dimension-time',
    'id:dimension-time-mode',
    'id:dimension-time-why',
    'id:dimension-timelines',
    'id:dimension-type-studio',
    'id:every-setting',
    'id:studio-map-line',
    'id:studio-see-map',
    'id:studio-walk-in-it',
    'label:Ambient light',
    'label:Ambient light colour',
    'label:Beds',
    'label:Block light limit',
    'label:Block light tint',
    'label:Ceiling (a roof of bedrock)',
    'label:Clock',
    'label:Cloud colour',
    'label:Cloud colour opacity',
    'label:Cloud height',
    'label:Distance scale',
    'label:Fire burns out faster',
    'label:Fog colour',
    'label:Height',
    'label:Highest monster spawn light',
    'label:Lava flows fast',
    'label:Light on block sides',
    'label:Logical height',
    'label:Lowest block (min y)',
    'label:Lowest monster spawn light',
    'label:Monsters burn in daylight',
    'label:Moon angle',
    'label:Piglins turn into zombies',
    'label:Pillager patrols',
    'label:Portals spawn zombified piglins',
    'label:Raids can start',
    'label:Respawn anchors work',
    'label:Sky colour',
    'label:Sky hidden above',
    'label:Sky light',
    'label:Sky light colour',
    'label:Sky light level',
    'label:Sky light strength',
    'label:Sky picture',
    'label:Snow golems melt',
    'label:Star angle',
    'label:Star brightness',
    'label:Sun angle',
    'label:Sunrise colour',
    'label:Time of day',
    'label:Timelines',
    'label:Water evaporates',
  ],
  'Dimension type@26.3': [
    'id:dimension-ambient-particles',
    'id:dimension-attr-ambient_light_color',
    'id:dimension-attr-block_light_tint',
    'id:dimension-attr-can_pillager_patrol_spawn',
    'id:dimension-attr-can_start_raid',
    'id:dimension-attr-cloud_color',
    'id:dimension-attr-cloud_height',
    'id:dimension-attr-fast_lava',
    'id:dimension-attr-fog_color',
    'id:dimension-attr-increased_fire_burnout',
    'id:dimension-attr-monsters_burn',
    'id:dimension-attr-moon_angle',
    'id:dimension-attr-nether_portal_spawns_piglin',
    'id:dimension-attr-piglins_zombify',
    'id:dimension-attr-respawn_anchor_works',
    'id:dimension-attr-sky_color',
    'id:dimension-attr-sky_light_color',
    'id:dimension-attr-sky_light_factor',
    'id:dimension-attr-sky_light_level',
    'id:dimension-attr-snow_golem_melts',
    'id:dimension-attr-star_angle',
    'id:dimension-attr-star_brightness',
    'id:dimension-attr-sun_angle',
    'id:dimension-attr-sunrise_sunset_color',
    'id:dimension-attr-water_evaporates',
    'id:dimension-beds',
    'id:dimension-cardinal_light',
    'id:dimension-default_clock',
    'id:dimension-field-ambient_light',
    'id:dimension-field-coordinate_scale',
    'id:dimension-field-has_ceiling',
    'id:dimension-field-has_skylight',
    'id:dimension-field-height',
    'id:dimension-field-logical_height',
    'id:dimension-field-min_y',
    'id:dimension-field-monster_spawn_block_light_limit',
    'id:dimension-height',
    'id:dimension-height-why',
    'id:dimension-light',
    'id:dimension-light-why',
    'id:dimension-rules',
    'id:dimension-rules-why',
    'id:dimension-sky',
    'id:dimension-sky-sun',
    'id:dimension-sky-swatch',
    'id:dimension-sky-why',
    'id:dimension-skybox',
    'id:dimension-spawn-light-max',
    'id:dimension-spawn-light-min',
    'id:dimension-spawning',
    'id:dimension-spawning-why',
    'id:dimension-time',
    'id:dimension-time-mode',
    'id:dimension-time-why',
    'id:dimension-timelines',
    'id:dimension-type-studio',
    'id:every-setting',
    'id:studio-map-line',
    'id:studio-see-map',
    'id:studio-walk-in-it',
    'label:Ambient light',
    'label:Ambient light colour',
    'label:Beds',
    'label:Block light limit',
    'label:Block light tint',
    'label:Ceiling (a roof of bedrock)',
    'label:Clock',
    'label:Cloud colour',
    'label:Cloud height',
    'label:Distance scale',
    'label:Fire burns out faster',
    'label:Fog colour',
    'label:Height',
    'label:Highest monster spawn light',
    'label:Lava flows fast',
    'label:Light on block sides',
    'label:Logical height',
    'label:Lowest block (min y)',
    'label:Lowest monster spawn light',
    'label:Monsters burn in daylight',
    'label:Moon angle',
    'label:Piglins turn into zombies',
    'label:Pillager patrols',
    'label:Portals spawn zombified piglins',
    'label:Raids can start',
    'label:Respawn anchors work',
    'label:Sky colour',
    'label:Sky light',
    'label:Sky light colour',
    'label:Sky light level',
    'label:Sky light strength',
    'label:Sky picture',
    'label:Snow golems melt',
    'label:Star angle',
    'label:Star brightness',
    'label:Sun angle',
    'label:Sunrise colour',
    'label:Time of day',
    'label:Timelines',
    'label:Water evaporates',
  ],
  'Dimension type@26.4': [
    'id:dimension-ambient-particles',
    'id:dimension-attr-ambient_light_color',
    'id:dimension-attr-block_light_tint',
    'id:dimension-attr-can_pillager_patrol_spawn',
    'id:dimension-attr-can_start_raid',
    'id:dimension-attr-cloud_color',
    'id:dimension-attr-cloud_height',
    'id:dimension-attr-fast_lava',
    'id:dimension-attr-fog_color',
    'id:dimension-attr-has_sky_occluder',
    'id:dimension-attr-increased_fire_burnout',
    'id:dimension-attr-monsters_burn',
    'id:dimension-attr-moon_angle',
    'id:dimension-attr-nether_portal_spawns_piglin',
    'id:dimension-attr-piglins_zombify',
    'id:dimension-attr-respawn_anchor_works',
    'id:dimension-attr-sky_color',
    'id:dimension-attr-sky_light_color',
    'id:dimension-attr-sky_light_factor',
    'id:dimension-attr-sky_light_level',
    'id:dimension-attr-snow_golem_melts',
    'id:dimension-attr-star_angle',
    'id:dimension-attr-star_brightness',
    'id:dimension-attr-sun_angle',
    'id:dimension-attr-sunrise_sunset_color',
    'id:dimension-attr-water_evaporates',
    'id:dimension-beds',
    'id:dimension-cardinal_light',
    'id:dimension-default_clock',
    'id:dimension-field-ambient_light',
    'id:dimension-field-coordinate_scale',
    'id:dimension-field-has_ceiling',
    'id:dimension-field-has_skylight',
    'id:dimension-field-height',
    'id:dimension-field-logical_height',
    'id:dimension-field-min_y',
    'id:dimension-field-monster_spawn_block_light_limit',
    'id:dimension-height',
    'id:dimension-height-why',
    'id:dimension-light',
    'id:dimension-light-why',
    'id:dimension-rules',
    'id:dimension-rules-why',
    'id:dimension-sky',
    'id:dimension-sky-sun',
    'id:dimension-sky-swatch',
    'id:dimension-sky-why',
    'id:dimension-skybox',
    'id:dimension-spawn-light-max',
    'id:dimension-spawn-light-min',
    'id:dimension-spawning',
    'id:dimension-spawning-why',
    'id:dimension-time',
    'id:dimension-time-mode',
    'id:dimension-time-why',
    'id:dimension-timelines',
    'id:dimension-type-studio',
    'id:every-setting',
    'id:studio-map-line',
    'id:studio-see-map',
    'id:studio-walk-in-it',
    'label:Ambient light',
    'label:Ambient light colour',
    'label:Beds',
    'label:Block light limit',
    'label:Block light tint',
    'label:Ceiling (a roof of bedrock)',
    'label:Clock',
    'label:Cloud colour',
    'label:Cloud height',
    'label:Distance scale',
    'label:Fire burns out faster',
    'label:Fog colour',
    'label:Height',
    'label:Highest monster spawn light',
    'label:Lava flows fast',
    'label:Light on block sides',
    'label:Logical height',
    'label:Lowest block (min y)',
    'label:Lowest monster spawn light',
    'label:Monsters burn in daylight',
    'label:Moon angle',
    'label:Piglins turn into zombies',
    'label:Pillager patrols',
    'label:Portals spawn zombified piglins',
    'label:Raids can start',
    'label:Respawn anchors work',
    'label:Sky colour',
    'label:Sky hidden above',
    'label:Sky light',
    'label:Sky light colour',
    'label:Sky light level',
    'label:Sky light strength',
    'label:Sky picture',
    'label:Snow golems melt',
    'label:Star angle',
    'label:Star brightness',
    'label:Sun angle',
    'label:Sunrise colour',
    'label:Time of day',
    'label:Timelines',
    'label:Water evaporates',
  ],
  'Placed feature (ore)@26.3': [
    'id:every-setting',
    'id:placed-feature-feature',
    'id:placed-feature-feature-section',
    'id:placed-feature-feature-section-why',
    'id:placed-feature-modifiers',
    'id:placed-feature-modifiers-why',
    'id:placed-feature-studio',
    'id:placed-feature-used-in',
    'id:placed-feature-used-in-why',
    'id:placement-modifier-0',
    'id:placement-modifier-1',
    'id:placement-modifier-2',
    'id:placement-modifier-3',
    'id:studio-map-line',
    'id:studio-see-map',
    'id:studio-walk-in-it',
    'label:Configured feature',
    'label:Modifier 1 type',
    'label:Modifier 2 type',
    'label:Modifier 3 type',
    'label:Modifier 4 type',
    'label:New modifier type',
    'label:absolute',
    'label:count',
    'label:count slider',
    'label:count variant',
    'label:height variant',
    'label:max_inclusive variant',
    'label:min_inclusive variant',
    'label:type',
  ],
  'Placed feature (ore)@26.4': [
    'id:every-setting',
    'id:placed-feature-feature',
    'id:placed-feature-feature-section',
    'id:placed-feature-feature-section-why',
    'id:placed-feature-modifiers',
    'id:placed-feature-modifiers-why',
    'id:placed-feature-studio',
    'id:placed-feature-used-in',
    'id:placed-feature-used-in-why',
    'id:placement-modifier-0',
    'id:placement-modifier-1',
    'id:placement-modifier-2',
    'id:placement-modifier-3',
    'id:studio-map-line',
    'id:studio-see-map',
    'id:studio-walk-in-it',
    'label:Configured feature',
    'label:Modifier 1 type',
    'label:Modifier 2 type',
    'label:Modifier 3 type',
    'label:Modifier 4 type',
    'label:New modifier type',
    'label:absolute',
    'label:count',
    'label:count slider',
    'label:count variant',
    'label:height variant',
    'label:max_inclusive variant',
    'label:min_inclusive variant',
    'label:type',
  ],
  'Placed feature@26.3': [
    'id:every-setting',
    'id:placed-feature-feature',
    'id:placed-feature-feature-section',
    'id:placed-feature-feature-section-why',
    'id:placed-feature-modifiers',
    'id:placed-feature-modifiers-why',
    'id:placed-feature-studio',
    'id:placed-feature-used-in',
    'id:placed-feature-used-in-why',
    'id:placement-modifier-0',
    'id:placement-modifier-1',
    'id:placement-modifier-2',
    'id:placement-modifier-3',
    'id:placement-modifier-4',
    'id:placement-modifier-5',
    'id:studio-map-line',
    'id:studio-see-map',
    'id:studio-walk-in-it',
    'label:Configured feature',
    'label:Modifier 1 type',
    'label:Modifier 2 type',
    'label:Modifier 3 type',
    'label:Modifier 4 type',
    'label:Modifier 5 type',
    'label:Modifier 6 type',
    'label:New modifier type',
    'label:count variant',
    'label:heightmap',
    'label:max_inclusive',
    'label:max_inclusive slider',
    'label:max_water_depth',
    'label:min_inclusive',
    'label:min_inclusive slider',
    'label:state',
    'label:state variant',
    'label:type',
  ],
  'Placed feature@26.4': [
    'id:every-setting',
    'id:placed-feature-feature',
    'id:placed-feature-feature-section',
    'id:placed-feature-feature-section-why',
    'id:placed-feature-modifiers',
    'id:placed-feature-modifiers-why',
    'id:placed-feature-studio',
    'id:placed-feature-used-in',
    'id:placed-feature-used-in-why',
    'id:placement-modifier-0',
    'id:placement-modifier-1',
    'id:placement-modifier-2',
    'id:placement-modifier-3',
    'id:placement-modifier-4',
    'id:placement-modifier-5',
    'id:studio-map-line',
    'id:studio-see-map',
    'id:studio-walk-in-it',
    'label:Configured feature',
    'label:Modifier 1 type',
    'label:Modifier 2 type',
    'label:Modifier 3 type',
    'label:Modifier 4 type',
    'label:Modifier 5 type',
    'label:Modifier 6 type',
    'label:New modifier type',
    'label:count variant',
    'label:heightmap',
    'label:max_inclusive',
    'label:max_inclusive slider',
    'label:max_water_depth',
    'label:min_inclusive',
    'label:min_inclusive slider',
    'label:state',
    'label:state variant',
    'label:type',
  ],
  'Tree@26.3': [
    'id:every-setting',
    'id:studio-map-line',
    'id:studio-see-map',
    'id:studio-walk-in-it',
    'id:tree-below-section',
    'id:tree-below-section-why',
    'id:tree-below_trunk_provider',
    'id:tree-decorators-section',
    'id:tree-decorators-section-why',
    'id:tree-feature-studio',
    'id:tree-foliage_placer-type',
    'id:tree-foliage_provider',
    'id:tree-leaves-section',
    'id:tree-leaves-section-why',
    'id:tree-trunk-section',
    'id:tree-trunk-section-why',
    'id:tree-trunk_placer-type',
    'id:tree-trunk_provider',
    'label:Ground block provider',
    'label:Ground block source',
    'label:Leaves block',
    'label:Leaves block source',
    'label:Leaves shape',
    'label:New decorator type',
    'label:Trunk block',
    'label:Trunk block source',
    'label:Trunk shape',
    'label:base_height',
    'label:base_height slider',
    'label:height',
    'label:height slider',
    'label:height_rand_a',
    'label:height_rand_a slider',
    'label:height_rand_b',
    'label:height_rand_b slider',
    'label:offset',
    'label:offset slider',
    'label:offset variant',
    'label:radius',
    'label:radius slider',
    'label:radius variant',
  ],
  'Tree@26.4': [
    'id:every-setting',
    'id:studio-map-line',
    'id:studio-see-map',
    'id:studio-walk-in-it',
    'id:tree-below-section',
    'id:tree-below-section-why',
    'id:tree-below_trunk_provider',
    'id:tree-decorators-section',
    'id:tree-decorators-section-why',
    'id:tree-feature-studio',
    'id:tree-foliage_placer-type',
    'id:tree-foliage_provider',
    'id:tree-leaves-section',
    'id:tree-leaves-section-why',
    'id:tree-trunk-section',
    'id:tree-trunk-section-why',
    'id:tree-trunk_placer-type',
    'id:tree-trunk_provider',
    'label:Ground block provider',
    'label:Ground block source',
    'label:Leaves block',
    'label:Leaves block source',
    'label:Leaves shape',
    'label:New decorator type',
    'label:Trunk block',
    'label:Trunk block source',
    'label:Trunk shape',
    'label:base_height',
    'label:base_height slider',
    'label:height',
    'label:height slider',
    'label:height_rand_a',
    'label:height_rand_a slider',
    'label:height_rand_b',
    'label:height_rand_b slider',
    'label:offset',
    'label:offset slider',
    'label:offset variant',
    'label:radius',
    'label:radius slider',
    'label:radius variant',
  ],
};
