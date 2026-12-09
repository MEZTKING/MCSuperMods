/**
 * Block states between the editions for single structures (ADR 0146 D7 as amended by A8): Java
 * states in `BuildingFacts`' form (`minecraft:oak_stairs[facing=east]`, properties sorted, every
 * property at its default left out) to Bedrock states with typed values and back, over the
 * target's measured tables (`BedrockBlockTables` of the plugin API, passed in).
 *
 * - **Java to Bedrock** is the measured table; a state it lacks takes its block's default state,
 *   and a block it lacks is left out. Both are named.
 * - **Bedrock to Java** is the second measured table, not the first turned round. Where the
 *   tables' block-entity kinds list a Bedrock block, its block entity chooses the Java block
 *   (a banner's and a bed's colour, the plant in a pot); a chest's half comes from the place of
 *   its other half. A Bedrock state the table lacks falls to its block's default state, then to
 *   the Bedrock name itself, which Copy a building's own rule (ADR 0145 D7) replaces by colour
 *   and names in the review step.
 * - **Writing** puts the colour, the pot's plant and a chest's other half into Bedrock's block
 *   entity, or the build arrives with white banners, red beds and empty pots.
 *
 * Block entities' other contents (a chest's items, a sign's text) and entities do not cross
 * between the editions here; they are counted and named.
 *
 * @packageDocumentation
 */

import type { Mcstructure, McstructureBlock } from './mcstructure';
import { type BedrockNbt, type BedrockNbtCompound, bedrockNbt } from './nbt';

/** A Bedrock state of the tables: the plugin API's `BedrockBlockState`. */
export interface BedrockTableState {
  name: string;
  states: readonly (readonly [
    key: string,
    type: 'byte' | 'int' | 'string',
    value: number | string,
  ])[];
  layer2?: { name: string; states: BedrockTableState['states'] };
}

/** One block-entity kind of the tables: the plugin API's `BedrockBlockEntityKind`. */
export interface BedrockTableBlockEntityKind {
  id: string;
  blocks: readonly string[];
  fields: readonly string[];
  java: Readonly<Record<string, string>>;
}

/** The measured tables: the plugin API's `BedrockBlockTables`. */
export interface BedrockStateTables {
  toBedrock: Readonly<Record<string, BedrockTableState>>;
  toJava: Readonly<Record<string, string>>;
  blockEntityKinds: readonly BedrockTableBlockEntityKind[];
}

/** Each block's default state with every property (`DefaultStates` of `world/`). */
export interface BedrockDefaultStates {
  get(block: string): string | undefined;
}

/** How a state was found. */
export type BedrockStateVia =
  /** The measured table, as it is. */
  | 'table'
  /** The table, with the block chosen by the block entity. */
  | 'block-entity'
  /** The state was not in the table: its block's default state. */
  | 'default'
  /** The block is not in the table at all. */
  | 'unknown';

/** A Bedrock state's key in the tables: `name[key=value,...]`, then `+` and the second layer's. */
export function bedrockTableKey(
  block: Pick<BedrockTableState, 'name' | 'states'>,
  layer2?: Pick<BedrockTableState, 'name' | 'states'> | null,
): string {
  const one = (entry: Pick<BedrockTableState, 'name' | 'states'>): string =>
    entry.states.length === 0
      ? entry.name
      : `${entry.name}[${entry.states.map(([key, , value]) => `${key}=${value}`).join(',')}]`;
  return layer2 === undefined || layer2 === null ? one(block) : `${one(block)}+${one(layer2)}`;
}

/** The block of a state string. */
function blockOf(state: string): string {
  const bracket = state.indexOf('[');
  return bracket === -1 ? state : state.slice(0, bracket);
}

/** The properties of a state string, in its order. */
function propertiesOf(state: string): [string, string][] {
  const bracket = state.indexOf('[');
  if (bracket === -1 || !state.endsWith(']')) return [];
  return state
    .slice(bracket + 1, -1)
    .split(',')
    .filter((part) => part.length > 0)
    .map((part) => {
      const equals = part.indexOf('=');
      return [part.slice(0, equals), part.slice(equals + 1)];
    });
}

