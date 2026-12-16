// @vitest-environment happy-dom
/**
 * B1164: Minecraft's sounds in Try it (ADR 0147 D8 as amended by A2), with a fake sound out and a
 * fake asset store: the effects play vanilla events flat by `sounds.json`, the connected area
 * sounds placing, doors and footsteps by the measured facts, and the **Sounds** switch.
 */
import type { Json, Target } from '@msm/plugin-api';
import type { SimEffect } from '@msm/sim';
import { builtInTargets } from '@msm/targets';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SoundSourcesProvider } from '../../../../src/renderer/src/audio/provider';
import type { VanillaSoundReader } from '../../../../src/renderer/src/audio/vanilla-sounds';
import {
  MAX_SOUNDS_PER_TICK,
  NO_FOLDER_SOUND_NOTE,
  SOUNDS_OFF_NOTE,
  TryItEffects,
  vanillaCaption,
} from '../../../../src/renderer/src/tryit/effects';
import {
  SOUNDS_NEED_FOLDER_TEXT,
  SoundsPanel,
} from '../../../../src/renderer/src/tryit/panels/SoundsPanel';
import { TryItArea, toSimFiles } from '../../../../src/renderer/src/tryit/session-source';
import { TryItSounds } from '../../../../src/renderer/src/tryit/sounds/connect';
import {
  useSoundCandidates,
  vanillaUseSoundNamer,
} from '../../../../src/renderer/src/tryit/sounds/names';
import { useTryItStore } from '../../../../src/renderer/src/tryit/tryit-store';
import { demoOutputs, TARGET } from '../tryit-fixture';

/** A small `sounds.json` of the events the tests play. */
const SOUNDS_JSON: Json = {
  'block.stone.place': { sounds: ['dig/stone1'] },
  'block.stone.break': { sounds: ['dig/stone1'] },
  'block.stone.step': { sounds: ['step/stone1'] },
  'block.anvil.place': { sounds: ['random/anvil_land'] },
  'block.metal.place': { sounds: ['dig/metal1'] },
  'block.wooden_door.open': { sounds: [{ name: 'random/door_open', volume: 0.9 }] },
  'block.wooden_door.close': { sounds: ['random/door_close'] },
  'block.iron_door.open': { sounds: ['block/iron_door/open1'] },
  'block.cherry_wood_door.open': { sounds: ['block/cherry_wood_door/open1'] },
  'block.nether_wood_door.open': { sounds: ['block/nether_wood_door/open1'] },
  'block.copper_trapdoor.open': { sounds: ['block/copper_trapdoor/open1'] },
  'block.fence_gate.open': { sounds: ['block/fence_gate/open1'] },
  'block.cherry_wood_fence_gate.open': { sounds: ['block/cherry_wood_fence_gate/open1'] },
  'block.chest.open': { sounds: ['block/chest/open'] },
  'block.shulker_box.open': { sounds: ['block/shulker_box/open'] },
  'block.lever.click': { sounds: ['random/click'] },
};

/** A fake asset store; `null` for no Minecraft folder. */
function fakeReader(json: Json | null = SOUNDS_JSON): VanillaSoundReader & { reads: string[] } {
  const reads: string[] = [];
  return {
    reads,
    available: async () => json !== null,
    soundsJson: async () => json,
    file: async (key) => {
      reads.push(key);
      return json === null ? null : new Uint8Array([1, 2, 3]);
    },
  };
}

interface Played {
  key: string;
  volume: number;
  pitch: number;
}

function fakeOut() {
  const played: Played[] = [];
  return {
    played,
    out: {
      play: (key: string, _b: Uint8Array, volume: number, pitch: number) =>
        played.push({ key, volume, pitch }),
    },
  };
}

/** Lets the reads settle. */
const settle = async () => {
  for (let i = 0; i < 5; i += 1) await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
};

function effectsWith(reader: VanillaSoundReader | null) {
  let tick = 0;
  const { played, out } = fakeOut();
  const effects = new TryItEffects({
    files: new Map(),
    now: () => tick,
    listener: () => ({ x: 0, y: 0, z: 0 }),
    audio: out,
  });
  effects.setVanillaSounds(reader);
  return {
    effects,
    played,
    next() {
      tick += 1;
    },
  };
}

const sound = (id: string, extra: Partial<SimEffect> = {}): SimEffect => ({
  kind: 'sound',
  id,
  position: { x: 1, y: 0, z: 1 },
  ...extra,
});

