/**
 * Moving a mod between this older target and the current ones (ADR 0158 D7, A5, A6; B1381), over
 * the format converters of `./formats/` (B1377). Element data stays in the current formats on
 * every target, plugins being free of versions; the converters change the lowered files at
 * lowering time (`convertLowered`). So:
 *
 * - **A move down** (`migrateFrom`, from a current target to this one) changes no element: it
 *   reads each vanilla element as the file it lowers to and lists, in plain words, everything
 *   that cannot come to 1.21.11: a folder 1.21.11 does not read, a part the conversion leaves out
 *   (a warning) and a file it cannot hold (an error). Moving back up therefore puts back
 *   everything, with nothing to restore.
 * - **A move up** (`migrateTo`, from this target to a current one, before that target's own
 *   `migrateFrom`) writes in the current formats each vanilla element that holds 1.21.11's
 *   formats (content written against 1.21.11's schema, or brought in from a 1.21.11 pack), through
 *   the up converters; an element already in the current formats comes back unchanged. Each
 *   change records the fields it set and dropped, so a move back down puts them back.
 *
 * Pure: the project is never changed; the host applies the report as one undo step.
 */

import type {
  Element,
  Json,
  MigrationChange,
  MigrationDetail,
  MigrationReport,
  OutputFile,
  Problem,
  Project,
  Target,
} from '@msm/plugin-api';
import { convertLowered, convertRaised, FORMAT_PROBLEM_CODES } from './formats/index';
import { identity } from './identity';

const NAMESPACE = 'minecraft:';

/**
 * Data pack folders this version's game does not read, as `folders.dataSince` keys name them,
 * beyond the newer target's own `dataSince` keys (which a move down reads from that target):
 * `dispense_behavior`, which only the newest current version reads.
 */
const LACKED_BEYOND_NEWER: readonly string[] = ['dispense_behavior'];

/** What a sentence calls the things of each folder 1.21.11 lacks. */
const FOLDER_WORDS: Readonly<Record<string, string>> = Object.freeze({
  villager_trade: 'A villager trade made as data',
  trade_set: 'A set of villager trades made as data',
  cat_sound_variant: 'A cat sound variant',
  pig_sound_variant: 'A pig sound variant',
  cow_sound_variant: 'A cow sound variant',
  chicken_sound_variant: 'A chicken sound variant',
  world_clock: 'A world clock',
  decorated_pot_pattern: 'A decorated pot pattern made as data',
  block_transformer: 'A block transformer',
  sulfur_cube_archetype: 'A sulfur cube archetype',
  context_int_provider: 'A shared whole-number provider',
  context_float_provider: 'A shared number provider',
  'worldgen/block_state_provider': 'A shared block chooser',
  'worldgen/material_condition': 'A shared surface rule condition',
  'worldgen/material_rule': 'A shared surface rule',
  dispense_behavior: 'A dispenser behaviour',
});

/** The sentence of something that cannot come, as the conversion words a refused file. */
const cannotCome = (what: string): string =>
  `${what} is not on this older version of Minecraft (${identity.mcVersion}), so this part cannot come and is left out of the mod.`;

/** The data folder a vanilla kind writes to (`minecraft:loot_table` → `loot_table`), if one. */
function dataFolderOf(kind: string): string | undefined {
  if (!kind.startsWith(NAMESPACE)) return undefined;
  const path = kind.slice(NAMESPACE.length);
  const top = path.split('/')[0] as string;
  if (top === 'tags' || top === 'tag' || top === 'function' || top === 'structure') {
    return undefined;
  }
  return Object.values(identity.folders.data).includes(top) ? path : undefined;
}

/**
 * The file `element` lowers to on this target, as the converters read it: a vanilla data
 * element at its folder as 1.21.11 names it (`folders.dataRenamed`), an item model definition
 * under `assets/<ns>/items/`; anything else has no converter and gives `undefined`.
 */
export function loweredFileOf(element: Element): OutputFile | undefined {
  const colon = element.id.indexOf(':');
  if (colon < 0) return undefined;
  const namespace = element.id.slice(0, colon);
  const name = element.id.slice(colon + 1);
  if (element.kind === `${NAMESPACE}item_definition`) {
    return {
      path: `assets/${namespace}/items/${name}.json`,
      contents: element.data,
      layer: 'resourcepack',
    };
  }
  const folder = dataFolderOf(element.kind);
  if (folder === undefined) return undefined;
  const renamed = identity.folders.dataRenamed?.[folder] ?? folder;
  return {
    path: `data/${namespace}/${renamed}/${name}.json`,
    contents: element.data,
    layer: 'datapack',
  };
}

/** Every element of a project, in order. */
function elementsOf(project: Project): Element[] {
  return project.namespaces.flatMap((namespace) => namespace.elements);
}

