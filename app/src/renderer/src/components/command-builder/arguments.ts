/**
 * The picker of each argument of the command tree (B743): who (players and mobs), where
 * (positions), a thing (an item, block, mob, effect and the other ids, the mod's own first), a
 * number, yes or no, a game mode, a text, or a word typed as it is; and each argument's label in
 * plain words.
 *
 * Pure: no React.
 *
 * @packageDocumentation
 */

import type { CommandNode } from './tree';

/** The kinds of picker. */
export type PickerKind =
  | 'who'
  | 'where'
  | 'where2'
  | 'thing'
  | 'number'
  | 'yes-no'
  | 'game-mode'
  | 'text'
  | 'word';

/** One argument's picker. */
export interface ArgumentPicker {
  readonly kind: PickerKind;
  /** The label, in plain words. */
  readonly label: string;
  /** For `thing`: the registry its ids come from (`item`, `block`, `entity_type`, `function`…). */
  readonly registry?: string;
  /** For `who`: only one at a time (no "every player"). */
  readonly single?: boolean;
  /** For `who`: players only (no mobs). */
  readonly playersOnly?: boolean;
  /** For `number`: whole numbers only, and the limits. */
  readonly integer?: boolean;
  readonly min?: number;
  readonly max?: number;
  /** For `text`: written as a text component (a quoted string). */
  readonly component?: boolean;
}

/** Plain labels of the arguments' names in the tree. */
const LABELS: Readonly<Record<string, string>> = Object.freeze({
  targets: 'Who',
  target: 'Who',
  player: 'Who',
  players: 'Who',
  entity: 'Who',
  entities: 'Who',
  destination: 'To whom',
  location: 'Where',
  pos: 'Where',
  position: 'Where',
  from: 'From',
  to: 'To',
  begin: 'From',
  end: 'To',
  item: 'Item',
  block: 'Block',
  count: 'How many',
  amount: 'How many',
  maxCount: 'Most of them',
  score: 'Score',
  objective: 'Score name',
  criteria: 'What it counts',
  displayName: 'Shown as',
  message: 'Message',
  effect: 'Effect',
  seconds: 'Seconds',
  amplifier: 'Strength',
  hideParticles: 'Hide the swirls',
  name: 'Name',
  time: 'Time',
  value: 'Value',
  gamemode: 'Game mode',
  rule: 'Rule',
  sound: 'Sound',
  source: 'Heard as',
  volume: 'Volume',
  pitch: 'Pitch',
  enchantment: 'Enchantment',
  level: 'Level',
  team: 'Team',
  title: 'Title',
  structure: 'Structure',
  biome: 'Biome',
  dimension: 'Dimension',
  rotation: 'Turn',
  facingLocation: 'Facing',
  path: 'Path',
  nbt: 'Data',
  tag: 'Tag',
  particle: 'Particle',
  speed: 'Speed',
  duration: 'Duration',
  weather: 'Weather',
  advancement: 'Goal',
  recipe: 'Recipe',
  loot_table: 'Loot table',
  dialog: 'Dialog',
  function: 'Function',
  slot: 'Slot',
  operation: 'How',
  source_objective: 'From the score',
  id: 'Name',
});

