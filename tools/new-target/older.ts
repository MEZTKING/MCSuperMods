/**
 * `--older` (ADR 0158 D13 as A11 amends it): what makes an older target differ from a new one.
 * The facts and hooks the source target measured on its own version are left out, each found
 * from the source's own `src/target.ts`, `src/index.ts` and the plugin API's documentation
 * rather than from a list kept here; the identity facts move into `src/identity.ts` (plain data,
 * the part an older target puts in the app's first paint, A2) and `target.ts` spreads it. Pure
 * text work and small file walks over the work folder; `make.ts` runs it.
 *
 * @packageDocumentation
 */

import { readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { factAt, type Json } from './derive.ts';
import { FACT_CLASSES } from './verify.ts';

/** The plugin API's target interfaces, read for which members are optional and experimental. */
export const PLUGIN_API_TARGET = 'packages/plugin-api/src/target.ts';

/** ADR 0158, whose D9 table names each left-out thing's words and reserve. */
export const OLDER_ADR = 'docs/adr/0158-older-minecraft-versions.md';

/** The facts an older target's `src/identity.ts` holds (ADR 0158 A2), in the order written. */
export const IDENTITY_FACTS = [
  'id',
  'mcVersion',
  'channel',
  'support',
  'dataVersion',
  'java',
  'packFormats',
  'folders',
] as const;

/** Hooks that belong to a step between targets, never left out as measured (ADR 0136, A5, A6). */
const STEP_HOOKS = new Set(['migrateFrom', 'migrateTo', 'loadChanges', 'convertLowered']);

/** One member of a plugin API interface, as far as this tool reads it. */
export interface ApiMember {
  name: string;
  optional: boolean;
  experimental: boolean;
  /** The first sentence of its documentation, without markup. */
  summary: string;
  /** The interface its type names, when it is one (`WorldgenFacts`). */
  typeName?: string;
}

/** The body of `export interface <name>` in `source`, braces matched; `undefined` when absent. */
export function interfaceBody(source: string, name: string): string | undefined {
  const head = new RegExp(`^export interface ${name}\\b[^{]*\\{`, 'm').exec(source);
  if (head === null) return undefined;
  let depth = 1;
  let i = head.index + head[0].length;
  const start = i;
  for (; i < source.length && depth > 0; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}') depth--;
  }
  return source.slice(start, i - 1);
}

/** The first sentence of a doc comment's text. */
function summaryOf(doc: string): string {
  const text = doc
    .split('\n')
    .map((l) => l.replace(/^\s*\/?\*+\/?\s?/, '').trim())
    .filter((l) => l !== '' && !l.startsWith('@'))
    .join(' ')
    .replace(/\{@link\s+([^}]+)\}/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  const end = text.search(/[.:](\s|$)/);
  return (end < 0 ? text : text.slice(0, end)).trim();
}

