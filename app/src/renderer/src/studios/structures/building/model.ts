/**
 * The Building Studio's model (ADR 0145 D2, D7, D12, A2, A8; B1128): a building element's pieces
 * as the project holds them, the keys main keeps their contents by, which pieces an edit touches,
 * the words of its source, **Use instead…** as one change of the pieces and the building, a copy
 * made again in the building's place, and the part of a building around its origin for Try it.
 * Pure: no React, no DOM, no session; runs in Node tests.
 *
 * @packageDocumentation
 */

import type { BuildingData, BuildingSource, Replaced } from '@msm/buildings';
import type { Element, Json, Project } from '@msm/plugin-api';
import type {
  CopyBuildingContext,
  CopyBuildingMeshRequest,
  CopyBuildingVec3,
} from '../../../../../shared/copy-building';
import type { ChangeItem } from '../../../changeset/changeset';

/** The building kind (`@msm/plugin-structures`, ADR 0145 D2). */
export const BUILDING_KIND = 'msm:building';
/** A piece's kind. */
export const TEMPLATE_KIND = 'minecraft:structure_template';

/** One piece of a building as the project holds it. */
export interface PieceRef {
  /** Its place in the building's list (the mesh's `index`). */
  index: number;
  id: string;
  offset: CopyBuildingVec3;
  /** Its size from the template; `[0, 0, 0]` when it is missing. */
  size: CopyBuildingVec3;
  /** The template element, or `undefined` when the project lacks it. */
  element: Element | undefined;
  /** The name of its contents for main (a new one each time the data changes). */
  key: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const vec = (value: unknown): CopyBuildingVec3 | null =>
  Array.isArray(value) && value.length === 3 && value.every((n) => Number.isInteger(n))
    ? (value as CopyBuildingVec3)
    : null;

/** A building element's data read leniently, or `null` when it is not one. */
export function readBuilding(data: unknown): BuildingData | null {
  if (!isRecord(data)) return null;
  const size = vec(data.size);
  if (size === null || !Array.isArray(data.pieces)) return null;
  const pieces: BuildingData['pieces'] = [];
  for (const piece of data.pieces) {
    const offset = isRecord(piece) ? vec(piece.offset) : null;
    if (offset === null || typeof (piece as { structure?: unknown }).structure !== 'string')
      continue;
    pieces.push({ structure: (piece as { structure: string }).structure, offset });
  }
  return {
    size,
    origin: vec(data.origin) ?? [Math.floor(size[0] / 2), 0, Math.floor(size[2] / 2)],
    pieces,
    ...(isRecord(data.source) ? { source: data.source as unknown as BuildingSource } : {}),
    ...(Array.isArray(data.replaced) ? { replaced: data.replaced as Replaced[] } : {}),
  };
}

/** Every element of the project by id. */
export function elementsById(project: Project): Map<string, Element> {
  const out = new Map<string, Element>();
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) out.set(element.id, element);
  }
  return out;
}

const keys = new WeakMap<object, string>();
let counter = 0;

/**
 * The key main keeps a piece's contents by: the same data object always has the same key, and an
 * edit (which makes a new object) a new one, so an unchanged piece is never sent again.
 */
export function pieceKey(id: string, data: Json): string {
  if (!isRecord(data)) return `${id}#none`;
  let key = keys.get(data);
  if (key === undefined) {
    counter += 1;
    key = `${id}#${counter}`;
    keys.set(data, key);
  }
  return key;
}

/** A building's pieces as the project holds them. */
export function piecesOf(building: BuildingData, byId: ReadonlyMap<string, Element>): PieceRef[] {
  return building.pieces.map((piece, index) => {
    const element = byId.get(piece.structure);
    const data = element?.kind === TEMPLATE_KIND ? element.data : undefined;
    const size = isRecord(data) ? vec(data.size) : null;
    return {
      index,
      id: piece.structure,
      offset: piece.offset,
      size: size ?? [0, 0, 0],
      element: data === undefined ? undefined : element,
      key: data === undefined ? `${piece.structure}#missing` : pieceKey(piece.structure, data),
    };
  });
}

