/**
 * View trees on the host's side (ADR 0137 D3, B842; spike B840 S1): the first tree whole and
 * later ones as path patches on the revision before, checked against the kit's limits, with
 * field values held by the host. The host paints the user's change at once and tells the
 * plugin after; a tree from the plugin never overwrites a field while the user is in it, so no
 * key is lost however slow the plugin is (values held in the worker lost 36 to 55 keys of 80
 * at four times slower). B851 draws {@link ViewSession}'s tree with the kit.
 *
 * @packageDocumentation
 */

import {
  APP_PLUGIN_LIMITS,
  type Json,
  VIEW_NODE_TYPES,
  type ViewNode,
  type ViewPatch,
  type ViewUpdate,
} from '@msm/plugin-api';

/** A tree that breaks a rule of the kit. */
export class ViewTreeError extends Error {
  /** `plugin.too-large` past a limit, `plugin.bad-result` otherwise. */
  readonly code: 'plugin.too-large' | 'plugin.bad-result';

  constructor(code: 'plugin.too-large' | 'plugin.bad-result', message: string) {
    super(message);
    this.code = code;
    this.name = 'ViewTreeError';
  }
}

/** The node types whose value the host holds. */
export const HELD_FIELD_TYPES: ReadonlySet<string> = new Set([
  'TextField',
  'NumberField',
  'Slider',
  'Select',
  'ColourField',
  'Toggle',
]);

const NODE_TYPES: ReadonlySet<string> = new Set(VIEW_NODE_TYPES);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  !(value instanceof Uint8Array);

/**
 * Checks a whole tree against the kit (version 1): known node types, at most 2,000 nodes and
 * 32 levels, strings of at most 4,096 characters, pictures of at most 64 KB, ids unique.
 * Throws {@link ViewTreeError}.
 */
export function checkViewTree(tree: unknown): ViewNode {
  let nodes = 0;
  const ids = new Set<string>();
  /** A picture's base64 may be as long as its 64 KB in base64. */
  const base64Max = Math.ceil(APP_PLUGIN_LIMITS.pictureBytes / 3) * 4;
  const walk = (value: unknown, depth: number, key: string): void => {
    if (depth > APP_PLUGIN_LIMITS.viewDepth * 2) {
      throw new ViewTreeError(
        'plugin.too-large',
        `The view is deeper than ${APP_PLUGIN_LIMITS.viewDepth} levels.`,
      );
    }
    if (typeof value === 'string') {
      const max = key === 'base64' ? base64Max : APP_PLUGIN_LIMITS.viewStringLength;
      if (value.length > max) {
        throw new ViewTreeError(
          'plugin.too-large',
          key === 'base64'
            ? `A picture of the view is over ${APP_PLUGIN_LIMITS.pictureBytes / 1024} KB.`
            : `A text of the view is over ${APP_PLUGIN_LIMITS.viewStringLength} characters.`,
        );
      }
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value) walk(item, depth + 1, key);
      return;
    }
    if (!isRecord(value)) return;
    // A node: an object with a `type` in a node's place (a child, the root, a tab's content).
    if (typeof value.type === 'string') {
      if (!NODE_TYPES.has(value.type)) {
        throw new ViewTreeError('plugin.bad-result', `The view kit has no node ${value.type}.`);
      }
      nodes += 1;
      if (nodes > APP_PLUGIN_LIMITS.viewNodes) {
        throw new ViewTreeError(
          'plugin.too-large',
          `The view has more than ${APP_PLUGIN_LIMITS.viewNodes} nodes.`,
        );
      }
      if (typeof value.id === 'string') {
        if (ids.has(value.id)) {
          throw new ViewTreeError(
            'plugin.bad-result',
            `Two nodes of the view have the id ${value.id}.`,
          );
        }
        ids.add(value.id);
      }
    }
    for (const [name, item] of Object.entries(value)) walk(item, depth + 1, name);
  };
  if (!isRecord(tree) || typeof tree.type !== 'string') {
    throw new ViewTreeError('plugin.bad-result', 'A view must be a node of the kit.');
  }
  walk(tree, 0, '');
  return tree as unknown as ViewNode;
}

