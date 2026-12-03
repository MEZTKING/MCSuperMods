/**
 * The Game and map Studio topic (game studio plan, B738; ADR 0132): where the Studio opens, its
 * tabs, the catalogue and Make this, one game per mod, the kinds `msm:game` and `msm:kit` with
 * the Game and Kit Studios, testing and sharing (Play with friends, Export as a data pack only
 * when the game needs no mod), the four community types, Rules 4 for games and Script API 1.8.
 * The six older games kinds, the game flows and Play my game are the games topic (`games.ts`).
 *
 * The app's truth test (`app/test/ai-prompt-truth.game-studio.test.ts`) pins the kinds both ways
 * against the games plugin, the types against the library's game starters, the mechanics, fields
 * and values against `games.mcdoc`, the Rules ids against the catalogue, the type count against
 * the catalogue's list and every quoted label against the source of the component that shows it.
 */
import { andList, quoted } from './core';

/** The kinds the Game and map Studio adds to the games plugin (ADR 0132 D1, D3). */
export const GAME_STUDIO_PROMPT_KINDS = Object.freeze(['msm:game', 'msm:kit']);

/** The game types with a starter, by starter id and title (`ProjectStarter.game`). */
export const GAME_STUDIO_PROMPT_TYPES = Object.freeze({
  lifesteal: 'Lifesteal',
  manhunt: 'Manhunt',
  'bed-wars': 'Bed Wars-style',
  spleef: 'Spleef',
});

/** How many game types the catalogue lists (`GAME_TYPES` of `catalogue-model.ts`). */
export const GAME_STUDIO_PROMPT_TYPE_COUNT = 18;

/** The mechanics of `msm:game`, in the schema's order (`MechanicType` of `games.mcdoc`). */
export const GAME_STUDIO_PROMPT_MECHANICS = Object.freeze([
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
]);

/** The Rules entries of Rules 4 for games (B729) the paragraphs explain. */
export const GAME_STUDIO_PROMPT_RULES = Object.freeze([
  'player_died',
  'game_started',
  'game_ended',
  'give_kit',
  'only_one_left',
]);

/** Every label the paragraphs quote, as the app shows it. */
export const GAME_STUDIO_PROMPT_LABELS = Object.freeze({
  studio: 'Game and map Studio',
  moreEntry: 'Make a game or map…',
  homeRow: 'Games and maps',
  leadCard: 'Open the Game and map Studio',
  tabs: Object.freeze([
    'Game',
    'Teams and players',
    'Timers and scores',
    'Areas',
    'Command blocks',
    'Map',
    'Story',
    'Lobby',
    'Test and share',
  ]),
  catalogue: 'Pick a game type',
  makeThis: 'Make this',
  comingSoon: 'Coming soon',
  emptyGame: 'Start from an empty game',
  lifestealSections: Object.freeze([
    'Hearts',
    'When someone has no hearts left',
    'Heart items',
    'World and border',
  ]),
  rounds: 'Players and rounds',
  addSomething: 'Add something to this game',
  roundView: 'A round, played as you edit',
  madeOf: 'What it is made of',
  withoutMods: 'Plays without mods',
  needsMod: 'Needs MSM’s mod',
  kitStudio: 'Kit Studio',
  share: Object.freeze([
    'Try it',
    'Watch a round',
    'Play my game',
    'Play with friends',
    'Export as a data pack',
    'Export as a map',
    'Add to a modpack',
  ]),
  yourGame: 'Your game',
} as const);

const L = GAME_STUDIO_PROMPT_LABELS;
const T = GAME_STUDIO_PROMPT_TYPES;
const types = andList(Object.entries(T).map(([id, title]) => `${title} (${id})`));
const [tryIt, watch, playGame, friends, dataPack, map, modpack] = L.share;

export const GAME_STUDIO = `- The ${L.studio} holds a whole game. It opens from More > "${L.moreEntry}", the first card of Home's "${L.homeRow}" ("${L.leadCard}"), the command palette and a game's row in the list. Tabs ${quoted(L.tabs)}: a list tab shows the mod's things beside the chosen one's Studio, "Map" is a checklist from the world to the export, and "Command blocks" and "Story" are still to come (use functions, and goals with dialogs). With no game the "Game" tab is the catalogue, "${L.catalogue}", ${GAME_STUDIO_PROMPT_TYPE_COUNT} types: ${types} are starters making a working game that plays as a vanilla data pack, asking only game_name (Bed Wars-style also teams, Spleef size); Skyblock and One block are their flows; the rest say "${L.comingSoon}". "${L.makeThis}" asks the name and adds the game to the open mod; a mod holds one game ("games.too-many-games"), so with a game already it makes a new mod. "${L.emptyGame}" makes a bare game. You make a type with add_starter.
- "msm:game" (one per mod): type (such as "lifesteal"), name, players { min, max }, round { kind "endless" or "rounds", start, countdown, length, play_area, win (such as "last_standing", "role_dies", "score_target", "timer_ends"), after "lobby", "stay" or "next_round" }, lobby, roles, mechanics (each with a type: ${GAME_STUDIO_PROMPT_MECHANICS.map((m) => `"${m}"`).join(', ')}). "msm:kit": name, items, armour, off_hand, effects, clear_first; it is one give function. Read kind_schema before writing either. The Game Studio has a part per mechanic (Lifesteal's ${quoted(L.lifestealSections)}), then "${L.rounds}" and "${L.addSomething}"; its live view "${L.roundView}" has practice players play a round on the game's own files after each edit, and "${L.madeOf}" says "${L.withoutMods}" or "${L.needsMod}". The "${L.kitStudio}" draws the kit on a player.
- Testing and sharing a game ("${L.tabs[8]}"): "${tryIt}", "${watch}" (Try it's panel "${L.yourGame}", with up to seven practice players), "${playGame}", "${friends}", "${dataPack}" (offered only while the game needs no mod), "${map}" and "${modpack}". Rules for games: "player_died" has the killer as an actor, "game_started" and "game_ended" take the project's game, "give_kit", the hearts steps and "only_one_left" use its kits and game, and rules still need the jar. Script API 1.8 adds EntityDeathEvent.killer (who gets the kill, a knock into the void included). Limits: adventure mode does not stop thrown things (pearls, snowballs, splash potions); time kept out of a game counts only while the server runs; you cannot press the Studio's buttons, so name them for the user.`;
