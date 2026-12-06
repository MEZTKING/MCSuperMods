/**
 * Hand off (ADR 0139 D9; B925), pure and testable without a DOM:
 *
 * - **See the files**: the design's lowered files, each mapped to the element of an existing
 *   kind that would write it ({@link designFiles}), with the kind in plain words.
 * - **Make them my own files**: the elements that take the design's place
 *   ({@link planMakeOwn}). Every element is checked to lower to exactly the file the design
 *   wrote; an element the project already has at that id (the `#minecraft:normal` tag, the
 *   namespace's language file) takes the two merged as the project's lowering merges them
 *   (core's `mergeOutputFiles`, in lowering order), so the exported files stay the same. Anything
 *   else (a file no kind holds, an id another kind uses, a merge conflict) refuses with a
 *   sentence and changes nothing.
 *
 * The kinds are the built-in plugins' (a design writes only worldgen, tag and language files).
 *
 * @packageDocumentation
 */

import {
  type Element,
  ElementKindRegistry,
  type Json,
  type MergeEntry,
  mergeOutputFiles,
  type Project,
  type ResourceLocation,
  stableStringify,
} from '@msm/core';
import type { ElementKind, OutputFile, TargetFacts } from '@msm/plugin-api';
import { builtInPlugins } from '../../plugins/built-in';
import type { HandOffElement } from './host';

/** The kinds Hand off looks up: a registry or anything with its `get`. */
export interface KindLookup {
  get(id: string): ElementKind | undefined;
}

let builtIn: ElementKindRegistry | null = null;

/** The built-in plugins' kinds (built once). */
export function handOffKinds(): ElementKindRegistry {
  if (builtIn !== null) return builtIn;
  const registry = new ElementKindRegistry();
  for (const plugin of builtInPlugins) {
    for (const kind of plugin.contributes.elementKinds ?? []) registry.register(kind);
  }
  builtIn = registry;
  return registry;
}

/** The kinds a design writes, in plain words (singular). */
const KIND_WORDS: Readonly<Record<string, string>> = {
  'minecraft:worldgen/world_preset': 'World Type',
  'minecraft:worldgen/noise_settings': 'Land settings',
  'minecraft:worldgen/density_function': 'Land shape (density function)',
  'minecraft:worldgen/noise': 'Noise',
  'minecraft:worldgen/biome': 'Biome',
  'minecraft:worldgen/placed_feature': 'Placed feature',
  'minecraft:worldgen/feature': 'Feature',
  'minecraft:worldgen/carver': 'Carver',
  'minecraft:dimension_type': 'Dimension type',
  'minecraft:dimension': 'Dimension',
  'minecraft:tag/worldgen/world_preset': 'World Type list (tag)',
  'minecraft:tag/worldgen/biome': 'Biome tag',
  'minecraft:tag/worldgen/structure': 'Structure tag',
  'minecraft:lang': 'Names in English',
};

/** A kind in plain words. */
export function kindWords(kind: string): string {
  return KIND_WORDS[kind] ?? kind;
}

/** One lowered file of the design and the element that would write it. */
export interface HandOffEntry {
  readonly file: OutputFile;
  readonly id: ResourceLocation;
  readonly kind: string;
  /** The kind in plain words. */
  readonly label: string;
}

const JSON_FILE = /^(.+)\.json$/;

/**
 * The element id and kind that write `file` on `target`, or `null` when no kind of a design's
 * does: `data/<ns>/<worldgen>/<registry>/<path>.json`, `data/<ns>/<dimension_type>/<path>.json`,
 * `data/<ns>/<dimension>/<path>.json`, `data/<ns>/<tags>/<registry>/<path>.json` (a registry
 * under `worldgen/` takes two segments) and `assets/<ns>/<lang>/<language>.json`.
 */