function stateString(block: string, properties: Iterable<[string, string]>): string {
  const sorted = [...properties].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return sorted.length === 0
    ? block
    : `${block}[${sorted.map(([key, value]) => `${key}=${value}`).join(',')}]`;
}

/** A state with every property, from the facts' form and the block's default. */
export function fullJavaState(state: string, defaults: BedrockDefaultStates): string {
  const block = blockOf(state);
  const properties = new Map(propertiesOf(defaults.get(block) ?? block));
  for (const [key, value] of propertiesOf(state)) properties.set(key, value);
  return stateString(block, properties);
}

/** A state in the facts' form: every property at the block's default left out. */
export function shortJavaState(state: string, defaults: BedrockDefaultStates): string {
  const block = blockOf(state);
  const usual = new Map(propertiesOf(defaults.get(block) ?? block));
  return stateString(
    block,
    propertiesOf(state).filter(([key, value]) => usual.get(key) !== value),
  );
}

/** A dotted field of a compound as text, `''` when absent. */
function fieldText(compound: BedrockNbtCompound | undefined, path: string): string {
  let tag: BedrockNbt | undefined = compound;
  for (const part of path.split('.')) {
    if (tag?.t !== 10) return '';
    tag = tag.v[part];
  }
  if (tag === undefined) return '';
  if (tag.t === 8) return tag.v;
  if (tag.t === 1 || tag.t === 2 || tag.t === 3 || tag.t === 4) return String(tag.v);
  return '';
}

/** What the tables know beyond their rows, made once a tables object. */
interface Index {
  /** The Bedrock block names a kind decides, to the kind. */
  kinds: Map<string, BedrockTableBlockEntityKind>;
  /** A Java block a kind gives, to the kind and the key's field values. */
  writes: Map<string, { kind: BedrockTableBlockEntityKind; values: string[] }>;
  /** A Bedrock block name to the Java block its rows come back as most often. */
  javaBlocks: Map<string, string>;
}

const indexes = new WeakMap<BedrockStateTables, Index>();

function indexOf(tables: BedrockStateTables): Index {
  const known = indexes.get(tables);
  if (known !== undefined) return known;
  const kinds = new Map<string, BedrockTableBlockEntityKind>();
  const writes = new Map<string, { kind: BedrockTableBlockEntityKind; values: string[] }>();
  for (const kind of tables.blockEntityKinds) {
    for (const block of kind.blocks) kinds.set(block, kind);
    for (const [key, java] of Object.entries(kind.java)) {
      const bar = key.indexOf('|');
      const values = key.slice(bar + 1).split(':');
      // A key's fields are joined by ":", but a namespaced value holds one too.
      const joined = kind.fields.length === 1 ? [key.slice(bar + 1)] : values;
      if (!writes.has(java)) writes.set(java, { kind, values: joined });
    }
  }
  const counts = new Map<string, Map<string, number>>();
  for (const [key, java] of Object.entries(tables.toJava)) {
    const bedrock = blockOf(key.split('+')[0] as string);
    const javaBlock = blockOf(java);
    const byJava = counts.get(bedrock) ?? new Map<string, number>();
    counts.set(bedrock, byJava);
    byJava.set(javaBlock, (byJava.get(javaBlock) ?? 0) + 1);
  }
  const javaBlocks = new Map<string, string>();
  for (const [bedrock, byJava] of counts) {
    let best = '';
    let most = -1;
    for (const [java, count] of byJava) {
      if (count > most) {
        best = java;
        most = count;
      }
    }
    javaBlocks.set(bedrock, best);
  }
  const made: Index = { kinds, writes, javaBlocks };
  indexes.set(tables, made);
  return made;
}

/** What {@link bedrockToJava} found. */
export interface BedrockToJava {
  /** The Java state in the facts' form. */
  state: string;
  via: BedrockStateVia;
}

/**
 * The Java state of a Bedrock block.
 *
 * @param block - The Bedrock block (the first layer).
 * @param layer2 - The block in the second layer at the same place, or `null`.
 * @param blockEntity - The block entity at the place, if any.
 * @param tables - The target's measured tables.
 */
