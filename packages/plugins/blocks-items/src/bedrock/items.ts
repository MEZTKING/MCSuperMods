/**
 * `msm:item` to Bedrock's item file, its icon and its words (ADR 0155 D6 and A4).
 *
 * What goes: the icon (the model's flat picture), the English name, the menu category by the
 * facts' pairing of creative tabs, stack size, rarity, burning in a furnace, durability, a tool's
 * damage, enchanting and the tier tag of a vanilla tier, food with its leftover, and armour as
 * wearable with its protection (no look when worn: reserve B1322). Vanilla items the file names
 * (a food's leftover, repair items) are {@link bedrockRef}s the host resolves to a name and a data
 * value; the fields that take them take a name only, so an item with a data value other than 0
 * is left out of the field by the host, by name (A4).
 *
 * What does not: throwing items, bags, bundles, boats, bows, crossbows, shields and horse or
 * wolf armour (whole), and by name what MSM's mod does with an item, the item's particles and
 * vanilla components, a tool's mining speed (Bedrock's block tags are not checked yet: EL16), its
 * special attack and attack speed, and the effects of food.
 */
import {
  type BedrockAddonFacts,
  type BedrockFile,
  type BedrockLeftOut,
  type BedrockLeftOutReason,
  type BedrockLowerContext,
  type BedrockLowering,
  type BedrockSharedEntry,
  bedrockRef,
  type Element,
  type Json,
  type JsonObject,
  type TargetFacts,
} from '@msm/plugin-api';
import { isRecord } from '../lowering/paths';
import { nonEmptyString } from '../lowering/shared';
import { namespaceOf, withNamespace } from './geometry';

type Note = Omit<BedrockLeftOut, 'element'>;
/** Names a part left out or changed, and where it is in the element's data (ADR 0160 D6). */
type AddNote = (reason: BedrockLeftOutReason, part: string, words: string, at: string) => void;

/** Where the item's behaviours are in its data, and three of them (ADR 0160 D6). */
const COMPONENTS_AT = '/components';
const TOOL_AT = `${COMPONENTS_AT}/msm:tool`;
const ARMOUR_AT = `${COMPONENTS_AT}/msm:armor`;
const CONSUMABLE_AT = `${COMPONENTS_AT}/msm:consumable`;

const NOT_RUN = " is left out: Bedrock does not run MSM's mod.";
const NEEDS_CODE = ' are left out: a Bedrock add-on makes them only with code.';

/** Behaviours that leave the whole item out, with the item in words. */
const WHOLE: readonly (readonly [string, BedrockLeftOutReason, string])[] = [
  ['msm:throwable', 'no-runtime', "Throwing items are left out: they fly as MSM's own thing."],
  ['msm:item_inventory', 'needs-code', `Bags${NEEDS_CODE}`],
  ['msm:bundle', 'needs-code', `Bundles${NEEDS_CODE}`],
  ['msm:boat', 'needs-code', `Boats${NEEDS_CODE}`],
  ['msm:ranged_weapon', 'needs-code', `Bows and crossbows${NEEDS_CODE}`],
  ['msm:shield', 'needs-code', `Shields${NEEDS_CODE}`],
];

/**
 * Behaviours left out by name, the item going without them: reason, part, and the sentence (one
 * that starts with ` is` follows the part).
 */
const PARTS: readonly (readonly [string, BedrockLeftOutReason, string, string])[] = [
  ['msm:on_use', 'no-runtime', 'what it does when used', NOT_RUN],
  ['msm:on_hit', 'no-runtime', 'what it does when it hits', NOT_RUN],
  ['msm:on_use_on_block', 'no-runtime', 'what it does when used on a block', NOT_RUN],
  ['msm:while_held', 'no-runtime', 'what it does while held', NOT_RUN],
  ['msm:while_worn', 'no-runtime', 'what it does while worn', NOT_RUN],
  [
    'msm:death_protection',
    'needs-code',
    'saving its holder from death',
    ' is left out: a Bedrock add-on does that only with code.',
  ],
  [
    'msm:held_particles',
    'no-component',
    'its particles',
    "Its particles are left out: Bedrock's differ.",
  ],
  [
    'msm:components',
    'no-component',
    'its vanilla components',
    'Its vanilla components are left out.',
  ],
];

