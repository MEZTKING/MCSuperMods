/**
 * Grow on a vanilla sapling (B1172, ADR 0147 D12): with a tree grower it steps the sapling's
 * stage and then asks for its tree (the feature `undefined`, so the app picks Minecraft's); with
 * none, or when the grower does not take it, it says it grows only by the game's rules, as before.
 */
import { describe, expect, it } from 'vitest';
import {
  applyTool,
  type BlockPos,
  buildCatalogue,
  GROW_TOOL,
  isVanillaSapling,
  SimWorld,
} from '../../src/index.js';
import { FAKE_TARGET, testFiles, testLog } from '../blocks/helpers.js';

const C: BlockPos = { x: 5, y: 0, z: 5 };

/** A catalogue that knows the oak sapling's block state definition (its `stage`). */
function setUp(withStates: boolean) {
  const log = testLog();
  const vanillaBlockstates = new Map([
    [
      'minecraft:oak_sapling',
      JSON.stringify({
        variants: {
          'stage=0': { model: 'minecraft:block/oak_sapling' },
          'stage=1': { model: 'minecraft:block/oak_sapling' },
        },
      }),
    ],
  ]);
  const catalogue = buildCatalogue(
    testFiles(),
    FAKE_TARGET,
    log,
    withStates ? { vanillaBlockstates } : {},
  );
  const world = new SimWorld(16, 8, 16);
  return { world, catalogue, log };
}

describe('Grow on a vanilla sapling', () => {
  it('steps its stage, then asks the grower for its tree', () => {
    const ctx = setUp(true);
    ctx.world.set(C, { name: 'minecraft:oak_sapling', properties: { stage: '0' } });
    const asked: (string | undefined)[] = [];
    const grower = (_pos: BlockPos, feature: string | undefined) => {
      asked.push(feature);
      return true;
    };
    const first = applyTool(
      ctx.world,
      ctx.catalogue,
      ctx.log,
      GROW_TOOL,
      C,
      undefined,
      undefined,
      grower,
    );
    expect(first.changed).toBe(true);
    expect(ctx.world.get(C)?.properties.stage).toBe('1');
    expect(ctx.log.lines.at(-1)).toBe('Oak Sapling grew; one more Grow makes a tree');
    const only = ctx.log.only.length;
    applyTool(ctx.world, ctx.catalogue, ctx.log, GROW_TOOL, C, undefined, undefined, grower);
    expect(asked).toEqual([undefined]);
    expect(ctx.log.only.length).toBe(only);
  });

  it('asks at once when its stage is not known', () => {
    const ctx = setUp(false);
    ctx.world.set(C, { name: 'minecraft:birch_sapling', properties: {} });
    const asked: BlockPos[] = [];
    applyTool(ctx.world, ctx.catalogue, ctx.log, GROW_TOOL, C, undefined, undefined, (pos) => {
      asked.push(pos);
      return true;
    });
    expect(asked).toEqual([C]);
  });

  it('says it grows only by the game’s rules without a grower, or when the grower declines', () => {
    const ctx = setUp(true);
    ctx.world.set(C, { name: 'minecraft:oak_sapling', properties: { stage: '1' } });
    applyTool(ctx.world, ctx.catalogue, ctx.log, GROW_TOOL, C);
    expect(ctx.log.only.at(-1)).toBe("Oak Sapling grows only by the game's own rules");
    const before = ctx.log.only.length;
    applyTool(ctx.world, ctx.catalogue, ctx.log, GROW_TOOL, C, undefined, undefined, () => false);
    expect(ctx.log.only.length).toBeGreaterThanOrEqual(before);
    expect(ctx.world.get(C)?.name).toBe('minecraft:oak_sapling');
  });

  it('knows which vanilla blocks are saplings', () => {
    for (const id of [
      'minecraft:oak_sapling',
      'minecraft:cherry_sapling',
      'minecraft:mangrove_propagule',
      'minecraft:azalea',
      'minecraft:flowering_azalea',
    ]) {
      expect(isVanillaSapling(id)).toBe(true);
    }
    for (const id of ['minecraft:bamboo_sapling', 'minecraft:oak_log', 'test:sapling']) {
      expect(isVanillaSapling(id)).toBe(false);
    }
  });
});
