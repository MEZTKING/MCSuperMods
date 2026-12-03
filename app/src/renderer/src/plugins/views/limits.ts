/**
 * The view kit's limits as the host draws a tree (ADR 0137 D3, D7; B851): 2,000 nodes, 32 levels,
 * strings of 4,096 characters and 256 KB a tree, pictures of 64 KB. `sandbox/view-tree.ts`
 * checks node types, counts, strings and ids when a tree arrives; this adds the exact node depth
 * and the tree's size, and the plain line shown in place of a refused view. Links open only
 * `https:` pages.
 *
 * @packageDocumentation
 */

import { APP_PLUGIN_LIMITS, type ViewNode } from '@msm/plugin-api';
import { estimateBytes } from '../sandbox/host';
import { ViewTreeError } from '../sandbox/view-tree';

/** What a tree may hold, from {@link APP_PLUGIN_LIMITS}; a picture's side at most 2,048 pixels. */
export const VIEW_LIMITS = Object.freeze({
  nodes: APP_PLUGIN_LIMITS.viewNodes,
  depth: APP_PLUGIN_LIMITS.viewDepth,
  stringLength: APP_PLUGIN_LIMITS.viewStringLength,
  bytes: APP_PLUGIN_LIMITS.messageBytes,
  pictureBytes: APP_PLUGIN_LIMITS.pictureBytes,
  pictureSide: 2048,
  canvasWidth: APP_PLUGIN_LIMITS.canvasWidth,
  canvasHeight: APP_PLUGIN_LIMITS.canvasHeight,
});

/** The nodes a node holds: a container's children and a tab's. */
export function childNodes(node: unknown): unknown[] {
  if (typeof node !== 'object' || node === null) return [];
  const { children, tabs } = node as { children?: unknown; tabs?: unknown };
  const out = Array.isArray(children) ? [...children] : [];
  if (Array.isArray(tabs)) {
    for (const tab of tabs) {
      const inner = (tab as { children?: unknown } | null)?.children;
      if (Array.isArray(inner)) out.push(...inner);
    }
  }
  return out;
}

/**
 * Checks what `checkViewTree` leaves to the host: at most {@link VIEW_LIMITS}`.depth` levels of
 * nodes and {@link VIEW_LIMITS}`.bytes` in all. Throws {@link ViewTreeError}.
 */
export function checkTreeSize(tree: ViewNode): void {
  if (estimateBytes(tree, VIEW_LIMITS.bytes) > VIEW_LIMITS.bytes) {
    throw new ViewTreeError('plugin.too-large', `The view is over ${VIEW_LIMITS.bytes / 1024} KB.`);
  }
  let level: unknown[] = [tree];
  for (let depth = 1; level.length > 0; depth++) {
    if (depth > VIEW_LIMITS.depth) {
      throw new ViewTreeError(
        'plugin.too-large',
        `The view is deeper than ${VIEW_LIMITS.depth} levels.`,
      );
    }
    level = level.flatMap(childNodes);
  }
}

/** The line shown in place of a view the host refused. */
export function refusedLine(pluginName: string, reason: string): string {
  return `MCSuperMods did not show this screen from ${pluginName}. ${reason}`;
}

/** The `https:` page a link may open, or `null` (any other scheme is shown as text). */
export function httpsLink(href: unknown): URL | null {
  if (typeof href !== 'string') return null;
  try {
    const url = new URL(href);
    return url.protocol === 'https:' &&
      url.hostname !== '' &&
      url.username === '' &&
      url.password === ''
      ? url
      : null;
  } catch {
    return null;
  }
}

/** A picture checked and ready to show, or why not. */
export type CheckedPicture =
  | { ok: true; url: string; width: number; height: number }
  | { ok: false; reason: string };

const PNG = [137, 80, 78, 71, 13, 10, 26, 10];

/**
 * Decodes a plugin's picture in the host: PNG bytes of at most 64 KB with a header of at most
 * 2,048 pixels a side, shown from a `data:` URL made again from the bytes (the CSP's `img-src`
 * has no `blob:`). Anything else is refused with a reason.
 */
export function checkPicture(bytes: Uint8Array): CheckedPicture {
  if (bytes.length > VIEW_LIMITS.pictureBytes) {
    return { ok: false, reason: `It is over ${VIEW_LIMITS.pictureBytes / 1024} KB.` };
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const header =
    bytes.length >= 24 &&
    PNG.every((byte, index) => bytes[index] === byte) &&
    String.fromCharCode(...bytes.subarray(12, 16)) === 'IHDR';
  if (!header) return { ok: false, reason: 'It is not a PNG picture.' };
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  const side = VIEW_LIMITS.pictureSide;
  if (width < 1 || height < 1 || width > side || height > side) {
    return { ok: false, reason: `It is larger than ${side} by ${side} pixels.` };
  }
  let text = '';
  for (let start = 0; start < bytes.length; start += 0x8000) {
    text += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
  }
  return { ok: true, url: `data:image/png;base64,${btoa(text)}`, width, height };
}

/** The bytes of a base64 picture, or `null` when it is not base64 or past the limit. */
export function base64Bytes(base64: unknown): Uint8Array | null {
  if (typeof base64 !== 'string' || base64.length > Math.ceil(VIEW_LIMITS.pictureBytes / 3) * 4) {
    return null;
  }
  try {
    return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  } catch {
    return null;
  }
}
