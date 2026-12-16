import { readFile } from 'node:fs/promises';
import type {
  BlockStateRows,
  PreviewFacts,
  ShapeBox,
  SoundTypeFacts,
  StateField,
  Target,
} from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import { builtInTargets, readVendoredJson, targetFacts } from '../src/index';

// The current targets: an older one (ADR 0158 A1) leaves these measured facts out, as its own
// target test says.
const targets = builtInTargets
  .filter((bundle) => bundle.target.support !== 'older')
  .map((bundle) => bundle.target);

const folder = (id: string): URL => new URL(`../../${id}/src/preview-facts/`, import.meta.url);

/** A sweep's lines (`measured.jsonl`), by the name of each line's first member. */
interface Sweep {
  soundTypes: Map<string, Record<string, unknown>>;
  blocks: Map<string, Record<string, unknown>>;
  shapes: unknown[][];
  hand: { damage: number; attackSpeed: number };
  items: Map<string, { damage: number; attackSpeed: number }>;
  fuel: Map<string, { ticks: number; remainder?: string }>;
}

async function readSweep(id: string): Promise<Sweep> {
  const text = await readFile(new URL('measured.jsonl', folder(id)), 'utf8');
  const sweep: Sweep = {
    soundTypes: new Map(),
    blocks: new Map(),
    shapes: [],
    hand: { damage: Number.NaN, attackSpeed: Number.NaN },
    items: new Map(),
    fuel: new Map(),
  };
  for (const line of text.split('\n')) {
    if (line === '') continue;
    const object = JSON.parse(line) as Record<string, unknown>;
    const [kind] = Object.keys(object);
    const name = object[kind as string] as string;
    const { [kind as string]: _, ...rest } = object;
    if (kind === 'soundType') sweep.soundTypes.set(name, rest);
    else if (kind === 'block') sweep.blocks.set(name, object);
    else if (kind === 'shape') sweep.shapes.push(object.boxes as unknown[]);
    else if (kind === 'hand') sweep.hand = object.hand as Sweep['hand'];
    else if (kind === 'item')
      sweep.items.set(name, rest as { damage: number; attackSpeed: number });
    else if (kind === 'fuel') sweep.fuel.set(name, rest as { ticks: number; remainder?: string });
  }
  return sweep;
}

/** How many states a block has. */
const stateCount = (rows: Pick<BlockStateRows, 'properties'>): number =>
  rows.properties.reduce((count, [, values]) => count * values.length, 1);

/** A field's value in every state, the last property fastest. */
function expand<T>(
  field: StateField<T> | undefined,
  properties: readonly (readonly [string, readonly string[]])[],
): (T | undefined)[] {
  const radix = properties.map(([, values]) => values.length);
  const count = radix.reduce((a, b) => a * b, 1);
  const out: (T | undefined)[] = [];
  for (let state = 0; state < count; state++) {
    if (field !== null && typeof field === 'object' && 'by' in field && 'values' in field) {
      const digits: number[] = [];
      let rest = state;
      for (let i = radix.length - 1; i >= 0; i--) {
        digits[i] = rest % (radix[i] as number);
        rest = Math.floor(rest / (radix[i] as number));
      }
      let position = 0;
      for (const i of field.by) position = position * (radix[i] as number) + (digits[i] as number);
      out.push(field.values[position]);
    } else {
      out.push(field as T | undefined);
    }
  }
  return out;
}

const loaded = new Map<string, Promise<PreviewFacts>>();
function factsOf(target: Target): Promise<PreviewFacts> {
  let facts = loaded.get(target.id);
  if (facts === undefined) {
    const load = target.loadPreviewFacts;
    if (load === undefined) throw new Error(`${target.id} has no loadPreviewFacts`);
    facts = load();
    loaded.set(target.id, facts);
  }
  return facts;
}

