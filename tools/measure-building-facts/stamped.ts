/**
 * Old block names stamped with an old data version, the two ways the game still upgrades them
 * (the B1112 spike, CQ3): a full chunk in the layout of 1.18 and later, upgraded with
 * `--forceUpgrade` and never loaded, and a structure template, upgraded when it is placed.
 *
 * Only erasable TypeScript syntax and `node:` imports (run under plain `node`).
 */
import { gzipSync } from 'node:zlib';
import type { Placed } from './legacy.ts';
import {
  byte,
  type CompoundTag,
  compound,
  int,
  list,
  long,
  string,
  type Tag,
  writeNbt,
} from './nbt.ts';
import { packBlockStates, paletteEntry } from './states.ts';

/** The section the stamped chunks hold their blocks in (y 0 to 15, above a flat world's ground). */
export const STAMPED_SECTION_Y = 0;

/**
 * A full chunk as a release of `dataVersion` (1.18 or later) saved it, holding `states` one after
 * another from the section's first block (x, then z, then y), and where each one lies. At most
 * 4,096 states. The chunk is only ever upgraded on disk, so nothing in it updates its neighbour.
 */
export function stampedChunk(
  cx: number,
  cz: number,
  dataVersion: number,
  states: readonly string[],
): { root: CompoundTag; placed: Placed[] } {
  if (states.length > 4096) throw new Error(`${states.length} states do not fit one section`);
  const palette: Tag[] = [paletteEntry('minecraft:air', dataVersion)];
  const index = new Map<string, number>();
  const indices = new Uint16Array(4096);
  const placed: Placed[] = [];
  states.forEach((state, i) => {
    let at = index.get(state);
    if (at === undefined) {
      at = palette.length;
      palette.push(paletteEntry(state, dataVersion));
      index.set(state, at);
    }
    indices[i] = at;
    placed.push({
      key: state,
      x: cx * 16 + (i & 15),
      y: STAMPED_SECTION_Y * 16 + (i >> 8),
      z: cz * 16 + ((i >> 4) & 15),
    });
  });
  const root = compound({
    DataVersion: int(dataVersion),
    xPos: int(cx),
    yPos: int(STAMPED_SECTION_Y),
    zPos: int(cz),
    Status: string('minecraft:full'),
    LastUpdate: long(0n),
    InhabitedTime: long(0n),
    isLightOn: byte(0),
    sections: list([
      compound({
        Y: byte(STAMPED_SECTION_Y),
        block_states: packBlockStates(palette, indices),
        biomes: compound({ palette: list([string('minecraft:plains')]) }),
      }),
    ]),
    block_entities: list([]),
  });
  return { root, placed };
}

/** A structure template's blocks: where each state goes, relative to the template's corner. */
export interface TemplateBlock {
  pos: [number, number, number];
  state: string;
}

/** A vanilla structure template (`.nbt`, gzipped) stamped with `dataVersion`. */
export function templateFile(dataVersion: number, blocks: readonly TemplateBlock[]): Uint8Array {
  const palette: Tag[] = [];
  const index = new Map<string, number>();
  const size = [1, 1, 1];
  const entries = blocks.map((block) => {
    let at = index.get(block.state);
    if (at === undefined) {
      at = palette.length;
      palette.push(paletteEntry(block.state, dataVersion));
      index.set(block.state, at);
    }
    block.pos.forEach((value, axis) => {
      size[axis] = Math.max(size[axis] as number, value + 1);
    });
    return compound({ pos: list(block.pos.map(int)), state: int(at) });
  });
  const root = compound({
    DataVersion: int(dataVersion),
    size: list(size.map(int)),
    palette: list(palette),
    blocks: list(entries),
    entities: list([]),
  });
  return new Uint8Array(gzipSync(writeNbt(root)));
}

/**
 * A grid for a template: `states` in rows of `perRow`, every second block of every second row,
 * all at height 0. Returns the template's blocks and each state's offset.
 */
export function templateGrid(
  states: readonly string[],
  perRow: number,
  spacing = 2,
): { blocks: TemplateBlock[]; offsets: [number, number, number][] } {
  const offsets = states.map((_, i): [number, number, number] => [
    (i % perRow) * spacing,
    0,
    Math.floor(i / perRow) * spacing,
  ]);
  return {
    blocks: states.map((state, i) => ({ pos: offsets[i] as [number, number, number], state })),
    offsets,
  };
}