/** The direct members (two-space indent) of an interface body with their documentation. */
export function interfaceMembers(body: string): ApiMember[] {
  const members: ApiMember[] = [];
  let doc: string[] = [];
  let inDoc = false;
  for (const line of body.split('\n')) {
    if (/^ {2}\/\*\*/.test(line)) {
      doc = [line];
      inDoc = !line.includes('*/');
      continue;
    }
    if (inDoc) {
      doc.push(line);
      if (line.includes('*/')) inDoc = false;
      continue;
    }
    const member = /^ {2}(?:readonly )?(\w+)(\?)?(\(|:)\s*([^;\n]*)/.exec(line);
    if (member === null) continue;
    const text = doc.join('\n');
    const typeName = member[3] === ':' ? /^(\w+)\s*;?$/.exec(member[4] ?? '')?.[1] : undefined;
    members.push({
      name: member[1] as string,
      optional: member[2] === '?',
      experimental: /@experimental/.test(text),
      summary: summaryOf(text),
      ...(typeName === undefined ? {} : { typeName }),
    });
    doc = [];
  }
  return members;
}

/** A measured fact or hook of the source target that an older target starts without. */
export interface LeftOut {
  /** The fact path (`redstone`, `worldgen.designer`) or hook name (`loadPreviewFacts`). */
  path: string;
  kind: 'fact' | 'hook';
  /** Why the tool counts it as measured on the source's version. */
  reason: string;
  /** The plugin API's first sentence about it. */
  summary: string;
  /** A hook's module in the source (`./preview-facts/index`). */
  module?: string;
}

/**
 * The facts of `facts` (the source target's plain facts) that an older target leaves out: every
 * optional member of `TargetFacts`, or of the group interface one of its members names, that the
 * plugin API tags `@experimental` (the facts each measured by a spike on one version, ADR 0137's
 * tags), and every optional member whose facts come from an upstream service (`U` in
 * `FACT_CLASSES`: a build published for one version). Only members the source has are listed;
 * a member under one already left out is not listed again.
 */
export function leftOutFacts(facts: Record<string, Json>, apiSource: string): LeftOut[] {
  const top = interfaceMembers(interfaceBody(apiSource, 'TargetFacts') ?? '');
  const out: LeftOut[] = [];
  const has = (path: string) => factAt(facts, path) !== undefined;
  for (const member of top) {
    if (!has(member.name)) continue;
    const upstream = Object.entries(FACT_CLASSES).some(
      ([path, kind]) =>
        kind === 'U' && (path === member.name || path.startsWith(`${member.name}.`)),
    );
    if (member.optional && (member.experimental || upstream)) {
      out.push({
        path: member.name,
        kind: 'fact',
        reason: member.experimental
          ? 'optional and `@experimental` in the plugin API: measured on the source version'
          : "optional, from an upstream service: a build published for the source's version",
        summary: member.summary,
      });
      continue;
    }
    if (member.typeName === undefined) continue;
    const body = interfaceBody(apiSource, member.typeName);
    if (body === undefined) continue;
    for (const inner of interfaceMembers(body)) {
      const path = `${member.name}.${inner.name}`;
      if (inner.optional && inner.experimental && has(path)) {
        out.push({
          path,
          kind: 'fact',
          reason: 'optional and `@experimental` in the plugin API: measured on the source version',
          summary: inner.summary,
        });
      }
    }
  }
  return out;
}

/** A hook the source target sets: its name, where it is written and the module it loads. */
export interface SourceHook {
  name: string;
  file: 'src/index.ts' | 'src/target.ts';
  module?: string;
}

/** The hooks of a source target: `Object.defineProperty` in `index.ts`, function members in `target.ts`. */
export function sourceHooks(indexText: string, targetText: string): SourceHook[] {
  const hooks: SourceHook[] = [];
  for (const match of indexText.matchAll(
    /Object\.defineProperty\(target, '(\w+)', \{([\s\S]*?)\n\s*\}\);/g,
  )) {
    const module = /import\('(\.[^']+)'\)/.exec(match[2] ?? '')?.[1];
    hooks.push({
      name: match[1] as string,
      file: 'src/index.ts',
      ...(module === undefined ? {} : { module }),
    });
  }
  const lines = targetText.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const member = /^ {2}(\w+)(?:\?)?(?:: (?:async )?\(|\()/.exec(lines[i] as string);
    if (member === null) continue;
    const span = memberSpan(lines, i, 2);
    const module = /import\('(\.[^']+)'\)/.exec(lines.slice(i, span + 1).join('\n'))?.[1];
    hooks.push({
      name: member[1] as string,
      file: 'src/target.ts',
      ...(module === undefined ? {} : { module }),
    });
  }
  return hooks.filter((h) => !STEP_HOOKS.has(h.name));
}

/**
 * Whether a hook's module reads only data the tool vendors again for the new version (the pack
 * history over `vendor/mcmeta/versions.json`): every import a type import or a `vendor/` file.
 */