/** The plain label of an argument named `name` in the tree. */
export function argumentLabel(name: string): string {
  const known = LABELS[name];
  if (known !== undefined) return known;
  const words = name
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replaceAll('_', ' ')
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The registries of the id arguments, by parser. */
const REGISTRY_OF_PARSER: Readonly<Record<string, string>> = Object.freeze({
  'minecraft:item_stack': 'item',
  'minecraft:item_predicate': 'item',
  'minecraft:block_state': 'block',
  'minecraft:block_predicate': 'block',
  'minecraft:function': 'function',
  'minecraft:particle': 'particle_type',
  'minecraft:dimension': 'dimension',
  'minecraft:loot_table': 'loot_table',
  'minecraft:dialog': 'dialog',
  'minecraft:objective': 'objective',
  'minecraft:team': 'team',
});

const bare = (id: string): string => id.replace(/^minecraft:/, '');

/** The picker of an argument node named `name`. */
export function argumentPicker(name: string, node: CommandNode): ArgumentPicker {
  const label = argumentLabel(name);
  const props = node.properties ?? {};
  const limits = {
    ...(typeof props.min === 'number' ? { min: props.min } : {}),
    ...(typeof props.max === 'number' ? { max: props.max } : {}),
  };
  switch (node.parser) {
    case 'minecraft:entity':
      return {
        kind: 'who',
        label,
        single: props.amount === 'single',
        playersOnly: props.type === 'players',
      };
    case 'minecraft:game_profile':
      return { kind: 'who', label, playersOnly: true };
    case 'minecraft:score_holder':
      return { kind: 'who', label, single: props.amount === 'single' };
    case 'minecraft:vec3':
    case 'minecraft:block_pos':
      return { kind: 'where', label };
    case 'minecraft:vec2':
    case 'minecraft:column_pos':
    case 'minecraft:rotation':
      return { kind: 'where2', label };
    case 'brigadier:integer':
    case 'brigadier:long':
      return { kind: 'number', label, integer: true, ...limits };
    case 'brigadier:float':
    case 'brigadier:double':
      return { kind: 'number', label, ...limits };
    case 'minecraft:time':
      return { kind: 'number', label, integer: true, ...limits };
    case 'brigadier:bool':
      return { kind: 'yes-no', label };
    case 'minecraft:gamemode':
      return { kind: 'game-mode', label };
    case 'minecraft:component':
      return { kind: 'text', label: name === 'title' ? 'Title' : 'Text', component: true };
    case 'minecraft:message':
      return { kind: 'text', label };
    case 'brigadier:string':
      return props.type === 'word' ? { kind: 'word', label } : { kind: 'text', label };
    case 'minecraft:resource':
    case 'minecraft:resource_key':
    case 'minecraft:resource_or_tag':
    case 'minecraft:resource_or_tag_key': {
      const registry = typeof props.registry === 'string' ? bare(props.registry) : undefined;
      return registry === undefined ? { kind: 'word', label } : { kind: 'thing', label, registry };
    }
    default: {
      const registry = node.parser === undefined ? undefined : REGISTRY_OF_PARSER[node.parser];
      return registry === undefined ? { kind: 'word', label } : { kind: 'thing', label, registry };
    }
  }
}

/** The choices of a `who` picker: the selector and its words. */
export function whoChoices(picker: ArgumentPicker): { value: string; words: string }[] {
  const out = [
    { value: '@p', words: 'The nearest player' },
    { value: '@s', words: 'Whoever runs it' },
    { value: '@r', words: 'A random player' },
  ];
  if (picker.single !== true) out.push({ value: '@a', words: 'Every player' });
  if (picker.single !== true && picker.playersOnly !== true) {
    out.push({ value: '@e', words: 'Every mob and thing' });
  }
  return out;
}

/** The game modes and their words. */
export const GAME_MODES: readonly { value: string; words: string }[] = Object.freeze([
  { value: 'survival', words: 'Survival' },
  { value: 'creative', words: 'Creative' },
  { value: 'adventure', words: 'Adventure' },
  { value: 'spectator', words: 'Spectator' },
]);

/** The ids a thing picker starts with, by registry, when the game has them. */
const FIRST_THINGS: Readonly<Record<string, string>> = Object.freeze({
  item: 'bread',
  block: 'stone',
  entity_type: 'pig',
  mob_effect: 'speed',
  particle_type: 'heart',
  dimension: 'overworld',
  objective: 'points',
  team: 'red',
});

/**
 * The text a picker writes before anything is picked, so the line always reads: a thing is the
 * usual one of its registry (`bread`, `stone`, `pig`…) or the first id there is.
 *
 * @param ids - The ids a thing picker offers (the mod's own, then the game's), for `thing`.
 */
export function defaultValue(picker: ArgumentPicker, ids: readonly string[] = []): string {
  switch (picker.kind) {
    case 'who':
      return '@p';
    case 'where':
      return '~ ~ ~';
    case 'where2':
      return '~ ~';
    case 'number': {
      const min = picker.min ?? 0;
      return String(Math.max(min, Math.min(picker.max ?? 1, 1)));
    }
    case 'yes-no':
      return 'true';
    case 'game-mode':
      return 'survival';
    case 'thing': {
      const usual = FIRST_THINGS[picker.registry ?? ''];
      if (usual !== undefined && (ids.length === 0 || ids.includes(usual))) return usual;
      return ids[0] ?? usual ?? 'stone';
    }
    case 'text':
      return picker.component === true ? '"Hello"' : 'Hello';
    case 'word':
      return 'name';
  }
}

/** A text component's plain text when it is a quoted string, else `undefined`. */
export function plainOfComponent(value: string): string | undefined {
  if (!value.startsWith('"')) return undefined;
  try {
    const parsed = JSON.parse(value) as unknown;
    return typeof parsed === 'string' ? parsed : undefined;
  } catch {
    return undefined;
  }
}

/** Plain text as a text component (a quoted string). */
export function componentOfPlain(text: string): string {
  return JSON.stringify(text);
}
