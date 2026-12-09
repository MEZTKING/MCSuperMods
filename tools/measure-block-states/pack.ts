/**
 * Packs what `BlockStateSweepParityTest` read on a target's game (`measured.jsonl`, ADR 0147
 * D16 as amended by A18) into the target's preview facts: the packed form of
 * `packages/targets/<id>/src/preview-facts/unpack.ts`, deflated and written as base64. The same
 * lines always give the same bytes: every record is sorted and a raw deflate at level 9 is
 * deterministic.
 */
import { deflateRawSync } from 'node:zlib';
import type { PlantOffsetFacts, SoundTypeFacts, SurfaceFacts } from '@msm/plugin-api';

// The packed form, as `preview-facts/unpack.ts` of every built-in target reads it (a tool may not
// import a target's sources; `packages/targets/all/test/preview-facts.test.ts` unpacks what this
// tool writes and compares every state with the sweep's lines).
export type PackedField<T> = T | { b: number[]; v: T[] };
export type PackedRow = [
  properties: [string, string[]][],
  defaultState: number,
  collision: PackedField<number>,
  outline: PackedField<number>,
  lightEmission: PackedField<number>,
  lightBlock: PackedField<number>,
  flags: PackedField<number>,
  soundType: PackedField<string | null>,
  faceOcclusion?: PackedField<number[] | null> | null,
  fluid?: PackedField<string | null> | null,
  collisionByEntity?: 1 | null,
  blockEntity?: 1 | null,
];
export interface PackedPreviewFacts {
  shapes: number[][][];
  blocks: Record<string, PackedRow>;
  surfaces: Record<string, SurfaceFacts>;
  offsets: Record<string, PlantOffsetFacts>;
  soundTypes?: Record<string, SoundTypeFacts>;
  hand: [damage: number, attackSpeed: number];
  items: Record<string, [damage: number, attackSpeed: number]>;
  fuel: Record<string, number | [ticks: number, remainder: string]>;
}
export interface PackedPreviewDifferences {
  shapes: number[][][];
  soundRenames: Record<string, string>;
  blocks: Record<string, PackedRow | null>;
  surfaces: Record<string, SurfaceFacts | null>;
  offsets: Record<string, PlantOffsetFacts | null>;
  hand?: [damage: number, attackSpeed: number];
  items: Record<string, [damage: number, attackSpeed: number] | null>;
  fuel: Record<string, number | [ticks: number, remainder: string] | null>;
}

/** A field of a block line: one value, or a table over the properties it depends on. */
type LineField<T> = T | { by: number[]; values: T[] };

/** One block line of the sweep. */
export interface BlockLine {
  block: string;
  properties: [string, string[]][];
  defaultState: number;
  friction?: number;
  speedFactor?: number;
  jumpFactor?: number;
  offset?: { xz: number; y?: number; collision?: true; outline?: true };
  collision: LineField<number>;
  outline: LineField<number>;
  collisionByEntity?: LineField<number[] | null>;
  lightEmission: LineField<number>;
  lightBlock: LineField<number>;
  faceOcclusion?: LineField<number[] | null>;
  flags: LineField<number>;
  soundType: LineField<string | null>;
  fluid?: LineField<string | null>;
  blockEntity?: LineField<true | null>;
}

/** What a sweep's lines hold. */
export interface Sweep {
  head: { sweep: string; format: number; [count: string]: unknown };
  soundTypes: Record<string, SoundTypeFacts>;
  blocks: Record<string, BlockLine>;
  shapes: number[][][];
  hand: { damage: number; attackSpeed: number };
  items: Record<string, { damage: number; attackSpeed: number }>;
  fuel: Record<string, { ticks: number; remainder?: string }>;
}

/** The sweep format this tool reads. */
export const FORMAT = 1;

