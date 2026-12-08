// @vitest-environment happy-dom

/**
 * Redstone part 2 in Try it (plan brief B1085, ADR 0138 D17): obsidian and honey in the picker,
 * the readout's quasi-connectivity and push words, a part on honey where it cannot stand, the
 * "Only in Minecraft" lines that are left, frames and things drawn as boxes, a sculk sensor's
 * phases and water and lava at their levels.
 */

import type { RedstoneFacts } from '@msm/plugin-api';
import type { BlockPos, Face, RedstoneItemFrame, RedstoneThingView } from '@msm/sim';
import { afterEach, describe, expect, it } from 'vitest';
import { fluidHeight } from '../../../../src/renderer/src/tryit/fluids/flowing-look';
import {
  MOVING_COLOURS,
  PistonPass,
  pistonBoxes,
} from '../../../../src/renderer/src/tryit/redstone/piston-pass';
import { honeyWords } from '../../../../src/renderer/src/tryit/redstone/redstone-area';
import {
  FROM_ABOVE_WORDS,
  isRedstoneThing,
  ONLY_IN_MINECRAFT_LINES,
  partWords,
  pushWords,
  redstoneThings,
} from '../../../../src/renderer/src/tryit/redstone/redstone-things';
import {
  BOLT_HEIGHT,
  frameBoxes,
  sceneBoxes,
  THING_COLOURS,
  thingBoxes,
  tntFlashing,
} from '../../../../src/renderer/src/tryit/redstone/things-pass';
import { FLOATS_PER_VERTEX } from '../../../../src/renderer/src/tryit/render/particles';
import { redstoneLook } from '../../../../src/renderer/src/tryit/render/redstone-looks';
import { TryItArea, toSimFiles } from '../../../../src/renderer/src/tryit/session-source';
import { demoOutputs, TARGET } from '../tryit-fixture';

const FACTS = TARGET.redstone as RedstoneFacts;
const at = (x: number, y: number, z: number): BlockPos => ({ x, y, z });
const areas: TryItArea[] = [];

afterEach(() => {
  for (const one of areas.splice(0)) one.dispose();
});

function area(): TryItArea {
  const made = new TryItArea({
    files: toSimFiles(demoOutputs()),
    target: TARGET,
    vanillaData: null,
  });
  made.clock.pause();
  areas.push(made);
  return made;
}

function place(one: TryItArea, block: string, pos: BlockPos, face: Face = 'up'): void {
  one.act({ type: 'place', pos, face, hit: { x: 0.5, y: 0.5, z: 0.5 }, block });
}

/** The variant `properties` picks in a look's definition, as deepslate matches it. */
function modelOf(id: string, properties: Record<string, string>): string | undefined {
  const look = redstoneLook(id);
  const variants = (look?.definition.variants ?? {}) as Record<string, { model: string }>;
  for (const [key, value] of Object.entries(variants)) {
    const wanted = key === '' ? [] : key.split(',').map((one) => one.split('='));
    if (wanted.every(([k, v]) => properties[k as string] === v)) return value.model;
  }
  return undefined;
}

describe('the picker', () => {
  it('offers obsidian and honey beside the parts', () => {
    const ids = redstoneThings(FACTS).map((thing) => thing.id);
    expect(ids).toContain('minecraft:obsidian');
    expect(ids).toContain('minecraft:honey_block');
    expect(ids.indexOf('minecraft:honey_block')).toBe(ids.indexOf('minecraft:slime_block') + 1);
    expect(isRedstoneThing(FACTS, 'minecraft:obsidian')).toBe(true);
    expect(isRedstoneThing(undefined, 'minecraft:obsidian')).toBe(false);
    expect(redstoneThings(undefined)).toEqual([]);
  });
});

describe('the readout words', () => {
  const piston = { name: 'minecraft:piston', properties: { extended: 'false', facing: 'east' } };

  it('says a piston, dropper or dispenser powered from the block above it', () => {
    expect(partWords(FACTS, piston, { strength: 0, signal: 0, fromAbove: true })).toBe(
      `Piston, pulled in, ${FROM_ABOVE_WORDS}`,
    );
    const dropper = { name: 'minecraft:dropper', properties: { facing: 'up', triggered: 'false' } };
    expect(partWords(FACTS, dropper, { strength: 0, signal: 0, fromAbove: true })).toContain(
      'powered from the block above it',
    );
    expect(partWords(FACTS, dropper, { strength: 0, signal: 3, fromAbove: true })).toContain(
      'gets a signal of 3',
    );
  });

  it('says what a push carries and why it cannot move', () => {
    expect(partWords(FACTS, piston, { strength: 0, signal: 0, push: { carries: 7 } })).toBe(
      'Piston, pulled in, gets no signal, carries 7 blocks',
    );
    expect(pushWords({ carries: 1 })).toBe('carries 1 block');
    expect(pushWords({ carries: 0 })).toBeUndefined();
    expect(pushWords({ stopped: 'too_many', limit: 12 })).toBe(
      'cannot move: more than 12 blocks to push',
    );
    expect(pushWords({ stopped: 'edge' })).toContain('Keeps going in Minecraft');
    expect(pushWords({ stopped: 'will_not_move', by: 'Oak Sign', onFace: true })).toBe(
      'cannot move: the oak sign on the face it pushes stops it',
    );
    expect(pushWords({ stopped: 'will_not_move', by: 'Obsidian' })).toBe(
      'cannot move: the obsidian in the way will not move',
    );
    const out = { ...piston, properties: { ...piston.properties, extended: 'true' } };
    expect(partWords(FACTS, out, { strength: 0, signal: 15, push: { carries: 7 } })).not.toContain(
      'carries',
    );
  });

  it('says what a slime block does', () => {
    expect(
      partWords(
        FACTS,
        { name: 'minecraft:slime_block', properties: {} },
        { strength: 0, signal: 0 },
      ),
    ).toBe('Slime Block, takes the blocks touching it along when a piston moves it');
  });
});

