/**
 * The view kit (ADR 0137 D3): a plugin's screens as a tree of nodes from a fixed kit, which
 * the host draws with its own parts. No HTML, CSS, script, style or class names cross; a tree
 * is plain data. Since 1.31.0, kit version 1.
 *
 * How the loop works (spike B840 S1):
 *
 * - The host holds field values. `TextField`, `NumberField`, `Slider`, `ColourField`, `Select`,
 *   `Toggle` and the pickers paint the user's change at once and tell the plugin after; a tree
 *   never overwrites a field while it has focus. A field's `value` in a tree is where it starts
 *   and what the plugin sets it to.
 * - The plugin's `render` returns a whole tree; the worker sends the first one whole and later
 *   ones as path patches ({@link ViewPatch}).
 * - Limits: 2,000 nodes, depth 32, strings of 4,096 characters, 256 KB a message
 *   ({@link APP_PLUGIN_LIMITS}). A tree over a limit is refused with a plain line.
 *
 * @packageDocumentation
 */

import type { MaybePromise } from '../async';
import type { Json } from '../json';
import type { Element } from '../model';
import type { Changeset } from './changeset';
import type { PluginContext } from './context';

/**
 * The version of the view kit this API describes. A manifest that declares `views` names the
 * kit version it was written for (`viewKit`); the host reads every older version it shipped.
 *
 * @experimental
 */
export const VIEW_KIT_VERSION = 1 as const;

/**
 * A tone, chosen by name; the host's theme gives the colour.
 *
 * @experimental
 */
export type ViewTone = 'normal' | 'accent' | 'muted' | 'error' | 'warning';

/**
 * Space between children.
 *
 * @experimental
 */
export type ViewGap = 'none' | 'small' | 'medium' | 'large';

/**
 * What every node may carry.
 *
 * @experimental
 */
export interface ViewNodeBase {
  /**
   * The node's id, unique in its tree: required on nodes that send events, and used by the host
   * to keep a field's value and focus across trees and as the node's test id.
   */
  id?: string;
}

/**
 * Children one under another.
 *
 * @experimental
 */
export interface ColumnNode extends ViewNodeBase {
  /** Always `Column`. */
  type: 'Column';
  /** The children. */
  children: ViewNode[];
  /** Space between them; `medium` when absent. */
  gap?: ViewGap;
}

/**
 * Children side by side, wrapping when the space runs out.
 *
 * @experimental
 */
export interface RowNode extends ViewNodeBase {
  /** Always `Row`. */
  type: 'Row';
  /** The children. */
  children: ViewNode[];
  /** Space between them; `small` when absent. */
  gap?: ViewGap;
  /** Where the children sit; `start` when absent. */
  align?: 'start' | 'centre' | 'end' | 'spread';
}

/**
 * A titled part of a screen, drawn like a Studio's section.
 *
 * @experimental
 */
export interface SectionNode extends ViewNodeBase {
  /** Always `Section`. */
  type: 'Section';
  /** The section's title, in plain words. */
  title: string;
  /** One sentence under the title. */
  help?: string;
  /** The section's contents. */
  children: ViewNode[];
}

/**
 * A heading.
 *
 * @experimental
 */
export interface HeadingNode extends ViewNodeBase {
  /** Always `Heading`. */
  type: 'Heading';
  /** The text. */
  text: string;
  /** 1 is the largest; 2 when absent. */
  level?: 1 | 2 | 3;
}

/**
 * Text.
 *
 * @experimental
 */
export interface TextNode extends ViewNodeBase {
  /** Always `Text`. */
  type: 'Text';
  /** The text; line breaks are kept. */
  text: string;
  /** Its tone; `normal` when absent. */
  tone?: ViewTone;
  /** Drawn in the code font, for ids and file paths (show them under `MoreOptions`). */
  code?: boolean;
}

/**
 * A boxed message.
 *
 * @experimental
 */
export interface NoticeNode extends ViewNodeBase {
  /** Always `Notice`. */
  type: 'Notice';
  /** The message. */
  text: string;
  /** A bold first line. */
  title?: string;
  /** Its tone; `normal` when absent. */
  tone?: ViewTone;
}

/**
 * A button; sends `click`.
 *
 * @experimental
 */
