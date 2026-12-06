/**
 * The Game Studio's model (ADR 0132 D1, D2; B732): the mechanics in the Studio's fixed order,
 * their plain names, the defaults a mechanic is added with, each game type's words (the heading
 * sentence and **New here?** of plan section 12), the lines of the Lifesteal sections, and what a
 * game's lowered files are made of in plain words. Pure: no React, no session.
 *
 * @packageDocumentation
 */

import { isPaperOnlyFile, type Json, type Project } from '@msm/core';
import { displayNameOf } from '../../../session/plain-problems';
import { elementsOf, isObject, type JsonObject, listOf, objectOf, textOf } from '../games-model';

/** The game's kind. */
export const GAME_KIND = 'msm:game';
/** The kit's kind. */
export const KIT_KIND = 'msm:kit';

/**
 * The mechanics of ADR 0132 D2: batch 1's eleven, then batch 2's eleven (B741), then batch 3's
 * eight (B881); each of batch 2's and 3's is offered once its section file says so (`./offered.ts`).
 */
export type MechanicType =
  | 'hearts'
  | 'tracker'
  | 'head_start'
  | 'elimination'
  | 'fall_out'
  | 'floor'
  | 'team_base'
  | 'generators'
  | 'shop'
  | 'border'
  | 'kit_on'
  | 'start_spots'
  | 'loot_refill'
  | 'grace'
  | 'healing'
  | 'vanishing_floor'
  | 'checkpoints'
  | 'secret_roles'
  | 'disguise'
  | 'plots'
  | 'themes'
  | 'voting'
  | 'flag'
  | 'hill'
  | 'series'
  | 'kit_choice'
  | 'mines'
  | 'selling'
  | 'ranks'
  | 'own_islands';

/**
 * The mechanics in the Game Studio's fixed order (the schema's `MechanicType` order, then its
 * `MoreMechanicType` order, then its `Batch3MechanicType` order).
 */
export const MECHANIC_ORDER: readonly MechanicType[] = Object.freeze([
  'hearts',
  'tracker',
  'head_start',
  'elimination',
  'fall_out',
  'floor',
  'team_base',
  'generators',
  'shop',
  'border',
  'kit_on',
  'start_spots',
  'loot_refill',
  'grace',
  'healing',
  'vanishing_floor',
  'checkpoints',
  'secret_roles',
  'disguise',
  'plots',
  'themes',
  'voting',
  'flag',
  'hill',
  'series',
  'kit_choice',
  'mines',
  'selling',
  'ranks',
  'own_islands',
]);

/** Whether `value` names a mechanic. */
export function isMechanicType(value: unknown): value is MechanicType {
  return typeof value === 'string' && (MECHANIC_ORDER as readonly string[]).includes(value);
}

/** A mechanic's name and what it adds, as **Add something to this game** lists them. */
export interface MechanicWords {
  readonly name: string;
  readonly adds: string;
}

/** Each mechanic's words. */
export const MECHANIC_WORDS: Readonly<Record<MechanicType, MechanicWords>> = Object.freeze({
  hearts: { name: 'Hearts', adds: 'Kill a player to take a heart; lose them all and you are out.' },
  tracker: { name: 'Tracking compass', adds: 'A compass that points at the players of a role.' },
  head_start: { name: 'Head start', adds: 'One role waits while the others get away.' },
  elimination: { name: 'Lives', adds: 'Players are out after a number of deaths.' },
  fall_out: { name: 'Falling out', adds: 'Players who fall below a height are out.' },
  floor: { name: 'A floor to break', adds: 'A floor players break under each other.' },
  team_base: { name: 'Team bases', adds: 'Each team comes back at its base while its bed stands.' },
  generators: { name: 'Generators', adds: 'Places that drop items every few seconds.' },
  shop: { name: 'Shops', adds: 'Traders or menus that sell gear for items.' },
  border: { name: 'World and border', adds: 'A border round the world the game is played in.' },
  kit_on: { name: 'Kits', adds: 'The gear players get at the start and when they come back.' },
  start_spots: {
    name: 'Start spots',
    adds: 'Each player or team starts on a spot of its own, with an island if you like.',
  },
  loot_refill: {
    name: 'Loot chests',
    adds: 'Chests filled with loot when a round starts and again every few minutes.',
  },
  grace: { name: 'A safe start', adds: 'Nobody can hurt anyone for a while after a round starts.' },
  healing: { name: 'Healing', adds: 'No healing by itself, and everyone’s health on show.' },
  vanishing_floor: {
    name: 'A floor that disappears',
    adds: 'Blocks vanish a moment after players step on them.',
  },
  checkpoints: { name: 'Checkpoints', adds: 'Checkpoints in order, a finish and best times.' },
  secret_roles: { name: 'Secret roles', adds: 'Only each player knows their own role.' },
  disguise: { name: 'Disguises', adds: 'Hiders look like a block or a mob until they are found.' },
  plots: { name: 'Build plots', adds: 'A walled plot for each builder.' },
  themes: { name: 'Themes', adds: 'Something to build, picked at random for each round.' },
  voting: { name: 'Voting', adds: 'Everyone scores each build, one vote each.' },
  flag: { name: 'Flags', adds: 'Each team has a flag to guard; take the others’ to your base.' },
  hill: { name: 'Hills', adds: 'Places to stand on that score points while you hold them.' },
  series: {
    name: 'A match of several rounds',
    adds: 'Best of three, five or seven rounds, with the winner of the match told.',
  },
  kit_choice: {
    name: 'Choosing a kit',
    adds: 'Players pick their gear from a few kits before a round.',
  },
  mines: { name: 'Mines', adds: 'Places full of blocks to mine that fill again by themselves.' },
  selling: { name: 'Selling', adds: 'Players sell what they mine or find for money.' },
  ranks: { name: 'Ranks', adds: 'Ranks players buy with their money, one after another.' },
  own_islands: { name: 'An island each', adds: 'Every player or team gets an island of its own.' },
});