describe('the readout in the area', () => {
  it('counts the blocks a piston would carry and names obsidian in the way', () => {
    const one = area();
    one.source.chat('/setblock 5 0 5 minecraft:piston[facing=east]');
    for (let x = 6; x <= 12; x++) one.source.chat(`/setblock ${x} 0 5 minecraft:stone`);
    one.clock.step();
    expect(one.redstone.reading(at(5, 0, 5)).push).toEqual({ carries: 7 });
    expect(one.redstone.wordsAt(at(5, 0, 5))).toContain('carries 7 blocks');
    one.source.chat('/setblock 13 0 5 minecraft:obsidian');
    one.clock.step();
    expect(one.redstone.wordsAt(at(5, 0, 5))).toContain(
      'cannot move: the obsidian in the way will not move',
    );
    for (let x = 13; x <= 18; x++) one.source.chat(`/setblock ${x} 0 5 minecraft:stone`);
    one.clock.step();
    expect(one.redstone.reading(at(5, 0, 5)).push).toEqual({
      stopped: 'too_many',
      limit: FACTS.pistons.pushLimit,
    });
  });

  it('says a piston is powered from the block above it', () => {
    const one = area();
    one.source.chat('/setblock 5 0 5 minecraft:piston[facing=east]');
    one.source.chat('/setblock 5 2 5 minecraft:redstone_block');
    one.clock.step();
    expect(one.redstone.engine.signalAt(at(5, 0, 5))).toBe(0);
    expect(one.redstone.reading(at(5, 0, 5)).fromAbove).toBe(true);
    expect(one.redstone.wordsAt(at(5, 0, 5))).toContain(FROM_ABOVE_WORDS);
  });

  it('says a part put on honey cannot stand there where the target says so', () => {
    const one = area();
    one.act({
      type: 'move',
      forward: 0,
      strafe: 0,
      jump: false,
      sneak: false,
      toggleFly: false,
      yaw: 180,
      pitch: 0,
    });
    one.clock.step();
    place(one, 'minecraft:honey_block', at(4, -1, 4));
    place(one, 'minecraft:lever', at(4, 0, 4));
    one.clock.step();
    const said = one.whatHappened.map((entry) => entry.text);
    const holds = FACTS.attached?.honeyHoldsParts;
    if (holds === false) expect(said).toContain(honeyWords('minecraft:lever'));
    else expect(said).not.toContain(honeyWords('minecraft:lever'));
  });
});

describe('what is left only in Minecraft', () => {
  it('no longer says that items, arrows, lit TNT, lightning or burning out happen only there', () => {
    expect(ONLY_IN_MINECRAFT_LINES.torch).toBeUndefined();
    for (const line of Object.values(ONLY_IN_MINECRAFT_LINES)) {
      expect(line).not.toMatch(/they are things, not blocks/);
      expect(line).not.toMatch(/^lit TNT and its explosion/);
      expect(line).not.toMatch(/^lightning striking a lightning rod/);
    }
    expect(ONLY_IN_MINECRAFT_LINES.tnt).toMatch(/explodes here/);
    expect(ONLY_IN_MINECRAFT_LINES.button).toMatch(/sideways/);
  });
});

