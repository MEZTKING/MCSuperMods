/**
 * MSM's own looks for redstone parts in Try it (plan brief B904, F7 and the B900 spike's R24).
 * Without the client jar a Minecraft block draws as a plain cube (`fallback-colours.ts`); a
 * redstone part needs its shape and its state to be read at a glance, so the parts here get
 * plain-coloured shapes of their own with one model for each state that looks different: dust
 * flat on the ground and tinted by its strength (the same client tint the game's own model gets,
 * deepslate's `BlockColors.redstone_wire`, not a model per strength), repeaters and comparators
 * as slabs with a mark at their output, lamps and torches lit or dark, levers, buttons and plates
 * up or down, pistons with their head, doors, trapdoors and gates open or shut.
 *
 * `minecraft:moving_piston` has no model in the game (its blocks are drawn by code while they
 * move), so it always draws as nothing here, with or without the jar; the moving blocks are
 * drawn by the redstone pass (`redstone/piston-pass.ts`).
 *
 * Nothing here is Mojang's: the shapes and colours are MSM's own picks.
 */

import type { JsonObject } from '@msm/plugin-api';
import {
  FALLING_LEVEL,
  fluidHeight,
  LEVELLED_FLUIDS,
  MAX_FLUID_LEVEL,
} from '../fluids/flowing-look';
import { FALLBACK_NAMESPACE, fallbackLook, fallbackTextureId, type Rgba } from './fallback-colours';

/** A redstone part's own look: its state definition and the models it names. */
export interface RedstoneLook {
  readonly definition: JsonObject;
  readonly models: Readonly<Record<string, JsonObject>>;
  /** True when the look replaces the jar's too (`moving_piston`, which has no model). */
  readonly always?: boolean;
}

const rgb = (hex: number): Rgba => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255, 255];

/** MSM's own colours for redstone parts. */
const COLOUR = {
  white: rgb(0xffffff),
  slab: rgb(0xa8a8a8),
  red: rgb(0xff3218),
  darkRed: rgb(0x5e1a12),
  handle: rgb(0x8a6a44),
  lampOn: rgb(0xf8d68a),
  lampOff: rgb(0x6b4a2b),
  bulbOn: rgb(0xf0a868),
  bulbOff: rgb(0x8a5a40),
  pistonSide: rgb(0x8a8a86),
  pistonFront: rgb(0xb8975e),
  stickyFront: rgb(0x7cb867),
  observerFace: rgb(0x4e4e52),
  observerBack: rgb(0x3a3a3a),
  machineFront: rgb(0x3c3c40),
  iron: rgb(0xd2d2d2),
  wood: rgb(0xa98653),
  daylight: rgb(0xc9b48a),
  daylightInverted: rgb(0x6a7fa8),
  string: rgb(0xe6e6e6),
  hook: rgb(0x8b8b8b),
  rail: rgb(0x8f7a5c),
  railOn: rgb(0xd8b24a),
  copper: rgb(0xc06c50),
  chest: rgb(0x9a6a2e),
  slime: rgb(0x7cc86a),
  honey: rgb(0xf0a830),
  sculkBase: rgb(0x0f3b45),
  sculkQuiet: rgb(0x1f6f7a),
  sculkActive: rgb(0x5ce8f0),
  sculkCooling: rgb(0x2f9aa4),
  calibrated: rgb(0x6a4f8a),
} as const;

type Box = readonly [number, number, number, number, number, number];
type FaceName = 'down' | 'up' | 'north' | 'south' | 'west' | 'east';
const FACES: readonly FaceName[] = ['down', 'up', 'north', 'south', 'west', 'east'];

/** One element: a box, its colour, and optionally other colours on some faces or a tint. */
interface Part {
  readonly box: Box;
  readonly colour: Rgba;
  readonly faces?: Partial<Record<FaceName, Rgba>>;
  readonly tint?: boolean;
  /** The faces culled against a neighbour (`cullface`), as a full block's are. */
  readonly cull?: readonly FaceName[];
}