/**
 * Bedrock's highest stack size (the max stack size component's range; not in the facts yet).
 */
const MAX_STACK = 64;

/** Java's base attack damage of each tool type (MSM's format), before the material's bonus. */
const TYPE_DAMAGE: Readonly<Record<string, number>> = {
  sword: 3,
  axe: 6,
  pickaxe: 1,
  shovel: 1.5,
  hoe: -2,
};

/**
 * Bedrock's enchanting slot of each tool type and armour slot, and the wearable slot of each
 * armour slot: names from the schemas package's item forms at the paired version, not in the facts
 * yet. A mace has no enchanting slot.
 */
const ENCHANT_SLOTS: Readonly<Record<string, string>> = {
  sword: 'sword',
  axe: 'axe',
  pickaxe: 'pickaxe',
  shovel: 'shovel',
  hoe: 'hoe',
  spear: 'melee_spear',
  helmet: 'armor_head',
  chestplate: 'armor_torso',
  leggings: 'armor_legs',
  boots: 'armor_feet',
};
const WEAR_SLOTS: Readonly<Record<string, string>> = {
  helmet: 'slot.armor.head',
  chestplate: 'slot.armor.chest',
  leggings: 'slot.armor.legs',
  boots: 'slot.armor.feet',
};
/** Java's durability multiplier of each armour slot (MSM's format, ADR 0042 D1). */
const ARMOUR_DURABILITY: Readonly<Record<string, number>> = {
  helmet: 11,
  chestplate: 16,
  leggings: 15,
  boots: 13,
};
const DIGGERS: readonly string[] = ['pickaxe', 'axe', 'shovel', 'hoe'];

const recordOf = (value: Json | undefined): JsonObject | undefined =>
  isRecord(value) ? value : undefined;