export function readsOnlyVendored(moduleText: string): boolean {
  if (/\bimport\s*\(/.test(moduleText)) return false;
  for (const statement of moduleText.matchAll(/^(import|export)\b[^;]*?from\s*'([^']+)'/gms)) {
    const text = statement[0];
    if (/^import\s+type\b/.test(text) || /^export\s+type\b/.test(text)) continue;
    if (!/(^|\/)vendor\//.test(statement[2] as string)) return false;
  }
  return true;
}

/** The hooks an older target leaves out: every hook but those reading only vendored data. */
export async function leftOutHooks(
  work: string,
  hooks: readonly SourceHook[],
  summaries: ReadonlyMap<string, string>,
): Promise<LeftOut[]> {
  const out: LeftOut[] = [];
  for (const hook of hooks) {
    if (hook.module !== undefined) {
      const file = await resolveModule(join(work, 'src'), hook.module);
      if (file !== undefined && readsOnlyVendored(await readFile(file, 'utf8'))) continue;
    }
    out.push({
      path: hook.name,
      kind: 'hook',
      reason:
        hook.module === undefined
          ? 'a hook of the source target'
          : `a hook loading \`${hook.module}\`, which reads more than vendored data`,
      summary: summaries.get(hook.name) ?? '',
      ...(hook.module === undefined ? {} : { module: hook.module }),
    });
  }
  return out;
}

/** The plugin API's first sentence of each `Target` member (the hooks' words). */
export function hookSummaries(apiSource: string): Map<string, string> {
  const body = interfaceBody(apiSource, 'Target') ?? '';
  return new Map(interfaceMembers(body).map((m) => [m.name, m.summary]));
}

/** One row of ADR 0158 D9's table: the thing's words, its facts and what happens at first. */
export interface D9Row {
  thing: string;
  facts: string[];
  onOlder: string;
}

/** The rows of ADR 0158 D9's table ("What an older target leaves out"). */
export function d9Rows(adr: string): D9Row[] {
  const start = adr.indexOf('### D9.');
  if (start < 0) return [];
  const end = adr.indexOf('\n### ', start + 1);
  const rows: D9Row[] = [];
  for (const line of adr.slice(start, end < 0 ? undefined : end).split('\n')) {
    if (!line.startsWith('|') || /^\|[\s:|-]+\|?\s*$/.test(line)) continue;
    const cells = line
      .replace(/^\|/, '')
      .replace(/\|\s*$/, '')
      .split('|')
      .map((c) => c.trim());
    const facts = [...(cells[1] ?? '').matchAll(/`([^`]+)`/g)].map((m) => m[1] as string);
    if (facts.length === 0) continue;
    rows.push({ thing: cells[0] ?? '', facts, onOlder: cells[2] ?? '' });
  }
  return rows;
}

/** The words and reserve of a left-out fact or hook, from D9's table or the plugin API. */
export function featureLine(item: LeftOut, rows: readonly D9Row[]): string {
  const row = rows.find((r) => r.facts.includes(item.path));
  const feature =
    row?.thing ?? (item.summary === '' ? '(no words in the plugin API)' : item.summary);
  const reserve =
    row === undefined
      ? 'no reserve named: ADR 0158 D9 has no row for it (add one, or put the fact back verified)'
      : row.onOlder;
  return `${feature}; on this older version: ${reserve}`;
}

/** The last line of a member starting at `start` (indent `indent`), by bracket depth. */
export function memberSpan(lines: readonly string[], start: number, indent: number): number {
  let depth = 0;
  for (let i = start; i < lines.length; i++) {
    const line = lines[i] as string;
    if (i > start && depth <= 0 && new RegExp(`^ {0,${indent - 1}}\\S`).test(line)) return i - 1;
    const code = line
      .replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`/g, "''")
      .replace(/\/\/.*$/, '');
    for (const ch of code) {
      if ('([{'.includes(ch)) depth++;
      else if (')]}'.includes(ch)) depth--;
    }
    if (depth <= 0 && /,\s*$/.test(code)) return i;
  }
  return lines.length - 1;
}

