/**
 * `msm:block` to Bedrock's block file, its `blocks.json` line, its pictures and its loot (ADR 0155
 * D6 and D11 as amended by A2, A3, A5 and A9).
 *
 * What goes: a plain block, a column or log (its axis by the clicked face), a block facing four
 * or six ways (by the placer's direction), a slab's two halves, each drawn as Java draws it (the
 * built-in full block with a picture per face, the built-in cross, or a geometry of the model's
 * own boxes; `geometry.ts`), with its hardness, explosion resistance, light and fire odds by the
 * facts' formulas, its outline, its menu group, its drops and its English name. Each state is a
 * permutation conditioned only on the facts' block state query, and only the states that look
 * different from the first get one.
 *
 * What does not: every other block type (they need code on Bedrock, vetoable default 4), blocks
 * that hold items or work as machines, blocks in a namespace Bedrock reserves, and blocks drawn
 * with one of Minecraft's own pictures or models (EL16, until B1330); and, by name, each
 * behaviour Bedrock has no component for. A block that ages as copper does goes as a plain block
 * of its stage, its ageing, waxing and scraping named (vetoable default 10, A5:
 * {@link WEATHERING_GOES_PLAIN}).
 */
import type {
  BedrockAddonFacts,
  BedrockFile,
  BedrockLeftOut,
  BedrockLeftOutReason,
  BedrockLowerContext,
  BedrockLowering,
  BedrockSharedEntry,
  BedrockValueRule,
  Element,
  Json,
  JsonObject,
} from '@msm/plugin-api';
import { isRecord } from '../lowering/paths';
import { isSeeThroughBlock, lowerShapeInPlace, SHAPE_COMPONENT, shapeOf } from '../lowering/shape';
import { nonEmptyString } from '../lowering/shared';
import {
  BLOCK_TYPE_LOWERINGS,
  type BlockTypeName,
  blockTypeModels,
  blockTypeOf,
  containerOf,
  machineOf,
  type TypeContext,
} from '../lowering/types';
import {
  type BlockLook,
  blockLook,
  FACES,
  type Face,
  geometryEntry,
  type ModelNote,
  type ModelSource,
  namespaceOf,
  sameLook,
  withNamespace,
} from './geometry';

/**
 * Vetoable default 10 (ADR 0155 A5): a block that weathers goes as a plain block of its stage,
 * its ageing, waxing and scraping named. `false` leaves such a block out whole (D6 as first
 * written).
 */
export const WEATHERING_GOES_PLAIN = true;

/** The Java default of `msm:breakable` (hardness 1.5, resistance 6), as the runtime gives it. */
const DEFAULT_HARDNESS = 1.5;
const DEFAULT_RESISTANCE = 6;
const UNBREAKABLE = -1;

/** The menu category of a block with no creative tab, and of one in a tab of the project's. */
const HIDDEN_CATEGORY = 'none';
const OWN_TAB_CATEGORY = 'construction';

/** The render method of an opaque full block, and of everything with holes. */
const OPAQUE = 'opaque';
const CUTOUT = 'alpha_test';

/** The key the language key forms put the identifier in. */
const IDENTIFIER_SLOT = '<identifier>';
/** The Java locale of a block's own `display_name`. */
const DISPLAY_NAME_LOCALE = 'en_us';

const LOOT_TABLE_KIND = 'minecraft:loot_table';
/** The loot presets of the block types; `self` drops the block itself. */
const SELF_LOOT = 'self';
const LOOT_PRESETS: readonly string[] = ['self', 'crop', 'leaves'];

/** The block types that go: the rest need code on Bedrock (EL2, EL3; vetoable default 4). */
type GoingType = 'block' | 'pillar' | 'horizontal' | 'directional' | 'slab';

const OPPOSITE: Readonly<Record<Face, Face>> = {
  down: 'up',
  up: 'down',
  north: 'south',
  south: 'north',
  east: 'west',
  west: 'east',
};

const AXIS_OF_FACE: Readonly<Record<Face, string>> = {
  down: 'y',
  up: 'y',
  north: 'z',
  south: 'z',
  east: 'x',
  west: 'x',
};

/** Bedrock's values of the cardinal direction state, the first the block's base look. */
const CARDINAL_VALUES: readonly Face[] = ['north', 'south', 'east', 'west'];
/** Bedrock's values of the half state. */
const HALF_VALUES: readonly string[] = ['bottom', 'top'];