/** A model from boxes, each face a plain-coloured picture. */
function model(parts: readonly Part[]): JsonObject {
  const textures: Record<string, string> = {};
  const keyOf = (colour: Rgba): string => {
    const id = fallbackTextureId(colour);
    const key = `c${id.slice(id.lastIndexOf('/') + 1)}`;
    textures[key] = id;
    return key;
  };
  const elements = parts.map((part) => {
    const [x0, y0, z0, x1, y1, z1] = part.box;
    const faces: Record<string, JsonObject> = {};
    for (const face of FACES) {
      const key = keyOf(part.faces?.[face] ?? part.colour);
      faces[face] = {
        texture: `#${key}`,
        ...(part.tint === true ? { tintindex: 0 } : {}),
        ...(part.cull?.includes(face) === true ? { cullface: face } : {}),
      };
    }
    return { from: [x0, y0, z0], to: [x1, y1, z1], faces };
  });
  const first = Object.keys(textures)[0];
  return {
    textures: { ...textures, ...(first === undefined ? {} : { particle: `#${first}` }) },
    elements,
  };
}

/** The `y` turn of a horizontal facing (north is the model's own). */
const TURN_Y: Readonly<Record<string, number>> = { north: 0, east: 90, south: 180, west: 270 };

/** The turn of a model drawn facing north to face each of the six directions. */
const TURN_6: Readonly<Record<string, { x?: number; y?: number }>> = {
  north: {},
  east: { y: 90 },
  south: { y: 180 },
  west: { y: 270 },
  up: { x: 270 },
  down: { x: 90 },
};

/** A look whose models are named `<base>/<key>` and chosen by `variants`. */
function look(
  id: string,
  models: Record<string, JsonObject>,
  variants: readonly (readonly [string, string, { x?: number; y?: number }?])[],
): RedstoneLook {
  const path = id.slice(id.indexOf(':') + 1);
  const base = `${FALLBACK_NAMESPACE}:tryit_redstone/${path}`;
  const named: Record<string, JsonObject> = {};
  for (const [key, json] of Object.entries(models)) named[`${base}/${key}`] = json;
  const definition: Record<string, JsonObject> = {};
  for (const [when, key, turn] of variants) {
    definition[when] = { model: `${base}/${key}`, ...(turn ?? {}) };
  }
  return { definition: { variants: definition }, models: named };
}

/** Each horizontal facing with each value of `property` (`facing=north,powered=true`). */
function byFacing(
  values: readonly string[],
  property: string,
  key: (value: string) => string,
): [string, string, { y?: number }][] {
  const out: [string, string, { y?: number }][] = [];
  for (const [facing, y] of Object.entries(TURN_Y)) {
    for (const value of values) {
      out.push([`facing=${facing},${property}=${value}`, key(value), y === 0 ? {} : { y }]);
    }
  }
  return out;
}

/** A diode (repeater or comparator): a slab with its two marks, the output at the south. */
function diode(lit: boolean, front: Rgba): JsonObject {
  const torch = lit ? COLOUR.red : COLOUR.darkRed;
  return model([
    { box: [0, 0, 0, 16, 2, 16], colour: COLOUR.slab },
    { box: [7, 2, 2, 9, 5, 4], colour: torch },
    { box: [7, 2, 11, 9, 6, 13], colour: front },
  ]);
}

/** Levers and buttons: attached to the floor, a wall or the ceiling like the game's. */
function attached(id: string, up: JsonObject, down: JsonObject, property: 'powered'): RedstoneLook {
  const variants: [string, string, { x?: number; y?: number }][] = [];
  for (const [facing, y] of Object.entries(TURN_Y)) {
    for (const value of ['false', 'true']) {
      const key = value === 'true' ? 'on' : 'off';
      variants.push([`face=floor,facing=${facing},${property}=${value}`, key, { y }]);
      variants.push([`face=wall,facing=${facing},${property}=${value}`, key, { x: 90, y }]);
      variants.push([`face=ceiling,facing=${facing},${property}=${value}`, key, { x: 180, y }]);
    }
  }
  return look(id, { off: up, on: down }, variants);
}

/** A colour no pixel of which is drawn (deepslate discards it): the fluids' whole-block cube. */
const UNSEEN: Rgba = [0, 0, 0, 0];

