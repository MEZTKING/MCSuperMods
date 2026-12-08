/**
 * A contraption drawn in plain colours (plan brief B907, F5 and F7): the run's blocks seen from
 * above at a slant, each as a box in a colour of its own that shows its state (a lamp lit or
 * dark, dust bright or dim by its strength, a torch on or off, a door open), with the signal
 * strength written over each piece of dust when asked. Nothing here is Mojang's: the shapes and
 * colours are MSM's own picks, as Try it's own looks are (B904).
 *
 * It is the showroom's still on every card, and its live view where the game's pictures are not
 * there (no Minecraft set up, or no WebGL). Moving piston blocks are drawn on their way. Blocks a
 * hand can use take a click; pointing at a block tells the host which one (each part's
 * explanation).
 *
 * @packageDocumentation
 */

import type { BlockState } from '@msm/sim';
import { memo } from 'react';
import type { Pos } from '../studios/structures/redstone-model';
import { posKey } from '../studios/structures/redstone-model';
import type { ContraptionBlock } from './contraption-run';

/** Half a block's width on the picture, in its own units. */
const A = 14;
/** Half a block's depth on the picture. */
const B = 7;
/** A block's height on the picture. */
const H = 15;

type Box = readonly [number, number, number, number, number, number];

/** A block moving with a piston: where it is drawn now. */
export interface MovingBlock {
  readonly from: Pos;
  readonly to: Pos;
  readonly state: BlockState;
  /** 0 to 1. */
  readonly progress: number;
}

/** Props of {@link ContraptionPicture}. */
export interface ContraptionPictureProps {
  readonly blocks: readonly ContraptionBlock[];
  readonly moving?: readonly MovingBlock[];
  /** Each piece of dust's strength, by `"x,y,z"`; written over it when `numbers` is on. */
  readonly strengths?: ReadonlyMap<string, number>;
  readonly numbers?: boolean;
  /** The blocks a hand can use, by `"x,y,z"`. */
  readonly usable?: ReadonlySet<string>;
  /** The block pointed at, by `"x,y,z"` (drawn with an outline). */
  readonly pointed?: string | null;
  readonly onPoint?: (pos: Pos | null) => void;
  readonly onUse?: (pos: Pos) => void;
  /** What the picture shows, for screen readers. */
  readonly label: string;
  readonly testId?: string;
  readonly className?: string;
}

const hex = (value: number): [number, number, number] => [
  (value >> 16) & 255,
  (value >> 8) & 255,
  value & 255,
];

/** A stable colour for a block the table below does not name. */
function hashColour(id: string): [number, number, number] {
  let hash = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  const h = (hash >>> 0) % 360;
  // A muted colour from the hue.
  const c = 0.35;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const [r, g, b] =
    h < 60
      ? [c, x, 0]
      : h < 120
        ? [x, c, 0]
        : h < 180
          ? [0, c, x]
          : h < 240
            ? [0, x, c]
            : h < 300
              ? [x, 0, c]
              : [c, 0, x];
  return [r, g, b].map((v) => Math.round((v + 0.3) * 255)) as [number, number, number];
}

const truth = (state: BlockState, name: string): boolean => state.properties[name] === 'true';

