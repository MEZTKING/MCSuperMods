/**
 * The app's extension points (ADR 0137 D1 and D2): the fifteen optional members a plugin's
 * {@link PluginContributions} gains in 1.31.0 to change the app itself. `commands` is the
 * existing {@link PluginContributions.commands}, grown by {@link Command.placement} and the
 * rest; the other fourteen are {@link AppContributions}. Since 1.31.0.
 *
 * @packageDocumentation
 */

import type { AiToolContribution } from './ai-tools';
import type { ShortcutContribution } from './commands';
import type { DevStateContribution } from './dev-state';
import type { ExportStepContribution } from './export-steps';
import type { FixContribution } from './fixes';
import type { HomeRow } from './home';
import type { HookContribution } from './hooks';
import type { StudioLayout, StudioSectionContribution } from './layouts';
import type { LiveViewContribution } from './live-views';
import type { SettingsPage } from './settings';
import type { PluginLocale } from './text';
import type { ThemeContribution } from './themes';
import type { TryItToolContribution } from './try-it';
import type { ViewContribution } from './views';

/**
 * The app points of {@link PluginContributions} besides `commands`. Every one is optional and
 * experimental: a third-party plugin that uses one lists it in its manifest's `capabilities`
 * and `experimental`. Tier 1 points are data; Tier 2 and 3 points carry functions the host calls
 * in the plugin's worker with a deadline.
 *
 * @experimental
 */
export interface AppContributions {
  /** Default keys for the plugin's own commands (Tier 1); see {@link ShortcutContribution}. */
  shortcuts?: ShortcutContribution[];
  /** At most one row of cards on Home (Tier 1); see {@link HomeRow}. */
  homeRows?: HomeRow[];
  /** Pages under Settings > Plugins (Tier 1); see {@link SettingsPage}. */
  settingsPages?: SettingsPage[];
  /** Studios for own kinds from data (Tier 1); see {@link StudioLayout}. */
  studioLayouts?: StudioLayout[];
  /** Sections on own or named built-in kinds (Tier 1 or 3); see {@link StudioSectionContribution}. */
  studioSections?: StudioSectionContribution[];
  /** Screens drawn from the kit (Tier 3); see {@link ViewContribution}. */
  views?: ViewContribution[];
  /** How own kinds are seen live (Tier 1 or 3); see {@link LiveViewContribution}. */
  liveViews?: LiveViewContribution[];
  /** Fixes for own problem codes (Tier 2); see {@link FixContribution}. */
  fixes?: FixContribution[];
  /** Skills for the AI helper (Tier 2, `ai:tools`); see {@link AiToolContribution}. */
  aiTools?: AiToolContribution[];
  /** Colour themes (Tier 1); see {@link ThemeContribution}. */
  themes?: ThemeContribution[];
  /** Tools on Try it's strip (Tier 2); see {@link TryItToolContribution}. */
  tryItTools?: TryItToolContribution[];
  /** Steps between lowering and the validation gate (Tier 2, `game:hooks`); see {@link ExportStepContribution}. */
  exportSteps?: ExportStepContribution[];
  /** Notifications on opening, saving, exporting and Play (Tier 2); see {@link HookContribution}. */
  hooks?: HookContribution[];
  /**
   * The plugin's own words in other languages (Tier 1); see {@link PluginLocale}. A third-party
   * plugin ships them as `locales/<language>.json` files named in its manifest.
   */
  text?: PluginLocale[];
  /**
   * Dev mode's state handover (since 1.32.0): not an app point, needs no capability or
   * permission, and is called only while the plugin is loaded in dev mode; see
   * {@link DevStateContribution}.
   *
   * @experimental
   */
  devState?: DevStateContribution;
}

/**
 * The name of one of the fifteen app points (`devState`, since 1.32.0, is not one).
 *
 * @experimental
 */
export type AppPointName = 'commands' | Exclude<keyof AppContributions, 'devState'>;

/**
 * Every {@link AppPointName}, in the order of ADR 0137 D2.
 *
 * @experimental
 */
export const APP_POINT_NAMES: readonly AppPointName[] = Object.freeze([
  'commands',
  'shortcuts',
  'homeRows',
  'settingsPages',
  'studioLayouts',
  'studioSections',
  'views',
  'liveViews',
  'fixes',
  'aiTools',
  'themes',
  'tryItTools',
  'exportSteps',
  'hooks',
  'text',
] as const);

/**
 * The points that are experimental in this API version (ADR 0137 D13): a third-party plugin
 * that declares one in `capabilities` lists it in `experimental` too, and the catalogue labels
 * it. A point leaves this list when it becomes stable, by a line in ADR 0137.
 *
 * @experimental
 */
export const EXPERIMENTAL_POINTS: readonly AppPointName[] = APP_POINT_NAMES;

/**
 * The Tier 1 points a third-party plugin may ship as data in its manifest's `data` file, read
 * by the host before any of its code runs. Live views given here cannot be `canvas` (that needs
 * code); the plugin's words come from its `locales` files.
 *
 * @experimental
 */
export interface PluginDataFile
  extends Pick<
    AppContributions,
    'shortcuts' | 'homeRows' | 'settingsPages' | 'studioLayouts' | 'studioSections' | 'themes'
  > {
  /** As {@link AppContributions.liveViews}, without `draw`. */
  liveViews?: Omit<LiveViewContribution, 'draw'>[];
}