export function bedrockToJava(
  block: Pick<BedrockTableState, 'name' | 'states'>,
  layer2: Pick<BedrockTableState, 'name' | 'states'> | null,
  blockEntity: BedrockNbtCompound | undefined,
  tables: BedrockStateTables,
): BedrockToJava {
  const index = indexOf(tables);
  const found =
    (layer2 === null ? undefined : tables.toJava[bedrockTableKey(block, layer2)]) ??
    tables.toJava[bedrockTableKey(block)];
  if (found === undefined) {
    const java = index.javaBlocks.get(block.name);
    return java === undefined
      ? { state: block.name, via: 'unknown' }
      : { state: java, via: 'default' };
  }
  const kind = index.kinds.get(block.name);
  if (kind === undefined) return { state: found, via: 'table' };
  const values = kind.fields.map((field) => fieldText(blockEntity, field)).join(':');
  const chosen = kind.java[`${block.name}|${values}`] ?? kind.java[`*|${values}`];
  if (chosen === undefined) return { state: found, via: 'table' };
  return { state: stateString(chosen, propertiesOf(found)), via: 'block-entity' };
}

/** What {@link javaToBedrock} found. */
export interface JavaToBedrock {
  block: BedrockTableState;
  via: 'table' | 'default';
}

/**
 * The Bedrock state of a Java state in the facts' form: the table's row, else the row of the
 * block's default state, else `null` (a block the table lacks).
 */
export function javaToBedrock(state: string, tables: BedrockStateTables): JavaToBedrock | null {
  const row = tables.toBedrock[state];
  if (row !== undefined) return { block: row, via: 'table' };
  const usual = tables.toBedrock[blockOf(state)];
  return usual === undefined ? null : { block: usual, via: 'default' };
}

/**
 * The stored types of the fields a writer gives a block-entity kind, by field name; text for
 * any other (verify at implementation: from public documentation, not yet loaded by the game).
 */
const FIELD_TYPES: Readonly<Record<string, 'byte' | 'int'>> = { Base: 'int', color: 'byte' };

/**
 * The fields of Bedrock's block entity that carry what a Java block's name says: a banner's and
 * a bed's colour, the plant in a pot. `undefined` when no kind gives the Java block.
 *
 * @param javaBlock - The Java block (`minecraft:red_banner`).
 * @param tables - The target's measured tables.
 * @param paletteVersion - The `version` of a pot's plant block.
 */
export function bedrockBlockEntityFor(
  javaBlock: string,
  tables: BedrockStateTables,
  paletteVersion: number,
): BedrockNbtCompound | undefined {
  const write = indexOf(tables).writes.get(javaBlock);
  if (write === undefined) return undefined;
  const n = bedrockNbt;
  const members: Record<string, BedrockNbt> = { id: n.string(write.kind.id) };
  write.kind.fields.forEach((field, i) => {
    const value = write.values[i] ?? '';
    const [outer, inner] = field.split('.') as [string, string?];
    if (inner !== undefined) {
      // A block inside the block entity (a pot's plant): its name, its states and a version.
      if (value === '') return;
      const plant = Object.entries(tables.toBedrock).find(
        ([java, row]) => !java.includes('[') && row.name === value,
      )?.[1];
      const states: Record<string, BedrockNbt> = {};
      for (const [key, type, stateValue] of plant?.states ?? []) {
        states[key] =
          type === 'byte'
            ? n.byte(Number(stateValue))
            : type === 'int'
              ? n.int(Number(stateValue))
              : n.string(String(stateValue));
      }
      members[outer] = n.compound({
        [inner]: n.string(value),
        states: n.compound(states),
        version: n.int(paletteVersion),
      });
      return;
    }
    const type = FIELD_TYPES[outer];
    members[outer] =
      type === 'byte'
        ? n.byte(Number(value))
        : type === 'int'
          ? n.int(Number(value))
          : n.string(value);
  });
  return n.compound(members);
}

// ---------------------------------------------------------------------------------------------
// Whole structures
// ---------------------------------------------------------------------------------------------

/**
 * A box of Java blocks: Copy a building's `CopiedBlocks` (and `world/`'s `WorldBox`), whose
 * palette holds states with every property.
 */
