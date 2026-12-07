/**
 * **Open in the World designer** for worlds the Make a world flows wrote before B924 (ADR 0139 D8
 * and D9; B925 part 2), testable without a DOM:
 *
 * - {@link findFlowWorlds}: the library's recogniser (`recogniseWorlds`, with the
 *   `msm:world_design` kind's registered `lower()`) over the project's world elements, run in a
 *   Web Worker (`flow-world.worker.ts` through `flow-world-client.ts`): its fast path first, its
 *   lazy table (every answer of the five flows lowered, about a second) only when a World Type the
 *   fast path did not find is open. Nothing of the recogniser is on the main thread, so none of it
 *   is in the first paint.
 * - {@link flowWorldFor}: the recognised world an open element belongs to.
 * - {@link planFlowWorld}: what replacing the world with one design changes, checked: the project
 *   must lower to exactly the files it lowered to before (the canonical JSON compare the
 *   recogniser uses, file by file in order). The shared entries (the World Type in the
 *   `#minecraft:normal` tag, its name in the language file) are taken out, and a shared element
 *   left empty is removed; when that changes a file (a tag's order), the shared elements are kept
 *   as they are, which the merge makes the same; when neither does, it refuses with a sentence.
 *
 * @packageDocumentation
 */

import {
  CommandStack,
  commands,
  createElement,
  type Element,
  type ElementKindRegistry,
  type Json,
  lowerProjectAsync,
  type Project,
  type ResourceLocation,
  stableStringify,
} from '@msm/core';
import type { TargetFacts } from '@msm/plugin-api';
import { libraryStarters } from '@msm/plugin-library';
import type {
  NearestRead,
  WorldElement,
  WorldRecognition,
} from '@msm/plugin-library/world-recognise';
import type { FlowWorldRequest } from './flow-world.worker';
import { askNearest, recogniseInWorker } from './flow-world-client';
import { handOffKinds } from './hand-off-files';
import type { FlowWorldChange } from './host';

/** The design kind. */
export const WORLD_DESIGN_KIND = 'msm:world_design';

/** The kinds a flow world's elements have: an open one of these may get the banner. */
export const FLOW_WORLD_KINDS: ReadonlySet<string> = new Set([
  'minecraft:worldgen/world_preset',
  'minecraft:worldgen/noise_settings',
  'minecraft:worldgen/density_function',
  'minecraft:worldgen/noise',
  'minecraft:dimension_type',
]);

/** The kinds the recogniser reads: a world's own, the World Type list and the language files. */
const READ_KINDS: ReadonlySet<string> = new Set([
  ...FLOW_WORLD_KINDS,
  'minecraft:tag/worldgen/world_preset',
  'minecraft:lang',
]);

/** The project's elements the recogniser reads (only those are sent to the worker). */
export function worldElementsOf(project: Project): WorldElement[] {
  return project.namespaces.flatMap((namespace) =>
    namespace.elements
      .filter((element) => READ_KINDS.has(element.kind))
      .map((element) => ({ id: element.id, kind: element.kind, data: element.data })),
  );
}

/** Options of {@link findFlowWorlds}. */
export interface FindFlowWorldsOptions {
  /** The open element: the lazy table is built only for a World Type it belongs to. */
  readonly element?: { readonly id: string; readonly kind: string };
  /** Who answers (default: the worker). */
  readonly recognise?: (request: FlowWorldRequest) => Promise<WorldRecognition[]>;
}

/**
 * The World Types of `project` that one of the old Make a world flows wrote, recognised byte for
 * byte (see the module comment). Never throws: nothing is found on a failure.
 */
export async function findFlowWorlds(
  project: Project,
  target: TargetFacts,
  options: FindFlowWorldsOptions = {},
): Promise<WorldRecognition[]> {
  if (target.worldgen.designer === undefined) return [];
  const elements = worldElementsOf(project);
  if (!elements.some((entry) => entry.kind === 'minecraft:worldgen/world_preset')) return [];
  const recognise = options.recognise ?? recogniseInWorker;
  try {
    return await recognise({ elements, target, open: options.element });
  } catch {
    return [];
  }
}
const WORLD_PRESET_KIND = 'minecraft:worldgen/world_preset';

/**
 * The World Type an open element belongs to, for the nearest banner (B1038): a World Type itself,
 * or an element of a World Type's own folder (`<id>/…`); `null` otherwise.
 */
export function worldTypeOfElement(
  project: Project,
  element: { readonly id: string; readonly kind: string },
): string | null {
  if (element.kind === WORLD_PRESET_KIND) return element.id;
  for (const namespace of project.namespaces) {
    for (const entry of namespace.elements) {
      if (entry.kind === WORLD_PRESET_KIND && element.id.startsWith(`${entry.id}/`)) {
        return entry.id;
      }
    }
  }
  return null;
}