/** The Studio sections of each mechanic, in order (Hearts has three, as the mock-up shows). */
export const MECHANIC_SECTIONS: Readonly<Record<MechanicType, readonly string[]>> = Object.freeze({
  hearts: ['game-hearts', 'game-hearts-zero', 'game-heart-items'],
  tracker: ['game-tracker'],
  head_start: ['game-head-start'],
  elimination: ['game-elimination'],
  fall_out: ['game-fall-out'],
  floor: ['game-floor'],
  team_base: ['game-team-base'],
  generators: ['game-generators'],
  shop: ['game-shop'],
  border: ['game-border'],
  kit_on: ['game-kit-on'],
  start_spots: ['game-start-spots'],
  loot_refill: ['game-loot-refill'],
  grace: ['game-grace'],
  healing: ['game-healing'],
  vanishing_floor: ['game-vanishing-floor'],
  checkpoints: ['game-checkpoints'],
  secret_roles: ['game-secret-roles'],
  disguise: ['game-disguise'],
  plots: ['game-plots'],
  themes: ['game-themes'],
  voting: ['game-voting'],
  flag: ['game-flag'],
  hill: ['game-hill'],
  series: ['game-series'],
  kit_choice: ['game-kit-choice'],
  mines: ['game-mines'],
  selling: ['game-selling'],
  ranks: ['game-ranks'],
  own_islands: ['game-own-islands'],
});

/** One mechanic of a game: its type, where it is stored and its data. */
export interface GameMechanic {
  readonly type: MechanicType;
  /** Its index in the game's `mechanics`. */
  readonly index: number;
  readonly data: JsonObject;
}

/** The game's mechanics in the Studio's order (each type once; a repeat is left to the checks). */
export function mechanicsOf(game: Json | undefined): GameMechanic[] {
  const seen = new Set<string>();
  const out: GameMechanic[] = [];
  listOf(objectOf(game).mechanics).forEach((value, index) => {
    if (!isObject(value) || !isMechanicType(value.type) || seen.has(value.type)) return;
    seen.add(value.type);
    out.push({ type: value.type, index, data: value });
  });
  return out.sort((a, b) => MECHANIC_ORDER.indexOf(a.type) - MECHANIC_ORDER.indexOf(b.type));
}

/** The mechanics a game does not have yet, in the Studio's order. */
export function missingMechanics(game: Json | undefined): MechanicType[] {
  const have = new Set(mechanicsOf(game).map((one) => one.type));
  return MECHANIC_ORDER.filter((type) => !have.has(type));
}

/** One role of a game, as the pickers show it. */
export interface GameRole {
  readonly id: string;
  readonly name: string;
}

/** The game's roles. */
export function rolesOf(game: Json | undefined): GameRole[] {
  return listOf(objectOf(game).roles).flatMap((value) => {
    if (!isObject(value)) return [];
    const id = textOf(value.id);
    return id === '' ? [] : [{ id, name: textOf(value.name) || id }];
  });
}

/** What a new mechanic is made with: the mod's own things where it needs them. */
export interface MechanicContext {
  readonly roles: readonly string[];
  readonly teams: readonly string[];
  readonly areas: readonly string[];
  readonly kits: readonly string[];
  /**
   * The island template **An island each** copies (B903): {@link ownIslandId} of the game, which
   * {@link ownIslandChanges} writes into the mod when the option is first turned on; without the
   * game's id, the mod's first building, else `<namespace>:island` in the mod's first namespace.
   */
  readonly island: string;
}