/** Reads a sweep's JSON Lines. */
export function readSweep(text: string): Sweep {
  const sweep: Sweep = {
    head: { sweep: '', format: 0 },
    soundTypes: {},
    blocks: {},
    shapes: [],
    hand: { damage: Number.NaN, attackSpeed: Number.NaN },
    items: {},
    fuel: {},
  };
  for (const [at, line] of text.split('\n').entries()) {
    if (line.trim() === '') continue;
    const object = JSON.parse(line) as Record<string, unknown>;
    const kind = Object.keys(object)[0];
    if (kind === 'sweep') {
      sweep.head = object as Sweep['head'];
    } else if (kind === 'soundType') {
      const { soundType: name, ...facts } = object as unknown as {
        soundType: string;
      } & SoundTypeFacts;
      sweep.soundTypes[name] = facts;
    } else if (kind === 'block') {
      const block = object as unknown as BlockLine;
      sweep.blocks[block.block] = block;
    } else if (kind === 'shape') {
      const { shape, boxes } = object as { shape: number; boxes: number[][] };
      if (shape !== sweep.shapes.length)
        throw new Error(`line ${at + 1}: shape ${shape} out of order`);
      sweep.shapes.push(boxes);
    } else if (kind === 'hand') {
      sweep.hand = (object as { hand: Sweep['hand'] }).hand;
    } else if (kind === 'item') {
      const { item, ...combat } = object as { item: string; damage: number; attackSpeed: number };
      sweep.items[item] = combat;
    } else if (kind === 'fuel') {
      const { fuel, ...facts } = object as { fuel: string; ticks: number; remainder?: string };
      sweep.fuel[fuel] = facts;
    } else {
      throw new Error(`line ${at + 1}: unknown line ${line.slice(0, 80)}`);
    }
  }
  if (sweep.head.sweep !== 'block states' || sweep.head.format !== FORMAT) {
    throw new Error(`not a block state sweep of format ${FORMAT}: ${JSON.stringify(sweep.head)}`);
  }
  return sweep;
}

/** An id without `minecraft:`. */
export const bare = (id: string): string =>
  id.startsWith('minecraft:') ? id.slice('minecraft:'.length) : id;

