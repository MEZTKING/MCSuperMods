import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'electron-vite';
import { minify, type Plugin } from 'vite';
import {
  dropTypeScriptLibs,
  dropWorkersImports,
  MONACO_TS_LIB_MODULE,
  MONACO_WORKERS_MODULE,
} from './monaco-trims';
import {
  PACKED_DATA_MODULES,
  PACKED_ID_PREFIX,
  PACKED_SOURCE_HINT,
  type PackedDataForm,
  packedDataModule,
  packedLibFileMapSource,
  packedModuleSource,
} from './packed-data';
import { sharedVendoredFolder, vendoredAsset } from './vendored-assets';

/**
 * `MSM_PACK`, for measuring only (B1491, ADR 0163 D3; never set for a release): `off` builds the
 * renderer and its workers with no data packed (no `packLargeData`, no packed TypeScript libs), so
 * the window's start can be timed against the packed build; `timing` packs as usual and keeps the
 * `msm:unpack` performance measures around each unpacking (`src/renderer/src/packed-data.ts`),
 * which every other build leaves out. Unset (or anything else) is the normal build.
 */
const PACK_MODE =
  process.env.MSM_PACK === 'off' || process.env.MSM_PACK === 'timing' ? process.env.MSM_PACK : 'on';
if (PACK_MODE !== 'on') {
  console.warn(`MSM_PACK=${PACK_MODE}: a measurement build, never a release (B1491).`);
}

// The renderer CSP keeps style-src 'unsafe-inline' in production: Monaco and Radix inject
// runtime <style> elements without nonce support. Scripts stay 'self' only (DEVLOG 2026-11-04).

/**
 * Emits each built-in target's vendored data into `out/main/vendor/<package folder>/` and
 * rewrites its `new URL('../vendor/…', import.meta.url)` to point there (plan D10). Vite does
 * not emit `new URL` assets in SSR builds, so without this the bundled main process would look
 * for the files next to `out/`.
 *
 * Every `.json` file is compacted (`JSON.stringify(JSON.parse(text))`, key order kept; ADR 0079
 * D1) and stored gzipped as `<file>.json.gz` (ADR 0123), and the URL names the `.gz` file;
 * `platform/targets.ts` decodes it. The sources under `packages/targets/<target>/vendor/` stay
 * pretty-printed for reviewable sync diffs. A file that does not parse fails the build. Other
 * files are copied byte for byte. A `LICENSE` beside a vendored file (vanilla-mcdoc's) is
 * copied with it, so the packaged app carries the upstream licence next to the data.
 *
 * A file several targets vendor with the same bytes is written once (ADR 0158 A3: mc-1.21.11
 * pins mc-26.4's vanilla-mcdoc): each target's URL names the one file, under the first of those
 * targets' folders in sorted order (`sharedVendoredFolder`), and main's `readVendored` reads it
 * through that URL for every one of them.
 */