afterEach(() => {
  cleanup();
  useTryItStore.getState().setSounds(true);
});

describe("Minecraft's sounds in the effects (B1164)", () => {
  it('plays an event from the asset store, flat, at its volume and pitch', async () => {
    const { effects, played } = effectsWith(fakeReader());
    effects.sound(sound('minecraft:block.stone.place', { volume: 1, pitch: 1 }));
    effects.sound(
      sound('minecraft:block.anvil.place', {
        volume: 0.3,
        pitch: 1,
        position: { x: 9, y: 0, z: 0 },
      }),
    );
    effects.sound(sound('minecraft:block.metal.place', { volume: 1, pitch: 1.5 }));
    await settle();
    expect(played).toEqual([
      { key: 'minecraft/sounds/dig/stone1.ogg', volume: 1, pitch: 1 },
      // Flat: 9 blocks away an anvil is still at its type's 0.3.
      { key: 'minecraft/sounds/random/anvil_land.ogg', volume: 0.3, pitch: 1 },
      { key: 'minecraft/sounds/dig/metal1.ogg', volume: 1, pitch: 1.5 },
    ]);
    expect(effects.captions.map((c) => [c.text, c.played])).toEqual([
      ['Stone: placed', true],
      ['Anvil: placed', true],
      ['Metal: placed', true],
    ]);
  });

  it('keeps the empty event, an unknown event and a far sound silent', async () => {
    const { effects, played } = effectsWith(fakeReader());
    effects.sound(sound('minecraft:intentionally_empty'));
    effects.sound(sound('minecraft:block.not_in_this_version.place'));
    effects.sound(sound('minecraft:block.stone.place', { position: { x: 40, y: 0, z: 0 } }));
    await settle();
    expect(played).toEqual([]);
    expect(effects.captions).toEqual([]);
  });

  it('shows a caption saying so without the Minecraft folder', async () => {
    const reader = fakeReader(null);
    const { effects, played } = effectsWith(reader);
    effects.sound(sound('minecraft:block.stone.place'));
    await settle();
    expect(played).toEqual([]);
    expect(reader.reads).toEqual([]);
    expect(effects.captions).toEqual([
      expect.objectContaining({ text: 'Stone: placed', played: false, note: NO_FOLDER_SOUND_NOTE }),
    ]);
  });

  it('tells the area when a caption comes after its tick, so a paused clock shows it', async () => {
    const late: number[] = [];
    for (const json of [SOUNDS_JSON, null]) {
      const effects = new TryItEffects({
        files: new Map(),
        now: () => 0,
        listener: () => ({ x: 0, y: 0, z: 0 }),
        onLateChange: () => late.push(effects.captions.length),
      });
      effects.setVanillaSounds(fakeReader(json));
      effects.sound(sound('minecraft:block.stone.place'));
      expect(effects.captions).toEqual([]);
      await settle();
      expect(effects.captions).toHaveLength(1);
    }
    // Once with the folder set up and once without, each after its caption was there.
    expect(late).toEqual([1, 1]);
  });

  it('plays nothing with Sounds off, and at most eight sounds a tick', async () => {
    const { effects, played, next } = effectsWith(fakeReader());
    effects.setMuted(true);
    effects.sound(sound('minecraft:block.stone.place'));
    await settle();
    expect(played).toEqual([]);
    expect(effects.captions[0]).toEqual(
      expect.objectContaining({ played: false, note: SOUNDS_OFF_NOTE }),
    );
    effects.setMuted(false);
    next();
    for (let i = 0; i < 12; i += 1) effects.sound(sound('minecraft:block.stone.step'));
    await settle();
    expect(played).toHaveLength(MAX_SOUNDS_PER_TICK);
    next();
    effects.sound(sound('minecraft:block.stone.step'));
    await settle();
    expect(played).toHaveLength(MAX_SOUNDS_PER_TICK + 1);
  });

  it('says sounds in plain words', () => {
    expect(vanillaCaption('minecraft:block.wooden_door.open')).toBe('Wooden door: opens');
    expect(vanillaCaption('minecraft:entity.cow.ambient')).toBe('Cow: calls');
    expect(vanillaCaption('minecraft:ui.toast')).toBe('Toast');
  });
});