/** A record sorted by key. */
function sorted<T>(record: Record<string, T>): Record<string, T> {
  return Object.fromEntries(Object.entries(record).sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** A line field packed, each value changed by `change`. */
function packField<T, U>(field: LineField<T>, change: (value: T) => U): PackedField<U> {
  if (field !== null && typeof field === 'object' && 'by' in field && 'values' in field) {
    return { b: field.by, v: field.values.map(change) };
  }
  return change(field as T);
}

const same = <T>(value: T): T => value;

/** One block line as a packed row. */
export function packRow(line: BlockLine): PackedRow {
  if (line.blockEntity !== undefined && line.blockEntity !== true) {
    throw new Error(`${line.block}: a block entity in some states only`);
  }
  if (line.collisionByEntity !== undefined && line.block !== 'minecraft:scaffolding') {
    // The API says only scaffolding (ADR 0147 A1); another block would need a new member.
    throw new Error(`${line.block}: a collision by entity on a block other than scaffolding`);
  }
  const row: PackedRow = [
    line.properties,
    line.defaultState,
    packField(line.collision, same),
    packField(line.outline, same),
    packField(line.lightEmission, same),
    packField(line.lightBlock, same),
    packField(line.flags, same),
    packField(line.soundType, same),
    line.faceOcclusion === undefined ? null : packField(line.faceOcclusion, same),
    line.fluid === undefined
      ? null
      : packField(line.fluid, (value) => (value === null ? null : bare(value))),
    line.collisionByEntity === undefined ? null : 1,
    line.blockEntity === undefined ? null : 1,
  ];
  while (row.length > 8 && row[row.length - 1] === null) row.pop();
  return row;
}

/** A sound type with its events' ids bare. */
function packSound(facts: SoundTypeFacts): SoundTypeFacts {
  const packed: SoundTypeFacts = { volume: facts.volume, pitch: facts.pitch };
  for (const event of ['break', 'step', 'place', 'hit', 'fall'] as const) {
    const sound = facts[event];
    if (sound !== undefined) packed[event] = bare(sound);
  }
  return {
    ...(packed.break === undefined ? {} : { break: packed.break }),
    ...(packed.step === undefined ? {} : { step: packed.step }),
    ...(packed.place === undefined ? {} : { place: packed.place }),
    ...(packed.hit === undefined ? {} : { hit: packed.hit }),
    ...(packed.fall === undefined ? {} : { fall: packed.fall }),
    volume: packed.volume,
    pitch: packed.pitch,
  };
}

/**
 * A sweep packed. `withSoundTypes` keeps its sound types (a target whose blocks name sound sets
 * builds them from its own sets instead).
 */
export function pack(sweep: Sweep, withSoundTypes: boolean): PackedPreviewFacts {
  const blocks: Record<string, PackedRow> = {};
  const surfaces: Record<string, SurfaceFacts> = {};
  const offsets: Record<string, PlantOffsetFacts> = {};
  for (const [id, line] of Object.entries(sweep.blocks)) {
    blocks[bare(id)] = packRow(line);
    const surface: SurfaceFacts = {
      ...(line.friction === undefined ? {} : { friction: line.friction }),
      ...(line.speedFactor === undefined ? {} : { speedFactor: line.speedFactor }),
      ...(line.jumpFactor === undefined ? {} : { jumpFactor: line.jumpFactor }),
    };
    if (Object.keys(surface).length > 0) surfaces[bare(id)] = surface;
    if (line.offset !== undefined) {
      offsets[bare(id)] = {
        xz: line.offset.xz,
        ...(line.offset.y === undefined ? {} : { y: line.offset.y }),
        ...(line.offset.collision === true ? { collision: true as const } : {}),
        ...(line.offset.outline === true ? { outline: true as const } : {}),
      };
    }
  }
  const fuel: PackedPreviewFacts['fuel'] = {};
  for (const [id, facts] of Object.entries(sweep.fuel)) {
    fuel[bare(id)] =
      facts.remainder === undefined ? facts.ticks : [facts.ticks, bare(facts.remainder)];
  }
  const items: PackedPreviewFacts['items'] = {};
  for (const [id, facts] of Object.entries(sweep.items)) {
    items[bare(id)] = [facts.damage, facts.attackSpeed];
  }
  const soundTypes: Record<string, SoundTypeFacts> = {};
  for (const [name, facts] of Object.entries(sweep.soundTypes)) soundTypes[name] = packSound(facts);
  return {
    shapes: sweep.shapes,
    blocks: sorted(blocks),
    surfaces: sorted(surfaces),
    offsets: sorted(offsets),
    ...(withSoundTypes ? { soundTypes: sorted(soundTypes) } : {}),
    hand: [sweep.hand.damage, sweep.hand.attackSpeed],
    items: sorted(items),
    fuel: sorted(fuel),
  };
}

/** A packed field's values, in state order. */
export function expand<T>(
  field: PackedField<T>,
  properties: readonly (readonly [string, readonly string[]])[],
): T[] {
  const radix = properties.map(([, values]) => values.length);
  const count = radix.reduce((a, b) => a * b, 1);
  const out: T[] = [];
  for (let state = 0; state < count; state++) {
    if (field !== null && typeof field === 'object' && 'b' in field && 'v' in field) {
      const digits: number[] = [];
      let rest = state;
      for (let i = radix.length - 1; i >= 0; i--) {
        digits[i] = rest % (radix[i] as number);
        rest = Math.floor(rest / (radix[i] as number));
      }
      let position = 0;
      for (const i of field.b) position = position * (radix[i] as number) + (digits[i] as number);
      out.push(field.v[position] as T);
    } else {
      out.push(field as T);
    }
  }
  return out;
}

/** A row's shape fields changed through `map`. */
function remapShapes(row: PackedRow, map: (index: number) => number): PackedRow {
  const next = [...row] as PackedRow;
  next[2] = remap(row[2], map);
  next[3] = remap(row[3], map);
  if (row[8] !== undefined && row[8] !== null) {
    next[8] = remap(row[8], (faces) => (faces === null ? null : faces.map(map)));
  }
  return next;
}

function remap<T>(field: PackedField<T>, change: (value: T) => T): PackedField<T> {
  if (field !== null && typeof field === 'object' && 'b' in field && 'v' in field) {
    return { b: field.b, v: field.v.map(change) };
  }
  return change(field as T);
}

/** A record's additions and changes from `base` to `next`, with null for what `next` drops. */
function changes<T>(base: Record<string, T>, next: Record<string, T>): Record<string, T | null> {
  const out: Record<string, T | null> = {};
  for (const [key, value] of Object.entries(next)) {
    if (JSON.stringify(base[key]) !== JSON.stringify(value)) out[key] = value;
  }
  for (const key of Object.keys(base)) if (!(key in next)) out[key] = null;
  return sorted(out);
}

/**
 * A target's packed facts as differences from the previous target's: its shapes renumbered to
 * the previous target's where they are the same, the sound names renamed in every row (each
 * previous name to the name its states take most often on this target), then every record's
 * changes.
 */
export function differences(
  base: PackedPreviewFacts,
  next: PackedPreviewFacts,
): PackedPreviewDifferences {
  const known = new Map(base.shapes.map((boxes, index) => [JSON.stringify(boxes), index]));
  const added: number[][][] = [];
  const shapeMap = next.shapes.map((boxes) => {
    const key = JSON.stringify(boxes);
    let index = known.get(key);
    if (index === undefined) {
      index = base.shapes.length + added.length;
      known.set(key, index);
      added.push(boxes);
    }
    return index;
  });
  const renumbered: Record<string, PackedRow> = {};
  for (const [name, row] of Object.entries(next.blocks)) {
    renumbered[name] = remapShapes(row, (index) => shapeMap[index] as number);
  }
  // Each previous sound name to the name its states take most often here (ties: the first in
  // sorted order).
  const pairs = new Map<string, Map<string, number>>();
  for (const [name, row] of Object.entries(base.blocks)) {
    const other = renumbered[name];
    if (other === undefined) continue;
    const before = expand(row[7], row[0]);
    const after = expand(other[7], other[0]);
    if (before.length !== after.length) continue;
    before.forEach((sound, i) => {
      const now = after[i];
      if (sound === null || now === null || now === undefined) return;
      const counts = pairs.get(sound) ?? new Map<string, number>();
      counts.set(now, (counts.get(now) ?? 0) + 1);
      pairs.set(sound, counts);
    });
  }
  const soundRenames: Record<string, string> = {};
  for (const [sound, counts] of [...pairs].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const best = [...counts].sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1))[0];
    if (best !== undefined && best[0] !== sound) soundRenames[sound] = best[0];
  }
  const renamed: Record<string, PackedRow> = {};
  for (const [name, row] of Object.entries(base.blocks)) {
    const next7 = remap(row[7], (sound) =>
      sound === null ? null : (soundRenames[sound] ?? sound),
    );
    const copy = [...row] as PackedRow;
    copy[7] = next7;
    renamed[name] = copy;
  }
  return {
    shapes: added,
    soundRenames,
    blocks: changes(renamed, renumbered),
    surfaces: changes(base.surfaces, next.surfaces),
    offsets: changes(base.offsets, next.offsets),
    ...(JSON.stringify(base.hand) === JSON.stringify(next.hand) ? {} : { hand: next.hand }),
    items: changes(base.items, next.items),
    fuel: changes(base.fuel, next.fuel),
  };
}

