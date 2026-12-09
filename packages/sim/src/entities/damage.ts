/**
 * How hard the player hits a mob in Try it (B1167, ADR 0147 D4 as amended by A6): what the held
 * item deals and how fast it recharges, and the attack cooldown's scale.
 *
 * Every number comes from the measured facts (`PreviewFacts.mobLife`, plugin API 1.47.0): the
 * bare hand's damage and attack speed, and each vanilla item that differs from the hand. A
 * project item takes, in this order:
 *
 * 1. `minecraft:attribute_modifiers` in its `msm:components` (they replace the item's own, as in
 *    the game): the hand's numbers plus every `add_value` modifier of `attack_damage` and
 *    `attack_speed` worn in the main hand;
 * 2. `msm:tool` (ADR 0042, 0044): a vanilla tier without overrides is the vanilla tool of that
 *    tier and type (an iron sword is `minecraft:iron_sword`); a custom material or an override is
 *    worked out as the runtime builds the tool (the type's iron-tier base, the material's bonus),
 *    with the bases and bonuses read back from the measured vanilla tools, taking the wooden
 *    tier's bonus as 0 (about right; the measured sample project's tools match, B1156);
 * 3. else the hand, as the game gives any other item.
 *
 * The lowered files carry no `attribute_modifiers` for a tool (the runtime makes them from
 * `msm:tool`), which is why step 2 exists.
 */
import type { ItemCombatFacts, Json, JsonObject, MobLifeFacts } from '@msm/plugin-api';
import { readJsonFile } from '../blocks/catalogue.js';
import type { SimFiles } from '../types.js';

/** Where an item's numbers came from. */
export type ItemCombatSource = 'hand' | 'vanilla' | 'modifiers' | 'tool';

/** What an item deals in the main hand, and where the numbers came from. */
export interface ItemCombat extends ItemCombatFacts {
  readonly source: ItemCombatSource;
  /** What of the item's combat the preview leaves out, in plain words, when anything. */
  readonly said?: string;
}

const isRecord = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const numberOf = (value: Json | undefined): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined;

/** The word of a tier in vanilla's item ids (`wood` is `wooden`, `gold` is `golden`). */
const TIER_WORDS: Readonly<Record<string, string>> = { wood: 'wooden', gold: 'golden' };

const tierWord = (tier: string): string => TIER_WORDS[tier] ?? tier;

/** The vanilla item of a tool type and tier: `minecraft:iron_sword`, or the mace. */
function vanillaTool(type: string, tier: string): string {
  return type === 'mace' ? 'minecraft:mace' : `minecraft:${tierWord(tier)}_${type}`;
}

/** The item a stack id names without its components (`minecraft:air` is the empty hand). */
function isEmptyHand(item: string | undefined): boolean {
  return item === undefined || item === '' || item === 'minecraft:air';
}

/**
 * An item's lowered definition, `msm/<ns>/item/<path>.json`; `undefined` for a vanilla item or
 * one the project does not have.
 */
export function itemDefinition(files: SimFiles | undefined, item: string): JsonObject | undefined {
  if (files === undefined) return undefined;
  const colon = item.indexOf(':');
  if (colon <= 0) return undefined;
  const definition = readJsonFile(
    files,
    `msm/${item.slice(0, colon)}/item/${item.slice(colon + 1)}.json`,
  );
  return isRecord(definition) ? definition : undefined;
}

/** The modifiers of a `minecraft:attribute_modifiers` component in either of its forms. */
function modifiersOf(component: Json | undefined): readonly Json[] | undefined {
  if (Array.isArray(component)) return component;
  if (isRecord(component) && Array.isArray(component.modifiers)) return component.modifiers;
  return undefined;
}

/** Whether a modifier's slot counts in the main hand. */
const MAIN_HAND_SLOTS = new Set(['mainhand', 'hand', 'any']);

/** The numbers of `minecraft:attribute_modifiers`, or `undefined` when the item has none. */
function fromModifiers(definition: JsonObject, hand: ItemCombatFacts): ItemCombat | undefined {
  const passthrough = definition.components;
  if (!isRecord(passthrough)) return undefined;
  const vanilla = passthrough['msm:components'];
  if (!isRecord(vanilla)) return undefined;
  const modifiers = modifiersOf(vanilla['minecraft:attribute_modifiers']);
  if (modifiers === undefined) return undefined;
  let damage = hand.damage;
  let attackSpeed = hand.attackSpeed;
  let other = false;
  for (const modifier of modifiers) {
    if (!isRecord(modifier)) continue;
    const type = typeof modifier.type === 'string' ? modifier.type : '';
    const slot = typeof modifier.slot === 'string' ? modifier.slot : 'any';
    const amount = numberOf(modifier.amount);
    const operation = typeof modifier.operation === 'string' ? modifier.operation : 'add_value';
    const isDamage = type.endsWith('attack_damage');
    const isSpeed = type.endsWith('attack_speed');
    if (!isDamage && !isSpeed) continue;
    if (!MAIN_HAND_SLOTS.has(slot) || amount === undefined) continue;
    if (operation !== 'add_value') {
      other = true;
      continue;
    }
    if (isDamage) damage += amount;
    else attackSpeed += amount;
  }
  return {
    damage: Math.max(0, damage),
    attackSpeed: Math.max(0, attackSpeed),
    source: 'modifiers',
    ...(other
      ? { said: 'attribute modifiers that multiply attack damage or speed (the preview adds only)' }
      : {}),
  };
}