describe('the preview facts of the built-in targets (ADR 0147 D16, A18)', () => {
  it('every current target gives them through a hook that is not one of its facts', async () => {
    expect(targets.length).toBeGreaterThanOrEqual(2);
    for (const target of targets) {
      expect(typeof target.loadPreviewFacts, target.id).toBe('function');
      expect(Object.keys(target), target.id).not.toContain('loadPreviewFacts');
      expect(targetFacts(target.id), target.id).not.toHaveProperty('loadPreviewFacts');
      // Every call gives the same facts.
      expect(await target.loadPreviewFacts?.()).toBe(await target.loadPreviewFacts?.());
    }
  });

  it('keeps the unpacking module the same file in every target', async () => {
    const sources = await Promise.all(
      targets.map((target) => readFile(new URL('unpack.ts', folder(target.id)), 'utf8')),
    );
    for (const source of sources) expect(source).toBe(sources[0]);
  });

  it("copies the previous target's packed facts byte for byte as a target's base", async () => {
    const ids = new Set(targets.map((target) => target.id));
    for (const target of targets) {
      // An older previous target has no preview facts to copy (ADR 0158 A1; mc-26.3 follows
      // mc-1.21.11 since B1381): the first current target's base is its own.
      if (target.previous === undefined || !ids.has(target.previous)) continue;
      const base = await readFile(new URL('base.generated.ts', folder(target.id)), 'utf8');
      const previous = await readFile(
        new URL('measured.generated.ts', folder(target.previous)),
        'utf8',
      );
      expect(base, target.id).toBe(previous);
    }
  });

  describe.each(targets.map((target) => [target.id, target] as const))('%s', (id, target) => {
    it('has a row for every block of the target and none other, with its properties', async () => {
      const facts = await factsOf(target);
      const bundle = builtInTargets.find((one) => one.target.id === id);
      if (bundle === undefined) throw new Error(id);
      const list = (await readVendoredJson(
        bundle,
        'mcmetaBlocks',
        async (url) => new Uint8Array(await readFile(url)),
      )) as Record<string, [Record<string, string[]>, Record<string, string>]>;
      const ids = Object.keys(list).map((name) => `minecraft:${name}`);
      expect(Object.keys(facts.blockStates.blocks).sort()).toEqual(ids.sort());
      for (const [name, [properties, defaults]] of Object.entries(list)) {
        const rows = facts.blockStates.blocks[`minecraft:${name}`] as BlockStateRows;
        // The same properties and values (mcmeta sorts the properties by name).
        expect(Object.fromEntries(rows.properties), name).toEqual(properties);
        let index = 0;
        for (const [key, values] of rows.properties) {
          index = index * values.length + values.indexOf(defaults[key] as string);
        }
        expect(rows.defaultState, name).toBe(index);
      }
    });

    it('has every shape it names, and every field one value a state', async () => {
      const facts = await factsOf(target);
      const { shapes, blocks } = facts.blockStates;
      expect(shapes[0]).toEqual([]);
      expect(shapes[1]).toEqual([[0, 0, 0, 16, 16, 16]]);
      for (const [name, rows] of Object.entries(blocks)) {
        const count = stateCount(rows);
        const shapeFields = [
          ...expand(rows.collision, rows.properties),
          ...expand(rows.outline, rows.properties),
          ...expand(rows.faceOcclusion, rows.properties).flatMap((faces) => faces ?? []),
        ];
        for (const index of shapeFields) {
          expect(Number.isInteger(index) && shapes[index as number] !== undefined, name).toBe(true);
        }
        for (const field of [rows.lightEmission, rows.lightBlock, rows.flags, rows.soundType]) {
          if (typeof field === 'object' && field !== null && 'by' in field) {
            const size = field.by.reduce(
              (n, i) => n * (rows.properties[i] as readonly [string, string[]])[1].length,
              1,
            );
            expect(field.values.length, name).toBe(size);
          }
        }
        expect(expand(rows.lightBlock, rows.properties).length, name).toBe(count);
        for (const value of expand(rows.lightBlock, rows.properties)) {
          expect([0, 1, 15], name).toContain(value);
        }
      }
    });

    it('gives back every state of the sweep read on the game', async () => {
      const facts = await factsOf(target);
      const sweep = await readSweep(id);
      const boxes = (
        index: number | undefined,
        from: readonly (readonly ShapeBox[])[] | unknown[][],
      ) => (index === undefined ? undefined : from[index]);
      let states = 0;
      expect(sweep.blocks.size).toBe(Object.keys(facts.blockStates.blocks).length);
      for (const [name, line] of sweep.blocks) {
        const rows = facts.blockStates.blocks[name] as BlockStateRows;
        expect(rows.properties, name).toEqual(line.properties);
        expect(rows.defaultState, name).toBe(line.defaultState);
        const properties = rows.properties;
        const lineField = <T>(key: string): (T | undefined)[] =>
          expand(
            (line[key] as StateField<T> | undefined) === undefined
              ? undefined
              : (line[key] as StateField<T>),
            properties,
          );
        const count = stateCount(rows);
        states += count;
        const factsShapes = facts.blockStates.shapes;
        const sweepShapes = sweep.shapes;
        const same = (key: 'collision' | 'outline') =>
          expect(
            expand(rows[key], properties).map((i) => boxes(i, factsShapes)),
            `${name} ${key}`,
          ).toEqual(lineField<number>(key).map((i) => boxes(i, sweepShapes)));
        same('collision');
        same('outline');
        expect(
          expand(rows.faceOcclusion, properties).map((faces) =>
            faces === null || faces === undefined ? null : faces.map((i) => factsShapes[i]),
          ),
          `${name} faces`,
        ).toEqual(
          lineField<number[] | null>('faceOcclusion').map((faces) =>
            faces === null || faces === undefined ? null : faces.map((i) => sweepShapes[i]),
          ),
        );
        for (const key of ['lightEmission', 'lightBlock', 'flags', 'soundType'] as const) {
          // A state without a sound set (26.4) has no member in the sweep's line, `null` in the facts.
          expect(
            expand(rows[key] as StateField<unknown>, properties).map((value) => value ?? null),
            `${name} ${key}`,
          ).toEqual(lineField(key).map((value) => value ?? null));
        }
        expect(
          expand(rows.fluid, properties).map((fluid) => fluid ?? null),
          `${name} fluid`,
        ).toEqual(lineField<string | null>('fluid').map((fluid) => fluid ?? null));
        expect(rows.collisionByEntity === true, name).toBe(line.collisionByEntity !== undefined);
        expect(rows.blockEntity === true, name).toBe(line.blockEntity !== undefined);
        const surface = Object.fromEntries(
          (['friction', 'speedFactor', 'jumpFactor'] as const)
            .filter((key) => line[key] !== undefined)
            .map((key) => [key, line[key]]),
        );
        expect(facts.surfaces[name] ?? {}, name).toEqual(surface);
        const offset = line.offset as Record<string, unknown> | undefined;
        expect(facts.offsets[name], name).toEqual(offset);
      }
      expect(Object.keys(facts.surfaces).every((name) => sweep.blocks.has(name))).toBe(true);
      expect(states).toBeGreaterThan(30_000);
      expect(facts.mobLife.hand).toEqual(sweep.hand);
      expect(facts.mobLife.items).toEqual(Object.fromEntries(sweep.items));
      expect(facts.fuel).toEqual(Object.fromEntries(sweep.fuel));
    });

    it("names only the target's own sound types, as the game has them", async () => {
      const facts = await factsOf(target);
      const sweep = await readSweep(id);
      const names = new Set(target.blocks?.soundTypes ?? []);
      expect(names.size).toBeGreaterThan(100);
      expect(Object.keys(facts.soundTypes).sort()).toEqual([...names].sort());
      for (const rows of Object.values(facts.blockStates.blocks)) {
        for (const sound of expand(rows.soundType, rows.properties)) {
          if (sound !== null) expect(names.has(sound as string), String(sound)).toBe(true);
        }
      }
      // The game's sound types, as the sweep read them, are the facts' (on a target whose blocks
      // name sound sets, its `soundSetEvents`).
      const game = Object.fromEntries(sweep.soundTypes) as unknown as Record<
        string,
        SoundTypeFacts
      >;
      expect(facts.soundTypes).toEqual(game);
      if (target.blocks?.soundModel === 'block_sound_set') {
        expect(facts.soundTypes).toEqual(target.blocks.soundSetEvents);
      }
    });

    it("holds the B1156 spike's counts", async () => {
      const facts = await factsOf(target);
      const rows = Object.values(facts.blockStates.blocks);
      const emitting = rows.filter((row) =>
        expand(row.lightEmission, row.properties).some((level) => (level as number) > 0),
      );
      const sets = target.blocks?.soundModel === 'block_sound_set';
      // ADR 0147 A1, A3, A5 and A6.
      expect(rows.reduce((n, row) => n + stateCount(row), 0)).toBe(sets ? 37_840 : 35_723);
      expect(emitting.length).toBe(sets ? 110 : 109);
      expect(Object.keys(facts.offsets).length).toBe(39);
      expect(
        Object.entries(facts.offsets)
          .filter(([, offset]) => offset.collision === true)
          .map(([name]) => name),
      ).toEqual(['minecraft:bamboo', 'minecraft:pointed_dripstone', 'minecraft:sulfur_spike']);
      expect(Object.keys(facts.surfaces).length).toBe(sets ? 8 : 7);
      expect(facts.surfaces['minecraft:ice']).toEqual({ friction: 0.98 });
      expect(facts.surfaces['minecraft:honey_block']).toEqual({
        speedFactor: 0.4,
        jumpFactor: 0.5,
      });
      const collidesByEntity = Object.entries(facts.blockStates.blocks)
        .filter(([, row]) => row.collisionByEntity === true)
        .map(([name]) => name);
      expect(collidesByEntity).toEqual(['minecraft:scaffolding']);
      expect(facts.mobLife.hand).toEqual({ damage: 1, attackSpeed: 4 });
      expect(facts.mobLife.items['minecraft:iron_sword']?.damage).toBe(6);
      expect(Object.keys(facts.mobLife.items).length).toBe(42);
      expect(facts.mobLife.hurtTicks).toBe(10);
      expect(facts.mobLife.removeAfterDeathTicks).toBe(20);
      expect(facts.mobLife.cooldownFloor).toBe(0.2);
      expect(facts.fuel['minecraft:coal']).toEqual({ ticks: 1600 });
      expect(facts.fuel['minecraft:oak_planks']).toEqual({ ticks: 300 });
      expect(facts.fuel['minecraft:lava_bucket']).toEqual({
        ticks: 20_000,
        remainder: 'minecraft:bucket',
      });
      expect(facts.light).toEqual({ max: 15, skyFull: 15 });
      // Light blocking only ever takes 0, 1 or 15 (A3); water blocks 1.
      expect(expand(facts.blockStates.blocks['minecraft:water']?.lightBlock, [])).toEqual([1]);
    });
  });
});
