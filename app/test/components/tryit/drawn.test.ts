/**
 * B1173 (ADR 0147 D13): what is drawn in Try it's 3D view: practice players, held and displayed
 * items, chips placed over their mob, the aiming pose, light and hurt on mobs, the geo renderer
 * putting face culling back, and the thrown things' trails. Placements and projections only; the
 * pixels are checked on the real canvas by the brief's measurement.
 */
import type { CatalogueEntity, EntitySnapshot, PracticeView } from '@msm/sim';
import type { Resources } from 'deepslate/render';
import { mat4 } from 'gl-matrix';
import { describe, expect, it, vi } from 'vitest';
import type { BakedModel } from '../../../src/renderer/src/preview/geo/geometry';
import { createGeoRenderer, HURT_RED } from '../../../src/renderer/src/preview/geo/renderer';
import { realBlockFlags } from '../../../src/renderer/src/preview/PreviewCanvas';
import { CHIP_LIFT, chipPlace } from '../../../src/renderer/src/tryit/Chips';
import { TryItEmitters } from '../../../src/renderer/src/tryit/client-emitters';
import {
  displayQuads,
  HAND_ITEM_UNITS,
  handQuad,
  modelPicture,
  writeItemQuad,
} from '../../../src/renderer/src/tryit/render/held';
import {
  AIMING_GOAL,
  brightnessAt,
  MOB_PLATE_LABEL,
  MobField,
  mobPlateLabel,
  projectPoint,
  withAim,
} from '../../../src/renderer/src/tryit/render/mobs';
import { FLOATS_PER_VERTEX } from '../../../src/renderer/src/tryit/render/particles';
import {
  drawnPlayers,
  NO_TEAM_RGB,
  PLAYER_PARTS,
  partColour,
  writeBox,
  writePlayer,
} from '../../../src/renderer/src/tryit/render/players';

const lookAt = (eye: [number, number, number], at: [number, number, number]): mat4 => {
  const projection = mat4.perspective(mat4.create(), Math.PI / 3, 16 / 9, 0.05, 200);
  const view = mat4.lookAt(mat4.create(), eye, at, [0, 1, 0]);
  return mat4.multiply(mat4.create(), projection, view);
};

/** Every vertex position written in `out` up to `end`. */
const positions = (out: Float32Array, end: number): [number, number, number][] => {
  const list: [number, number, number][] = [];
  for (let i = 0; i < end; i += FLOATS_PER_VERTEX)
    list.push([out[i], out[i + 1], out[i + 2]] as [number, number, number]);
  return list;
};

const snapshot = (
  id: number,
  x: number,
  z: number,
  extra: Partial<EntitySnapshot> = {},
): EntitySnapshot => ({
  id,
  type: 'demo:golem',
  position: { x, y: 1, z },
  previousPosition: { x, y: 1, z },
  yaw: 0,
  pitch: 0,
  ...extra,
});

describe('projections', () => {
  it('puts a point straight ahead in the middle of the picture and refuses one behind', () => {
    const clip = lookAt([0, 1, 0], [0, 1, 10]);
    const middle = projectPoint(clip, { x: 0, y: 1, z: 10 }, 640, 360);
    expect(middle?.x).toBeCloseTo(320, 3);
    expect(middle?.y).toBeCloseTo(180, 3);
    expect(projectPoint(clip, { x: 0, y: 1, z: -10 }, 640, 360)).toBeNull();
    // Above the eye is higher on the picture (smaller y).
    expect(projectPoint(clip, { x: 0, y: 3, z: 10 }, 640, 360)?.y).toBeLessThan(180);
  });

  it('places a chip over its mob through the camera the mob pass noted', () => {
    const catalogue = { get: () => ({ height: 2 }) as unknown as CatalogueEntity };
    const field = new MobField({ catalogue });
    field.update([snapshot(4, 0, 10)]);
    expect(chipPlace(field, 4)).toBeNull();
    const clip = lookAt([0, 1, 0], [0, 1, 10]);
    field.frame = { clip, width: 640, height: 360, source: {} as never, hands: [], light: null };
    const placed = chipPlace(field, 4);
    const head = projectPoint(clip, { x: 0, y: 1 + 2 + CHIP_LIFT, z: 10 }, 640, 360);
    expect(placed).toEqual(head);
    expect(placed?.x).toBeCloseTo(320, 3);
    expect(placed?.y).toBeLessThan(180);
    // Gone, or behind the camera: back to the top of the picture.
    expect(chipPlace(field, 5)).toBeNull();
    field.update([snapshot(4, 0, -10)]);
    expect(chipPlace(field, 4)).toBeNull();
  });
});