/** The first line of the comments directly above line `start` at the same indent. */
function commentStart(lines: readonly string[], start: number, indent: number): number {
  const pad = ' '.repeat(indent);
  let first = start;
  while (first > 0) {
    const above = lines[first - 1] as string;
    if (above.startsWith(`${pad}//`) || /^\s*(\/\*\*|\*)/.test(above)) first--;
    else break;
  }
  return first;
}

/** Where a member path starts and ends in `lines`; `undefined` when it is not found exactly once. */
export function findMember(
  lines: readonly string[],
  path: string,
): { first: number; start: number; end: number } | undefined {
  const parts = path.split('.');
  let from = 0;
  let to = lines.length - 1;
  let found: { first: number; start: number; end: number } | undefined;
  parts.forEach((name, depth) => {
    if (from < 0) return;
    const indent = 2 * (depth + 1);
    const pattern = new RegExp(`^ {${indent}}(?:'${name}'|${name})\\??(?:,|:|\\()`);
    const hits: number[] = [];
    for (let i = from; i <= to; i++) if (pattern.test(lines[i] as string)) hits.push(i);
    if (hits.length !== 1) {
      from = -1;
      found = undefined;
      return;
    }
    const start = hits[0] as number;
    const end = memberSpan(lines, start, indent);
    found = { first: commentStart(lines, start, indent), start, end };
    from = start + 1;
    to = end;
  });
  return found;
}

/** Removes the member at `path` (with the comments directly above it); `undefined` when not found. */
export function removeMember(text: string, path: string): string | undefined {
  const lines = text.split('\n');
  const at = findMember(lines, path);
  if (at === undefined) return undefined;
  lines.splice(at.first, at.end - at.first + 1);
  return lines.join('\n');
}

/**
 * Removes relative imports none of whose names the rest of the text uses, and the unused names of
 * a package's type import (`import type { Target, TargetChangeSetFile } from '@msm/plugin-api'`
 * once the change set hook that used the second is gone, B1383c), the statement with its last.
 */
export function removeUnused(text: string): string {
  let out = text;
  for (let pass = 0; pass < 3; pass++) {
    const before = out;
    out = out.replace(
      /^import\s+type\s+\{([^}]*)\}\s+from\s+'([^'.][^']*)';\r?\n/gm,
      (statement, clause: string, from: string) => {
        const rest = out.replace(statement, '');
        const parts = clause
          .split(',')
          .map((part) => part.trim())
          .filter((part) => part !== '');
        const kept = parts.filter((part) => {
          const name = /([A-Za-z_$][\w$]*)$/.exec(part)?.[1] ?? part;
          return new RegExp(`(?<![\\w$.])${name}(?![\\w$])`).test(rest);
        });
        if (kept.length === parts.length) return statement;
        if (kept.length === 0) return '';
        return `import type { ${kept.join(', ')} } from '${from}';\n`;
      },
    );
    out = out.replace(
      /^import\s+(?:type\s+)?([^;]*?)\s+from\s+'(\.[^']*)'(?:\s+with\s+\{[^}]*\})?;\r?\n/gm,
      (statement, clause: string) => {
        const names = [...clause.matchAll(/(?:\bas\s+)?\b([A-Za-z_$][\w$]*)\b/g)]
          .map((m) => m[1] as string)
          .filter((n) => n !== 'as' && n !== 'type');
        const rest = out.replace(statement, '');
        const used = names.some((n) => new RegExp(`(?<![\\w$.])${n}(?![\\w$])`).test(rest));
        return used ? statement : '';
      },
    );
    if (out === before) break;
  }
  return out;
}

