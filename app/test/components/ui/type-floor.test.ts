/**
 * The type floor and the class rules of the visual system (ADR 0143 D3, D4, D12; B1052): no class
 * string in the renderer sets text under 12 px (`text-[Npx]` under 12, `text-[Nrem]` under 0.857 of
 * the 14-pixel root), takes the focus outline away without a `focus-visible:` ring of its own,
 * writes a label in capitals (`uppercase`) or tints a note with `bg-accent/10` (notes use
 * `bg-note`). Class strings are the string literals of every `.ts` and `.tsx` file under
 * `app/src/renderer/src/`, a string built with `+` or a template read as one.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const RENDERER = join(import.meta.dirname, '..', '..', '..', 'src', 'renderer', 'src');

type Rule = 'small text' | 'bare outline' | 'uppercase' | 'accent note';

/**
 * The one allow-list: paths (under `app/src/renderer/src/`, a folder ends with `/`) where a rule
 * does not apply, each with its reason. Canvas drawing code sets its sizes in `ctx.font`, not in
 * class strings, so it needs no entry.
 */
const ALLOWED: readonly { path: string; rules: readonly Rule[]; reason: string }[] = [
  {
    path: 'tryit/hud/',
    rules: ['small text'],
    reason: "Try it's HUD is drawn at Minecraft's own GUI scale (ADR 0143 D3).",
  },
  {
    path: 'liveviews/data/dialog/DialogScreen.tsx',
    rules: ['small text'],
    reason:
      "A dialog drawn as the game's screen in GUI pixels, scaled up as a whole (`useFitScale`), " +
      "like Try it's HUD.",
  },
];

/** The utility of a class token: what follows its last variant prefix (`hover:`, `md:`). */
function utility(token: string): string {
  let depth = 0;
  let cut = 0;
  for (let i = 0; i < token.length; i += 1) {
    const char = token[i];
    if (char === '[') depth += 1;
    else if (char === ']') depth -= 1;
    else if (char === ':' && depth === 0) cut = i + 1;
  }
  return token.slice(cut).replace(/^!/, '');
}

/** The rules one class string breaks. */
export function classRules(text: string): Rule[] {
  const tokens = text.split(/\s+/).filter((token) => token !== '');
  const broken = new Set<Rule>();
  let bareOutline = false;
  let focusRing = false;
  for (const token of tokens) {
    const name = utility(token);
    const size = /^text-\[(\d*\.?\d+)(px|rem)\]$/.exec(name);
    if (size !== null) {
      const value = Number(size[1]);
      if ((size[2] === 'px' && value < 12) || (size[2] === 'rem' && value < 0.857)) {
        broken.add('small text');
      }
    }
    if (name === 'outline-none' || name === 'outline-hidden') bareOutline = true;
    if (
      token.startsWith('focus-visible:') &&
      name !== 'outline-none' &&
      name !== 'outline-hidden'
    ) {
      focusRing = true;
    }
    if (name === 'uppercase') broken.add('uppercase');
    if (name === 'bg-accent/10') broken.add('accent note');
  }
  if (bareOutline && !focusRing) broken.add('bare outline');
  return [...broken];
}

/** The class strings of a source file: string literals, joined where `+` or a template builds one. */
export function classStrings(source: string, fileName = 'file.tsx'): string[] {
  const file = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true);
  const joins = (node: ts.Node): boolean =>
    (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) ||
    ts.isTemplateExpression(node) ||
    ts.isTemplateSpan(node) ||
    ts.isParenthesizedExpression(node) ||
    ts.isConditionalExpression(node);
  const tops = new Set<ts.Node>();
  const visit = (node: ts.Node): void => {
    if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateExpression(node)
    ) {
      let top: ts.Node = node;
      while (top.parent !== undefined && joins(top.parent)) top = top.parent;
      tops.add(top);
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return [...tops].map((top) => {
    const parts: string[] = [];
    const collect = (node: ts.Node): void => {
      if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
        parts.push(node.text);
      } else if (ts.isTemplateExpression(node)) {
        parts.push(node.head.text);
        for (const span of node.templateSpans) {
          collect(span.expression);
          parts.push(span.literal.text);
        }
        return;
      }
      ts.forEachChild(node, collect);
    };
    collect(top);
    return parts.join(' ');
  });
}

