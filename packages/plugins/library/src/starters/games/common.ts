/**
 * What the game types' starters share (ADR 0132; plan `docs/PLAN-game-studio.md` B733): the kind
 * ids of the Game and map Studio, the name question, the names the games plugin gives a game's
 * teams, tags and hooks, and the function tag that hangs a starter's own function on one of the
 * game's hooks ("a mechanic, a rule book or a story adds its function by writing the same tag
 * file", `@msm/plugin-games` `names.ts`). The library names kinds by id and never imports the games
 * plugin (ADR 0020), so the names are written here as the plugin writes them; the library's
 * tests export every starter, so a name that drifts fails there.
 */
import type {
  BundleContext,
  ContentBundleElement,
  JsonObject,
  ResourceLocation,
  StarterParameter,
} from '@msm/plugin-api';
import { element, KINDS, rl } from '../../content/bundle';
import {
  NAME_MAX_LENGTH,
  NAME_PATTERN,
  type NameForms,
  nameForms,
  readValues,
  stringValue,
} from '../../content/parameters';

/** The kinds of the Game and map Studio (ADR 0132 D1, D3) and the games kinds a type uses. */
export const GAME_TYPE_KINDS = Object.freeze({
  game: 'msm:game',
  kit: 'msm:kit',
  team: 'msm:team',
  area: 'msm:area',
  worldSetup: 'msm:world_setup',
});

/** The one question every game type asks (D7): the game's name. */
export function nameParameter(defaultName: string): StarterParameter {
  return {
    id: 'game_name',
    label: 'What is your game called?',
    description: `Ids derive from it: ${defaultName} gives ${nameForms(defaultName).id}.`,
    group: 'Game',
    type: 'string',
    default: defaultName,
    pattern: NAME_PATTERN,
    maxLength: NAME_MAX_LENGTH,
  };
}

/** The game's name forms, read from the answers. */
export function gameName(
  parameters: readonly StarterParameter[],
  context: BundleContext,
): NameForms {
  return nameForms(stringValue(readValues(parameters, context), 'game_name'));
}

/** `<ns>.<path>` with `/` as `.`: how the games kinds name a team or an entity tag. */
export const dotted = (namespace: string, path: string): string =>
  `${namespace}.${path.replace(/\//g, '.')}`;

/** The scoreboard team of a `msm:team` element `<ns>:<path>`. */
export const teamOf = (namespace: string, path: string): string => dotted(namespace, path);

/**
 * The entity tag the round gives a player of the game `<ns>:<path>`: `in` while they play a
 * round (`<ns>.game.<path>.in`).
 */
export const gameTagOf = (namespace: string, gamePath: string, name: string): string =>
  `${dotted(namespace, `game/${gamePath}`)}.${name}`;

/** The game's hook tag `#<ns>:msm_games/game/<path>/<hook>`, as an id without the `#`. */
export const gameHookId = (namespace: string, gamePath: string, hook: string): ResourceLocation =>
  rl(namespace, `msm_games/game/${gamePath}/${hook}`);

/** The game's own function `<ns>:msm_games/game/<path>/<name>`. */
export const gameFunctionId = (
  namespace: string,
  gamePath: string,
  name: string,
): ResourceLocation => rl(namespace, `msm_games/game/${gamePath}/${name}`);

/** A function element of the starter's own. */
export function functionElement(
  id: ResourceLocation,
  lines: readonly string[],
  notes: string,
): ContentBundleElement {
  return element(id, KINDS.function, { lines: [...lines] }, notes);
}

/**
 * A function tag on one of the game's hooks that runs the starter's own functions. The export
 * merges it with the tag the game writes (`replace` stays false).
 */
export function hookElement(
  namespace: string,
  gamePath: string,
  hook: string,
  functions: readonly ResourceLocation[],
  notes: string,
): ContentBundleElement {
  return element(
    gameHookId(namespace, gamePath, hook),
    KINDS.tagFunction,
    { values: [...functions] },
    notes,
  );
}

/** A team of a game: its colour, team mates who cannot hurt each other, a tag before names. */
export function teamElement(
  id: ResourceLocation,
  name: string,
  colour: string,
  notes: string,
): ContentBundleElement {
  const data: JsonObject = {
    name,
    colour,
    friendly_fire: false,
    see_invisible_friends: true,
    name_tags: 'always',
    collision: 'pushOtherTeams',
    prefix: `[${name}] `,
  };
  return element(id, GAME_TYPE_KINDS.team, data, notes);
}

/** A world setup of the game's own world (no World Type): how it starts, once. */
export function worldSetupData(options: {
  readonly gameMode: 'survival' | 'adventure';
  readonly message: string;
  readonly gameRules?: Readonly<Record<string, boolean | number>>;
  readonly start?: JsonObject;
}): JsonObject {
  const data: JsonObject = {
    world: { type: 'vanilla', nether: 'vanilla', end: 'vanilla' },
    spawn_radius: 0,
    game_mode: options.gameMode,
    difficulty: 'normal',
    game_rules: { ...(options.gameRules ?? {}) },
    new_player: { message: options.message },
  };
  if (options.start !== undefined) data.start = options.start;
  return data;
}

/** The pack note of every game type's starter: a game plays as a data pack. */
export const GAME_PACK_NOTES =
  'The pack description shown in the data pack list. The game is a data pack: put it in a world, or use Play my game.';