/** Removes `Object.defineProperty(target, '<name>', …);` blocks and an `if` left empty. */
export function removeHookBlocks(text: string, names: readonly string[]): string {
  const lines = text.split('\n');
  for (const name of names) {
    const start = lines.findIndex((l) =>
      new RegExp(`^\\s*Object\\.defineProperty\\(target, '${name}',`).test(l),
    );
    if (start < 0) continue;
    const indent = /^\s*/.exec(lines[start] as string)?.[0].length ?? 0;
    let end = start;
    while (end < lines.length && !new RegExp(`^ {${indent}}\\}\\);`).test(lines[end] as string)) {
      end++;
    }
    lines.splice(commentStart(lines, start, indent), end - commentStart(lines, start, indent) + 1);
  }
  let out = lines.join('\n');
  out = out.replace(/((?:^\/\/.*\n)*)^if \([^\n]*\) \{\n(?:[ \t]*(?:\/\/.*)?\n)*\}\n/gm, '');
  return out;
}

const SPECIFIERS =
  /(?:\bfrom\s*|\bimport\s*\(\s*|^\s*import\s+|\bexport\s[^;]*?\bfrom\s*)'(\.{1,2}\/[^']+)'/gm;

/** The file a relative specifier names from `dir`: as written, `.ts`, or `/index.ts`. */
export async function resolveModule(dir: string, spec: string): Promise<string | undefined> {
  const base = resolve(dir, spec);
  for (const candidate of [base, `${base}.ts`, join(base, 'index.ts')]) {
    try {
      if ((await stat(candidate)).isFile()) return candidate;
    } catch {
      // Not this one.
    }
  }
  return undefined;
}

/** Every file reachable from `entry` over relative imports and re-exports, inside `within`. */
export async function reachable(entry: string, within: string): Promise<Set<string>> {
  const seen = new Set<string>();
  const queue = [entry];
  while (queue.length > 0) {
    const file = queue.pop() as string;
    if (seen.has(file)) continue;
    seen.add(file);
    if (!file.endsWith('.ts')) continue;
    const text = await readFile(file, 'utf8');
    for (const match of text.matchAll(SPECIFIERS)) {
      const next = await resolveModule(dirname(file), match[1] as string);
      if (next !== undefined && isWithin(next, within)) queue.push(next);
    }
  }
  return seen;
}

function isWithin(path: string, folder: string): boolean {
  const rel = relative(folder, path);
  return rel !== '' && !rel.startsWith('..');
}

async function walk(folder: string): Promise<string[]> {
  const out: string[] = [];
  let entries: import('node:fs').Dirent[];
  try {
    entries = await readdir(folder, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(path)));
    else out.push(path);
  }
  return out;
}

const posix = (path: string): string => path.split(sep).join('/');

/** Bare package names a set of files imports. */
async function packagesImported(files: readonly string[]): Promise<Set<string>> {
  const names = new Set<string>();
  for (const file of files.filter((f) => /\.tsx?$/.test(f))) {
    const text = await readFile(file, 'utf8');
    for (const m of text.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|^\s*import\s+)'([^'.][^']*)'/gm)) {
      const spec = m[1] as string;
      const parts = spec.split('/');
      names.add(spec.startsWith('@') ? parts.slice(0, 2).join('/') : (parts[0] as string));
    }
  }
  return names;
}

/**
 * After the left-out members are gone from `src/target.ts` and `src/index.ts`: deletes the
 * `src/` modules (and whole folders) only they reached, the tests importing a deleted module,
 * a test fixture folder named as a deleted source folder, and the workspace dependencies (with
 * their tsconfig references) nothing imports any more. `reachedBefore` is what `src/index.ts`
 * reached before the edits. Answers the deleted paths, relative to `work`.
 */