/** The context of {@link mechanicDefault} for a game in `project` (`gameId`: the game's id). */
export function mechanicContext(
  project: Project,
  game: Json | undefined,
  gameId?: string,
): MechanicContext {
  const ids = (kind: string) => elementsOf(project, kind).map((one) => one.id as string);
  return {
    roles: rolesOf(game).map((role) => role.id),
    teams: ids('msm:team'),
    areas: ids('msm:area'),
    kits: ids(KIT_KIND),
    island:
      gameId !== undefined
        ? ownIslandId(gameId)
        : (ids(TEMPLATE_KIND)[0] ?? `${project.namespaces[0]?.name ?? 'minecraft'}:island`),
  };
}

/** The structure template kind an island is. */
const TEMPLATE_KIND = 'minecraft:structure_template';
const LOOT_KIND = 'minecraft:loot_table';

/** The id of the island template **An island each** gives a game: `<game id>/island` (B903). */
export const ownIslandId = (gameId: string): string => `${gameId}/island`;

/** The id of that island's chest loot table: `<game id>/island_chest` (B903). */
export const ownIslandChestId = (gameId: string): string => `${gameId}/island_chest`;

/** A thing to write into the mod. */
export interface NewIslandThing {
  readonly id: string;
  readonly kind: string;
  readonly data: Json;
}

/**
 * What **An island each** writes into the mod when it is first turned on (B903, in place of the
 * id `minecraft:island`, which is no template): the Skyblock starter's island (its
 * `minecraft:structure_template` whose id ends in `/island`, the classic corner island with a tree
 * and a chest, drawn by the library from vanilla blocks) as {@link ownIslandId}, and the loot
 * table its chest names as {@link ownIslandChestId}, the chest pointed at it. `skyblock` is the
 * starter's bundle built in the mod's namespace with its defaults. Nothing is written when the
 * mod has the island already (the option turned on before), and the chest's loot table only when
 * the mod lacks it; nothing when the bundle has no island. With them, where players stand on it
 * (the Skyblock game's `spawn`), for the mechanic's `spawn`.
 */
export function ownIslandChanges(
  project: Project,
  gameId: string,
  skyblock: { readonly elements: readonly { id: string; kind: string; data: Json }[] },
): { readonly things: NewIslandThing[]; readonly spawn: readonly number[] | undefined } {
  // Where players stand on the island: the Skyblock game's own when it gives each an island, else
  // its world setup's start on the shared island (the grass by the tree).
  const game = skyblock.elements.find((one) => one.kind === 'msm:game');
  const setup = skyblock.elements.find((one) => one.kind === 'msm:world_setup');
  const own = listOf(isObject(game?.data) ? game.data.mechanics : undefined).find(
    (one) => isObject(one) && one.type === 'own_islands',
  );
  const start = isObject(setup?.data) ? setup.data.start : undefined;
  const pos = (value: Json | undefined): number[] | undefined =>
    Array.isArray(value) && value.length === 3 && value.every(Number.isInteger)
      ? (value as number[])
      : undefined;
  const spawn =
    pos(isObject(own) ? own.spawn : undefined) ?? pos(isObject(start) ? start.spawn : undefined);
  return { things: islandThings(project, gameId, skyblock), spawn };
}

/** The island and its chest's loot table of {@link ownIslandChanges}. */
function islandThings(
  project: Project,
  gameId: string,
  skyblock: { readonly elements: readonly { id: string; kind: string; data: Json }[] },
): NewIslandThing[] {
  const island = ownIslandId(gameId);
  const chest = ownIslandChestId(gameId);
  const have = new Set(
    project.namespaces.flatMap((namespace) => namespace.elements.map((one) => one.id as string)),
  );
  if (have.has(island)) return [];
  const template = skyblock.elements.find(
    (one) => one.kind === TEMPLATE_KIND && one.id.endsWith('/island'),
  );
  if (template === undefined || !isObject(template.data)) return [];
  const data = structuredClone(template.data) as JsonObject;
  const out: NewIslandThing[] = [];
  const entities = Array.isArray(data.block_entities) ? data.block_entities : [];
  for (const entity of entities) {
    if (!isObject(entity) || typeof entity.nbt !== 'string') continue;
    const named = /LootTable:"([^"]+)"/.exec(entity.nbt)?.[1];
    const table = skyblock.elements.find((one) => one.kind === LOOT_KIND && one.id === named);
    if (named === undefined || table === undefined) continue;
    entity.nbt = entity.nbt.replace(`LootTable:"${named}"`, `LootTable:"${chest}"`);
    if (!have.has(chest) && !out.some((one) => one.id === chest)) {
      out.push({ id: chest, kind: LOOT_KIND, data: structuredClone(table.data) });
    }
  }
  return [{ id: island, kind: TEMPLATE_KIND, data }, ...out];
}

