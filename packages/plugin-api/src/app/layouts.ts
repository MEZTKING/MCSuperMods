/**
 * Studio layouts and sections from data (ADR 0137 D2 `studioLayouts` and `studioSections`,
 * Tier 1): a Studio for a plugin's own kind, or a section on a named kind, written as JSON and
 * drawn by the host like the built-in Studios, with no plugin code. Fields the layout leaves
 * out appear under Every setting. Since 1.31.0.
 *
 * The format carries the seven additions the spike B840 S12 found a Studio needs (Objective 92 %,
 * Potion 81 %, Block 75 % expressible with them): shown when ({@link LayoutCondition}), choices
 * from somewhere ({@link LayoutChoices}), one of several shapes ({@link LayoutOneOf}), a list
 * ({@link LayoutList}), shown differently from stored ({@link LayoutDisplay}), an optional part
 * ({@link LayoutOptional}) and text with values ({@link LayoutText}). Previews, computed lists
 * and one-step changes are Tier 3 ({@link ViewContribution}) or a live view.
 *
 * Paths are RFC 6901 pointers into the element's data (or the plugin's bag, for a section with
 * `where: 'meta'`); inside a list row, an optional part or a shape they start at that part.
 *
 * @packageDocumentation
 */

import type { Json } from '../json';
import type { ViewTone } from './views';

/**
 * Text with values in it: `{id}` is the element's id, `{namespace}` and `{name}` its two parts,
 * and `{/a/b}` the value at that pointer (from the part the text belongs to). `{{` writes `{`.
 *
 * @example
 * ```ts
 * const note: LayoutText = 'Players run /function {namespace}:greet_{name} to hear "{/message}".';
 * ```
 *
 * @experimental
 */
export type LayoutText = string;

/**
 * Shown when (addition 1): a part is shown only while this holds; hidden parts keep their
 * values.
 *
 * - `equals`: the value at `path` equals this.
 * - `oneOf`: the value at `path` is one of these (for example the kind's `type` is one of a
 *   list).
 * - `present`: the value at `path` is set (`true`) or not (`false`).
 * - `all`, `any`, `not`: combinations.
 *
 * @experimental
 */
export type LayoutCondition =
  | { path: string; equals: Json }
  | { path: string; oneOf: readonly Json[] }
  | { path: string; present: boolean }
  | { all: readonly LayoutCondition[] }
  | { any: readonly LayoutCondition[] }
  | { not: LayoutCondition };

/**
 * One choice of a fixed list.
 *
 * @experimental
 */
export interface LayoutChoice {
  /** The value stored. */
  value: Json;
  /** The label, in plain words. */
  label: string;
  /** One sentence shown with it. */
  help?: string;
}

/**
 * Choices from somewhere (addition 2). A stored value that is not among them is shown with
 * "as the game writes it" and kept.
 *
 * - `list`: a fixed list.
 * - `facts`: a list in the target's facts, by a dotted path into {@link TargetFacts} (for
 *   example `scoreboard.criteria`): an array of strings, or an object's keys.
 * - `elements`: the ids of the project's elements of a kind.
 * - `data`: the element's own data at `path`: an array's values, or an object's keys with
 *   `keys`.
 *
 * `labels` gives plain labels for stored values; a value without one is shown as written.
 *
 * @experimental
 */
export type LayoutChoices =
  | { from: 'list'; choices: readonly LayoutChoice[] }
  | { from: 'facts'; fact: string; labels?: Readonly<Record<string, string>> }
  | { from: 'elements'; kind: string; labels?: Readonly<Record<string, string>> }
  | { from: 'data'; path: string; keys?: boolean; labels?: Readonly<Record<string, string>> };

/**
 * Shown differently from stored (addition 5).
 *
 * - `offset`: shown as stored plus `by` (a level shown as the amplifier plus 1).
 * - `ticks`: a count of game ticks shown in minutes and seconds.
 * - `unit`: shown times `scale` (1 when absent) with `words` after it.
 * - `defaultLeftOut`: the value `default` is not stored; the key is removed instead.
 * - `emptyRemoves`: emptying the field removes the object at `path`.
 *
 * @experimental
 */
export type LayoutDisplay =
  | { type: 'offset'; by: number }
  | { type: 'ticks' }
  | { type: 'unit'; words: string; scale?: number }
  | { type: 'defaultLeftOut'; default: Json }
  | { type: 'emptyRemoves'; path: string };

/**
 * The widget a field is edited with: the kit's fields (spike B840 S12's list; `list` is
 * {@link LayoutList}).
 *
 * @experimental
 */
export type LayoutWidget =
  | 'text'
  | 'number'
  | 'slider'
  | 'toggle'
  | 'choice'
  | 'colour'
  | 'thing'
  | 'texture';

/**
 * What every layout part shares.
 *
 * @experimental
 */
export interface LayoutPartBase {
  /** One sentence under the part. */
  help?: LayoutText;
  /** Shown under More options rather than in the section. */
  moreOptions?: boolean;
  /** Shown only while this holds (addition 1). */
  shownWhen?: LayoutCondition;
}

/**
 * One field of the element's data.
 *
 * @experimental
 */
export interface LayoutField extends LayoutPartBase {
  /** Always `field`. */
  type: 'field';
  /** The pointer of the value. */
  path: string;
  /** The label, in plain words. */
  label: LayoutText;
  /** How it is edited. */
  widget: LayoutWidget;
  /** For `choice`: where the choices come from (addition 2). */
  choices?: LayoutChoices;
  /** How it is shown if not as stored (addition 5). */
  display?: LayoutDisplay;
  /** For `number` and `slider`: the least, as shown. */
  min?: number;
  /** For `number` and `slider`: the most, as shown. */
  max?: number;
  /** For `number` and `slider`: the step, as shown. */
  step?: number;
  /** For `thing`: the registry the ids come from, without `minecraft:`. */
  registry?: string;
  /** For `texture`: only textures under this folder. */
  folder?: string;
  /** For `text`: shown while empty. */
  placeholder?: string;
}