export interface ButtonNode extends ViewNodeBase {
  /** Always `Button`. */
  type: 'Button';
  /** Required: the event names it. */
  id: string;
  /** The label, in plain words. */
  label: string;
  /** Its tone; `normal` when absent. `accent` for the main action of a screen. */
  tone?: ViewTone;
  /** Shown but not pressable. */
  disabled?: boolean;
}

/**
 * What every field shares: a label, help and whether it can be changed.
 *
 * @experimental
 */
export interface ViewFieldBase extends ViewNodeBase {
  /** Required: the event and the host-held value name it. */
  id: string;
  /** The label, in plain words. */
  label: string;
  /** One sentence under the field. */
  help?: string;
  /** Shown but not changeable. */
  disabled?: boolean;
}

/**
 * An on and off switch; sends `change` with a boolean.
 *
 * @experimental
 */
export interface ToggleNode extends ViewFieldBase {
  /** Always `Toggle`. */
  type: 'Toggle';
  /** On or off. */
  value: boolean;
}

/**
 * A text box; sends `change` with a string.
 *
 * @experimental
 */
export interface TextFieldNode extends ViewFieldBase {
  /** Always `TextField`. */
  type: 'TextField';
  /** The text. */
  value: string;
  /** Shown while the box is empty. */
  placeholder?: string;
  /** Several lines. */
  multiline?: boolean;
  /** The most characters, at most 4,096. */
  maxLength?: number;
}

/**
 * A number box; sends `change` with a number, or `null` when emptied.
 *
 * @experimental
 */
export interface NumberFieldNode extends ViewFieldBase {
  /** Always `NumberField`. */
  type: 'NumberField';
  /** The number, or `null` for empty. */
  value: number | null;
  /** The least allowed. */
  min?: number;
  /** The most allowed. */
  max?: number;
  /** The step of the arrows. */
  step?: number;
  /** Whole numbers only. */
  integer?: boolean;
  /** A word after the number, such as `blocks` or `seconds`. */
  unit?: string;
}

/**
 * A slider; sends `change` with a number.
 *
 * @experimental
 */
export interface SliderNode extends ViewFieldBase {
  /** Always `Slider`. */
  type: 'Slider';
  /** The number. */
  value: number;
  /** The least. */
  min: number;
  /** The most. */
  max: number;
  /** The step; 1 when absent. */
  step?: number;
  /** A word after the number. */
  unit?: string;
}

/**
 * One choice of a `Select`.
 *
 * @experimental
 */
export interface ViewChoice {
  /** The value sent and held. */
  value: string;
  /** The label, in plain words. */
  label: string;
  /** One sentence shown with it. */
  help?: string;
}

/**
 * A choice of several; sends `change` with the chosen value, or `null`.
 *
 * @experimental
 */
export interface SelectNode extends ViewFieldBase {
  /** Always `Select`. */
  type: 'Select';
  /** The chosen value, or `null` for none. */
  value: string | null;
  /** The choices. */
  choices: ViewChoice[];
}

/**
 * A colour picker; sends `change` with `#rrggbb`.
 *
 * @experimental
 */
export interface ColourFieldNode extends ViewFieldBase {
  /** Always `ColourField`. */
  type: 'ColourField';
  /** The colour as `#rrggbb` in lower case. */
  value: string;
}

/**
 * The host's picker of things (vanilla and the project's own); sends `change` with the chosen
 * id, or `null`.
 *
 * @experimental
 */
export interface ThingPickerNode extends ViewFieldBase {
  /** Always `ThingPicker`. */
  type: 'ThingPicker';
  /** The chosen id, or `null`. */
  value: string | null;
  /** The registry the ids come from, without `minecraft:`, for example `item` or `block`. */
  registry: string;
  /** Leave out vanilla's own things. */
  projectOnly?: boolean;
}

/**
 * The host's texture picker over the project's pictures; sends `change` with the chosen
 * texture's resource location, or `null`.
 *
 * @experimental
 */
export interface TexturePickerNode extends ViewFieldBase {
  /** Always `TexturePicker`. */
  type: 'TexturePicker';
  /** The chosen texture, such as `sample:item/ruby`, or `null`. */
  value: string | null;
  /** Only textures under this folder, such as `item` or `block`. */
  folder?: string;
}

