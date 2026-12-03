/**
 * Which `@msm/plugin-api` members a plugin's sources import, and which of them are experimental
 * or deprecated (ADR 0137 D13): `msm-plugin check` reports both. The stability of each member
 * comes from {@link API_STABILITY}, a table written from the API's own `@experimental` and
 * `@deprecated` tags (`test/api-stability.test.ts` keeps it equal to them).
 *
 * @packageDocumentation
 */

import { API_STABILITY } from './api-stability.ts';

/** What a plugin's sources import from the API. */
export interface ApiUse {
  /** Every name imported, sorted. */
  names: string[];
  /** The experimental ones, sorted. */
  experimental: string[];
  /** The deprecated ones with what replaces them, sorted by name. */
  deprecated: { name: string; note: string }[];
}

const IMPORT = /import\s+(?:type\s+)?\{([^}]*)\}\s*from\s*['"]@msm\/plugin-api['"]/g;
const EXPORT = /export\s+(?:type\s+)?\{([^}]*)\}\s*from\s*['"]@msm\/plugin-api['"]/g;

/** The names a source file imports (or re-exports) from `@msm/plugin-api`. */
export function importedApiNames(source: string): string[] {
  const names = new Set<string>();
  for (const pattern of [IMPORT, EXPORT]) {
    for (const match of source.matchAll(pattern)) {
      for (const part of (match[1] ?? '').split(',')) {
        const name = part
          .replace(/\/\*[\s\S]*?\*\//g, '')
          .trim()
          .replace(/^type\s+/, '')
          .split(/\s+as\s+/)[0]
          ?.trim();
        if (name !== undefined && /^[A-Za-z_$][\w$]*$/.test(name)) names.add(name);
      }
    }
  }
  return [...names].sort();
}

/** What the given sources import from the API, with the stability of each name. */
export function apiUseOf(sources: readonly string[]): ApiUse {
  const names = [...new Set(sources.flatMap(importedApiNames))].sort();
  const experimental: string[] = [];
  const deprecated: { name: string; note: string }[] = [];
  for (const name of names) {
    const entry = API_STABILITY[name];
    if (entry === undefined) continue;
    if (entry.deprecated !== undefined) deprecated.push({ name, note: entry.deprecated });
    if (entry.experimental) experimental.push(name);
  }
  return { names, experimental, deprecated };
}
