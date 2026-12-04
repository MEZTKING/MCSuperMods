/**
 * The game type TNT run (ADR 0132; plan `docs/PLAN-game-studio.md` section 2 and B747): "The
 * floor disappears behind you as you run; do not stop."
 *
 * It makes one `msm:game` of the type `tnt_run`: the arena of `content/arenas-run.ts` (two or
 * three floors of TNT inside glass walls over a pit with water at the bottom, and a waiting
 * balcony), placed high above the spawn when the first player joins, with the world spawn on the
 * balcony; an `msm:area` for each floor and one round them all; and a template of the floors
 * alone, which the game places again at the start of every round (its `floor` part). A round
 * starts five seconds after two players are waiting; everyone is put on the top floor (a function
 * on the game's `started` hook) in adventure mode, and every block of TNT a runner steps on turns
 * red at once and is gone six ticks later (`vanishing_floor`, K23). A runner who falls through the
 * lowest floor lands in the water and is out; the last one up wins (or everyone still up after
 * five minutes); then everyone goes back to the balcony. All of it lowers to plain data pack
 * files: it plays without mods.
 */
import type { BundleContext, ContentBundle, StarterParameter } from '@msm/plugin-api';
import { TNT_RUN_BLOCK, TNT_RUN_FLOORS, TNT_RUN_SIDE, tntRunArena } from '../../content/arenas-run';
import { element, KINDS, packElement, rl } from '../../content/bundle';
import { readValues, stringValue } from '../../content/parameters';
import {
  functionElement,
  GAME_PACK_NOTES,
  GAME_TYPE_KINDS,
  gameName,
  gameTagOf,
  hookElement,
  nameParameter,
  worldSetupData,
} from './common';
import type { GameTypeStarterSpec } from './spec';

/** The TNT run starter's questions (D7): the name and how many floors. */
export const TNT_RUN_PARAMETERS: readonly StarterParameter[] = Object.freeze([
  nameParameter('TNT run'),
  {
    id: 'floors',
    label: 'How many floors?',
    description: 'Runners who fall through one floor land on the next; more floors, longer rounds.',
    group: 'Game',
    type: 'choice',
    default: 'three',
    choices: TNT_RUN_FLOORS.map(({ value, label }) => ({ value, label })),
  },
]);

/** How long a round may last, in seconds, before everyone still up wins. */
const ROUND_SECONDS = 300;

const ORDINALS = ['Top', 'Middle', 'Bottom'] as const;

