import { describe, expect, it } from 'vitest';
import {
  type DesignerLayer,
  DesignerMapDriver,
  keepLayers,
  planFor,
  THROTTLE_MS,
} from '../../src/renderer/src/studios/world-designer/map-requests';
import type {
  SampleQuery,
  TerrainClient,
  WorldSummary,
} from '../../src/renderer/src/terrain/client';
import { manualClock } from './clock';

const SUMMARY = {
  generator: 'noise',
  minY: -64,
  height: 384,
  seaLevel: 63,
  biomesKnown: true,
  seed: '1',
  unsupported: [],
} as unknown as WorldSummary;

/** A client that answers at once and records what was asked, with the clock's time. */
function fakeClient(clock: { now(): number }) {
  const asked: { lane: string; query: SampleQuery; at: number }[] = [];
  let worlds = 0;
  const client = {
    worldHash: null as string | null,
    async setWorld() {
      worlds += 1;
      client.worldHash = `w${worlds}`;
      return SUMMARY;
    },
    async sample(lane: string, query: SampleQuery) {
      asked.push({ lane, query, at: clock.now() });
      const region = query.region as { width: number; depth: number; step: number };
      const cells = Math.ceil(region.width / region.step) * Math.ceil(region.depth / region.step);
      return {
        pass: 'fine',
        data:
          query.type === 'biomes'
            ? { palette: ['minecraft:plains'], cells: new Uint16Array(cells) }
            : new Int16Array(cells),
      };
    },
    cancel() {},
  };
  return { client: client as unknown as TerrainClient, asked };
}

async function settle(): Promise<void> {
  for (let i = 0; i < 30; i += 1) await Promise.resolve();
}

describe('World designer requests (B926)', () => {
  it('plans a drag at Height step 32 and a release at 16, then the full pass', () => {
    expect(planFor('drag', 'msm', 4)).toEqual([
      { type: 'biomes', step: 16, stage: 'coarse', bands: 1 },
      { type: 'heights', step: 32, stage: 'coarse', bands: 1 },
    ]);
    expect(planFor('release', 'msm', 4)).toEqual([
      { type: 'biomes', step: 16, stage: 'coarse', bands: 1 },
      { type: 'heights', step: 16, stage: 'coarse', bands: 1 },
      { type: 'biomes', step: 4, stage: 'full', bands: 1 },
      { type: 'heights', step: 8, stage: 'full', bands: 4 },
    ]);
    expect(planFor('drag', 'msm', 4, 'side_cut')).toEqual([]);
  });

  it("asks for the biomes only while dragging on Minecraft's land", () => {
    expect(planFor('drag', 'minecraft', 4).map((pass) => pass.type)).toEqual(['biomes']);
    expect(planFor('release', 'minecraft', 4).map((pass) => pass.type)).toContain('heights');
  });

  it('sends a drag round at most every 100 ms, the newest values last, and a release at once', async () => {
    const clock = manualClock();
    const { client, asked } = fakeClient(clock);
    const prepared: unknown[] = [];
    const driver = new DesignerMapDriver(
      {
        client,
        clock,
        async prepare(data) {
          prepared.push(data);
          return {
            spec: {} as never,
            filesHash: JSON.stringify(data),
            vanillaKey: null,
            land: 'msm',
          };
        },
        onWorld() {},
        onLayer() {},
        onDrawing() {},
        onError() {},
      },
      { x: 0, z: 0, zoom: 4, mode: 'biomes' },
    );
    for (let value = 1; value <= 10; value += 1) {
      driver.push({ value }, 'drag');
      await settle();
      clock.advance(25);
    }
    await settle();
    const drags = asked.filter((entry) => entry.query.type === 'heights');
    expect(drags.length).toBeGreaterThanOrEqual(2);
    expect(drags.every((entry) => (entry.query.region as { step: number }).step === 32)).toBe(true);
    for (let i = 1; i < drags.length; i += 1) {
      expect((drags[i]?.at ?? 0) - (drags[i - 1]?.at ?? 0)).toBeGreaterThanOrEqual(THROTTLE_MS);
    }
    expect(drags.every((entry) => entry.query.once === true)).toBe(true);
    asked.length = 0;
    driver.push({ value: 11 }, 'release');
    await settle();
    expect(prepared.at(-1)).toEqual({ value: 11 });
    const steps = asked
      .filter((entry) => entry.query.type === 'heights')
      .map((entry) => (entry.query.region as { step: number }).step);
    expect(steps[0]).toBe(16);
    expect(steps.slice(1)).toEqual([8, 8, 8, 8]);
    driver.dispose();
  });

  it('keeps the last Height under a newer world while only the biomes are redrawn', () => {
    const region = { x0: 0, z0: 0, width: 64, depth: 64, step: 16 };
    const layer = (kind: 'biomes' | 'heights', world: string, step = 16): DesignerLayer => ({
      kind,
      world,
      pass: 'fine',
      stage: 'full',
      phase: 'release',
      region: { ...region, step },
    });
    let kept = keepLayers([], layer('heights', 'a', 8));
    kept = keepLayers(kept, layer('biomes', 'a'));
    kept = keepLayers(kept, layer('biomes', 'b'));
    expect(kept.map((entry) => `${entry.kind}:${entry.world}`)).toEqual(['heights:a', 'biomes:b']);
    kept = keepLayers(kept, layer('heights', 'b', 32));
    expect(kept.filter((entry) => entry.kind === 'heights').map((entry) => entry.world)).toEqual([
      'b',
    ]);
  });
});
