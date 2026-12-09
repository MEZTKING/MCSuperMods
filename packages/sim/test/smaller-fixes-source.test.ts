/**
 * The smaller fixes of B1174 (ADR 0147 D14) through the local source: a click is placed with the
 * look of the frame it was made in, opening a door is a line in What happened, a vanilla double
 * chest opens with six rows, and a script's `block.place` names where a candle, a slab or a block
 * of the twenty types really goes.
 */
import type { PreviewFacts, Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { LocalWorldSource } from '../src/index.js';
import { testFiles } from './blocks/helpers.js';
import { builtInTargets } from './lower-fixture.js';
import { scriptedArea, scriptFiles } from './script/helpers.js';

const UP = { x: 0.5, y: 1, z: 0.5 };
const floor = (x: number, z: number) => ({ x, y: -1, z });

let target: Target;
let facts: PreviewFacts;

beforeAll(async () => {
  target = (await builtInTargets())[0] as Target;
  facts = await (target.loadPreviewFacts?.() as Promise<PreviewFacts>);
}, 120_000);

/** The block test project with a candle of the twenty types. */
function projectFiles(): Map<string, string> {
  return testFiles({ 'msm/test/block/candle.json': { format: 1, type: 'candle' } });
}

function area(): LocalWorldSource {
  return new LocalWorldSource({ files: projectFiles(), target, seed: 4, chance: 'always' });
}

describe("a click's own look", () => {
  it("places a block facing the way the click's frame looked, then the player's again", () => {
    const s = area();
    // The player looks south (yaw 0) since the last move; the click was made looking west.
    s.setClickLook({ yaw: 90, pitch: 0 });
    s.act({ type: 'place', pos: floor(10, 10), face: 'up', hit: UP, block: 'test:furnace' });
    expect(s.world.get({ x: 10, y: 0, z: 10 })?.properties.facing).toBe('east');
    s.act({ type: 'place', pos: floor(12, 12), face: 'up', hit: UP, block: 'test:furnace' });
    expect(s.world.get({ x: 12, y: 0, z: 12 })?.properties.facing).toBe('north');
  });

  it('is dropped by a move, so a later click does not take it', () => {
    const s = area();
    s.setClickLook({ yaw: 90, pitch: 0 });
    s.act({
      type: 'move',
      forward: 0,
      strafe: 0,
      jump: false,
      sneak: false,
      toggleFly: false,
      yaw: 0,
      pitch: 0,
    });
    s.act({ type: 'place', pos: floor(10, 10), face: 'up', hit: UP, block: 'test:furnace' });
    expect(s.world.get({ x: 10, y: 0, z: 10 })?.properties.facing).toBe('north');
  });
});

describe('doors in What happened', () => {
  it('a project door and a vanilla door say they opened and closed', () => {
    const s = area();
    s.act({ type: 'use', pos: floor(5, 5), face: 'up', hit: UP, item: 'test:door' });
    s.act({ type: 'use', pos: { x: 5, y: 0, z: 5 }, face: 'north', hit: UP });
    expect(s.lines.at(-1)?.text).toBe('You opened Oak-ish Door.');
    s.act({ type: 'use', pos: { x: 5, y: 0, z: 5 }, face: 'north', hit: UP });
    expect(s.lines.at(-1)?.text).toBe('You closed Oak-ish Door.');
    s.world.set(
      { x: 8, y: 0, z: 8 },
      { name: 'minecraft:oak_trapdoor', properties: { open: 'false', facing: 'north' } },
    );
    s.act({ type: 'use', pos: { x: 8, y: 0, z: 8 }, face: 'up', hit: UP });
    expect(s.world.get({ x: 8, y: 0, z: 8 })?.properties.open).toBe('true');
    expect(s.lines.map((line) => line.text)).toContain('You opened Oak Trapdoor.');
  });
});

describe('a vanilla double chest', () => {
  it('opens as one screen of six rows', () => {
    const s = area();
    s.world.set(
      { x: 6, y: 0, z: 6 },
      { name: 'minecraft:chest', properties: { facing: 'north', type: 'left' } },
    );
    s.world.set(
      { x: 7, y: 0, z: 6 },
      { name: 'minecraft:chest', properties: { facing: 'north', type: 'right' } },
    );
    s.act({ type: 'use', pos: { x: 6, y: 0, z: 6 }, face: 'north', hit: UP });
    const spec = s.screen?.spec;
    expect(spec?.kind === 'container' && spec.rows).toBe(6);
  });
});

describe("a script's block.place", () => {
  const files = (): Map<string, string> =>
    new Map([
      ...projectFiles(),
      ...scriptFiles({
        where: `import { msm } from "msm:runtime";
msm.events.on("block.place", (e) => {
  e.player.sendMessage("Placing at " + e.pos);
});`,
      }),
    ]);

  it('names the clicked block for a candle added to it and a slab doubled in place', () => {
    const { source, texts } = scriptedArea(files(), target);
    source.act({ type: 'place', pos: floor(5, 5), face: 'up', hit: UP, block: 'test:candle' });
    expect(texts()).toContain('The script t:where says to you: "Placing at 5, 0, 5"');
    const from = texts().length;
    source.act({
      type: 'place',
      pos: { x: 5, y: 0, z: 5 },
      face: 'up',
      hit: UP,
      block: 'test:candle',
    });
    expect(texts(from)).toContain('The script t:where says to you: "Placing at 5, 0, 5"');
    expect(source.world.get({ x: 5, y: 0, z: 5 })?.properties.candles).toBe('2');
    source.act({ type: 'place', pos: floor(8, 8), face: 'up', hit: UP, block: 'test:slab' });
    const next = texts().length;
    source.act({
      type: 'place',
      pos: { x: 8, y: 0, z: 8 },
      face: 'up',
      hit: UP,
      block: 'test:slab',
    });
    expect(texts(next)).toContain('The script t:where says to you: "Placing at 8, 0, 8"');
    expect(source.world.get({ x: 8, y: 0, z: 8 })?.properties.type).toBe('double');
  });
});

describe('the twenty types replace what the game replaces', () => {
  it('a candle clicked on grass takes the grass cell; a script hears that cell', () => {
    const { source, texts } = scriptedArea(
      new Map([
        ...projectFiles(),
        ...scriptFiles({
          where: `import { msm } from "msm:runtime";
msm.events.on("block.place", (e) => {
  e.player.sendMessage("Placing at " + e.pos);
});`,
        }),
      ]),
      target,
    );
    source.setStateFacts(facts);
    const grass = { x: 5, y: 0, z: 5 };
    source.world.set(grass, { name: 'minecraft:short_grass', properties: {} });
    source.act({ type: 'place', pos: grass, face: 'up', hit: UP, block: 'test:candle' });
    expect(source.world.get(grass)?.name).toBe('test:candle');
    expect(texts()).toContain('The script t:where says to you: "Placing at 5, 0, 5"');
  });
});