/**
 * A few parts together under an optional label.
 *
 * @experimental
 */
export interface LayoutGroup extends LayoutPartBase {
  /** Always `group`. */
  type: 'group';
  /** The group's label. */
  label?: LayoutText;
  /** Its parts. */
  items: readonly LayoutItem[];
}

/**
 * A line of text (addition 7 when it has values in it).
 *
 * @experimental
 */
export interface LayoutNote extends LayoutPartBase {
  /** Always `note`. */
  type: 'note';
  /** The text. */
  text: LayoutText;
  /** Its tone; `normal` when absent. */
  tone?: ViewTone;
}

/**
 * A list (addition 4): rows of the array at `path`, each drawn with `items` (paths from the
 * row), with Add and Remove.
 *
 * @experimental
 */
export interface LayoutList extends LayoutPartBase {
  /** Always `list`. */
  type: 'list';
  /** The pointer of the array. */
  path: string;
  /** The list's label. */
  label: LayoutText;
  /** Each row's parts; paths start at the row. */
  items: readonly LayoutItem[];
  /** A row's title, with values from the row. */
  rowLabel?: LayoutText;
  /** The data of a new row. */
  newItem: Json;
  /** The fewest rows; Remove is off at this count. */
  min?: number;
  /** The most rows; Add is off at this count. */
  max?: number;
}

/**
 * One shape of a {@link LayoutOneOf}.
 *
 * @experimental
 */
export interface LayoutShape {
  /** The shape's label, in plain words. */
  label: string;
  /** The value written whole when the user chooses this shape. */
  value: Json;
  /** Which stored values are this shape; paths start at the one-of's value. */
  matches: LayoutCondition;
  /** The shape's own parts; paths start at the one-of's value. */
  items?: readonly LayoutItem[];
}

/**
 * One of several shapes (addition 3): a choice that writes a whole value for a union (a number
 * format, "drops as itself, a table or none").
 *
 * @experimental
 */
export interface LayoutOneOf extends LayoutPartBase {
  /** Always `oneOf`. */
  type: 'oneOf';
  /** The pointer of the value. */
  path: string;
  /** The choice's label. */
  label: LayoutText;
  /** The shapes; the first that matches the stored value is shown chosen. */
  shapes: readonly LayoutShape[];
}

/**
 * An optional part (addition 6): a toggle that adds the object at `path` from `template`, or
 * removes it, and its parts while it is there.
 *
 * @experimental
 */
export interface LayoutOptional extends LayoutPartBase {
  /** Always `optional`. */
  type: 'optional';
  /** The pointer of the object. */
  path: string;
  /** The toggle's label. */
  label: LayoutText;
  /** The object added when the toggle is turned on. */
  template: Json;
  /** Its parts; paths start at the object. */
  items: readonly LayoutItem[];
}

/**
 * One part of a layout section.
 *
 * @experimental
 */
export type LayoutItem =
  | LayoutField
  | LayoutGroup
  | LayoutNote
  | LayoutList
  | LayoutOneOf
  | LayoutOptional;

/**
 * One section of a {@link StudioLayout}.
 *
 * @experimental
 */
export interface LayoutSection {
  /** Unique in the layout. */
  id: string;
  /** The section's title, in plain words. */
  title: string;
  /** One sentence under the title. */
  help?: LayoutText;
  /** Its parts. */
  items: readonly LayoutItem[];
  /** Shown only while this holds. */
  shownWhen?: LayoutCondition;
}

/**
 * A Studio for one of the plugin's own kinds, from data (Tier 1). Replaces the generic form;
 * a path the kind's schema lacks refuses the layout with the path.
 *
 * @example
 * ```ts
 * const layout: StudioLayout = {
 *   kind: 'sample:greeting',
 *   sections: [
 *     {
 *       id: 'words',
 *       title: 'What it says',
 *       items: [
 *         { type: 'field', path: '/message', label: 'Message', widget: 'text' },
 *         { type: 'note', text: 'Players see "{/message}" when the world loads.' },
 *       ],
 *     },
 *   ],
 * };
 * ```
 *
 * @experimental
 */
export interface StudioLayout {
  /** The plugin's own kind. */
  kind: string;
  /** The sections, in order. */
  sections: readonly LayoutSection[];
}

/**
 * A section at the end of a Studio, above More options, headed "From <plugin>" (Tier 1 with
 * `items`, Tier 3 with `view`). On a built-in kind it edits that element's existing fields or
 * the plugin's own bag (`where: 'meta'`, {@link ElementMeta.plugins}); it never replaces the
 * kind's live view.
 *
 * @experimental
 */
export interface StudioSectionContribution {
  /** Unique in the plugin, starting with the plugin's namespace. */
  id: string;
  /** The kind whose Studio shows it: an own kind or a named built-in kind. */
  kind: string;
  /** The section's title, in plain words. */
  title: string;
  /** One sentence under the title. */
  help?: string;
  /** Where paths start: the element's `data` (the default) or the plugin's own bag. */
  where?: 'data' | 'meta';
  /** The parts, drawn by the host (Tier 1). One of `items` and `view`. */
  items?: readonly LayoutItem[];
  /** The id of one of the plugin's views with place `section` (Tier 3). One of `items` and `view`. */
  view?: string;
}
