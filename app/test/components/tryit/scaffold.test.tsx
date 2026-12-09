/**
 * B1160's scaffold in the view: the measured facts loaded once per target and handed to the
 * source, and every seam the later waves fill in place with today's behaviour (nothing drawn,
 * nothing heard, nothing travels).
 */
import type { Target } from '@msm/plugin-api';
import { NO_STATE_FACTS, type PreviewFactsShape } from '@msm/sim';
import { describe, expect, it, vi } from 'vitest';
import { LightPanel } from '../../../src/renderer/src/tryit/panels/LightPanel';
import { SoundsPanel } from '../../../src/renderer/src/tryit/panels/SoundsPanel';
import { TravelBar } from '../../../src/renderer/src/tryit/panels/TravelBar';
import { WornSlots } from '../../../src/renderer/src/tryit/panels/WornSlots';
import { TryItAtlas } from '../../../src/renderer/src/tryit/render/atlas';
import { drawHeld } from '../../../src/renderer/src/tryit/render/held';
import { lightPass } from '../../../src/renderer/src/tryit/render/light';
import { type AfterMobsPass, drawPlayers } from '../../../src/renderer/src/tryit/render/players';
import {
  previewFactsOf,
  TryItArea,
  toSimFiles,
} from '../../../src/renderer/src/tryit/session-source';
import { followTravel } from '../../../src/renderer/src/tryit/travel';
import { treeGrowerFor } from '../../../src/renderer/src/tryit/trees';
import { useTryItStore } from '../../../src/renderer/src/tryit/tryit-store';
import { demoOutputs, TARGET } from './tryit-fixture';

/** The smallest facts: one glowing block. */
const FACTS: PreviewFactsShape = {
  blockStates: {
    shapes: [[], [[0, 0, 0, 16, 16, 16]]],
    blocks: {
      'minecraft:glowstone': {
        properties: [],
        defaultState: 0,
        collision: 1,
        outline: 1,
        lightEmission: 15,
        lightBlock: 15,
        flags: 0,
        soundType: 'glass',
      },
    },
  },
  surfaces: {},
  offsets: {},
  soundTypes: { glass: { volume: 1, pitch: 1 } },
  mobLife: {
    hand: { damage: 1, attackSpeed: 4 },
    hurtTicks: 10,
    removeAfterDeathTicks: 20,
    cooldownFloor: 0.2,
    items: {},
  },
  fuel: {},
  light: { max: 15, skyFull: 15 },
};

const glowstone = { name: 'minecraft:glowstone', properties: {} };

// The real target carries `loadPreviewFacts` since B1158 (non-enumerable, so a spread drops it).
const BARE = { ...TARGET } as Target;

describe('the measured facts in the view (B1160)', () => {
  it('loads them once per target and hands them to the source', async () => {
    const loadPreviewFacts = vi.fn(async () => FACTS);
    const target = { ...TARGET, loadPreviewFacts } as Target;
    const area = new TryItArea({ files: toSimFiles(demoOutputs()), target });
    await area.loadStateFacts();
    await previewFactsOf(target);
    expect(loadPreviewFacts).toHaveBeenCalledTimes(1);
    expect(area.source.catalogue.lightOf(glowstone)).toBe(15);
    // A new target without them takes them away.
    area.setFiles(area.files, BARE);
    await area.loadStateFacts();
    expect(area.source.stateFacts).toBe(NO_STATE_FACTS);
    area.dispose();
  });

  it('keeps its own answers when a target has none or cannot load them', async () => {
    expect(await previewFactsOf(BARE)).toBeUndefined();
    const failing = {
      ...TARGET,
      loadPreviewFacts: () => Promise.reject(new Error('no chunk')),
    } as Target;
    expect(await previewFactsOf(failing)).toBeUndefined();
  });
});

describe('the view seams (B1160)', () => {
  it('starts Light and Sounds on, and the stubs draw, show and do nothing', async () => {
    const state = useTryItStore.getState();
    expect(state.light).toBe(true);
    expect(state.sounds).toBe(true);
    state.setLight(false);
    expect(useTryItStore.getState().light).toBe(false);
    state.setLight(true);

    const area = new TryItArea({ files: toSimFiles(demoOutputs()), target: TARGET });
    const props = { area, onChanged: () => {} };
    expect(LightPanel(props)).toBeNull();
    expect(SoundsPanel(props)).toBeNull();
    expect(WornSlots(props)).toBeNull();
    expect(TravelBar(props)).toBeNull();
    expect(lightPass({ meshes: [], on: true })).toBe(0);
    const image = { width: 16, height: 16, data: new Uint8ClampedArray(1024) } as ImageData;
    expect(new TryItAtlas(image).tick(1000)).toBe(false);
    const pass = { mobs: null, partialTick: 0 } as unknown as AfterMobsPass;
    expect(drawPlayers(pass) + drawHeld(pass)).toBe(0);
    expect(treeGrowerFor(area)).toBeUndefined();
    const stop = followTravel(area);
    stop();
    await expect(
      area.requestGeneratedWindow({ dimension: 'minecraft:overworld' }, { x: 0, z: 0 }),
    ).rejects.toThrow('no generated land');
    area.dispose();
  });
});