export interface McstructureJavaBlocks {
  size: [number, number, number];
  palette: string[];
  /** Four ints a block: x, y, z, palette index; air left out. */
  blocks: Int32Array;
  blockEntities: { pos: [number, number, number]; nbt: Uint8Array }[];
  entities: { pos: [number, number, number]; nbt: Uint8Array }[];
  name?: string;
}

/** A change a conversion made, for the review step: one line for each kind of change. */
export interface McstructureChange {
  /** What the source had: a state, or a kind of thing. */
  from: string;
  /** What is used instead, `''` when it is left out. */
  to: string;
  count: number;
  why:
    | 'default-state'
    | 'unknown-block'
    | 'comes-back-as'
    | 'block-entity-contents'
    | 'entity-left-out';
}

class Changes {
  private readonly lines = new Map<string, McstructureChange>();
  add(from: string, to: string, why: McstructureChange['why'], count = 1): void {
    const key = `${why}|${from}|${to}`;
    const line = this.lines.get(key);
    if (line === undefined) this.lines.set(key, { from, to, count, why });
    else line.count += count;
  }
  list(): McstructureChange[] {
    return [...this.lines.values()].sort((a, b) => b.count - a.count || (a.from < b.from ? -1 : 1));
  }
}

const TURNS = ['north', 'east', 'south', 'west'] as const;
const STEPS: Readonly<Record<string, [number, number]>> = {
  north: [0, -1],
  east: [1, 0],
  south: [0, 1],
  west: [-1, 0],
};

/**
 * Where a double chest's other half is: Java's `type=left` half has it a quarter turn
 * clockwise of its facing, `type=right` a quarter turn the other way.
 */
function otherHalf(facing: string, type: string): [number, number] | undefined {
  const turn = TURNS.indexOf(facing as (typeof TURNS)[number]);
  if (turn < 0 || (type !== 'left' && type !== 'right')) return undefined;
  return STEPS[TURNS[(turn + (type === 'left' ? 1 : 3)) % 4] as string];
}

/**
 * Bedrock's `pairlead` for each half, as the pinned converter's way back reads it (the measured
 * list of block-entity states: 0 the left half, 1 the right).
 */
const PAIR_LEAD = { left: 0, right: 1 } as const;

/** The members of a block entity that only place it or carry what this module reads. */
const PLACE_MEMBERS = new Set(['id', 'x', 'y', 'z', 'isMovable', 'pairx', 'pairz', 'pairlead']);

/** Options of {@link mcstructureToJava}. */
export interface McstructureToJavaOptions {
  tables: BedrockStateTables;
  defaults: BedrockDefaultStates;
  /**
   * A state the table lacks keeps its Bedrock states on the Java block instead of taking the
   * block's default, for a caller whose own check drops what the block lacks and names it
   * (Copy a building's review step, ADR 0145 A4).
   */
  keepUnknownStates?: boolean;
}

/** What {@link mcstructureToJava} gives. */
export interface McstructureToJavaResult {
  blocks: McstructureJavaBlocks;
  /** Every replacement and everything left out, one line a kind. */
  changes: McstructureChange[];
}

/**
 * A structure's blocks as Java blocks. Air and positions with nothing are left out; a chest's
 * half follows the place of its other half; block entities' contents and entities are named
 * and left out.
 */
