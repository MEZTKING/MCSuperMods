/**
 * Land is not a change (plan brief B1093): in the game a world that is loaded or generated gives
 * its settled water and lava no fluid tick; only a real change does (a player, a command, a
 * piston, a bucket, a block breaking). So in Try it a ground loaded at once, and a generated
 * ground's later stage put in cell by cell (`LocalWorldSource.loadQuietly`, as the app's "My world
 * generation" lays its land), leaves the redstone engine's flow with nothing waiting: a sea in
 * view costs nothing a tick, its edge says nothing, and nothing moves until something real
 * changes beside it. Also: farmland, stairs and the other blocks that stand as a block hold water
 * without a line (the crop clip's watered farmland), while a block no list names that has no
 * body to stand on (a poppy) is still said.
 *
 * The cost of a tick with a sea in view is printed next to the same land without water (what a
 * tick cost before the flow existed); the bar is that the sea adds no more than noise.
 */

import type { RedstoneFacts, Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { flatGround, GroundBuilder, LocalWorldSource, type RedstoneFlow } from '../../src/index.js';
import type { BlockPos, BlockState } from '../../src/types.js';
import { FAKE_TARGET } from '../blocks/helpers.js';
import { evFiles } from '../events/helpers.js';
import { redstoneOf, targetsWith } from '../targets-with.js';

let targets: { id: string; redstone: RedstoneFacts }[] = [];

beforeAll(async () => {
  targets = (await targetsWith(redstoneOf)).map((one: Target) => ({
    id: one.id,
    redstone: one.redstone as RedstoneFacts,
  }));
});

const at = (x: number, y: number, z: number): BlockPos => ({ x, y, z });

function area(redstone: RedstoneFacts): LocalWorldSource {
  const target = { ...FAKE_TARGET, redstone } as never;
  return new LocalWorldSource({ files: evFiles({}), target, seed: 3, logLimit: 100_000 });
}

/** The flow inside the area's engine. */
function flowOf(source: LocalWorldSource): RedstoneFlow {
  return (source.redstone as unknown as { flow: RedstoneFlow }).flow;
}

/** The sea's surface (the top layer of water). */
const SEA_TOP = 10;

/**
 * A generated-looking coast: stone to y 3, a sea of water sources to {@link SEA_TOP} over the
 * whole area (so it meets every edge), and a sand island in the north-west corner up to y 12.
 * With `dry`, the same land with air in place of the water.
 */
function coast(dry = false): ReturnType<GroundBuilder['build']> {
  const ground = new GroundBuilder();
  const { size } = ground;
  for (let z = 0; z < size.z; z += 1) {
    for (let x = 0; x < size.x; x += 1) {
      for (let y = 0; y <= 3; y += 1) ground.set(x, y, z, 'minecraft:stone');
      const island = x < 16 && z < 16;
      for (let y = 4; y <= (island ? 12 : SEA_TOP); y += 1) {
        if (island) ground.set(x, y, z, 'minecraft:sand');
        else if (!dry) ground.set(x, y, z, 'minecraft:water[level=0]');
      }
    }
  }
  return ground.build();
}

/** Every cell's state name, to see that nothing moved. */
function snapshot(source: LocalWorldSource): string {
  const out: string[] = [];
  for (const { pos, state } of source.world.blocks()) {
    out.push(`${pos.x},${pos.y},${pos.z}=${state.name}${JSON.stringify(state.properties)}`);
  }
  return out.join('\n');
}

const said = (source: LocalWorldSource, words: string): boolean =>
  source.lines.some((line) => line.text.includes(words));

const EDGE = 'reach the edge of the area';

describe('land is not a change (B1093)', () => {
  it('a sea loaded as a ground waits for no fluid tick and stays still', () => {
    for (const target of targets) {
      const source = area(target.redstone);
      source.loadGround('generated', coast());
      expect(flowOf(source).waitingCount(), `${target.id} after loading`).toBe(0);
      const before = snapshot(source);
      for (let i = 0; i < 120; i += 1) {
        source.tick();
        expect(flowOf(source).waitingCount(), `${target.id} tick ${i}`).toBe(0);
      }
      expect(snapshot(source), `${target.id} nothing moved`).toBe(before);
      expect(said(source, EDGE), `${target.id} no edge line`).toBe(false);
    }
  });

  it("a generated ground's later stage put in cell by cell wakes no water", () => {
    for (const target of targets) {
      const source = area(target.redstone);
      source.loadGround('generated', coast());
      source.tick();
      const sand: BlockState = { name: 'minecraft:sand', properties: {} };
      const grass: BlockState = { name: 'minecraft:grass_block', properties: {} };
      const water = source.world.get(at(30, SEA_TOP, 30)) as BlockState;
      // The later stage: the island's shore moves, its top turns to grass, a sea cell at the edge
      // becomes sand and a sand cell beside the sea becomes water.
      const changed = source.loadQuietly(() => {
        let count = 0;
        for (let x = 0; x < 16; x += 1) {
          source.world.set(at(x, 12, 0), grass);
          source.world.set(at(x, 12, 15), null);
          count += 2;
        }
        source.world.set(at(47, SEA_TOP, 47), sand);
        source.world.set(at(16, SEA_TOP, 20), sand);
        source.world.set(at(15, SEA_TOP, 15), water);
        return count + 3;
      });
      expect(changed).toBe(35);
      expect(flowOf(source).waitingCount(), `${target.id} after the stage`).toBe(0);
      const before = snapshot(source);
      for (let i = 0; i < 60; i += 1) source.tick();
      expect(flowOf(source).waitingCount(), `${target.id} after 60 ticks`).toBe(0);
      expect(snapshot(source), `${target.id} nothing moved`).toBe(before);
      expect(said(source, EDGE), `${target.id} no edge line`).toBe(false);
    }
  });

  it('a real change beside the sea still wakes its water', () => {
    for (const target of targets) {
      const source = area(target.redstone);
      source.loadGround('generated', coast());
      source.tick();
      // A sand block of the island's shore, beside the sea, taken out (as `setblock` would).
      source.world.set(at(15, SEA_TOP, 10), null);
      expect(flowOf(source).waitingCount(), `${target.id} woken`).toBeGreaterThan(0);
      for (let i = 0; i < 20; i += 1) source.tick();
      expect(flowOf(source).waitingCount(), `${target.id} settled again`).toBe(0);
    }
  });

  it('a sea in view costs no more a tick than the same land without water', () => {
    for (const target of targets) {
      const median = (dry: boolean): number => {
        let best = Number.POSITIVE_INFINITY;
        for (let run = 0; run < 3; run += 1) {
          const source = area(target.redstone);
          source.loadGround('generated', coast(dry));
          for (let i = 0; i < 20; i += 1) source.tick();
          const times: number[] = [];
          for (let i = 0; i < 200; i += 1) {
            const started = performance.now();
            source.tick();
            times.push(performance.now() - started);
          }
          times.sort((a, b) => a - b);
          best = Math.min(best, times[times.length >> 1] as number);
        }
        return best;
      };
      median(false);
      const dry = median(true);
      const sea = median(false);
      console.log(
        `B1093 ${target.id}: a tick with a sea in view ${sea.toFixed(4)} ms at the median, the same land without water ${dry.toFixed(4)} ms`,
      );
      // The flow does nothing with nothing waiting (above); the times only show it.
      expect(sea).toBeLessThanOrEqual(dry * 2 + 0.05);
    }
  });
});

describe('blocks that stand as a block hold water quietly (B1093)', () => {
  it("the crop clip's watered farmland stays and is not said; a poppy is", () => {
    for (const target of targets) {
      const source = area(target.redstone);
      source.loadGround('flat', flatGround());
      const top = (() => {
        for (let y = source.world.sizeY - 1; y >= 0; y -= 1) {
          if (source.world.get(at(24, y, 24)) !== null) return y;
        }
        return 0;
      })();
      const farmland = source.catalogue.normalise({
        name: 'minecraft:farmland',
        properties: { moisture: '7' },
      }) as BlockState;
      const water = source.catalogue.normalise({
        name: 'minecraft:water',
        properties: { level: '0' },
      }) as BlockState;
      for (let x = 20; x <= 28; x += 1) {
        source.world.set(at(x, top, 24), farmland);
        source.world.set(at(x, top, 25), water);
      }
      for (let i = 0; i < 40; i += 1) source.tick();
      for (let x = 20; x <= 28; x += 1) {
        expect(source.world.get(at(x, top, 24))?.name, `${target.id} farmland at ${x}`).toBe(
          'minecraft:farmland',
        );
      }
      expect(said(source, 'wash the farmland'), `${target.id} farmland not said`).toBe(false);
      expect(said(source, 'Water and lava may wash'), `${target.id} nothing said`).toBe(false);

      // A poppy beside a new source: no list names it and it has no body, so it is said.
      const poppy = source.catalogue.normalise({
        name: 'minecraft:poppy',
        properties: {},
      }) as BlockState;
      source.world.set(at(10, top + 1, 10), poppy);
      source.world.set(at(11, top + 1, 10), water);
      for (let i = 0; i < 20; i += 1) source.tick();
      expect(said(source, 'Water and lava may wash'), `${target.id} the poppy is said`).toBe(true);
    }
  });
});