export async function pruneLeftOut(
  work: string,
  reachedBefore: Set<string>,
  leftOut: readonly string[] = [],
): Promise<string[]> {
  const src = join(work, 'src');
  const filesBefore = [...(await walk(src)), ...(await walk(join(work, 'test')))];
  const importedBefore = await packagesImported(filesBefore);
  const reachedAfter = await reachable(join(src, 'index.ts'), src);
  const gone = [...reachedBefore].filter((f) => !reachedAfter.has(f));
  const deleted: string[] = [];
  const goneFolders = new Set<string>();
  for (const file of gone) {
    const folder = dirname(file);
    if (folder !== src) {
      const top = join(src, relative(src, folder).split(sep)[0] as string);
      const stillUsed = [...reachedAfter].some((f) => isWithin(f, top));
      if (!stillUsed) {
        goneFolders.add(top);
        continue;
      }
    }
    await rm(file, { force: true });
    deleted.push(posix(relative(work, file)));
  }
  for (const folder of goneFolders) {
    await rm(folder, { recursive: true, force: true });
    deleted.push(`${posix(relative(work, folder))}/`);
  }
  const isGone = (path: string) =>
    gone.includes(path) || [...goneFolders].some((f) => isWithin(path, f));
  for (const file of (await walk(join(work, 'test'))).filter((f) => f.endsWith('.ts'))) {
    const text = await readFile(file, 'utf8');
    let imports = false;
    for (const match of text.matchAll(SPECIFIERS)) {
      const spec = match[1] as string;
      const target = resolve(dirname(file), spec);
      if (isGone(target) || isGone(`${target}.ts`) || isGone(join(target, 'index.ts'))) {
        imports = true;
        break;
      }
    }
    // A test that reads a left-out member through the facts (`target.loadConversionFacts`,
    // `target.worldgen?.designer`) tests what this target does not have.
    const reads = leftOut.some((path) =>
      new RegExp(`\\btarget\\??\\.${path.split('.').join('\\??\\.')}(?![\\w$])`).test(text),
    );
    if (imports || reads) {
      await rm(file, { force: true });
      deleted.push(posix(relative(work, file)));
    }
  }
  for (const folder of goneFolders) {
    const fixtures = join(work, 'test', 'fixtures', relative(src, folder));
    if ((await walk(fixtures)).length > 0) {
      await rm(fixtures, { recursive: true, force: true });
      deleted.push(`${posix(relative(work, fixtures))}/`);
    }
  }
  await removeEmptyFolders(join(work, 'test'), work, deleted);
  const filesAfter = [...(await walk(src)), ...(await walk(join(work, 'test')))];
  const importedAfter = await packagesImported(filesAfter);
  const dropped = [...importedBefore].filter((n) => n.startsWith('@msm/') && !importedAfter.has(n));
  if (dropped.length > 0) {
    const pkgPath = join(work, 'package.json');
    const pkg = JSON.parse(await readFile(pkgPath, 'utf8')) as Record<string, unknown>;
    for (const group of ['dependencies', 'devDependencies']) {
      const deps = pkg[group] as Record<string, string> | undefined;
      for (const name of dropped) if (deps !== undefined) delete deps[name];
    }
    await writeFile(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);
    const tsconfigPath = join(work, 'tsconfig.json');
    try {
      const tsconfig = await readFile(tsconfigPath, 'utf8');
      const folders = dropped.map((n) => n.replace(/^@msm\/(?:target-)?/, ''));
      const next = tsconfig
        .split('\n')
        .filter(
          (line) =>
            !folders.some((f) => new RegExp(`"path":\\s*"[^"]*/${f}"`).test(line)) ||
            !/^\s*\{\s*"path"/.test(line),
        )
        .join('\n')
        .replace(/,(\s*\])/g, '$1');
      await writeFile(tsconfigPath, next);
    } catch {
      // No tsconfig.json: nothing to drop.
    }
    deleted.push(...dropped.map((n) => `package.json: ${n}`));
  }
  return deleted;
}