/** A copy of `tree` with one patch applied; throws {@link ViewTreeError} on a bad path. */
function applyPatch(tree: unknown, patch: ViewPatch): unknown {
  const path = patch.path;
  if (!Array.isArray(path) || path.length === 0) {
    throw new ViewTreeError('plugin.bad-result', 'A patch needs a path into the tree.');
  }
  const root = structuredClone(tree) as Record<string | number, unknown>;
  let parent: Record<string | number, unknown> = root;
  for (const step of path.slice(0, -1)) {
    const next = parent[step as string | number];
    if (typeof next !== 'object' || next === null) {
      throw new ViewTreeError(
        'plugin.bad-result',
        `A patch's path ${path.join('/')} is not in the tree.`,
      );
    }
    parent = next as Record<string | number, unknown>;
  }
  const last = path[path.length - 1] as string | number;
  if (last === '__proto__' || last === 'constructor' || last === 'prototype') {
    throw new ViewTreeError('plugin.bad-result', 'A patch may not name a prototype.');
  }
  switch (patch.op) {
    case 'set':
      parent[last] = structuredClone(patch.value);
      break;
    case 'insert':
      if (!Array.isArray(parent) || typeof last !== 'number') {
        throw new ViewTreeError('plugin.bad-result', 'insert works on a list only.');
      }
      parent.splice(last, 0, structuredClone(patch.value));
      break;
    case 'remove':
      if (Array.isArray(parent) && typeof last === 'number') parent.splice(last, 1);
      else delete parent[last];
      break;
    default:
      throw new ViewTreeError('plugin.bad-result', 'A patch is set, insert or remove.');
  }
  return root;
}

/** The tree of a view instance and its revision. */
export interface HeldTree {
  revision: number;
  tree: ViewNode;
}

/**
 * The tree after `update`: a whole tree as it is, patches on the revision the host holds.
 * Throws {@link ViewTreeError} when the patches are for another revision or break the kit.
 */
export function applyViewUpdate(current: HeldTree | null, update: ViewUpdate): HeldTree {
  if ('tree' in update) return { revision: update.revision, tree: checkViewTree(update.tree) };
  if (current === null || current.revision !== update.base) {
    throw new ViewTreeError(
      'plugin.bad-result',
      `The patches are for revision ${update.base}, but the host holds ${current?.revision ?? 'none'}.`,
    );
  }
  let tree: unknown = current.tree;
  for (const patch of update.patches) tree = applyPatch(tree, patch);
  return { revision: update.revision, tree: checkViewTree(tree) };
}

/**
 * One open copy of a plugin's view: its tree, its state and the field values the host holds.
 * A field the user changed keeps the user's value until the user leaves it and the plugin's
 * tree has caught up; the tree's value is shown otherwise.
 */
export class ViewSession {
  #held: HeldTree | null = null;
  #state: Json;
  readonly #values = new Map<string, Json>();
  /** Fields the user changed whose value the plugin's tree has not echoed yet. */
  readonly #ahead = new Set<string>();
  #focused: string | null = null;

  /** @param initialState - The view's `initialState`, or `null`. */
  constructor(initialState: Json = null) {
    this.#state = initialState;
  }

  /** The tree now, or `null` before the first one. */
  get tree(): ViewNode | null {
    return this.#held?.tree ?? null;
  }

  /** The revision of the tree held. */
  get revision(): number | null {
    return this.#held?.revision ?? null;
  }

  /** The view's state. */
  get state(): Json {
    return this.#state;
  }

  /** The values to send with a render or an event, by node id. */
  get values(): Record<string, Json> {
    return Object.fromEntries(this.#values);
  }

  /** Takes the plugin's new tree (and state after an event); returns the tree. */
  apply(update: ViewUpdate, state?: Json): ViewNode {
    this.#held = applyViewUpdate(this.#held, update);
    if (state !== undefined) this.#state = state;
    // A field the plugin's tree now shows as the user left it is no longer ahead.
    const walk = (node: unknown): void => {
      if (!isRecord(node)) return;
      if (typeof node.id === 'string' && this.#ahead.has(node.id) && this.#focused !== node.id) {
        const value = node.value;
        if (JSON.stringify(value) === JSON.stringify(this.#values.get(node.id))) {
          this.#ahead.delete(node.id);
        }
      }
      for (const item of Object.values(node)) {
        if (Array.isArray(item)) for (const child of item) walk(child);
        else if (isRecord(item)) walk(item);
      }
    };
    walk(this.#held.tree);
    return this.#held.tree;
  }

  /** The user changed a field: held at once, sent to the plugin after. */
  change(nodeId: string, value: Json): void {
    this.#values.set(nodeId, value);
    this.#ahead.add(nodeId);
  }

  /** The user is in a field (`null`: in none). */
  focus(nodeId: string | null): void {
    this.#focused = nodeId;
  }

  /**
   * The value to paint for a field: the user's while they are in it or the plugin has not
   * caught up, else the tree's.
   */
  fieldValue(nodeId: string, treeValue: Json): Json {
    if ((this.#focused === nodeId || this.#ahead.has(nodeId)) && this.#values.has(nodeId)) {
      return this.#values.get(nodeId) as Json;
    }
    return treeValue;
  }
}