/**
 * Step 1 of the nearest preset (ADR 0139 D22; B1038) for the World Type `presetId`, read in the
 * recogniser's worker: what can be read of it, or why it is not offered.
 */
export async function readNearestWorld(
  project: Project,
  presetId: string,
  target: TargetFacts,
): Promise<NearestRead> {
  const answer = await askNearest({
    op: 'read',
    elements: worldElementsOf(project),
    presetId,
    target,
    folders: [],
  });
  return answer.read;
}

/** The recognised world `element` is part of (one it replaces), or `null`. */
export function flowWorldFor(
  worlds: readonly WorldRecognition[],
  element: { readonly id: string; readonly kind: string },
): WorldRecognition | null {
  return (
    worlds.find((world) =>
      world.replaces.some((entry) => entry.id === element.id && entry.kind === element.kind),
    ) ?? null
  );
}

/** The flow's title (Islands, Tall mountains, …), as the Creator names it. */
export function flowTitle(flowId: string): string {
  return libraryStarters.find((entry) => entry.id === flowId)?.title ?? flowId;
}

/** The world's name (its answer to the name question, or its id). */
export function flowWorldName(world: WorldRecognition): string {
  const name = world.values.world_name;
  return typeof name === 'string' && name.trim() !== '' ? name : world.presetId;
}

/** What {@link planFlowWorld} decided. */
export type FlowWorldPlan =
  | { readonly ok: true; readonly change: FlowWorldChange }
  | { readonly ok: false; readonly reason: string };

type Obj = Record<string, Json>;
const isObject = (value: Json | undefined): value is Obj =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function findElement(project: Project, id: string, kind: string): Element | undefined {
  for (const namespace of project.namespaces) {
    const found = namespace.elements.find((entry) => entry.id === id && entry.kind === kind);
    if (found !== undefined) return found;
  }
  return undefined;
}

/** The tag's data without `value`; `null` when nothing would be left. */
function tagWithout(data: Json, value: string): Json | null {
  if (!isObject(data) || !Array.isArray(data.values)) return data;
  const values = data.values.filter(
    (entry) => entry !== value && !(isObject(entry) && entry.id === value),
  );
  if (values.length === 0 && data.replace !== true && Object.keys(data).length === 1) return null;
  return { ...data, values };
}

/** The language file's data without `key`; `null` when nothing would be left. */
function langWithout(data: Json, key: string): Json | null {
  if (!isObject(data)) return data;
  const { [key]: _gone, ...rest } = data;
  return Object.keys(rest).length === 0 ? null : rest;
}

/** The files a project lowers to, canonical (keys sorted), in order. */
async function filesOf(
  project: Project,
  kinds: ElementKindRegistry,
  target: TargetFacts,
): Promise<string[]> {
  const result = await lowerProjectAsync(project, kinds, target);
  return result.files.map((file) =>
    stableStringify({
      contents: (file.contents instanceof Uint8Array ? [...file.contents] : file.contents) as Json,
      layer: file.layer,
      path: file.path,
    }),
  );
}

/** Whether two lists of canonical files are the same. */
function sameFiles(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((entry, index) => entry === b[index]);
}

/**
 * The change that puts one design in place of `world`'s elements, checked to lower to the same
 * files (see the module comment), or why it cannot be done.
 */
export async function planFlowWorld(
  project: Project,
  world: WorldRecognition,
  target: TargetFacts,
  kinds: ElementKindRegistry = handOffKinds(),
): Promise<FlowWorldPlan> {
  const name = flowWorldName(world);
  const title = flowTitle(world.flowId);
  const design = {
    id: world.presetId as ResourceLocation,
    kind: WORLD_DESIGN_KIND,
    data: structuredClone(world.design) as Json,
    notes: `Made by Make a world > ${title}; now a world design. Change it in the World designer.`,
  };
  const removes = world.replaces.map((entry) => ({
    id: entry.id as ResourceLocation,
    kind: entry.kind,
  }));
  const shared: { id: ResourceLocation; kind: string; data: Json | null }[] = [];
  const tag = findElement(project, world.shared.tag.id, world.shared.tag.kind);
  if (tag !== undefined) {
    shared.push({
      id: tag.id,
      kind: tag.kind,
      data: tagWithout(tag.data, world.shared.tag.value),
    });
  }
  const lang = findElement(project, world.shared.lang.id, world.shared.lang.kind);
  if (lang !== undefined) {
    shared.push({
      id: lang.id,
      kind: lang.kind,
      data: langWithout(lang.data, world.shared.lang.key),
    });
  }
  const candidates: FlowWorldChange[] = [
    {
      design,
      removes: [
        ...removes,
        ...shared.filter((entry) => entry.data === null).map(({ id, kind }) => ({ id, kind })),
      ],
      updates: shared.flatMap((entry) =>
        entry.data === null ? [] : [{ id: entry.id, kind: entry.kind, data: entry.data }],
      ),
    },
    { design, removes, updates: [] },
  ];
  let before: string[];
  try {
    before = await filesOf(project, kinds, target);
  } catch (error) {
    return { ok: false, reason: `${name} cannot be read: ${messageOf(error)}` };
  }
  for (const change of candidates) {
    let after: Project;
    try {
      after = applyFlowWorld(project, change);
    } catch (error) {
      return { ok: false, reason: `${name} cannot be changed: ${messageOf(error)}` };
    }
    if (sameFiles(await filesOf(after, kinds, target), before)) return { ok: true, change };
  }
  return {
    ok: false,
    reason: `As a world design, ${name} would not write exactly the same files, so it stays as it is.`,
  };
}

