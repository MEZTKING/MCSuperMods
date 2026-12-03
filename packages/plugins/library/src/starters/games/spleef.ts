/**
 * The game type Spleef (ADR 0132; plan `docs/PLAN-game-studio.md` section 2): "Break the floor
 * under the others with your shovel; last one up wins."
 *
 * It makes one `msm:game` of the type `spleef`: the arena of `content/arenas.ts` (a snow floor
 * over a pit with water at the bottom, and a waiting balcony), placed high above the spawn when the
 * first player joins, with the world spawn on the balcony; an `msm:area` for the floor, which the
 * game fills with snow again at the start of every round; a lobby on the balcony. A round starts
 * ten seconds after two players are waiting (five second countdown); everyone is spread over the
 * floor (a function on the game's `started` hook), plays in adventure mode with a diamond shovel
 * that breaks only snow at once, and broken snow drops nothing. A player who falls through is out,
 * and the last one up wins (or everyone still up after five minutes); then everyone goes back to
 * the balcony. All of it lowers to plain data pack files: it plays without mods.
 */
import type { BundleContext, ContentBundle, StarterParameter } from '@msm/plugin-api';
import { SPLEEF_SIZES, spleefArena } from '../../content/arenas';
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

/** The Spleef starter's questions (D7): the name and the floor's size. */
export const SPLEEF_PARAMETERS: readonly StarterParameter[] = Object.freeze([
  nameParameter('Spleef'),
  {
    id: 'size',
    label: 'How big is the floor?',
    description: 'Bigger floors suit more players.',
    group: 'Game',
    type: 'choice',
    default: 'medium',
    choices: SPLEEF_SIZES.map(({ value, label }) => ({ value, label })),
  },
]);

/** How long a round may last, in seconds, before everyone still up wins. */
const ROUND_SECONDS = 300;

export function spleefBundle(context: BundleContext): ContentBundle {
  const { namespace, projectName } = context;
  const name = gameName(SPLEEF_PARAMETERS, context);
  const id = name.id;
  const size =
    SPLEEF_SIZES.find(
      (entry) => entry.value === stringValue(readValues(SPLEEF_PARAMETERS, context), 'size'),
    ) ?? (SPLEEF_SIZES[1] as (typeof SPLEEF_SIZES)[number]);
  const arena = spleefArena(size.side);
  const game = rl(namespace, id);
  const template = rl(namespace, `${id}/arena`);
  const floor = rl(namespace, `${id}/floor`);
  const spread = rl(namespace, `${id}/onto_floor`);
  const [mx, mz] = arena.floorMiddle;
  const inRound = gameTagOf(namespace, id, 'in');
  const side = `${size.side} by ${size.side}`;
  return {
    elements: [
      packElement(namespace, `${projectName}: ${name.display}, a Spleef game`, GAME_PACK_NOTES),
      element(
        rl(namespace, `${id}/world`),
        GAME_TYPE_KINDS.worldSetup,
        worldSetupData({
          gameMode: 'adventure',
          message: `Welcome to ${name.display}! Wait on the balcony; a round starts when two players are here. Break the snow under the others with your shovel: the last one up wins.`,
          gameRules: { spawn_monsters: false },
          start: { structure: template, at: [...arena.corner], spawn: [...arena.lobbyInside] },
        }),
        `How the world starts: your own world (no World Type to pick). When the first player joins, the arena ${template} is placed with its corner at ${arena.corner.join(' ')}, high above the spawn, and the world spawn is set on its balcony. Players are in adventure mode on normal difficulty, monsters do not spawn, and each new player gets a welcome, once. It lowers to plain data pack files.`,
      ),
      element(
        template,
        KINDS.structureTemplate,
        arena.data,
        `The arena: a ${side} snow floor over a pit with water at the bottom, stone brick walls two blocks above the floor, and a balcony four blocks deep on the north side where players wait, with a lantern on each outer corner. Drawn from vanilla blocks named by id; change it in the Structure Studio.`,
      ),
      element(
        floor,
        GAME_TYPE_KINDS.area,
        {
          name: 'Floor',
          dimension: 'minecraft:overworld',
          from: [...arena.floorFrom],
          to: [...arena.floorTo],
        },
        `The floor: the ${side} layer of snow at height ${arena.floorFrom[1]}. The game fills it with snow again at the start of every round.`,
      ),
      functionElement(
        spread,
        [
          `# Spreads the players of a round of ${name.display} over the floor (the game's started hook).`,
          `spreadplayers ${mx} ${mz} 3 ${arena.spreadRange} under ${arena.floorFrom[1] + 2} false @a[tag=${inRound}]`,
        ],
        `Spreads everyone in the round over the floor, at least three blocks apart, when the round starts: the game runs it from its started hook (the function tag beside it).`,
      ),
      hookElement(
        namespace,
        id,
        'started',
        [spread],
        `Hangs ${spread} on the game's started hook, so players go from the balcony onto the floor when a round starts. The export merges it with the hook the game writes.`,
      ),
      element(
        game,
        GAME_TYPE_KINDS.game,
        {
          type: 'spleef',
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
              type: 'floor',
              area: floor,
              block: 'minecraft:snow_block',
              tool: 'minecraft:diamond_shovel',
              drops: false,
              // The area's corners, as the game's expander copies them: written here too so the
              // project's checks know the rebuild function and a game lowered on its own (the
              // live view's round) rebuilds the floor. Move the floor with both.
              from: [...arena.floorFrom],
              to: [...arena.floorTo],
            },
            { type: 'fall_out', below_y: arena.fallOutBelow, action: 'out' },
          ],
        },
        `The game: ${name.display}, made by the Spleef type. Players wait on the balcony; five seconds after two are there a round starts, the floor is filled with snow again and everyone is spread over it in adventure mode with a diamond shovel that breaks only snow, at once and with no drops. A player below height ${arena.fallOutBelow} has fallen through and is out; the last one up wins, or everyone still up after five minutes. Then everyone goes back to the balcony. Adventure mode keeps the arena safe from players' hands, not from thrown things such as ender pearls and snowballs: give none. Change any of it in the Game Studio; it all lowers to plain data pack files.`,
      ),
    ],
    assets: [],
  };
}

/** The Spleef starter. */
export const spleefStarter: GameTypeStarterSpec = {
  listed: true,
  id: 'spleef',
  title: 'Spleef',
  description:
    'Break the floor under the others with your shovel; last one up wins. A snow floor over a pit, high above the spawn, with a balcony to wait on: rounds start when two players are there, shovels break only snow, and the floor is rebuilt for every round. It plays as a vanilla data pack.',
  layers: ['datapack'],
  build: spleefBundle,
  parameters: SPLEEF_PARAMETERS,
  extra: { game: { category: 'minigame', players: [2, 16] } },
};