/** The colour and shape of a block in its state; `null` draws nothing. */
export function lookOf(
  state: BlockState,
): { colour: [number, number, number]; box: Box; faded?: boolean } | null {
  const id = state.name.slice(state.name.indexOf(':') + 1);
  const full: Box = [0, 0, 0, 1, 1, 1];
  const flat = (height: number): Box => [0, 0, 0, 1, height, 1];
  const small = (height: number, width = 0.25): Box => [
    0.5 - width / 2,
    0,
    0.5 - width / 2,
    0.5 + width / 2,
    height,
    0.5 + width / 2,
  ];
  if (id === 'air' || id === 'cave_air' || id === 'structure_void' || id === 'moving_piston') {
    return null;
  }
  if (id === 'redstone_wire') {
    const power = Number(state.properties.power ?? 0);
    const t = Number.isFinite(power) ? power / 15 : 0;
    const colour: [number, number, number] = [
      Math.round(90 + t * 165),
      Math.round(10 + t * 30),
      Math.round(8 + t * 16),
    ];
    return { colour, box: flat(0.07) };
  }
  if (id === 'redstone_lamp')
    return { colour: hex(truth(state, 'lit') ? 0xf7d27a : 0x6b4a2b), box: full };
  if (id === 'copper_bulb' || id.endsWith('_copper_bulb')) {
    return { colour: hex(truth(state, 'lit') ? 0xf0a868 : 0x8a5a40), box: full };
  }
  if (id === 'redstone_torch' || id === 'redstone_wall_torch') {
    return { colour: hex(truth(state, 'lit') ? 0xff3a1f : 0x5e1a12), box: small(0.65, 0.2) };
  }
  if (id === 'lever') {
    return { colour: hex(truth(state, 'powered') ? 0xd8b070 : 0x8a6a44), box: small(0.55, 0.3) };
  }
  if (id.endsWith('_button')) {
    const wood = !/^(stone|polished_blackstone)_button$/.test(id);
    return {
      colour: hex(wood ? 0xa98653 : 0xa8a8a8),
      box: small(truth(state, 'powered') ? 0.08 : 0.16, 0.38),
    };
  }
  if (id.endsWith('_pressure_plate')) {
    const colour = id.startsWith('light_weighted')
      ? 0xe8c84a
      : id.startsWith('heavy_weighted')
        ? 0xd2d2d2
        : /^(stone|polished_blackstone)_/.test(id)
          ? 0xa8a8a8
          : 0xa98653;
    const down = truth(state, 'powered') || Number(state.properties.power ?? 0) > 0;
    return { colour: hex(colour), box: [0.06, 0, 0.06, 0.94, down ? 0.03 : 0.07, 0.94] };
  }
  if (id === 'repeater' || id === 'comparator') {
    return { colour: hex(truth(state, 'powered') ? 0xd86a5a : 0xa8a8a8), box: flat(0.13) };
  }
  if (id === 'observer')
    return { colour: hex(truth(state, 'powered') ? 0x8a4e52 : 0x4e4e52), box: full };
  if (id === 'piston' || id === 'sticky_piston') {
    return { colour: hex(truth(state, 'extended') ? 0x9a9a94 : 0x8a8a86), box: full };
  }
  if (id === 'piston_head') {
    return { colour: hex(state.properties.type === 'sticky' ? 0x7cb867 : 0xb8975e), box: full };
  }
  if (id === 'daylight_detector') {
    return { colour: hex(truth(state, 'inverted') ? 0x6a7fa8 : 0xc9b48a), box: flat(0.38) };
  }
  if (id === 'tripwire')
    return { colour: hex(truth(state, 'powered') ? 0xffffff : 0xd0d0d0), box: flat(0.04) };
  if (id === 'tripwire_hook')
    return { colour: hex(truth(state, 'powered') ? 0xb0b0b0 : 0x8b8b8b), box: small(0.5, 0.2) };
  if (id.endsWith('_door') || id.endsWith('_trapdoor') || id.endsWith('_fence_gate')) {
    const iron = id.startsWith('iron_');
    const open = truth(state, 'open');
    const box: Box = id.endsWith('_trapdoor') ? flat(0.19) : full;
    return { colour: hex(iron ? 0xd2d2d2 : 0xa98653), box, faded: open };
  }
  if (id.endsWith('rail')) {
    return { colour: hex(truth(state, 'powered') ? 0xd8b24a : 0x8f7a5c), box: flat(0.06) };
  }
  const table: Record<string, number> = {
    smooth_stone: 0x9e9e9e,
    stone: 0x8a8a8a,
    gold_block: 0xf5d442,
    iron_block: 0xd8d8d8,
    redstone_block: 0xb3200f,
    target: 0xe8e0d0,
    note_block: 0x6b4a2b,
    dropper: 0x6e6e6e,
    dispenser: 0x6e6e6e,
    hopper: 0x4a4a4a,
    chest: 0x9a6a2e,
    trapped_chest: 0x9a5a2e,
    barrel: 0x8a6a3a,
    command_block: 0xc88a5a,
    chain_command_block: 0x7aa88a,
    repeating_command_block: 0x8a7ac8,
    glass: 0xcfe8f0,
    oak_planks: 0xa98653,
    tnt: 0xd8463a,
    bell: 0xe8c84a,
    slime_block: 0x7cc86a,
    honey_block: 0xf0a830,
    // B1085: the wall a flying machine stops at, lighter than the game's so it reads on the dark
    // background.
    obsidian: 0x3a2a5a,
  };
  const known = table[id];
  const colour = known === undefined ? hashColour(id) : hex(known);
  if (id === 'chest' || id === 'trapped_chest')
    return { colour, box: [0.06, 0, 0.06, 0.94, 0.88, 0.94] };
  if (id === 'hopper') return { colour, box: [0.1, 0.25, 0.1, 0.9, 1, 0.9] };
  return { colour, box: full };
}

