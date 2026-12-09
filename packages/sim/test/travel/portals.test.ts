/**
 * Portals in Try it (B1169, ADR 0147 D9 as amended by A8): `fixtures/sample-portals` lowered for
 * each target, its frames lit and refused at the sizes B1156 measured on both targets
 * (`docs/reference/spikes/b1156/results/*\/portals.json`), the `light_portal` action, the survival
 * wait, the exit portal, the scaled centre and the area kept to come back to.
 */
import type { Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  type BlockPos,
  keepBlocks,
  LocalWorldSource,
  type PortalAxis,
  restoreBlocks,
  stateKey,
  type TravelRequest,
  type WorldCorner,
} from '../../src/index.js';
import { builtInTargets, lowerFixture } from '../lower-fixture.js';

const NS = 'msm_sample_portals';
const SKY_STONE = `${NS}:sky_stone`;
const SKY_PORTAL = `${NS}:sky_portal`;
const EMBER_PORTAL = `${NS}:ember_portal`;
const DRIFT_PORTAL = `${NS}:drift_portal`;
const FLINT = 'minecraft:flint_and_steel';
const KEY = `${NS}:ember_key`;

const SCALES: Readonly<Record<string, number>> = {
  'minecraft:overworld': 1,
  'minecraft:the_nether': 8,
  'minecraft:the_end': 1,
  [`${NS}:sky_realm`]: 1,
};

// Every built-in target (B1156 measured the same answers on both).
const targets: readonly Target[] = await builtInTargets();
const files = new Map<string, Awaited<ReturnType<typeof lowerFixture>>['files']>();

beforeAll(async () => {
  for (const target of targets)
    files.set(target.id, (await lowerFixture('sample-portals', target)).files);
}, 120_000);

/** A source over the lowered fixture with portal travel attached, as the view attaches it. */
function source(target: Target): LocalWorldSource {
  const s = new LocalWorldSource({ files: files.get(target.id) ?? new Map(), target, seed: 3 });
  s.travel.attach({
    world: s.world,
    catalogue: () => s.catalogue,
    player: s.player,
    log: s.log,
    defaultDelay: () => target.gameRules?.defaults?.players_nether_portal_default_delay as number,
    coordinateScale: (dimension) => SCALES[dimension],
  });
  return s;
}

const step = (pos: BlockPos, axis: PortalAxis, right: number, up = 0): BlockPos =>
  axis === 'x'
    ? { x: pos.x + right, y: pos.y + up, z: pos.z }
    : { x: pos.x, y: pos.y + up, z: pos.z + right };

/** Builds a frame of `block` around an inside of `width` by `height` whose lowest block is `min`. */
function frame(
  s: LocalWorldSource,
  min: BlockPos,
  axis: PortalAxis,
  width: number,
  height: number,
  block: string,
  corners = true,
): void {
  const state = s.catalogue.normalise({ name: block, properties: {} }) ?? {
    name: block,
    properties: {},
  };
  for (let i = corners ? -1 : 0; i <= (corners ? width : width - 1); i += 1) {
    s.world.set(step(min, axis, i, -1), state);
    s.world.set(step(min, axis, i, height), state);
  }
  for (let up = 0; up < height; up += 1) {
    s.world.set(step(min, axis, -1, up), state);
    s.world.set(step(min, axis, width, up), state);
  }
}

/** What fills the inside now, by state key. */
function inside(
  s: LocalWorldSource,
  min: BlockPos,
  axis: PortalAxis,
  width: number,
  height: number,
) {
  const out: Record<string, number> = {};
  for (let up = 0; up < height; up += 1) {
    for (let i = 0; i < width; i += 1) {
      const state = s.world.get(step(min, axis, i, up));
      const key = state === null ? 'minecraft:air' : stateKey(state);
      out[key] = (out[key] ?? 0) + 1;
    }
  }
  return out;
}