describe('mobs', () => {
  it('says what a mob is doing, about right, with its health on its own line', () => {
    expect(MOB_PLATE_LABEL).toBe('moves about right in the preview');
    expect(mobPlateLabel(undefined, 'chases you')).toBe('chases you, about right');
    expect(mobPlateLabel({ main: 'minecraft:bow' }, AIMING_GOAL)).toBe(
      'shoots at you, about right; holds minecraft:bow',
    );
  });

  it('is lit by the cell its middle is in', () => {
    const light = {
      brightness: vi.fn((_x: number, y: number) => (y >= 2 ? 0.5 : 0.25)),
      opaque: () => false,
    };
    expect(brightnessAt(null, { x: 1, y: 1, z: 1 }, 2)).toBe(1);
    expect(brightnessAt(light, { x: 1.5, y: 1.2, z: 3.7 }, 2)).toBe(0.25);
    expect(light.brightness).toHaveBeenLastCalledWith(1, 1, 3);
    expect(brightnessAt(light, { x: 1.5, y: 1.6, z: 3.7 }, 2)).toBe(0.5);
  });

  it('raises its hand bones to the aiming pose over the animation', () => {
    const model = {
      bones: [
        { name: 'body', parent: -1, pivot: [0, 0, 0], rotation: [0, 0, 0], first: 0, count: 0 },
        { name: 'arm_r', parent: 0, pivot: [0, 0, 0], rotation: [10, 0, 0], first: 0, count: 0 },
      ],
    } as unknown as BakedModel;
    const aim = { right: { x: -Math.PI / 2, y: 0.1, z: 0 }, left: { x: 0, y: 0, z: 0 } };
    const posed = withAim(
      new Map([['arm_r', { rotation: [30, 0, 0], position: [1, 0, 0], scale: [1, 1, 1] }]]),
      model,
      { right: 'arm_r', left: 'missing' },
      aim,
    );
    const arm = posed.get('arm_r');
    expect(arm?.rotation[0]).toBeCloseTo(90 - 10, 5);
    expect(arm?.rotation[1]).toBeCloseTo((-0.1 * 180) / Math.PI, 5);
    expect(arm?.position).toEqual([1, 0, 0]);
    expect(posed.has('missing')).toBe(false);
  });
});