const numberOf = (record: JsonObject | undefined, key: string): number | undefined => {
  const value = record?.[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
};

/** The Bedrock identifier of a project item, by the facts' character rule (A8). */
function projectName(facts: BedrockAddonFacts, id: string): string {
  const { replaced, replacement } = facts.identifiers;
  let out = withNamespace(id);
  for (const char of replaced) out = out.replaceAll(char, replacement);
  return out;
}

/**
 * A Java item named in a field that takes a name: a reference for a vanilla item (A4), with the
 * place in the element's data that names it.
 */
function itemName(facts: BedrockAddonFacts, id: string, at: string): Json {
  const full = withNamespace(id);
  return namespaceOf(full) === 'minecraft'
    ? bedrockRef('item', full, undefined, at)
    : projectName(facts, full);
}

/** The model's flat picture and whether it is held as a tool, or why there is none. */
function iconOf(
  model: string | undefined,
  context: BedrockLowerContext,
): { texture: string; handheld: boolean } | Note {
  let id = model === undefined ? undefined : withNamespace(model);
  let handheld = false;
  for (let depth = 0; id !== undefined && depth < 8; depth++) {
    if (namespaceOf(id) === 'minecraft') {
      if (/^minecraft:item\/handheld/.test(id)) handheld = true;
      if (/^minecraft:item\/(generated|handheld)/.test(id)) break;
      return {
        reason: 'not-checked',
        words: `It uses Minecraft's own model ${id}, whose Bedrock picture MSM has not checked yet.`,
      };
    }
    const data = recordOf(context.projectElement('minecraft:model', id)?.data);
    if (data === undefined)
      return { reason: 'missing-name', words: `Its model ${id} is not in the project.` };
    const layer = nonEmptyString(recordOf(data.textures)?.layer0);
    if (layer !== undefined) {
      const parent = nonEmptyString(data.parent);
      return { texture: withNamespace(layer), handheld: handheld || /handheld/.test(parent ?? '') };
    }
    id = nonEmptyString(data.parent);
    id = id === undefined ? undefined : withNamespace(id);
  }
  return { reason: 'no-component', words: 'It has no flat picture, which a Bedrock item needs.' };
}

/** The members of a project item tag as Bedrock item names, or why they cannot be listed. */
function repairItems(tag: string, at: string, context: BedrockLowerContext, note: AddNote): Json[] {
  const id = tag.replace(/^#/, '');
  const values = context.projectElement('minecraft:tag/item', withNamespace(id))?.data;
  const listed = isRecord(values) && Array.isArray(values.values) ? values.values : undefined;
  const members = (listed ?? []).map((one) =>
    isRecord(one) ? nonEmptyString(one.id) : nonEmptyString(one),
  );
  if (listed === undefined || members.some((one) => one === undefined || one.startsWith('#'))) {
    note(
      'missing-name',
      'repairing it',
      "Repairing it is left out: Bedrock takes items one by one, and its tag is not a plain list of the project's.",
      at,
    );
    return [];
  }
  return (members as string[]).map((one) => itemName(context.facts, one, at));
}

/** The numbers of a vanilla tool of a tier and type (ADR 0050), when the target has them. */
function vanillaTool(target: TargetFacts, tier: string, type: string) {
  const name = tier === 'wood' ? 'wooden' : tier === 'gold' ? 'golden' : tier;
  return target.items?.vanillaTools?.[name]?.[type];
}

/**
 * The item's part of the add-on.
 *
 * @param element - An `msm:item` element.
 * @param context - The lowering context: the facts, the Bedrock identifier and the project.
 * @returns The item file, its icon and name, and what is left out.
 */
export function lowerItem(element: Element, context: BedrockLowerContext): BedrockLowering {
  const { facts } = context;
  const names = facts.items.components;
  const data: JsonObject = isRecord(element.data) ? element.data : {};
  const behaviours = recordOf(data.components) ?? {};
  const whole = (reason: BedrockLeftOutReason, words: string): BedrockLowering => ({
    files: [],
    entries: [],
    leftOut: [{ element: { id: element.id, kind: element.kind }, reason, words }],
  });
  if (facts.identifiers.reserved.includes(namespaceOf(element.id))) {
    return whole(
      'minecraft-content',
      "It changes one of Minecraft's own items, which stays in the Java mod.",
    );
  }
  for (const [component, reason, words] of WHOLE) {
    if (behaviours[component] !== undefined) return whole(reason, words);
  }
  const armour = recordOf(behaviours['msm:armor']);
  const slot = nonEmptyString(armour?.slot);
  if (slot !== undefined && WEAR_SLOTS[slot] === undefined) {
    return whole('needs-code', `Horse and wolf armour${NEEDS_CODE}`);
  }
  const icon = iconOf(nonEmptyString(data.model), context);
  if ('reason' in icon) return whole(icon.reason, icon.words);
  const picture = context.pictureOf(icon.texture);
  if (picture === undefined)
    return whole('missing-name', `Its picture ${icon.texture} is not in the project.`);

  const notes: Note[] = [];
  const note: AddNote = (reason, part, words, at) => {
    notes.push({ reason, part, words, at });
  };
  for (const [component, reason, part, words] of PARTS) {
    if (behaviours[component] !== undefined) {
      const lead = words.startsWith(' ') ? `${part.charAt(0).toUpperCase()}${part.slice(1)}` : '';
      note(reason, part, `${lead}${words}`, `${COMPONENTS_AT}/${component}`);
    }
  }
  if (data.compost !== undefined) {
    note('no-component', 'composting it', 'Composting it is left out.', '/compost');
  }
  const out: JsonObject = { [names.icon]: picture };
  const tags: string[] = [];
  let stack = numberOf(data, 'max_stack_size') ?? 64;
  let durability = numberOf(recordOf(behaviours['msm:durability']), 'max');
  let enchant: [string | undefined, number | undefined] | undefined;
  /** Where the enchanting value and the repair items are named. */
  let enchantAt = '';
  let repair: string | undefined;
  let repairAt = '';
  if (icon.handheld) out[names.handEquipped] = true;

  const tool = recordOf(behaviours['msm:tool']);
  const type = nonEmptyString(tool?.type);
  if (tool !== undefined && type !== undefined) {
    const tier = tool.tier;
    const custom = recordOf(tier);
    const stats = typeof tier === 'string' ? vanillaTool(context.target, tier, type) : undefined;
    const base = TYPE_DAMAGE[type] ?? 0;
    const bonus =
      numberOf(custom, 'attack_damage_bonus') ??
      (stats === undefined ? 0 : stats.attackDamage - 1 - base);
    const damage = (numberOf(tool, 'attack_damage') ?? base) + bonus;
    // Bedrock's `minecraft:damage` takes a whole number: Bedrock Dedicated Server 1.26.71.1
    // refuses the item for a fraction (B1445: "invalid numeric value"), so the nearest one goes.
    const whole = Math.round(damage);
    if (whole > 0) out[names.damage] = whole;
    durability ??= numberOf(custom, 'durability') ?? stats?.durability;
    enchant = [ENCHANT_SLOTS[type], numberOf(custom, 'enchantment_value') ?? stats?.enchantability];
    enchantAt = `${TOOL_AT}/type`;
    repair = nonEmptyString(custom?.repair_items);
    repairAt = `${TOOL_AT}/tier/repair_items`;
    out[names.handEquipped] = true;
    if (typeof tier === 'string') {
      const tag = facts.items.toolTiers[tier];
      if (tag !== undefined) tags.push(tag);
      else {
        note(
          'no-twin',
          'its tier',
          `Bedrock has no ${tier} tier: it counts as no tier.`,
          `${TOOL_AT}/tier`,
        );
      }
    }
    if (DIGGERS.includes(type)) {
      note(
        'not-checked',
        'its mining speed',
        "Its mining speed waits until MSM checks Bedrock's block tags: it mines as fast as a hand.",
        `${TOOL_AT}/type`,
      );
    } else if (type !== 'sword') {
      note(
        'needs-code',
        'its special attack',
        'Its special attack is left out: a Bedrock add-on does that only with code.',
        `${TOOL_AT}/type`,
      );
    }
    if (tool.attack_speed !== undefined) {
      note(
        'no-component',
        'its attack speed',
        'Its attack speed is left out: Bedrock has none.',
        `${TOOL_AT}/attack_speed`,
      );
    }
  }

  if (armour !== undefined && slot !== undefined) {
    const material = armour.material;
    const custom = recordOf(material);
    const wearable: JsonObject = { slot: WEAR_SLOTS[slot] as string };
    const protection = numberOf(recordOf(custom?.defense), slot);
    if (protection !== undefined) wearable.protection = protection;
    out[names.wearable] = wearable;
    if (custom === undefined) {
      note(
        'not-checked',
        'its armour points',
        `Its armour points, durability and enchanting are left out: MSM does not hold vanilla ${String(material)} armour's numbers yet.`,
        `${ARMOUR_AT}/material`,
      );
    } else {
      const base = numberOf(custom, 'durability');
      if (base !== undefined) durability ??= base * (ARMOUR_DURABILITY[slot] ?? 1);
      enchant = [ENCHANT_SLOTS[slot], numberOf(custom, 'enchantment_value')];
      enchantAt = `${ARMOUR_AT}/slot`;
      repair = nonEmptyString(custom.repair_items);
      repairAt = `${ARMOUR_AT}/material/repair_items`;
      const tough = (numberOf(custom, 'toughness') ?? 0) > 0;
      if (tough || (numberOf(custom, 'knockback_resistance') ?? 0) > 0) {
        note(
          'no-component',
          'its toughness',
          'Its toughness and knockback resistance are left out: Bedrock gives armour only protection.',
          `${ARMOUR_AT}/material/${tough ? 'toughness' : 'knockback_resistance'}`,
        );
      }
    }
    note(
      'no-component',
      'its look when worn',
      'Its look when worn is left out: MSM does not write worn armour for Bedrock yet.',
      ARMOUR_AT,
    );
  }

  if (durability !== undefined) out[names.durability] = { max_durability: durability };
  if (enchant !== undefined && (enchant[1] ?? 0) > 0) {
    if (enchant[0] === undefined) {
      note('no-twin', 'its enchanting', 'Bedrock has no enchanting slot for it.', enchantAt);
    } else {
      out[names.enchantable] = { slot: enchant[0], value: enchant[1] as number };
    }
  }
  if (repair !== undefined) {
    const items = repairItems(repair, repairAt, context, note);
    if (items.length > 0)
      out[names.repairable] = { repair_items: items.map((one) => ({ items: [one] })) };
  }
  if (tags.length > 0) out[names.tags] = { tags };

  const food = recordOf(behaviours['msm:food']);
  const consumable = recordOf(behaviours['msm:consumable']);
  if (food !== undefined || consumable !== undefined) {
    const bedrockFood: JsonObject = {
      nutrition: numberOf(food, 'nutrition') ?? 0,
      saturation_modifier: numberOf(food, 'saturation') ?? 0,
      can_always_eat: food === undefined || food.can_always_eat === true,
    };
    const leftover = nonEmptyString(consumable?.converts_to);
    if (leftover !== undefined) {
      bedrockFood.using_converts_to = itemName(facts, leftover, `${CONSUMABLE_AT}/converts_to`);
    }
    out[names.food] = bedrockFood;
    out[names.useModifiers] = { use_duration: numberOf(consumable, 'seconds') ?? 1.6 };
    const animation = nonEmptyString(consumable?.animation) ?? 'eat';
    if (animation !== 'none') out[names.useAnimation] = animation;
    if (Array.isArray(consumable?.effects) && consumable.effects.length > 0) {
      note(
        'needs-code',
        'its effects',
        'The effects it gives are left out: a Bedrock item gives them only with code.',
        `${CONSUMABLE_AT}/effects`,
      );
    }
    const own =
      consumable?.sound !== undefined
        ? 'sound'
        : consumable?.particles === false
          ? 'particles'
          : consumable?.cooldown_seconds !== undefined
            ? 'cooldown_seconds'
            : undefined;
    if (own !== undefined) {
      note(
        'no-component',
        'its sound and cooldown',
        'Its own sound, particles and cooldown are left out.',
        `${CONSUMABLE_AT}/${own}`,
      );
    }
  }

  if (durability !== undefined || tool !== undefined || armour !== undefined) stack = 1;
  if (stack > MAX_STACK) {
    note(
      'out-of-range',
      'its stack size',
      `It stacks to ${MAX_STACK} on Bedrock, not ${stack}.`,
      '/max_stack_size',
    );
    stack = MAX_STACK;
  }
  if (stack !== 64) out[names.maxStackSize] = stack;
  const rarity = nonEmptyString(data.rarity);
  if (rarity !== undefined && rarity !== 'common') out[names.rarity] = rarity;
  const burn = numberOf(recordOf(data.fuel), 'burn_seconds');
  if (burn !== undefined) out[names.fuel] = { duration: burn };

  const entries: BedrockSharedEntry[] = [
    {
      kind: 'picture',
      list: 'item',
      name: picture,
      java: `assets/${icon.texture.replace(':', '/textures/')}.png`,
    },
  ];
  const key = facts.languages.keys.item.replace('<identifier>', context.bedrockId);
  const displayName = nonEmptyString(data.display_name);
  const code = facts.languages.fromJava.en_us;
  if (displayName !== undefined && code !== undefined) {
    out[names.displayName] = { value: key };
    entries.push({ kind: 'language', pack: 'resources', code, key, text: displayName });
  }

  const tab = nonEmptyString(data.creative_tab);
  const { menuCategories, tabs } = facts.items;
  const tabId = tab === undefined ? undefined : withNamespace(tab);
  let category =
    tabId === undefined
      ? 'none'
      : namespaceOf(tabId) === 'minecraft'
        ? tabs[tabId.slice(10)]
        : undefined;
  if (category === undefined) {
    category = 'items';
    note(
      'no-twin',
      'its creative tab',
      'Its creative tab has no twin on Bedrock: it shows in the Items group.',
      '/creative_tab',
    );
  }
  if (!menuCategories.includes(category)) category = menuCategories[0] ?? category;

  const colon = context.bedrockId.indexOf(':');
  const file: BedrockFile = {
    pack: 'behaviour',
    path: `${facts.paths.behaviour.items}/${context.bedrockId.slice(0, colon)}/${context.bedrockId.slice(colon + 1)}.json`,
    contents: {
      json: {
        format_version: facts.formatVersions.item,
        'minecraft:item': {
          description: { identifier: context.bedrockId, menu_category: { category } },
          components: out,
        },
      },
    },
  };
  return {
    files: [file],
    entries,
    leftOut: notes.map((note) => ({ element: { id: element.id, kind: element.kind }, ...note })),
  };
}
