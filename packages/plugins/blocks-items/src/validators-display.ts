/**
 * `blocks-items.*` project validators of `msm:display`, what a block shows on itself (ADR 0142
 * D4). Geo models and animation sets are `msm:geo_model` and `msm:animation` elements, read by
 * kind string only (`@msm/plugin-models-anim` is another plugin). The cost of many displays in
 * view is not checked here: how many of a block are in view is not in the project's files, so
 * the Studio's **What it shows** warns at the target's `client.displays.warnItemsInView`.
 *
 * - `blocks-items.display-not-for-type` (error): `msm:display` on a type other than `block`,
 *   `pillar`, `horizontal` and `directional` (a portal's is `component-not-for-type`).
 * - `blocks-items.display-empty` (error): a display with neither `items` nor `model`; it shows
 *   nothing.
 * - `blocks-items.display-items-need-slots` (error): `items` on a block with neither
 *   `msm:container` nor `msm:machine`, whose slots the items are.
 * - `blocks-items.display-slot-past-block` (error): an item's `slot` past the block's slots.
 * - `blocks-items.display-too-many-items` (error): more items than the target's
 *   `client.displays.maxItems` (skipped without client facts; the schema allows nine).
 * - `blocks-items.display-unknown-model` (error): `model.geometry` is not an `msm:geo_model` of
 *   the project.
 * - `blocks-items.display-unknown-animations` (error): `model.animations` is not an
 *   `msm:animation` of the project.
 * - `blocks-items.display-unknown-animation-name` (warning): a `model.play` animation the
 *   animation set lacks, or any `play` without `animations`; nothing plays.
 * - `blocks-items.display-state-unused` (info): `play.open` on a block without a container or
 *   `play.lit` on a block without a machine, which never have that state.
 *
 * A missing model picture is the schema's `schema.unknown-id`. The vanilla pack export adds
 * `blocks-items.display-needs-jar` through {@link displayNeedsJarProblems}.
 */
import type {
  Element,
  Json,
  JsonObject,
  Problem,
  ProjectValidator,
  TargetFacts,
} from '@msm/plugin-api';
import { BLOCK_KIND } from './kinds';
import { isRecord } from './lowering/paths';
import { blockSlotCount } from './lowering/screen';
import { BLOCK_TYPES, CONTAINER_BLOCK_TYPES, containerOf, machineOf } from './lowering/types';
import { PORTAL_TYPE } from './validators-portals';

/** Every code the display validators report. */
export const DISPLAY_PROBLEM_CODES = Object.freeze([
  'blocks-items.display-not-for-type',
  'blocks-items.display-empty',
  'blocks-items.display-items-need-slots',
  'blocks-items.display-slot-past-block',
  'blocks-items.display-too-many-items',
  'blocks-items.display-unknown-model',
  'blocks-items.display-unknown-animations',
  'blocks-items.display-unknown-animation-name',
  'blocks-items.display-state-unused',
] as const);

/** The code of the vanilla pack export's note about displays (ADR 0142 D4). */
export const DISPLAY_NEEDS_JAR_CODE = 'blocks-items.display-needs-jar';

/** The block component of displays (ADR 0142 D4). */
export const DISPLAY_COMPONENT = 'msm:display';

/** Kind ids of `@msm/plugin-models-anim`, read by kind string only. */
const GEO_MODEL_KIND = 'msm:geo_model';
const ANIMATION_KIND = 'msm:animation';

const token = (key: string): string => key.replaceAll('~', '~0').replaceAll('/', '~1');
const pointer = (...keys: (string | number)[]): string =>
  keys.map((key) => `/${token(String(key))}`).join('');
const dataOf = (element: Element): JsonObject => (isRecord(element.data) ? element.data : {});
const record = (value: Json | undefined): JsonObject | undefined =>
  isRecord(value) ? value : undefined;
const text = (value: Json | undefined): string | undefined =>
  typeof value === 'string' && value.length > 0 ? value : undefined;