/**
 * One row of a `List`.
 *
 * @experimental
 */
export interface ViewListRow {
  /** Unique in the list; sent with `change` when the row is chosen. */
  key: string;
  /** The row's label. */
  label: string;
  /** A second, quieter line. */
  detail?: string;
  /** The label's tone; `normal` when absent. */
  tone?: ViewTone;
}

/**
 * A list of rows; only the visible rows are drawn. When `id` is set, choosing a row sends
 * `change` with its key.
 *
 * @experimental
 */
export interface ListNode extends ViewNodeBase {
  /** Always `List`. */
  type: 'List';
  /** The rows. */
  rows: ViewListRow[];
  /** The key of the chosen row. */
  selected?: string | null;
  /** Shown when there are no rows. */
  empty?: string;
}

/**
 * One column of a `Table`.
 *
 * @experimental
 */
export interface ViewTableColumn {
  /** The key of the cells in this column. */
  key: string;
  /** The heading. */
  label: string;
  /** `start` when absent; numbers read best at `end`. */
  align?: 'start' | 'end';
}

/**
 * One row of a `Table`.
 *
 * @experimental
 */
export interface ViewTableRow {
  /** Unique in the table; sent with `change` when the row is chosen. */
  key: string;
  /** The cells by column key; a missing cell is empty. */
  cells: Readonly<Record<string, string | number | boolean | null>>;
}

/**
 * A table; only the visible rows are drawn. When `id` is set, choosing a row sends `change`
 * with its key.
 *
 * @experimental
 */
export interface TableNode extends ViewNodeBase {
  /** Always `Table`. */
  type: 'Table';
  /** The columns. */
  columns: ViewTableColumn[];
  /** The rows. */
  rows: ViewTableRow[];
  /** The key of the chosen row. */
  selected?: string | null;
  /** Shown when there are no rows. */
  empty?: string;
}

/**
 * One tab of `Tabs`.
 *
 * @experimental
 */
export interface ViewTab {
  /** Unique in the tabs; sent with `change`. */
  key: string;
  /** The tab's label. */
  label: string;
  /** What the tab shows. */
  children: ViewNode[];
}

/**
 * Tabs; the host holds which is open and sends `change` with its key.
 *
 * @experimental
 */
export interface TabsNode extends ViewNodeBase {
  /** Required. */
  id: string;
  /** Always `Tabs`. */
  type: 'Tabs';
  /** The tabs. */
  tabs: ViewTab[];
  /** The key of the open tab; the first when absent. */
  value?: string;
}

/**
 * A picture: a PNG of the plugin's own, decoded by the host and shown from a `data:` URL; at
 * most 64 KB ({@link APP_PLUGIN_LIMITS}`.pictureBytes`).
 *
 * @experimental
 */
export interface PictureNode extends ViewNodeBase {
  /** Always `Picture`. */
  type: 'Picture';
  /** A PNG file in the plugin's package (`file`) or PNG bytes as base64 (`base64`). */
  source: { file: string } | { base64: string };
  /** What the picture shows, for screen readers. */
  alt: string;
  /** Shown width in pixels; the picture's own when absent. */
  width?: number;
  /** Shown height in pixels; the picture's own when absent. */
  height?: number;
  /** Scaled without smoothing, for pixel art. */
  pixelated?: boolean;
}

/**
 * A canvas the plugin's worker draws on ({@link PluginCanvas}); at most 1024 by 1024, shown at
 * most 30 frames a second, paused while hidden.
 *
 * @experimental
 */
export interface CanvasNode extends ViewNodeBase {
  /** Required: {@link ViewRenderInput.canvas} names it. */
  id: string;
  /** Always `Canvas`. */
  type: 'Canvas';
  /** Width in pixels. */
  width: number;
  /** Height in pixels. */
  height: number;
  /** What the canvas shows, for screen readers. */
  alt: string;
}

/**
 * The host's own live view of an element the plugin may read (the element being edited, or any
 * with `project:read`).
 *
 * @experimental
 */
export interface LiveViewNode extends ViewNodeBase {
  /** Always `LiveView`. */
  type: 'LiveView';
  /** The element shown. */
  elementId: string;
  /** Height in pixels; the host's own when absent. */
  height?: number;
}