/** The core command of a change (what the session runs; one undo step). */
export function flowWorldCommand(change: FlowWorldChange, now?: () => string) {
  return commands.collapseIntoWorldDesign(
    createElement({
      id: change.design.id,
      kind: change.design.kind,
      data: structuredClone(change.design.data),
      ...(change.design.notes === undefined ? {} : { notes: change.design.notes }),
      ...(now === undefined ? {} : { now }),
    }),
    change.removes,
    change.updates,
    change.nearest === true ? { nearest: true } : {},
  );
}

/** What {@link planNearestWorld} puts in place: the chosen preset's design for a World Type. */
export interface NearestPlanInput {
  /** The World Type's id (the design's). */
  readonly presetId: string;
  /** The design's data (the chosen candidate's). */
  readonly design: Json;
  /** The preset it starts from, in a sentence ("Blank", "Islands", ...). */
  readonly title: string;
  /** The elements it replaces (step 1's `replaces`). */
  readonly replaces: readonly { readonly kind: string; readonly id: string }[];
  /** The shared entries the design writes again (step 1's `shared`). */
  readonly shared: WorldRecognition['shared'];
}

/**
 * **Open in the World designer (nearest)** (B1038, ADR 0139 D22): the change that puts the chosen
 * preset's design in place of a World Type the flows did not write. The user's consent on the
 * card stands in place of {@link planFlowWorld}'s equal-bytes check: the design writes its own
 * files. The shared entries are taken out as {@link planFlowWorld} does (the design writes them
 * again); the change is tried on a scratch copy, and refused with a sentence if it cannot be made.
 */
export function planNearestWorld(project: Project, input: NearestPlanInput): FlowWorldPlan {
  const design = {
    id: input.presetId as ResourceLocation,
    kind: WORLD_DESIGN_KIND,
    data: structuredClone(input.design),
    notes: `Opened in the World designer at the nearest preset, ${input.title}; it now writes the design's files. Change it in the World designer.`,
  };
  const removes: { id: ResourceLocation; kind: string }[] = input.replaces
    .filter((entry) => findElement(project, entry.id, entry.kind) !== undefined)
    .map((entry) => ({ id: entry.id as ResourceLocation, kind: entry.kind }));
  const updates: { id: ResourceLocation; kind: string; data: Json }[] = [];
  const tag = findElement(project, input.shared.tag.id, input.shared.tag.kind);
  if (tag !== undefined) {
    const data = tagWithout(tag.data, input.shared.tag.value);
    if (data === null) removes.push({ id: tag.id, kind: tag.kind });
    else if (stableStringify(data) !== stableStringify(tag.data)) {
      updates.push({ id: tag.id, kind: tag.kind, data });
    }
  }
  const lang = findElement(project, input.shared.lang.id, input.shared.lang.kind);
  if (lang !== undefined) {
    const data = langWithout(lang.data, input.shared.lang.key);
    if (data === null) removes.push({ id: lang.id, kind: lang.kind });
    else if (stableStringify(data) !== stableStringify(lang.data)) {
      updates.push({ id: lang.id, kind: lang.kind, data });
    }
  }
  const change: FlowWorldChange = { design, removes, updates, nearest: true };
  try {
    applyFlowWorld(project, change);
  } catch (error) {
    return {
      ok: false,
      reason: `${input.presetId} cannot be opened as a design: ${messageOf(error)}`,
    };
  }
  return { ok: true, change };
}

/** `project` with `change` applied (a scratch copy; `project` is never changed). */
export function applyFlowWorld(project: Project, change: FlowWorldChange): Project {
  const stack = new CommandStack(project);
  stack.execute(flowWorldCommand(change, () => '2026-12-06T00:00:00.000Z'));
  return stack.state;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
