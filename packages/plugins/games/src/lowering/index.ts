/**
 * Pure lowering functions (`lower(element, target) -> OutputFile[]`) for
 * `@msm/plugin-games`: the Game and map Studio's `msm:game` (`game/`, with its mechanics in
 * `game/mechanics/`), `msm:kit` (`kit.ts`), batch 2's `msm:story` (`story/`) and batch 3's
 * `msm:main_lobby` (`main-lobby/`, with its project expander), ADR 0132; the pieces' lowering is
 * imported by the kinds directly.
 */
export { lowerGame } from './game/index';
export { LOBBY_2_LISTED } from './game/lobby';
export { BORDER_2_LISTED } from './game/mechanics/border';
export {
  type GameLoweringContext,
  lowerMechanic,
  MECHANIC_LISTED,
  MECHANIC_LOWERINGS,
  MECHANIC_TYPES,
  type MechanicLowering,
  type MechanicType,
} from './game/mechanics/index';
export { WIN_LISTED } from './game/win/index';
export { lowerKit } from './kit';
export { mainLobbyExpander, mainLobbyPatches } from './main-lobby/expander';
export {
  gameRoundObjective,
  lowerMainLobby,
  mainLobbyGeneratedIds,
} from './main-lobby/index';
export { lowerStory } from './story/index';