/**
 * The closed part at the bottom of a screen for rarer settings, ids and paths (ADR 0130).
 *
 * @experimental
 */
export interface MoreOptionsNode extends ViewNodeBase {
  /** Always `MoreOptions`. */
  type: 'MoreOptions';
  /** What is inside. */
  children: ViewNode[];
}

/**
 * A link to an `https:` page, opened in the system browser after a line naming its host.
 * Any other scheme is shown as text.
 *
 * @experimental
 */
export interface LinkNode extends ViewNodeBase {
  /** Always `Link`. */
  type: 'Link';
  /** The `https:` URL. */
  href: string;
  /** The link's words. */
  text: string;
}

/**
 * One node of a view tree: the 23 nodes of kit version 1. An unknown `type` is shown as text,
 * never run.
 *
 * @experimental
 */
export type ViewNode =
  | ColumnNode
  | RowNode
  | SectionNode
  | HeadingNode
  | TextNode
  | NoticeNode
  | ButtonNode
  | ToggleNode
  | TextFieldNode
  | NumberFieldNode
  | SliderNode
  | SelectNode
  | ColourFieldNode
  | ThingPickerNode
  | TexturePickerNode
  | ListNode
  | TableNode
  | TabsNode
  | PictureNode
  | CanvasNode
  | LiveViewNode
  | MoreOptionsNode
  | LinkNode;

/**
 * The `type` of every kit node.
 *
 * @experimental
 */
export type ViewNodeType = ViewNode['type'];

/**
 * Every {@link ViewNodeType} of kit version 1, in the order of ADR 0137 D3.
 *
 * @experimental
 */
export const VIEW_NODE_TYPES: readonly ViewNodeType[] = Object.freeze([
  'Column',
  'Row',
  'Section',
  'Heading',
  'Text',
  'Notice',
  'Button',
  'Toggle',
  'TextField',
  'NumberField',
  'Slider',
  'Select',
  'ColourField',
  'ThingPicker',
  'TexturePicker',
  'List',
  'Table',
  'Tabs',
  'Picture',
  'Canvas',
  'LiveView',
  'MoreOptions',
  'Link',
] as const);

/**
 * An event a node sends: `click` from a `Button`, `change` with the new value from a field,
 * a `List` or `Table` row choice (the row's key) or `Tabs` (the tab's key).
 *
 * @experimental
 */
export type ViewEvent = { type: 'click' } | { type: 'change'; value: Json };

/**
 * One path patch of a view tree: the worker sends the first tree whole and later trees as
 * patches (spike B840 S1: about 320 bytes a key against 23.6 KB for a whole tree of 500 nodes).
 * The path is into the tree as plain data, for example `['children', 0, 'children', 2,
 * 'text']`.
 *
 * - `set`: put `value` at `path` (a new key, or replacing what is there).
 * - `insert`: insert `value` into an array before index `path[last]`.
 * - `remove`: remove the key or array item at `path`.
 *
 * @experimental
 */
export interface ViewPatch {
  /** What to do. */
  op: 'set' | 'insert' | 'remove';
  /** Where, from the tree's root. */
  path: readonly (string | number)[];
  /** The value for `set` and `insert`: a node, nodes, or a node's field. */
  value?: Json | ViewNode | ViewNode[];
}

/**
 * A view tree as the worker sends it for one render: whole the first time (and whenever the
 * worker prefers), as patches on the tree of revision `base` after that.
 *
 * @experimental
 */
export type ViewUpdate =
  | { revision: number; tree: ViewNode }
  | { revision: number; base: number; patches: ViewPatch[] };

/**
 * Where a view is shown.
 *
 * - `studio`: the whole Studio of one of the plugin's own kinds ({@link ViewContribution.kind});
 *   the host keeps Every setting and Where it goes beside it.
 * - `section`: a section, named by a {@link StudioSectionContribution} with `view`.
 * - `panel`: a panel in the right dock.
 * - `dialog`: a dialog, opened by the plugin's command ({@link CommandResult.openView}).
 * - `liveView`: the live view of one of its kinds, named by a {@link LiveViewContribution}.
 *
 * @experimental
 */
export type ViewPlace = 'studio' | 'section' | 'panel' | 'dialog' | 'liveView';