const isFull = (box: Box): boolean =>
  box[0] === 0 && box[1] === 0 && box[2] === 0 && box[3] === 1 && box[4] === 1 && box[5] === 1;

const project = (x: number, y: number, z: number): [number, number] => [
  (x - z) * A,
  (x + z) * B - y * H,
];

const shade = (colour: readonly number[], by: number): string =>
  `rgb(${colour.map((v) => Math.round(v * by)).join(',')})`;

interface Drawn {
  key: string;
  pos: Pos;
  /** The block's own place (a moving block's from-place), for pointing. */
  sort: number;
  faces: { points: string; fill: string }[];
  top: [number, number];
  faded: boolean;
}

function facesOf(
  x: number,
  y: number,
  z: number,
  box: Box,
  colour: readonly number[],
  hidden: { top: boolean; east: boolean; south: boolean },
): { points: string; fill: string }[] {
  const [x0, y0, z0, x1, y1, z1] = [
    x + box[0],
    y + box[1],
    z + box[2],
    x + box[3],
    y + box[4],
    z + box[5],
  ];
  const points = (corners: [number, number, number][]): string =>
    corners
      .map(([cx, cy, cz]) =>
        project(cx, cy, cz)
          .map((n) => n.toFixed(1))
          .join(','),
      )
      .join(' ');
  const out: { points: string; fill: string }[] = [];
  if (!hidden.south) {
    out.push({
      points: points([
        [x0, y0, z1],
        [x1, y0, z1],
        [x1, y1, z1],
        [x0, y1, z1],
      ]),
      fill: shade(colour, 0.78),
    });
  }
  if (!hidden.east) {
    out.push({
      points: points([
        [x1, y0, z0],
        [x1, y0, z1],
        [x1, y1, z1],
        [x1, y1, z0],
      ]),
      fill: shade(colour, 0.62),
    });
  }
  if (!hidden.top) {
    out.push({
      points: points([
        [x0, y1, z0],
        [x1, y1, z0],
        [x1, y1, z1],
        [x0, y1, z1],
      ]),
      fill: shade(colour, 1),
    });
  }
  return out;
}