/** A new mechanic of `type` with the defaults most games start from. */
export function mechanicDefault(type: MechanicType, context: MechanicContext): JsonObject {
  const [firstRole = 'runner', secondRole = 'hunter'] = context.roles;
  switch (type) {
    case 'hearts':
      return { type, start: 10, most: 20, per_kill: 1, at_zero: 'spectate', withdraw: false };
    case 'tracker':
      return {
        type,
        holder: secondRole,
        target: firstRole,
        every_seconds: 1,
        other_dimension: 'last_place',
      };
    case 'head_start':
      return { type, held: secondRole, seconds: 10, blind: false };
    case 'elimination':
      return { type, lives: 1, out: 'spectate', announce: true };
    case 'fall_out':
      return { type, below_y: 0, action: 'out' };
    case 'floor':
      return {
        type,
        area: context.areas[0] ?? '',
        block: 'minecraft:snow_block',
        tool: 'minecraft:diamond_shovel',
        drops: false,
      };
    case 'team_base': {
      const teams = context.teams.length === 0 ? [''] : context.teams.slice(0, 4);
      return {
        type,
        bases: teams.map((team, at) => ({
          team,
          bed: [at * 20, 64, 0],
          spawn: [at * 20, 65, 2],
        })),
        respawn_seconds: 5,
      };
    }
    case 'generators':
      return {
        type,
        generators: [{ at: [0, 64, 0], item: 'minecraft:iron_ingot', every_seconds: 2, cap: 32 }],
      };
    case 'shop':
      return {
        type,
        shops: [
          {
            name: 'Shop',
            at: [0, 64, 4],
            way: 'trader',
            offers: [
              {
                cost: { item: 'minecraft:iron_ingot', count: 4 },
                gives: { item: 'minecraft:white_wool', count: 16 },
              },
            ],
          },
        ],
      };
    case 'border':
      return { type, size: 5000 };
    case 'kit_on':
      return context.kits[0] === undefined
        ? { type }
        : { type, start: context.kits[0], respawn: context.kits[0] };
    case 'start_spots':
      return {
        type,
        spots: [
          { at: [0, 100, 0] },
          { at: [30, 100, 0] },
          { at: [0, 100, 30] },
          { at: [30, 100, 30] },
        ],
        per: 'player',
      };
    case 'loot_refill':
      return {
        type,
        chests: [{ at: [0, 64, 0], loot_table: 'minecraft:chests/simple_dungeon' }],
        every_seconds: 180,
        keep_loaded: true,
      };
    case 'grace':
      return { type, seconds: 60 };
    case 'healing':
      return { type, natural: false, under_names: true, in_list: true };
    case 'vanishing_floor':
      return {
        type,
        floors: [context.areas[0] ?? ''],
        block: 'minecraft:white_wool',
        delay_ticks: 6,
        falling: false,
      };
    case 'checkpoints':
      return {
        type,
        checkpoints: [{ from: [0, 64, 0], to: [2, 66, 2] }],
        finish: { from: [0, 64, 20], to: [2, 66, 22] },
        back: ['fall', 'trigger'],
        keep_best: true,
      };
    case 'secret_roles':
      return { type, roles: [firstRole], titles: [], quiet: true, at_death: 'clear' };
    case 'disguise':
      return {
        type,
        role: firstRole,
        as: 'block',
        block: 'minecraft:oak_leaves',
        found_by: ['hit', 'use'],
        when_found: 'seeker',
        seeker_role: secondRole,
      };
    case 'plots':
      return {
        type,
        origin: [0, 64, 0],
        size: 16,
        height: 32,
        count: 8,
        per_row: 4,
        gap: 4,
        rewall_seconds: 5,
        move_back: true,
        reset_between_rounds: true,
      };
    case 'themes':
      return {
        type,
        themes: [
          { name: 'A castle', weight: 1 },
          { name: 'A ship', weight: 1 },
          { name: 'A tree house', weight: 1 },
        ],
        show_title: true,
      };
    case 'voting':
      return { type, highest: 5, seconds_per_plot: 20, skip_own: true };
    case 'flag': {
      const [first = 'red', second = 'blue'] = context.teams;
      const base = context.areas[0] ?? 'base';
      return {
        type,
        flags: [
          { team: first, at: [-20, 64, 0], base },
          { team: second, at: [20, 64, 0], base: context.areas[1] ?? base },
        ],
        worn: true,
        glows: true,
        home_after_seconds: 30,
        teammate_returns: true,
        needs_own_flag_home: true,
        captures: 'captures',
      };
    }
    case 'hill':
      return {
        type,
        hills: [context.areas[0] ?? 'hill'],
        points: 'points',
        points_per_second: 1,
        contested: 'nobody',
        by: 'teams',
      };
    case 'series':
      return { type, best_of: 3, by: 'players', seconds_between: 5, winner_stays: false };
    case 'kit_choice': {
      const [first = 'kit', second = first] = context.kits;
      return {
        type,
        kits: [
          { kit: first, icon: 'minecraft:iron_sword' },
          { kit: second, icon: 'minecraft:bow' },
        ],
        when: 'lobby',
        default_kit: first,
        choose_seconds: 15,
      };
    }
    case 'mines':
      return {
        type,
        mines: [
          {
            name: 'Mine A',
            area: context.areas[0] ?? 'mine',
            blocks: [
              { block: 'minecraft:stone', weight: 80 },
              { block: 'minecraft:coal_ore', weight: 15 },
              { block: 'minecraft:iron_ore', weight: 5 },
            ],
            refill_seconds: 300,
            refill_share: 70,
            exit: [0, 65, 0],
          },
        ],
      };
    case 'selling':
      return {
        type,
        prices: [
          { item: 'minecraft:cobblestone', price: 1 },
          { item: 'minecraft:coal', price: 4 },
          { item: 'minecraft:iron_ingot', price: 10 },
        ],
        money: 'money',
        ways: ['trigger'],
        shows: ['sidebar'],
      };
    case 'ranks':
      return {
        type,
        ranks: [
          { id: 'a', name: 'A', price: 0, colour: 'gray' },
          { id: 'b', name: 'B', price: 1000, colour: 'green' },
          { id: 'c', name: 'C', price: 5000, colour: 'gold' },
        ],
        last: 'free',
      };
    case 'own_islands':
      return {
        type,
        island: context.island,
        per: 'player',
        origin: [0, 100, 0],
        step: 1000,
        columns: 10,
        spawn: [2, 1, 2],
        home: true,
      };
  }
}