/** The `msm:display` component of block data, when it is an object. */
export function displayOf(data: Json | undefined): JsonObject | undefined {
  return record(record(record(data)?.components)?.[DISPLAY_COMPONENT]);
}

interface DisplayBlock {
  element: Element;
  data: JsonObject;
  display: JsonObject;
}

const displayBlocks = (elements: readonly Element[]): DisplayBlock[] =>
  elements.flatMap((element): DisplayBlock[] => {
    if (element.kind !== BLOCK_KIND) return [];
    const data = dataOf(element);
    const display = displayOf(data);
    return display === undefined ? [] : [{ element, data, display }];
  });

const at = (...keys: (string | number)[]): string =>
  pointer('components', DISPLAY_COMPONENT, ...keys);

function typeAndShape(blocks: readonly DisplayBlock[], target: TargetFacts): Problem[] {
  const problems: Problem[] = [];
  const maxItems = target.client?.displays.maxItems;
  for (const { element, data, display } of blocks) {
    const type = data.type ?? 'block';
    if (
      typeof type === 'string' &&
      type !== PORTAL_TYPE &&
      (BLOCK_TYPES as readonly string[]).includes(type) &&
      !(CONTAINER_BLOCK_TYPES as readonly string[]).includes(type)
    ) {
      problems.push({
        severity: 'error',
        code: 'blocks-items.display-not-for-type',
        elementId: element.id,
        elementKind: element.kind,
        path: at(),
        message: `A ${type.replaceAll('_', ' ')} block cannot show things on itself. Use the block, pillar, horizontal or directional type, or remove "What it shows".`,
      });
      continue;
    }
    const items = Array.isArray(display.items) ? display.items : undefined;
    if (items === undefined && display.model === undefined) {
      problems.push({
        severity: 'error',
        code: 'blocks-items.display-empty',
        elementId: element.id,
        elementKind: element.kind,
        path: at(),
        message:
          'This display shows nothing: it has no items and no model. Show items of its slots, a model, or both.',
      });
      continue;
    }
    if (items === undefined) continue;
    if (maxItems !== undefined && items.length > maxItems) {
      problems.push({
        severity: 'error',
        code: 'blocks-items.display-too-many-items',
        elementId: element.id,
        elementKind: element.kind,
        path: at('items'),
        message: `A block shows at most ${String(maxItems)} items; this one lists ${String(items.length)}. Remove some.`,
      });
    }
    const slots = blockSlotCount(data);
    if (slots === undefined) {
      problems.push({
        severity: 'error',
        code: 'blocks-items.display-items-need-slots',
        elementId: element.id,
        elementKind: element.kind,
        path: at('items'),
        message:
          'The items a block shows are the contents of its slots, but this block has none. Make it a container or a machine, or show only a model.',
      });
      continue;
    }
    items.forEach((item, index) => {
      const slot = record(item)?.slot;
      if (typeof slot !== 'number' || slot < slots) return;
      problems.push({
        severity: 'error',
        code: 'blocks-items.display-slot-past-block',
        elementId: element.id,
        elementKind: element.kind,
        path: at('items', index, 'slot'),
        message: `Slot ${String(slot)} is past the block's ${String(slots)} slots (0 to ${String(slots - 1)}), so nothing would show. Pick a slot the block has.`,
      });
    });
  }
  return problems;
}

/** The animation names of an `msm:animation` element: the keys of its `animations` map. */
const animationNames = (element: Element): Set<string> =>
  new Set(Object.keys(record(dataOf(element).animations) ?? {}));

