// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * The Structure and Template pool Studios split into common sections and More options (ADR 0148
 * D1, plan B1197), over the library's structure and pool examples (`examples/`).
 *
 * - Every structure template and template pool of the examples has a plain default view (every
 *   More options closed) on the first built-in target (`expectPlain`); a few of them on every
 *   built-in target.
 * - With every More options open, no field is lost: the test ids and the labels of the form
 *   controls are those the Studio showed before the split (`BEFORE`, recorded on the base
 *   commit with the Studio's own Every setting switch off), less the switch itself, plus only
 *   the More options buttons, the sections and their whys and the parts named in `ADDED`.
 * - Each Studio's `common` list holds its live views: Chests and containers, Command blocks,
 *   Redstone in this building and the processor view's link; Assemble from here.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CommandStack,
  commands,
  type Element,
  type Project,
  type ResourceLocation,
} from '@msm/core';
import type { ElementKind } from '@msm/plugin-api';
import { structureKinds } from '@msm/plugin-structures';
import { createRegistryIndex } from '@msm/schemas';
import { builtInTargets, readVendoredJson, type TargetBundle } from '@msm/targets';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { useEffect, useReducer } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ElementForm } from '../../../../src/renderer/src/studios/ElementForm';
import { studios } from '../../../../src/renderer/src/studios/structures/studios';
import type { SchemaContextState } from '../../../../src/renderer/src/studios/use-schema-context';
import { schemaIndexFor } from '../../forms/schemas';
import { PRELOAD_TIMEOUT_MS, preloadChunks } from '../../lazy-chunks';
import { EXAMPLES, exampleProject, leaksIn } from '../../plain-sweep';

const STRUCTURE_KIND = 'minecraft:structure_template';
const POOL_KIND = 'minecraft:worldgen/template_pool';

