/**
 * The lowering of `msm:building` (ADR 0145 D2, as amended by A2 and A3): its functions in parts,
 * the ids it makes, and the way back from lowered files to a building for the exporters. It loads
 * on demand with the rest of `../building` (the checks, the entry counts, the exports): only
 * `../kinds/building` reaches that module, by `import()`, and nothing imports this one statically
 * from the plugin's entry, so the app's first paint does not carry it.
 *
 * **What a building lowers to.** Functions only (its pieces are ordinary structure templates and
 * lower by themselves). For the building `<ns>:<path>` and each of the four turns:
 *
 * - `<ns>:build/<path>` (turned: `<ns>:build/<path>/turned_90`, `turned_180`, `turned_270`): the
 *   entry and first part. It is run at the spot: it keeps the spot's chunk and its own pieces'
 *   chunks loaded, places its pieces, summons a marker at the spot tagged for the next step and
 *   schedules the next part one tick later.
 * - `.../part_<n>` for each further part: a scheduled function keeps neither place nor
 *   dimension, so every command of it runs `as` and `at` the markers of its step. It lets the
 *   earlier part's chunks go, loads its own, places its pieces, moves the markers to the next step
 *   and schedules the next part.
 * - a last `.../part_<n>` that lets the last chunks go and removes the markers.
 *
 * The spot's own chunk is kept loaded from the first part to the last step, so the marker is
 * there for the next part wherever the pieces being placed are.
 *
 * A part holds pieces in the building's own order whose template entries add up to at most
 * `placeTemplate.entriesPerPart`; a piece over the budget by itself is a part of its own. A piece
 * is placed at its offset from the building's origin block (`~dx ~dy ~dz`), and in a turned
 * function at that offset turned by the facts' map with the same rotation argument, because the
 * game turns a template about its own origin. Every command's text comes from the target's
 * command forms and every number about `place template` from `TargetFacts.placeTemplate`.
 */
import type {
  CommandFormName,
  Element,
  HorizontalMap,
  Json,
  OutputFile,
  PlaceTemplateFacts,
  TargetFacts,
} from '@msm/plugin-api';

/**
 * Thrown when a building cannot be lowered. This file has an error and an id check of its own,
 * the same as `./paths`' (a test holds the two equal), and imports no value from the rest of the
 * plugin: a module that this chunk and the plugin's entry both import by value is split out of
 * the entry's chunk, with what it imports, and every such split costs first paint.
 */
export class BuildingLoweringError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BuildingLoweringError';
  }
}

const NAMESPACE_PATTERN = /^[a-z0-9_.-]+$/;
const PATH_PATTERN = /^[a-z0-9_.-]+(\/[a-z0-9_.-]+)*$/;

/** An element id's namespace and path; refuses what would not be a safe resource path. */
function splitResourceLocation(id: string): { namespace: string; path: string } {
  const colon = id.indexOf(':');
  const namespace = colon < 0 ? '' : id.slice(0, colon);
  const path = colon < 0 ? '' : id.slice(colon + 1);
  if (!NAMESPACE_PATTERN.test(namespace) || !PATH_PATTERN.test(path)) {
    throw new BuildingLoweringError(
      `Invalid element id ${JSON.stringify(id)}: expected <namespace>:<path> in lower case.`,
    );
  }
  if (path.split('/').some((segment) => segment === '.' || segment === '..')) {
    throw new BuildingLoweringError(
      `Invalid element id ${JSON.stringify(id)}: path segments may not be "." or "..".`,
    );
  }
  return { namespace, path };
}

/** A whole-block position or size: x, y, z. */
export type BuildingVec3 = [number, number, number];

/** The most blocks a piece has on each axis (ADR 0145 A2). */
export const BUILDING_PIECE_SIZE = 32;

/** The limits past which a building gets the `buildings.too-large` warning (ADR 0145 D9, A2). */
export const BUILDING_LIMITS: {
  readonly size: Readonly<BuildingVec3>;
  readonly blocks: number;
  readonly pieces: number;
} = Object.freeze({
  size: Object.freeze([512, 384, 512] as BuildingVec3),
  blocks: 500_000,
  pieces: 1000,
});