/** What `mesh` is asked for: every piece the project holds, by key. */
export function meshSubject(
  building: BuildingData,
  pieces: readonly PieceRef[],
): CopyBuildingMeshRequest['what'] {
  return {
    type: 'pieces',
    size: building.size,
    pieces: pieces
      .filter((piece) => piece.element !== undefined)
      .map((piece) => ({ key: piece.key, offset: piece.offset })),
  };
}

/** A piece's contents as main reads them (JSON text). */
export function pieceBytes(piece: PieceRef): Uint8Array | undefined {
  return piece.element === undefined
    ? undefined
    : new TextEncoder().encode(JSON.stringify(piece.element.data));
}

/** Whether two pieces' boxes share a face (as main's mesher sees neighbours). */
export function touches(a: PieceRef, b: PieceRef): boolean {
  let shared = 0;
  for (let axis = 0; axis < 3; axis += 1) {
    const a0 = a.offset[axis] as number;
    const a1 = a0 + (a.size[axis] as number);
    const b0 = b.offset[axis] as number;
    const b1 = b0 + (b.size[axis] as number);
    if (a1 < b0 || b1 < a0) return false;
    if (a1 === b0 || b1 === a0) shared += 1;
  }
  return shared === 1;
}

/** The most pieces an edit re-meshes on its own; more and the whole building is walked. */
export const ONLY_MAX = 32;

/**
 * Which places of the mesh request an edit touches, with their neighbours (their faces against
 * the edited piece change too), or `null` for a walk of the whole building (another size, pieces
 * added or removed, or too many changed). Places count only the pieces the project holds.
 */
export function changedPlaces(
  before: readonly PieceRef[] | null,
  after: readonly PieceRef[],
): number[] | null {
  const held = after.filter((piece) => piece.element !== undefined);
  const was = before?.filter((piece) => piece.element !== undefined);
  if (was === undefined || was.length !== held.length) return null;
  const changed = new Set<number>();
  for (let place = 0; place < held.length; place += 1) {
    const a = was[place] as PieceRef;
    const b = held[place] as PieceRef;
    if (a.id !== b.id || a.offset.join() !== b.offset.join() || a.size.join() !== b.size.join()) {
      return null;
    }
    if (a.key !== b.key) changed.add(place);
  }
  const places = new Set(changed);
  for (const place of changed) {
    held.forEach((other, at) => {
      if (at !== place && touches(held[place] as PieceRef, other)) places.add(at);
    });
  }
  return places.size > ONLY_MAX ? null : [...places].sort((a, b) => a - b);
}

/**
 * The project's own blocks for main (B1123's context): blocks without a shape of their own (and
 * pillars) are full cubes, so the view draws them as cubes.
 */
export function projectContext(project: Project): CopyBuildingContext {
  const fullBlocks: string[] = [];
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) {
      if (element.kind !== 'msm:block' || !isRecord(element.data)) continue;
      const type = element.data.type;
      if (type === undefined || type === 'pillar') fullBlocks.push(element.id);
    }
  }
  return { fullBlocks: fullBlocks.sort() };
}

/** Where a building came from, in plain words (ADR 0145 D2's `source`). */
export function sourceWords(source: BuildingSource | undefined): string {
  if (source === undefined) return 'Where it came from is not kept.';
  switch (source.type) {
    case 'file':
      return `Copied from the file ${source.file_name}${source.author ? ` by ${source.author}` : ''}.`;
    case 'world':
      return `Copied from the world ${source.world_name}, ${source.from.join(' ')} to ${source.to.join(' ')}.`;
    case 'model':
      return `Made of blocks from the 3D model ${source.asset.replace(/^buildings\//, '')}.`;
    case 'plan':
      return 'Built from a plan (From photos).';
  }
}

/** The project building that lists a piece, or `undefined`. */
export function buildingOfPiece(
  project: Project,
  pieceId: string,
): { element: Element; building: BuildingData } | undefined {
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) {
      if (element.kind !== BUILDING_KIND) continue;
      const building = readBuilding(element.data);
      if (building?.pieces.some((piece) => piece.structure === pieceId)) {
        return { element, building };
      }
    }
  }
  return undefined;
}