function bundleVendoredData(): Plugin {
  const emitted = new Set<string>();
  return {
    name: 'msm:bundle-vendored-data',
    apply: 'build',
    transform(code, id) {
      const match = /[\\/]packages[\\/]targets[\\/]([^\\/]+)[\\/]src[\\/]vendored\.ts$/.exec(id);
      if (match === null) return null;
      const folder = match[1] as string;
      const targetsDir = join(dirname(id), '..', '..');
      return code.replace(
        /new URL\((['"])\.\.\/vendor\/([^'"]+)\1, import\.meta\.url\)/g,
        (_whole, _quote, file: string) => {
          const owner = sharedVendoredFolder(targetsDir, folder, file);
          const path = join(targetsDir, owner, 'vendor', ...file.split('/'));
          const asset = vendoredAsset(path, file);
          const fileName = `vendor/${owner}/${asset.file}`;
          if (!emitted.has(fileName)) {
            emitted.add(fileName);
            this.emitFile({ type: 'asset', fileName, source: asset.source });
          }
          const licence = join(dirname(path), 'LICENSE');
          const licenceName = `${fileName.slice(0, fileName.lastIndexOf('/'))}/LICENSE`;
          if (!emitted.has(licenceName) && existsSync(licence)) {
            emitted.add(licenceName);
            this.emitFile({ type: 'asset', fileName: licenceName, source: readFileSync(licence) });
          }
          return `new URL(${JSON.stringify(`./${fileName}`)}, import.meta.url)`;
        },
      );
    },
  };
}

/**
 * Renderer-only: neutralises the `new URL('../vendor/…', import.meta.url)` expressions in each
 * target's `vendored.ts`. The renderer imports `@msm/targets` for the target facts but reads the
 * vendored data through main (`platform.targets.readVendored`, plan D10), so without this Vite
 * would copy several megabytes of JSON into `out/renderer/assets` that nothing loads. The URLs
 * become inert `msm-vendored:` URLs that are never fetched.
 */
function dropVendoredDataFromRenderer(): Plugin {
  return {
    name: 'msm:drop-vendored-data-from-renderer',
    enforce: 'pre',
    transform(code, id) {
      const match = /[\\/]packages[\\/]targets[\\/]([^\\/]+)[\\/]src[\\/]vendored\.ts$/.exec(id);
      if (match === null) return null;
      const folder = match[1] as string;
      return code.replace(
        /new URL\((['"])\.\.\/vendor\/([^'"]+)\1, import\.meta\.url\)/g,
        (_whole, _quote, file: string) =>
          `new URL(${JSON.stringify(`msm-vendored:${folder}/${file}`)})`,
      );
    },
  };
}

/**
 * Renderer-only: packs the large data modules `packed-data.ts` lists (B1451, the renderer trim
 * of ADR 0161's plan). An import that resolves to one of them is pointed at a module of the same
 * exports whose data is deflated and in base64 and is unpacked when the module is evaluated
 * (`src/renderer/src/packed-data.ts`); lazy modules stay lazy, and nothing a user sees changes.
 * A listed module the build never meets fails it, so a renamed or moved file is noticed.
 */
function packLargeData(): Plugin {
  let unpackPath = '';
  const packed = new Set<(typeof PACKED_DATA_MODULES)[number]>();
  return {
    name: 'msm:pack-large-data',
    apply: 'build',
    enforce: 'pre',
    configResolved(config) {
      unpackPath = join(config.root, 'src', 'packed-data.ts');
    },
    async resolveId(source, importer, options) {
      if (!PACKED_SOURCE_HINT.test(source)) return null;
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
      if (resolved === null || resolved.external) return null;
      const at = resolved.id.indexOf('?');
      const path = at === -1 ? resolved.id : resolved.id.slice(0, at);
      const entry = packedDataModule(path, at === -1 ? '' : resolved.id.slice(at + 1));
      if (entry === undefined) return null;
      packed.add(entry);
      return `${PACKED_ID_PREFIX}${entry.form}:${path}.js`;
    },
    async load(id) {
      if (!id.startsWith(PACKED_ID_PREFIX)) return null;
      const rest = id.slice(PACKED_ID_PREFIX.length, -'.js'.length);
      const colon = rest.indexOf(':');
      const form = rest.slice(0, colon) as PackedDataForm;
      const path = rest.slice(colon + 1);
      let exports: Record<string, unknown>;
      if (form === 'module') {
        exports = { ...((await import(pathToFileURL(path).href)) as Record<string, unknown>) };
      } else {
        const text = readFileSync(path, 'utf8');
        exports = { default: form === 'json' ? JSON.parse(text) : text };
      }
      return packedModuleSource(exports, unpackPath);
    },
    buildEnd(error) {
      if (error !== undefined) return;
      const missing = PACKED_DATA_MODULES.filter((entry) => !packed.has(entry));
      if (missing.length > 0) {
        throw new Error(
          `The renderer build no longer imports the packed data modules ${missing.map((entry) => entry.test.source).join(', ')}`,
        );
      }
    },
  };
}

/**
 * Lazy main chunks that are minified: `scripting-engine-*.js` (ADR 0031 D2) bundles `typescript`
 * (about 8 MB as written, about 3.5 MB minified), and `ai-client-*.js` (ADR 0041 D2) bundles the
 * Claude SDK. Unminified they would push `app.asar` over its budget. `copy-building-worker-*.js`
 * (B1123), `convert-world-process-*.js` (B1145, Convert a world's jobs process, which bundles
 * the world readers with their own copies of pako and fflate) and `bring-in-process-*.js` (B1240,
 * Bring in a pack or mod's reader) are separate bundles. `publish-*.js` (B1263) is Publish to
 * Modrinth's service with the write half of `@msm/interop`'s Modrinth client, loaded on first
 * use (`platform/publish-lazy.ts`). `history-*.js` (B1276) is project history's service with core's
 * history and `@msm/interop`'s Git reader, loaded on first use (`platform/project-history.ts`).
 * `bedrock-export-*.js` (B1311) is Export for Bedrock's service with the add-on assembler and its
 * command translator (`@msm/exporters/bedrock-addon`), loaded on first use
 * (`platform/bedrock-export-lazy.ts`). `bedrock-dev-*.js` (B1434) is Test in Bedrock's service
 * with `@msm/interop`'s development pack and world list writers, loaded on first use
 * (`platform/bedrock-dev-lazy.ts`).
 *
 * B1401 (ADR 0158 F3) added four lazy chunks, each kept for saving at least 20 KB of `app.asar`
 * (measured from an empty `app/out`, the chunk's bytes before and after):
 * - `mcfunction-*.js`, the function checker (offline Spyglass, `@msm/schemas/mcfunction`),
 *   loaded on the first check: 1,117,677 to 695,512 bytes (-422,165).
 * - `java-project-*.js`, Export as a Java project: each target's seams (75,549 to 64,988 and
 *   66,750 to 58,106) and the shared generator `java-project-generator-*.js` (ADR 0157;
 *   1,927,308 to 1,633,653): -312,860 together.
 * - `auto-updater-*.js`, electron-updater (ADR 0018), loaded on the first update check:
 *   527,399 to 243,360 (-284,039).
 * - `plan-*.js`, Copy a building's plan (`@msm/buildings`), shared by its worker and main:
 *   75,311 to 34,291 (-41,020).
 * B1414 (ADR 0159 D6): `neoforge-host-*.js`, main's NeoForge half (`platform/neoforge-host.ts`:
 * the targets' NeoForge facts, Test in Minecraft on NeoForge, a local NeoForge server's recipe,
 * the pinned installer's runs with the launchers' Java finder, and `@msm/interop`'s installer
 * cache and official launcher install), loaded on first use: its sources would add about 25 KB
 * to the unminified start path; the chunk is under 9 KB (the DEVLOG's B1414 entry).
 * B1456 (ADR 0161 D4, D8): `templates-*.js`, My templates and the templates catalogue
 * (`platform/templates.ts` with `@msm/core/template`), loaded on first use
 * (`platform/templates-lazy.ts`).
 * B1475 (ADR 0162 D8): `together-*.js`, working together's service in main
 * (`together/service.ts`, named by `TOGETHER_SERVICE_ENTRY`), loaded on first use
 * (`platform/together.ts`).
 * The targets' other lazy fact chunks (`preview-facts`, `tables`, `building-facts`,
 * `bedrock-addon-facts`, `conversion-facts`, `pack-history`, `load`, `names`) save 1.6 to
 * 16.3 KB each, under the 20 KB line, and stay as written. The rest of main (the entries and the
 * chunks on main's start path) stays unminified for readable stack traces.
 */
const MINIFIED_CHUNK_PREFIXES = [
  'scripting-engine',
  'ai-client',
  'copy-building-worker',
  'convert-world-process',
  'bring-in',
  'online-packs',
  'publish',
  'modrinth-client',
  'history',
  'bedrock-export',
  'bedrock-dev',
  'bedrock-states',
  'mcfunction',
  'java-project',
  'auto-updater',
  'plan',
  'neoforge-host',
  'templates',
  'together',
] as const;

function minifyLazyChunks(prefixes: readonly string[] = MINIFIED_CHUNK_PREFIXES): Plugin {
  return {
    name: 'msm:minify-lazy-chunks',
    apply: 'build',
    enforce: 'post',
    // On the final bundle, after every other plugin has rendered the chunk.
    async generateBundle(_options, bundle) {
      for (const output of Object.values(bundle)) {
        if (output.type !== 'chunk') continue;
        if (!prefixes.some((prefix) => output.fileName.startsWith(prefix))) continue;
        const result = await minify(output.fileName, output.code, {
          compress: true,
          mangle: true,
          sourcemap: false,
        });
        output.code = result.code;
      }
    },
  };
}

/** `@msm/ai/sdk` (`packages/ai/src/sdk/index.ts`), loaded with `import()` by main. */
const AI_SDK_ENTRY = /[\\/]packages[\\/]ai[\\/]src[\\/]sdk[\\/]index\.ts$/;

/** Modules of the Claude SDK package. */
const AI_SDK_MODULE =
  /[\\/]node_modules[\\/](?:\.pnpm[\\/][^\\/]+[\\/]node_modules[\\/])?@anthropic-ai[\\/]sdk[\\/]/;

/** Project history's service in main (B1276), loaded with `import()`. */
const HISTORY_SERVICE_ENTRY = /[\\/]src[\\/]main[\\/]history[\\/]service\.ts$/;

/** Working together's service in main (B1475), loaded with `import()`. */
const TOGETHER_SERVICE_ENTRY = /[\\/]src[\\/]main[\\/]together[\\/]service\.ts$/;

/** `@msm/interop`'s Bedrock block states between the editions (`bedrock/states.ts`). */
const BEDROCK_STATES_MODULE = /[\\/]packages[\\/]interop[\\/]src[\\/]bedrock[\\/]states\.ts$/;

/**
 * The shared Java project generator (`@msm/target-java-project`, ADR 0157), which both targets'
 * lazy `java-project-*.js` chunks import: named `java-project-generator-*.js` (B1401) so the
 * minifier finds it.
 */
const JAVA_PROJECT_MODULE = /[\\/]packages[\\/]targets[\\/]java-project[\\/]/;

/**
 * electron-updater's entry, loaded with `import()` by the updater on its first check (ADR 0018):
 * named `auto-updater-*.js` (B1401) rather than after its `main.js`, so the minifier finds it.
 */
const AUTO_UPDATER_ENTRY =
  /[\\/]node_modules[\\/](?:\.pnpm[\\/][^\\/]+[\\/]node_modules[\\/])?electron-updater[\\/]/;

/** Modules of `@msm/interop`'s Modrinth client. */
const MODRINTH_CLIENT_MODULE = /[\\/]packages[\\/]interop[\\/]src[\\/]modrinth[\\/]/;

/**
 * Main chunk file names: the dynamic import of `@msm/ai/sdk` would be named after its file
 * (`index-*.js`); it is named `ai-client-*.js` so the minifier and the size check find it. The
 * SDK's own lazy chunks (its Node helpers) become `ai-client-<name>-*.js` for the same reason.
 * A chunk of Modrinth's client alone (B1263: the part Find online's and Publish to Modrinth's
 * lazy chunks share) becomes `modrinth-client-*.js`, minified like them. A chunk of
 * `@msm/interop`'s Bedrock states alone (B1311: the part Copy a building's worker and Export for
 * Bedrock's lazy chunk share) becomes `bedrock-states-*.js`, minified the same way.
 */
function mainChunkFileName(chunk: {
  name: string;
  facadeModuleId: string | null;
  moduleIds: readonly string[];
}): string {
  if (chunk.facadeModuleId !== null && AI_SDK_ENTRY.test(chunk.facadeModuleId)) {
    return 'ai-client-[hash].js';
  }
  if (chunk.facadeModuleId !== null && HISTORY_SERVICE_ENTRY.test(chunk.facadeModuleId)) {
    return 'history-[hash].js';
  }
  if (chunk.facadeModuleId !== null && TOGETHER_SERVICE_ENTRY.test(chunk.facadeModuleId)) {
    return 'together-[hash].js';
  }
  if (chunk.moduleIds.length > 0 && chunk.moduleIds.every((id) => AI_SDK_MODULE.test(id))) {
    return 'ai-client-[name]-[hash].js';
  }
  if (
    chunk.facadeModuleId === null &&
    chunk.moduleIds.length > 0 &&
    chunk.moduleIds.every((id) => MODRINTH_CLIENT_MODULE.test(id))
  ) {
    return 'modrinth-client-[hash].js';
  }
  if (
    chunk.facadeModuleId === null &&
    chunk.moduleIds.length > 0 &&
    chunk.moduleIds.every((id) => BEDROCK_STATES_MODULE.test(id))
  ) {
    return 'bedrock-states-[hash].js';
  }
  if (chunk.facadeModuleId !== null && AUTO_UPDATER_ENTRY.test(chunk.facadeModuleId)) {
    return 'auto-updater-[hash].js';
  }
  if (
    chunk.facadeModuleId === null &&
    chunk.moduleIds.length > 0 &&
    chunk.moduleIds.every((id) => JAVA_PROJECT_MODULE.test(id))
  ) {
    return 'java-project-generator-[hash].js';
  }
  return '[name]-[hash].js';
}

/**
 * Worker-only: drops the browser and Windows Script Host libs from Monaco's TypeScript lib
 * files, which the `ts.worker` chunk bundles as strings (B867). The script editor checks scripts
 * against the curated ES `lib` set (ADR 0032 D5, no DOM: Rhino has none), so the worker never
 * reads them; every ES lib stays. The removal is in `monaco-trims.ts`.
 */
function dropHostTypeScriptLibs(): Plugin {
  return {
    name: 'msm:drop-host-typescript-libs',
    apply: 'build',
    transform(code, id) {
      return MONACO_TS_LIB_MODULE.test(id) ? { code: dropTypeScriptLibs(code), map: null } : null;
    },
  };
}

/**
 * Worker-only: packs the TypeScript lib texts left in Monaco's `typescript/lib/lib.js` after
 * {@link dropHostTypeScriptLibs} (B1491, ADR 0163 D3), as `packLargeData` packs the renderer's
 * data modules: the `ts.worker` chunk then holds them deflated and in base64 and unpacks them when
 * it evaluates the module, once a worker start (`packedLibFileMapSource` in `packed-data.ts`).
 */
function packTypeScriptLibs(): Plugin {
  let unpackPath = '';
  return {
    name: 'msm:pack-typescript-libs',
    apply: 'build',
    configResolved(config) {
      unpackPath = join(config.root, 'src', 'packed-data.ts');
    },
    transform(code, id) {
      if (!MONACO_TS_LIB_MODULE.test(id)) return null;
      return { code: packedLibFileMapSource(code, unpackPath), map: null };
    },
  };
}

/**
 * Renderer-only: drops the editor contributions MSM never uses from Monaco's
 * `internal/common/workers.js` (B867). That module gives the JSON and TypeScript languages
 * `createWebWorker` and also imports nearly every contribution, so they load with the first
 * code editor; the ones dropped (inline completions) do nothing without a provider. The list
 * and the removal are in `monaco-trims.ts`.
 */
function dropUnusedMonacoContributions(): Plugin {
  return {
    name: 'msm:drop-unused-monaco-contributions',
    apply: 'build',
    transform(code, id) {
      return MONACO_WORKERS_MODULE.test(id) ? { code: dropWorkersImports(code), map: null } : null;
    },
  };
}

/**
 * Tree-shaking rules for deepslate in the renderer and its workers (ADR 0123 D3). deepslate's
 * package declares no `sideEffects`, so the bundler kept every deepslate module reachable from
 * an import, and three of its modules import the package root (`RandomState`, `Mesh` and
 * `SpecialModel` import `../index.js`): deepslate's renderers ended up in the terrain worker and
 * its world generation in the preview chunks. Its modules only declare classes and namespaces,
 * except the NBT tag classes, which register themselves with `NbtTag` when loaded; those stay
 * side-effectful, and every other deepslate module is kept only when something uses it. The
 * registries deepslate makes in static fields (`WorldgenRegistries`, `Structure`) come along
 * with the code that reads them, since that code imports them.
 */
const DEEPSLATE_SIDE_EFFECTS = [
  { test: /[\\/]deepslate[\\/]lib[\\/]nbt[\\/]tags[\\/]/, sideEffects: true },
  {
    test: /[\\/]node_modules[\\/](?:\.pnpm[\\/][^\\/]+[\\/]node_modules[\\/])?deepslate[\\/]lib[\\/]/,
    sideEffects: false,
  },
];

/**
 * Tree-shaking rule for `@msm/plugin-library` in main (ADR 0140 D4, B946): main uses only the
 * pure style functions (`minecraftArt.parseArtStyle`, `serialiseArtStyle`) in
 * `platform/art-style.ts`. The package declares no `sideEffects`, so the bundler kept every
 * library module (the templates, starters and recipes, about 1.9 MB). In main nothing relies on
 * a library module's side effects, so a module is kept only when something uses it.
 *
 * The same for `@msm/plugin-structures` (B1123): main reaches it only through Copy a building's
 * worker, which reads building files (`./formats`) and NBT (`@msm/buildings` imports the NBT
 * helpers from the package root). Without the rule the root's plugin object stayed in the worker
 * chunk with its templates and validators, and its lazy parts (the building kind, command
 * blocks, the search words) became six chunks nothing in main loads: 94,560 bytes of `app/out`,
 * measured. The package's modules only declare constants and functions.
 */
const MAIN_LIBRARY_SIDE_EFFECTS = [
  { test: /[\\/]packages[\\/]plugins[\\/]library[\\/]src[\\/]/, sideEffects: false },
  { test: /[\\/]packages[\\/]plugins[\\/]structures[\\/]src[\\/]/, sideEffects: false },
  // B1240: the pack reader's modules only declare constants and functions; without this they
  // land in the chunk main shares with the bring-in process, unminified, though only the
  // process (minified) runs them.
  { test: /[\\/]packages[\\/]interop[\\/]src[\\/]packs[\\/]/, sideEffects: false },
  // B1263: the same for Modrinth's client; without this its write half (B1261) lands in the
  // shared `src-*.js` chunk, unminified, though only the lazy publish chunk runs it.
  { test: /[\\/]packages[\\/]interop[\\/]src[\\/]modrinth[\\/]/, sideEffects: false },
  // B1276: the same for the Git reader and core's history; only the lazy history chunk runs them.
  { test: /[\\/]packages[\\/]interop[\\/]src[\\/]git[\\/]/, sideEffects: false },
  { test: /[\\/]packages[\\/]core[\\/]src[\\/]history[\\/]/, sideEffects: false },
  // B1414: NeoForge's installer cache and the official launcher's install; only the lazy
  // `neoforge-host` chunk runs them.
  {
    test: /[\\/]packages[\\/]interop[\\/]src[\\/](?:server[\\/]neoforge-installer|instances[\\/]neoforge-official)\.ts$/,
    sideEffects: false,
  },
];

/**
 * Tree-shaking rule for `@msm/plugin-worldgen`'s world design modules in the renderer (B1034b,
 * ADR 0139 D27): the kind's `lower()` loads the lowering by `import()` (`design/lazy.ts`), and the
 * validators use only a few of its helpers. The package declares no `sideEffects`, so the
 * bundler kept every module the package root re-exports (the Nether, the End, the lands) in the
 * first-paint chunk. Those modules only declare constants and functions, so a module is kept
 * eagerly only when first-paint code uses it, and the rest goes to the lazy chunk.
 */
const RENDERER_SIDE_EFFECTS = [
  ...DEEPSLATE_SIDE_EFFECTS,
  { test: /[\\/]packages[\\/]plugins[\\/]worldgen[\\/]src[\\/]design[\\/]/, sideEffects: false },
  // B1127: the photo run's request stays in its lazy chunk, out of `@msm/ai`'s first-paint one.
  { test: /[\\/]packages[\\/]ai[\\/]src[\\/]building-plan-request\.ts$/, sideEffects: false },
  // B1277: core's history (the point format, the difference, the labels) stays in the lazy
  // `history-run` chunk; first paint only queues points.
  { test: /[\\/]packages[\\/]core[\\/]src[\\/]history[\\/]/, sideEffects: false },
  // B1354 (ADR 0151 F24): the pack reader's modules only declare constants and functions, as in
  // main (B1240). Without this the `@msm/interop` barrel kept every one of them, the modpack
  // planning of `mrpack.ts` with them, in the interop chunk the first paint loads; now each is
  // kept only where something uses it, and the planning goes with the Modpack Studio's chunk.
  { test: /[\\/]packages[\\/]interop[\\/]src[\\/]packs[\\/]/, sideEffects: false },
  // FX9 (ADR 0151 F34): the same for six more of the barrel's folders, whose modules only
  // declare constants, types, functions and classes (module-private CRC tables filled on first
  // use). Each line's bytes are its first-paint drop measured alone from an empty `app/out`;
  // together they drop 3,564 bytes. The other folders save nothing, and `blockbench/` adds 551.
  // Bedrock worlds and packs (-161 bytes).
  { test: /[\\/]packages[\\/]interop[\\/]src[\\/]bedrock[\\/]/, sideEffects: false },
  // Test in Minecraft's installs and downloads (-78 bytes).
  { test: /[\\/]packages[\\/]interop[\\/]src[\\/]fabric[\\/]/, sideEffects: false },
  // The Git reader, as in main (B1276; -1,141 bytes).
  { test: /[\\/]packages[\\/]interop[\\/]src[\\/]git[\\/]/, sideEffects: false },
  // The game's installation and its jar index (-1,292 bytes).
  { test: /[\\/]packages[\\/]interop[\\/]src[\\/]minecraft-install[\\/]/, sideEffects: false },
  // Modrinth's client, as in main (B1263; -711 bytes).
  { test: /[\\/]packages[\\/]interop[\\/]src[\\/]modrinth[\\/]/, sideEffects: false },
  // World boxes, heights and the region writer (-181 bytes).
  { test: /[\\/]packages[\\/]interop[\\/]src[\\/]world[\\/]/, sideEffects: false },
];

export default defineConfig({
  // Main is ESM and bundles every dependency (ADR 0013: the packaged app collects no
  // node_modules). electron-vite still externalises `electron` and Node built-ins when
  // `externalizeDeps` is false. Main imports `@msm/core` only as types (ADR 0007).
  main: {
    build: {
      externalizeDeps: false,
      // Two entries: the app's, and Copy a building's worker, which main starts by path as an
      // Electron utility process (`out/main/copy-building-worker.js`; ADR 0145's amendment of
      // 2026-12-09, B1123b). One build, so the code both use is one shared chunk, as it was
      // for the worker thread (electron-vite's `?modulePath` builds the entry apart and would
      // copy every chunk it needs: about 1.5 MB more of `app.asar`, measured).
      lib: {
        entry: {
          index: 'src/main/index.ts',
          'copy-building-worker': 'src/main/platform/copy-building-worker.ts',
          // B1145: Convert a world's jobs process, started the same way.
          'convert-world-process': 'src/main/platform/convert-world-process.ts',
          // B1240: Bring in a pack or mod's reader process, main's fourth entry.
          'bring-in-process': 'src/main/platform/bring-in-process.ts',
        },
      },
      // TypeScript only requires `source-map-support` from `tryEnableSourceMapsForHost`, which
      // MSM never calls; left external, the guarded `require` simply fails if ever reached.
      rolldownOptions: {
        external: ['source-map-support'],
        output: { chunkFileNames: mainChunkFileName },
        treeshake: { moduleSideEffects: MAIN_LIBRARY_SIDE_EFFECTS },
      },
    },
    plugins: [bundleVendoredData(), minifyLazyChunks()],
    // fflate's Node build declares `var require = createRequire(...)`, which collides with the
    // `require` shim electron-vite adds to ESM main bundles. MSM uses only fflate's synchronous
    // API, which the browser build provides without workers.
    resolve: { alias: [{ find: /^fflate$/, replacement: 'fflate/browser' }] },
  },
  // A sandboxed preload must be a single CommonJS script. It imports only `electron` and the
  // dependency-free channel names.
  preload: {
    build: {
      externalizeDeps: false,
      rolldownOptions: {
        output: { format: 'cjs', entryFileNames: '[name].js' },
      },
    },
  },
  renderer: {
    build: {
      minify: true,
      rolldownOptions: { treeshake: { moduleSideEffects: RENDERER_SIDE_EFFECTS } },
    },
    // The unpacking's performance measures only in a `MSM_PACK=timing` build; elsewhere the
    // minifier drops them.
    define: { 'globalThis.__msmPackTiming': JSON.stringify(PACK_MODE === 'timing') },
    plugins: [
      ...(PACK_MODE === 'off' ? [] : [packLargeData()]),
      dropVendoredDataFromRenderer(),
      dropUnusedMonacoContributions(),
      react(),
      tailwindcss(),
    ],
    // Monaco's language workers and the terrain worker are loaded with Vite `?worker` imports
    // as ES module workers.
    worker: {
      format: 'es',
      plugins: () => [
        dropHostTypeScriptLibs(),
        ...(PACK_MODE === 'off' ? [] : [packTypeScriptLibs()]),
      ],
      rolldownOptions: { treeshake: { moduleSideEffects: DEEPSLATE_SIDE_EFFECTS } },
    },
  },
});