/**
 * Water or lava by level (B1085, `fluids/flowing-look.ts`): a box of the level's height in the
 * fluid's own MSM colour, a model for each level. A source and a falling column are a whole cube,
 * as the plain fallback draws them, so a sea looks as before; a flowing level also holds an unseen
 * whole cube, so every model of the block counts as a whole block and deepslate still culls the
 * faces between two cells of the same fluid (its flags are by block, not by state).
 */
function levelledFluid(id: string): RedstoneLook {
  const colour = fallbackLook(id).side;
  const models: Record<string, JsonObject> = {};
  const variants: [string, string][] = [];
  const whole: Box = [0, 0, 0, 16, 16, 16];
  for (let level = 0; level <= MAX_FLUID_LEVEL; level++) {
    const key = level === 0 ? 'source' : level >= FALLING_LEVEL ? 'falling' : `level_${level}`;
    if (models[key] === undefined) {
      const height = level === 0 ? 16 : fluidHeight(level);
      models[key] =
        height >= 16
          ? model([{ box: whole, colour, cull: FACES }])
          : model([
              { box: whole, colour: UNSEEN, cull: FACES },
              {
                box: [0, 0, 0, 16, height, 16],
                colour,
                cull: ['down', 'north', 'south', 'west', 'east'],
              },
            ]);
    }
    variants.push([`level=${level}`, key]);
  }
  variants.push(['', 'source']);
  return look(id, models, variants);
}

/**
 * A sculk sensor by its phase (B1085, ADR 0138 D14): dark and still while it listens, bright while
 * it is on after a vibration, half lit while it cools down; a calibrated one has a purple base.
 */
function sculkSensor(id: string, calibrated: boolean): RedstoneLook {
  const base = calibrated ? COLOUR.calibrated : COLOUR.sculkBase;
  const sensor = (tendrils: Rgba): JsonObject =>
    model([
      { box: [0, 0, 0, 16, 8, 16], colour: base },
      { box: [3, 8, 3, 5, 16, 5], colour: tendrils },
      { box: [11, 8, 3, 13, 16, 5], colour: tendrils },
      { box: [3, 8, 11, 5, 16, 13], colour: tendrils },
      { box: [11, 8, 11, 13, 16, 13], colour: tendrils },
    ]);
  return look(
    id,
    {
      inactive: sensor(COLOUR.sculkQuiet),
      active: sensor(COLOUR.sculkActive),
      cooldown: sensor(COLOUR.sculkCooling),
    },
    [
      ['sculk_sensor_phase=active', 'active'],
      ['sculk_sensor_phase=cooldown', 'cooldown'],
      ['', 'inactive'],
    ],
  );
}

