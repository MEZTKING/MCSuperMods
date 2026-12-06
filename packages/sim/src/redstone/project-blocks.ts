/**
 * The project's own blocks as the redstone engine meets them in Try it (F10, R18), read from the
 * lowered block definitions (`msm/<namespace>/block/<path>.json`) as MSM's runtime reads them
 * (`BlockComponents`): `msm:redstone` `emit` above 0 gives that weak signal on all six sides;
 * `on_powered` or `on_unpowered` make the block hear its power; a machine with power `redstone`
 * runs on a signal; a container's slots (rows of nine, a hopper's five, a dispenser's nine, a
 * machine's three) are read by a comparator by the fill rule.
 *
 * @packageDocumentation
 */

import type { Json, JsonObject } from '@msm/plugin-api';
import { readJsonFile } from '../blocks/catalogue.js';
import type { ScreenSpec } from '../blocks/screens.js';
import type { BlockPos, BlockState, SimFiles } from '../types.js';
import type { RedstoneProjectBlocks } from './types.js';

const DEFINITION_PATH = /^msm\/([a-z0-9_.-]+)\/block\/(.+)\.json$/;

const isRecord = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** What one project block does with redstone. */
interface ProjectRedstone {
  readonly emit?: number;
  readonly listens: boolean;
  readonly machine: boolean;
}

/** The slots of a block's screen, for a comparator. */
function slotsOf(screen: ScreenSpec | undefined): number | undefined {
  if (screen === undefined) return undefined;
  if (screen.kind === 'machine') return 3;
  return screen.rows * screen.columns;
}

/**
 * The project's blocks for the engine. `powerChanged` is the host's: it fires the block's
 * `on_powered` or `on_unpowered` in the tick the engine changed its power.
 */
export function projectRedstoneBlocks(
  files: SimFiles,
  screens: ReadonlyMap<string, ScreenSpec>,
  powerChanged: (pos: BlockPos, on: boolean) => void,
): RedstoneProjectBlocks {
  const blocks = new Map<string, ProjectRedstone>();
  for (const path of files.keys()) {
    const match = DEFINITION_PATH.exec(path);
    if (match === null) continue;
    const definition = readJsonFile(files, path);
    if (!isRecord(definition)) continue;
    const components = isRecord(definition.components) ? definition.components : {};
    const redstone = components['msm:redstone'];
    const machine = components['msm:machine'];
    const emit =
      isRecord(redstone) && typeof redstone.emit === 'number' && redstone.emit > 0
        ? Math.min(15, Math.floor(redstone.emit))
        : undefined;
    const hears =
      isRecord(redstone) &&
      (redstone.on_powered !== undefined || redstone.on_unpowered !== undefined);
    const runsOnSignal = isRecord(machine) && machine.power === 'redstone';
    if (emit === undefined && !hears && !runsOnSignal) continue;
    blocks.set(`${match[1]}:${match[2]}`, {
      ...(emit === undefined ? {} : { emit }),
      listens: hears || runsOnSignal,
      machine: runsOnSignal,
    });
  }
  return {
    emit: (state: BlockState) => blocks.get(state.name)?.emit,
    listens: (state: BlockState) => blocks.get(state.name)?.listens === true,
    machine: (state: BlockState) => blocks.get(state.name)?.machine === true,
    containerSlots: (state: BlockState) => slotsOf(screens.get(state.name)),
    powerChanged,
  };
}
