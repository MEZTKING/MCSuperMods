/**
 * Which mechanics the Game Studio offers (ADR 0132 D2): batch 1's always, batch 2's once its
 * section file sets its `LISTED` (B741 made them all `false`; B746 to B748 set them), and batch 3's the same way (B881 made
 * them `false`; B884, B885, B887 and B888 set them). Read by
 * `../GameStudio.tsx` and **Add something to this game**, so an unlisted mechanic is never
 * offered. Its own section file is the only file a later brief changes.
 *
 * @packageDocumentation
 */

import { LISTED as CHECKPOINTS } from './CheckpointsSection';
import { LISTED as DISGUISE } from './DisguiseSection';
import { LISTED as FLAG } from './FlagSection';
import { LISTED as GRACE } from './GraceSection';
import type { MechanicType } from './game-model';
import { LISTED as HEALING } from './HealingSection';
import { LISTED as HILL } from './HillSection';
import { LISTED as KIT_CHOICE } from './KitChoiceSection';
import { LISTED as LOOT_REFILL } from './LootRefillSection';
import { LISTED as MINES } from './MinesSection';
import { LISTED as OWN_ISLANDS } from './OwnIslandsSection';
import { LISTED as PLOTS } from './PlotsSection';
import { LISTED as RANKS } from './RanksSection';
import { LISTED as SECRET_ROLES } from './SecretRolesSection';
import { LISTED as SELLING } from './SellingSection';
import { LISTED as SERIES } from './SeriesSection';
import { LISTED as START_SPOTS } from './StartSpotsSection';
import { LISTED as THEMES } from './ThemesSection';
import { LISTED as VANISHING_FLOOR } from './VanishingFloorSection';
import { LISTED as VOTING } from './VotingSection';

/** Whether each mechanic is offered. */
export const MECHANIC_OFFERED: Readonly<Record<MechanicType, boolean>> = Object.freeze({
  hearts: true,
  tracker: true,
  head_start: true,
  elimination: true,
  fall_out: true,
  floor: true,
  team_base: true,
  generators: true,
  shop: true,
  border: true,
  kit_on: true,
  start_spots: START_SPOTS,
  loot_refill: LOOT_REFILL,
  grace: GRACE,
  healing: HEALING,
  vanishing_floor: VANISHING_FLOOR,
  checkpoints: CHECKPOINTS,
  secret_roles: SECRET_ROLES,
  disguise: DISGUISE,
  plots: PLOTS,
  themes: THEMES,
  voting: VOTING,
  flag: FLAG,
  hill: HILL,
  series: SERIES,
  kit_choice: KIT_CHOICE,
  mines: MINES,
  selling: SELLING,
  ranks: RANKS,
  own_islands: OWN_ISLANDS,
});