/** The entries a piece counts for when nothing says how many it has: a full piece. */
export const FULL_PIECE_ENTRIES = BUILDING_PIECE_SIZE ** 3;

/** The folder of a project's building functions, under the target's function folder. */
export const BUILD_FOLDER = 'build';

/** The tag every building's marker carries, whatever its building, turn and step. */
export const BUILDING_MARKER_TAG = 'msm.build';

/** The entity that keeps a build's spot and dimension between ticks. */
const MARKER = 'minecraft:marker';

/** The comment that opens a plain entry function and tells the exporters what the building is. */
const HEADER = '# msm:building ';

/** One way a building is placed: as it is, or turned about its origin block. */
export interface BuildingTurn {
  /** The function folder under the building's, absent for the plain placement. */
  name?: 'turned_90' | 'turned_180' | 'turned_270';
  /** Degrees clockwise, seen from above. */
  degrees: 0 | 90 | 180 | 270;
  /** The `place template` rotation argument and the key of the facts' map. */
  rotation?: keyof PlaceTemplateFacts['rotations'];
  /** How the turn reads in a comment. */
  words: string;
}

/** The four turns, the plain placement first. */
export const BUILDING_TURNS: readonly BuildingTurn[] = Object.freeze([
  { degrees: 0, words: '' },
  {
    name: 'turned_90',
    degrees: 90,
    rotation: 'clockwise_90',
    words: ' turned a quarter clockwise',
  },
  { name: 'turned_180', degrees: 180, rotation: '180', words: ' turned half way round' },
  {
    name: 'turned_270',
    degrees: 270,
    rotation: 'counterclockwise_90',
    words: ' turned a quarter anticlockwise',
  },
]);

/** One piece of a building: the structure template's id and its lowest corner in the box. */
export interface BuildingPiece {
  structure: string;
  offset: BuildingVec3;
}

