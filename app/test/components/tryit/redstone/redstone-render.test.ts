// @vitest-environment happy-dom

/**
 * Redstone drawn in Try it (plan brief B904): MSM's own looks for the parts without the client
 * jar (dust white with a tint index, so deepslate's client tint colours it by strength; a lamp
 * lit or not; `moving_piston` always empty), the moving piston's boxes slid over its two ticks,
 * and the signal labels placed over the picture.
 */

import type { MovingPiston } from '@msm/sim';
import { Identifier } from 'deepslate/core';
import type { TextureAtlasProvider } from 'deepslate/render';
import { describe, expect, it } from 'vitest';
import type { ResourceFolders } from '../../../../src/renderer/src/preview/model-chain';
import {
  framedProgress,
  PistonPass,
  pistonBoxes,
  writeBox,
} from '../../../../src/renderer/src/tryit/redstone/piston-pass';
import {
  dustColour,
  projectToScreen,
  SignalLayer,
} from '../../../../src/renderer/src/tryit/redstone/SignalOverlay';
import { FLOATS_PER_VERTEX } from '../../../../src/renderer/src/tryit/render/particles';
import {
  alwaysRedstoneLook,
  redstoneLook,
} from '../../../../src/renderer/src/tryit/render/redstone-looks';
import { prepareTryItResources } from '../../../../src/renderer/src/tryit/render/resources';

const folders: ResourceFolders = {
  atlases: 'atl',
  block_definition: 'bdefs',
  font: 'fnt',
  item_definition: 'idefs',
  lang: 'lng',
  model: 'mdl',
  sounds_file: 'snd.json',
  textures: 'tex',
};

const fakeAtlas = (): TextureAtlasProvider =>
  ({
    getTextureAtlas: () => new ImageData(1, 1),
    getTextureUV: () => [0, 0, 1, 1],
    getPixelSize: () => 1,
  }) as unknown as TextureAtlasProvider;

/** The models a state of `id` shows, by deepslate's own variant matching. */
function modelsOf(id: string, properties: Record<string, string>): string[] {
  const look = redstoneLook(id);
  if (look === null) return [];
  const variants = (look.definition.variants ?? {}) as Record<string, unknown>;
  for (const [key, value] of Object.entries(variants)) {
    const wanted = key === '' ? [] : key.split(',').map((one) => one.split('='));
    if (wanted.every(([k, v]) => properties[k as string] === v)) {
      const list = Array.isArray(value) ? value : [value];
      return list.map((one) => (one as { model: string }).model);
    }
  }
  return [];
}

describe('redstone looks without the jar', () => {
  it('gives every part in the picker a look of its own', () => {
    for (const id of [
      'minecraft:redstone_wire',
      'minecraft:repeater',
      'minecraft:comparator',
      'minecraft:redstone_torch',
      'minecraft:redstone_wall_torch',
      'minecraft:redstone_lamp',
      'minecraft:lever',
      'minecraft:stone_button',
      'minecraft:piston',
      'minecraft:sticky_piston',
      'minecraft:piston_head',
      'minecraft:observer',
      'minecraft:hopper',
      'minecraft:iron_door',
      'minecraft:oak_trapdoor',
      'minecraft:oak_fence_gate',
      'minecraft:stone_pressure_plate',
      'minecraft:powered_rail',
      'minecraft:moving_piston',
    ]) {
      expect(redstoneLook(id), id).not.toBeNull();
    }
    expect(redstoneLook('minecraft:stone')).toBeNull();
  });

  it('draws dust white with a tint index, so the client tint colours it by strength', () => {
    const look = redstoneLook('minecraft:redstone_wire');
    const faces = Object.values(look?.models ?? {}).flatMap((model) =>
      ((model.elements ?? []) as { faces: Record<string, { tintindex?: number }> }[]).flatMap(
        (element) => Object.values(element.faces),
      ),
    );
    expect(faces.length).toBeGreaterThan(0);
    expect(faces.every((face) => face.tintindex === 0)).toBe(true);
    // The tint: dark at 0, bright at 15, and rising.
    const reds = [0, 1, 8, 15].map((power) => dustColour(power)[0]);
    expect(reds[0]).toBeCloseTo(0.3, 5);
    expect(reds[3]).toBeCloseTo(1, 5);
    expect([...reds].sort((a, b) => a - b)).toEqual(reds);
  });

  it('shows a lamp lit or off, and a lever by its face', () => {
    expect(modelsOf('minecraft:redstone_lamp', { lit: 'true' })).not.toEqual(
      modelsOf('minecraft:redstone_lamp', { lit: 'false' }),
    );
    expect(modelsOf('minecraft:redstone_lamp', { lit: 'true' })).toHaveLength(1);
    expect(
      modelsOf('minecraft:lever', { face: 'floor', facing: 'north', powered: 'true' }),
    ).not.toEqual(
      modelsOf('minecraft:lever', { face: 'floor', facing: 'north', powered: 'false' }),
    );
  });

  it('keeps moving_piston empty even with the jar', () => {
    expect(alwaysRedstoneLook('minecraft:moving_piston')).toBe(true);
    expect(alwaysRedstoneLook('minecraft:redstone_wire')).toBe(false);
    const look = redstoneLook('minecraft:moving_piston');
    for (const model of Object.values(look?.models ?? {})) {
      expect((model.elements ?? []) as unknown[]).toEqual([]);
    }
  });

  it('prepares the looks through the resources without the jar', async () => {
    const prepared = await prepareTryItResources(
      ['minecraft:redstone_wire', 'minecraft:redstone_lamp', 'minecraft:moving_piston'],
      {
        files: new Map(),
        folders,
        vanilla: null,
        createAtlas: async () => fakeAtlas(),
      },
    );
    expect(
      prepared.resources.getBlockDefinition(Identifier.parse('minecraft:redstone_wire')),
    ).not.toBeNull();
    expect(
      prepared.resources.getBlockDefinition(Identifier.parse('minecraft:moving_piston')),
    ).not.toBeNull();
    expect(prepared.fallbackBlocks).toContain('minecraft:redstone_wire');
    expect(prepared.fallbackBlocks).not.toContain('minecraft:moving_piston');
  });
});

