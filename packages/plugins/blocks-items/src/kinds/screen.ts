/**
 * The `msm:screen` kind (ADR 0142 D2): the layout, background, labels and bars of a container's
 * or machine's screen of its own, folder `screen`, named by an `msm:container`'s or
 * `msm:machine`'s `screen` so one layout serves several blocks. It belongs to no game registry.
 * Its live view is the Screen Studio and the preview panel's `screen` view (ADR 0142 D14).
 */
import type { ElementKind, JsonObject } from '@msm/plugin-api';
import { MSM_SCHEMA_REFS } from '@msm/schemas';
import { BEDROCK_NEEDS_MOD } from '../bedrock-hook';
import { DEFAULT_SCREEN_SIZE, lowerScreen } from '../lowering/screen';
import { SCREEN_SPACES } from './id-spaces';

export {
  blockScreenOf,
  blockSlotCount,
  DEFAULT_INVENTORY_ABOVE_BOTTOM,
  DEFAULT_INVENTORY_LEFT,
  DEFAULT_SCREEN_SIZE,
  DEFAULT_SCREEN_TITLE,
  lowerScreen,
  machineBurnsFuel,
  machineSlotRoles,
  SCREEN_ITEM_AREA,
  type ScreenSlotRole,
  screenDefinition,
  screenPath,
} from '../lowering/screen';

/** Kind id of screens (ADR 0142 D2). */
export const SCREEN_KIND = 'msm:screen';

/**
 * The default screen's background: vanilla's shulker box picture, 176 by 166 with three rows of
 * nine slot frames at 8, 18 and the player's inventory at 8, 84, read from the user's own game
 * like every vanilla picture.
 */
export const DEFAULT_SCREEN_BACKGROUND = 'minecraft:gui/container/shulker_box';

/** The 27 storage slots of a 9 by 3 crate, three rows of nine from 8, 18 (ADR 0142 D2). */
function crateSlots(): JsonObject[] {
  return Array.from({ length: 27 }, (_unused, index) => ({
    role: 'storage',
    index,
    x: 8 + (index % 9) * 18,
    y: 18 + Math.floor(index / 9) * 18,
  }));
}

/**
 * Screens (ADR 0142 D2). The default is a 9 by 3 crate: a chest-sized screen on vanilla's shulker
 * box picture with 27 storage slots and the player's inventory in its default place.
 */
export const screenKind: ElementKind = {
  id: SCREEN_KIND,
  schema: MSM_SCHEMA_REFS.screen,
  folder: 'screen',
  idSpaces: SCREEN_SPACES,
  defaultData: {
    format: 1,
    size: { ...DEFAULT_SCREEN_SIZE },
    background: DEFAULT_SCREEN_BACKGROUND,
    slots: crateSlots(),
  },
  // `format` is written by lowering, so the form hides it.
  hiddenPaths: ['/format'],
  // The Screen Studio's drawing, also in the preview panel (ADR 0142 D14).
  previewKind: 'live_view',
  bedrockLeftOut: BEDROCK_NEEDS_MOD,
  bedrockSupport: 'none',
  lower: lowerScreen,
};
