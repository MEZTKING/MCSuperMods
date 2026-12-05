/**
 * The kind `msm:main_lobby` (ADR 0132 D10; plan `docs/PLAN-game-studio.md`, batch 3): the place a
 * mod with several games starts from, where players choose the next game. The list of games is
 * the single source: a project expander (`../lowering/main-lobby/expander.ts`) writes each listed
 * game's `behind`. B881 made this file with the kind's schema (`::msm::games::MainLobby` in
 * `@msm/schemas`' `games.mcdoc`) and its default data; B886 gives it its lowering and checks, and
 * B889 lists it with its Studio ({@link MAIN_LOBBY_KIND_LISTED}).
 */
import type { ElementKind, Json } from '@msm/plugin-api';
import { MSM_SCHEMA_REFS } from '@msm/schemas';
import { lowerMainLobby } from '../lowering/main-lobby/index';

/**
 * Whether the plugin contributes `msm:main_lobby`: `false` until B886 and B889 make it lower and
 * show. While it is `false`, the kind, its validator, its template, its search words and its
 * Studio are left out of every list, its expander writes nothing, its lowering writes nothing and
 * a second game in a mod stays the error `games.too-many-games`.
 */
export const MAIN_LOBBY_KIND_LISTED = false;

/** The kind's schema reference (`::msm::games::MainLobby`). */
const MAIN_LOBBY_SCHEMA = MSM_SCHEMA_REFS.mainLobby;

/**
 * A new main lobby: a spawn at the origin, games taking turns and everyone back here after a
 * round. The two games are stand-ins; the hub fills the list with the mod's own games.
 */
const MAIN_LOBBY_DEFAULT: Json = {
  name: 'Main lobby',
  spawn: [0, 64, 0],
  games: [
    { game: 'my_project:first_game', icon: 'minecraft:compass' },
    { game: 'my_project:second_game', icon: 'minecraft:compass' },
  ],
  choose: 'walk',
  after_round: 'back_here',
};

/** A main lobby (ADR 0132 D10), lowered to data pack files (B886). */
export const mainLobbyKind: ElementKind = {
  id: 'msm:main_lobby',
  schema: MAIN_LOBBY_SCHEMA,
  folder: 'main_lobby',
  defaultData: MAIN_LOBBY_DEFAULT,
  lower: lowerMainLobby,
};