/** JSON deflated raw at level 9, as base64. */
export function deflatedBase64(value: unknown): string {
  return deflateRawSync(Buffer.from(JSON.stringify(value), 'utf8'), { level: 9 }).toString(
    'base64',
  );
}

/** The text of a generated module holding one base64 constant. */
export function generatedModule(comment: readonly string[], name: string, base64: string): string {
  return [
    '/**',
    ...comment.map((line) => ` * ${line}`),
    ' */',
    `export const ${name} =`,
    `  '${base64}';`,
    '',
  ].join('\n');
}

/** The comment of a target's full facts. */
export function measuredComment(id: string): string[] {
  return [
    `What \`BlockStateSweepParityTest\` read on the game of ${id} (\`measured.jsonl\`), packed`,
    '(`PackedPreviewFacts`), deflated and written as base64. Generated by',
    '`node tools/measure-block-states/index.ts`; never edit it by hand.',
  ];
}

/** The comment of a target's facts as differences from the previous target's. */
export function differencesComment(id: string, previous: string): string[] {
  return [
    `What \`BlockStateSweepParityTest\` read on the game of ${id} (\`measured.jsonl\`), packed as`,
    `differences from the facts of ${previous} (\`PackedPreviewDifferences\`; those facts are in`,
    '`base.generated.ts`), deflated and written as base64. Generated by',
    '`node tools/measure-block-states/index.ts`; never edit it by hand.',
  ];
}
