/**
 * B1096 throwaway: every Script API global, member and event the Rules compiler's generated
 * scripts name, read from the rules plugin's golden scripts (one sample per catalogue entry,
 * `packages/plugins/rules/test/fixtures/goldens/*.ts`) by the TypeScript checker against
 * `msm-runtime.d.ts`. A first cut of the Rules profile for PR7; B1097's generator test is the
 * real profile.
 *
 * node docs/reference/spikes/b1096/spike-src/profile/collect.ts <repo root> <out.json>
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import ts from 'typescript';

const root = process.argv[2] ?? '.';
const out = process.argv[3] ?? 'member-usage.json';
const require = createRequire(join(root, 'package.json'));
const LIB_DIR = dirname(require.resolve('typescript/lib/lib.es5.d.ts'));
const LIBS = ['lib.es5.d.ts', 'lib.es2015.core.d.ts', 'lib.es2015.collection.d.ts',
  'lib.es2015.iterable.d.ts', 'lib.es2015.symbol.d.ts', 'lib.es2015.symbol.wellknown.d.ts',
  'lib.es2016.array.include.d.ts', 'lib.es2017.object.d.ts', 'lib.es2017.string.d.ts',
  'lib.decorators.d.ts', 'lib.decorators.legacy.d.ts', 'lib.es2015.generator.d.ts',
  'lib.es2015.promise.d.ts', 'lib.es2015.proxy.d.ts', 'lib.es2015.reflect.d.ts',
  'lib.es2018.regexp.d.ts'];
const TYPINGS = '/types/msm-runtime.d.ts';
const goldens = process.argv[4] ?? join(root, 'packages/plugins/rules/test/fixtures/goldens');
const scripts = readdirSync(goldens).filter((f) => f.endsWith('.ts')).sort();

const files = new Map<string, string>();
for (const l of LIBS) files.set(`/lib/${l}`, readFileSync(join(LIB_DIR, l), 'utf8'));
files.set(TYPINGS, readFileSync(join(root, 'packages/plugins/scripting/api/msm-runtime.d.ts'), 'utf8'));
for (const s of scripts) files.set(`/scripts/${s}`, readFileSync(join(goldens, s), 'utf8'));

const options: ts.CompilerOptions = { target: ts.ScriptTarget.ES2018, module: ts.ModuleKind.CommonJS,
  strict: true, noLib: true, noEmit: true, types: [], skipLibCheck: true };
const host: ts.CompilerHost = {
  getSourceFile: (n, v) => (files.has(n) ? ts.createSourceFile(n, files.get(n) ?? '', v, true) : undefined),
  getDefaultLibFileName: () => '/lib/lib.es5.d.ts', writeFile: () => {}, getCurrentDirectory: () => '/',
  getDirectories: () => [], fileExists: (n) => files.has(n), readFile: (n) => files.get(n),
  getCanonicalFileName: (n) => n, useCaseSensitiveFileNames: () => true, getNewLine: () => '\n',
};
const program = ts.createProgram([...files.keys()], options, host);
const checker = program.getTypeChecker();
if (process.env.DIAG) for (const d of ts.getPreEmitDiagnostics(program).slice(0, 8)) console.log(d.file?.fileName, ts.flattenDiagnosticMessageText(d.messageText, " "));

const members = new Map<string, Set<string>>();
const events = new Map<string, Set<string>>();
const add = (map: Map<string, Set<string>>, key: string, file: string): void => {
  const set = map.get(key) ?? new Set<string>();
  set.add(file.replace(/\.ts$/, ''));
  map.set(key, set);
};

for (const s of scripts) {
  const sf = program.getSourceFile(`/scripts/${s}`);
  if (sf === undefined) continue;
  const visit = (node: ts.Node): void => {
    if (ts.isPropertyAccessExpression(node)) {
      const sym = checker.getSymbolAtLocation(node.name);
      const decl = sym?.declarations?.[0];
      if (decl !== undefined && decl.getSourceFile().fileName === TYPINGS) {
        const parent = decl.parent;
        const owner = ts.isInterfaceDeclaration(parent) ? parent.name.text : '?';
        add(members, `${owner}.${node.name.text}`, s);
      }
      if (node.name.text === 'on' && ts.isCallExpression(node.parent)) {
        const arg = node.parent.arguments[0];
        if (arg !== undefined && ts.isStringLiteral(arg)) add(events, arg.text, s);
      }
    }
    if (ts.isIdentifier(node) && node.text === 'msm' && !ts.isPropertyAccessExpression(node.parent)) {
      // the import binding itself
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
}

const sorted = (map: Map<string, Set<string>>) =>
  Object.fromEntries([...map.entries()].sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => [k, { samples: v.size, first: [...v].sort()[0] }]));
writeFileSync(out, `${JSON.stringify({ scripts: scripts.length, events: sorted(events), members: sorted(members) }, null, 2)}\n`);
console.log(`${scripts.length} scripts, ${events.size} events, ${members.size} members`);