/** A new role. */
export function roleDefault(existing: readonly string[]): JsonObject {
  let n = existing.length + 1;
  while (existing.includes(`role_${n}`)) n += 1;
  return { id: `role_${n}`, name: `Role ${n}`, count: 1 };
}

/** A new lobby. */
export const LOBBY_DEFAULT: JsonObject = Object.freeze({ spawn: [0, 100, 0], teams: 'auto' });

// Game types ------------------------------------------------------------------------------------

/** A game type's words in the Studio. */
export interface GameTypeWords {
  /** The type's name ("Bed Wars-style"). */
  readonly name: string;
  /** What the game is, one sentence (the heading line before "Change any part below"). */
  readonly sentence: string;
  /** **New here?**: what a first game of this type needs. */
  readonly newHere: string;
  /** Whether the type has a practice round (`gamehub/rounds`). */
  readonly round: boolean;
}

const DEFAULT_NEW_HERE =
  'A game needs a way to win a round. Add what makes it different below; everything is optional.';

/** The words of each game type (the catalogue's sentences, plan section 12). */
export const GAME_TYPE_WORDS: Readonly<Record<string, GameTypeWords>> = Object.freeze({
  lifesteal: {
    name: 'Lifesteal',
    sentence: 'Hearts move from the loser to the winner of every fight.',
    newHere:
      'A Lifesteal game needs a starting number of hearts and what happens when someone runs out. Everything else is optional.',
    round: true,
  },
  manhunt: {
    name: 'Manhunt',
    sentence: 'One runner beats the game while hunters track them with a compass.',
    newHere:
      'A hunt needs a runner, hunters and a way to win. The compass and the head start are optional.',
    round: true,
  },
  bed_wars: {
    name: 'Bed Wars-style',
    sentence:
      'Protect your team’s bed, buy gear with resources from generators, break the others’ beds.',
    newHere: 'This game needs teams with a base and a bed each. Generators and shops are optional.',
    round: true,
  },
  sky_battles: {
    name: 'Sky battles',
    sentence: 'Start on your own sky island with loot chests; last one standing wins.',
    newHere:
      'A sky battle needs a start spot for each player and loot in the chests. The border and a safe start are optional.',
    round: true,
  },
  spleef: {
    name: 'Spleef',
    sentence: 'Break the floor under the others with your shovel; last one up wins.',
    newHere:
      'A Spleef game needs a floor to break and a height players fall out below. Everything else is optional.',
    round: true,
  },
  tnt_run: {
    name: 'TNT run',
    sentence: 'The floor disappears behind you as you run; do not stop.',
    newHere:
      'A TNT run needs a floor that disappears and a height players fall out below. More floors under it are optional.',
    round: true,
  },
  hide_and_seek: {
    name: 'Hide and seek',
    sentence: 'Hiders blend in as blocks or mobs; seekers have a timer to find them.',
    newHere:
      'Hide and seek needs hiders and seekers, what hiders look like and a time limit. A head start for the hiders is optional.',
    round: true,
  },
  murder_mystery: {
    name: 'Murder mystery',
    sentence: 'One murderer, one detective with a bow, everyone else survives the round.',
    newHere:
      'A murder mystery needs secret roles: a murderer, a detective and everyone else. Their gear is optional.',
    round: true,
  },
  build_battle: {
    name: 'Build battle',
    sentence: 'Build to a theme against the clock, then everyone votes.',
    newHere:
      'A build battle needs a plot for each builder, a time to build and a vote at the end. Themes are optional.',
    round: true,
  },
  parkour: {
    name: 'Parkour',
    sentence: 'Checkpoints, a timer and a leaderboard on your own course.',
    newHere:
      'A parkour course needs checkpoints in order and a finish. Best times and a board are optional.',
    round: true,
  },
  survival_games: {
    name: 'Survival games',
    sentence: 'Loot chests in an arena, a shrinking border, last one standing.',
    newHere:
      'Survival games need loot chests and a way to win. A shrinking border and a safe start are optional.',
    round: true,
  },
  uhc: {
    name: 'UHC',
    sentence: 'No natural healing, a shrinking border, golden apples only.',
    newHere:
      'A UHC game needs healing turned off and a way to win. A shrinking border is optional.',
    round: true,
  },
  capture_the_flag: {
    name: 'Capture the flag',
    sentence: 'Take the other team’s banner to your base.',
    newHere: DEFAULT_NEW_HERE,
    round: false,
  },
  king_of_the_hill: {
    name: 'King of the hill',
    sentence: 'Hold the hill to score; first to the target wins.',
    newHere: DEFAULT_NEW_HERE,
    round: false,
  },
  duels: {
    name: 'Duels',
    sentence: 'One on one with a kit you choose, best of three.',
    newHere: DEFAULT_NEW_HERE,
    round: false,
  },
  skyblock: {
    name: 'Skyblock',
    sentence: 'Start on a tiny island in the void and grow it.',
    newHere: DEFAULT_NEW_HERE,
    round: false,
  },
  one_block: {
    name: 'One block',
    sentence: 'One block that refills with something new each time.',
    newHere: DEFAULT_NEW_HERE,
    round: false,
  },
  prison: {
    name: 'Prison',
    sentence: 'Mine ranks, sell blocks, rank up to get out.',
    newHere: DEFAULT_NEW_HERE,
    round: false,
  },
  custom: {
    name: 'Your own game',
    sentence: 'A game of your own, made from nothing.',
    newHere: DEFAULT_NEW_HERE,
    round: false,
  },
});

