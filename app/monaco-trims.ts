/**
 * Build-time trims of Monaco modules the renderer bundles but MSM never uses (B867). Each trim
 * removes exact statements from one Monaco module and throws when a statement is missing, so a
 * Monaco upgrade that moves them fails the build instead of quietly shipping the bytes again.
 * Used by `electron.vite.config.ts`; pure string functions, tested in
 * `test/monaco-trims.test.ts`.
 *
 * @packageDocumentation
 */

/** Monaco's TypeScript lib files, one `libFileMap["…"] = …;` statement per lib. */
export const MONACO_TS_LIB_MODULE =
  /[\\/]monaco-editor[\\/]esm[\\/]vs[\\/]languages[\\/]features[\\/]typescript[\\/]lib[\\/]lib\.js$/;

/**
 * The host libs of browsers and Windows Script Host. Scripts run in Rhino, which has neither
 * (ADR 0032 D5: the curated `lib` set, no DOM), and `scriptCompilerOptions` never names them,
 * so the TypeScript worker never reads them. `lib.dom.d.ts` and `lib.webworker.d.ts` alone are
 * about 2.5 MB of the worker.
 */
export const HOST_TS_LIBS: readonly string[] = Object.freeze([
  'lib.dom.asynciterable.d.ts',
  'lib.dom.d.ts',
  'lib.dom.iterable.d.ts',
  'lib.scripthost.d.ts',
  'lib.webworker.asynciterable.d.ts',
  'lib.webworker.d.ts',
  'lib.webworker.importscripts.d.ts',
  'lib.webworker.iterable.d.ts',
]);

/**
 * Removes the `libFileMap["<name>"] = …;` statement of each of `libs` from the text of
 * Monaco's `typescript/lib/lib.js`. A statement runs from its `libFileMap[` at the start of a
 * line to the next statement at the start of a line (template literals in it span lines).
 *
 * @throws When a lib in `libs` has no statement.
 */
export function dropTypeScriptLibs(code: string, libs: readonly string[] = HOST_TS_LIBS): string {
  let result = code;
  for (const lib of libs) {
    const start = result.indexOf(`\nlibFileMap[${JSON.stringify(lib)}] = `);
    if (start === -1) throw new Error(`Monaco's TypeScript libs no longer hold ${lib}`);
    const next = /\n(?:libFileMap\[|export )/g;
    next.lastIndex = start + 1;
    const end = next.exec(result);
    if (end === null) throw new Error(`Monaco's TypeScript lib ${lib} has no end`);
    result = result.slice(0, start) + result.slice(end.index);
  }
  return result;
}

/**
 * Monaco's `internal/common/workers.js`, which `json/workerManager.js` and
 * `typescript/workerManager.js` import for `createWebWorker`. It also imports nearly every
 * editor contribution (much as `editor.all` does), so they load with the first JSON or
 * TypeScript editor whatever `monaco-setup.ts` picks.
 */
export const MONACO_WORKERS_MODULE =
  /[\\/]monaco-editor[\\/]esm[\\/]vs[\\/]internal[\\/]common[\\/]workers\.js$/;

/**
 * Contributions `workers.js` imports that do nothing in MSM. Inline completions (ghost text)
 * show only what an inline completions provider gives: MSM registers none, Monaco's JSON and
 * TypeScript languages register none, and the suggest widget's provider
 * (`suggestInlineCompletions`) answers only when `quickSuggestions` is `inline`, which no MSM
 * editor sets. About 240 kB of the renderer.
 */
export const UNUSED_WORKERS_IMPORTS: readonly string[] = Object.freeze([
  '../../editor/contrib/inlineCompletions/browser/inlineCompletions.contribution.js',
]);

/**
 * Removes the side-effect `import '<path>';` line of each of `paths` from the text of Monaco's
 * `internal/common/workers.js`.
 *
 * @throws When a path in `paths` has no such import line.
 */
export function dropWorkersImports(
  code: string,
  paths: readonly string[] = UNUSED_WORKERS_IMPORTS,
): string {
  let result = code;
  for (const path of paths) {
    const line = `import '${path}';\n`;
    const at = result.indexOf(line);
    if (at === -1) throw new Error(`Monaco's workers.js no longer imports ${path}`);
    result = result.slice(0, at) + result.slice(at + line.length);
  }
  return result;
}