/**
 * Whether a source file can hold a class string that breaks a rule: every broken token is one of
 * `text-[…]`, `outline-none`, `outline-hidden`, `uppercase` or `bg-accent/10` inside one string
 * literal (the joins of {@link classStrings} put a space between parts, so a token never spans
 * two), and so stands in the source as written, unless a printable character of it is escaped
 * (`\u0075`, `\x75`), which sends the file to the parser too. Parsing all of the renderer's
 * 1,300 files took 3.1 s alone and past the 15 s test timeout on a loaded machine (2026-12-11);
 * the files this lets through are the few dozen that can break a rule, each parsed in full.
 */
export function mayBreakRules(source: string): boolean {
  return /text-\[|outline-none|outline-hidden|uppercase|bg-accent\/10|\\(?:u\{?0*|x)[2-7][0-9a-fA-F]/.test(
    source,
  );
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return walk(path);
    return /\.tsx?$/.test(name) && !name.endsWith('.d.ts') ? [path] : [];
  });
}

describe('the type floor and the class rules (ADR 0143 D3, D4, D12; B1052)', () => {
  it('finds every rule in a class string, and lets a ring of its own through', () => {
    expect(classRules('rounded px-1 text-[10px] text-muted')).toEqual(['small text']);
    expect(classRules('text-[0.7rem]')).toEqual(['small text']);
    expect(classRules('text-[12px] text-[0.857rem] text-xs')).toEqual([]);
    expect(classRules('flex outline-none')).toEqual(['bare outline']);
    expect(classRules('focus:outline-hidden')).toEqual(['bare outline']);
    expect(classRules('focus-visible:outline-none')).toEqual(['bare outline']);
    expect(classRules('outline-none focus-visible:ring-2 focus-visible:ring-accent')).toEqual([]);
    expect(classRules('font-semibold uppercase tracking-wide')).toEqual(['uppercase']);
    expect(classRules('rounded border bg-accent/10')).toEqual(['accent note']);
    expect(classRules('rounded border bg-note')).toEqual([]);
  });

  it('reads class strings built with + and templates as one', () => {
    const source = [
      "const a = 'flex outline-none ' + 'focus-visible:ring-2';",
      `const b = (on: boolean) => \`rounded \${on ? 'outline-none' : ''} text-sm\`;`,
      'const c = <span className="text-[9px]" />;',
    ].join('\n');
    const strings = classStrings(source);
    expect(strings.map(classRules)).toEqual([[], ['bare outline'], ['small text']]);
  });

  it('sends every file that can break a rule to the parser, escaped characters included', () => {
    for (const source of [
      "const a = 'rounded text-[10px]';",
      "const a = 'flex outline-none';",
      "const a = 'focus:outline-hidden';",
      'const a = <b className="font-semibold uppercase" />;',
      "const a = 'rounded border bg-accent/10';",
      "const a = 'font-semibold \\u0075ppercase';",
      "const a = 'font-semibold \\u{75}ppercase';",
      "const a = 'font-semibold \\x75ppercase';",
    ]) {
      expect(mayBreakRules(source), source).toBe(true);
    }
    expect(mayBreakRules("const a = 'rounded border bg-note text-sm';\nconst b = '\\u0000';")).toBe(
      false,
    );
    // The escaped case breaks its rule once parsed.
    expect(classStrings("const a = 'font-semibold \\u0075ppercase';").map(classRules)).toEqual([
      ['uppercase'],
    ]);
  });

  it('holds every class string of the renderer to the rules', () => {
    const problems: string[] = [];
    const files = walk(RENDERER);
    expect(files.length).toBeGreaterThan(500);
    for (const path of files) {
      const where = relative(RENDERER, path).split(sep).join('/');
      const source = readFileSync(path, 'utf8');
      if (!mayBreakRules(source)) continue;
      for (const text of classStrings(source, path)) {
        for (const rule of classRules(text)) {
          const allowed = ALLOWED.some(
            (entry) =>
              entry.rules.includes(rule) &&
              (entry.path.endsWith('/') ? where.startsWith(entry.path) : where === entry.path),
          );
          if (!allowed)
            problems.push(`${where}: ${rule}: ${text.replace(/\s+/g, ' ').slice(0, 120)}`);
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it('gives every allow-list entry its reason', () => {
    for (const entry of ALLOWED) expect(entry.reason.length).toBeGreaterThan(20);
  });
});
