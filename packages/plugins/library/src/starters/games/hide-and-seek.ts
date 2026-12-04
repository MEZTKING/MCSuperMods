/**
 * The game type Hide and seek (ADR 0132; plan `docs/PLAN-game-studio.md` section 2 and B748):
 * "Hiders blend in as blocks or mobs; seekers have a timer to find them."
 *
 * It makes one `msm:game` of the type `hide_and_seek`: the village of `content/arenas-hidden.ts`
 * (a walled green with cottages, hedges and bushes, high above the spawn) placed when the first
 * player joins, with the lobby in its square; two teams (the seekers, and the hiders, whose names
 * are hidden and who see each other while invisible); the seekers' kit (a bow and arrows); and
 * the game: a round starts ten seconds after three players are waiting, one player seeks and the
 * rest hide. Each hider is emptied, made invisible and disguised as a bush of oak leaves (a block
 * display that follows them, and an interaction that catches a seeker's click); the seeker is held
 * still and blind for 30 seconds while the hiders get away. A hider is found when a seeker hits or
 * clicks the bush, shoots them or hits them, and then seeks too. When every hider is found the
 * seekers win; when the four minutes are up first, the hiders still hidden win. All of it lowers
 * to plain data pack files: it plays without mods (the B740 spike's K22). A true disguise, a
 * player who is drawn as the block, needs MSM's mod; the Game Studio says so.
 */
import type { BundleContext, ContentBundle, StarterParameter } from '@msm/plugin-api';
import { HIDE_DISGUISE, hideAndSeekArena } from '../../content/arenas-hidden';
import { element, KINDS, packElement, rl } from '../../content/bundle';
import {
  GAME_PACK_NOTES,
  GAME_TYPE_KINDS,
  gameName,
  nameParameter,
  worldSetupData,
} from './common';
import type { GameTypeStarterSpec } from './spec';

/** The Hide and seek starter's questions (D7): the name. */
export const HIDE_AND_SEEK_PARAMETERS: readonly StarterParameter[] = Object.freeze([
  nameParameter('Hide and seek'),
]);

/** How long a round lasts, in seconds. */
const ROUND_SECONDS = 240;
/** How long the seekers wait while the hiders get away, in seconds. */
const HEAD_START_SECONDS = 30;