/** A building's data as the lowering reads it. */
export interface BuildingShape {
  size: BuildingVec3;
  /** The block of the building that lands on the spot. */
  origin: BuildingVec3;
  pieces: BuildingPiece[];
  /** The template entries of each piece, in the pieces' order. */
  entries: number[];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const vec3 = (value: unknown): BuildingVec3 | undefined =>
  Array.isArray(value) && value.length === 3 && value.every((item) => Number.isInteger(item))
    ? [value[0] as number, value[1] as number, value[2] as number]
    : undefined;

/**
 * Reads a building's data. Tolerant: a size or origin that is not three whole numbers becomes
 * `[1, 1, 1]` or `[0, 0, 0]`, and a piece without a structure id or an offset is named in `bad`
 * and left out, so the checks can still read the rest; {@link lowerBuilding} refuses a building
 * with anything in `bad`.
 *
 * `entries` come from `generated_entries` (written on the lowered copy by the plugin's expander)
 * when it has one whole number of at least 0 a piece; else every piece counts as a full one
 * ({@link FULL_PIECE_ENTRIES}), which puts each piece in a part of its own.
 *
 * @param data - The element's data.
 * @returns The shape, and what could not be read.
 */
export function readBuilding(data: Json | undefined): BuildingShape & { bad: string[] } {
  const record = isRecord(data) ? data : {};
  const bad: string[] = [];
  const size = vec3(record.size);
  const origin = vec3(record.origin);
  const sized = size?.every((axis) => axis >= 1) ? size : undefined;
  if (sized === undefined) bad.push('its size');
  if (origin === undefined) bad.push('its origin');
  const listed = Array.isArray(record.pieces) ? record.pieces : [];
  if (!Array.isArray(record.pieces)) bad.push('its pieces');
  const counted = Array.isArray(record.generated_entries) ? record.generated_entries : [];
  const known =
    counted.length === listed.length &&
    counted.every((count) => Number.isInteger(count) && (count as number) >= 0);
  const pieces: BuildingPiece[] = [];
  const entries: number[] = [];
  listed.forEach((piece, index) => {
    const structure = isRecord(piece) ? piece.structure : undefined;
    const offset = isRecord(piece) ? vec3(piece.offset) : undefined;
    if (typeof structure !== 'string' || offset === undefined) {
      bad.push(`piece ${index + 1}`);
      return;
    }
    pieces.push({ structure, offset });
    entries.push(known ? (counted[index] as number) : FULL_PIECE_ENTRIES);
  });
  return {
    size: sized ?? [1, 1, 1],
    origin: origin ?? [0, 0, 0],
    pieces,
    entries,
    bad,
  };
}

/**
 * Groups pieces into parts, in order: a part takes pieces while their entries add up to at most
 * the budget; a piece over the budget by itself is a part of its own.
 *
 * @param entries - The template entries of each piece.
 * @param budget - `placeTemplate.entriesPerPart`.
 * @returns The piece indexes of each part.
 */
export function buildingParts(entries: readonly number[], budget: number): number[][] {
  const parts: number[][] = [];
  let current: number[] = [];
  let sum = 0;
  entries.forEach((count, index) => {
    if (current.length > 0 && sum + count > budget) {
      parts.push(current);
      current = [];
      sum = 0;
    }
    current.push(index);
    sum += count;
  });
  if (current.length > 0) parts.push(current);
  return parts;
}

const turnOf = (turn: BuildingTurn | number): BuildingTurn => {
  const found =
    typeof turn === 'number' ? BUILDING_TURNS.find((entry) => entry.degrees === turn) : turn;
  if (found === undefined) throw new BuildingLoweringError(`A building has no turn of ${turn}.`);
  return found;
};

/**
 * The id of one of a building's functions.
 *
 * @param id - The building's element id.
 * @param turn - The turn, or its degrees.
 * @param part - The part, from 1; part 1 is the entry.
 * @returns For example `example:build/castle/turned_90/part_2`.
 */
export function buildingFunctionId(id: string, turn: BuildingTurn | number, part = 1): string {
  const { namespace, path } = splitResourceLocation(id);
  const { name } = turnOf(turn);
  const base = `${namespace}:${BUILD_FOLDER}/${path}${name === undefined ? '' : `/${name}`}`;
  return part <= 1 ? base : `${base}/part_${part}`;
}

/**
 * The tag of a building's markers waiting for a step: one name a building, turn and step, in the
 * characters a tag may have unquoted. An id is lower case, so `+` and capitals keep two buildings,
 * turns or steps from ever sharing a tag.
 *
 * @param id - The building's element id.
 * @param turn - The turn, or its degrees.
 * @param step - The part the marker waits for, from 2.
 * @returns For example `msm.build+example+town+castle+T90+S2`.
 */
export function buildingStepTag(id: string, turn: BuildingTurn | number, step: number): string {
  const { namespace, path } = splitResourceLocation(id);
  const where = path.replaceAll('/', '+');
  return `${BUILDING_MARKER_TAG}+${namespace}+${where}+T${turnOf(turn).degrees}+S${step}`;
}

const PLACEHOLDER = /<([a-z_0-9]+)>|\[([a-z_0-9]+)\]/g;

/**
 * Fills one of the target's command forms (a copy of the games plugin's helper: plugins share no
 * internals). An optional `[argument]` without a value ends the command there.
 */
function fillForm(
  target: TargetFacts,
  name: CommandFormName,
  values: Readonly<Record<string, string | number | undefined>>,
): string {
  const form = target.commands?.forms?.[name];
  if (form === undefined) {
    throw new BuildingLoweringError(
      `The target ${target.id} has no command form "${name}", so a building cannot be lowered for it.`,
    );
  }
  let text = '';
  let last = 0;
  for (const match of form.matchAll(PLACEHOLDER)) {
    const [whole, required, optional] = match;
    const value = values[(required ?? optional) as string];
    if (value === undefined) {
      if (optional !== undefined) return `${text}${form.slice(last, match.index)}`.trimEnd();
      throw new BuildingLoweringError(`The command form "${name}" needs a value for ${whole}.`);
    }
    text += `${form.slice(last, match.index)}${String(value)}`;
    last = match.index + whole.length;
  }
  return `${text}${form.slice(last)}`;
}

/** A relative coordinate: `~` at the spot, `~5` or `~-5` away from it. */
const relative = (value: number): string => (value === 0 ? '~' : `~${value}`);

/** A column through a turn's map (adding 0 so that a product of minus nothing is plain 0). */
const turned = (map: HorizontalMap | undefined, x: number, z: number): [number, number] =>
  map === undefined ? [x, z] : [map.x[0] * x + map.x[1] * z + 0, map.z[0] * x + map.z[1] * z + 0];

/** Columns of blocks from one corner to the other, both in, as offsets from the spot. */
export interface BuildingColumns {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
}

const byColumns = (a: BuildingColumns, b: BuildingColumns): number =>
  a.x1 - b.x1 || a.x2 - b.x2 || a.z1 - b.z1 || a.z2 - b.z2;

const byRows = (a: BuildingColumns, b: BuildingColumns): number =>
  a.z1 - b.z1 || a.z2 - b.z2 || a.x1 - b.x1 || a.x2 - b.x2;

/**
 * The most blocks a side of one `forceload` area may have so that the area never covers more
 * chunks than the game takes in one command, wherever the spot lies in its chunk: a side of `n`
 * blocks touches at most `ceil((n - 1) / 16) + 1` chunks.
 *
 * @param maxChunks - `placeTemplate.maxChunksPerForceload`.
 */
export function forceloadSide(maxChunks: number): number {
  return (Math.max(1, Math.floor(Math.sqrt(maxChunks))) - 1) * 16 + 1;
}

/**
 * The areas a part keeps loaded: the columns under its own pieces and no others, joined into as
 * few areas as the side allows. A piece's columns run from its offset for at most a piece's size
 * (cut at the building's size); turned, they are the same columns through the turn's map.
 *
 * @param shape - The building.
 * @param part - The piece indexes of the part.
 * @param map - The turn's map, absent for the plain placement.
 * @param side - {@link forceloadSide}.
 * @returns The areas, sorted, as offsets from the spot.
 */
export function buildingForceloadAreas(
  shape: BuildingShape,
  part: readonly number[],
  map: HorizontalMap | undefined,
  side: number,
): BuildingColumns[] {
  const seen = new Set<string>();
  const tiles: BuildingColumns[] = [];
  const extent = (axis: 0 | 2, piece: BuildingPiece): [number, number] => {
    const from = piece.offset[axis] - shape.origin[axis];
    const room = shape.size[axis] - piece.offset[axis];
    return [from, from + Math.min(BUILDING_PIECE_SIZE, Math.max(1, room)) - 1];
  };
  for (const index of part) {
    const piece = shape.pieces[index] as BuildingPiece;
    const [fromX, toX] = extent(0, piece);
    const [fromZ, toZ] = extent(2, piece);
    const [ax, az] = turned(map, fromX, fromZ);
    const [bx, bz] = turned(map, toX, toZ);
    const [x1, x2, z1, z2] = [
      Math.min(ax, bx),
      Math.max(ax, bx),
      Math.min(az, bz),
      Math.max(az, bz),
    ];
    for (let x = x1; x <= x2; x += side) {
      for (let z = z1; z <= z2; z += side) {
        const tile = {
          x1: x,
          z1: z,
          x2: Math.min(x2, x + side - 1),
          z2: Math.min(z2, z + side - 1),
        };
        const key = `${tile.x1},${tile.z1},${tile.x2},${tile.z2}`;
        if (seen.has(key)) continue;
        seen.add(key);
        tiles.push(tile);
      }
    }
  }
  // Join neighbours along z, then along x, never past the side.
  const joined = (
    sorted: BuildingColumns[],
    touches: (last: BuildingColumns, next: BuildingColumns) => boolean,
    join: (last: BuildingColumns, next: BuildingColumns) => void,
  ): BuildingColumns[] => {
    const out: BuildingColumns[] = [];
    for (const next of sorted) {
      const last = out[out.length - 1];
      if (last !== undefined && touches(last, next)) join(last, next);
      else out.push({ ...next });
    }
    return out;
  };
  const alongZ = joined(
    tiles.sort(byColumns),
    (last, next) =>
      last.x1 === next.x1 &&
      last.x2 === next.x2 &&
      next.z1 === last.z2 + 1 &&
      next.z2 - last.z1 < side,
    (last, next) => {
      last.z2 = next.z2;
    },
  );
  return joined(
    alongZ.sort(byRows),
    (last, next) =>
      last.z1 === next.z1 &&
      last.z2 === next.z2 &&
      next.x1 === last.x2 + 1 &&
      next.x2 - last.x1 < side,
    (last, next) => {
      last.x2 = next.x2;
    },
  ).sort(byColumns);
}

/** The `place template` facts of a target, or an error that names what is missing. */
function placeFacts(target: TargetFacts): PlaceTemplateFacts {
  const facts = target.placeTemplate;
  if (facts === undefined) {
    throw new BuildingLoweringError(
      `The target ${target.id} has no place template facts (plugin API 1.45.0), so a building cannot be lowered for it.`,
    );
  }
  return facts;
}

/** One lowered function: its id and its lines. */
interface BuildingFunction {
  id: string;
  lines: string[];
}

/** The functions of one turn of a building with at least one piece. */
function turnFunctions(
  id: string,
  shape: BuildingShape,
  parts: readonly (readonly number[])[],
  target: TargetFacts,
  facts: PlaceTemplateFacts,
  turn: BuildingTurn,
): BuildingFunction[] {
  const map = turn.rotation === undefined ? undefined : facts.rotations[turn.rotation];
  const side = forceloadSide(facts.maxChunksPerForceload);
  const areas = parts.map((part) => buildingForceloadAreas(shape, part, map, side));
  const columns = (area: BuildingColumns) => ({
    x1: relative(area.x1),
    z1: relative(area.z1),
    x2: relative(area.x2),
    z2: relative(area.z2),
  });
  const spot = { x: '~', z: '~' };
  const places = (part: readonly number[]): string[] =>
    part.map((index) => {
      const piece = shape.pieces[index] as BuildingPiece;
      splitResourceLocation(piece.structure);
      const [x, z] = turned(
        map,
        piece.offset[0] - shape.origin[0],
        piece.offset[2] - shape.origin[2],
      );
      return fillForm(target, 'place_template', {
        template: piece.structure,
        x: relative(x),
        y: relative(piece.offset[1] - shape.origin[1]),
        z: relative(z),
        rotation: turn.rotation,
      });
    });
  const markers = (step: number): string =>
    `@e[type=${MARKER},tag=${buildingStepTag(id, turn, step)}]`;
  const schedule = (step: number): string =>
    `${fillForm(target, 'schedule_function', {
      function: buildingFunctionId(id, turn, step),
      ticks: 1,
    })} append`;
  const count = parts.length;
  const last = count + 1;
  const functions: BuildingFunction[] = [];

  // The entry and first part, run at the spot.
  const header =
    turn.rotation === undefined
      ? [`${HEADER}${JSON.stringify({ id, origin: shape.origin, parts: count, size: shape.size })}`]
      : [];
  functions.push({
    id: buildingFunctionId(id, turn, 1),
    lines: [
      ...header,
      `# Places the building ${id}${turn.words}, its origin block where this function is run.`,
      `# Part 1 of ${count}; the rest follow one a tick, and a last step tidies up.`,
      fillForm(target, 'forceload_add_chunk', spot),
      ...(areas[0] as BuildingColumns[]).map((area) =>
        fillForm(target, 'forceload_add', columns(area)),
      ),
      ...places(parts[0] as readonly number[]),
      fillForm(target, 'summon_with_data', {
        entity_type: MARKER,
        x: '~',
        y: '~',
        z: '~',
        entity_data: `{Tags:["${BUILDING_MARKER_TAG}","${buildingStepTag(id, turn, 2)}"]}`,
      }),
      schedule(2),
    ],
  });

  // Every later part and the last step, each command as and at the markers of its step.
  for (let step = 2; step <= last; step += 1) {
    const here = (command: string): string =>
      fillForm(target, 'as_at_run', { entities: markers(step), anchor: '@s', command });
    const lines = (areas[step - 2] as BuildingColumns[]).map((area) =>
      here(fillForm(target, 'forceload_remove', columns(area))),
    );
    if (step === last) {
      functions.push({
        id: buildingFunctionId(id, turn, step),
        lines: [
          `# The last step of the building ${id}${turn.words}: lets the chunks go and removes the marker.`,
          ...lines,
          here(fillForm(target, 'forceload_remove_chunk', spot)),
          fillForm(target, 'kill', { entities: markers(step) }),
        ],
      });
      break;
    }
    functions.push({
      id: buildingFunctionId(id, turn, step),
      lines: [
        `# Part ${step} of ${count} of the building ${id}${turn.words}, run at the marker that keeps its spot.`,
        ...lines,
        here(fillForm(target, 'forceload_add_chunk', spot)),
        ...(areas[step - 1] as BuildingColumns[]).map((area) =>
          here(fillForm(target, 'forceload_add', columns(area))),
        ),
        ...places(parts[step - 1] as readonly number[]).map(here),
        fillForm(target, 'tag_add', {
          entities: markers(step),
          tag: buildingStepTag(id, turn, step + 1),
        }),
        fillForm(target, 'tag_remove', {
          entities: markers(step + 1),
          tag: buildingStepTag(id, turn, step),
        }),
        schedule(step + 1),
      ],
    });
  }
  return functions;
}

/** Every function of a building, the plain turn first; none for a building without pieces. */
function buildingFunctions(element: Element, target: TargetFacts): BuildingFunction[] {
  const shape = readBuilding(element.data);
  if (shape.bad.length > 0) {
    throw new BuildingLoweringError(
      `The building ${element.id} cannot be lowered: ${shape.bad.join(', ')} could not be read.`,
    );
  }
  splitResourceLocation(element.id);
  if (shape.pieces.length === 0) return [];
  const facts = placeFacts(target);
  const parts = buildingParts(shape.entries, facts.entriesPerPart);
  return BUILDING_TURNS.flatMap((turn) =>
    turnFunctions(element.id, shape, parts, target, facts, turn),
  );
}

const functionPath = (target: TargetFacts, id: string): string => {
  const { namespace, path } = splitResourceLocation(id);
  return `data/${namespace}/${target.folders.data.function}/${path}.mcfunction`;
};

/**
 * Lowers a building to its functions (see the module's comment). A building without pieces lowers
 * to nothing. The same element and target always give the same files in the same order.
 *
 * @param element - The `msm:building` element (on the lowered copy, with `generated_entries`).
 * @param target - The target's facts.
 * @returns The function files, in the `datapack` layer.
 * @throws {@link BuildingLoweringError} If the data cannot be read, an id is unsafe, or the
 *   target has no `placeTemplate` facts or lacks a command form.
 */
export function lowerBuilding(element: Element, target: TargetFacts): OutputFile[] {
  return buildingFunctions(element, target).map((entry) => ({
    path: functionPath(target, entry.id),
    contents: new TextEncoder().encode(`${entry.lines.join('\n')}\n`),
    layer: 'datapack',
    language: 'mcfunction',
  }));
}

/**
 * The ids a building's lowering makes, for a host's function checker and registry view: its
 * functions (category `function`) and its markers' tags (category `tag`, plain names). Sorted.
 * Nothing for a building that cannot be lowered.
 *
 * @param element - The building; give the lowered copy, or pass `entries`.
 * @param target - The target's facts.
 * @param entries - The template entries of each piece, when the element is the saved one (the
 *   count of each piece's `blocks`); without them and without `generated_entries` every piece is a
 *   part of its own, which may not be what the lowered copy does.
 */
export function buildingGeneratedIds(
  element: Element,
  target: TargetFacts,
  entries?: readonly number[],
): { function: string[]; tag: string[] } {
  const shape = readBuilding(element.data);
  const facts = target.placeTemplate;
  if (shape.bad.length > 0 || shape.pieces.length === 0 || facts === undefined) {
    return { function: [], tag: [] };
  }
  const counted = entries?.length === shape.pieces.length ? entries : shape.entries;
  const last = buildingParts(counted, facts.entriesPerPart).length + 1;
  const functions: string[] = [];
  const tags: string[] = [BUILDING_MARKER_TAG];
  try {
    for (const turn of BUILDING_TURNS) {
      for (let part = 1; part <= last; part += 1) {
        functions.push(buildingFunctionId(element.id, turn, part));
        if (part > 1) tags.push(buildingStepTag(element.id, turn, part));
      }
    }
  } catch {
    return { function: [], tag: [] };
  }
  return { function: functions.sort(), tag: tags.sort() };
}

/** A building as the lowered functions describe it. */
export interface LoweredBuilding {
  /** The building's element id. */
  id: string;
  size: BuildingVec3;
  origin: BuildingVec3;
  pieces: BuildingPiece[];
}

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Reads the buildings back out of lowered files: an exporter sees only the files, so the plain
 * entry function opens with a comment that names the building, and the pieces and their places
 * are read from its `place template` lines and its parts'.
 *
 * @param files - Lowered output files.
 * @param target - The target the files were lowered for.
 * @returns The buildings, sorted by id.
 */
export function loweredBuildings(
  files: readonly OutputFile[],
  target: TargetFacts,
): LoweredBuilding[] {
  const texts = new Map<string, string>();
  for (const file of files) {
    if (file.layer !== 'datapack' || file.language !== 'mcfunction') continue;
    if (!(file.contents instanceof Uint8Array)) continue;
    texts.set(file.path, new TextDecoder().decode(file.contents));
  }
  // The place line with each value as a group, whatever the target's form is.
  const mark = (index: number): string => `\u00a7${index}\u00a7`;
  const place = new RegExp(
    `${escapeRegExp(
      fillForm(target, 'place_template', { template: mark(0), x: mark(1), y: mark(2), z: mark(3) }),
    )
      .replace(mark(0), '(\\S+)')
      .replace(/\u00a7[123]\u00a7/g, '~(-?\\d*)')}$`,
  );
  const buildings: LoweredBuilding[] = [];
  for (const text of texts.values()) {
    const first = text.slice(0, text.indexOf('\n'));
    if (!first.startsWith(HEADER)) continue;
    let head: unknown;
    try {
      head = JSON.parse(first.slice(HEADER.length));
    } catch {
      continue;
    }
    if (!isRecord(head) || typeof head.id !== 'string') continue;
    const size = vec3(head.size);
    const origin = vec3(head.origin);
    if (size === undefined || origin === undefined || !Number.isInteger(head.parts)) continue;
    const pieces: BuildingPiece[] = [];
    for (let part = 1; part <= (head.parts as number); part += 1) {
      let lines: string | undefined;
      try {
        lines = texts.get(functionPath(target, buildingFunctionId(head.id, 0, part)));
      } catch {
        // Not an id a building has: some other function that opens like one.
      }
      // A part that is not among the files ends the building, whatever the comment says.
      if (lines === undefined) break;
      for (const line of lines.split('\n')) {
        const match = place.exec(line);
        if (match === null) continue;
        pieces.push({
          structure: match[1] as string,
          offset: [
            Number(match[2] ?? 0) + origin[0],
            Number(match[3] ?? 0) + origin[1],
            Number(match[4] ?? 0) + origin[2],
          ],
        });
      }
    }
    // A building always places a piece: a function without one only opens like a building's.
    if (pieces.length === 0) continue;
    buildings.push({ id: head.id, size, origin, pieces });
  }
  return buildings.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