/**
 * A canvas in the plugin's worker: the `OffscreenCanvas` the host handed over for a `Canvas`
 * node, described without DOM types. Draw with `getContext('2d')`, or `'webgl2'` where the
 * app's own WebGL works.
 *
 * @experimental
 */
export interface PluginCanvas {
  /** Width in pixels. */
  readonly width: number;
  /** Height in pixels. */
  readonly height: number;
  /**
   * A drawing context; cast it to the context type of your own `lib` settings.
   *
   * @param kind - `2d` or `webgl2`.
   */
  getContext(kind: '2d' | 'webgl2'): unknown;
}

/**
 * What a view's `render` receives.
 *
 * @experimental
 */
export interface ViewRenderInput {
  /** Where the view is shown. */
  place: ViewPlace;
  /**
   * The element the view is about: the one open in a Studio or section, the one a live view
   * shows. Absent for panels and dialogs.
   */
  element?: Element;
  /** The view's own state: {@link ViewContribution.initialState}, then what events returned. */
  state: Json;
  /** The fields' values as the host holds them, by node id. */
  values: Readonly<Record<string, Json>>;
  /**
   * The canvas of a `Canvas` node drawn in an earlier tree, by node id; resolves once the host
   * has handed it over.
   *
   * @param nodeId - The `Canvas` node's id.
   */
  canvas(nodeId: string): Promise<PluginCanvas>;
}

/**
 * What a view's `onEvent` receives.
 *
 * @experimental
 */
export interface ViewEventInput {
  /** The id of the node that sent the event. */
  nodeId: string;
  /** The event. */
  event: ViewEvent;
  /** As in {@link ViewRenderInput.element}. */
  element?: Element;
  /** The view's own state before the event. */
  state: Json;
  /** The fields' values as the host holds them, the event's change included. */
  values: Readonly<Record<string, Json>>;
}

/**
 * What a view's `onEvent` may return. The host renders again afterwards.
 *
 * @experimental
 */
export interface ViewEventResult {
  /** The view's new state. */
  state?: Json;
  /**
   * Changes to the project (ADR 0137 D5): an edit of the element being edited is an ordinary
   * undoable edit; anything else needs `project:write`.
   */
  changeset?: Changeset;
  /** Close the dialog (place `dialog` only). */
  close?: boolean;
}

/**
 * A screen of the plugin's own, drawn by the host from the kit (ADR 0137 D2 `views`, Tier 3).
 * A plugin may not replace a built-in kind's Studio.
 *
 * @example
 * ```ts
 * const view: ViewContribution = {
 *   id: 'sample.greetings.studio',
 *   place: 'studio',
 *   kind: 'sample:greeting',
 *   title: 'Greeting',
 *   render: ({ element }) => ({
 *     type: 'Section',
 *     title: 'What it says',
 *     children: [{ type: 'TextField', id: 'message', label: 'Message', value: String((element?.data as { message?: string })?.message ?? '') }],
 *   }),
 * };
 * ```
 *
 * @experimental
 */
export interface ViewContribution {
  /** Unique in the plugin, starting with the plugin's namespace. */
  id: string;
  /** Where it is shown. */
  place: ViewPlace;
  /** For place `studio`: the plugin's own kind the view is the Studio of. */
  kind?: string;
  /** The title, in plain words: a dialog's or panel's heading. */
  title: string;
  /** The state the view starts with; `null` when absent. */
  initialState?: Json;
  /**
   * Describes the screen. Called on open, after every event and when the element changes;
   * past 100 ms three times in a row the host says "This is slow".
   *
   * @param input - The element, state, held values and canvases.
   * @param context - The plugin's context.
   * @returns The tree, or a Promise of it.
   */
  render(input: ViewRenderInput, context: PluginContext): MaybePromise<ViewNode>;
  /**
   * Handles an event from a node of the tree.
   *
   * @param input - The node, the event, the state and the held values.
   * @param context - The plugin's context; the event is a user action, so a changeset may be
   *   applied.
   * @returns The new state, a changeset or nothing.
   */
  onEvent?(
    input: ViewEventInput,
    context: PluginContext,
  ): MaybePromise<ViewEventResult | undefined>;
}
