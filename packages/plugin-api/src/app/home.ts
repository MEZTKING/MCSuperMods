/**
 * Home rows (ADR 0137 D2 `homeRows`, Tier 1): at most one row of at most 12 cards a plugin,
 * shown after the app's own rows and headed with the plugin's name. Since 1.31.0.
 *
 * @packageDocumentation
 */

/**
 * What a card opens: one of the plugin's own starters, examples or commands; anything else is
 * refused.
 *
 * @experimental
 */
export interface HomeCardOpens {
  /** What kind of thing. */
  type: 'starter' | 'example' | 'command';
  /** Its id. */
  id: string;
}

/**
 * One card of a Home row.
 *
 * @experimental
 */
export interface HomeCard {
  /** The card's title, in plain words. */
  title: string;
  /** One sentence under it. */
  sentence?: string;
  /** What it opens. */
  opens: HomeCardOpens;
  /** A PNG in the plugin's package, at most 64 KB; the host draws a stand-in when absent. */
  picture?: string;
}

/**
 * A plugin's row on Home.
 *
 * @example
 * ```ts
 * const row: HomeRow = {
 *   cards: [{ title: 'A greeting', opens: { type: 'starter', id: 'sample.greetings.starter' } }],
 * };
 * ```
 *
 * @experimental
 */
export interface HomeRow {
  /** The row's heading; the plugin's name when absent (the name is always shown). */
  title?: string;
  /** The cards, at most 12. */
  cards: readonly HomeCard[];
}
