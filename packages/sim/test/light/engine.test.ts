/**
 * The light engine's own rules (B1162): applied at the end of the tick (A3), incremental changes
 * giving exactly what a whole flood gives, the area's sky and sides, the versions the view reads,
 * a project block's light, and no facts.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import {
  type BlockPos,
  buildCatalogue,
  catalogueLightRules,
  FULL_LIGHT,
  FullLight,
  factsLightRules,
  groundState,
  LIGHT_FULL_FLOOD_AT,
  NO_STATE_FACTS,
  SimWorld,
  VanillaLight,
  type VanillaStateFacts,
} from '../../src/index.js';
import { FAKE_TARGET, testFiles, testLog } from '../blocks/helpers.js';
import { MIX, measuredFacts, mixedWorld, mixState, randomCell, seeded } from './scenes.js';

let facts: Map<string, VanillaStateFacts>;
beforeAll(async () => {
  facts = await measuredFacts();
});

/** The facts of the first target that has them (the rules below hold on every target). */
function someFacts(): VanillaStateFacts {
  const found = [...facts.values()][0];
  if (found === undefined) throw new Error('No target has preview facts');
  return found;
}

function engine(world: SimWorld, stateFacts: VanillaStateFacts): VanillaLight {
  const light = new VanillaLight({
    cells: () => world,
    rules: factsLightRules(() => stateFacts),
  });
  world.onChange((change) => light.changed(change.pos));
  return light;
}

/** Every cell's block and sky light, as one string a cell. */
function snapshot(world: SimWorld, light: VanillaLight): string[] {
  const out: string[] = [];
  for (let y = 0; y < world.sizeY; y += 1) {
    for (let z = 0; z < world.sizeZ; z += 1) {
      for (let x = 0; x < world.sizeX; x += 1) {
        const pos = { x, y, z };
        out.push(`${x},${y},${z} ${light.blockLight(pos)}/${light.skyLight(pos)}`);
      }
    }
  }
  return out;
}

function differences(a: readonly string[], b: readonly string[]): string[] {
  return a.filter((cell, i) => cell !== b[i]).slice(0, 10);
}

const torch = groundState('minecraft:torch');
const stone = groundState('minecraft:stone');