export function hideAndSeekBundle(context: BundleContext): ContentBundle {
  const { namespace, projectName } = context;
  const name = gameName(HIDE_AND_SEEK_PARAMETERS, context);
  const id = name.id;
  const arena = hideAndSeekArena();
  const game = rl(namespace, id);
  const template = rl(namespace, `${id}/village`);
  const seekers = rl(namespace, `${id}/seekers`);
  const hiders = rl(namespace, `${id}/hiders`);
  const kit = rl(namespace, `${id}/seeker_kit`);

  return {
    elements: [
      packElement(
        namespace,
        `${projectName}: ${name.display}, a Hide and seek game`,
        GAME_PACK_NOTES,
      ),
      element(
        rl(namespace, `${id}/world`),
        GAME_TYPE_KINDS.worldSetup,
        worldSetupData({
          gameMode: 'adventure',
          message: `Welcome to ${name.display}! Wait in the square; a round starts when three players are here. One player seeks; everyone else hides, disguised as a bush. Seekers: hit, click or shoot a bush that moves. Hiders: keep still among the hedges until the time is up.`,
          gameRules: { spawn_monsters: false },
          start: { structure: template, at: [...arena.corner], spawn: [...arena.lobbyInside] },
        }),
        `How the world starts: your own world (no World Type to pick). When the first player joins, the village ${template} is placed with its corner at ${arena.corner.join(' ')}, high above the spawn, and the world spawn is set in its square. Players wait in adventure mode on normal difficulty, monsters do not spawn, and each new player gets a welcome, once. It lowers to plain data pack files.`,
      ),
      element(
        template,
        KINDS.structureTemplate,
        arena.data,
        `The village: a green ${arena.size[0]} blocks square walled with mossy stone, four cottages of oak with hay and barrels inside, hedges of oak leaves along the paths, bushes, hay and barrels in the open, and a paved square with a lantern in the middle where players wait. The hiders look like the hedges' leaves. Drawn from vanilla blocks named by id; change it in the Structure Studio.`,
      ),
      element(
        seekers,
        GAME_TYPE_KINDS.team,
        {
          name: 'Seekers',
          colour: 'red',
          friendly_fire: false,
          see_invisible_friends: false,
          name_tags: 'always',
          collision: 'pushOtherTeams',
          prefix: '[Seeker] ',
        },
        "The seekers' team, red. A hider shot or hit by one of its players is found, so a hider who is found joins it.",
      ),
      element(
        hiders,
        GAME_TYPE_KINDS.team,
        {
          name: 'Hiders',
          colour: 'green',
          friendly_fire: false,
          see_invisible_friends: true,
          name_tags: 'never',
          collision: 'never',
        },
        "The hiders' team, green: their names are never shown (a name would float above the disguise), they see each other while invisible, and they do not push each other.",
      ),
      element(
        kit,
        GAME_TYPE_KINDS.kit,
        {
          name: 'Seeker kit',
          items: [
            { item: 'minecraft:bow', count: 1 },
            { item: 'minecraft:arrow', count: 16 },
          ],
          clear_first: true,
        },
        "The seekers' kit: a bow and sixteen arrows, given at the start and again after a death. An arrow that hits a hider finds them; so does a hit, or a click on their bush.",
      ),
      element(
        game,
        GAME_TYPE_KINDS.game,
        {
          type: 'hide_and_seek',
          name: name.display,
          players: { min: 3, max: 20 },
          round: {
            kind: 'rounds',
            start: 'enough_players',
            countdown: 10,
            length: ROUND_SECONDS,
            win: [{ type: 'timer_ends', winner: 'role', role: 'hider' }],
            after: 'lobby',
          },
          lobby: { spawn: [...arena.lobby], teams: 'none' },
          roles: [
            { id: 'seeker', name: 'Seekers', count: 1, team: seekers, kit },
            { id: 'hider', name: 'Hiders', count: 'rest', team: hiders },
          ],
          mechanics: [
            {
              type: 'disguise',
              role: 'hider',
              as: 'block',
              block: HIDE_DISGUISE.block,
              block_state: { ...HIDE_DISGUISE.state },
              found_by: ['hit', 'use', 'arrow', 'body_hit'],
              when_found: 'seeker',
              seeker_role: 'seeker',
            },
            { type: 'head_start', held: 'seeker', seconds: HEAD_START_SECONDS, blind: true },
          ],
        },
        `The game: ${name.display}, made by the Hide and seek type, for 3 to 20 players. Players wait in the square; ten seconds after three are there a round starts. One player seeks, with a bow and arrows; the rest hide, each disguised as a bush of oak leaves that follows them, invisible and with no items. The seeker is held still and blind for ${HEAD_START_SECONDS} seconds. A hider is found when a seeker hits or clicks their bush, shoots them or hits them; a found hider seeks too. When every hider is found the seekers win; when the ${ROUND_SECONDS / 60} minutes are up first, the hiders still hidden win. Change any of it in the Game Studio; it all lowers to plain data pack files.`,
      ),
    ],
    assets: [],
  };
}

/** The Hide and seek starter. */
export const hideAndSeekStarter: GameTypeStarterSpec = {
  listed: true,
  id: 'hide-and-seek',
  title: 'Hide and seek',
  description:
    'Hiders blend in as blocks or mobs; seekers have a timer to find them. A walled village high above the spawn, hiders disguised as bushes of leaves, a seeker held for 30 seconds, and found hiders seeking too. It plays as a vanilla data pack.',
  layers: ['datapack'],
  build: hideAndSeekBundle,
  parameters: HIDE_AND_SEEK_PARAMETERS,
  extra: { game: { category: 'party', players: [3, 20] } },
};