/** Every redstone look, by block path (see the file's comment). */
function redstoneLookOf(id: string): RedstoneLook | null {
  const path = id.slice(id.indexOf(':') + 1);
  if (LEVELLED_FLUIDS.has(id)) return levelledFluid(id);
  const plain = fallbackLook(id).side;
  switch (path) {
    case 'sculk_sensor':
      return sculkSensor(id, false);
    case 'calibrated_sculk_sensor':
      return sculkSensor(id, true);
    case 'slime_block':
      return look(id, { cube: model([{ box: [0, 0, 0, 16, 16, 16], colour: COLOUR.slime }]) }, [
        ['', 'cube'],
      ]);
    case 'honey_block':
      return look(id, { cube: model([{ box: [0, 0, 0, 16, 16, 16], colour: COLOUR.honey }]) }, [
        ['', 'cube'],
      ]);
    case 'moving_piston':
      return {
        ...look(id, { none: { textures: {}, elements: [] } }, [['', 'none']]),
        always: true,
      };
    case 'redstone_wire':
      // White, tinted by strength the way the game tints its own dust.
      return look(
        id,
        { flat: model([{ box: [0, 0, 0, 16, 0.5, 16], colour: COLOUR.white, tint: true }]) },
        [['', 'flat']],
      );
    case 'repeater':
      return look(
        id,
        { off: diode(false, COLOUR.darkRed), on: diode(true, COLOUR.red) },
        byFacing(['false', 'true'], 'powered', (v) => (v === 'true' ? 'on' : 'off')),
      );
    case 'comparator': {
      const variants: [string, string, { y?: number }][] = [];
      for (const [facing, y] of Object.entries(TURN_Y)) {
        for (const mode of ['compare', 'subtract']) {
          for (const powered of ['false', 'true']) {
            variants.push([
              `facing=${facing},mode=${mode},powered=${powered}`,
              `${mode}_${powered}`,
              y === 0 ? {} : { y },
            ]);
          }
        }
      }
      return look(
        id,
        {
          compare_false: diode(false, COLOUR.darkRed),
          compare_true: diode(true, COLOUR.darkRed),
          subtract_false: diode(false, COLOUR.red),
          subtract_true: diode(true, COLOUR.red),
        },
        variants,
      );
    }
    case 'redstone_torch':
      return look(
        id,
        {
          on: model([{ box: [7, 0, 7, 9, 10, 9], colour: COLOUR.red }]),
          off: model([{ box: [7, 0, 7, 9, 10, 9], colour: COLOUR.darkRed }]),
        },
        [
          ['lit=true', 'on'],
          ['lit=false', 'off'],
        ],
      );
    case 'redstone_wall_torch':
      return look(
        id,
        {
          on: model([{ box: [7, 3, 13, 9, 13, 16], colour: COLOUR.red }]),
          off: model([{ box: [7, 3, 13, 9, 13, 16], colour: COLOUR.darkRed }]),
        },
        byFacing(['true', 'false'], 'lit', (v) => (v === 'true' ? 'on' : 'off')),
      );
    case 'redstone_lamp':
      return look(
        id,
        {
          on: model([{ box: [0, 0, 0, 16, 16, 16], colour: COLOUR.lampOn }]),
          off: model([{ box: [0, 0, 0, 16, 16, 16], colour: COLOUR.lampOff }]),
        },
        [
          ['lit=true', 'on'],
          ['', 'off'],
        ],
      );
    case 'lever':
      return attached(
        id,
        model([
          { box: [5, 0, 4, 11, 3, 12], colour: COLOUR.slab },
          { box: [7, 3, 7, 9, 10, 9], colour: COLOUR.handle, faces: { up: COLOUR.darkRed } },
        ]),
        model([
          { box: [5, 0, 4, 11, 3, 12], colour: COLOUR.slab },
          { box: [7, 3, 7, 9, 10, 9], colour: COLOUR.handle, faces: { up: COLOUR.red } },
          { box: [7, 3, 9, 9, 5, 12], colour: COLOUR.red },
        ]),
        'powered',
      );
    case 'piston':
    case 'sticky_piston': {
      const front = path === 'sticky_piston' ? COLOUR.stickyFront : COLOUR.pistonFront;
      const variants: [string, string, { x?: number; y?: number }][] = [];
      for (const [facing, turn] of Object.entries(TURN_6)) {
        variants.push([`extended=true,facing=${facing}`, 'out', turn]);
        variants.push([`extended=false,facing=${facing}`, 'in', turn]);
      }
      return look(
        id,
        {
          in: model([
            { box: [0, 0, 0, 16, 16, 16], colour: COLOUR.pistonSide, faces: { north: front } },
          ]),
          out: model([
            {
              box: [0, 0, 4, 16, 16, 16],
              colour: COLOUR.pistonSide,
              faces: { north: COLOUR.darkRed },
            },
          ]),
        },
        variants,
      );
    }
    case 'piston_head': {
      const variants: [string, string, { x?: number; y?: number }][] = [];
      for (const [facing, turn] of Object.entries(TURN_6)) {
        variants.push([`facing=${facing},type=sticky`, 'sticky', turn]);
        variants.push([`facing=${facing}`, 'normal', turn]);
      }
      const head = (front: Rgba) =>
        model([
          { box: [0, 0, 0, 16, 16, 4], colour: COLOUR.pistonSide, faces: { north: front } },
          { box: [6, 6, 4, 10, 10, 20], colour: COLOUR.handle },
        ]);
      return look(
        id,
        { normal: head(COLOUR.pistonFront), sticky: head(COLOUR.stickyFront) },
        variants,
      );
    }
    case 'observer': {
      const variants: [string, string, { x?: number; y?: number }][] = [];
      for (const [facing, turn] of Object.entries(TURN_6)) {
        variants.push([`facing=${facing},powered=true`, 'on', turn]);
        variants.push([`facing=${facing}`, 'off', turn]);
      }
      const body = (back: Rgba) =>
        model([
          {
            box: [0, 0, 0, 16, 16, 16],
            colour: COLOUR.pistonSide,
            faces: { north: COLOUR.observerFace, south: back },
          },
        ]);
      return look(id, { on: body(COLOUR.red), off: body(COLOUR.observerBack) }, variants);
    }
    case 'dropper':
    case 'dispenser': {
      const variants: [string, string, { x?: number; y?: number }][] = [];
      for (const [facing, turn] of Object.entries(TURN_6)) {
        variants.push([`facing=${facing}`, 'body', turn]);
      }
      return look(
        id,
        {
          body: model([
            {
              box: [0, 0, 0, 16, 16, 16],
              colour: COLOUR.pistonSide,
              faces: { north: COLOUR.machineFront },
            },
          ]),
        },
        variants,
      );
    }
    case 'hopper':
      return look(
        id,
        {
          body: model([
            { box: [0, 10, 0, 16, 16, 16], colour: COLOUR.machineFront },
            { box: [4, 4, 4, 12, 10, 12], colour: COLOUR.machineFront },
            { box: [6, 0, 6, 10, 4, 10], colour: COLOUR.machineFront },
          ]),
        },
        [['', 'body']],
      );
    case 'daylight_detector':
      return look(
        id,
        {
          day: model([{ box: [0, 0, 0, 16, 6, 16], colour: COLOUR.daylight }]),
          night: model([{ box: [0, 0, 0, 16, 6, 16], colour: COLOUR.daylightInverted }]),
        },
        [
          ['inverted=true', 'night'],
          ['', 'day'],
        ],
      );
    case 'trapped_chest':
      return look(
        id,
        {
          body: model([
            { box: [1, 0, 1, 15, 14, 15], colour: COLOUR.chest, faces: { up: COLOUR.darkRed } },
          ]),
        },
        [['', 'body']],
      );
    case 'tripwire_hook':
      return look(
        id,
        {
          hook: model([{ box: [6, 2, 14, 10, 12, 16], colour: COLOUR.hook }]),
          on: model([
            { box: [6, 2, 14, 10, 12, 16], colour: COLOUR.hook },
            { box: [7, 6, 10, 9, 8, 14], colour: COLOUR.red },
          ]),
        },
        byFacing(['false', 'true'], 'powered', (v) => (v === 'true' ? 'on' : 'hook')),
      );
    case 'tripwire':
      return look(
        id,
        {
          thread: model([
            { box: [0, 1, 7.5, 16, 1.5, 8.5], colour: COLOUR.string },
            { box: [7.5, 1, 0, 8.5, 1.5, 16], colour: COLOUR.string },
          ]),
          on: model([
            { box: [0, 0.5, 7.5, 16, 1, 8.5], colour: COLOUR.red },
            { box: [7.5, 0.5, 0, 8.5, 1, 16], colour: COLOUR.red },
          ]),
        },
        [
          ['powered=true', 'on'],
          ['', 'thread'],
        ],
      );
    case 'lightning_rod':
      return look(id, { rod: model([{ box: [7, 0, 7, 9, 16, 9], colour: COLOUR.copper }]) }, [
        ['facing=down', 'rod', { x: 180 }],
        ['facing=north', 'rod', { x: 90 }],
        ['facing=south', 'rod', { x: 90, y: 180 }],
        ['facing=east', 'rod', { x: 90, y: 90 }],
        ['facing=west', 'rod', { x: 90, y: 270 }],
        ['', 'rod'],
      ]);
    default:
      break;
  }
  if (path.endsWith('copper_bulb')) {
    return look(
      id,
      {
        on: model([{ box: [0, 0, 0, 16, 16, 16], colour: COLOUR.bulbOn }]),
        off: model([{ box: [0, 0, 0, 16, 16, 16], colour: COLOUR.bulbOff }]),
      },
      [
        ['lit=true', 'on'],
        ['', 'off'],
      ],
    );
  }
  if (path.endsWith('_button')) {
    return attached(
      id,
      model([{ box: [5, 0, 6, 11, 2, 10], colour: plain }]),
      model([{ box: [5, 0, 6, 11, 1, 10], colour: plain, faces: { up: COLOUR.red } }]),
      'powered',
    );
  }
  if (path.endsWith('_pressure_plate')) {
    const up = model([{ box: [1, 0, 1, 15, 1, 15], colour: plain }]);
    const down = model([{ box: [1, 0, 1, 15, 0.5, 15], colour: plain, faces: { up: COLOUR.red } }]);
    return look(id, { up, down }, [
      ['powered=true', 'down'],
      ['power=0', 'up'],
      ['powered=false', 'up'],
      ['', 'down'],
    ]);
  }
  if (path.endsWith('_rail')) {
    return look(
      id,
      {
        off: model([{ box: [0, 0, 0, 16, 1, 16], colour: COLOUR.rail }]),
        on: model([{ box: [0, 0, 0, 16, 1, 16], colour: COLOUR.railOn }]),
      },
      [
        ['powered=true', 'on'],
        ['', 'off'],
      ],
    );
  }
  if (path.endsWith('_trapdoor')) {
    const colour = path.startsWith('iron') ? COLOUR.iron : plain;
    const variants: [string, string, { y?: number }][] = [];
    for (const [facing, y] of Object.entries(TURN_Y)) {
      const turn = y === 0 ? {} : { y };
      variants.push([`facing=${facing},open=true`, 'open', turn]);
      variants.push([`facing=${facing},half=top,open=false`, 'top', turn]);
      variants.push([`facing=${facing},half=bottom,open=false`, 'bottom', turn]);
    }
    return look(
      id,
      {
        bottom: model([{ box: [0, 0, 0, 16, 3, 16], colour }]),
        top: model([{ box: [0, 13, 0, 16, 16, 16], colour }]),
        open: model([{ box: [0, 0, 13, 16, 16, 16], colour }]),
      },
      variants,
    );
  }
  if (path.endsWith('_door')) {
    const colour = path.startsWith('iron') ? COLOUR.iron : plain;
    const variants: [string, string, { y?: number }][] = [];
    for (const [facing, y] of Object.entries(TURN_Y)) {
      variants.push([`facing=${facing},open=false`, 'panel', y === 0 ? {} : { y }]);
      variants.push([`facing=${facing},open=true`, 'panel', { y: (y + 90) % 360 }]);
    }
    return look(id, { panel: model([{ box: [0, 0, 13, 16, 16, 16], colour }]) }, variants);
  }
  if (path.endsWith('_fence_gate')) {
    const variants: [string, string, { y?: number }][] = [];
    for (const [facing, y] of Object.entries(TURN_Y)) {
      variants.push([`facing=${facing},open=false`, 'shut', y === 0 ? {} : { y }]);
      variants.push([`facing=${facing},open=true`, 'open', y === 0 ? {} : { y }]);
    }
    const posts: Part[] = [
      { box: [0, 5, 7, 2, 16, 9], colour: plain },
      { box: [14, 5, 7, 16, 16, 9], colour: plain },
    ];
    return look(
      id,
      {
        shut: model([...posts, { box: [2, 6, 7, 14, 15, 9], colour: plain }]),
        open: model([...posts, { box: [0, 6, 9, 2, 15, 15], colour: plain }]),
      },
      variants,
    );
  }
  return null;
}

const cache = new Map<string, RedstoneLook | null>();

/**
 * MSM's own look of a Minecraft redstone part, or `null` for any other block (it keeps its
 * plain cube); see the file's comment.
 */
export function redstoneLook(id: string): RedstoneLook | null {
  if (!id.startsWith('minecraft:')) return null;
  let found = cache.get(id);
  if (found === undefined) {
    found = redstoneLookOf(id);
    cache.set(id, found);
  }
  return found;
}

/** Whether a block draws with MSM's own look even when the jar is set up (`moving_piston`). */
export function alwaysRedstoneLook(id: string): boolean {
  return redstoneLook(id)?.always === true;
}