describe('the geo renderer', () => {
  /** A context that records the calls the renderer makes, with face culling on. */
  const recordingGl = () => {
    const calls: string[] = [];
    let culling = true;
    const gl = new Proxy({} as Record<string | symbol, unknown>, {
      get(_target, key) {
        if (key === 'then') return undefined;
        if (key === 'CULL_FACE') return 2884;
        if (key === 'isEnabled') return (cap: number) => (cap === 2884 ? culling : false);
        if (key === 'enable' || key === 'disable')
          return (cap: number) => {
            if (cap === 2884) culling = key === 'enable';
          };
        if (key === 'getShaderParameter' || key === 'getProgramParameter') return () => true;
        if (key === 'getAttribLocation') return () => 0;
        if (typeof key === 'string' && key.startsWith('uniform'))
          return (...args: unknown[]) => calls.push(`${key} ${args.slice(1).join(',')}`);
        if (key === 'drawArrays')
          return (...args: unknown[]) => calls.push(`draw ${args.join(',')}`);
        return () => ({});
      },
    }) as unknown as WebGLRenderingContext;
    return { gl, calls, culling: () => culling };
  };
  const model = {
    bones: [
      { name: 'body', parent: -1, pivot: [0, 0, 0], rotation: [0, 0, 0], first: 0, count: 36 },
    ],
    order: [0],
    positions: new Float32Array(108),
    uvs: new Float32Array(72),
  } as unknown as BakedModel;

  it('puts face culling back as it found it and draws no grid without one', () => {
    const { gl, calls, culling } = recordingGl();
    const renderer = createGeoRenderer(gl, model, null, { extent: 0, cell: 1 });
    renderer.draw(mat4.create(), mat4.create(), [mat4.create()]);
    expect(culling()).toBe(true);
    expect(calls.filter((call) => call.startsWith('draw'))).toHaveLength(1);
  });

  it('tints a model by its light and turns a hurt one red', () => {
    const { gl, calls } = recordingGl();
    const renderer = createGeoRenderer(gl, model, null, { extent: 0, cell: 1 });
    renderer.draw(mat4.create(), mat4.create(), [mat4.create()], { light: 0.3, hurt: true });
    expect(calls).toContain('uniform1f 0.3');
    expect(calls).toContain(`uniform1f ${HURT_RED}`);
    calls.length = 0;
    renderer.draw(mat4.create(), mat4.create(), [mat4.create()]);
    expect(calls).toContain('uniform1f 1');
    expect(calls).toContain('uniform1f 0');
  });
});

describe('practice players', () => {
  it('stands a body two blocks tall at the feet, turned to its yaw', () => {
    const out = new Float32Array(PLAYER_PARTS.length * 36 * FLOATS_PER_VERTEX);
    const end = writePlayer(out, 0, { feet: { x: 5, y: 2, z: 7 }, yaw: 0, colour: 'red' }, 0, 1);
    expect(end).toBe(out.length);
    const points = positions(out, end);
    const ys = points.map((p) => p[1]);
    expect(Math.min(...ys)).toBeCloseTo(2, 5);
    expect(Math.max(...ys)).toBeCloseTo(4, 5);
    const xs = points.map((p) => p[0]);
    expect(Math.min(...xs)).toBeCloseTo(4.5, 5);
    expect(Math.max(...xs)).toBeCloseTo(5.5, 5);
    // Turned a quarter: the shoulders lie along z.
    const turned = new Float32Array(out.length);
    writePlayer(turned, 0, { feet: { x: 5, y: 2, z: 7 }, yaw: 90, colour: null }, 0, 1);
    const zs = positions(turned, end).map((p) => p[2]);
    expect(Math.max(...zs) - Math.min(...zs)).toBeCloseTo(1, 5);
  });

  it('dresses a player in its team colour, darker by night', () => {
    expect(partColour('body', 'red')).toEqual([1, 0.33, 0.33]);
    expect(partColour('body', null)).toEqual(NO_TEAM_RGB);
    expect(partColour('leg', 'white')).toEqual([0.7, 0.7, 0.7]);
    expect(partColour('head', 'red')).not.toEqual(partColour('body', 'red'));
    const out = new Float32Array(36 * FLOATS_PER_VERTEX);
    writeBox(out, 0, mat4.create(), [0, 0, 0], [1, 1, 1], [0.5, 0.5, 0.5, 1]);
    // The top face is drawn at the full colour.
    expect(out[5]).toBeCloseTo(0.5, 5);
  });

  it('draws the players in the game and alive only', () => {
    const view = (name: string, extra: Partial<PracticeView>): PracticeView => ({
      name,
      online: true,
      dead: false,
      health: 20,
      most: 20,
      team: null,
      colour: null,
      gameMode: 'survival',
      pos: [0, 0, 0],
      walking: false,
      ...extra,
    });
    const area = {
      source: {
        practice: {
          views: () => [
            view('You', {}),
            view('Alex', { colour: 'blue', walking: true, health: 14 }),
            view('Sam', { online: false }),
            view('Kai', { dead: true }),
          ],
          all: () =>
            ['Alex', 'Sam', 'Kai'].map((name, i) => ({ name, pos: { x: i, y: 1, z: 2 }, yaw: 45 })),
        },
      },
    } as never;
    expect(drawnPlayers(area)).toEqual([
      {
        name: 'Alex',
        feet: { x: 0, y: 1, z: 2 },
        yaw: 45,
        walking: true,
        colour: 'blue',
        health: '14 of 20',
      },
    ]);
  });
});

