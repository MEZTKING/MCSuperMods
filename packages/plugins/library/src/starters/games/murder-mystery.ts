/**
 * The game type Murder mystery (ADR 0132; plan `docs/PLAN-game-studio.md` section 2 and B747):
 * "One murderer, one detective with a bow, everyone else survives the round."
 *
 * It makes one `msm:game` of the type `murder_mystery`: the house of `content/arenas-run.ts`
 * (sixteen rooms with doorways between them, and a porch to wait on), placed high above the spawn
 * when the first player joins, with the world spawn on the porch; two kits, the murderer's knife
 * (vanilla's iron sword named "Knife") and the detective's bow and arrows, each item given into
 * its own slot (GL17: an item given by `give` is seen flying to the player); and a function that
 * puts the players in rooms of their own at the start of a round. A round starts ten seconds
 * after four players are waiting. Roles are dealt in secret (tags, never a score others see):
 * one murderer, one detective and everyone else innocent, each told by a title and a line under
 * it. While a round is played advancement and death messages are off and nobody drops anything
 * (K24, GL16: either would give a role away), and both are put back after. A player who dies is
 * out. The innocents (the detective with them) win when the murderer is out or when five minutes
 * are up; the murderer wins as the last one standing; a detective who shoots someone on their own
 * side is out too. All of it lowers to plain data pack files: it plays without mods.
 */
import type { BundleContext, ContentBundle, StarterParameter } from '@msm/plugin-api';
import { mansionArena } from '../../content/arenas-run';
import { element, KINDS, packElement, rl } from '../../content/bundle';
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

/** The Murder mystery starter's questions (D7): the name. */
export const MURDER_MYSTERY_PARAMETERS: readonly StarterParameter[] = Object.freeze([
  nameParameter('Murder mystery'),
]);

/** How long a round lasts, in seconds, before the innocents win. */
const ROUND_SECONDS = 300;