/**
 * A type's state on Bedrock: the trait that sets it, the state it enables, its values (the first
 * the base look) and the Java blockstate variant each value draws. Bedrock's facing and cardinal
 * direction are the way the placer looks, so a front that faces the placer, as Java's does, is
 * the opposite way.
 */
interface StateSpec {
  trait: 'placementDirection' | 'placementPosition';
  state: 'cardinalDirection' | 'facingDirection' | 'blockFace' | 'verticalHalf';
  values: readonly string[];
  javaVariant(value: string): string;
}

const STATE_SPECS: Readonly<Record<GoingType, StateSpec | undefined>> = {
  block: undefined,
  pillar: {
    trait: 'placementPosition',
    state: 'blockFace',
    values: FACES,
    javaVariant: (value) => `axis=${AXIS_OF_FACE[value as Face]}`,
  },
  horizontal: {
    trait: 'placementDirection',
    state: 'cardinalDirection',
    values: CARDINAL_VALUES,
    javaVariant: (value) => `facing=${OPPOSITE[value as Face]}`,
  },
  directional: {
    trait: 'placementDirection',
    state: 'facingDirection',
    values: FACES,
    javaVariant: (value) => `facing=${OPPOSITE[value as Face]}`,
  },
  slab: {
    trait: 'placementPosition',
    state: 'verticalHalf',
    values: HALF_VALUES,
    javaVariant: (value) => `type=${value}`,
  },
};

/** The block types left out whose name in words is not their type's with an `s`. */
const TYPE_WORDS: Readonly<Record<string, string>> = {
  cocoa: 'cocoa pods',
  dripleaf: 'dripleaves',
  layers: 'layered blocks',
  leaves: 'leaves',
  multiface: 'blocks that cover faces',
  scaffolding: 'scaffolding',
  stairs: 'stairs',
};

/** A block type left out, as a plural in words (`fence_gate` to `Fence gates`). */
function typeWords(type: string): string {
  const words = type.replaceAll('_', ' ');
  return sentence(TYPE_WORDS[type] ?? `${words}${/(sh|ch)$/.test(words) ? 'es' : 's'}`);
}

const GOING_TYPES: readonly string[] = ['block', 'pillar', 'horizontal', 'directional', 'slab'];
const isGoingType = (type: BlockTypeName): type is GoingType => GOING_TYPES.includes(type);

const NOT_RUN = " is left out: Bedrock does not run MSM's mod.";
const NEEDS_CODE = ' is left out: a Bedrock add-on does that only with code.';

/**
 * The behaviours Bedrock is not given, by component: the reason, the part and the sentence (a
 * sentence that starts with ` is` follows the part).
 */
const BEHAVIOUR_NOTES: readonly (readonly [string, BedrockLeftOutReason, string, string])[] = [
  ['msm:on_interact', 'no-runtime', 'what it does when used', NOT_RUN],
  ['msm:on_step', 'no-runtime', 'what it does when stepped on', NOT_RUN],
  ['msm:on_break', 'no-runtime', 'what it does when broken', NOT_RUN],
  ['msm:on_place', 'no-runtime', 'what it does when placed', NOT_RUN],
  ['msm:on_random_tick', 'no-runtime', 'what it does now and then', NOT_RUN],
  ['msm:on_entity_inside', 'no-runtime', 'what it does to things inside it', NOT_RUN],
  ['msm:redstone', 'no-runtime', 'its redstone', NOT_RUN],
  ['msm:display', 'no-runtime', 'what it shows on itself', NOT_RUN],
  [
    'msm:ambient_particles',
    'no-component',
    'its particles',
    "Its particles are left out: Bedrock's particles work differently.",
  ],
  ['msm:strippable', 'no-component', 'stripping it with an axe', NEEDS_CODE],
  ['msm:flattenable', 'no-component', 'flattening it with a shovel', NEEDS_CODE],
  ['msm:tillable', 'no-component', 'tilling it with a hoe', NEEDS_CODE],
  [
    'msm:waterloggable',
    'block-state',
    'holding water',
    ' is left out: Bedrock is not given that state.',
  ],
  [
    'msm:weathering',
    'no-component',
    'its ageing',
    ' is left out: on Bedrock it stays at this stage.',
  ],
  ['msm:weathering', 'no-component', 'scraping it back a stage with an axe', ' is left out.'],
  ['msm:waxable', 'no-component', 'waxing it with honeycomb', ' is left out.'],
];

