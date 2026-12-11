import type { BedrockAddonFacts, JsonObject } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { type BlockLook, blockLook, geometryEntry, outsideLimits } from '../src/bedrock/geometry';
import { addonFacts, contextFor, model } from './bedrock-support';

let facts: BedrockAddonFacts;
beforeAll(async () => {
  facts = await addonFacts();
});

const box = (from: number[], to: number[], faces: JsonObject = { up: { texture: '#a' } }) => ({
  from,
  to,
  faces,
});

/** The look of the project model `id` among `models`, turned by `turn`. */
function lookOf(models: ReturnType<typeof model>[], id: string, turn = {}) {
  return blockLook(id, turn, contextFor(facts, models, 'demo:thing'));
}

describe('block models on Bedrock (ADR 0155 D11, A9, B1305)', () => {
  it("flattens a model's parents: the child's pictures win, the nearest boxes are used", () => {
    const base = model('demo:block/base', {
      textures: { a: 'demo:block/base', b: 'demo:block/b' },
      elements: [box([0, 0, 0], [16, 4, 16], { up: { texture: '#a' }, down: { texture: '#b' } })],
    });
    const child = model('demo:block/child', {
      parent: 'demo:block/base',
      textures: { a: 'demo:block/child' },
    });
    const result = lookOf([base, child], 'demo:block/child');
    expect(result).toMatchObject({
      look: {
        form: 'boxes',
        instances: { a: 'demo:block/child', b: 'demo:block/b' },
        bounds: [0, 0, 0, 16, 4, 16],
      },
      notes: [],
    });
  });

  it('turns a model as a blockstate does: a quarter about y takes north to east', () => {
    const one = model('demo:block/one', {
      textures: { a: 'demo:block/a' },
      elements: [box([0, 0, 0], [16, 16, 4], { north: { texture: '#a' } })],
    });
    const result = lookOf([one], 'demo:block/one', { y: 90 });
    expect(
      'look' in result && result.look.form === 'boxes' && result.look.elements[0],
    ).toMatchObject({
      from: [12, 0, 0],
      to: [16, 16, 16],
      faces: { east: { texture: 'demo:block/a' } },
    });
    const down = lookOf([one], 'demo:block/one', { x: 90 });
    expect('look' in down && down.look.form === 'boxes' && down.look.elements[0]).toMatchObject({
      from: [0, 0, 0],
      to: [16, 4, 16],
      faces: { down: { texture: 'demo:block/a' } },
    });
  });

  it("moves a box's own turn with the model's turn", () => {
    const one = model('demo:block/tilted', {
      textures: { a: 'demo:block/a' },
      elements: [
        { ...box([4, 0, 4], [12, 8, 12]), rotation: { origin: [8, 0, 8], axis: 'x', angle: 22.5 } },
      ],
    });
    const result = lookOf([one], 'demo:block/tilted', { y: 90 });
    expect(
      'look' in result && result.look.form === 'boxes' && result.look.elements[0]?.rotation,
    ).toEqual({
      origin: [8, 0, 8],
      axis: 'z',
      angle: 22.5,
      rescale: false,
    });
  });

  it('checks the limits: 30 pixels each way, near the bottom centre, a pixel inside the block', () => {
    expect(outsideLimits([-7, 0, 0, 23, 16, 16], facts)).toBeUndefined();
    expect(outsideLimits([0, 0, 0, 16, 31, 16], facts)).toBe(
      'Its model is 31 pixels tall; Bedrock draws a block at most 30.',
    );
    expect(outsideLimits([16, 0, 0, 30, 16, 16], facts)).toBe(
      'Its model is not at least 1 pixel inside the block on every side, as Bedrock needs.',
    );
    expect(outsideLimits([0, -31, 0, 16, -2, 16], facts)).toBe(
      "Its model reaches more than 30 pixels from the block's bottom centre, past what Bedrock draws.",
    );
  });

  it('leaves out a model with more pictures than Bedrock draws on a block', () => {
    const textures: JsonObject = {};
    const elements: JsonObject[] = [];
    for (let i = 0; i < 65; i++) {
      textures[`t${i}`] = `demo:block/t${i}`;
      elements.push(box([0, 0, 0], [1, 1, 1], { up: { texture: `#t${i}` } }));
    }
    const result = lookOf([model('demo:block/busy', { textures, elements })], 'demo:block/busy');
    expect(result).toEqual({
      problem: {
        reason: 'too-large',
        words: 'Its model uses 65 pictures; Bedrock draws a block with at most 64.',
      },
    });
  });

  it("leaves out a model drawn with Minecraft's own model, and one the project lacks", () => {
    expect(lookOf([], 'minecraft:block/anvil')).toEqual({
      problem: {
        reason: 'not-checked',
        words:
          "It is drawn with Minecraft's own model minecraft:block/anvil, which MSM does not carry to Bedrock yet.",
      },
    });
    const heavy = model('demo:block/heavy', {
      parent: 'minecraft:block/anvil',
      textures: { body: 'demo:block/a' },
    });
    expect(lookOf([heavy], 'demo:block/heavy')).toEqual({
      problem: {
        reason: 'not-checked',
        words:
          "It is drawn with Minecraft's own model minecraft:block/anvil, which MSM does not carry to Bedrock yet.",
      },
    });
    expect(lookOf([], 'demo:block/gone')).toEqual({
      problem: {
        reason: 'missing-name',
        words: 'Its model demo:block/gone is not in the project.',
      },
    });
  });

  it('names a tint and pictures turned on a face', () => {
    const one = model('demo:block/grassy', {
      textures: { a: 'demo:block/a' },
      elements: [
        box([0, 0, 0], [16, 8, 16], { up: { texture: '#a', tintindex: 0, rotation: 90 } }),
      ],
    });
    const result = lookOf([one], 'demo:block/grassy');
    expect('notes' in result && result.notes.map((note) => note.part)).toEqual([
      'its tint',
      'its turned pictures',
    ]);
  });

  it('writes a geometry entry with the pictures at the block picture size', () => {
    const look: BlockLook = {
      form: 'boxes',
      elements: [
        {
          from: [0, 0, 0],
          to: [16, 8, 16],
          faces: {
            south: {
              variable: 'side',
              texture: 'demo:block/a',
              uv: [0, 8, 16, 16],
              rotation: 0,
              tinted: false,
            },
          },
        },
      ],
      instances: { side: 'demo:block/a' },
      bounds: [0, 0, 0, 16, 8, 16],
    };
    expect(geometryEntry('geometry.demo.half', look, facts.textures.blockSize)).toEqual({
      description: { identifier: 'geometry.demo.half', texture_width: 16, texture_height: 16 },
      bones: [
        {
          name: 'root',
          pivot: [0, 0, 0],
          cubes: [
            {
              origin: [-8, 0, -8],
              size: [16, 8, 16],
              uv: { south: { uv: [0, 8], uv_size: [16, 8], material_instance: 'side' } },
            },
          ],
        },
      ],
    });
  });
});