export function murderMysteryBundle(context: BundleContext): ContentBundle {
  const { namespace, projectName } = context;
  const name = gameName(MURDER_MYSTERY_PARAMETERS, context);
  const id = name.id;
  const house = mansionArena();
  const game = rl(namespace, id);
  const template = rl(namespace, `${id}/house`);
  const knife = rl(namespace, `${id}/knife`);
  const bow = rl(namespace, `${id}/bow`);
  const rooms = rl(namespace, `${id}/into_rooms`);
  const inRound = gameTagOf(namespace, id, 'in');
  const placed = gameTagOf(namespace, id, 'placed');
  const now = gameTagOf(namespace, id, 'placing');
  const roomLines = house.rooms.flatMap(([x, y, z]) => [
    `tag @a[tag=${inRound},tag=!${placed},sort=random,limit=1] add ${now}`,
    `tp @a[tag=${now}] ${x + 0.5} ${y} ${z + 0.5}`,
    `tag @a[tag=${now}] add ${placed}`,
    `tag @a remove ${now}`,
  ]);
  return {
    elements: [
      packElement(
        namespace,
        `${projectName}: ${name.display}, a Murder mystery game`,
        GAME_PACK_NOTES,
      ),
      element(
        rl(namespace, `${id}/world`),
        GAME_TYPE_KINDS.worldSetup,
        worldSetupData({
          gameMode: 'adventure',
          message: `Welcome to ${name.display}! Wait on the porch; a round starts when four players are here. One of you is the murderer, one the detective: watch the others, and stay alive.`,
          gameRules: { spawn_monsters: false },
          start: { structure: template, at: [...house.corner], spawn: [...house.lobbyInside] },
        }),
        `How the world starts: your own world (no World Type to pick). When the first player joins, the house ${template} is placed with its corner at ${house.corner.join(' ')}, high above the spawn, and the world spawn is set on its porch. Players are in adventure mode on normal difficulty, monsters do not spawn, and each new player gets a welcome, once. It lowers to plain data pack files.`,
      ),
      element(
        template,
        KINDS.structureTemplate,
        house.data,
        `The house: sixteen rooms in four rows with a doorway in each wall between them, bookshelves and a hanging lantern in every room, and a porch with a fence on the north side where players wait. Drawn from vanilla blocks named by id; change it in the Structure Studio.`,
      ),
      element(
        knife,
        GAME_TYPE_KINDS.kit,
        {
          name: 'Knife',
          clear_first: true,
          items: [
            {
              item: 'minecraft:iron_sword',
              count: 1,
              slot: 'hotbar.1',
              components: { 'minecraft:custom_name': 'Knife' },
            },
          ],
        },
        `The murderer's kit: vanilla's iron sword named "Knife", in the second hotbar slot. Everything else is cleared first, so nothing tells the murderer apart.`,
      ),
      element(
        bow,
        GAME_TYPE_KINDS.kit,
        {
          name: 'Bow and arrows',
          clear_first: true,
          items: [
            { item: 'minecraft:bow', count: 1, slot: 'hotbar.1' },
            { item: 'minecraft:arrow', count: 8, slot: 'hotbar.8' },
          ],
        },
        `The detective's kit: a bow in the second hotbar slot and eight arrows in the last. Each item goes into its slot, so nobody sees it flying to the detective.`,
      ),
      functionElement(
        rooms,
        [
          `# Puts each player of a round of ${name.display} in a room of their own, at random (the game's started hook).`,
          ...roomLines,
          `tag @a remove ${placed}`,
        ],
        `Puts everyone in the round in a room of their own, picked at random, when the round starts: the game runs it from its started hook (the function tag beside it).`,
      ),
      hookElement(
        namespace,
        id,
        'started',
        [rooms],
        `Hangs ${rooms} on the game's started hook, so players go from the porch into the rooms when a round starts. The export merges it with the hook the game writes.`,
      ),
      element(
        game,
        GAME_TYPE_KINDS.game,
        {
          type: 'murder_mystery',
          name: name.display,
          players: { min: 4, max: 16 },
          roles: [
            { id: 'murderer', name: 'Murderer', count: 1, kit: knife },
            { id: 'detective', name: 'Detective', count: 1, kit: bow },
            { id: 'innocent', name: 'Innocent', count: 'rest' },
          ],
          round: {
            kind: 'rounds',
            start: 'enough_players',
            countdown: 10,
            length: ROUND_SECONDS,
            win: [
              { type: 'role_dies', role: 'murderer', winner: 'innocent' },
              { type: 'last_standing', by: 'players' },
              { type: 'timer_ends', winner: 'role', role: 'innocent' },
            ],
            after: 'lobby',
          },
          lobby: { spawn: [...house.lobby], teams: 'none' },
          mechanics: [
            { type: 'elimination', lives: 1, out: 'spectate', announce: true },
            {
              type: 'secret_roles',
              roles: ['murderer'],
              titles: [
                { role: 'murderer', title: 'Murderer', subtitle: 'Get everyone out, unseen' },
                { role: 'detective', title: 'Detective', subtitle: 'Find the murderer' },
                { role: 'innocent', title: 'Innocent', subtitle: 'Stay alive' },
              ],
              quiet: true,
              at_death: 'keep',
            },
          ],
        },
        `The game: ${name.display}, made by the Murder mystery type. Players wait on the porch; ten seconds after four are there a round starts and everyone is put in a room of their own. One player is the murderer, with a knife; one the detective, with a bow; the rest are innocent. Each is told only their own role, by a title. While a round is played advancement and death messages are off and nobody drops anything, so nothing gives a role away; both are back to normal after. A player who dies is out. The innocents win when the murderer is out or when five minutes are up; the murderer wins by being the last one standing. A detective who shoots someone on their own side is out too. Change any of it in the Game Studio; it all lowers to plain data pack files.`,
      ),
    ],
    assets: [],
  };
}

/** The Murder mystery starter. */
export const murderMysteryStarter: GameTypeStarterSpec = {
  listed: true,
  id: 'murder-mystery',
  title: 'Murder mystery',
  description:
    'One murderer, one detective with a bow, everyone else survives the round. A house of sixteen rooms high above the spawn, with a porch to wait on: roles are dealt in secret, the murderer has a knife and the detective a bow, and nothing on the screen gives a role away. It plays as a vanilla data pack.',
  layers: ['datapack'],
  build: murderMysteryBundle,
  parameters: MURDER_MYSTERY_PARAMETERS,
  extra: { game: { category: 'party', players: [4, 16] } },
};