/** The picture (see the file's comment). */
export const ContraptionPicture = memo(function ContraptionPicture(props: ContraptionPictureProps) {
  const fullAt = new Set<string>();
  for (const block of props.blocks) {
    const look = lookOf(block.state);
    if (look !== null && isFull(look.box) && look.faded !== true) fullAt.add(posKey(block.pos));
  }
  const drawn: Drawn[] = [];
  const add = (
    key: string,
    at: readonly [number, number, number],
    pos: Pos,
    state: BlockState,
  ): void => {
    const look = lookOf(state);
    if (look === null) return;
    const [x, y, z] = at;
    const whole = Number.isInteger(x) && Number.isInteger(y) && Number.isInteger(z);
    const hidden =
      whole && isFull(look.box)
        ? {
            top: fullAt.has(posKey([x, y + 1, z])),
            east: fullAt.has(posKey([x + 1, y, z])),
            south: fullAt.has(posKey([x, y, z + 1])),
          }
        : { top: false, east: false, south: false };
    const faces = facesOf(x, y, z, look.box, look.colour, hidden);
    if (faces.length === 0) return;
    drawn.push({
      key,
      pos,
      sort: x + y + z,
      faces,
      top: project(x + 0.5, y + look.box[4], z + 0.5),
      faded: look.faded === true,
    });
  };
  for (const block of props.blocks) add(posKey(block.pos), block.pos, block.pos, block.state);
  for (const [index, block] of (props.moving ?? []).entries()) {
    const at = [0, 1, 2].map(
      (i) =>
        (block.from[i] as number) +
        ((block.to[i] as number) - (block.from[i] as number)) * block.progress,
    ) as [number, number, number];
    add(`moving-${index}`, at, block.from, block.state);
  }
  drawn.sort((a, b) => a.sort - b.sort || a.pos[1] - b.pos[1]);
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const one of drawn) {
    for (const face of one.faces) {
      for (const pair of face.points.split(' ')) {
        const [px, py] = pair.split(',').map(Number) as [number, number];
        minX = Math.min(minX, px);
        maxX = Math.max(maxX, px);
        minY = Math.min(minY, py);
        maxY = Math.max(maxY, py);
      }
    }
  }
  if (!Number.isFinite(minX)) {
    minX = 0;
    minY = 0;
    maxX = 1;
    maxY = 1;
  }
  const pad = 10;
  const viewBox = `${(minX - pad).toFixed(1)} ${(minY - pad).toFixed(1)} ${(maxX - minX + 2 * pad).toFixed(1)} ${(maxY - minY + 2 * pad).toFixed(1)}`;
  const { usable, pointed, onPoint, onUse } = props;
  return (
    <svg
      role="img"
      aria-label={props.label}
      data-testid={props.testId}
      viewBox={viewBox}
      preserveAspectRatio="xMidYMid meet"
      className={props.className ?? 'block size-full'}
      onPointerLeave={onPoint === undefined ? undefined : () => onPoint(null)}
    >
      {drawn.map((one) => {
        const key = posKey(one.pos);
        const canUse = usable?.has(key) === true && !one.key.startsWith('moving-');
        const isPointed = pointed === key && !one.key.startsWith('moving-');
        return (
          // biome-ignore lint/a11y/noStaticElementInteractions: the detail's list of things to use gives the keyboard the same presses
          <g
            key={one.key}
            data-pos={one.key.startsWith('moving-') ? undefined : key}
            opacity={one.faded ? 0.45 : 1}
            style={canUse ? { cursor: 'pointer' } : undefined}
            onPointerEnter={onPoint === undefined ? undefined : () => onPoint(one.pos)}
            onClick={canUse && onUse !== undefined ? () => onUse(one.pos) : undefined}
          >
            {one.faces.map((face, index) => (
              <polygon
                key={index}
                points={face.points}
                fill={face.fill}
                stroke={isPointed ? '#ffffff' : 'rgba(0,0,0,0.3)'}
                strokeWidth={isPointed ? 1.4 : 0.5}
                strokeLinejoin="round"
              />
            ))}
          </g>
        );
      })}
      {props.numbers === true &&
        drawn.map((one) => {
          const strength = props.strengths?.get(posKey(one.pos));
          if (strength === undefined || one.key.startsWith('moving-')) return null;
          return (
            <text
              key={`n-${one.key}`}
              x={one.top[0]}
              y={one.top[1] + 3}
              textAnchor="middle"
              fontSize={9}
              fontWeight={700}
              fill={strength > 0 ? '#ffe0d8' : '#d8d8d8'}
              stroke="rgba(0,0,0,0.8)"
              strokeWidth={2}
              paintOrder="stroke"
              pointerEvents="none"
              data-testid="redstone-strength"
            >
              {strength}
            </text>
          );
        })}
    </svg>
  );
});
