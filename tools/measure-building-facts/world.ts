/**
 * Reads blocks, light and block entities back out of a save the target's server wrote, for the
 * measuring tool. Chunks are decoded once and kept.
 *
 * Only erasable TypeScript syntax and `node:` imports (run under plain `node`).
 */
import { type CompoundTag, listAt, numberAt, TAG, type Tag } from './nbt.ts';
import { RegionFolder } from './region.ts';
import {
  chunkSections,
  sectionIndex,
  sectionNibbles,
  sectionStates,
  type TargetStates,
} from './states.ts';

interface LoadedChunk {
  root: CompoundTag;
  sections: Map<number, CompoundTag>;
  states: Map<number, string[]>;
  light: Map<string, Uint8Array | null>;
}

export class SavedWorld {
  readonly #regions: RegionFolder;
  readonly #states: TargetStates;
  readonly #chunks = new Map<string, LoadedChunk | null>();

  constructor(regionDir: string, states: TargetStates) {
    this.#regions = new RegionFolder(regionDir);
    this.#states = states;
  }

  /** The chunk compound at chunk coordinates, or `null`. */
  async chunk(cx: number, cz: number): Promise<CompoundTag | null> {
    return (await this.#load(cx, cz))?.root ?? null;
  }

  async #load(cx: number, cz: number): Promise<LoadedChunk | null> {
    const key = `${cx},${cz}`;
    let chunk = this.#chunks.get(key);
    if (chunk === undefined) {
      const root = await this.#regions.chunk(cx, cz);
      chunk =
        root === null
          ? null
          : { root, sections: chunkSections(root), states: new Map(), light: new Map() };
      this.#chunks.set(key, chunk);
    }
    return chunk;
  }

  /** The state at a block, in the facts' form. Fails when the chunk or its section is missing. */
  async stateAt(x: number, y: number, z: number): Promise<string> {
    const chunk = await this.#load(x >> 4, z >> 4);
    if (chunk === null) throw new Error(`the save has no chunk ${x >> 4},${z >> 4}`);
    let states = chunk.states.get(y >> 4);
    if (states === undefined) {
      const section = chunk.sections.get(y >> 4);
      if (section === undefined) {
        throw new Error(`chunk ${x >> 4},${z >> 4} has no section ${y >> 4}`);
      }
      states = sectionStates(section, this.#states);
      chunk.states.set(y >> 4, states);
    }
    return states[sectionIndex(x, y, z)] as string;
  }

  /**
   * The light level saved at a block (`SkyLight` or `BlockLight`), or `undefined` when the
   * section saved no array of that kind.
   */
  async lightAt(
    kind: 'SkyLight' | 'BlockLight',
    x: number,
    y: number,
    z: number,
  ): Promise<number | undefined> {
    const chunk = await this.#load(x >> 4, z >> 4);
    const section = chunk?.sections.get(y >> 4);
    if (chunk === null || chunk === undefined || section === undefined) return undefined;
    const key = `${kind}:${y >> 4}`;
    let light = chunk.light.get(key);
    if (light === undefined) {
      light = sectionNibbles(section, kind) ?? null;
      chunk.light.set(key, light);
    }
    return light === null ? undefined : light[sectionIndex(x, y, z)];
  }

  /** The block entity saved at a block, or `undefined`. */
  async blockEntityAt(x: number, y: number, z: number): Promise<CompoundTag | undefined> {
    const chunk = await this.#load(x >> 4, z >> 4);
    if (chunk === null) throw new Error(`the save has no chunk ${x >> 4},${z >> 4}`);
    return listAt(chunk.root, 'block_entities').find(
      (entry: Tag): entry is CompoundTag =>
        entry.type === TAG.compound &&
        numberAt(entry, 'x') === x &&
        numberAt(entry, 'y') === y &&
        numberAt(entry, 'z') === z,
    );
  }
}
