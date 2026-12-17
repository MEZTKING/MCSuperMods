import { isDeepStrictEqual } from 'node:util';
import { deflateRawSync } from 'node:zlib';

/**
 * Build-time packing of the renderer's large data modules (B1451, the renderer trim of ADR 0161's
 * plan). Each module listed in {@link PACKED_DATA_MODULES} holds data only: a JSON file, a text
 * file imported with `?raw`, or a generated TypeScript module of string constants. The build
 * replaces it with a module of the same exports that holds the data deflated and in base64, and
 * unpacks it synchronously when the module is evaluated (`src/renderer/src/packed-data.ts`, over
 * fflate, which the first paint already loads). Nothing a user sees changes: the exports have the
 * same values, and a module that was lazy stays lazy. Used by `electron.vite.config.ts`; pure
 * functions, tested in `test/packed-data.test.ts`.
 *
 * The bytes beside each line (or pair) are the renderer's output and its first paint with it alone
 * packed against none packed, measured from an empty `app/out` on 2026-12-17 (the DEVLOG's
 * B1451 entry); all five together: renderer -1,123,608, first paint -610,819. B1491 (ADR 0163
 * D3) added the library's search questions and keywords, and Monaco's TypeScript lib texts in
 * the `ts.worker` build ({@link packedLibFileMapSource}); its DEVLOG entry has their bytes and the
 * window's start timed with the packing on and off (`MSM_PACK=off`, a measurement-only build).
 *
 * @packageDocumentation
 */

/** How a packed module's source is read at build time. */
export type PackedDataForm = 'json' | 'raw' | 'module';

/** A module the renderer build packs. */
export interface PackedDataModule {
  /** Matches the module's resolved file path (without a query). */
  readonly test: RegExp;
  /** `json`: a JSON file, default export; `raw`: a `?raw` text import; `module`: a TS module. */
  readonly form: PackedDataForm;
}

export const PACKED_DATA_MODULES: readonly PackedDataModule[] = Object.freeze([
  // The MSM kinds' mcdoc symbols (`@msm/schemas` `msm/symbols.ts`), in the first paint
  // (-462,404 bytes of renderer, -462,802 of first paint).
  { test: /[\\/]packages[\\/]schemas[\\/]mcdoc[\\/]msm[\\/]symbols\.json$/, form: 'json' },
  // The Script API's description (`@msm/plugin-scripting` `api/index.ts`), in the first paint;
  // with the next line -146,511 bytes of renderer, -148,174 of first paint.
  {
    test: /[\\/]packages[\\/]plugins[\\/]scripting[\\/]api[\\/]script-api-v1\.json$/,
    form: 'json',
  },
  // 26.4's change set from 26.3 (`changes/index.ts`, `curated.ts`), in the first paint.
  {
    test: /[\\/]packages[\\/]targets[\\/]mc-26\.4[\\/]src[\\/]changes[\\/]generated(?:\.vanilla-files)?\.json$/,
    form: 'json',
  },
  // The runtime's Java sources the Java project generator copies (lazy, with the generator);
  // with the next line -514,578 bytes of renderer, +163 of first paint (the unpacking).
  {
    test: /[\\/]packages[\\/]targets[\\/]java-project[\\/]src[\\/]runtime(?:-client)?-sources\.generated\.ts$/,
    form: 'module',
  },
  // What's new's changelog (`whats-new.ts`, its own lazy chunk).
  { test: /[\\/]CHANGELOG\.md$/, form: 'raw' },
  // The library's search questions (`@msm/plugin-library` `search/questions.ts`, B1491), lazy
  // with the library's search data.
  {
    test: /[\\/]packages[\\/]plugins[\\/]library[\\/]src[\\/]search[\\/]questions\.json$/,
    form: 'json',
  },
  // The library's search keywords (`search/keywords.ts`, B1491), in the first paint (the Redstone
  // showroom's words are read there).
  {
    test: /[\\/]packages[\\/]plugins[\\/]library[\\/]src[\\/]search[\\/]keywords\.json$/,
    form: 'json',
  },
]);

