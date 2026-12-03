import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = new URL('../src/', import.meta.url).pathname;

/** `target.ts` is left to its own owners (ADR 0137: no brief of the plan edits it). */
const UNTAGGED = new Set(['target.ts']);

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

/** Every exported declaration of a file with the JSDoc block right above it. */
function declarations(file: string): { name: string; doc: string }[] {
  const lines = readFileSync(join(SRC, file), 'utf8').split('\n');
  const found: { name: string; doc: string }[] = [];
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
    found.push({ name: match[1] ?? '', doc });
  });
  return found;
}

describe('stability tags (ADR 0137 D13)', () => {
  const all = files(SRC).filter((file) => !UNTAGGED.has(file));

  it('marks every exported declaration @stable or @experimental', () => {
    const missing = all.flatMap((file) =>
      declarations(file)
        .filter(({ doc }) => !/@stable\b|@experimental\b/.test(doc))
        .map(({ name }) => `${file}: ${name}`),
    );
    expect(missing).toEqual([]);
  });

  it('marks everything of the app surface @experimental', () => {
    const app = all.filter((file) => file.startsWith('app/'));
    expect(app.length).toBeGreaterThanOrEqual(17);
    const stable = app.flatMap((file) =>
      declarations(file)
        .filter(({ doc }) => !/@experimental\b/.test(doc) || /@stable\b/.test(doc))
        .map(({ name }) => `${file}: ${name}`),
    );
    expect(stable).toEqual([]);
  });

  it('marks the members 1.31.0 adds to stable declarations @experimental', () => {
    const source = readFileSync(join(SRC, 'contributions.ts'), 'utf8');
    const contributions = source.slice(source.indexOf('export interface Command {'));
    for (const member of ['description?:', 'words?:', 'placement?:', 'kinds?:']) {
      const at = contributions.indexOf(member);
      expect(at, member).toBeGreaterThan(0);
      expect(contributions.slice(Math.max(0, at - 300), at), member).toMatch(/@experimental/);
    }
    const model = readFileSync(join(SRC, 'model.ts'), 'utf8');
    const plugins = model.indexOf('plugins?: Record<string, JsonObject>');
    expect(model.slice(plugins - 300, plugins)).toMatch(/@experimental/);
  });
});
