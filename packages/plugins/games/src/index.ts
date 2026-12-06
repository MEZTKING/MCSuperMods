/**
 * `@msm/plugin-games`: built-in MSM plugin (ADR 0113): the six games kinds, and the Game and map
 * Studio's kinds (ADR 0132).
 */
import { definePlugin } from '@msm/plugin-api';
import { gamesKinds } from './kinds/index';
import { piecesTemplates } from './templates/pieces';
import { worldSetupTemplates } from './templates/world-setup';
import { gamesValidators } from './validators';
import { piecesValidators } from './validators-pieces';
import { worldSetupValidators } from './validators-world-setup';

export {
  areaKind,
  GAME_KIND_LISTED,
  GAMES_KIND_IDS,
  type GamesKindId,
  gameKind,
  gamesKinds,
  KIT_KIND_LISTED,
  kitKind,
  MAIN_LOBBY_KIND_LISTED,
  mainLobbyKind,
  objectiveKind,
  oneBlockKind,
  STORY_KIND_LISTED,
  storyKind,
  teamKind,
  timerKind,
  worldSetupKind,
} from './kinds/index';
export {
  KIT_CHOICE_WORDS,
  KIT_MENU,
  type KitChoiceSettings,
  kitMenuDialog,
  readKitChoice,
} from './lowering/game/mechanics/kit-choice';
export {
  readSeries,
  SERIES_MATCH_WON,
  SERIES_STANDING,
  type SeriesSettings,
  winsNeeded,
} from './lowering/game/mechanics/series';
export {
  hasPaperSettings,
  PAPER_SETTINGS_FORMAT,
  type PaperSettings,
  paperAreaExpander,
  paperAreaPatches,
  readPaperSettings,
} from './lowering/game/paper';
export { GAMES_CHECKER_CATEGORIES, gamesGeneratedIds } from './lowering/generated-ids';
export {
  BORDER_2_LISTED,
  type GameLoweringContext,
  gameRoundObjective,
  LOBBY_2_LISTED,
  lowerGame,
  lowerKit,
  lowerMainLobby,
  lowerMechanic,
  lowerStory,
  MECHANIC_LISTED,
  MECHANIC_LOWERINGS,
  MECHANIC_TYPES,
  type MechanicLowering,
  type MechanicType,
  mainLobbyExpander,
  mainLobbyGeneratedIds,
  mainLobbyPatches,
  WIN_LISTED,
} from './lowering/index';
export {
  itemPredicateOf,
  personDialog,
  playOrder,
  readStory,
  STORY_DOES_KINDS,
  STORY_PEOPLE_HOLDER,
  STORY_ROOT_CRITERION,
  STORY_STEP_ICONS,
  STORY_WHEN_KINDS,
  type StoryDoesKind,
  type StoryDoesModel,
  type StoryModel,
  type StoryNames,
  type StoryPersonModel,
  type StoryStartKind,
  type StoryStepModel,
  type StoryWhenKind,
  type StoryWhenModel,
  stepsById,
  storyNames,
} from './lowering/story/index';
export {
  lowerWorldSetup,
  worldSetupGeneratedIds,
  worldSetupLoadFunction,
} from './lowering/world-setup';
export { piecesTemplates } from './templates/pieces';
export { worldSetupTemplates } from './templates/world-setup';
export { gamesValidators } from './validators';
export { gameValidator, KEEPS_LISTED } from './validators-game';
export { kitValidator } from './validators-kit';
export { mainLobbyValidator } from './validators-main-lobby';
export {
  MECHANIC_CHECKS,
  type MechanicCheck,
  type MechanicCheckContext,
} from './validators-mechanics/index';
export { NOT_READY_CODE } from './validators-mechanics/not-ready';
export { checkPaper, PAPER_PROBLEM_CODES, paperValidator } from './validators-paper';
export {
  MAX_ONE_BLOCKS,
  MAX_TIMER_SECONDS,
  PIECES_PROBLEM_CODES,
  piecesValidator,
  piecesValidators,
} from './validators-pieces';
export { STORY_PROBLEM_CODES, storyValidator } from './validators-story';
export { worldSetupValidators } from './validators-world-setup';

import { floorAreaExpander } from './lowering/game/mechanics/floor';
import { minesAreaExpander } from './lowering/game/mechanics/mines';
import { paperAreaExpander } from './lowering/game/paper';
import { mainLobbyExpander } from './lowering/main-lobby/expander';

export default definePlugin({
  id: 'msm.games',
  apiVersion: '^1.0.0',
  contributes: {
    searchData: () => import('./search').then((m) => m.SEARCH),
    elementKinds: [...gamesKinds],
    validators: [...gamesValidators, ...piecesValidators, ...worldSetupValidators],
    elementTemplates: [...piecesTemplates, ...worldSetupTemplates],
    // The floor mechanic's area corners, copied onto the game before lowering (B726), and each
    // game's `behind`, written from the main lobby that lists it (B881, B886); a mine's corners
    // from its area (B888); the play area's corners of a game whose blocks Paper protects (B785).
    projectExpanders: [floorAreaExpander, minesAreaExpander, mainLobbyExpander, paperAreaExpander],
  },
});
