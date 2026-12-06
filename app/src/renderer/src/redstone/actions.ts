/**
 * What the Redstone showroom's buttons change (plan brief B907, F6), as plain functions over a
 * project: **Put it in a building** copies a contraption's blocks into one of the mod's buildings
 * at a picked place, and **A new building** adds the contraption as a building of its own. Each is
 * a list of changeset items the session applies as one undo step (`session.applyChangeset`).
 *
 * - The contraption is built for the mod's own namespace, so a command block in it runs the
 *   function the contraption brings into the mod (the start button's), and that function is
 *   added with it when the mod has none of that name.
 * - Every cell of the contraption's box is copied, air included, so a piston has the room it
 *   needs; the building's blocks and block entities in that box are replaced, and the building
 *   grows when the box reaches past it.
 *
 * No DOM; testable with plain projects.
 *
 * @packageDocumentation
 */

import type { Element, Json, Project, ResourceLocation } from '@msm/core';
import type { ContentBundle } from '@msm/plugin-api';
import type { ChangeItem } from '../changeset/changeset';
import { displayNameOf } from '../session/plain-problems';
import { TEMPLATE_KIND } from './contraption-run';

/** A place in a building, `[x, y, z]` from its corner. */
export type Place = readonly [number, number, number];

type JsonRecord = { [key: string]: Json };

const isRecord = (value: unknown): value is JsonRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isInt = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value);

/** One of the mod's buildings, as the picker lists it. */
export interface Building {
  readonly id: string;
  /** Its name in plain words. */
  readonly name: string;
  readonly size: Place;
}

/** A template read loosely: its size, palette, blocks and block entities, and the rest kept. */
interface Template {
  size: [number, number, number];
  palette: string[];
  blocks: [number, number, number, number][];
  blockEntities: { pos: [number, number, number]; nbt: string }[];
  rest: JsonRecord;
}

function readTemplate(data: unknown): Template {
  const record = isRecord(data) ? data : {};
  const axes = Array.isArray(record.size) ? record.size : [];
  const size: [number, number, number] = [0, 1, 2].map((i) => {
    const n = axes[i];
    return isInt(n) && n > 0 ? n : 1;
  }) as [number, number, number];
  const palette = (Array.isArray(record.palette) ? record.palette : []).map((entry) =>
    typeof entry === 'string' ? entry : 'minecraft:air',
  );
  const blocks = (Array.isArray(record.blocks) ? record.blocks : []).filter(
    (tuple): tuple is [number, number, number, number] =>
      Array.isArray(tuple) && tuple.length === 4 && tuple.every(isInt),
  );
  const blockEntities = (Array.isArray(record.block_entities) ? record.block_entities : []).flatMap(
    (entry) => {
      if (!isRecord(entry) || !Array.isArray(entry.pos) || typeof entry.nbt !== 'string') return [];
      const [x, y, z] = entry.pos;
      if (!isInt(x) || !isInt(y) || !isInt(z)) return [];
      return [{ pos: [x, y, z] as [number, number, number], nbt: entry.nbt }];
    },
  );
  const { size: _s, palette: _p, blocks: _b, block_entities: _e, ...rest } = record;
  return { size, palette, blocks: blocks.map((t) => [...t]), blockEntities, rest };
}

const comparePos = (a: readonly number[], b: readonly number[]): number =>
  (a[1] as number) - (b[1] as number) ||
  (a[2] as number) - (b[2] as number) ||
  (a[0] as number) - (b[0] as number);

/** The mod's buildings (its structure templates), by name. */
export function buildingsOf(project: Project | null): Building[] {
  if (project === null) return [];
  const out: Building[] = [];
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) {
      if (element.kind !== TEMPLATE_KIND) continue;
      out.push({
        id: element.id,
        name: displayNameOf(element),
        size: readTemplate(element.data).size,
      });
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, 'en-GB') || a.id.localeCompare(b.id));
}

/** The element of `project` with `id`, if any. */
function findElement(project: Project, id: string): Element | undefined {
  for (const namespace of project.namespaces) {
    const found = namespace.elements.find((element) => element.id === id);
    if (found !== undefined) return found;
  }
  return undefined;
}

/** The mod's own namespace (the first that is not `minecraft`), if it has one. */
export function ownNamespaceOf(project: Project | null): string | undefined {
  return project?.namespaces.find((entry) => entry.name !== 'minecraft')?.name;
}

/** The size of a contraption's template. */
export function contraptionSize(data: unknown): Place {
  return readTemplate(data).size;
}

/**
 * Where a contraption goes in a building when nothing is picked: at the corner of an empty
 * building, else beside what is there (past its east side, on its floor).
 */
export function defaultPlace(building: unknown): Place {
  const template = readTemplate(building);
  const solid = template.blocks.some(([, , , index]) => {
    const state = template.palette[index] ?? 'minecraft:air';
    return !/^minecraft:(air|structure_void)\b/.test(state);
  });
  return solid ? [template.size[0], 0, 0] : [0, 0, 0];
}

/**
 * The building's data with the contraption's blocks copied in at `place` (see the file's
 * comment): every cell of its box replaced, block entities moved with their blocks, the
 * building grown to hold it, the palette entries no block uses any more taken out.
 */