export function tntRunBundle(context: BundleContext): ContentBundle {
  const { namespace, projectName } = context;
  const name = gameName(TNT_RUN_PARAMETERS, context);
  const id = name.id;
  const choice =
    TNT_RUN_FLOORS.find(
      (entry) => entry.value === stringValue(readValues(TNT_RUN_PARAMETERS, context), 'floors'),
    ) ?? (TNT_RUN_FLOORS[1] as (typeof TNT_RUN_FLOORS)[number]);
  const arena = tntRunArena(choice.floors);
  const game = rl(namespace, id);
  const template = rl(namespace, `${id}/arena`);
  const floorsTemplate = rl(namespace, `${id}/floors`);
  const allFloors = rl(namespace, `${id}/all_floors`);
  const floorIds = arena.floors.map((_box, k) => rl(namespace, `${id}/floor_${k + 1}`));
  const onto = rl(namespace, `${id}/onto_floor`);
  const [mx, mz] = arena.middle;
  const top = arena.floors[0]?.from[1] ?? 0;
  const inRound = gameTagOf(namespace, id, 'in');
  const side = `${TNT_RUN_SIDE} by ${TNT_RUN_SIDE}`;
  const count = arena.floors.length;
  const floorWords = count === 2 ? 'two floors' : 'three floors';
  const nameOf = (k: number): string =>
    count === 2 ? (k === 0 ? 'Top' : 'Bottom') : (ORDINALS[k] as string);
  return {
    elements: [
      packElement(namespace, `${projectName}: ${name.display}, a TNT run game`, GAME_PACK_NOTES),
      element(
        rl(namespace, `${id}/world`),
        GAME_TYPE_KINDS.worldSetup,
        worldSetupData({
          gameMode: 'adventure',
          message: `Welcome to ${name.display}! Wait on the balcony; a round starts when two players are here. Keep running: the floor disappears behind you, and the last one up wins.`,
          gameRules: { spawn_monsters: false },
          start: { structure: template, at: [...arena.corner], spawn: [...arena.lobbyInside] },
        }),
        `How the world starts: your own world (no World Type to pick). When the first player joins, the arena ${template} is placed with its corner at ${arena.corner.join(' ')}, high above the spawn, and the world spawn is set on its balcony. Players are in adventure mode on normal difficulty, monsters do not spawn, and each new player gets a welcome, once. It lowers to plain data pack files.`,
      ),
      element(
        template,
        KINDS.structureTemplate,
        arena.data,
        `The arena: ${floorWords} of TNT, ${side}, five blocks apart, inside glass walls over a pit with water at the bottom, and a balcony four blocks deep on the north side where players wait, with a lantern on each outer corner. Drawn from vanilla blocks named by id; change it in the Structure Studio.`,
      ),
      element(
        floorsTemplate,
        KINDS.structureTemplate,
        arena.floorsData,
        `The floors alone: ${floorWords} of TNT, ${side}. The game places it again at the corner of ${allFloors} at the start of every round, so the holes of the last round are filled. Change it with the arena.`,
      ),
      ...arena.floors.map((box, k) =>
        element(
          rl(namespace, `${id}/floor_${k + 1}`),
          GAME_TYPE_KINDS.area,
          {
            name: `${nameOf(k)} floor`,
            dimension: 'minecraft:overworld',
            from: [...box.from],
            to: [...box.to],
          },
          `The ${nameOf(k).toLowerCase()} floor: the ${side} layer of TNT at height ${box.from[1]}.`,
        ),
      ),
      element(
        allFloors,
        GAME_TYPE_KINDS.area,
        {
          name: 'All the floors',
          dimension: 'minecraft:overworld',
          from: [...arena.allFloors.from],
          to: [...arena.allFloors.to],
        },
        `The box round every floor, from the bottom one to the top one. The game places the floors' template at its low corner at the start of every round.`,
      ),
      functionElement(
        onto,
        [
          `# Puts the players of a round of ${name.display} on the top floor (the game's started hook).`,
          `spreadplayers ${mx} ${mz} 3 ${arena.spreadRange} under ${top + 2} false @a[tag=${inRound}]`,
        ],
        `Spreads everyone in the round over the top floor, at least three blocks apart, when the round starts: the game runs it from its started hook (the function tag beside it).`,
      ),
      hookElement(
        namespace,
        id,
        'started',
        [onto],
        `Hangs ${onto} on the game's started hook, so players go from the balcony onto the top floor when a round starts. The export merges it with the hook the game writes.`,
      ),
      element(
        game,
        GAME_TYPE_KINDS.game,
        {
          type: 'tnt_run',
          name: name.display,
          players: { min: 2, max: 16 },
          round: {
            kind: 'rounds',
            start: 'enough_players',
            countdown: 5,
            length: ROUND_SECONDS,
            win: [
              { type: 'last_standing', by: 'players' },
              { type: 'timer_ends', winner: 'still_in' },
            ],
            after: 'lobby',
          },
          lobby: { spawn: [...arena.lobby], teams: 'none' },
          mechanics: [
            {
              type: 'vanishing_floor',
              floors: [...floorIds],
              block: TNT_RUN_BLOCK,
              delay_ticks: 6,
              falling: false,
            },
            {
              type: 'floor',
              area: allFloors,
              block: TNT_RUN_BLOCK,
              // Not given: a floor in a game with vanishing floors only rebuilds them.
              tool: 'minecraft:feather',
              drops: false,
              structure: floorsTemplate,
              // The area's corners, as the game's expander copies them: written here too so the
              // project's checks know the rebuild function and a game lowered on its own (the
              // live view's round) rebuilds the floors. Move the floors with both.
              from: [...arena.allFloors.from],
              to: [...arena.allFloors.to],
            },
            { type: 'fall_out', below_y: arena.fallOutBelow, action: 'out' },
          ],
        },
        `The game: ${name.display}, made by the TNT run type. Players wait on the balcony; five seconds after two are there a round starts, the floors are built again and everyone is put on the top floor in adventure mode. Every block of TNT a runner steps on turns red at once and is gone six ticks later, so keep moving. A runner below height ${arena.fallOutBelow} has fallen through the last floor and is out; the last one up wins, or everyone still up after five minutes. Then everyone goes back to the balcony. Adventure mode keeps the arena safe from players' hands, not from thrown things such as ender pearls: give none. Change any of it in the Game Studio; it all lowers to plain data pack files.`,
      ),
    ],
    assets: [],
  };
}

/** The TNT run starter. */
export const tntRunStarter: GameTypeStarterSpec = {
  listed: true,
  id: 'tnt-run',
  title: 'TNT run',
  description:
    'The floor disappears behind you as you run; do not stop. Two or three floors of TNT high above the spawn, with a balcony to wait on: rounds start when two players are there, every block you step on is gone a moment later, and the last one up wins. It plays as a vanilla data pack.',
  layers: ['datapack'],
  build: tntRunBundle,
  parameters: TNT_RUN_PARAMETERS,
  extra: { game: { category: 'minigame', players: [2, 16] } },
};