/** The prefix of a packed module's id in the renderer build. */
export const PACKED_ID_PREFIX = '\0msm-packed:';

/** The packed module `path` (a file path, `?raw` for a raw import) matches, or `undefined`. */
export function packedDataModule(
  path: string,
  query: string,
  modules: readonly PackedDataModule[] = PACKED_DATA_MODULES,
): PackedDataModule | undefined {
  const found = modules.find((entry) => entry.test.test(path));
  if (found === undefined) return undefined;
  if (found.form === 'raw') return query === 'raw' ? found : undefined;
  return query === '' ? found : undefined;
}

/** `text` deflated (raw deflate, level 9) and written in base64. */
export function packText(text: string): string {
  return deflateRawSync(Buffer.from(text, 'utf8'), { level: 9 }).toString('base64');
}

const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/**
 * The source of a packed module: `exports` (the module's exports by name, `default` included,
 * every value JSON) packed as one JSON text, unpacked by `unpackJson` imported from `unpackPath`
 * when the module is evaluated, and exported again under the same names.
 *
 * @throws When an export's name is not an identifier, or a value does not survive JSON.
 */
export function packedModuleSource(
  exports: Readonly<Record<string, unknown>>,
  unpackPath: string,
): string {
  const names = Object.keys(exports).sort();
  for (const name of names) {
    if (!IDENTIFIER.test(name)) throw new Error(`A packed module cannot export ${name}`);
  }
  const text = JSON.stringify(exports);
  const back = JSON.parse(text) as Record<string, unknown>;
  for (const name of names) {
    if (!isDeepStrictEqual(back[name], exports[name])) {
      throw new Error(`A packed module's export ${name} is not JSON`);
    }
  }
  const lines = [
    `import { unpackJson } from ${JSON.stringify(unpackPath)};`,
    `const packed = unpackJson(${JSON.stringify(packText(text))});`,
  ];
  for (const name of names) {
    lines.push(
      name === 'default'
        ? 'export default packed.default;'
        : `export const ${name} = packed.${name};`,
    );
  }
  return `${lines.join('\n')}\n`;
}

/**
 * A cheap first test on an import's specifier before it is resolved: only specifiers that end
 * like a packed module's file are resolved again by the plugin.
 */
export const PACKED_SOURCE_HINT =
  /(?:symbols|script-api-v1|generated|generated\.vanilla-files|questions|keywords)\.json$|sources\.generated(?:\.ts)?$|CHANGELOG\.md\?raw$/;

/** The statement that ends Monaco's `typescript/lib/lib.js`. */
const LIB_FILE_MAP_EXPORT = 'export { libFileMap };';

/**
 * The source of Monaco's TypeScript lib files module (`typescript/lib/lib.js`, after
 * `dropTypeScriptLibs` in `monaco-trims.ts`) with its lib texts packed (B1491, ADR 0163 D3): the
 * same `libFileMap` export, unpacked by `unpackJson` imported from `unpackPath` when the
 * `ts.worker` evaluates the module. `code` is evaluated here at build time; it holds only
 * `libFileMap["<name>"] = '<text>';` statements.
 *
 * @throws When `code` does not end with the module's export, or a lib is not a string.
 */
export function packedLibFileMapSource(code: string, unpackPath: string): string {
  const body = code.trimEnd();
  if (!body.endsWith(LIB_FILE_MAP_EXPORT)) {
    throw new Error(`Monaco's TypeScript libs no longer end with ${LIB_FILE_MAP_EXPORT}`);
  }
  const read = new Function(
    `${body.slice(0, -LIB_FILE_MAP_EXPORT.length)}\nreturn libFileMap;`,
  ) as () => unknown;
  const libFileMap = read();
  if (typeof libFileMap !== 'object' || libFileMap === null) {
    throw new Error("Monaco's TypeScript libs hold no libFileMap");
  }
  for (const [name, text] of Object.entries(libFileMap)) {
    if (typeof text !== 'string') throw new Error(`Monaco's TypeScript lib ${name} is not text`);
  }
  return packedModuleSource({ libFileMap }, unpackPath);
}