describe('frames and things drawn', () => {
  const frame: RedstoneItemFrame = {
    pos: { x: 3, y: 1, z: 4 },
    facing: 'north',
    item: 'minecraft:stone',
    rotation: 2,
  };

  it('lays a frame flat on the face it hangs against, the item in front and its turn marked', () => {
    const boxes = frameBoxes(frame);
    expect(boxes).toHaveLength(3);
    const border = boxes[0];
    // Facing north, it hangs on the block to the south: the cell's south face, z 5.
    expect(border?.max.z).toBeCloseTo(5);
    expect(border?.min.z).toBeCloseTo(5 - 1 / 16);
    expect(border?.rgba).toEqual(THING_COLOURS.frame);
    expect(frameBoxes({ pos: frame.pos, facing: frame.facing, rotation: 0 })).toHaveLength(1);
    // A different turn puts its mark elsewhere.
    expect(frameBoxes({ ...frame, rotation: 6 })[2]?.min.x).not.toBeCloseTo(boxes[2]?.min.x ?? 0);
  });

  it('flashes lit TNT, draws a bolt up the area, an item small', () => {
    expect(tntFlashing(80)).toBe(true);
    expect(tntFlashing(75)).toBe(false);
    expect(tntFlashing(undefined)).toBe(false);
    const tnt: RedstoneThingView = {
      id: 't',
      kind: 'tnt',
      pos: { x: 2.5, y: 1, z: 2.5 },
      box: [2.01, 1, 2.01, 2.99, 1.98, 2.99],
      still: true,
      fuseLeft: 80,
    };
    expect(thingBoxes(tnt)[0]?.rgba).toEqual(THING_COLOURS.tntFlash);
    expect(thingBoxes({ ...tnt, fuseLeft: 75 })[0]?.rgba).toEqual(THING_COLOURS.tnt);
    const bolt = thingBoxes({ ...tnt, id: 'b', kind: 'lightning_bolt', box: [2, 1, 2, 3, 1, 3] });
    expect(bolt[0]?.max.y).toBe(1 + BOLT_HEIGHT);
    const item = thingBoxes({ ...tnt, id: 'i', kind: 'item', box: [2.4, 1, 2.4, 2.6, 1.25, 2.6] });
    expect((item[0]?.max.x ?? 0) - (item[0]?.min.x ?? 0)).toBeCloseTo(0.25);
    expect(sceneBoxes([frame], [tnt])).toHaveLength(4);
  });

  it('draws frames and things through the piston pass with no piston moving', () => {
    const drawn: number[] = [];
    const pass = new PistonPass({
      white: {} as WebGLTexture,
      draw: (_clip, vertices) => drawn.push(vertices.length / FLOATS_PER_VERTEX),
    });
    const none = { pistons: () => [], get: () => null, ticks: 2 };
    expect(pass.draw(none, [], 1)).toBe(0);
    expect(pass.draw({ ...none, frames: () => [frame], things: () => [] }, [], 1)).toBe(3);
    expect(drawn).toEqual([3 * 36]);
  });

  it('slides slime, honey and obsidian in their own colours', () => {
    const boxes = pistonBoxes(
      {
        piston: { x: 0, y: 0, z: 0 },
        extending: true,
        blocks: [
          {
            from: { x: 1, y: 0, z: 0 },
            to: { x: 2, y: 0, z: 0 },
            state: { name: 'minecraft:slime_block', properties: {} },
          },
          {
            from: { x: 1, y: 1, z: 0 },
            to: { x: 2, y: 1, z: 0 },
            state: { name: 'minecraft:honey_block', properties: {} },
          },
        ],
        progress: 0.5,
      },
      0.5,
      'east',
    );
    expect(boxes[0]?.rgba).toEqual(MOVING_COLOURS['minecraft:slime_block']);
    expect(boxes[1]?.rgba).toEqual(MOVING_COLOURS['minecraft:honey_block']);
    expect(boxes[0]?.min.x).toBeCloseTo(1.5);
  });
});

describe('looks', () => {
  it('shows a sculk sensor listening, on and cooling down', () => {
    for (const id of ['minecraft:sculk_sensor', 'minecraft:calibrated_sculk_sensor']) {
      const quiet = modelOf(id, { sculk_sensor_phase: 'inactive', power: '0' });
      const on = modelOf(id, { sculk_sensor_phase: 'active', power: '9' });
      const cooling = modelOf(id, { sculk_sensor_phase: 'cooldown', power: '0' });
      expect(new Set([quiet, on, cooling]).size).toBe(3);
    }
  });

  it('draws water and lava at their levels, a source and a falling column whole', () => {
    expect(fluidHeight(1)).toBeCloseTo((7 / 9) * 16);
    expect(fluidHeight(7)).toBeCloseTo((1 / 9) * 16);
    expect(fluidHeight(8)).toBe(16);
    for (const id of ['minecraft:water', 'minecraft:lava']) {
      const look = redstoneLook(id);
      expect(look).not.toBeNull();
      const source = modelOf(id, { level: '0' }) as string;
      const one = modelOf(id, { level: '1' }) as string;
      const seven = modelOf(id, { level: '7' }) as string;
      const falling = modelOf(id, { level: '8' }) as string;
      expect(new Set([source, one, seven, falling]).size).toBe(4);
      const top = (model: string): number => {
        const elements = (look?.models[model]?.elements ?? []) as { to: number[] }[];
        return Math.max(...elements.map((element) => element.to[1] as number));
      };
      expect(top(source)).toBe(16);
      expect(top(falling)).toBe(16);
      // A flowing level keeps an unseen whole cube (so the faces between cells are culled) and
      // draws its water at its height.
      const elements = (look?.models[seven]?.elements ?? []) as { to: number[] }[];
      expect(elements.map((element) => element.to[1])).toEqual([16, fluidHeight(7)]);
    }
  });
});