function modelChecks(blocks: readonly DisplayBlock[], elements: readonly Element[]): Problem[] {
  const models = new Set<string>(
    elements.filter((element) => element.kind === GEO_MODEL_KIND).map((element) => element.id),
  );
  const sets = new Map<string, Element>(
    elements
      .filter((element) => element.kind === ANIMATION_KIND)
      .map((element) => [element.id, element] as const),
  );
  const problems: Problem[] = [];
  for (const { element, data, display } of blocks) {
    const model = record(display.model);
    if (model === undefined) continue;
    const geometry = text(model.geometry);
    if (geometry !== undefined && !models.has(geometry)) {
      problems.push({
        severity: 'error',
        code: 'blocks-items.display-unknown-model',
        elementId: element.id,
        elementKind: element.kind,
        path: at('model', 'geometry'),
        message: `Geo model "${geometry}" is not in the project, so the block shows no model. Add or import it, or pick an existing geo model.`,
      });
    }
    const setId = text(model.animations);
    const set = setId === undefined ? undefined : sets.get(setId);
    if (setId !== undefined && set === undefined) {
      problems.push({
        severity: 'error',
        code: 'blocks-items.display-unknown-animations',
        elementId: element.id,
        elementKind: element.kind,
        path: at('model', 'animations'),
        message: `Animation set "${setId}" is not in the project, so the model never moves. Add or import it, or pick an existing animation set.`,
      });
    }
    const play = record(model.play);
    if (play === undefined) continue;
    const names = set === undefined ? undefined : animationNames(set);
    for (const [state, value] of Object.entries(play)) {
      const name = text(value);
      if (name === undefined) continue;
      if (setId === undefined) {
        problems.push({
          severity: 'warning',
          code: 'blocks-items.display-unknown-animation-name',
          elementId: element.id,
          elementKind: element.kind,
          path: at('model', 'play', state),
          message: `Animation "${name}" has no animation set to come from, so nothing plays. Pick the model's animation set.`,
        });
      } else if (names !== undefined && !names.has(name)) {
        problems.push({
          severity: 'warning',
          code: 'blocks-items.display-unknown-animation-name',
          elementId: element.id,
          elementKind: element.kind,
          path: at('model', 'play', state),
          message: `Animation "${name}" is not in animation set "${setId}", so nothing plays. Pick one of: ${[...names].sort().join(', ') || '(none)'}.`,
        });
      }
      const unused =
        (state === 'open' && containerOf(data) === undefined) ||
        (state === 'lit' && machineOf(data) === undefined);
      if (unused) {
        problems.push({
          severity: 'info',
          code: 'blocks-items.display-state-unused',
          elementId: element.id,
          elementKind: element.kind,
          path: at('model', 'play', state),
          message:
            state === 'open'
              ? 'Only a container opens, and this block is none, so this animation never plays. Make it a container, or play the animation another way.'
              : 'Only a machine works (is lit), and this block is none, so this animation never plays. Make it a machine, or play the animation another way.',
        });
      }
    }
  }
  return problems;
}

/**
 * The notes of a vanilla pack export of a project with displays (ADR 0142 D4): one
 * `blocks-items.display-needs-jar` info per block with `msm:display`. Vanilla draws nothing on a
 * block from data, so only the Fabric mod jar shows them. Pure; the elements' order is kept.
 *
 * @param elements - The project's elements.
 */
export function displayNeedsJarProblems(elements: readonly Element[]): Problem[] {
  return displayBlocks(elements).map(({ element }) => ({
    severity: 'info' as const,
    code: DISPLAY_NEEDS_JAR_CODE,
    elementId: element.id,
    elementKind: element.kind,
    path: at(),
    message: `What ${element.id} shows on itself is drawn only by the Fabric mod jar: a vanilla pack cannot draw items or a model on a block, so the vanilla packs leave it out.`,
  }));
}

export const displayValidators: readonly ProjectValidator[] = Object.freeze([
  {
    id: 'msm.blocks-items.displays',
    kinds: [BLOCK_KIND, GEO_MODEL_KIND, ANIMATION_KIND],
    validate: ({ elements, target }) => {
      const blocks = displayBlocks(elements);
      if (blocks.length === 0) return [];
      return [...typeAndShape(blocks, target), ...modelChecks(blocks, elements)];
    },
  },
] satisfies ProjectValidator[]);
