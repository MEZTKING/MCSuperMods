/**
 * The screens of container and machine blocks (ADR 0074 D1, ADR 0075 D4) as Try it's mock-up
 * reads them (B398, ADR 0085 L11): which blocks open a screen when used, and its shape. The game
 * opens vanilla's menus; the preview shows a plain grid of the same slots, and no item moves.
 *
 * - `msm:container` with layout `chest` (the default): `rows` rows of nine (default 3); with
 *   `keep_contents` the shulker box screen. `hopper`: one row of five. `dispenser`: three by
 *   three. `none` is a holder without a screen, so it opens nothing.
 * - `msm:machine`: the furnace's three slots, input, fuel and output, in the screen of its
 *   `menu` (default `furnace`); `power` other than `fuel` leaves the fuel slot unused.
 *
 * Vanilla's own blocks open their screens too since B1165 ({@link vanillaScreenOf}): the
 * screens that work (`screens/index.ts`) move their items, cook and craft.
 */

import type { Json, JsonObject } from '@msm/plugin-api';
import type { SimFiles } from '../types.js';
import { readJsonFile } from './catalogue.js';

/** A container's screen. */
export interface ContainerScreen {
  readonly kind: 'container';
  /** The vanilla layout it stands for. */
  readonly layout: 'chest' | 'hopper' | 'dispenser';
  /** Rows and columns of slots. */
  readonly rows: number;
  readonly columns: number;
  /** A chest layout with `keep_contents`: the shulker box screen. */
  readonly keepContents: boolean;
  /** The project screen it opens in the game (`screen`, ADR 0142 D2), when it names one. */
  readonly ownScreen?: string;
}

/** A machine's screen: input, fuel and output. */
export interface MachineScreen {
  readonly kind: 'machine';
  /** The vanilla screen it stands for: `furnace`, `blast_furnace` or `smoker`. */
  readonly menu: string;
  /** How it is powered: `fuel` (the default), `redstone` or `always`. */
  readonly power: string;
  /** The project screen it opens in the game (`screen`, ADR 0142 D2), when it names one. */
  readonly ownScreen?: string;
}

/** The screen a block opens. */
export type ScreenSpec = ContainerScreen | MachineScreen;

const isRecord = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const DEFINITION_PATH = /^msm\/([a-z0-9_.-]+)\/block\/(.+)\.json$/;

/** The screen a block definition opens, or `undefined` for one without a screen. */
export function screenOf(definition: Json | undefined): ScreenSpec | undefined {
  if (!isRecord(definition)) return undefined;
  const components = isRecord(definition.components) ? definition.components : {};
  const machine = components['msm:machine'];
  if (isRecord(machine)) {
    return Object.freeze({
      kind: 'machine',
      menu: typeof machine.menu === 'string' ? machine.menu : 'furnace',
      power: typeof machine.power === 'string' ? machine.power : 'fuel',
      ...ownScreenOf(machine),
    });
  }
  const container = components['msm:container'];
  if (!isRecord(container)) return undefined;
  const own = ownScreenOf(container);
  const layout = typeof container.layout === 'string' ? container.layout : 'chest';
  if (layout === 'hopper') {
    return Object.freeze({
      kind: 'container',
      layout,
      rows: 1,
      columns: 5,
      keepContents: false,
      ...own,
    });
  }
  if (layout === 'dispenser') {
    return Object.freeze({
      kind: 'container',
      layout,
      rows: 3,
      columns: 3,
      keepContents: false,
      ...own,
    });
  }
  if (layout !== 'chest') return undefined;
  const rows =
    typeof container.rows === 'number' && Number.isInteger(container.rows)
      ? Math.min(6, Math.max(1, container.rows))
      : 3;
  return Object.freeze({
    kind: 'container',
    layout: 'chest',
    rows,
    columns: 9,
    keepContents: container.keep_contents === true,
    ...own,
  });
}

/** `{ ownScreen }` when a container or machine names a project screen (ADR 0142 D2), else `{}`. */
function ownScreenOf(component: JsonObject): { ownScreen?: string } {
  return typeof component.screen === 'string' && component.screen !== ''
    ? { ownScreen: component.screen }
    : {};
}

/** Every project block that opens a screen, by block id. */
export function screensFromFiles(files: SimFiles): Map<string, ScreenSpec> {
  const out = new Map<string, ScreenSpec>();
  for (const path of files.keys()) {
    const match = DEFINITION_PATH.exec(path);
    if (match === null) continue;
    const screen = screenOf(readJsonFile(files, path));
    if (screen !== undefined) out.set(`${match[1]}:${match[2]}`, screen);
  }
  return out;
}

/** The screen a vanilla block opens: a container's, a furnace's, or the crafting table's grid. */
export type VanillaScreen = ScreenSpec | { readonly kind: 'crafting' };

const CHEST_SCREEN: ContainerScreen = {
  kind: 'container',
  layout: 'chest',
  rows: 3,
  columns: 9,
  keepContents: false,
};

/**
 * The screen vanilla block `block` opens when used in Try it (B1165), or `undefined` for one
 * Try it does not open: a chest and a barrel (three rows of nine; a double chest is drawn as
 * one), a shulker box of any colour, a hopper, a dispenser and a dropper, a furnace, smoker
 * and blast furnace, and the crafting table. A trapped chest keeps its own screen (the redstone
 * engine's); an ender chest, the brewing stand, stonecutter and smithing table are left out.
 */
export function vanillaScreenOf(block: string): VanillaScreen | undefined {
  const name = block.startsWith('minecraft:') ? block.slice('minecraft:'.length) : undefined;
  if (name === undefined) return undefined;
  switch (name) {
    case 'chest':
    case 'barrel':
      return CHEST_SCREEN;
    case 'hopper':
      return { kind: 'container', layout: 'hopper', rows: 1, columns: 5, keepContents: false };
    case 'dispenser':
    case 'dropper':
      return { kind: 'container', layout: 'dispenser', rows: 3, columns: 3, keepContents: false };
    case 'furnace':
    case 'smoker':
    case 'blast_furnace':
      return { kind: 'machine', menu: name, power: 'fuel' };
    case 'crafting_table':
      return { kind: 'crafting' };
    default:
      return /^(?:[a-z_]+_)?shulker_box$/.test(name)
        ? { ...CHEST_SCREEN, keepContents: true }
        : undefined;
  }
}