const item = (
  n: number,
  op: ChangeItem['op'],
  element: Pick<Element, 'id' | 'kind'>,
  before: Json | undefined,
  after: Json | undefined,
): ChangeItem => ({
  itemId: `building-${n}`,
  op,
  elementId: element.id as NonNullable<ChangeItem['elementId']>,
  kind: element.kind,
  ...(before === undefined ? {} : { before }),
  ...(after === undefined ? {} : { after }),
  accepted: true,
  problems: [],
});

/** The name a block state has before its properties. */
const blockOf = (state: string) => state.replace(/\[.*$/, '');

/** **Use instead…** on a building: what changes and what to say about it. */
export interface UseInstead {
  items: ChangeItem[];
  /** Blocks changed in the pieces. */
  blocks: number;
  /**
   * Blocks that were already the replacement before the copy (or are another line's), which the
   * building cannot tell apart and are changed too.
   */
  others: number;
}

/**
 * **Use instead…** on a line of **Blocks that change**: every block of the building that is the
 * line's `to` becomes `block` (its properties kept), and the line records the choice; as items
 * for one undo step.
 */
export function useInstead(
  project: Project,
  buildingElement: Element,
  line: number,
  block: string,
): UseInstead {
  const building = readBuilding(buildingElement.data);
  const replaced = building?.replaced ?? [];
  const chosen = replaced[line];
  if (building === null || chosen === undefined) {
    return { items: [], blocks: 0, others: 0 };
  }
  const to = blockOf(chosen.to);
  const name = block.includes(':') ? block : `minecraft:${block}`;
  const byId = elementsById(project);
  const items: ChangeItem[] = [];
  let blocks = 0;
  for (const piece of building.pieces) {
    const element = byId.get(piece.structure);
    if (element === undefined || !isRecord(element.data)) continue;
    const palette = element.data.palette;
    if (!Array.isArray(palette)) continue;
    const hit = new Set<number>();
    const next = palette.map((state, index) => {
      if (typeof state !== 'string' || blockOf(state) !== to) return state;
      hit.add(index);
      return `${name}${state.slice(to.length)}`;
    });
    if (hit.size === 0) continue;
    for (const tuple of Array.isArray(element.data.blocks) ? element.data.blocks : []) {
      if (Array.isArray(tuple) && hit.has(tuple[3] as number)) blocks += 1;
    }
    items.push(
      item(items.length, 'update', element, element.data, { ...element.data, palette: next }),
    );
  }
  const lines = replaced.map((entry, index) =>
    index === line ? { ...entry, to: name, why: 'chosen' as const } : entry,
  );
  // Another line that ended in the same block changes with it, and says so.
  for (const [index, entry] of lines.entries()) {
    if (index !== line && blockOf(entry.to) === to) lines[index] = { ...entry, to: name };
  }
  items.push(
    item(items.length, 'update', buildingElement, buildingElement.data, {
      ...(buildingElement.data as Record<string, Json>),
      replaced: lines as unknown as Json,
    }),
  );
  return { items, blocks, others: Math.max(0, blocks - chosen.count) };
}

/** Elements made by `makePieces` (B1123), as the dialog hands them to `add`. */
interface MadeItem {
  op: ChangeItem['op'];
  elementId?: string;
  kind?: string;
  after?: Json;
}

/**
 * A copy made again (**Make it again**, **Replace from…**) in an existing building's place, as
 * one undo step: the new building's data under the old id (its pieces renamed to the old
 * building's path), pieces updated or added, pieces it no longer has removed, other items (a
 * kept model) as they are.
 */
export function remakeItems(
  project: Project,
  existing: Element,
  made: readonly MadeItem[],
): ChangeItem[] {
  const madeBuilding = made.find((entry) => entry.kind === BUILDING_KIND);
  if (madeBuilding?.elementId === undefined) return made as ChangeItem[];
  const from = `${madeBuilding.elementId}/`;
  const to = `${existing.id}/`;
  const rename = (id: string) => (id.startsWith(from) ? to + id.slice(from.length) : id);
  const byId = elementsById(project);
  const old = new Set(readBuilding(existing.data)?.pieces.map((piece) => piece.structure) ?? []);
  const out: ChangeItem[] = [];
  for (const entry of made) {
    if (entry === madeBuilding) {
      const data = entry.after as Record<string, Json>;
      const pieces = (Array.isArray(data.pieces) ? data.pieces : []).map((piece) =>
        isRecord(piece) && typeof piece.structure === 'string'
          ? { ...piece, structure: rename(piece.structure) }
          : piece,
      );
      out.push(item(out.length, 'update', existing, existing.data, { ...data, pieces }));
      continue;
    }
    if (entry.kind !== TEMPLATE_KIND || entry.elementId === undefined) {
      out.push({ ...(entry as ChangeItem), itemId: `building-${out.length}` });
      continue;
    }
    const id = rename(entry.elementId);
    old.delete(id);
    const current = byId.get(id);
    out.push(
      current === undefined
        ? item(
            out.length,
            'create',
            { id: id as Element['id'], kind: TEMPLATE_KIND },
            undefined,
            entry.after,
          )
        : item(out.length, 'update', current, current.data, entry.after),
    );
  }
  for (const id of old) {
    const current = byId.get(id);
    if (current !== undefined)
      out.push(item(out.length, 'delete', current, current.data, undefined));
  }
  return out;
}

/**
 * **Replace from…** on a structure template: a copy of one piece replaces the template's data
 * (one undo step); a larger copy comes in as a building, as Copy a building adds it.
 */
export function replaceTemplateItems(
  template: Element,
  made: readonly MadeItem[],
): { items: ChangeItem[]; replaced: boolean } {
  const pieces = made.filter((entry) => entry.kind === TEMPLATE_KIND);
  const only = pieces.length === 1 ? pieces[0] : undefined;
  if (only === undefined) return { items: made as ChangeItem[], replaced: false };
  return {
    items: [
      item(0, 'update', template, template.data, only.after),
      ...(made.filter((entry) => entry.op === 'asset') as ChangeItem[]),
    ],
    replaced: true,
  };
}

/** Try it's test area, in blocks (`@msm/sim`'s `GROUND_SIZE`). */
export const AREA: CopyBuildingVec3 = [48, 32, 48];

/** A structure template's blocks as Try it reads them (`@msm/sim` `StructureTemplateBlocks`). */
export interface AreaTemplate {
  size: [number, number, number];
  palette: string[];
  blocks: [number, number, number, number][];
}

/**
 * The part of a building around its origin that fits Try it's area (ADR 0145 D2): centred on the
 * origin across, from the bottom up (or around the origin when it is high), joined from the
 * pieces it crosses. `cut` says whether the building goes on past it ("Keeps going in Minecraft").
 */
export function aroundOrigin(
  building: BuildingData,
  byId: ReadonlyMap<string, Element>,
  area: CopyBuildingVec3 = AREA,
): { template: AreaTemplate; cut: boolean } {
  const low = building.size.map((side, axis) => {
    const half = Math.floor((area[axis] as number) / 2);
    return Math.max(
      0,
      Math.min((building.origin[axis] as number) - half, side - (area[axis] as number)),
    );
  });
  const size = building.size.map((side, axis) =>
    Math.min(side, area[axis] as number),
  ) as AreaTemplate['size'];
  const palette: string[] = [];
  const index = new Map<string, number>();
  const blocks: AreaTemplate['blocks'] = [];
  for (const piece of building.pieces) {
    const element = byId.get(piece.structure);
    if (element === undefined || !isRecord(element.data)) continue;
    const own = element.data.palette;
    const tuples = element.data.blocks;
    if (!Array.isArray(own) || !Array.isArray(tuples)) continue;
    const map = own.map((state) => {
      const text = typeof state === 'string' ? state : 'minecraft:air';
      let at = index.get(text);
      if (at === undefined) {
        at = palette.length;
        palette.push(text);
        index.set(text, at);
      }
      return at;
    });
    for (const tuple of tuples) {
      if (!Array.isArray(tuple) || tuple.length !== 4) continue;
      const p = [0, 1, 2].map(
        (axis) => (tuple[axis] as number) + (piece.offset[axis] as number) - (low[axis] as number),
      );
      if (p.some((v, axis) => v < 0 || v >= (size[axis] as number))) continue;
      const state = map[tuple[3] as number];
      if (state === undefined) continue;
      blocks.push([p[0] as number, p[1] as number, p[2] as number, state]);
    }
  }
  return {
    template: { size, palette, blocks },
    cut: building.size.some((side, axis) => side > (area[axis] as number)),
  };
}
