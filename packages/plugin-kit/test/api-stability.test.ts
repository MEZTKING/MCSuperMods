/**
 * `src/api-stability.ts` is written from `@msm/plugin-api`'s own tags (ADR 0137 D13): every
 * exported declaration tagged `@experimental` or `@deprecated`. This test keeps the two equal;
 * `UPDATE_API_STABILITY=1 pnpm --filter @msm/plugin-kit test` writes the table again after an
 * API change.
 */

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { API_STABILITY } from '../src/api-stability.ts';
import { apiUseOf, importedApiNames } from '../src/api-use.ts';

const API_SRC = new URL('../../plugin-api/src/', import.meta.url).pathname;
const TABLE = new URL('../src/api-stability.ts', import.meta.url).pathname;

const DECLARATION =
  /^export (?:declare )?(?:abstract )?(?:interface|type|const|function|class) (\w+)/;

function files(dir: string, prefix = ''): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? files(join(dir, entry.name), `${prefix}${entry.name}/`)
      : entry.name.endsWith('.ts')
        ? [`${prefix}${entry.name}`]
        : [],
  );
}

/** Every exported declaration's experimental and deprecated tags, from the API's sources. */
function stabilityFromSources(): Record<string, { experimental: boolean; deprecated?: string }> {
  const out: Record<string, { experimental: boolean; deprecated?: string }> = {};
  for (const file of files(API_SRC).sort()) {
    const lines = readFileSync(join(API_SRC, file), 'utf8').split('\n');
    lines.forEach((line, index) => {
      const match = DECLARATION.exec(line);
      if (match === null) return;
      let end = index - 1;
      while (end >= 0 && (lines[end]?.trim() ?? '') === '') end -= 1;
      let doc = '';
      if (lines[end]?.trim().endsWith('*/')) {
        let start = end;
        while (start >= 0 && !lines[start]?.trim().startsWith('/**')) start -= 1;
        doc = lines.slice(start, end + 1).join('\n');
      }
      // Tags start a JSDoc line; a tag named in the prose is not one.
      const experimental = /^\s*\*\s*@experimental\b/m.test(doc);
      const deprecated = /^\s*\*\s*@deprecated\b[ \t]*([^\n]*)/m.exec(doc);
      if (!experimental && deprecated === null) return;
      out[match[1] as string] = {
        experimental,
        ...(deprecated === null
          ? {}
          : {
              deprecated: (deprecated[1] ?? '').replace(/\*\/$/, '').trim() || 'see the API docs.',
            }),
      };
    });
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : 1)));
}

function render(table: Record<string, { experimental: boolean; deprecated?: string }>): string {
  const lines = Object.entries(table).map(
    ([name, entry]) =>
      `  ${name}: { experimental: ${entry.experimental}${entry.deprecated === undefined ? '' : `, deprecated: '${entry.deprecated.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`} },`,
  );
  return `/**
 * The \`@msm/plugin-api\` members that are experimental or deprecated (ADR 0137 D13), by exported
 * name; a name not listed is stable. Written from the API's own tags by
 * \`test/api-stability.test.ts\` (\`UPDATE_API_STABILITY=1\`); do not edit by hand.
 *
 * @packageDocumentation
 */

/** One member's stability: experimental, and deprecated with what to use instead. */
export interface ApiStability {
  /** Whether the member may still change in a minor version. */
  experimental: boolean;
  /** For a deprecated member: the replacement, as its \`@deprecated\` tag says. */
  deprecated?: string;
}

/** The experimental and deprecated members by name. */
export const API_STABILITY: Readonly<Record<string, ApiStability>> = Object.freeze({
${lines.join('\n')}
});
`;
}

describe('the API stability table', () => {
  it('matches the tags of @msm/plugin-api', () => {
    const table = stabilityFromSources();
    if (process.env.UPDATE_API_STABILITY === '1') writeFileSync(TABLE, render(table));
    expect(API_STABILITY).toEqual(table);
    expect(Object.keys(table).length).toBeGreaterThan(100);
  });

  it('reads the names a source imports, types and renames included', () => {
    const source = `import { definePlugin, type ViewNode, Command as C } from '@msm/plugin-api';
import type { Changeset } from "@msm/plugin-api";
import { other } from 'somewhere';
export { validateManifest } from '@msm/plugin-api';`;
    expect(importedApiNames(source)).toEqual([
      'Changeset',
      'Command',
      'ViewNode',
      'definePlugin',
      'validateManifest',
    ]);
    const use = apiUseOf([source]);
    expect(use.experimental).toEqual(['Changeset', 'ViewNode', 'validateManifest']);
    expect(use.deprecated).toEqual([]);
  });
});