async function removeEmptyFolders(folder: string, work: string, deleted: string[]): Promise<void> {
  let entries: import('node:fs').Dirent[];
  try {
    entries = await readdir(folder, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const path = join(folder, entry.name);
    await removeEmptyFolders(path, work, deleted);
    if ((await walk(path)).filter((f) => f.endsWith('.ts')).length === 0) {
      await rm(path, { recursive: true, force: true });
      if (!deleted.some((d) => posix(join(work, d)).startsWith(posix(path)))) {
        deleted.push(`${posix(relative(work, path))}/`);
      }
    }
  }
}

/** Whether a member's text holds a value written as a bare name (`id: ID,`), not a literal. */
function namesAConstant(text: string): boolean {
  return text
    .split('\n')
    .some((l) =>
      /:\s*(?!true\b|false\b|null\b)[A-Za-z_$][\w$]*,?\s*$/.test(l.replace(/\/\/.*$/, '')),
    );
}

const literal = (value: Json, indent: number): string => {
  const pad = ' '.repeat(indent);
  if (value === null || typeof value !== 'object') {
    return typeof value === 'string' ? `'${value.replaceAll("'", "\\'")}'` : String(value);
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    return `[\n${value.map((v) => `${pad}  ${literal(v, indent + 2)},`).join('\n')}\n${pad}]`;
  }
  const entries = Object.entries(value);
  if (entries.length === 0) return '{}';
  return `{\n${entries
    .map(
      ([k, v]) =>
        `${pad}  ${/^[A-Za-z_$][\w$]*$/.test(k) ? k : `'${k}'`}: ${literal(v, indent + 2)},`,
    )
    .join('\n')}\n${pad}}`;
};

/**
 * Moves the identity facts out of a `target.ts` into the text of `src/identity.ts` (ADR 0158
 * A2): `target.ts` imports it and spreads it first. Each member's text is moved as written
 * (comments too) when it is a literal; one written through a constant (`id: ID,`) is written
 * from `values`. `support` is added.
 */
export function splitIdentity(
  targetText: string,
  values: Record<string, Json>,
  header: string,
): { target: string; identity: string } {
  const lines = targetText.split('\n');
  const parts: string[] = [];
  for (const name of IDENTITY_FACTS) {
    if (name === 'support') {
      parts.push("  support: 'older',");
      continue;
    }
    const at = findMember(lines, name);
    const value = values[name];
    if (at === undefined) {
      if (value !== undefined) parts.push(`  ${name}: ${literal(value, 2)},`);
      continue;
    }
    const text = lines.slice(at.first, at.end + 1).join('\n');
    if (namesAConstant(lines.slice(at.start, at.end + 1).join('\n')) && value !== undefined) {
      parts.push(`  ${name}: ${literal(value, 2)},`);
    } else parts.push(text);
    lines.splice(at.first, at.end - at.first + 1);
  }
  const open = lines.findIndex((l) => /^export const target: Target = \{/.test(l));
  if (open >= 0) lines.splice(open + 1, 0, '  ...identity,');
  let target = lines.join('\n');
  // In the order Biome sorts imports: before the first relative import that sorts after it.
  const imports = [...target.matchAll(/^import[^;]*?from '([^']+)'[^;]*;\r?\n/gm)];
  const importLine = "import { identity } from './identity';\n";
  const after = imports.find(
    (m) => (m[1] as string).startsWith('.') && (m[1] as string) > './identity',
  );
  const last = imports.at(-1);
  const at =
    after !== undefined
      ? (after.index as number)
      : last !== undefined
        ? (last.index as number) + last[0].length
        : 0;
  target = target.slice(0, at) + importLine + target.slice(at);
  target = removeUnused(target).replace(
    /^const ([A-Z][A-Z0-9_]*) = [^;\n]*;\r?\n/gm,
    (line, name: string) =>
      new RegExp(`(?<![\\w$])${name}(?![\\w$])`).test(target.replace(line, '')) ? line : '',
  );
  const identity = [
    header,
    "import type { TargetFacts } from '@msm/plugin-api';",
    '',
    '/** The identity facts, plain data: `./target.ts` spreads them first. */',
    'export const identity: Pick<',
    '  TargetFacts,',
    "  'id' | 'mcVersion' | 'channel' | 'dataVersion' | 'java' | 'packFormats' | 'folders'",
    "> & { readonly support: 'older' } = {",
    ...parts,
    '};',
    '',
  ].join('\n');
  return { target, identity };
}