const STONE = { name: 'minecraft:stone', properties: {} };

function pushing(progress: number, extending = true): MovingPiston {
  return {
    piston: { x: 5, y: 0, z: 4 },
    extending,
    progress,
    blocks: [{ from: { x: 6, y: 0, z: 4 }, to: { x: 7, y: 0, z: 4 }, state: STONE }],
  } as MovingPiston;
}

describe('the moving piston', () => {
  it('slides its block between ticks and eases back by the part of a tick left', () => {
    expect(framedProgress(pushing(0.5), 1, 2)).toBeCloseTo(0.5);
    expect(framedProgress(pushing(0.5), 0, 2)).toBeCloseTo(0);
    expect(framedProgress(pushing(1), 0.5, 2)).toBeCloseTo(0.75);
    const boxes = pistonBoxes(pushing(0.5), 0.5, 'east');
    expect(boxes[0]?.min).toEqual({ x: 6.5, y: 0, z: 4 });
    // The head stands half out, with an arm behind it.
    const head = boxes[1];
    expect(head?.min.x).toBeCloseTo(5 + 0.75 + 0.5);
    expect(head?.max.x).toBeCloseTo(5 + 1.5);
    expect(boxes).toHaveLength(3);
  });

  it('draws the base too while it pulls back', () => {
    const boxes = pistonBoxes(pushing(0.5, false), 0.5, 'east');
    expect(boxes).toHaveLength(4);
  });

  it('writes 36 vertices a box and draws through the batch once', () => {
    const out = new Float32Array(36 * FLOATS_PER_VERTEX);
    expect(
      writeBox(out, 0, {
        min: { x: 0, y: 0, z: 0 },
        max: { x: 1, y: 1, z: 1 },
        rgba: [1, 0, 0, 1],
      }),
    ).toBe(36 * FLOATS_PER_VERTEX);
    const draws: number[] = [];
    const pass = new PistonPass({
      white: {} as never,
      draw: (_clip: unknown, vertices: Float32Array) => {
        draws.push(vertices.length / FLOATS_PER_VERTEX);
      },
    } as never);
    const source = {
      pistons: () => [pushing(0.5)],
      get: () => ({ name: 'minecraft:piston', properties: { facing: 'east' } }),
      ticks: 2,
    };
    expect(pass.draw(source, new Float32Array(16), 1)).toBe(3);
    expect(draws).toEqual([3 * 36]);
    expect(pass.draw({ ...source, pistons: () => [] }, new Float32Array(16), 1)).toBe(0);
  });
});

describe('the signal labels', () => {
  const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

  it('projects a point onto the picture, and nothing behind the eye or off it', () => {
    expect(projectToScreen(identity, { x: 0, y: 0, z: 0 }, 200, 100)).toEqual({ x: 100, y: 50 });
    expect(projectToScreen(identity, { x: 1, y: 1, z: 0 }, 200, 100)).toEqual({ x: 200, y: 0 });
    expect(projectToScreen(identity, { x: 2, y: 0, z: 0 }, 200, 100)).toBeNull();
    const behind = [...identity];
    behind[15] = -1;
    expect(projectToScreen(behind, { x: 0, y: 0, z: 0 }, 200, 100)).toBeNull();
  });

  it('keeps a pool of labels and hides the ones not used', () => {
    const host = document.createElement('div');
    const layer = new SignalLayer(host);
    const used = layer.update(
      [
        { pos: { x: 0, y: 0, z: 0 }, kind: 'strength', strength: 15, text: '15' },
        { pos: { x: 0.5, y: 0, z: 0 }, kind: 'powered', strength: 3, text: '' },
      ],
      identity,
      200,
      100,
    );
    expect(used).toBe(2);
    const spans = host.querySelectorAll('[data-testid="tryit-signal-label"]');
    expect(spans).toHaveLength(2);
    expect(spans[0]?.textContent).toBe('15');
    expect((spans[0] as HTMLElement).dataset.kind).toBe('strength');
    expect(layer.update([], identity, 200, 100)).toBe(0);
    expect((spans[0] as HTMLElement).style.display).toBe('none');
  });
});
