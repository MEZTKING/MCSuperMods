/**
 * My style as file text (ADR 0140 D4): JSON with sorted keys, two-space indents and a closing
 * newline, as every MSM file. Arrays keep their order (picks oldest first, palettes darkest
 * first); fields that are `undefined` are left out; unknown fields kept from a newer minor
 * version are written back as they were read. The same style always gives the same bytes.
 *
 * @packageDocumentation
 */

import type { ArtStyle } from './types';

/** `value` with every object's keys sorted and `undefined` fields left out. */
function sorted(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((item) => (item === undefined ? null : sorted(item)));
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value).sort()) {
      const item = (value as Record<string, unknown>)[key];
      if (item !== undefined) out[key] = sorted(item);
    }
    return out;
  }
  return value;
}

/** The style as the text of `my-style.json` or a `.msmstyle.json` file. */
export function serialiseArtStyle(style: ArtStyle): string {
  return `${JSON.stringify(sorted(style), null, 2)}\n`;
}