/**
 * Works out a move down to this target from `newer` (ADR 0158 A6): no element changes, and
 * every thing that cannot come is a problem on its element, in plain words. A project already on
 * this target needs nothing.
 *
 * @param newer - The current target the project was written for.
 * @param project - The project; read only.
 * @returns No changes, and the problems of everything that cannot come.
 */
export function migrateFrom(newer: Target, project: Project): MigrationReport {
  if (newer.id === identity.id) return { changes: [], problems: [] };
  const lacked = new Set([...Object.keys(newer.folders.dataSince ?? {}), ...LACKED_BEYOND_NEWER]);
  for (const key of Object.keys(identity.folders.dataSince ?? {})) lacked.delete(key);
  const problems: Problem[] = [];
  for (const element of elementsOf(project)) {
    const folder = element.kind.startsWith(NAMESPACE)
      ? element.kind.slice(NAMESPACE.length)
      : undefined;
    if (folder !== undefined && lacked.has(folder)) {
      problems.push({
        severity: 'error',
        code: FORMAT_PROBLEM_CODES.refused,
        message: cannotCome(FOLDER_WORDS[folder] ?? `A ${folder.replace(/_/g, ' ')}`),
        elementId: element.id,
      });
      continue;
    }
    const file = loweredFileOf(element);
    if (file === undefined) continue;
    for (const problem of convertLowered([file]).problems) {
      const { file: _file, ...rest } = problem;
      problems.push({ ...rest, elementId: element.id });
    }
  }
  return { changes: [], problems };
}

/** Whether two JSON values are equal (object key order ignored). */
function equal(a: Json | undefined, b: Json | undefined): boolean {
  if (a === b) return true;
  if (a === undefined || b === undefined || a === null || b === null) return false;
  if (Array.isArray(a)) {
    return Array.isArray(b) && a.length === b.length && a.every((x, i) => equal(x, b[i]));
  }
  if (typeof a === 'object' && typeof b === 'object' && !Array.isArray(b)) {
    const keys = Object.keys(a);
    return (
      keys.length === Object.keys(b).length &&
      keys.every((key) => Object.hasOwn(b, key) && equal(a[key], b[key]))
    );
  }
  return false;
}

/** RFC 6901: one key as a pointer segment. */
const segment = (key: string): string => key.replace(/~/g, '~0').replace(/\//g, '~1');

/**
 * The top-level fields `after` set and dropped against `before`, as a move's details: a field
 * that changed or is new is `set`, a field that went is a `drop`, so a move back puts each back.
 * Data that is not an object gives no details.
 */
function detailsOf(before: Json, after: Json, changeId: string): MigrationDetail[] {
  if (!isObject(before) || !isObject(after)) return [];
  const details: MigrationDetail[] = [];
  for (const [key, value] of Object.entries(after)) {
    const old = Object.hasOwn(before, key) ? before[key] : undefined;
    if (old !== undefined && equal(old, value)) continue;
    details.push({
      op: 'set',
      path: `/${segment(key)}`,
      ...(old === undefined ? {} : { before: structuredClone(old) }),
      after: structuredClone(value),
      changeId,
    });
  }
  for (const [key, value] of Object.entries(before)) {
    if (Object.hasOwn(after, key)) continue;
    details.push({
      op: 'drop',
      path: `/${segment(key)}`,
      before: structuredClone(value),
      changeId,
    });
  }
  return details;
}

function isObject(value: Json | undefined): value is { [key: string]: Json } {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * The change id a move up's format step answers: the kind whose format it wrote anew, by its
 * current name (`older-target:formats/loot_table`, `older-target:formats/worldgen/feature`).
 */
export function formatChangeId(element: Element): string {
  return `older-target:formats/${element.kind.startsWith(NAMESPACE) ? element.kind.slice(NAMESPACE.length) : element.kind}`;
}

/**
 * Works out a move up from this target to `next` (ADR 0158 A6), run by the host before `next`'s
 * own `migrateFrom`: every vanilla element that holds 1.21.11's formats is written in the current
 * formats, with the fields set and dropped as details; an element already in the current formats
 * is left as it is.
 *
 * @param next - The newer target the project moves to.
 * @param project - The project; read only.
 * @returns One update per element written anew.
 */
export function migrateTo(next: Target, project: Project): MigrationReport {
  if (next.id === identity.id) return { changes: [], problems: [] };
  const changes: MigrationChange[] = [];
  for (const element of elementsOf(project)) {
    const file = loweredFileOf(element);
    if (file === undefined) continue;
    const [raised] = convertRaised([file]);
    if (raised === undefined || raised === file || equal(raised.contents as Json, element.data)) {
      continue;
    }
    const data = structuredClone(raised.contents as Json);
    changes.push({
      elementId: element.id,
      kind: 'update',
      description: `Wrote this in the format of Minecraft ${next.mcVersion}, which reads it differently from ${identity.mcVersion}.`,
      data,
      details: detailsOf(element.data, data, formatChangeId(element)),
    });
  }
  return { changes, problems: [] };
}