const MIN: BlockPos = { x: 10, y: 1, z: 10 };
/** The click on the frame's bottom block under the inside's first column, from above. */
const below = (min: BlockPos) => ({ x: min.x, y: min.y - 1, z: min.z });

function count(s: LocalWorldSource): Record<string, number> {
  const out: Record<string, number> = {};
  for (const { state } of s.world.blocks()) out[state.name] = (out[state.name] ?? 0) + 1;
  return out;
}

describe.each(targets.map((one) => one.id))('portals on %s (B1169)', (id) => {
  const target = (): Target => {
    const found = targets.find((one) => one.id === id);
    if (found === undefined) throw new Error(`No target ${id}`);
    return found;
  };

  it.each([
    ['2 by 3', 'x', 2, 3, true],
    ['3 by 3 on axis z', 'z', 3, 3, true],
    ['4 by 5', 'x', 4, 5, true],
    ['21 by 21', 'x', 21, 21, true],
    ['2 by 3 without corners', 'x', 2, 3, false],
  ] as const)('fills a frame of %s', (_name, axis, width, height, corners) => {
    const s = source(target());
    frame(s, MIN, axis, width, height, SKY_STONE, corners);
    const result = s.travel.ignite({ pos: below(MIN), face: 'up', item: FLINT });
    expect(result.kind).toBe('lit');
    expect(inside(s, MIN, axis, width, height)).toEqual({
      [`${SKY_PORTAL}[axis=${axis}]`]: width * height,
    });
    expect(s.lines.at(-1)?.text).toBe(`You lit Sky Portal (${width} by ${height}).`);
  });

  it('fills a frame with fire inside', () => {
    const s = source(target());
    frame(s, MIN, 'x', 2, 3, SKY_STONE);
    s.world.set({ x: 11, y: 2, z: 10 }, { name: 'minecraft:fire', properties: {} });
    expect(s.travel.useIgniter({ pos: below(MIN), face: 'up', item: FLINT })).toBe(true);
    expect(inside(s, MIN, 'x', 2, 3)).toEqual({ [`${SKY_PORTAL}[axis=x]`]: 6 });
  });

  it.each([
    ['1 by 3', 1, 3, 'the inside is narrower than 2 blocks'],
    ['2 by 2', 2, 2, 'the inside is lower than 3 blocks'],
    ['22 by 3', 22, 3, 'the inside is wider than 21 blocks'],
    ['2 by 22', 2, 22, 'the inside is higher than 21 blocks'],
  ] as const)('refuses a frame of %s, says why and lights a fire instead', (_n, w, h, why) => {
    const s = source(target());
    frame(s, MIN, 'x', w, h, SKY_STONE);
    expect(s.travel.useIgniter({ pos: below(MIN), face: 'up', item: FLINT })).toBe(true);
    // The refusal is said first; the fire's own "prop" line may follow it.
    expect(s.lines.map((line) => line.text)).toContain(`Sky Portal did not light: ${why}.`);
    const after = inside(s, MIN, 'x', w, h);
    expect(after[`${SKY_PORTAL}[axis=x]`]).toBeUndefined();
    expect(Object.keys(after).filter((key) => key.startsWith('minecraft:fire'))).toHaveLength(1);
  });

  it('refuses a block inside, the wrong frame and the wrong igniter', () => {
    const s = source(target());
    frame(s, MIN, 'x', 2, 3, SKY_STONE);
    s.world.set(
      { x: 11, y: 2, z: 10 },
      s.catalogue.normalise({ name: 'minecraft:stone', properties: {} }),
    );
    expect(s.travel.ignite({ pos: below(MIN), face: 'up', item: FLINT })).toMatchObject({
      kind: 'refused',
      why: 'a block stands inside the frame',
    });
    // A stone frame is no portal's: flint and steel only lights a fire, and nothing is said.
    const stone = source(target());
    frame(stone, MIN, 'x', 2, 3, 'minecraft:stone');
    expect(stone.travel.ignite({ pos: below(MIN), face: 'up', item: FLINT }).kind).toBe('none');
    expect(stone.travel.useIgniter({ pos: below(MIN), face: 'up', item: FLINT })).toBe(true);
    expect(inside(stone, MIN, 'x', 2, 3)['minecraft:air']).toBe(5);
    // A gold frame is the Ember Portal's: flint and steel is not its igniter.
    const gold = source(target());
    frame(gold, MIN, 'x', 2, 3, 'minecraft:gold_block');
    expect(gold.travel.ignite({ pos: below(MIN), face: 'up', item: FLINT })).toMatchObject({
      kind: 'refused',
      portal: { id: EMBER_PORTAL },
      why: 'it is lit with Ember Key',
    });
    // The Ember Key on a sky frame does nothing, and its own use goes on.
    const sky = source(target());
    frame(sky, MIN, 'x', 2, 3, SKY_STONE);
    expect(sky.travel.useIgniter({ pos: below(MIN), face: 'up', item: KEY })).toBe(false);
    expect(inside(sky, MIN, 'x', 2, 3)).toEqual({ 'minecraft:air': 6 });
  });

  it('lights every frame of its tag with its igniter, and is never worn down', () => {
    for (const block of ['minecraft:gold_block', 'minecraft:copper_block']) {
      const s = source(target());
      frame(s, MIN, 'x', 2, 3, block);
      expect(s.travel.useIgniter({ pos: below(MIN), face: 'up', item: KEY })).toBe(true);
      expect(inside(s, MIN, 'x', 2, 3)).toEqual({ [`${EMBER_PORTAL}[axis=x]`]: 6 });
    }
  });

  it('lights a frame beside the block by light_portal, and not two blocks away', () => {
    for (const [gap, filled] of [
      [1, true],
      [2, false],
    ] as const) {
      const s = source(target());
      frame(s, MIN, 'x', 2, 3, 'minecraft:crying_obsidian');
      // The Drift Beacon's use runs `light_portal` for the Drift Portal at the beacon.
      const beacon = { x: MIN.x, y: MIN.y, z: MIN.z - gap };
      s.world.set(beacon, s.catalogue.normalise({ name: `${NS}:drift_beacon`, properties: {} }));
      s.act({ type: 'use', pos: beacon, face: 'south', hit: { x: 0.5, y: 0.5, z: 1 } });
      expect(inside(s, MIN, 'x', 2, 3)).toEqual(
        filled ? { [`${DRIFT_PORTAL}[axis=x]`]: 6 } : { 'minecraft:air': 6 },
      );
    }
  });

  it('travels on the 81st tick standing in the portal, not the 80th (B1179)', () => {
    const s = source(target());
    frame(s, MIN, 'x', 2, 3, SKY_STONE);
    s.travel.ignite({ pos: below(MIN), face: 'up', item: FLINT });
    const travels: TravelRequest[] = [];
    s.onTravel((travel) => travels.push(travel));
    s.player.teleport({ x: 11, y: 1, z: 10.5 });
    for (let i = 0; i < 80; i += 1) s.tick();
    expect(travels).toEqual([]);
    expect(s.travel.waiting).toMatchObject({ portalName: 'Sky Portal', ticks: 80, needed: 81 });
    s.tick();
    expect(travels).toHaveLength(1);
    expect(travels[0]).toMatchObject({
      dimension: `${NS}:sky_realm`,
      from: 'minecraft:overworld',
      arrival: 'portal',
      portal: SKY_PORTAL,
      frameBlock: SKY_STONE,
      axis: 'x',
      cooldownTicks: 10,
      factor: 1,
    });
  });

  it("centres the Nether's window on an eighth of the position (B1156: the exit near 641, 700)", () => {
    const s = source(target());
    frame(s, MIN, 'x', 2, 3, 'minecraft:gold_block');
    s.travel.ignite({ pos: below(MIN), face: 'up', item: KEY });
    // The area is a window of the Overworld whose corner puts the player at x 5000, z 5560.
    s.player.teleport({ x: 11, y: 1, z: 10.5 });
    s.travel.setPlace('minecraft:overworld', { x: 5000 - 11, y: 119, z: 5560 - 10 });
    const travels: TravelRequest[] = [];
    s.onTravel((travel) => travels.push(travel));
    for (let i = 0; i < 82; i += 1) s.tick();
    expect(travels[0]).toMatchObject({
      dimension: 'minecraft:the_nether',
      centre: { x: 625, y: 120, z: 695 },
      factor: 1 / 8,
    });
  });

  it('builds the exit of 6 portal and 14 frame blocks, with a cooldown before it takes you back', () => {
    const s = source(target());
    frame(s, MIN, 'x', 2, 3, SKY_STONE);
    s.travel.ignite({ pos: below(MIN), face: 'up', item: FLINT });
    s.player.teleport({ x: 11, y: 1, z: 10.5 });
    const travels: TravelRequest[] = [];
    s.onTravel((travel) => travels.push(travel));
    for (let i = 0; i < 82; i += 1) s.tick();
    const request = travels[0] as TravelRequest;
    // The view loads the destination's land (a flat window), then the travel arrives in it.
    s.loadGround('flat');
    const corner: WorldCorner = { x: request.centre.x - 24, y: 0, z: request.centre.z - 24 };
    const before = count(s);
    const at = s.travel.arrive(request, corner);
    const after = count(s);
    expect((after[SKY_PORTAL] ?? 0) - (before[SKY_PORTAL] ?? 0)).toBe(6);
    expect((after[SKY_STONE] ?? 0) - (before[SKY_STONE] ?? 0)).toBe(14);
    expect(s.travel.dimension).toBe(`${NS}:sky_realm`);
    expect(s.player.position).toEqual(at);
    expect(
      s.world.get({ x: Math.floor(at?.x ?? 0), y: at?.y ?? 0, z: Math.floor(at?.z ?? 0) })?.name,
    ).toBe(SKY_PORTAL);
    // Standing in the exit keeps the cooldown up (vanilla's `setAsInsidePortal`): nothing happens.
    travels.length = 0;
    for (let i = 0; i < 200; i += 1) s.tick();
    expect(travels).toEqual([]);
    expect(s.travel.cooldown).toBe(10);
    // Out of the exit for its ten ticks, then back in for the wait: it leads to the Overworld.
    const inExit = s.player.position;
    s.player.teleport({ x: inExit.x, y: inExit.y, z: inExit.z + 3 });
    for (let i = 0; i < 10; i += 1) s.tick();
    expect(s.travel.cooldown).toBe(0);
    s.player.teleport(inExit);
    for (let i = 0; i < 80; i += 1) s.tick();
    expect(travels).toEqual([]);
    s.tick();
    expect(travels[0]).toMatchObject({ dimension: 'minecraft:overworld', from: `${NS}:sky_realm` });
  });

  it('puts the player on the surface for arrival "surface", building nothing', () => {
    const s = source(target());
    frame(s, MIN, 'x', 2, 3, 'minecraft:crying_obsidian');
    const beacon = { x: MIN.x, y: MIN.y, z: MIN.z - 1 };
    s.world.set(beacon, s.catalogue.normalise({ name: `${NS}:drift_beacon`, properties: {} }));
    s.act({ type: 'use', pos: beacon, face: 'south', hit: { x: 0.5, y: 0.5, z: 1 } });
    s.player.teleport({ x: 11, y: 1, z: 10.5 });
    const travels: TravelRequest[] = [];
    s.onTravel((travel) => travels.push(travel));
    for (let i = 0; i < 82; i += 1) s.tick();
    const request = travels[0] as TravelRequest;
    expect(request.arrival).toBe('surface');
    s.loadGround('flat');
    // A stone column under the window's centre: the player arrives on top of it.
    for (let y = 0; y < 4; y += 1) {
      s.world.set(
        { x: 24, y, z: 24 },
        s.catalogue.normalise({ name: 'minecraft:stone', properties: {} }),
      );
    }
    const before = count(s);
    const at = s.travel.arrive(request, {
      x: request.centre.x - 24,
      y: 0,
      z: request.centre.z - 24,
    });
    expect(count(s)).toEqual(before);
    expect(at).toEqual({ x: 24.5, y: 4, z: 24.5 });
  });

  it("lights vanilla's obsidian frame with flint and steel, which goes to the Nether", () => {
    const s = source(target());
    frame(s, MIN, 'x', 2, 3, 'minecraft:obsidian');
    expect(s.travel.ignite({ pos: below(MIN), face: 'up', item: FLINT })).toMatchObject({
      kind: 'lit',
      portal: { id: 'minecraft:nether_portal' },
    });
    s.player.teleport({ x: 11, y: 1, z: 10.5 });
    const travels: TravelRequest[] = [];
    s.onTravel((travel) => travels.push(travel));
    for (let i = 0; i < 82; i += 1) s.tick();
    expect(travels[0]).toMatchObject({
      dimension: 'minecraft:the_nether',
      frameBlock: 'minecraft:obsidian',
    });
  });

  it('gives the same blocks back after a trip (Back)', () => {
    const s = source(target());
    frame(s, MIN, 'x', 2, 3, SKY_STONE);
    s.travel.ignite({ pos: below(MIN), face: 'up', item: FLINT });
    s.world.set(
      { x: 30, y: 0, z: 30 },
      s.catalogue.normalise({ name: 'minecraft:chest', properties: {} }),
    );
    s.world.setBlockEntity(
      { x: 30, y: 0, z: 30 },
      { Items: [{ id: 'minecraft:apple', count: 3 }] },
    );
    const keys = (): string[] =>
      [...s.world.blocks()].map(
        ({ pos, state }) => `${pos.x},${pos.y},${pos.z} ${stateKey(state)}`,
      );
    const left = keys();
    const kept = keepBlocks(s.world);
    // Away: another ground, and an exit built in it.
    s.loadGround('flat');
    s.travel.arrive(
      {
        dimension: `${NS}:sky_realm`,
        from: 'minecraft:overworld',
        centre: { x: 24, y: 5, z: 24 },
        arrival: 'portal',
        portal: SKY_PORTAL,
        portalName: 'Sky Portal',
        axis: 'x',
        frameBlock: SKY_STONE,
        cooldownTicks: 10,
        factor: 1,
      },
      { x: 0, y: 0, z: 0 },
    );
    // Back: the area left is loaded again, as a plain ground and as a window made again.
    s.loadGround('grid', kept.ground);
    restoreBlocks(s.world, kept, kept.corner, (state) => s.catalogue.normalise(state));
    expect(keys()).toEqual(left);
    expect(s.world.blockEntity({ x: 30, y: 0, z: 30 })).toEqual({
      Items: [{ id: 'minecraft:apple', count: 3 }],
    });
    s.loadGround('flat');
    restoreBlocks(s.world, kept, kept.corner, (state) => s.catalogue.normalise(state));
    expect(keys()).toEqual(left);
  });

  it('lays a kept window back by world position when the new window lies elsewhere', () => {
    const s = source(target());
    s.world.set({ x: 20, y: 3, z: 20 }, s.catalogue.normalise({ name: SKY_STONE, properties: {} }));
    const kept = keepBlocks(s.world, { x: 100, y: 0, z: 100 });
    s.loadGround('grid');
    restoreBlocks(s.world, kept, { x: 102, y: 1, z: 100 }, (state) => s.catalogue.normalise(state));
    expect(s.world.get({ x: 18, y: 2, z: 20 })?.name).toBe(SKY_STONE);
    expect([...s.world.blocks()]).toHaveLength(1);
  });
});