/** Where a field of `msm:breakable` is in the element's data (ADR 0160 D6). */
const BREAKABLE_AT = (field: string): string => `/components/msm:breakable/${field}`;

/** A note for the element, by what it is about. */
type Note = Omit<BedrockLeftOut, 'element'>;

/** A Java value through a facts rule: the Bedrock value and whether it was clamped. */
export function componentValue(
  rule: BedrockValueRule,
  java: number,
): { value: number; clamped: boolean } {
  const raw = Math.round((rule.scale === 'one_minus' ? 1 - java : java) * 1e6) / 1e6;
  let value = Math.max(rule.min, raw);
  if (rule.max !== undefined) value = Math.min(rule.max, value);
  return { value, clamped: value !== raw };
}

/** The whole element left out, with one reason. */
function leftOutWhole(
  element: Element,
  reason: BedrockLeftOutReason,
  words: string,
): BedrockLowering {
  return {
    files: [],
    entries: [],
    leftOut: [{ element: { id: element.id, kind: element.kind }, reason, words }],
  };
}

/** The block's components (`components` of the element data), or none. */
function componentsOf(data: JsonObject): JsonObject {
  return isRecord(data.components) ? data.components : {};
}

/** A number of a record, when it is one. */
function numberOf(record: JsonObject | undefined, key: string): number | undefined {
  const value = record?.[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

/** A capital first letter. */
const sentence = (words: string): string => `${words.charAt(0).toUpperCase()}${words.slice(1)}`;

/** The Bedrock identifier's namespace and name. */
function splitBedrockId(id: string): { namespace: string; name: string } {
  const colon = id.indexOf(':');
  return { namespace: id.slice(0, colon), name: id.slice(colon + 1) };
}

/** A box `[x1, y1, z1, x2, y2, z2]` in Java's pixels, inside the block, as a Bedrock box. */
function bedrockBox(box: readonly number[]): JsonObject {
  const clamp = (n: number): number => Math.min(16, Math.max(0, n));
  const [x1, y1, z1, x2, y2, z2] = box.map(clamp) as [
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  // Collision and selection boxes are in the world's own axes about the bottom centre (the
  // geometry's x runs the other way; `geometry.ts`). The user's check confirms (D14).
  return { origin: [x1 - 8, y1, z1 - 8], size: [x2 - x1, y2 - y1, z2 - z1] };
}

/**
 * `msm:shape` after its preset: the outline of its boxes (the full cube without any), how many
 * boxes it has and whether entities collide with it; `undefined` without the component.
 */
function shapeOutline(
  data: JsonObject,
): { bounds: number[]; boxes: number; collision: boolean } | undefined {
  const shape = shapeOf(data);
  if (shape === undefined) return undefined;
  const lowered = structuredClone(shape);
  lowerShapeInPlace(lowered);
  const listed: Json[] = Array.isArray(lowered.boxes) ? lowered.boxes : [];
  const boxes = listed.filter((box): box is number[] => Array.isArray(box) && box.length === 6);
  const collision = lowered.collision !== false;
  if (boxes.length === 0) return { bounds: [0, 0, 0, 16, 16, 16], boxes: 1, collision };
  const bounds = [16, 16, 16, 0, 0, 0];
  for (const box of boxes) {
    for (let axis = 0; axis < 3; axis++) {
      bounds[axis] = Math.min(bounds[axis] as number, box[axis] as number);
      bounds[axis + 3] = Math.max(bounds[axis + 3] as number, box[axis + 3] as number);
    }
  }
  return { bounds, boxes: boxes.length, collision };
}

/** What of the block's picture names Bedrock needs: its short names, or why it cannot go. */
interface Pictures {
  names: Map<string, string>;
  entries: BedrockSharedEntry[];
}

/** Every texture id a look draws. */
function texturesOf(look: BlockLook): string[] {
  if (look.form === 'full_block') return FACES.map((face) => look.faces[face]);
  if (look.form === 'cross') return [look.texture];
  return Object.values(look.instances);
}

/** The project picture's path of a texture id, `assets/<ns>/textures/<path>.png`. */
function picturePath(texture: string): string {
  const id = withNamespace(texture);
  const colon = id.indexOf(':');
  return `assets/${id.slice(0, colon)}/textures/${id.slice(colon + 1)}.png`;
}

/** The short names of every picture the looks draw, or why the block cannot go (EL16). */
function picturesOf(looks: readonly BlockLook[], context: BedrockLowerContext): Pictures | Note {
  const names = new Map<string, string>();
  const entries: BedrockSharedEntry[] = [];
  for (const texture of looks.flatMap(texturesOf)) {
    if (names.has(texture)) continue;
    const id = withNamespace(texture);
    if (namespaceOf(id) === 'minecraft') {
      return {
        reason: 'not-checked',
        words: `It draws Minecraft's own picture ${id}, whose Bedrock name MSM has not checked yet.`,
      };
    }
    const name = context.pictureOf(id);
    if (name === undefined) {
      return { reason: 'missing-name', words: `Its picture ${id} is not in the project.` };
    }
    names.set(texture, name);
    entries.push({ kind: 'picture', list: 'terrain', name, java: picturePath(id) });
  }
  return { names, entries };
}

/** A render method the facts list, the first one when they do not list the one asked for. */
function renderMethod(facts: BedrockAddonFacts, method: string): string {
  return facts.blocks.renderMethods.includes(method)
    ? method
    : (facts.blocks.renderMethods[0] ?? method);
}

/** The geometry and material instances of a look, always together (A9). */
function lookComponents(
  look: BlockLook,
  geometryId: string,
  names: ReadonlyMap<string, string>,
  seeThrough: boolean,
  facts: BedrockAddonFacts,
): JsonObject {
  const { components, geometries } = facts.blocks;
  const material = (texture: string, method: string): JsonObject => ({
    texture: names.get(texture) ?? texture,
    render_method: renderMethod(facts, method),
  });
  if (look.form === 'cross') {
    return {
      [components.geometry]: geometries.cross,
      [components.materialInstances]: { '*': material(look.texture, CUTOUT) },
    };
  }
  if (look.form === 'full_block') {
    const method = seeThrough ? CUTOUT : OPAQUE;
    const counts = new Map<string, number>();
    for (const face of FACES) counts.set(look.faces[face], (counts.get(look.faces[face]) ?? 0) + 1);
    let common = look.faces.north;
    for (const face of FACES) {
      if ((counts.get(look.faces[face]) ?? 0) > (counts.get(common) ?? 0))
        common = look.faces[face];
    }
    const instances: JsonObject = { '*': material(common, method) };
    for (const face of FACES) {
      if (look.faces[face] !== common) instances[face] = material(look.faces[face], method);
    }
    return {
      [components.geometry]: geometries.fullBlock,
      [components.materialInstances]: instances,
    };
  }
  const instances: JsonObject = {};
  const first = Object.values(look.instances)[0];
  if (first !== undefined) instances['*'] = material(first, CUTOUT);
  for (const [name, texture] of Object.entries(look.instances)) {
    instances[name] = material(texture, CUTOUT);
  }
  return { [components.geometry]: geometryId, [components.materialInstances]: instances };
}

/** The block's drops: the `minecraft:loot` value and a table of its own, and what is named. */
interface Drops {
  table?: string;
  file?: BedrockFile;
  note?: Note;
}

/** The Bedrock path of a loot table id. */
function lootPath(facts: BedrockAddonFacts, id: string): string {
  const full = withNamespace(id);
  const colon = full.indexOf(':');
  return `${facts.paths.behaviour.lootTables}/${full.slice(0, colon)}/${full.slice(colon + 1)}.json`;
}

/**
 * The block's drops (D11): itself by Bedrock's default for `"loot": "self"`; a project loot table
 * by its path (the loot table part writes it); nothing, as in Java, through an empty table of its
 * own when the block names no table the project has.
 */
function dropsOf(
  element: Element,
  data: JsonObject,
  hasItem: boolean,
  context: BedrockLowerContext,
): Drops {
  const { facts } = context;
  const loot = nonEmptyString(data.loot);
  if (loot === SELF_LOOT && hasItem) return {};
  const ownTable = nonEmptyString(data.loot_table);
  const named = ownTable ?? (loot !== undefined && !LOOT_PRESETS.includes(loot) ? loot : undefined);
  const javaPath = element.id.slice(element.id.indexOf(':') + 1);
  const table = named ?? `${namespaceOf(element.id)}:blocks/${javaPath}`;
  if (namespaceOf(withNamespace(table)) === 'minecraft') {
    return {
      note: {
        reason: 'not-checked',
        part: 'its drops',
        words:
          "Its drops use one of Minecraft's own loot tables, whose Bedrock name MSM has not checked: it drops itself on Bedrock.",
        ...(named === undefined ? {} : { at: ownTable === undefined ? '/loot' : '/loot_table' }),
      },
    };
  }
  if (context.projectElement(LOOT_TABLE_KIND, withNamespace(table)) !== undefined) {
    return { table: lootPath(facts, table) };
  }
  const { namespace, name } = splitBedrockId(context.bedrockId);
  const path = `${facts.paths.behaviour.lootTables}/${namespace}/blocks/${name}.json`;
  return { table: path, file: { pack: 'behaviour', path, contents: { json: { pools: [] } } } };
}

/** Mining, explosions, light and fire, by the facts' formulas (A3). */
function valueComponents(data: JsonObject, facts: BedrockAddonFacts, notes: Note[]): JsonObject {
  const { components, fields, values } = facts.blocks;
  const behaviours = componentsOf(data);
  const breakable = isRecord(behaviours['msm:breakable']) ? behaviours['msm:breakable'] : undefined;
  const out: JsonObject = {};
  const clampedNote = (part: string, java: number, value: number, at: string): void => {
    notes.push({
      reason: 'out-of-range',
      part,
      words: `${sentence(part)} of ${java} becomes ${value} on Bedrock, inside the range it takes.`,
      at,
    });
  };
  const hardness = numberOf(breakable, 'hardness') ?? DEFAULT_HARDNESS;
  if (hardness === UNBREAKABLE) {
    out[components.destructibleByMining] = false;
  } else {
    const { value, clamped } = componentValue(values.hardness, hardness);
    if (clamped) clampedNote('its hardness', hardness, value, BREAKABLE_AT('hardness'));
    out[components.destructibleByMining] = { [fields.secondsToDestroy]: value };
  }
  const resistance = numberOf(breakable, 'resistance') ?? DEFAULT_RESISTANCE;
  const explosion = componentValue(values.blastResistance, resistance);
  if (explosion.clamped) {
    clampedNote(
      'its explosion resistance',
      resistance,
      explosion.value,
      BREAKABLE_AT('resistance'),
    );
  }
  out[components.destructibleByExplosion] = { [fields.explosionResistance]: explosion.value };
  const emitter = isRecord(behaviours['msm:light_emitter'])
    ? behaviours['msm:light_emitter']
    : undefined;
  const level = numberOf(emitter, 'level');
  if (level !== undefined) {
    const { value, clamped } = componentValue(values.light, level);
    if (clamped) clampedNote('its light', level, value, '/components/msm:light_emitter/level');
    if (value !== values.light.default) out[components.lightEmission] = value;
  }
  const flammable = isRecord(behaviours['msm:flammable']) ? behaviours['msm:flammable'] : undefined;
  if (flammable !== undefined) {
    // MSM's `burn_odds` is how readily fire spreads to the block (planks 5), `ignite_odds` how
    // readily it burns away (planks 20): Bedrock's catch and destroy chances, the same numbers.
    const burn = componentValue(values.catchChance, numberOf(flammable, 'burn_odds') ?? 0);
    const ignite = componentValue(values.destroyChance, numberOf(flammable, 'ignite_odds') ?? 0);
    out[components.flammable] = {
      [fields.catchChance]: burn.value,
      [fields.destroyChance]: ignite.value,
    };
  }
  return out;
}

/** What of the block's behaviours, sounds, tool and item Bedrock is not given, by name. */
function behaviourNotes(
  data: JsonObject,
  bedrockId: string,
  element: Element,
  facts: BedrockAddonFacts,
): {
  notes: Note[];
  entries: BedrockSharedEntry[];
} {
  const notes: Note[] = [];
  const entries: BedrockSharedEntry[] = [];
  const behaviours = componentsOf(data);
  for (const [component, reason, part, words] of BEHAVIOUR_NOTES) {
    if (behaviours[component] === undefined) continue;
    notes.push({
      reason,
      part,
      words: words.startsWith(' is') ? `${sentence(part)}${words}` : words,
      at: `/components/${component}`,
    });
  }
  const breakable = isRecord(behaviours['msm:breakable']) ? behaviours['msm:breakable'] : undefined;
  const toolField =
    breakable?.tool !== undefined
      ? 'tool'
      : breakable?.min_tier !== undefined
        ? 'min_tier'
        : breakable?.requires_tool === true
          ? 'requires_tool'
          : undefined;
  if (toolField !== undefined) {
    notes.push({
      reason: 'no-component',
      part: 'its tool',
      words: 'Bedrock is not told which tool it needs: any tool mines it, and it always drops.',
      at: BREAKABLE_AT(toolField),
    });
  }
  const soundType = nonEmptyString(data.sound_type);
  if (soundType !== undefined) {
    const group = facts.blocks.soundGroups[soundType];
    if (group === undefined) {
      notes.push({
        reason: 'not-checked',
        part: 'its sounds',
        words: `Its ${soundType.replaceAll('_', ' ')} sounds wait until MSM checks Bedrock's names for them: it sounds as Bedrock's default block.`,
        at: '/sound_type',
      });
    } else {
      entries.push({ kind: 'block_sound', block: bedrockId, sound: group });
    }
  }
  if (data.block_sounds !== undefined) {
    notes.push({
      reason: 'no-component',
      part: 'its own sounds',
      words:
        'Its own sounds are left out: Bedrock gives a block a sound group, not sounds of its own.',
      at: '/block_sounds',
    });
  }
  const item = data.item;
  if (item === false) {
    notes.push({
      reason: 'no-component',
      part: 'its item',
      words: 'Bedrock gives every block an item: its item is hidden from the menu.',
      at: '/item',
    });
  } else if (isRecord(item)) {
    const own = nonEmptyString(item.id);
    if (own !== undefined && withNamespace(own) !== element.id) {
      notes.push({
        reason: 'identifier-changed',
        part: "its item's name",
        words: "Its item takes the block's own name on Bedrock.",
        at: '/item/id',
      });
    }
    const stack = numberOf(item, 'max_stack_size');
    if (stack !== undefined && stack !== 64) {
      notes.push({
        reason: 'no-component',
        part: 'its stack size',
        words: 'Its item stacks to 64 on Bedrock.',
        at: '/item/max_stack_size',
      });
    }
    const rarity = nonEmptyString(item.rarity);
    if (rarity !== undefined && rarity !== 'common') {
      notes.push({
        reason: 'no-component',
        part: 'its rarity',
        words: "Its item's rarity is left out.",
        at: '/item/rarity',
      });
    }
    if (isRecord(item.components) && Object.keys(item.components).length > 0) {
      notes.push({
        reason: 'no-component',
        part: "its item's settings",
        words: "Its item's extra settings (such as burning in a furnace) are left out.",
        at: '/item/components',
      });
    }
  }
  return { notes, entries };
}

/** The menu category of the block's item (its creative tab through the facts' pairing). */
function menuCategory(data: JsonObject, facts: BedrockAddonFacts, notes: Note[]): string {
  const { menuCategories, tabs } = facts.blocks;
  const pick = (category: string): string =>
    menuCategories.includes(category) ? category : (menuCategories[0] ?? category);
  const item = data.item;
  const tab = isRecord(item) ? nonEmptyString(item.creative_tab) : undefined;
  if (tab === undefined) return pick(HIDDEN_CATEGORY);
  const id = withNamespace(tab);
  const paired = namespaceOf(id) === 'minecraft' ? tabs[id.slice(id.indexOf(':') + 1)] : undefined;
  if (paired !== undefined) return pick(paired);
  const category = pick(OWN_TAB_CATEGORY);
  notes.push({
    reason: 'no-twin',
    part: 'its creative tab',
    words: `Its creative tab has no twin on Bedrock: it shows in the ${sentence(category)} group.`,
    at: '/item/creative_tab',
  });
  return category;
}

/** The permutation condition that one of `values` of `state` holds. */
function condition(query: string, state: string, values: readonly string[]): string {
  return values.map((value) => `${query}('${state}') == '${value}'`).join(' || ');
}

/** One Bedrock state value's look, with its Java variant's key. */
interface StateLook {
  value: string;
  look: BlockLook;
  /** The outline of a slab's half. */
  bounds?: readonly number[];
}

/** The Java variants of the block type's blockstate: model and turn by variant key. */
function javaVariants(
  type: GoingType,
  context: TypeContext,
): Map<string, { model: string; x?: number; y?: number }> | undefined {
  const { slots } = blockTypeModels(type, context);
  if (Object.keys(slots).length === 0) return undefined;
  const blockstate = BLOCK_TYPE_LOWERINGS[type].blockstate(slots, context);
  const out = new Map<string, { model: string; x?: number; y?: number }>();
  const variants = isRecord(blockstate.variants) ? blockstate.variants : {};
  for (const [key, value] of Object.entries(variants)) {
    const first = Array.isArray(value) ? value[0] : value;
    if (!isRecord(first) || typeof first.model !== 'string') continue;
    out.set(key, {
      model: first.model,
      ...(typeof first.x === 'number' ? { x: first.x } : {}),
      ...(typeof first.y === 'number' ? { y: first.y } : {}),
    });
  }
  return out;
}

/** The model a variant draws: a generated one by its parent and textures, else by id. */
function sourceOf(type: GoingType, context: TypeContext, model: string): ModelSource {
  const generated = blockTypeModels(type, context).generated.find((spec) => spec.id === model);
  return generated === undefined
    ? model
    : { parent: generated.parent, textures: generated.textures };
}

/**
 * The block's part of the add-on.
 *
 * @param element - An `msm:block` element.
 * @param context - The lowering context: the facts, the Bedrock identifier, the project's pictures
 *   and models.
 * @returns The block file, its geometry file and drops, its pictures, sound group and name, and
 *   what is left out.
 */
export function lowerBlock(element: Element, context: BedrockLowerContext): BedrockLowering {
  const { facts } = context;
  const data: JsonObject = isRecord(element.data) ? element.data : {};
  if (facts.identifiers.reserved.includes(namespaceOf(element.id))) {
    return leftOutWhole(
      element,
      'minecraft-content',
      "It changes one of Minecraft's own blocks, which stays in the Java mod.",
    );
  }
  let type: BlockTypeName;
  try {
    type = blockTypeOf(data, element.id);
  } catch {
    return leftOutWhole(element, 'missing-name', 'Its block type is not one MSM knows.');
  }
  if (!isGoingType(type)) {
    return leftOutWhole(
      element,
      'needs-code',
      `${typeWords(type)} are left out: a Bedrock add-on makes them only with code.`,
    );
  }
  if (machineOf(data) !== undefined) {
    return leftOutWhole(
      element,
      'needs-code',
      'Machines are left out: a Bedrock add-on makes them only with code.',
    );
  }
  if (containerOf(data) !== undefined) {
    return leftOutWhole(
      element,
      'needs-code',
      'Blocks that hold items are left out: a Bedrock add-on makes them only with code.',
    );
  }
  if (!WEATHERING_GOES_PLAIN && componentsOf(data)['msm:weathering'] !== undefined) {
    return leftOutWhole(
      element,
      'needs-code',
      'Blocks that age are left out: a Bedrock add-on makes them only with code.',
    );
  }
  const colon = element.id.indexOf(':');
  const typeContext: TypeContext = {
    blockId: element.id,
    itemId: element.id,
    namespace: element.id.slice(0, colon),
    path: element.id.slice(colon + 1),
    data,
  };
  const variants = javaVariants(type, typeContext);
  if (variants === undefined)
    return leftOutWhole(element, 'missing-name', 'It has no model to draw.');
  const spec = STATE_SPECS[type];
  const notes: Note[] = [];
  const stateLooks: StateLook[] = [];
  for (const value of spec?.values ?? ['']) {
    const variant = variants.get(spec === undefined ? '' : spec.javaVariant(value));
    if (variant === undefined)
      return leftOutWhole(element, 'missing-name', 'It has no model to draw.');
    const result = blockLook(sourceOf(type, typeContext, variant.model), variant, context);
    if ('problem' in result)
      return leftOutWhole(element, result.problem.reason, result.problem.words);
    for (const note of result.notes) notes.push(note);
    stateLooks.push({
      value,
      look: result.look,
      ...(type === 'slab' && result.look.form === 'boxes' ? { bounds: result.look.bounds } : {}),
    });
  }
  if (type === 'slab') {
    notes.push({
      reason: 'block-state',
      part: 'its double slab',
      words: 'Two halves do not join into a double slab on Bedrock.',
      at: '/type',
    });
  }
  const pictures = picturesOf(
    stateLooks.map((one) => one.look),
    context,
  );
  if ('reason' in pictures) return leftOutWhole(element, pictures.reason, pictures.words);

  const { components, traits, permutationQuery } = facts.blocks;
  const { namespace, name } = splitBedrockId(context.bedrockId);
  const seeThrough = isSeeThroughBlock(data);
  const geometryBase = `geometry.${namespace}.${name}`;
  const geometries: { id: string; look: Extract<BlockLook, { form: 'boxes' }> }[] = [];
  const geometryIdOf = (look: BlockLook, value: string): string => {
    if (look.form !== 'boxes') return '';
    const known = geometries.find((one) => sameLook(one.look, look));
    if (known !== undefined) return known.id;
    const id = geometries.length === 0 ? geometryBase : `${geometryBase}_${value}`;
    geometries.push({ id, look });
    return id;
  };
  const stateComponents = (one: StateLook): JsonObject => {
    const out = lookComponents(
      one.look,
      geometryIdOf(one.look, one.value),
      pictures.names,
      seeThrough,
      facts,
    );
    if (one.bounds !== undefined) {
      out[components.collisionBox] = bedrockBox(one.bounds);
      out[components.selectionBox] = bedrockBox(one.bounds);
    }
    return out;
  };

  const base = stateLooks[0] as StateLook;
  const baseLook = stateComponents(base);
  const permutations: Json[] = [];
  const groups: { values: string[]; components: JsonObject }[] = [];
  for (const one of stateLooks.slice(1)) {
    const own = stateComponents(one);
    if (JSON.stringify(own) === JSON.stringify(baseLook)) continue;
    const group = groups.find((known) => JSON.stringify(known.components) === JSON.stringify(own));
    if (group === undefined) groups.push({ values: [one.value], components: own });
    else group.values.push(one.value);
  }
  if (spec !== undefined) {
    for (const group of groups) {
      permutations.push({
        condition: condition(permutationQuery, traits[spec.state], group.values),
        components: group.components,
      });
    }
  }

  const behaviour = behaviourNotes(data, context.bedrockId, element, facts);
  notes.push(...behaviour.notes);
  const category = menuCategory(data, facts, notes);
  const hasItem = data.item !== false;
  const drops = dropsOf(element, data, hasItem, context);
  if (drops.note !== undefined) notes.push(drops.note);

  const blockComponents: JsonObject = { ...valueComponents(data, facts, notes), ...baseLook };
  const shape = shapeOutline(data);
  if (shape !== undefined) {
    blockComponents[components.collisionBox] = shape.collision ? bedrockBox(shape.bounds) : false;
    blockComponents[components.selectionBox] = bedrockBox(shape.bounds);
    if (shape.boxes > 1) {
      notes.push({
        reason: 'no-component',
        part: 'its outline',
        words: 'Its outline is one box around all of its parts on Bedrock.',
        at: `/components/${SHAPE_COMPONENT}`,
      });
    }
  }
  if (seeThrough) blockComponents[components.lightDampening] = 0;
  if (drops.table !== undefined) blockComponents[components.loot] = drops.table;

  const description: JsonObject = {
    identifier: context.bedrockId,
    menu_category: { category },
  };
  if (spec !== undefined) {
    description.traits = { [traits[spec.trait]]: { enabled_states: [traits[spec.state]] } };
  }
  const minecraftBlock: JsonObject = { description, components: blockComponents };
  if (permutations.length > 0) minecraftBlock.permutations = permutations;

  const files: BedrockFile[] = [
    {
      pack: 'behaviour',
      path: `${facts.paths.behaviour.blocks}/${namespace}/${name}.json`,
      contents: {
        json: { format_version: facts.formatVersions.block, 'minecraft:block': minecraftBlock },
      },
    },
  ];
  if (geometries.length > 0) {
    files.push({
      pack: 'resources',
      path: `${facts.paths.resources.blockModels}/${namespace}/${name}.geo.json`,
      contents: {
        json: {
          format_version: facts.formatVersions.geometry,
          'minecraft:geometry': geometries.map((one) =>
            geometryEntry(one.id, one.look, facts.textures.blockSize),
          ),
        },
      },
    });
  }
  if (drops.file !== undefined) files.push(drops.file);

  const entries: BedrockSharedEntry[] = [...pictures.entries, ...behaviour.entries];
  const displayName = nonEmptyString(data.display_name);
  const code = facts.languages.fromJava[DISPLAY_NAME_LOCALE];
  if (displayName !== undefined && code !== undefined) {
    entries.push({
      kind: 'language',
      pack: 'resources',
      code,
      key: facts.languages.keys.block.replace(IDENTIFIER_SLOT, context.bedrockId),
      text: displayName,
    });
  }

  const seen = new Set<string>();
  const leftOut: BedrockLeftOut[] = [];
  for (const note of notes as (Note | ModelNote)[]) {
    const key = `${note.part ?? ''}\u0000${note.words}`;
    if (seen.has(key)) continue;
    seen.add(key);
    leftOut.push({ element: { id: element.id, kind: element.kind }, ...note });
  }
  return { files, entries, leftOut };
}