/** One Studio over a real example. */
interface Case {
  name: string;
  folder: string;
  id: string;
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

/** Every structure template and template pool of the examples, by its example folder. */
function allCases(): Case[] {
  const out: Case[] = [];
  for (const path of walk(EXAMPLES)) {
    const at = path.indexOf('/content/');
    if (!path.endsWith('.json') || at === -1) continue;
    let parsed: { id?: unknown; kind?: unknown };
    try {
      parsed = JSON.parse(readFileSync(path, 'utf8')) as typeof parsed;
    } catch {
      continue;
    }
    if (parsed.kind !== STRUCTURE_KIND && parsed.kind !== POOL_KIND) continue;
    const folder = relative(EXAMPLES, path.slice(0, at));
    out.push({ name: `${folder} ${String(parsed.id)}`, folder, id: String(parsed.id) });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

const ALL = allCases();

/** The examples checked on every target and with every More options open. */
const CASES: readonly Case[] = [
  {
    name: 'Structure (jigsaw)',
    folder: 'starters/jigsaw_structure',
    id: 'msm_starter:hamlet/street',
  },
  {
    name: 'Structure (containers)',
    folder: 'popular/sunken_crypt',
    id: 'msm_examples:sunken_crypt/hall',
  },
  {
    name: 'Structure (command blocks)',
    folder: 'redstone/start_button',
    id: 'msm_examples:redstone/start_button',
  },
  {
    name: 'Structure (redstone)',
    folder: 'redstone/item_sorter',
    id: 'msm_examples:redstone/item_sorter',
  },
  {
    name: 'Pool (streets)',
    folder: 'starters/jigsaw_structure',
    id: 'msm_starter:hamlet/streets',
  },
  {
    name: 'Pool (garden)',
    folder: 'all-kinds',
    id: 'msm_examples:garden_pieces',
  },
  {
    name: 'Pool (crypt)',
    folder: 'popular/sunken_crypt',
    id: 'msm_examples:sunken_crypt/start',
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

function projectFor(folder: string): Project {
  let project = projects.get(folder);
  if (project === undefined) {
    project = exampleProject(folder);
    projects.set(folder, project);
  }
  return project;
}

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
  await preloadChunks(
    () => import('../../../../src/renderer/src/studios/structures/StructureStudio'),
    () => import('../../../../src/renderer/src/studios/structures/TemplatePoolStudio'),
    () => import('../../../../src/renderer/src/studios/structures/CommandBlocksSection'),
    () => import('../../../../src/renderer/src/studios/structures/RedstoneSection'),
    () => import('../../../../src/renderer/src/studios/structures/building/PieceLines'),
  );
}, PRELOAD_TIMEOUT_MS);
afterEach(() => {
  cleanup();
  globalThis.localStorage?.clear();
  window.msmMoreOptionsOpen = true;
});

function kindOf(id: string): ElementKind {
  const kind = structureKinds.find((entry) => entry.id === id);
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
  const project = projectFor(entry.folder);
  const subject = project.namespaces
    .flatMap((namespace) => namespace.elements)
    .find((element: Element) => element.id === entry.id);
  expect(subject, `${entry.id} in examples/${entry.folder}`).toBeDefined();
  const ready = subject?.kind === POOL_KIND ? 'pool-studio' : 'structure-studio';
  const stack = new CommandStack(project);
  const { container } = render(
    <Harness stack={stack} id={entry.id as ResourceLocation} bundle={bundle} />,
  );
  await waitFor(
    () => {
      expect(container.textContent).not.toMatch(/Loading the|Loading…/);
      expect(container.querySelector(`[data-testid="${ready}"]`)).not.toBeNull();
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

const FIRST = builtInTargets[0] as TargetBundle;
const TARGETS = builtInTargets.map((bundle) => ({ name: bundle.target.mcVersion, bundle }));
const MATRIX = TARGETS.flatMap((target) =>
  CASES.map((entry) => ({ ...entry, target: target.name, bundle: target.bundle })),
);

describe('B1197: the common lists', () => {
  it('finds the structure and pool examples', () => {
    expect(ALL.length).toBeGreaterThan(40);
    for (const entry of CASES) expect(ALL.map((one) => one.id)).toContain(entry.id);
  });

  it('lists the structure sections with live views', () => {
    const studio = studios.find((candidate) => candidate.id === 'msm.structure-template');
    expect(studio?.common).toEqual(
      expect.arrayContaining([
        'structure-containers',
        'structure-command-blocks',
        'structure-redstone',
        'structure-processors',
      ]),
    );
  });

  it('lists Assemble from here in the pool', () => {
    const studio = studios.find((candidate) => candidate.id === 'msm.template-pool');
    expect(studio?.common).toContain('pool-assembled');
  });

  it('has no Every setting switch of its own', async () => {
    const container = await show(CASES[0] as Case, FIRST);
    expect(container.querySelector('[data-testid="structure-advanced-toggle"]')).toBeNull();
    expect(container.querySelector('[data-testid="every-setting"]')).not.toBeNull();
    cleanup();
    const pool = await show(CASES[4] as Case, FIRST);
    expect(pool.querySelector('[data-testid="pool-advanced-toggle"]')).toBeNull();
    expect(pool.querySelector('[data-testid="every-setting"]')).not.toBeNull();
  });
});

describe('B1197: every example is plain by default', () => {
  it.each(ALL)('$name', async (entry) => {
    window.msmMoreOptionsOpen = false;
    const container = await show(entry, FIRST);
    expectPlainStudio(container);
  });
});

describe('B1197: the default view is plain on every target', () => {
  it.each(MATRIX)('$name on $target', async (entry) => {
    window.msmMoreOptionsOpen = false;
    const container = await show(entry, entry.bundle);
    expectPlainStudio(container);
  });
});

describe('B1197: no field lost with every More options open', () => {
  it.each(MATRIX)('$name on $target', async (entry) => {
    window.msmMoreOptionsOpen = true;
    const container = await show(entry, entry.bundle);
    const now = fieldsOf(container);
    if (process.env.B1197_DUMP_FILE !== undefined) {
      const { appendFileSync } = await import('node:fs');
      appendFileSync(
        process.env.B1197_DUMP_FILE,
        `${JSON.stringify({ key: `${entry.name}@${entry.target}`, fields: now })}\n`,
      );
      return;
    }
    const before = beforeOf(entry.name, entry.bundle);
    expect(before.length).toBeGreaterThan(0);
    const lost = before.filter(
      (field) =>
        !now.includes(field) &&
        !REMOVED.includes(field) &&
        !STRUCTURE.test(field) &&
        !mirrorKept(field, now),
    );
    expect(lost).toEqual([]);
    const added = ADDED[entry.name] ?? [];
    const extra = now.filter(
      (field) => !before.includes(field) && !STRUCTURE.test(field) && !added.includes(field),
    );
    expect(extra).toEqual([]);
  });
});

/**
 * Strings the sweep flags that are not this split's to change, each named: Redstone in this
 * building's "Only in Minecraft: …" and "Works differently by place in Minecraft: …" sentences
 * (a heading and a colon, not an id; the sweep reads "minecraft:"), and the command a command block runs as the game reads it (the Command builder's
 * line, `components/command-builder/CommandBuilder.tsx`, beside its sentence in words).
 */
const KNOWN_LEAKS: readonly RegExp[] = [
  /^\[structure-redstone-said\] minecraft: in "Only in Minecraft: [a-z]/,
  /^\[structure-redstone-place\] minecraft: in "Works differently by place in Minecraft: [a-z]/,
  /^\[command-block-\d+-builder-line\] /,
];

/** {@link leaksIn} without {@link KNOWN_LEAKS}. */
function expectPlainStudio(root: HTMLElement): void {
  expect(leaksIn(root).filter((leak) => !KNOWN_LEAKS.some((known) => known.test(leak)))).toEqual(
    [],
  );
}

/** What a split may add: More options buttons and contents, the sections and their whys. */
const STRUCTURE = /^id:(more-options-.*|.*-why|.*-section)$/;

/**
 * A plain field's name line (`<id>-plain`), shown where the view is plain: inside a section's More
 * options the view is not plain, so the field shows itself (`<id>`), which must still be there.
 */
function mirrorKept(field: string, now: readonly string[]): boolean {
  const match = /^id:(.*)-plain$/.exec(field);
  return match !== null && now.includes(`id:${match[1]}`);
}

/** The Studios' own Every setting switches, gone for the shared one (ADR 0148 D1). */
const REMOVED: readonly string[] = [
  'id:structure-advanced-toggle',
  'id:pool-advanced-toggle',
  'label:Every setting',
];

/** The sections the Structure Studio gained (beyond {@link STRUCTURE}). */
const STRUCTURE_ADDED = ['id:structure-jigsaws', 'id:structure-made-of'];

/** The sections the Template Pool Studio gained (beyond {@link STRUCTURE}). */
const POOL_ADDED = ['id:pool-pieces'];

/** The parts each case gained on purpose (beyond {@link STRUCTURE}). */
const ADDED: Readonly<Record<string, readonly string[]>> = {
  'Structure (jigsaw)': STRUCTURE_ADDED,
  'Structure (containers)': STRUCTURE_ADDED,
  'Structure (command blocks)': STRUCTURE_ADDED,
  'Structure (redstone)': STRUCTURE_ADDED,
  'Pool (streets)': POOL_ADDED,
  'Pool (garden)': POOL_ADDED,
  'Pool (crypt)': POOL_ADDED,
};

/** The fields each case showed before the split, every More options open (the base commit). */
/**
 * The record of `name` on `bundle`'s version. An older version (ADR 0158) had no Studios before
 * the split: its record is the oldest current version's, less what the older version does not
 * have, by its fact: Redstone in this building needs the measured redstone facts (D9).
 */
function beforeOf(name: string, bundle: TargetBundle): readonly string[] {
  const own = BEFORE[`${name}@${bundle.target.mcVersion}`];
  if (own !== undefined || bundle.target.support !== 'older') return own ?? [];
  const current = builtInTargets.filter((one) => one.target.support !== 'older').at(-1);
  const record = BEFORE[`${name}@${current?.target.mcVersion}`] ?? [];
  return bundle.target.redstone === undefined
    ? record.filter(
        (field) =>
          !/^id:(more-options-)?structure-redstone/.test(field) && !REDSTONE_LABELS.includes(field),
      )
    : record;
}

/** The labels of Redstone in this building's parts (a hopper's, a comparator's, a repeater's). */
const REDSTONE_LABELS: readonly string[] = [
  'label:Passes items',
  'label:Sends its signal',
  'label:What it does',
];

const BEFORE: Readonly<Record<string, readonly string[]>> = {
  'Pool (crypt)@26.3': [
    'id:every-setting',
    'id:more-options-id-pool-fallback',
    'id:more-options-id-pool-fallback-content',
    'id:more-options-id-pool-piece-0-location',
    'id:more-options-id-pool-piece-0-location-content',
    'id:more-options-id-pool-piece-0-processors',
    'id:more-options-id-pool-piece-0-processors-content',
    'id:pool-add-piece',
    'id:pool-advanced-toggle',
    'id:pool-assembled',
    'id:pool-connections',
    'id:pool-fallback',
    'id:pool-fallback-plain',
    'id:pool-fallback-status',
    'id:pool-piece-0',
    'id:pool-piece-0-location',
    'id:pool-piece-0-location-plain',
    'id:pool-piece-0-processors',
    'id:pool-piece-0-processors-plain',
    'id:pool-piece-0-projection',
    'id:pool-piece-0-type',
    'id:pool-piece-0-weight',
    'id:pool-see-assembled',
    'id:pool-studio',
    'id:pool-used-by',
    'label:Element type',
    'label:Every setting',
    'label:Fallback pool',
    'label:Location',
    'label:Processors',
    'label:Projection',
    'label:Weight',
  ],
  'Pool (crypt)@26.4': [
    'id:every-setting',
    'id:more-options-id-pool-fallback',
    'id:more-options-id-pool-fallback-content',
    'id:more-options-id-pool-piece-0-location',
    'id:more-options-id-pool-piece-0-location-content',
    'id:more-options-id-pool-piece-0-processors',
    'id:more-options-id-pool-piece-0-processors-content',
    'id:pool-add-piece',
    'id:pool-advanced-toggle',
    'id:pool-assembled',
    'id:pool-connections',
    'id:pool-fallback',
    'id:pool-fallback-plain',
    'id:pool-fallback-status',
    'id:pool-piece-0',
    'id:pool-piece-0-location',
    'id:pool-piece-0-location-plain',
    'id:pool-piece-0-processors',
    'id:pool-piece-0-processors-plain',
    'id:pool-piece-0-projection',
    'id:pool-piece-0-type',
    'id:pool-piece-0-weight',
    'id:pool-see-assembled',
    'id:pool-studio',
    'id:pool-used-by',
    'label:Element type',
    'label:Every setting',
    'label:Fallback pool',
    'label:Location',
    'label:Processors',
    'label:Projection',
    'label:Weight',
  ],
  'Pool (garden)@26.3': [
    'id:every-setting',
    'id:more-options-id-pool-fallback',
    'id:more-options-id-pool-fallback-content',
    'id:more-options-id-pool-piece-0-location',
    'id:more-options-id-pool-piece-0-location-content',
    'id:more-options-id-pool-piece-0-processors',
    'id:more-options-id-pool-piece-0-processors-content',
    'id:pool-add-piece',
    'id:pool-advanced-toggle',
    'id:pool-assembled',
    'id:pool-connections',
    'id:pool-fallback',
    'id:pool-fallback-plain',
    'id:pool-fallback-status',
    'id:pool-piece-0',
    'id:pool-piece-0-location',
    'id:pool-piece-0-location-plain',
    'id:pool-piece-0-processors',
    'id:pool-piece-0-processors-plain',
    'id:pool-piece-0-projection',
    'id:pool-piece-0-type',
    'id:pool-piece-0-weight',
    'id:pool-piece-1',
    'id:pool-piece-1-type',
    'id:pool-piece-1-weight',
    'id:pool-see-assembled',
    'id:pool-studio',
    'id:pool-used-by',
    'label:Element type',
    'label:Every setting',
    'label:Fallback pool',
    'label:Location',
    'label:Processors',
    'label:Projection',
    'label:Weight',
  ],
  'Pool (garden)@26.4': [
    'id:every-setting',
    'id:more-options-id-pool-fallback',
    'id:more-options-id-pool-fallback-content',
    'id:more-options-id-pool-piece-0-location',
    'id:more-options-id-pool-piece-0-location-content',
    'id:more-options-id-pool-piece-0-processors',
    'id:more-options-id-pool-piece-0-processors-content',
    'id:pool-add-piece',
    'id:pool-advanced-toggle',
    'id:pool-assembled',
    'id:pool-connections',
    'id:pool-fallback',
    'id:pool-fallback-plain',
    'id:pool-fallback-status',
    'id:pool-piece-0',
    'id:pool-piece-0-location',
    'id:pool-piece-0-location-plain',
    'id:pool-piece-0-processors',
    'id:pool-piece-0-processors-plain',
    'id:pool-piece-0-projection',
    'id:pool-piece-0-type',
    'id:pool-piece-0-weight',
    'id:pool-piece-1',
    'id:pool-piece-1-type',
    'id:pool-piece-1-weight',
    'id:pool-see-assembled',
    'id:pool-studio',
    'id:pool-used-by',
    'label:Element type',
    'label:Every setting',
    'label:Fallback pool',
    'label:Location',
    'label:Processors',
    'label:Projection',
    'label:Weight',
  ],
  'Pool (streets)@26.3': [
    'id:every-setting',
    'id:more-options-id-pool-fallback',
    'id:more-options-id-pool-fallback-content',
    'id:more-options-id-pool-piece-0-location',
    'id:more-options-id-pool-piece-0-location-content',
    'id:more-options-id-pool-piece-0-processors',
    'id:more-options-id-pool-piece-0-processors-content',
    'id:pool-add-piece',
    'id:pool-advanced-toggle',
    'id:pool-assembled',
    'id:pool-connection-0',
    'id:pool-connection-1',
    'id:pool-connection-2',
    'id:pool-connections',
    'id:pool-fallback',
    'id:pool-fallback-plain',
    'id:pool-fallback-status',
    'id:pool-piece-0',
    'id:pool-piece-0-location',
    'id:pool-piece-0-location-plain',
    'id:pool-piece-0-processors',
    'id:pool-piece-0-processors-plain',
    'id:pool-piece-0-projection',
    'id:pool-piece-0-type',
    'id:pool-piece-0-weight',
    'id:pool-see-assembled',
    'id:pool-studio',
    'id:pool-used-by',
    'label:Element type',
    'label:Every setting',
    'label:Fallback pool',
    'label:Location',
    'label:Processors',
    'label:Projection',
    'label:Weight',
  ],
  'Pool (streets)@26.4': [
    'id:every-setting',
    'id:more-options-id-pool-fallback',
    'id:more-options-id-pool-fallback-content',
    'id:more-options-id-pool-piece-0-location',
    'id:more-options-id-pool-piece-0-location-content',
    'id:more-options-id-pool-piece-0-processors',
    'id:more-options-id-pool-piece-0-processors-content',
    'id:pool-add-piece',
    'id:pool-advanced-toggle',
    'id:pool-assembled',
    'id:pool-connection-0',
    'id:pool-connection-1',
    'id:pool-connection-2',
    'id:pool-connections',
    'id:pool-fallback',
    'id:pool-fallback-plain',
    'id:pool-fallback-status',
    'id:pool-piece-0',
    'id:pool-piece-0-location',
    'id:pool-piece-0-location-plain',
    'id:pool-piece-0-processors',
    'id:pool-piece-0-processors-plain',
    'id:pool-piece-0-projection',
    'id:pool-piece-0-type',
    'id:pool-piece-0-weight',
    'id:pool-see-assembled',
    'id:pool-studio',
    'id:pool-used-by',
    'label:Element type',
    'label:Every setting',
    'label:Fallback pool',
    'label:Location',
    'label:Processors',
    'label:Projection',
    'label:Weight',
  ],
  'Structure (command blocks)@26.3': [
    'id:command-block-7',
    'id:command-block-7-auto',
    'id:command-block-7-builder',
    'id:command-block-7-builder-line',
    'id:command-block-7-builder-raw',
    'id:command-block-7-builder-sentence',
    'id:command-block-7-builder-tryit',
    'id:command-block-7-conditional',
    'id:command-block-7-facing',
    'id:command-block-7-give',
    'id:command-block-7-kind',
    'id:command-blocks-chain-0',
    'id:command-blocks-chain-0-function',
    'id:command-blocks-diagram',
    'id:command-blocks-diagram-block-0-0',
    'id:command-blocks-diagram-chain-0',
    'id:every-setting',
    'id:more-options-command-block-7-builder-more',
    'id:more-options-command-block-7-builder-more-content',
    'id:more-options-structure-palette',
    'id:more-options-structure-palette-content',
    'id:more-options-structure-redstone-more',
    'id:more-options-structure-redstone-more-content',
    'id:structure-advanced-toggle',
    'id:structure-command-blocks',
    'id:structure-containers',
    'id:structure-copy-building',
    'id:structure-export-nbt',
    'id:structure-export-schem',
    'id:structure-palette',
    'id:structure-palette-ids',
    'id:structure-processors',
    'id:structure-redstone',
    'id:structure-redstone-dust',
    'id:structure-redstone-links',
    'id:structure-redstone-part-0-1-0',
    'id:structure-redstone-part-3-1-0',
    'id:structure-redstone-parts',
    'id:structure-redstone-said',
    'id:structure-replace',
    'id:structure-replace-from',
    'id:structure-studio',
    'id:structure-summary',
    'id:structure-try-processors',
    'label:Every setting',
    'label:Faces (the next block of the chain is in front)',
    'label:Kind',
    'label:Only if the block behind it succeeded',
    'label:Power',
    'label:Write it myself',
  ],
  'Structure (command blocks)@26.4': [
    'id:command-block-7',
    'id:command-block-7-auto',
    'id:command-block-7-builder',
    'id:command-block-7-builder-line',
    'id:command-block-7-builder-raw',
    'id:command-block-7-builder-sentence',
    'id:command-block-7-builder-tryit',
    'id:command-block-7-conditional',
    'id:command-block-7-facing',
    'id:command-block-7-give',
    'id:command-block-7-kind',
    'id:command-blocks-chain-0',
    'id:command-blocks-chain-0-function',
    'id:command-blocks-diagram',
    'id:command-blocks-diagram-block-0-0',
    'id:command-blocks-diagram-chain-0',
    'id:every-setting',
    'id:more-options-command-block-7-builder-more',
    'id:more-options-command-block-7-builder-more-content',
    'id:more-options-structure-palette',
    'id:more-options-structure-palette-content',
    'id:more-options-structure-redstone-more',
    'id:more-options-structure-redstone-more-content',
    'id:structure-advanced-toggle',
    'id:structure-command-blocks',
    'id:structure-containers',
    'id:structure-copy-building',
    'id:structure-export-nbt',
    'id:structure-export-schem',
    'id:structure-palette',
    'id:structure-palette-ids',
    'id:structure-processors',
    'id:structure-redstone',
    'id:structure-redstone-dust',
    'id:structure-redstone-links',
    'id:structure-redstone-part-0-1-0',
    'id:structure-redstone-part-3-1-0',
    'id:structure-redstone-parts',
    'id:structure-redstone-said',
    'id:structure-replace',
    'id:structure-replace-from',
    'id:structure-studio',
    'id:structure-summary',
    'id:structure-try-processors',
    'label:Every setting',
    'label:Faces (the next block of the chain is in front)',
    'label:Kind',
    'label:Only if the block behind it succeeded',
    'label:Power',
    'label:Write it myself',
  ],
  'Structure (containers)@26.3': [
    'id:every-setting',
    'id:more-options-structure-container-0-loot',
    'id:more-options-structure-container-0-loot-content',
    'id:more-options-structure-container-1-loot',
    'id:more-options-structure-container-1-loot-content',
    'id:more-options-structure-container-2-loot',
    'id:more-options-structure-container-2-loot-content',
    'id:more-options-structure-palette',
    'id:more-options-structure-palette-content',
    'id:structure-advanced-toggle',
    'id:structure-command-blocks',
    'id:structure-command-blocks-empty',
    'id:structure-container-0',
    'id:structure-container-0-item-add',
    'id:structure-container-0-loot',
    'id:structure-container-0-loot-plain',
    'id:structure-container-0-seed',
    'id:structure-container-1',
    'id:structure-container-1-item-add',
    'id:structure-container-1-loot',
    'id:structure-container-1-loot-plain',
    'id:structure-container-1-seed',
    'id:structure-container-2',
    'id:structure-container-2-item-add',
    'id:structure-container-2-loot',
    'id:structure-container-2-loot-plain',
    'id:structure-container-2-seed',
    'id:structure-containers',
    'id:structure-copy-building',
    'id:structure-export-nbt',
    'id:structure-export-schem',
    'id:structure-palette',
    'id:structure-palette-ids',
    'id:structure-processors',
    'id:structure-replace',
    'id:structure-replace-from',
    'id:structure-studio',
    'id:structure-summary',
    'id:structure-try-processors',
    'label:Every setting',
    'label:Loot seed (empty: a new roll each world)',
    'label:Loot table',
  ],
  'Structure (containers)@26.4': [
    'id:every-setting',
    'id:more-options-structure-container-0-loot',
    'id:more-options-structure-container-0-loot-content',
    'id:more-options-structure-container-1-loot',
    'id:more-options-structure-container-1-loot-content',
    'id:more-options-structure-container-2-loot',
    'id:more-options-structure-container-2-loot-content',
    'id:more-options-structure-palette',
    'id:more-options-structure-palette-content',
    'id:structure-advanced-toggle',
    'id:structure-command-blocks',
    'id:structure-command-blocks-empty',
    'id:structure-container-0',
    'id:structure-container-0-item-add',
    'id:structure-container-0-loot',
    'id:structure-container-0-loot-plain',
    'id:structure-container-0-seed',
    'id:structure-container-1',
    'id:structure-container-1-item-add',
    'id:structure-container-1-loot',
    'id:structure-container-1-loot-plain',
    'id:structure-container-1-seed',
    'id:structure-container-2',
    'id:structure-container-2-item-add',
    'id:structure-container-2-loot',
    'id:structure-container-2-loot-plain',
    'id:structure-container-2-seed',
    'id:structure-containers',
    'id:structure-copy-building',
    'id:structure-export-nbt',
    'id:structure-export-schem',
    'id:structure-palette',
    'id:structure-palette-ids',
    'id:structure-processors',
    'id:structure-replace',
    'id:structure-replace-from',
    'id:structure-studio',
    'id:structure-summary',
    'id:structure-try-processors',
    'label:Every setting',
    'label:Loot seed (empty: a new roll each world)',
    'label:Loot table',
  ],
  'Structure (jigsaw)@26.3': [
    'id:every-setting',
    'id:more-options-id-structure-jigsaw-0-final-state',
    'id:more-options-id-structure-jigsaw-0-final-state-content',
    'id:more-options-id-structure-jigsaw-0-name',
    'id:more-options-id-structure-jigsaw-0-name-content',
    'id:more-options-id-structure-jigsaw-0-pool',
    'id:more-options-id-structure-jigsaw-0-pool-content',
    'id:more-options-id-structure-jigsaw-0-target',
    'id:more-options-id-structure-jigsaw-0-target-content',
    'id:more-options-id-structure-jigsaw-1-final-state',
    'id:more-options-id-structure-jigsaw-1-final-state-content',
    'id:more-options-id-structure-jigsaw-1-name',
    'id:more-options-id-structure-jigsaw-1-name-content',
    'id:more-options-id-structure-jigsaw-1-pool',
    'id:more-options-id-structure-jigsaw-1-pool-content',
    'id:more-options-id-structure-jigsaw-1-target',
    'id:more-options-id-structure-jigsaw-1-target-content',
    'id:more-options-id-structure-jigsaw-2-final-state',
    'id:more-options-id-structure-jigsaw-2-final-state-content',
    'id:more-options-id-structure-jigsaw-2-name',
    'id:more-options-id-structure-jigsaw-2-name-content',
    'id:more-options-id-structure-jigsaw-2-pool',
    'id:more-options-id-structure-jigsaw-2-pool-content',
    'id:more-options-id-structure-jigsaw-2-target',
    'id:more-options-id-structure-jigsaw-2-target-content',
    'id:more-options-structure-palette',
    'id:more-options-structure-palette-content',
    'id:structure-advanced-toggle',
    'id:structure-command-blocks',
    'id:structure-command-blocks-empty',
    'id:structure-containers',
    'id:structure-copy-building',
    'id:structure-export-nbt',
    'id:structure-export-schem',
    'id:structure-jigsaw-0',
    'id:structure-jigsaw-0-final-state',
    'id:structure-jigsaw-0-final-state-plain',
    'id:structure-jigsaw-0-joint',
    'id:structure-jigsaw-0-name',
    'id:structure-jigsaw-0-name-plain',
    'id:structure-jigsaw-0-placement-priority',
    'id:structure-jigsaw-0-pool',
    'id:structure-jigsaw-0-pool-plain',
    'id:structure-jigsaw-0-pool-status',
    'id:structure-jigsaw-0-selection-priority',
    'id:structure-jigsaw-0-target',
    'id:structure-jigsaw-0-target-plain',
    'id:structure-jigsaw-1',
    'id:structure-jigsaw-1-final-state',
    'id:structure-jigsaw-1-final-state-plain',
    'id:structure-jigsaw-1-joint',
    'id:structure-jigsaw-1-name',
    'id:structure-jigsaw-1-name-plain',
    'id:structure-jigsaw-1-placement-priority',
    'id:structure-jigsaw-1-pool',
    'id:structure-jigsaw-1-pool-plain',
    'id:structure-jigsaw-1-pool-status',
    'id:structure-jigsaw-1-selection-priority',
    'id:structure-jigsaw-1-target',
    'id:structure-jigsaw-1-target-plain',
    'id:structure-jigsaw-2',
    'id:structure-jigsaw-2-final-state',
    'id:structure-jigsaw-2-final-state-plain',
    'id:structure-jigsaw-2-joint',
    'id:structure-jigsaw-2-name',
    'id:structure-jigsaw-2-name-plain',
    'id:structure-jigsaw-2-placement-priority',
    'id:structure-jigsaw-2-pool',
    'id:structure-jigsaw-2-pool-plain',
    'id:structure-jigsaw-2-pool-status',
    'id:structure-jigsaw-2-selection-priority',
    'id:structure-jigsaw-2-target',
    'id:structure-jigsaw-2-target-plain',
    'id:structure-palette',
    'id:structure-palette-ids',
    'id:structure-processors',
    'id:structure-replace',
    'id:structure-replace-from',
    'id:structure-studio',
    'id:structure-summary',
    'id:structure-try-processors',
    'label:Every setting',
    'label:Final state',
    'label:Joint',
    'label:Name',
    'label:Placement priority',
    'label:Pool',
    'label:Selection priority',
    'label:Target',
  ],
  'Structure (jigsaw)@26.4': [
    'id:every-setting',
    'id:more-options-id-structure-jigsaw-0-final-state',
    'id:more-options-id-structure-jigsaw-0-final-state-content',
    'id:more-options-id-structure-jigsaw-0-name',
    'id:more-options-id-structure-jigsaw-0-name-content',
    'id:more-options-id-structure-jigsaw-0-pool',
    'id:more-options-id-structure-jigsaw-0-pool-content',
    'id:more-options-id-structure-jigsaw-0-target',
    'id:more-options-id-structure-jigsaw-0-target-content',
    'id:more-options-id-structure-jigsaw-1-final-state',
    'id:more-options-id-structure-jigsaw-1-final-state-content',
    'id:more-options-id-structure-jigsaw-1-name',
    'id:more-options-id-structure-jigsaw-1-name-content',
    'id:more-options-id-structure-jigsaw-1-pool',
    'id:more-options-id-structure-jigsaw-1-pool-content',
    'id:more-options-id-structure-jigsaw-1-target',
    'id:more-options-id-structure-jigsaw-1-target-content',
    'id:more-options-id-structure-jigsaw-2-final-state',
    'id:more-options-id-structure-jigsaw-2-final-state-content',
    'id:more-options-id-structure-jigsaw-2-name',
    'id:more-options-id-structure-jigsaw-2-name-content',
    'id:more-options-id-structure-jigsaw-2-pool',
    'id:more-options-id-structure-jigsaw-2-pool-content',
    'id:more-options-id-structure-jigsaw-2-target',
    'id:more-options-id-structure-jigsaw-2-target-content',
    'id:more-options-structure-palette',
    'id:more-options-structure-palette-content',
    'id:structure-advanced-toggle',
    'id:structure-command-blocks',
    'id:structure-command-blocks-empty',
    'id:structure-containers',
    'id:structure-copy-building',
    'id:structure-export-nbt',
    'id:structure-export-schem',
    'id:structure-jigsaw-0',
    'id:structure-jigsaw-0-final-state',
    'id:structure-jigsaw-0-final-state-plain',
    'id:structure-jigsaw-0-joint',
    'id:structure-jigsaw-0-name',
    'id:structure-jigsaw-0-name-plain',
    'id:structure-jigsaw-0-placement-priority',
    'id:structure-jigsaw-0-pool',
    'id:structure-jigsaw-0-pool-plain',
    'id:structure-jigsaw-0-pool-status',
    'id:structure-jigsaw-0-selection-priority',
    'id:structure-jigsaw-0-target',
    'id:structure-jigsaw-0-target-plain',
    'id:structure-jigsaw-1',
    'id:structure-jigsaw-1-final-state',
    'id:structure-jigsaw-1-final-state-plain',
    'id:structure-jigsaw-1-joint',
    'id:structure-jigsaw-1-name',
    'id:structure-jigsaw-1-name-plain',
    'id:structure-jigsaw-1-placement-priority',
    'id:structure-jigsaw-1-pool',
    'id:structure-jigsaw-1-pool-plain',
    'id:structure-jigsaw-1-pool-status',
    'id:structure-jigsaw-1-selection-priority',
    'id:structure-jigsaw-1-target',
    'id:structure-jigsaw-1-target-plain',
    'id:structure-jigsaw-2',
    'id:structure-jigsaw-2-final-state',
    'id:structure-jigsaw-2-final-state-plain',
    'id:structure-jigsaw-2-joint',
    'id:structure-jigsaw-2-name',
    'id:structure-jigsaw-2-name-plain',
    'id:structure-jigsaw-2-placement-priority',
    'id:structure-jigsaw-2-pool',
    'id:structure-jigsaw-2-pool-plain',
    'id:structure-jigsaw-2-pool-status',
    'id:structure-jigsaw-2-selection-priority',
    'id:structure-jigsaw-2-target',
    'id:structure-jigsaw-2-target-plain',
    'id:structure-palette',
    'id:structure-palette-ids',
    'id:structure-processors',
    'id:structure-replace',
    'id:structure-replace-from',
    'id:structure-studio',
    'id:structure-summary',
    'id:structure-try-processors',
    'label:Every setting',
    'label:Final state',
    'label:Joint',
    'label:Name',
    'label:Placement priority',
    'label:Pool',
    'label:Selection priority',
    'label:Target',
  ],
  'Structure (redstone)@26.3': [
    'id:every-setting',
    'id:more-options-structure-container-0-item-0',
    'id:more-options-structure-container-0-item-0-content',
    'id:more-options-structure-container-0-item-1',
    'id:more-options-structure-container-0-item-1-content',
    'id:more-options-structure-container-0-item-2',
    'id:more-options-structure-container-0-item-2-content',
    'id:more-options-structure-container-0-item-3',
    'id:more-options-structure-container-0-item-3-content',
    'id:more-options-structure-container-0-item-4',
    'id:more-options-structure-container-0-item-4-content',
    'id:more-options-structure-container-0-loot',
    'id:more-options-structure-container-0-loot-content',
    'id:more-options-structure-container-1-item-0',
    'id:more-options-structure-container-1-item-0-content',
    'id:more-options-structure-container-1-item-1',
    'id:more-options-structure-container-1-item-1-content',
    'id:more-options-structure-container-1-loot',
    'id:more-options-structure-container-1-loot-content',
    'id:more-options-structure-palette',
    'id:more-options-structure-palette-content',
    'id:more-options-structure-redstone-more',
    'id:more-options-structure-redstone-more-content',
    'id:structure-advanced-toggle',
    'id:structure-command-blocks',
    'id:structure-command-blocks-empty',
    'id:structure-container-0',
    'id:structure-container-0-item-0',
    'id:structure-container-0-item-0-count',
    'id:structure-container-0-item-0-plain',
    'id:structure-container-0-item-0-remove',
    'id:structure-container-0-item-0-slot',
    'id:structure-container-0-item-1',
    'id:structure-container-0-item-1-count',
    'id:structure-container-0-item-1-plain',
    'id:structure-container-0-item-1-remove',
    'id:structure-container-0-item-1-slot',
    'id:structure-container-0-item-2',
    'id:structure-container-0-item-2-count',
    'id:structure-container-0-item-2-plain',
    'id:structure-container-0-item-2-remove',
    'id:structure-container-0-item-2-slot',
    'id:structure-container-0-item-3',
    'id:structure-container-0-item-3-count',
    'id:structure-container-0-item-3-plain',
    'id:structure-container-0-item-3-remove',
    'id:structure-container-0-item-3-slot',
    'id:structure-container-0-item-4',
    'id:structure-container-0-item-4-count',
    'id:structure-container-0-item-4-plain',
    'id:structure-container-0-item-4-remove',
    'id:structure-container-0-item-4-slot',
    'id:structure-container-0-item-add',
    'id:structure-container-0-loot',
    'id:structure-container-0-loot-plain',
    'id:structure-container-1',
    'id:structure-container-1-item-0',
    'id:structure-container-1-item-0-count',
    'id:structure-container-1-item-0-plain',
    'id:structure-container-1-item-0-remove',
    'id:structure-container-1-item-0-slot',
    'id:structure-container-1-item-1',
    'id:structure-container-1-item-1-count',
    'id:structure-container-1-item-1-plain',
    'id:structure-container-1-item-1-remove',
    'id:structure-container-1-item-1-slot',
    'id:structure-container-1-item-add',
    'id:structure-container-1-loot',
    'id:structure-container-1-loot-plain',
    'id:structure-containers',
    'id:structure-copy-building',
    'id:structure-export-nbt',
    'id:structure-export-schem',
    'id:structure-palette',
    'id:structure-palette-ids',
    'id:structure-processors',
    'id:structure-redstone',
    'id:structure-redstone-dust',
    'id:structure-redstone-links',
    'id:structure-redstone-part-0-4-0',
    'id:structure-redstone-part-0-4-0-facing',
    'id:structure-redstone-part-1-2-0',
    'id:structure-redstone-part-1-2-0-facing',
    'id:structure-redstone-part-1-2-5',
    'id:structure-redstone-part-1-3-0',
    'id:structure-redstone-part-1-3-0-facing',
    'id:structure-redstone-part-1-3-1',
    'id:structure-redstone-part-1-3-1-facing',
    'id:structure-redstone-part-1-3-1-mode',
    'id:structure-redstone-part-1-4-0',
    'id:structure-redstone-part-1-4-0-facing',
    'id:structure-redstone-part-2-4-0',
    'id:structure-redstone-part-2-4-0-facing',
    'id:structure-redstone-parts',
    'id:structure-redstone-said',
    'id:structure-replace',
    'id:structure-replace-from',
    'id:structure-studio',
    'id:structure-summary',
    'id:structure-try-processors',
    'label:Every setting',
    'label:How many',
    'label:Item',
    'label:Loot table',
    'label:Passes items',
    'label:Sends its signal',
    'label:Slot',
    'label:What it does',
  ],
  'Structure (redstone)@26.4': [
    'id:every-setting',
    'id:more-options-structure-container-0-item-0',
    'id:more-options-structure-container-0-item-0-content',
    'id:more-options-structure-container-0-item-1',
    'id:more-options-structure-container-0-item-1-content',
    'id:more-options-structure-container-0-item-2',
    'id:more-options-structure-container-0-item-2-content',
    'id:more-options-structure-container-0-item-3',
    'id:more-options-structure-container-0-item-3-content',
    'id:more-options-structure-container-0-item-4',
    'id:more-options-structure-container-0-item-4-content',
    'id:more-options-structure-container-0-loot',
    'id:more-options-structure-container-0-loot-content',
    'id:more-options-structure-container-1-item-0',
    'id:more-options-structure-container-1-item-0-content',
    'id:more-options-structure-container-1-item-1',
    'id:more-options-structure-container-1-item-1-content',
    'id:more-options-structure-container-1-loot',
    'id:more-options-structure-container-1-loot-content',
    'id:more-options-structure-palette',
    'id:more-options-structure-palette-content',
    'id:more-options-structure-redstone-more',
    'id:more-options-structure-redstone-more-content',
    'id:structure-advanced-toggle',
    'id:structure-command-blocks',
    'id:structure-command-blocks-empty',
    'id:structure-container-0',
    'id:structure-container-0-item-0',
    'id:structure-container-0-item-0-count',
    'id:structure-container-0-item-0-plain',
    'id:structure-container-0-item-0-remove',
    'id:structure-container-0-item-0-slot',
    'id:structure-container-0-item-1',
    'id:structure-container-0-item-1-count',
    'id:structure-container-0-item-1-plain',
    'id:structure-container-0-item-1-remove',
    'id:structure-container-0-item-1-slot',
    'id:structure-container-0-item-2',
    'id:structure-container-0-item-2-count',
    'id:structure-container-0-item-2-plain',
    'id:structure-container-0-item-2-remove',
    'id:structure-container-0-item-2-slot',
    'id:structure-container-0-item-3',
    'id:structure-container-0-item-3-count',
    'id:structure-container-0-item-3-plain',
    'id:structure-container-0-item-3-remove',
    'id:structure-container-0-item-3-slot',
    'id:structure-container-0-item-4',
    'id:structure-container-0-item-4-count',
    'id:structure-container-0-item-4-plain',
    'id:structure-container-0-item-4-remove',
    'id:structure-container-0-item-4-slot',
    'id:structure-container-0-item-add',
    'id:structure-container-0-loot',
    'id:structure-container-0-loot-plain',
    'id:structure-container-1',
    'id:structure-container-1-item-0',
    'id:structure-container-1-item-0-count',
    'id:structure-container-1-item-0-plain',
    'id:structure-container-1-item-0-remove',
    'id:structure-container-1-item-0-slot',
    'id:structure-container-1-item-1',
    'id:structure-container-1-item-1-count',
    'id:structure-container-1-item-1-plain',
    'id:structure-container-1-item-1-remove',
    'id:structure-container-1-item-1-slot',
    'id:structure-container-1-item-add',
    'id:structure-container-1-loot',
    'id:structure-container-1-loot-plain',
    'id:structure-containers',
    'id:structure-copy-building',
    'id:structure-export-nbt',
    'id:structure-export-schem',
    'id:structure-palette',
    'id:structure-palette-ids',
    'id:structure-processors',
    'id:structure-redstone',
    'id:structure-redstone-dust',
    'id:structure-redstone-links',
    'id:structure-redstone-part-0-4-0',
    'id:structure-redstone-part-0-4-0-facing',
    'id:structure-redstone-part-1-2-0',
    'id:structure-redstone-part-1-2-0-facing',
    'id:structure-redstone-part-1-2-5',
    'id:structure-redstone-part-1-3-0',
    'id:structure-redstone-part-1-3-0-facing',
    'id:structure-redstone-part-1-3-1',
    'id:structure-redstone-part-1-3-1-facing',
    'id:structure-redstone-part-1-3-1-mode',
    'id:structure-redstone-part-1-4-0',
    'id:structure-redstone-part-1-4-0-facing',
    'id:structure-redstone-part-2-4-0',
    'id:structure-redstone-part-2-4-0-facing',
    'id:structure-redstone-parts',
    'id:structure-redstone-said',
    'id:structure-replace',
    'id:structure-replace-from',
    'id:structure-studio',
    'id:structure-summary',
    'id:structure-try-processors',
    'label:Every setting',
    'label:How many',
    'label:Item',
    'label:Loot table',
    'label:Passes items',
    'label:Sends its signal',
    'label:Slot',
    'label:What it does',
  ],
};
