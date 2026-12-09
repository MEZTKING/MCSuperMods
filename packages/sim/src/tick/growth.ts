/**
 * The Grow tool (B391, ADR 0085 L9): steps a crop's `age` or a sapling's `stage` to the next
 * value. Nothing grows by itself: there are no random ticks and no light rules, and leaves do
 * not decay. A sapling at its last stage asks the tree grower (B1172, ADR 0147 D12: the app
 * places its tree feature through the terrain worker, about right); without one, or when the
 * grower does not take it, it stays a sapling and says it grows into a tree in the game. A
 * vanilla sapling (a prop) grows the same way while there is a grower (with the Minecraft folder).
 */
import { type BlockCatalogue, readJsonFile } from '../blocks/catalogue.js';
import type { BlockChange } from '../blocks/neighbours.js';
import { isType2 } from '../blocks/types2/facts.js';

export { BONE_MEAL } from '../blocks/types2/facts.js';

import { growType2 } from '../blocks/types2/tools.js';
import { isType3 } from '../blocks/types3/facts.js';
import { growType3 } from '../blocks/types3/grow.js';
import type { BlockPos, SimLog } from '../types.js';
import type { SimWorld } from '../world/sim-world.js';

/**
 * Grows a tree where a sapling at its last stage stands (B1160's seam, ADR 0147 D12; B1172 places
 * the feature through the terrain worker): `feature` is the sapling definition's `tree`, or
 * `undefined` for a vanilla sapling. True when it took the sapling (it then says what happened);
 * false lets the Grow tool say it grows only in the game, as before.
 */
export type TreeGrower = (pos: BlockPos, feature: string | undefined) => boolean;

/** A project sapling's tree feature (its definition's `tree`), else `undefined`. */
export function treeFeatureOf(catalogue: BlockCatalogue, id: string): string | undefined {
  const colon = id.indexOf(':');
  const definition = readJsonFile(
    catalogue.sourceFiles,
    `msm/${id.slice(0, colon)}/block/${id.slice(colon + 1)}.json`,
  );
  const tree =
    typeof definition === 'object' && definition !== null && !Array.isArray(definition)
      ? definition.tree
      : undefined;
  return typeof tree === 'string' && tree !== '' ? tree : undefined;
}

/**
 * Whether a vanilla block is a sapling that grows into a tree (B1172): the `_sapling` blocks but
 * bamboo's, the mangrove propagule and the two azaleas.
 */
export function isVanillaSapling(id: string): boolean {
  if (!id.startsWith('minecraft:')) return false;
  const name = id.slice('minecraft:'.length);
  if (name === 'mangrove_propagule' || name === 'azalea' || name === 'flowering_azalea') {
    return true;
  }
  return name.endsWith('_sapling') && name !== 'bamboo_sapling';
}

/** The id of the Grow tool in a `tool` action. */
export const GROW_TOOL = 'grow';

/** What a tool did to the world. */
export interface ToolResult {
  /** True when the block changed. */
  readonly changed: boolean;
  /** Every block set, in order. */
  readonly changes: readonly BlockChange[];
}

const NOTHING: ToolResult = Object.freeze({ changed: false, changes: Object.freeze([]) });

/** The next value of a numbered property, or `undefined` at its last value. */
function nextValue(values: readonly string[] | undefined, current: string | undefined) {
  if (values === undefined || current === undefined) return undefined;
  const at = values.indexOf(current);
  return at >= 0 && at < values.length - 1 ? values[at + 1] : undefined;
}

/**
 * Uses the Grow tool on a block: a crop goes one age up, a sapling one stage up; the plants of
 * vanilla parity 2 and 3 as one bone meal grows them (B463, B519; `random` draws their counts).
 * Writes one log line for anything else, and an "Only in Minecraft" line for a sapling at its last
 * stage or a vanilla prop.
 */
export function growBlock(
  world: SimWorld,
  catalogue: BlockCatalogue,
  log: SimLog,
  pos: BlockPos,
  random: () => number = () => 0,
  growTree?: TreeGrower,
): ToolResult {
  const state = world.get(pos);
  if (state === null) {
    log.info('There is no block here to grow');
    return NOTHING;
  }
  const block = catalogue.blockFor(state.name);
  if (block === undefined) {
    log.onlyInMinecraft(`${state.name} is not in the project; how it grows shows only in the game`);
    return NOTHING;
  }
  const name = block.displayName;
  const origin = block.origin;
  if (block.type === 'prop') {
    if (growTree !== undefined && isVanillaSapling(block.id)) {
      // A vanilla sapling with the tree grower (B1172): one stage up, then its tree.
      const next = nextValue(block.properties.stage, state.properties.stage);
      if (next !== undefined) {
        const grown = catalogue.withProperties(state, { stage: next });
        if (!world.set(pos, grown)) return NOTHING;
        log.info(`${name} grew; one more Grow makes a tree`, origin);
        return { changed: true, changes: [{ pos, state: world.get(pos) }] };
      }
      if (growTree(pos, undefined)) return NOTHING;
    }
    log.onlyInMinecraft(`${name} grows only by the game's own rules`, origin);
    return NOTHING;
  }
  if (isType2(block.type)) {
    // Berry bushes, cocoa pods and stems (B463).
    const grown = growType2(world, catalogue, block, block.type, state, pos);
    if (grown.handled) {
      if (grown.message !== undefined) log.info(grown.message, origin);
      if (grown.onlyInMinecraft !== undefined) log.onlyInMinecraft(grown.onlyInMinecraft, origin);
      return { changed: grown.changes.length > 0, changes: grown.changes };
    }
  }
  if (isType3(block.type)) {
    // Strands, columns, lichen, dripleaves and pots (B519).
    const grown = growType3(world, catalogue, block, state, pos, random);
    if (grown.message !== undefined) log.info(grown.message, origin);
    if (grown.onlyInMinecraft !== undefined) log.onlyInMinecraft(grown.onlyInMinecraft, origin);
    return { changed: grown.changes.length > 0, changes: grown.changes };
  }
  if (block.type !== 'crop' && block.type !== 'sapling') {
    log.info(`${name} does not grow`, origin);
    return NOTHING;
  }
  const property = block.type === 'crop' ? 'age' : 'stage';
  const next = nextValue(block.properties[property], state.properties[property]);
  if (next === undefined) {
    if (block.type === 'crop') log.info(`${name} is fully grown`, origin);
    else if (growTree?.(pos, treeFeatureOf(catalogue, block.id)) !== true) {
      log.onlyInMinecraft(`${name} grows into a tree`, origin);
    }
    return NOTHING;
  }
  const grown = catalogue.withProperties(state, { [property]: next });
  if (!world.set(pos, grown)) return NOTHING;
  log.info(
    block.type === 'crop'
      ? `${name} grew to stage ${Number(next) + 1} of ${(block.maxAge ?? 0) + 1}`
      : `${name} grew; one more Grow makes a tree in the game`,
    origin,
  );
  return { changed: true, changes: [{ pos, state: world.get(pos) }] };
}