export function elementOfFile(
  file: Pick<OutputFile, 'path'>,
  target: TargetFacts,
): { id: ResourceLocation; kind: string } | null {
  const parts = file.path.split('/');
  const [root, namespace, folder, ...rest] = parts;
  if (namespace === undefined || folder === undefined || rest.length === 0) return null;
  const last = JSON_FILE.exec(rest.join('/'));
  if (last === null) return null;
  const tail = (last[1] as string).split('/');
  const id = (path: readonly string[]) => `${namespace}:${path.join('/')}` as ResourceLocation;
  const data = target.folders.data;
  if (root === 'assets') {
    if (folder !== target.folders.resource.lang || tail.length !== 1) return null;
    return { id: id(tail), kind: 'minecraft:lang' };
  }
  if (root !== 'data') return null;
  if (folder === data.worldgen && tail.length >= 2) {
    return { id: id(tail.slice(1)), kind: `minecraft:worldgen/${tail[0]}` };
  }
  if (folder === data.dimension_type) return { id: id(tail), kind: 'minecraft:dimension_type' };
  if (folder === data.dimension) return { id: id(tail), kind: 'minecraft:dimension' };
  if (folder === data.tags) {
    const depth = tail[0] === 'worldgen' ? 2 : 1;
    if (tail.length <= depth) return null;
    return {
      id: id(tail.slice(depth)),
      kind: `minecraft:tag/${tail.slice(0, depth).join('/')}`,
    };
  }
  return null;
}

/** The design's display name, or its id. */
export function designName(design: Element): string {
  const data = design.data;
  if (typeof data === 'object' && data !== null && !Array.isArray(data)) {
    const name = data.display_name;
    if (typeof name === 'string' && name.trim() !== '') return name;
  }
  return design.id;
}

/** Lowers `design` by its kind. */
async function lowerDesign(
  design: Element,
  target: TargetFacts,
  kinds: KindLookup,
): Promise<OutputFile[]> {
  const kind = kinds.get(design.kind);
  if (kind === undefined) throw new Error(`No kind ${design.kind} is loaded.`);
  return [...(await kind.lower(design, target))];
}

/**
 * The design's files and the elements that would write them, in the lowering's order.
 *
 * @throws Error With a plain sentence when the design cannot be lowered or a file maps to no
 *   element.
 */
export async function designFiles(
  design: Element,
  target: TargetFacts,
  kinds: KindLookup = handOffKinds(),
): Promise<HandOffEntry[]> {
  const files = await lowerDesign(design, target, kinds);
  return files.map((file) => {
    const found = elementOfFile(file, target);
    if (found === null) {
      throw new Error(`The design writes ${file.path}, which no kind of element holds.`);
    }
    return { file, ...found, label: kindWords(found.kind) };
  });
}

/** What {@link planMakeOwn} decided. */
export type HandOffPlan =
  | {
      readonly ok: true;
      readonly entries: readonly HandOffEntry[];
      /** The elements that take the design's place, new and merged. */
      readonly elements: readonly HandOffElement[];
      /** The ids of elements the project already had that take merged data. */
      readonly merged: readonly ResourceLocation[];
    }
  | { readonly ok: false; readonly reason: string };

/** A file without its `merge` and `schema` order: what equality means here. */
const fileKey = (file: OutputFile): string =>
  stableStringify({
    contents: file.contents as Json,
    layer: file.layer,
    merge: file.merge ?? null,
    path: file.path,
    schema: file.schema ?? null,
  });

/** Whether `kind` lowers an element `{id, data}` to exactly `[file]`. */
async function lowersTo(
  kind: ElementKind,
  id: ResourceLocation,
  data: Json,
  file: OutputFile,
  target: TargetFacts,
): Promise<boolean> {
  const probe: Element = {
    data: structuredClone(data),
    formatVersion: 1,
    id,
    kind: kind.id,
    meta: { createdAt: '' },
  };
  let out: readonly OutputFile[];
  try {
    out = await kind.lower(probe, target);
  } catch {
    return false;
  }
  return out.length === 1 && fileKey(out[0] as OutputFile) === fileKey(file);
}