/** The words of a game type; an unknown type reads as a game of your own. */
export function gameTypeWords(type: string): GameTypeWords {
  return GAME_TYPE_WORDS[type] ?? (GAME_TYPE_WORDS.custom as GameTypeWords);
}

/** The game types in the schema's order, for the type choice in More options. */
export const GAME_TYPES: readonly string[] = Object.freeze(Object.keys(GAME_TYPE_WORDS));

// Words -----------------------------------------------------------------------------------------

/** "1 heart", "3 hearts". */
export function heartsWords(count: number): string {
  return count === 1 ? '1 heart' : `${count} hearts`;
}

/** A whole number with thousands marked ("5,000"). */
export function numberWords(value: number): string {
  return value.toLocaleString('en-GB');
}

/** A length of time in words ("1 hour", "90 minutes", "2 days", "45 seconds"). */
export function durationWords(seconds: number): string {
  const unit = durationUnitOf(seconds);
  const count = seconds / DURATION_UNITS[unit];
  const name = unit.slice(0, -1);
  return count === 1 ? `1 ${name}` : `${numberWords(count)} ${unit}`;
}

/** The units a length of time is typed in, in seconds. */
export const DURATION_UNITS = Object.freeze({
  seconds: 1,
  minutes: 60,
  hours: 3600,
  days: 86_400,
});

/** A unit of {@link DURATION_UNITS}. */
export type DurationUnit = keyof typeof DURATION_UNITS;

/** The largest unit that divides `seconds` evenly. */
export function durationUnitOf(seconds: number): DurationUnit {
  for (const unit of ['days', 'hours', 'minutes'] as const) {
    if (seconds >= DURATION_UNITS[unit] && seconds % DURATION_UNITS[unit] === 0) return unit;
  }
  return 'seconds';
}

/** What a player at zero hearts does, as the mock-up's "They" choice reads. */
export function atZeroLabels(startAgainHearts: number): Readonly<Record<string, string>> {
  return {
    spectate: 'Watch as a spectator until the next round',
    kept_out: 'Are kept out for a time',
    start_again: `Start again with ${heartsWords(startAgainHearts)}`,
  };
}

/** The hearts help line, by what other deaths do. */
export function heartsHelp(otherDeaths: string): string {
  return otherDeaths === 'keep'
    ? 'Only kills by another player count; falling or lava changes nothing.'
    : 'Only kills by another player count; falling or lava takes a heart away without giving it to anyone.';
}

/** Words of item ids written in capitals ("tnt" reads "TNT", B890). */
const CAPITAL_WORDS: Readonly<Record<string, string>> = Object.freeze({ tnt: 'TNT' });