export function withContraption(building: unknown, contraption: unknown, place: Place): Json {
  const target = readTemplate(building);
  const source = readTemplate(contraption);
  const [px, py, pz] = place.map((n) => Math.max(0, Math.floor(n))) as [number, number, number];
  const inBox = (x: number, y: number, z: number): boolean =>
    x >= px &&
    y >= py &&
    z >= pz &&
    x < px + source.size[0] &&
    y < py + source.size[1] &&
    z < pz + source.size[2];
  const size: [number, number, number] = [
    Math.max(target.size[0], px + source.size[0]),
    Math.max(target.size[1], py + source.size[1]),
    Math.max(target.size[2], pz + source.size[2]),
  ];
  // The building's own blocks outside the box, then the contraption's.
  const states: [number, number, number, string][] = [];
  for (const [x, y, z, index] of target.blocks) {
    if (inBox(x, y, z)) continue;
    states.push([x, y, z, target.palette[index] ?? 'minecraft:air']);
  }
  for (const [x, y, z, index] of source.blocks) {
    states.push([x + px, y + py, z + pz, source.palette[index] ?? 'minecraft:air']);
  }
  // The palette: the building's entries still used, in their order, then the new ones.
  const used = new Set(states.map((one) => one[3]));
  const palette = target.palette.filter(
    (entry, at) => used.has(entry) && target.palette.indexOf(entry) === at,
  );
  for (const [, , , state] of states) if (!palette.includes(state)) palette.push(state);
  const blocks = states
    .map(
      ([x, y, z, state]) => [x, y, z, palette.indexOf(state)] as [number, number, number, number],
    )
    .sort(comparePos);
  const entities = [
    ...target.blockEntities.filter(({ pos }) => !inBox(pos[0], pos[1], pos[2])),
    ...source.blockEntities.map(({ pos, nbt }) => ({
      pos: [pos[0] + px, pos[1] + py, pos[2] + pz] as [number, number, number],
      nbt,
    })),
  ].sort((a, b) => comparePos(a.pos, b.pos));
  const out: JsonRecord = {
    ...target.rest,
    size,
    palette,
    blocks: blocks.map((tuple) => [...tuple]),
  };
  if (entities.length > 0) {
    out.block_entities = entities.map(({ pos, nbt }) => ({ pos: [...pos], nbt }));
  }
  return out;
}

/** The bundle's elements other than its template that the mod lacks, as create items. */
function extrasOf(project: Project, bundle: ContentBundle, templateId: string): ChangeItem[] {
  return bundle.elements
    .filter(
      (element) => element.id !== templateId && findElement(project, element.id) === undefined,
    )
    .map((element, index) => ({
      itemId: `extra-${index}`,
      op: 'create' as const,
      elementId: element.id,
      kind: element.kind,
      after: element.data as Json,
      accepted: true,
      problems: [],
    }));
}

/**
 * **Put it in a building**: the items that copy the contraption (its bundle, built for the mod's
 * namespace) into the building `buildingId` at `place`, with what it brings.
 *
 * @throws Error When the building is not one of the mod's, or the bundle holds no template.
 */
export function putInBuildingItems(
  project: Project,
  buildingId: string,
  bundle: ContentBundle,
  place: Place,
): ChangeItem[] {
  const building = findElement(project, buildingId);
  if (building === undefined || building.kind !== TEMPLATE_KIND) {
    throw new Error('That building is not in the mod any more.');
  }
  const template = bundle.elements.find((element) => element.kind === TEMPLATE_KIND);
  if (template === undefined) throw new Error('The contraption has no building to copy.');
  return [
    {
      itemId: 'building',
      op: 'update',
      elementId: building.id,
      kind: TEMPLATE_KIND,
      before: building.data,
      after: withContraption(building.data, template.data, place),
      accepted: true,
      problems: [],
    },
    ...extrasOf(project, bundle, template.id),
  ];
}

/** A free id like `base`, `base_2`, `base_3` in the project. */
function freeId(project: Project, base: string): string {
  if (findElement(project, base) === undefined) return base;
  for (let n = 2; ; n++) {
    const id = `${base}_${n}`;
    if (findElement(project, id) === undefined) return id;
  }
}

/**
 * **A new building** (and **Use this in my map**'s building): the items that add the
 * contraption's template to the mod as a building of its own, with what it brings. Returns the
 * new building's id with them.
 *
 * @throws Error When the bundle holds no template.
 */
export function newBuildingItems(
  project: Project,
  bundle: ContentBundle,
): { id: string; items: ChangeItem[] } {
  const template = bundle.elements.find((element) => element.kind === TEMPLATE_KIND);
  if (template === undefined) throw new Error('The contraption has no building to copy.');
  const id = freeId(project, template.id);
  return {
    id,
    items: [
      {
        itemId: 'building',
        op: 'create',
        elementId: id as ResourceLocation,
        kind: TEMPLATE_KIND,
        after: template.data as Json,
        accepted: true,
        problems: [],
      },
      ...extrasOf(project, bundle, template.id),
    ],
  };
}
