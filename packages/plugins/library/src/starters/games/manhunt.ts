/**
 * The game type Manhunt (ADR 0132; plan `docs/PLAN-game-studio.md` section 2): "One runner beats
 * the game while hunters track them with a compass."
 *
 * It makes one `msm:game` of the type `manhunt` in a normal survival world: started with its
 * `start` function (once everyone is on) and a ten second countdown, it deals one player the
 * runner (the Runner team, green) and everyone else the hunters (the Hunters team, red, who cannot
 * hurt each other); the hunters are held for 30 seconds while the runner gets away, then follow a
 * Tracker compass that points at the runner once a second (at the runner's last place in this
 * dimension when they are in another). The runner wins by killing the ender dragon; the hunters
 * win when the runner dies. A world setup sets survival on normal difficulty and greets each new
 * player once with how to start a hunt. All of it lowers to plain data pack files.
 */
import type { BundleContext, ContentBundle, StarterParameter } from '@msm/plugin-api';
import { element, packElement, rl } from '../../content/bundle';
import {
  GAME_PACK_NOTES,
  GAME_TYPE_KINDS,
  gameFunctionId,
  gameName,
  nameParameter,
  teamElement,
  worldSetupData,
} from './common';
import type { GameTypeStarterSpec } from './spec';

/** The Manhunt starter's one question (D7). */
export const MANHUNT_PARAMETERS: readonly StarterParameter[] = Object.freeze([
  nameParameter('Manhunt'),
]);

/** How long the hunters wait, in seconds. */
const HEAD_START = 30;

export function manhuntBundle(context: BundleContext): ContentBundle {
  const { namespace, projectName } = context;
  const name = gameName(MANHUNT_PARAMETERS, context);
  const id = name.id;
  const game = rl(namespace, id);
  const runners = rl(namespace, `${id}/runner`);
  const hunters = rl(namespace, `${id}/hunters`);
  const start = gameFunctionId(namespace, id, 'start');
  return {
    elements: [
      packElement(namespace, `${projectName}: ${name.display}, a Manhunt game`, GAME_PACK_NOTES),
      element(
        rl(namespace, `${id}/world`),
        GAME_TYPE_KINDS.worldSetup,
        worldSetupData({
          gameMode: 'survival',
          message: `Welcome to ${name.display}! When everyone is here, an operator starts the hunt with /function ${start}.`,
        }),
        `How the world starts: your own survival world (no World Type to pick), survival mode on normal difficulty, and a welcome for each new player, once, saying how to start a hunt (/function ${start}, for an operator). It lowers to plain data pack files.`,
      ),
      teamElement(
        runners,
        'Runner',
        'green',
        "The runner's team: a green name with a [Runner] tag. The game puts the runner on it when a round starts.",
      ),
      teamElement(
        hunters,
        'Hunters',
        'red',
        "The hunters' team: red names with a [Hunters] tag, and hunters cannot hurt each other. The game puts every hunter on it when a round starts.",
      ),
      element(
        game,
        GAME_TYPE_KINDS.game,
        {
          type: 'manhunt',
          name: name.display,
          players: { min: 2, max: 10 },
          round: {
            kind: 'rounds',
            start: 'command',
            countdown: 10,
            win: [
              { type: 'role_dies', role: 'runner', winner: 'hunter' },
              { type: 'advancement', advancement: 'minecraft:end/kill_dragon', role: 'runner' },
            ],
            after: 'stay',
          },
          roles: [
            { id: 'runner', name: 'Runner', count: 1, team: runners },
            { id: 'hunter', name: 'Hunters', count: 'rest', team: hunters },
          ],
          mechanics: [
            {
              type: 'tracker',
              holder: 'hunter',
              target: 'runner',
              every_seconds: 1,
              other_dimension: 'last_place',
              name: 'Tracker',
            },
            { type: 'head_start', held: 'hunter', seconds: HEAD_START, blind: false },
          ],
        },
        `The game: ${name.display}, made by the Manhunt type. An operator starts a round with /function ${start} once everyone is on; after a ten second countdown one player is dealt the runner and the rest the hunters. The hunters are held still for ${HEAD_START} seconds while the runner gets away, then their Tracker compass points at the runner, pointed again every second (at the runner's last place here when the runner is in another dimension). The runner wins by killing the ender dragon; the hunters win when the runner dies. Everyone stays where they are when it ends. Change any of it in the Game Studio; it all lowers to plain data pack files.`,
      ),
    ],
    assets: [],
  };
}

/** The Manhunt starter. */
export const manhuntStarter: GameTypeStarterSpec = {
  listed: true,
  id: 'manhunt',
  title: 'Manhunt',
  description:
    'One runner beats the game while hunters track them with a compass. A hunt in your own survival world: the runner and the hunters dealt at random, a 30 second head start, a compass that points at the runner, the dragon to win. It plays as a vanilla data pack.',
  layers: ['datapack'],
  build: manhuntBundle,
  parameters: MANHUNT_PARAMETERS,
  extra: { game: { category: 'chase', players: [2, 10] } },
};