/** Words for an item id ("netherite_scrap" reads "netherite scrap", "tnt" reads "TNT"). */
export function itemWords(id: string): string {
  const path = id.includes(':') ? id.slice(id.indexOf(':') + 1) : id;
  return (path.split('/').pop() ?? path)
    .split('_')
    .map((word) => CAPITAL_WORDS[word] ?? word)
    .join(' ');
}

const plural = (words: string, count: number): string => {
  if (count === 1) {
    return /^[aeiou]/.test(words) ? `an ${words}` : `a ${words}`;
  }
  if (words.endsWith('s') || words.endsWith('x') || words.endsWith('ch'))
    return `${count} ${words}es`;
  if (words.endsWith('y') && !/[aeiou]y$/.test(words)) return `${count} ${words.slice(0, -1)}ies`;
  return `${count} ${words}s`;
};

/** "a, b and c". */
export function listWords(parts: readonly string[]): string {
  if (parts.length <= 1) return parts[0] ?? '';
  return `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
}

/** Shorter words for the items recipes use most (`totem_of_undying` reads "totem"). */
const SHORT_ITEM_WORDS: Readonly<Record<string, string>> = Object.freeze({
  totem_of_undying: 'totem',
});

/** What a shaped recipe takes, in words ("4 diamond blocks, 4 netherite scraps and a totem"). */
export function recipeWords(recipe: Json | undefined): string | undefined {
  const data = objectOf(recipe);
  const key = objectOf(data.key);
  const counts = new Map<string, number>();
  for (const row of listOf(data.pattern)) {
    for (const symbol of textOf(row)) {
      const item = textOf(key[symbol]);
      if (symbol === ' ' || item === '') continue;
      counts.set(item, (counts.get(item) ?? 0) + 1);
    }
  }
  if (counts.size === 0) return undefined;
  return listWords(
    [...counts].map(([item, count]) => {
      const path = item.includes(':') ? item.slice(item.indexOf(':') + 1) : item;
      return plural(SHORT_ITEM_WORDS[path] ?? itemWords(item), count);
    }),
  );
}

/** The cells of a shaped recipe, row by row (nine, `''` for an empty cell). */
export function recipeCells(recipe: Json | undefined): string[] {
  const data = objectOf(recipe);
  const key = objectOf(data.key);
  const rows = listOf(data.pattern).map(textOf);
  const cells: string[] = [];
  for (let row = 0; row < 3; row += 1) {
    for (let column = 0; column < 3; column += 1) {
      const symbol = rows[row]?.[column] ?? ' ';
      cells.push(symbol === ' ' ? '' : textOf(key[symbol]));
    }
  }
  return cells;
}

/** A shaped recipe from nine cells: a letter per item, empty rows and columns at the edges cut. */
export function recipeFromCells(cells: readonly string[]): JsonObject | undefined {
  const letters = new Map<string, string>();
  const grid = [0, 1, 2].map((row) =>
    [0, 1, 2].map((column) => {
      const item = cells[row * 3 + column] ?? '';
      if (item === '') return ' ';
      let letter = letters.get(item);
      if (letter === undefined) {
        letter = String.fromCharCode(65 + letters.size);
        letters.set(item, letter);
      }
      return letter;
    }),
  );
  if (letters.size === 0) return undefined;
  const used = (row: number) => grid[row]?.some((cell) => cell !== ' ') === true;
  const usedColumn = (column: number) => grid.some((row) => row[column] !== ' ');
  const rows = [0, 1, 2].filter(used);
  const columns = [0, 1, 2].filter(usedColumn);
  const top = rows[0] ?? 0;
  const bottom = rows.at(-1) ?? 2;
  const left = columns[0] ?? 0;
  const right = columns.at(-1) ?? 2;
  const pattern: string[] = [];
  for (let row = top; row <= bottom; row += 1) {
    pattern.push((grid[row] ?? []).slice(left, right + 1).join(''));
  }
  const key: JsonObject = {};
  for (const [item, letter] of letters) key[letter] = item;
  return { pattern, key };
}

/** The game's name, or its type's when it has none. */
export function gameNameOf(game: Json | undefined): string {
  const data = objectOf(game);
  return textOf(data.name) || gameTypeWords(textOf(data.type)).name;
}

/** The names of the mod's things of `kind`, by id. */
export function namesOf(project: Project, kind: string): Map<string, string> {
  return new Map(elementsOf(project, kind).map((one) => [one.id as string, displayNameOf(one)]));
}

// What it is made of --------------------------------------------------------------------------

/** A lowered file as **What it is made of** reads it. */
export interface MadeOfFile {
  readonly path: string;
  readonly layer: string;
  /** The text of a function file, when it is one. */
  readonly text?: string;
}

/** What a game's lowered files are made of. */
export interface MadeOf {
  /** Whether everything is a data pack (or resource pack) file. */
  readonly withoutMods: boolean;
  /** The counts, by plain name, in the order they are said. */
  readonly counts: readonly { readonly name: string; readonly count: number }[];
  /** The scores the functions make. */
  readonly scores: number;
  /** The timers among the game's pieces. */
  readonly timers: number;
  /** Every file's path, sorted (More options). */
  readonly paths: readonly string[];
}

/** Data pack folders in the order they are said, with their singular words. */
const FOLDERS: readonly (readonly [string, string])[] = [
  ['function', 'function'],
  ['recipe', 'recipe'],
  ['advancement', 'advancement'],
  ['predicate', 'predicate'],
  ['item_modifier', 'item modifier'],
  ['loot_table', 'loot table'],
  ['dialog', 'dialog'],
  ['tags', 'tag'],
];

const SCORE_LINE = /(?:^|\n)\s*scoreboard objectives add (\S+)/g;

/** Kinds that only MSM's mod can run (B892's finding: Prison's `/sell`, `/rankup` and money line). */
const MOD_ONLY_KINDS: ReadonlySet<string> = new Set([
  'msm:command',
  'msm:hud',
  'msm:key_bind',
  'msm:script',
  'msm:vehicle',
]);

/**
 * The mod's other elements that only MSM's mod can run and that name one of the game's lowered
 * functions or scores: they come with the game, so it needs the mod (B892).
 */
export function modPartsOf(
  files: readonly MadeOfFile[],
  roundIds: ReadonlySet<string>,
  others: readonly { readonly id: string; readonly kind: string; readonly data: unknown }[],
): number {
  const named = new Set<string>();
  for (const file of files) {
    const fn = /^data\/([^/]+)\/function\/(.+)\.mcfunction$/.exec(file.path);
    if (fn !== null) named.add(`${fn[1]}:${fn[2]}`);
    if (file.text !== undefined) {
      for (const found of file.text.matchAll(SCORE_LINE)) named.add(found[1] as string);
    }
  }
  let count = 0;
  for (const one of others) {
    if (roundIds.has(one.id) || !MOD_ONLY_KINDS.has(one.kind)) continue;
    const text = JSON.stringify(one.data ?? null);
    const strings = text.match(/"(?:[^"\\]|\\.)*"/g) ?? [];
    if (strings.some((quoted) => named.has(JSON.parse(quoted) as string))) count += 1;
  }
  return count;
}

/**
 * Counts the files a game lowers to (with its pieces); see {@link MadeOf}. A game's Paper settings
 * (`msm/<ns>/paper/`, ADR 0134 D10) are left out: only a Paper server's plugin reads them, and the
 * game plays without mods all the same.
 */
export function madeOf(allFiles: readonly MadeOfFile[], timers: number, modParts = 0): MadeOf {
  const files = allFiles.filter((file) => !isPaperOnlyFile(file));
  const counts = new Map<string, number>();
  const scores = new Set<string>();
  let other = 0;
  for (const file of files) {
    const match = /^data\/[^/]+\/([^/]+)\//.exec(file.path);
    const folder = FOLDERS.find(([name]) => name === match?.[1]);
    if (folder === undefined) other += 1;
    else counts.set(folder[1], (counts.get(folder[1]) ?? 0) + 1);
    if (file.text !== undefined) {
      for (const found of file.text.matchAll(SCORE_LINE)) scores.add(found[1] as string);
    }
  }
  const ordered = FOLDERS.flatMap(([, words]) => {
    const count = counts.get(words);
    return count === undefined ? [] : [{ name: words, count }];
  });
  if (other > 0) ordered.push({ name: 'other file', count: other });
  return {
    withoutMods:
      modParts === 0 &&
      files.every((file) => file.layer === 'datapack' || file.layer === 'resourcepack'),
    counts: ordered,
    scores: scores.size,
    timers,
    paths: files.map((file) => file.path).sort(),
  };
}

/** "Plays without mods: a data pack with 2 functions, 1 recipe, a scoreboard and a timer." */
export function madeOfWords(made: MadeOf): string {
  const parts = made.counts.map((entry) =>
    entry.count === 1 ? `1 ${entry.name}` : `${entry.count} ${pluralName(entry.name)}`,
  );
  if (made.scores > 0) parts.push(made.scores === 1 ? 'a scoreboard' : `${made.scores} scores`);
  if (made.timers > 0) parts.push(made.timers === 1 ? 'a timer' : `${made.timers} timers`);
  const what = parts.length === 0 ? 'a data pack' : `a data pack with ${listWords(parts)}`;
  return made.withoutMods
    ? `Plays without mods: ${what}.`
    : `Needs MSM’s mod: ${what}, and parts only the mod can do.`;
}

const pluralName = (name: string): string => (name.endsWith('s') ? name : `${name}s`);

/** The mod's games-plugin kinds a game may name (lowered with it for the live view). */
export const GAME_PIECE_KINDS: readonly string[] = Object.freeze([
  'msm:team',
  'msm:area',
  'msm:timer',
  'msm:objective',
  KIT_KIND,
]);