describe('items', () => {
  it('puts a held item at the hand bone, reaching forward and down', () => {
    const bone = mat4.fromTranslation(mat4.create(), [3, 4, 5]);
    const quad = handQuad({ item: 'minecraft:bow', matrix: bone, light: 0.5 });
    const out = new Float32Array(6 * FLOATS_PER_VERTEX);
    writeItemQuad(out, 0, quad, 1);
    const points = positions(out, out.length);
    const ys = points.map((p) => p[1]);
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(HAND_ITEM_UNITS, 5);
    expect((Math.max(...ys) + Math.min(...ys)) / 2).toBeCloseTo(4 - HAND_ITEM_UNITS * 0.75, 5);
    // Lit as the mob is.
    expect(out[5]).toBeCloseTo(0.5, 5);
  });

  it('places a display’s shown items by offset, turn, size and spin', () => {
    const shown = {
      slot: 0,
      offset: { x: 0.5, y: 1.25, z: 0.5 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: 0.5,
      spin: 0.25,
      how: 'item' as const,
      item: 'demo:ruby',
    };
    const { item: _unused, ...rest } = shown;
    const emptySlot = { ...rest, slot: 1 };
    const display = {
      pos: { x: 2, y: 3, z: 4 },
      items: [shown, emptySlot, { ...shown, slot: 2, how: 'flat' as const }],
    };
    const quads = displayQuads(display, 0);
    expect(quads).toHaveLength(2);
    const centre = mat4.getTranslation(
      [0, 0, 0] as unknown as Float32Array,
      quads[0]?.matrix as mat4,
    );
    expect(Array.from(centre)).toEqual([2.5, 4.25, 4.5]);
    const at = (quad: (typeof quads)[number]) => {
      const out = new Float32Array(6 * FLOATS_PER_VERTEX);
      writeItemQuad(out, 0, quad, 1);
      return positions(out, out.length);
    };
    // Upright, half a block across; after a second's spin (a quarter turn) it faces along x.
    const upright = at(quads[0] as (typeof quads)[number]);
    expect(
      Math.max(...upright.map((p) => p[1])) - Math.min(...upright.map((p) => p[1])),
    ).toBeCloseTo(0.5, 5);
    const spun = at(displayQuads(display, 1)[0] as (typeof quads)[number]);
    expect(Math.max(...spun.map((p) => p[0])) - Math.min(...spun.map((p) => p[0]))).toBeCloseTo(
      0,
      5,
    );
    // Flat lies down.
    const flat = at(quads[1] as (typeof quads)[number]);
    expect(Math.max(...flat.map((p) => p[1])) - Math.min(...flat.map((p) => p[1]))).toBeCloseTo(
      0,
      5,
    );
    // A block display is a cube.
    const cube = new Float32Array(36 * FLOATS_PER_VERTEX);
    expect(
      writeItemQuad(cube, 0, { ...(quads[0] as (typeof quads)[number]), how: 'block' }, 1),
    ).toBe(cube.length);
  });

  it('finds an item model’s picture', () => {
    expect(modelPicture({ textures: { layer0: 'demo:item/ruby' } })).toBe('demo:item/ruby');
    expect(modelPicture({ textures: { all: 'stone' } })).toBe('minecraft:stone');
    expect(modelPicture({ textures: { layer0: '#side' } })).toBeUndefined();
    expect(modelPicture(null)).toBeUndefined();
  });
});

describe('the structure preview', () => {
  it('marks real opacity as Try it does', () => {
    const cube = (texture: string) => ({
      elements: [
        {
          from: [0, 0, 0],
          to: [16, 16, 16],
          faces: Object.fromEntries(
            ['down', 'up', 'north', 'south', 'west', 'east'].map((side) => [
              side,
              { texture: '#all' },
            ]),
          ),
        },
      ],
      textures: { all: texture },
    });
    const models: Record<string, unknown> = {
      'minecraft:block/stone': cube('minecraft:block/stone'),
      'minecraft:block/glass': cube('minecraft:block/glass'),
      'minecraft:block/ice': cube('minecraft:block/ice'),
      'minecraft:block/torch': { elements: [{ from: [7, 0, 7], to: [9, 10, 9], faces: {} }] },
    };
    // A 2 by 2 atlas, one pixel a picture: stone opaque, glass with a hole, ice half see-through.
    const data = new Uint8ClampedArray([9, 9, 9, 255, 9, 9, 9, 0, 9, 9, 9, 128, 9, 9, 9, 255]);
    const uv: Record<string, [number, number, number, number]> = {
      'minecraft:block/stone': [0, 0, 0.5, 0.5],
      'minecraft:block/glass': [0.5, 0, 1, 0.5],
      'minecraft:block/ice': [0, 0.5, 0.5, 1],
    };
    const resources = {
      getTextureAtlas: () => ({ width: 2, height: 2, data }) as unknown as ImageData,
      getTextureUV: (id: { toString(): string }) => uv[id.toString()] ?? [0.5, 0.5, 1, 1],
      getBlockModel: (id: { toString(): string }) => models[id.toString()] ?? null,
      getBlockDefinition: (id: { toString(): string }) => ({
        variants: { '': { model: id.toString().replace('minecraft:', 'minecraft:block/') } },
      }),
      getBlockFlags: () => ({ opaque: false }),
    } as unknown as Resources;
    const flags = realBlockFlags(resources, [
      'minecraft:stone',
      'minecraft:glass',
      'minecraft:ice',
      'minecraft:torch',
      'minecraft:stone',
    ]);
    expect(flags.get('minecraft:stone')).toEqual({ opaque: true });
    expect(flags.get('minecraft:glass')).toEqual({ opaque: false, self_culling: true });
    expect(flags.get('minecraft:ice')).toEqual({
      opaque: false,
      semi_transparent: true,
      self_culling: true,
    });
    expect(flags.get('minecraft:torch')).toEqual({ opaque: false });
  });
});

describe('emitters', () => {
  const files = new Map<string, string | Uint8Array>([
    [
      'msm/demo/item/spark.json',
      JSON.stringify({
        components: {
          'msm:throwable': { trail: { particle: 'minecraft:flame', rate: 20 } },
        },
      }),
    ],
  ]);

  it('gives off a thrown thing’s trail where it flies', () => {
    const emitters = new TryItEmitters(files, 100);
    const sources = emitters.sources({
      entities: [],
      catalogue: { get: () => undefined } as never,
      heldItem: undefined,
      eye: { x: 0, y: 0, z: 0 },
      yaw: 0,
      thrown: [
        { key: 'a', item: 'demo:spark', position: { x: 1, y: 2, z: 3 } },
        { key: 'b', item: 'demo:plain', position: { x: 0, y: 0, z: 0 } },
      ],
    });
    expect(sources).toHaveLength(1);
    expect(sources[0]).toMatchObject({ key: 'thrown-a', anchor: { x: 1, y: 2, z: 3 } });
  });

  it('starts a mob’s emitters at the bone the view drew', () => {
    const emitters = new TryItEmitters(new Map(), 100);
    const kind = {
      height: 2,
      client: { emitters: [{ particle: 'minecraft:flame' }], emitterBone: 'head' },
    };
    const input = {
      entities: [snapshot(9, 4, 4)],
      catalogue: { get: () => kind } as never,
      heldItem: undefined,
      eye: { x: 0, y: 0, z: 0 },
      yaw: 0,
    };
    expect(emitters.sources(input)[0]?.anchor).toEqual({ x: 4, y: 3, z: 4 });
    const boneAt = (id: number, bone: string) =>
      id === 9 && bone === 'head' ? { x: 4, y: 2.6, z: 4.2 } : undefined;
    expect(emitters.sources({ ...input, boneAt })[0]?.anchor).toEqual({ x: 4, y: 2.6, z: 4.2 });
  });
});
