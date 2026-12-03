/**
 * View trees as the host holds them (the app's `sandbox/view-tree.ts`, ADR 0137 D3): a tree is
 * checked against the kit's nodes and limits, and an update is either a whole tree or path
 * patches against the revision held.
 *
 * @packageDocumentation
 */

import {
  APP_PLUGIN_LIMITS,
  VIEW_NODE_TYPES,
  type ViewNode,
  type ViewPatch,
  type ViewUpdate,
} from '@msm/plugin-api';
import { isBytes } from './values.ts';

/** A tree the host refuses: `plugin.too-large` past a limit, `plugin.bad-result` otherwise. */
export class ViewTreeError extends Error {
  /** Why. */
  readonly code: 'plugin.too-large' | 'plugin.bad-result';

  /**
   * @param code - The code.
   * @param message - What is wrong.
   */
  constructor(code: 'plugin.too-large' | 'plugin.bad-result', message: string) {
    super(message);
    this.code = code;
    this.name = 'ViewTreeError';
  }
}

const NODE_TYPES: ReadonlySet<string> = new Set(VIEW_NODE_TYPES);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value) && !isBytes(value);

/**
 * Checks a tree: every node is one of the kit's, at most 2,000 nodes and 32 levels, texts at
 * most 4,096 characters (a picture's `base64` at most 64 KB), node ids unique.
 */
export function checkViewTree(tree: unknown): ViewNode {
  let nodes = 0;
  const ids = new Set<string>();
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

/** A tree the host holds, with its revision. */
export interface HeldTree {
  /** The revision patches are made against. */
  revision: number;
  /** The tree. */
  tree: ViewNode;
}

/** Applies an update to the tree held (`null` before the first). */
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