export function mcstructureToJava(
  structure: Mcstructure,
  options: McstructureToJavaOptions,
): McstructureToJavaResult {
  const { tables, defaults } = options;
  const changes = new Changes();
  const [sx, sy, sz] = structure.size;
  const air = tables.toBedrock['minecraft:air']?.name;
  const palette: string[] = [];
  const paletteIndex = new Map<string, number>();
  const plain = new Map<string, BedrockToJava>();
  const out: number[] = [];
  for (let y = 0; y < sy; y += 1) {
    for (let z = 0; z < sz; z += 1) {
      for (let x = 0; x < sx; x += 1) {
        const at = (x * sy + y) * sz + z;
        const first = structure.layers[0][at] as number;
        if (first < 0) continue;
        const block = structure.palette[first] as McstructureBlock;
        if (block.name === air) continue;
        const second = structure.layers[1][at] as number;
        const layer2 =
          second < 0 || structure.palette[second]?.name === air
            ? null
            : (structure.palette[second] as McstructureBlock);
        const blockEntity = structure.blockEntities.get(at);
        let found: BedrockToJava;
        if (blockEntity === undefined) {
          const key = `${first}|${second}`;
          found = plain.get(key) ?? bedrockToJava(block, layer2, undefined, tables);
          plain.set(key, found);
        } else {
          found = bedrockToJava(block, layer2, blockEntity, tables);
        }
        if (found.via === 'default' || found.via === 'unknown') {
          changes.add(
            bedrockTableKey(block, layer2),
            found.state,
            found.via === 'default' ? 'default-state' : 'unknown-block',
          );
        }
        let state = fullJavaState(found.state, defaults);
        if (found.via === 'default' && options.keepUnknownStates === true) {
          state = stateString(
            found.state,
            block.states.map(([key, , value]) => [key, String(value)] as [string, string]),
          );
        }
        if (blockEntity !== undefined) {
          const properties = new Map(propertiesOf(state));
          const type = properties.get('type');
          const facing = properties.get('facing');
          const pairX = blockEntity.v.pairx;
          const pairZ = blockEntity.v.pairz;
          if (
            (type === 'single' || type === 'left' || type === 'right') &&
            facing !== undefined &&
            pairX?.t === 3 &&
            pairZ?.t === 3
          ) {
            const ownX = blockEntity.v.x?.t === 3 ? blockEntity.v.x.v : structure.origin[0] + x;
            const ownZ = blockEntity.v.z?.t === 3 ? blockEntity.v.z.v : structure.origin[2] + z;
            const dx = pairX.v - ownX;
            const dz = pairZ.v - ownZ;
            const left = otherHalf(facing, 'left') as [number, number];
            const right = otherHalf(facing, 'right') as [number, number];
            const half =
              dx === left[0] && dz === left[1]
                ? 'left'
                : dx === right[0] && dz === right[1]
                  ? 'right'
                  : undefined;
            if (half !== undefined) {
              properties.set('type', half);
              state = stateString(blockOf(state), properties);
            }
          }
          const extra = Object.keys(blockEntity.v).filter(
            (member) =>
              !PLACE_MEMBERS.has(member) &&
              !(indexOf(tables).kinds.get(block.name)?.fields ?? []).some(
                (field) => field.split('.')[0] === member,
              ),
          );
          if (extra.length > 0) {
            changes.add(`${blockOf(state)}'s contents`, '', 'block-entity-contents');
          }
        }
        let paletteAt = paletteIndex.get(state);
        if (paletteAt === undefined) {
          paletteAt = palette.length;
          palette.push(state);
          paletteIndex.set(state, paletteAt);
        }
        out.push(x, y, z, paletteAt);
      }
    }
  }
  for (const entity of structure.entities) {
    const identifier = entity.v.identifier;
    changes.add(identifier?.t === 8 ? identifier.v : 'an entity', '', 'entity-left-out');
  }
  return {
    blocks: {
      size: [sx, sy, sz],
      palette,
      blocks: Int32Array.from(out),
      blockEntities: [],
      entities: [],
    },
    changes: changes.list(),
  };
}

/** Options of {@link javaToMcstructure}. */
export interface JavaToMcstructureOptions {
  tables: BedrockStateTables;
  defaults: BedrockDefaultStates;
  /** The paired Bedrock version's palette `version` (`BedrockFacts.paletteVersion`). */
  paletteVersion: number;
}

/** What {@link javaToMcstructure} gives. */
export interface JavaToMcstructureResult {
  structure: Mcstructure;
  /** Every replacement, what will come back otherwise, and everything left out. */
  changes: McstructureChange[];
}

/**
 * Java blocks as a structure: every position of the box filled (air where the box has no
 * block), the second layer where the table gives one, and the block entities that carry a
 * banner's or bed's colour, a pot's plant and a chest's other half. Names each state the table
 * lacks, each block left out, each state that would come back as another, the block entities'
 * contents and the entities.
 */