/** The numbers of an `msm:tool`, or `undefined` when the item is not a tool. */
function fromTool(definition: JsonObject, facts: MobLifeFacts): ItemCombat | undefined {
  const components = definition.components;
  if (!isRecord(components)) return undefined;
  const tool = components['msm:tool'];
  if (!isRecord(tool) || typeof tool.type !== 'string') return undefined;
  const type = tool.type;
  const items = facts.items;
  const hand = facts.hand;
  const damageOverride = numberOf(tool.attack_damage);
  const speedOverride = numberOf(tool.attack_speed);
  const tier = tool.tier;
  // A vanilla tier with no override: the vanilla tool itself, as measured.
  if (typeof tier === 'string' && damageOverride === undefined && speedOverride === undefined) {
    const same = items[vanillaTool(type, tier)];
    if (same !== undefined) return { ...same, source: 'tool' };
  }
  const iron = items[vanillaTool(type, 'iron')];
  const ironSword = items['minecraft:iron_sword'];
  const woodenSword = items['minecraft:wooden_sword'];
  if (iron === undefined || ironSword === undefined || woodenSword === undefined) {
    return {
      ...hand,
      source: 'hand',
      said: `the attack damage of a ${type.replaceAll('_', ' ')} (the preview hits with the hand's)`,
    };
  }
  // The wooden tier's bonus is 0, so a tier's bonus is its sword's damage over the wooden one's.
  const ironBonus = ironSword.damage - woodenSword.damage;
  let bonus: number;
  if (typeof tier === 'string') {
    const sword = items[vanillaTool('sword', tier)];
    bonus = sword === undefined ? ironBonus : sword.damage - woodenSword.damage;
  } else if (isRecord(tier)) {
    bonus = numberOf(tier.attack_damage_bonus) ?? 0;
  } else {
    bonus = ironBonus;
  }
  const damage =
    damageOverride === undefined
      ? iron.damage - ironBonus + bonus
      : hand.damage + damageOverride + bonus;
  const tierSpeed =
    typeof tier === 'string'
      ? (items[vanillaTool(type, tier)]?.attackSpeed ?? iron.attackSpeed)
      : iron.attackSpeed;
  const attackSpeed = speedOverride === undefined ? tierSpeed : hand.attackSpeed + speedOverride;
  return { damage: Math.max(0, damage), attackSpeed: Math.max(0, attackSpeed), source: 'tool' };
}

/**
 * What `item` deals in the main hand and its attack speed (see the module comment). `files` are
 * the area's lowered files, for a project item's definition.
 */
export function itemCombat(
  item: string | undefined,
  facts: MobLifeFacts,
  files?: SimFiles,
): ItemCombat {
  if (isEmptyHand(item)) return { ...facts.hand, source: 'hand' };
  const id = item as string;
  const vanilla = facts.items[id];
  if (vanilla !== undefined) return { ...vanilla, source: 'vanilla' };
  const definition = itemDefinition(files, id);
  if (definition !== undefined) {
    const own = fromModifiers(definition, facts.hand) ?? fromTool(definition, facts);
    if (own !== undefined) return own;
  }
  return { ...facts.hand, source: 'hand' };
}

/**
 * The share of an item's damage a swing deals (A6): `floor + (1 - floor) * s * s`, with
 * `s = min(1, (ticks since the last swing + 0.5) / (20 / attack speed))`. A speed of 0 never
 * charges.
 */
export function attackScale(ticksSinceSwing: number, attackSpeed: number, floor: number): number {
  const charged = attackSpeed <= 0 ? 0 : Math.min(1, (ticksSinceSwing + 0.5) / (20 / attackSpeed));
  return floor + (1 - floor) * charged * charged;
}

/** What a hit does to a mob inside or outside its hurt time (A6). */
export interface HurtResult {
  /** The health it loses: 0, the whole amount, or what it exceeds the last hit by. */
  readonly dealt: number;
  /** Whether the hit starts a new hurt time (outside one). */
  readonly restarts: boolean;
}

/**
 * The hurt window (A6): outside it a hit deals all of `amount` and starts a new one; inside it
 * only a stronger hit than the last lands, dealing the difference, and the window goes on.
 */
export function hurtBy(amount: number, lastHurt: number, inWindow: boolean): HurtResult {
  if (!inWindow) return { dealt: amount, restarts: true };
  return { dealt: amount > lastHurt ? amount - lastHurt : 0, restarts: false };
}