/** The element `id` of `project` and its namespace, or `undefined`. */
function findIn(project: Project, id: string): { element: Element; namespace: string } | undefined {
  for (const namespace of project.namespaces) {
    const element = namespace.elements.find((entry) => entry.id === id);
    if (element !== undefined) return { element, namespace: namespace.name };
  }
  return undefined;
}

/** Lowering order: namespace, then id (core's `elementsInLoweringOrder`). */
function lowersBefore(a: { namespace: string; id: string }, b: { namespace: string; id: string }) {
  if (a.namespace !== b.namespace) return a.namespace < b.namespace;
  return a.id < b.id;
}

const namespaceOf = (id: string): string => id.slice(0, id.indexOf(':'));

/**
 * The elements that take `design`'s place (see the module comment), or why it cannot be done.
 */
export async function planMakeOwn(
  project: Project,
  design: Element,
  target: TargetFacts,
  kinds: KindLookup = handOffKinds(),
): Promise<HandOffPlan> {
  let entries: HandOffEntry[];
  try {
    entries = await designFiles(design, target, kinds);
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : String(error) };
  }
  const name = designName(design);
  const notes = `Made from the world design ${name}. Edit it here: the World designer no longer changes it.`;
  const seen = new Set<string>();
  const elements: HandOffElement[] = [];
  const merged: ResourceLocation[] = [];
  for (const entry of entries) {
    const { file, id, kind: kindId, label } = entry;
    if (seen.has(id)) {
      return {
        ok: false,
        reason: `The design writes two files that would both be ${id}; it cannot be split into elements.`,
      };
    }
    seen.add(id);
    const kind = kinds.get(kindId);
    if (kind === undefined || file.contents instanceof Uint8Array) {
      return { ok: false, reason: `No kind of element holds ${file.path}.` };
    }
    const own = file.contents as Json;
    if (!(await lowersTo(kind, id, own, file, target))) {
      return {
        ok: false,
        reason: `A ${label} element ${id} would not write the same file as the design (${file.path}).`,
      };
    }
    const found = id === design.id ? undefined : findIn(project, id);
    if (found === undefined) {
      elements.push({ id, kind: kindId, data: structuredClone(own), notes });
      continue;
    }
    const existing = found.element;
    if (existing.kind !== kindId) {
      return {
        ok: false,
        reason: `Your mod already has ${id} as a ${kindWords(existing.kind)}; rename it first.`,
      };
    }
    if (file.merge === undefined) {
      return { ok: false, reason: `Your mod already has the ${label} ${id}; rename it first.` };
    }
    // Merge as the project's lowering does: both files, in lowering order.
    const theirs = [...(await kind.lower(existing, target))];
    if (theirs.length !== 1 || (theirs[0] as OutputFile).path !== file.path) {
      return { ok: false, reason: `The ${label} ${id} in your mod writes other files.` };
    }
    const mine: MergeEntry = { file, source: design.id, elementId: design.id };
    const yours: MergeEntry = { file: theirs[0] as OutputFile, source: id, elementId: id };
    const ordered = lowersBefore(
      { namespace: namespaceOf(design.id), id: design.id },
      { namespace: found.namespace, id },
    )
      ? [mine, yours]
      : [yours, mine];
    const result = mergeOutputFiles(ordered);
    const out = result.files[0];
    if (result.problems.length > 0 || out === undefined || out.contents instanceof Uint8Array) {
      return {
        ok: false,
        reason: `The design's ${label} and your ${id} do not merge: ${result.problems[0]?.message ?? 'they differ'}`,
      };
    }
    const data = out.contents as Json;
    if (!(await lowersTo(kind, id, data, out, target))) {
      return { ok: false, reason: `The merged ${label} ${id} would not write the same file.` };
    }
    elements.push({ id, kind: kindId, data });
    merged.push(id);
  }
  return { ok: true, entries, elements, merged };
}