export function javaToMcstructure(
  blocks: McstructureJavaBlocks,
  options: JavaToMcstructureOptions,
): JavaToMcstructureResult {
  const { tables, defaults, paletteVersion } = options;
  const changes = new Changes();
  const [sx, sy, sz] = blocks.size;
  const count = sx * sy * sz;
  const palette: McstructureBlock[] = [];
  const paletteIndex = new Map<string, number>();
  const add = (block: Pick<BedrockTableState, 'name' | 'states'>): number => {
    const key = bedrockTableKey(block);
    let at = paletteIndex.get(key);
    if (at === undefined) {
      at = palette.length;
      palette.push({
        name: block.name,
        states: block.states.map(([key, type, value]) => [key, type, value] as const),
        version: paletteVersion,
      });
      paletteIndex.set(key, at);
    }
    return at;
  };
  const airRow = tables.toBedrock['minecraft:air'];
  const air = add(airRow ?? { name: 'minecraft:air', states: [] });
  const layers: [Int32Array, Int32Array] = [
    new Int32Array(count).fill(air),
    new Int32Array(count).fill(-1),
  ];
  const blockEntities = new Map<number, BedrockNbtCompound>();

  // Each palette state once: its rows, its block entity and what it comes back as.
  const rows = blocks.palette.map((full) => {
    const short = shortJavaState(full, defaults);
    const found = javaToBedrock(short, tables);
    if (found === null) return null;
    const first = add(found.block);
    const second = found.block.layer2 === undefined ? -1 : add(found.block.layer2);
    const blockEntity = bedrockBlockEntityFor(blockOf(short), tables, paletteVersion);
    const back = bedrockToJava(found.block, found.block.layer2 ?? null, blockEntity, tables);
    return { short, found, first, second, blockEntity, back: back.state };
  });

  const n = bedrockNbt;
  for (let i = 0; i < blocks.blocks.length; i += 4) {
    const x = blocks.blocks[i] as number;
    const y = blocks.blocks[i + 1] as number;
    const z = blocks.blocks[i + 2] as number;
    const full = blocks.palette[blocks.blocks[i + 3] as number] as string;
    const row = rows[blocks.blocks[i + 3] as number];
    if (row === null || row === undefined) {
      changes.add(blockOf(full), '', 'unknown-block');
      continue;
    }
    if (row.found.via === 'default') {
      changes.add(row.short, bedrockTableKey(row.found.block), 'default-state');
    }
    const at = (x * sy + y) * sz + z;
    layers[0][at] = row.first;
    layers[1][at] = row.second;
    const properties = new Map(propertiesOf(full));
    const pair = otherHalf(properties.get('facing') ?? '', properties.get('type') ?? '');
    let blockEntity = row.blockEntity;
    if (pair !== undefined) {
      blockEntity = n.compound({
        id: n.string('Chest'),
        pairlead: n.byte(PAIR_LEAD[properties.get('type') as 'left' | 'right']),
        pairx: n.int(x + pair[0]),
        pairz: n.int(z + pair[1]),
      });
    }
    if (blockEntity !== undefined) {
      blockEntities.set(
        at,
        n.compound({
          ...blockEntity.v,
          isMovable: n.byte(1),
          x: n.int(x),
          y: n.int(y),
          z: n.int(z),
        }),
      );
    }
    if (row.found.via === 'table') {
      // What comes back: a chest's half is carried by its block entity.
      let back = fullJavaState(row.back, defaults);
      if (pair !== undefined) {
        const backProperties = new Map(propertiesOf(back));
        backProperties.set('type', properties.get('type') as string);
        back = stateString(blockOf(back), backProperties);
      }
      const backShort = shortJavaState(back, defaults);
      if (backShort !== row.short) changes.add(row.short, backShort, 'comes-back-as');
    }
  }
  if (blocks.blockEntities.length > 0) {
    changes.add(
      "block entities' contents",
      '',
      'block-entity-contents',
      blocks.blockEntities.length,
    );
  }
  if (blocks.entities.length > 0) {
    changes.add('entities', '', 'entity-left-out', blocks.entities.length);
  }
  return {
    structure: {
      formatVersion: 1,
      size: [sx, sy, sz],
      origin: [0, 0, 0],
      palette,
      layers,
      blockEntities,
      entities: [],
    },
    changes: changes.list(),
  };
}