describe('the light engine', () => {
  it('keeps the stub for "no light engine": full light everywhere', () => {
    const stub = new FullLight();
    expect(stub.blockLight({ x: 0, y: 0, z: 0 })).toBe(FULL_LIGHT);
    expect(stub.changedSince(0)).toEqual([]);
  });

  it("gives exactly a whole flood's light after every change, incrementally, on every target", () => {
    expect(facts.size).toBeGreaterThanOrEqual(2);
    let seed = 3;
    for (const stateFacts of facts.values()) {
      const random = seeded(seed);
      seed += 1;
      const world = mixedWorld(random);
      const light = engine(world, stateFacts);
      light.endOfTick();
      for (let tick = 0; tick < 160; tick += 1) {
        // One change most ticks, a few at once now and then (a piston, a fill).
        const count = tick % 10 === 9 ? 6 : 1;
        for (let n = 0; n < count; n += 1) {
          world.set(
            randomCell(world, random),
            mixState(MIX[Math.floor(random() * MIX.length)] ?? null),
          );
        }
        light.endOfTick();
        if (tick % 4 !== 3) continue;
        const fresh = engine(world, stateFacts);
        expect(differences(snapshot(world, light), snapshot(world, fresh)), `tick ${tick}`).toEqual(
          [],
        );
      }
    }
  });

  it('applies a change at the end of the tick, not before (A3)', () => {
    const world = new SimWorld(9, 6, 9);
    const light = engine(world, someFacts());
    light.endOfTick();
    const at = { x: 4, y: 1, z: 4 };
    world.set(at, torch);
    expect(light.blockLight(at)).toBe(0);
    light.endOfTick();
    expect(light.blockLight(at)).toBe(14);
    expect(light.blockLight({ x: 6, y: 1, z: 4 })).toBe(12);
    world.set(at, null);
    expect(light.blockLight(at)).toBe(14);
    light.endOfTick();
    expect(light.blockLight(at)).toBe(0);
    expect(light.blockLight({ x: 6, y: 1, z: 4 })).toBe(0);
  });

  it('opens the area to the sky above and, by default, beside; closed sides keep it out', () => {
    const world = new SimWorld(5, 4, 5);
    // A stone roof over the whole area, one block down.
    for (let x = 0; x < 5; x += 1) for (let z = 0; z < 5; z += 1) world.set({ x, y: 2, z }, stone);
    const light = engine(world, someFacts());
    light.endOfTick();
    expect(light.skyLight({ x: 2, y: 3, z: 2 })).toBe(15);
    expect(light.skyLight({ x: 0, y: 1, z: 2 })).toBe(14);
    expect(light.skyLight({ x: 2, y: 1, z: 2 })).toBe(12);
    expect(light.skyLight({ x: -1, y: 1, z: 2 })).toBe(15);
    light.setEdges('closed');
    light.endOfTick();
    expect(light.skyLight({ x: 0, y: 1, z: 2 })).toBe(0);
    expect(light.skyLight({ x: 2, y: 3, z: 2 })).toBe(15);
    expect(light.skyLight({ x: -1, y: 1, z: 2 })).toBe(0);
    expect(light.skyLight({ x: 2, y: 9, z: 2 })).toBe(15);
  });

  it('gives no sky light in a dimension without it, and block light as before', () => {
    const world = new SimWorld(7, 4, 7);
    world.set({ x: 3, y: 0, z: 3 }, torch);
    const light = engine(world, someFacts());
    light.setSkylight(false);
    light.endOfTick();
    expect(light.skyLight({ x: 3, y: 3, z: 3 })).toBe(0);
    expect(light.skyLight({ x: 3, y: 10, z: 3 })).toBe(0);
    expect(light.blockLight({ x: 3, y: 1, z: 3 })).toBe(13);
    light.setSkylight(true);
    light.endOfTick();
    expect(light.skyLight({ x: 3, y: 3, z: 3 })).toBe(15);
  });

  it('says which cells changed since a version, and "all" after a whole flood', () => {
    const world = new SimWorld(9, 4, 9);
    const light = engine(world, someFacts());
    light.endOfTick();
    const start = light.version;
    expect(light.changedSince(start)).toEqual([]);
    expect(light.changedSince(start - 1)).toBe('all');
    world.set({ x: 4, y: 0, z: 4 }, torch);
    light.endOfTick();
    const lit = light.changedSince(start);
    expect(lit).not.toBe('all');
    const cells = lit as readonly BlockPos[];
    expect(cells.some((p) => p.x === 4 && p.y === 0 && p.z === 4)).toBe(true);
    expect(cells.every((p) => Math.abs(p.x - 4) + p.y + Math.abs(p.z - 4) < 14)).toBe(true);
    expect(cells.length).toBe(9 * 4 * 9);
    // A tick with no change changes nothing.
    const after = light.version;
    light.endOfTick();
    expect(light.version).toBe(after);
    // Stone in a corner darkens its own cell only: the cells around it keep their light.
    world.set({ x: 0, y: 0, z: 0 }, stone);
    light.endOfTick();
    expect(light.changedSince(after)).toEqual([{ x: 0, y: 0, z: 0 }]);
    light.reset();
    light.endOfTick();
    expect(light.changedSince(after)).toBe('all');
  });

  it('floods the whole area once when a tick changes more cells than it lists', () => {
    const world = new SimWorld(48, 32, 48);
    const light = engine(world, someFacts());
    light.endOfTick();
    const before = light.version;
    for (let x = 0; x < 48; x += 1) {
      for (let z = 0; z < 48; z += 1) {
        for (let y = 0; y < 2 + (LIGHT_FULL_FLOOD_AT >> 11); y += 1) world.set({ x, y, z }, stone);
      }
    }
    light.endOfTick();
    expect(light.changedSince(before)).toBe('all');
    expect(light.skyLight({ x: 10, y: 0, z: 10 })).toBe(0);
    expect(light.skyLight({ x: 10, y: 31, z: 10 })).toBe(15);
  });

  it('floods again when the facts arrive, so the light follows them', () => {
    const world = new SimWorld(7, 4, 7);
    world.set({ x: 3, y: 0, z: 3 }, torch);
    let stateFacts: VanillaStateFacts = NO_STATE_FACTS;
    const light = new VanillaLight({
      cells: () => world,
      rules: factsLightRules(() => stateFacts),
    });
    light.endOfTick();
    // Without facts an unmeasured block blocks all and gives nothing.
    expect(light.blockLight({ x: 3, y: 0, z: 3 })).toBe(0);
    stateFacts = someFacts();
    light.endOfTick();
    expect(light.blockLight({ x: 3, y: 0, z: 3 })).toBe(14);
  });

  it("lights a project block's own light through the catalogue, and blocks by its shape", () => {
    const files = testFiles({
      'msm/test/block/lamp.json': { format: 1, components: { 'msm:light_emitter': { level: 12 } } },
    });
    const catalogue = buildCatalogue(files, FAKE_TARGET, testLog());
    catalogue.setStateFacts(someFacts());
    const world = new SimWorld(16, 6, 16);
    const light = new VanillaLight({
      cells: () => world,
      rules: catalogueLightRules(() => catalogue),
    });
    world.set({ x: 2, y: 0, z: 2 }, { name: 'test:lamp', properties: {} });
    // A project cube blocks all, project leaves one level, a ghost (no full collision) none.
    world.set({ x: 4, y: 0, z: 2 }, { name: 'test:cube', properties: {} });
    world.set({ x: 2, y: 0, z: 4 }, { name: 'test:leaves', properties: {} });
    light.endOfTick();
    expect(light.blockLight({ x: 2, y: 0, z: 2 })).toBe(12);
    expect(light.blockLight({ x: 3, y: 0, z: 2 })).toBe(11);
    expect(light.blockLight({ x: 4, y: 0, z: 2 })).toBe(0);
    expect(light.blockLight({ x: 2, y: 0, z: 4 })).toBe(10);
    expect(light.skyLight({ x: 2, y: 0, z: 4 })).toBe(14);
    expect(light.skyLight({ x: 4, y: 0, z: 2 })).toBe(0);
    world.set({ x: 9, y: 0, z: 9 }, { name: 'test:ghost', properties: {} });
    light.reset();
    expect(light.skyLight({ x: 9, y: 0, z: 9 })).toBe(15);
  });
});