describe("use sounds named from the user's sounds.json", () => {
  const events = new Set(Object.keys(SOUNDS_JSON as Record<string, Json>));
  const name = vanillaUseSoundNamer(() => events);
  it('finds each material its own event, else the wooden or metal one', () => {
    expect(
      name({ family: 'door', block: 'minecraft:oak_door', material: 'oak', action: 'open' }),
    ).toBe('minecraft:block.wooden_door.open');
    expect(
      name({ family: 'door', block: 'minecraft:iron_door', material: 'iron', action: 'open' }),
    ).toBe('minecraft:block.iron_door.open');
    expect(name({ family: 'door', block: 'x', material: 'cherry', action: 'open' })).toBe(
      'minecraft:block.cherry_wood_door.open',
    );
    expect(name({ family: 'door', block: 'x', material: 'crimson', action: 'open' })).toBe(
      'minecraft:block.nether_wood_door.open',
    );
    expect(name({ family: 'door', block: 'x', material: 'gold', action: 'open' })).toBe(
      'minecraft:block.iron_door.open',
    );
    expect(name({ family: 'trapdoor', block: 'x', material: 'copper', action: 'open' })).toBe(
      'minecraft:block.copper_trapdoor.open',
    );
    expect(name({ family: 'fence_gate', block: 'x', material: 'oak', action: 'open' })).toBe(
      'minecraft:block.fence_gate.open',
    );
    expect(name({ family: 'fence_gate', block: 'x', material: 'cherry', action: 'open' })).toBe(
      'minecraft:block.cherry_wood_fence_gate.open',
    );
    expect(name({ family: 'lever', block: 'minecraft:lever', action: 'press' })).toBe(
      'minecraft:block.lever.click',
    );
    expect(name({ family: 'container', block: 'minecraft:trapped_chest', action: 'open' })).toBe(
      'minecraft:block.chest.open',
    );
    expect(name({ family: 'container', block: 'minecraft:red_shulker_box', action: 'open' })).toBe(
      'minecraft:block.shulker_box.open',
    );
    expect(
      name({ family: 'container', block: 'minecraft:crafting_table', action: 'open' }),
    ).toBeUndefined();
  });

  it('guesses the likely door name before sounds.json is read, never a container', () => {
    const guess = vanillaUseSoundNamer(() => null);
    expect(guess({ family: 'button', block: 'x', material: 'stone', action: 'press' })).toBe(
      'minecraft:block.stone_button.click_on',
    );
    expect(
      guess({ family: 'container', block: 'minecraft:chest', action: 'open' }),
    ).toBeUndefined();
    expect(
      useSoundCandidates({ family: 'button', block: 'x', material: 'oak', action: 'release' }).at(
        -1,
      ),
    ).toBe('minecraft:block.wooden_button.click_off');
  });
});

describe.each(builtInTargets.map(({ target }) => [target.id, target as Target] as const))(
  'a connected area on %s',
  (_id, target) => {
    async function connected(reader: VanillaSoundReader | null = fakeReader()) {
      const { played, out } = fakeOut();
      const files = toSimFiles(demoOutputs());
      files.set(
        'msm/demo/block/wood_door.json',
        JSON.stringify({ format: 1, type: 'door', set_type: 'wood' }),
      );
      const area = new TryItArea({ files, target, audio: out });
      await area.loadStateFacts();
      const sounds = new TryItSounds(area, reader);
      await settle();
      return { area, sounds, played };
    }
    const up = { x: 0.5, y: 1, z: 0.5 };

    // Block sound types by state are Try it's measured preview facts (`loadPreviewFacts`).
    it.runIf(target.loadPreviewFacts !== undefined)(
      'plays placing a project block by its sound type, at the type pitch',
      async () => {
        const { area, played } = await connected();
        expect(area.source.stateFacts.facts).toBeDefined();
        area.act({
          type: 'place',
          pos: { x: 22, y: -1, z: 24 },
          face: 'up',
          hit: up,
          block: 'demo:ruby_block',
        });
        await settle();
        expect(played).toEqual([{ key: 'minecraft/sounds/dig/stone1.ogg', volume: 1, pitch: 1 }]);
        area.act({ type: 'break', pos: { x: 22, y: 0, z: 24 } });
        await settle();
        expect(played).toHaveLength(2);
        expect(area.lines.some((line) => line.text.includes('heard flat'))).toBe(true);
        area.dispose();
      },
    );

    it.runIf(target.loadPreviewFacts === undefined)(
      'reads no block state facts on a target without preview facts (ADR 0158 D9)',
      async () => {
        const { area } = await connected();
        expect(area.source.stateFacts.facts).toBeUndefined();
        area.dispose();
      },
    );

    it("plays a door's set type sound once when it opens, and closes", async () => {
      const { area, played } = await connected();
      area.act({
        type: 'use',
        pos: { x: 22, y: -1, z: 22 },
        face: 'up',
        hit: up,
        item: 'demo:wood_door',
      });
      await settle();
      played.length = 0;
      area.act({ type: 'use', pos: { x: 22, y: 0, z: 22 }, face: 'north', hit: up });
      await settle();
      expect(area.source.world.get({ x: 22, y: 0, z: 22 })?.properties.open).toBe('true');
      expect(played).toEqual([
        { key: 'minecraft/sounds/random/door_open.ogg', volume: 0.9, pitch: 1 },
      ]);
      area.source.tick();
      area.act({ type: 'use', pos: { x: 22, y: 1, z: 22 }, face: 'north', hit: up });
      await settle();
      expect(played.map((p) => p.key)).toEqual([
        'minecraft/sounds/random/door_open.ogg',
        'minecraft/sounds/random/door_close.ogg',
      ]);
      area.dispose();
    });

    // Block sound types by state are Try it's measured preview facts (`loadPreviewFacts`).
    it.runIf(target.loadPreviewFacts !== undefined)(
      'plays footsteps on the ground as the player walks, and stops when disconnected',
      async () => {
        const { area, sounds, played } = await connected();
        area.source.player.teleport({ x: 24.5, y: 1, z: 24.5 });
        for (let z = 20; z < 47; z += 1) {
          area.act({
            type: 'place',
            pos: { x: 24, y: -1, z },
            face: 'up',
            hit: up,
            block: 'demo:ruby_block',
          });
        }
        for (let i = 0; i < 20; i += 1) area.source.tick();
        await settle();
        // Placing 27 blocks in one tick plays eight of them.
        expect(played).toHaveLength(8);
        played.length = 0;
        area.act({
          type: 'move',
          forward: 1,
          strafe: 0,
          jump: false,
          sneak: false,
          toggleFly: false,
          yaw: 0,
          pitch: 0,
        });
        for (let i = 0; i < 30; i += 1) area.source.tick();
        await settle();
        const steps = played.filter((p) => p.key === 'minecraft/sounds/step/stone1.ogg');
        expect(steps.length).toBeGreaterThan(0);
        expect(steps[0]?.volume).toBeCloseTo(0.15, 5);
        sounds.dispose();
        played.length = 0;
        for (let i = 0; i < 30; i += 1) area.source.tick();
        await settle();
        expect(played).toEqual([]);
        area.dispose();
      },
    );
  },
);

describe('the Sounds switch', () => {
  function shown(reader: VanillaSoundReader | null, onSetup?: () => void) {
    const area = new TryItArea({ files: toSimFiles(demoOutputs()), target: TARGET });
    const changed = vi.fn();
    render(
      <SoundSourcesProvider
        value={{ project: null, sounds: reader, readProjectAsset: null, onSetup }}
      >
        <SoundsPanel area={area} onChanged={changed} />
      </SoundSourcesProvider>,
    );
    return { area, changed };
  }

  it('starts on, mutes the area when switched off, and says nothing with the folder set up', async () => {
    const { area, changed } = shown(fakeReader());
    await act(settle);
    const box = screen.getByTestId('tryit-sounds') as HTMLInputElement;
    expect(box.checked).toBe(true);
    expect(area.effects.isMuted).toBe(false);
    fireEvent.click(box);
    expect(useTryItStore.getState().sounds).toBe(false);
    expect(area.effects.isMuted).toBe(true);
    expect(changed).toHaveBeenCalled();
    expect(screen.queryByTestId('tryit-sounds-need-folder')).toBeNull();
    area.dispose();
  });

  it('says the folder is needed, with Set it up, when it is not set up', async () => {
    const setUp = vi.fn();
    const { area } = shown(fakeReader(null), setUp);
    await act(settle);
    expect(screen.getByTestId('tryit-sounds-need-folder').textContent).toContain(
      SOUNDS_NEED_FOLDER_TEXT,
    );
    fireEvent.click(screen.getByTestId('tryit-sounds-set-up'));
    expect(setUp).toHaveBeenCalled();
    area.dispose();
  });
});
