/**
 * End-to-end test hooks. Playwright cannot drive native dialogs, so when
 * `MSM_E2E_PROJECT_DIR` is set the main process replaces them:
 *
 * - `MSM_E2E_PROJECT_DIR` (absolute): `pickDirectory` returns this folder.
 * - `MSM_E2E_OUT_DIR` (absolute, optional): `saveFile` writes `<MSM_E2E_OUT_DIR>/<defaultName>`
 *   without a dialog, and the export folder picker returns `MSM_E2E_OUT_DIR`. When unset, both
 *   behave as if the user cancelled.
 * - `MSM_E2E_PICK_FILES` (optional): absolute paths separated by the platform's path-list
 *   delimiter (`:` on Linux and macOS, `;` on Windows); `pickFiles` returns these files.
 *   When unset, `pickFiles` returns nothing.
 * - `MSM_E2E_MODPACK_DIR` (absolute, optional): folder pickers whose title names a modpack
 *   return this folder instead of `MSM_E2E_PROJECT_DIR` (ADR 0046).
 * - `confirmDiscard` answers "discard" without a dialog.
 *
 * Independently of those, `MSM_E2E_AI_SCRIPT` (absolute path to an `AiModelScript` JSON file,
 * ADR 0041 D9) makes the AI helper use `ScriptedModelClient` with that script for every
 * conversation (one client, so the script's turns run in order across the app session) and
 * report the key as set (tail `e2e!`). No key and no SDK are used then.
 *
 * Two more, also independent of `MSM_E2E_PROJECT_DIR` (ADRs 0083 and 0084, B379):
 *
 * - `MSM_E2E_RUNTIME_DIR` (absolute, optional): the folder searched for the `msm_runtime` jars
 *   instead of `engine-mod/build/libs/` when running from source, so Play and Share can nest a
 *   stand-in runtime in a checkout where Gradle has not run.
 * - `MSM_E2E_NEW_INSTALL=1` (optional): the launch notice is not suppressed, so a fresh
 *   `MSM_HOME` (no settings file) shows the Welcome of a brand-new install.
 *
 * One more, read only while `MSM_E2E_PROJECT_DIR` is set (ADR 0137 D9, B862):
 *
 * - `MSM_E2E_CATALOGUE` (absolute, optional): a JSON file `{ baseUrl, hosts, publicKey, caFile }`
 *   that points the plugin catalogue at a local fixture server: the index, its signature and the
 *   pictures under `baseUrl` (`https:`, on one of `hosts`), checked with `publicKey` (base64 of a
 *   fixture Ed25519 key's 32 bytes), over a test certificate `caFile`; `hosts` resolve to
 *   127.0.0.1 and only they may. The catalogue then reads the network in that run. Production
 *   paths never read it. Since B1456 an optional `templatesBaseUrl` (`https:` on one of `hosts`)
 *   points the templates catalogue at its folder on the same server, checked with the same key
 *   (without it the templates catalogue stays offline in that run). In e2e mode, with or without
 *   the seam, **Share it…** writes the address it would open as a line of `opened-links.txt` in
 *   `MSM_E2E_OUT_DIR` ({@link e2eOpenExternal}) instead of opening the browser.
 *
 * One more, read only while `MSM_E2E_PROJECT_DIR` is set (ADR 0146, B1149):
 *
 * - `MSM_E2E_CONVERTER` (absolute, optional): a Node script that Convert a world runs in place of
 *   the world converter, with Electron's own Node (`ELECTRON_RUN_AS_NODE=1`) and the converter's
 *   arguments after it. The converter's jar is then a stand-in made here (its size and SHA-256
 *   replace the pinned ones in the targets' facts, so nothing is downloaded) and Java is a stand-in
 *   too, so the run needs neither Java nor the network. Production paths never read it.
 *
 * One more, read only while `MSM_E2E_PROJECT_DIR` is set (ADR 0151 D3, B1240):
 *
 * - `MSM_E2E_MODRINTH` (optional): the base address of a local Modrinth stub
 *   (`http://127.0.0.1:<port>/v2` or `localhost`), used by Find online in place of Modrinth's API
 *   and file host; only an address on this machine is taken. Production paths never read it.
 *   Publish to Modrinth (ADR 0152, B1263) sends its `GET`s and `POST`s to the same stub, with a
 *   made-up token held in memory ({@link E2E_MODRINTH_TOKEN}) and no token file
 *   ({@link e2ePublishDeps}).
 *
 * One more, read only while `MSM_E2E_PROJECT_DIR` is set (ADR 0151 F22, B1352):
 *
 * - `MSM_E2E_MRPACK_FILES` (optional): the base address of a local stub for a modpack's files
 *   from the other hosts the format allows (`http://127.0.0.1:<port>/files` or `localhost`), used
 *   by **Download them** in place of those hosts; only an address on this machine is taken. The
 *   host check still runs on each file's own address, and the stub is asked for
 *   `<base>/<host><path>` ({@link e2eMrpackFileUrl}). Production paths never read it.
 *
 * - `MSM_E2E_BEDROCK_DEV_DIR` (B1434): Test in Bedrock's made-up `%APPDATA%`; see
 *   `platform/bedrock-dev-lazy.ts`.
 *
 * - `MSM_E2E_TOGETHER=1` (B1475, only in e2e mode): working together links with no ICE servers
 *   and keeps the relay's password in memory ({@link readE2eTogether}). With it,
 *   `MSM_E2E_TOGETHER_AUTOSAVE_MS` (B1497) shortens the host's autosave after a change from a
 *   minute to that many milliseconds, 1,000 to 60,000 ({@link readE2eTogetherAutosaveMs}).
 *
 * Combine with `MSM_HOME` (see `platform/settings.ts`) so settings and the asset cache live
 * in a temporary folder. The hooks are inert unless `MSM_E2E_PROJECT_DIR` is set.
 *
 * @packageDocumentation
 */

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { delimiter, isAbsolute, join } from 'node:path';
import { type AiModelScript, aiModelScriptSchema } from '@msm/ai';
import type { ConvertWorldDeps } from './platform/convert-world';
import { builtInRouteTargets } from './platform/convert-world';
import type { NativeDialogs } from './platform/node-platform';
import type { PluginCatalogueDeps } from './platform/plugin-catalogue';
import { cataloguePublicKey } from './platform/plugin-catalogue-facts';
import type { PublishDeps } from './platform/publish';

/** The parsed e2e settings. */
export interface E2eHooks {
  projectDir: string;
  outDir: string | null;
  pickFiles: string[];
  modpackDir: string | null;
}

/** Reads the e2e settings from the environment, or `null` when e2e mode is off. */
export function readE2eHooks(env: Readonly<Record<string, string | undefined>>): E2eHooks | null {
  const projectDir = env.MSM_E2E_PROJECT_DIR;
  if (projectDir === undefined || projectDir === '') return null;
  if (!isAbsolute(projectDir)) throw new Error('MSM_E2E_PROJECT_DIR must be an absolute path.');
  const outDir = env.MSM_E2E_OUT_DIR;
  if (outDir !== undefined && outDir !== '' && !isAbsolute(outDir)) {
    throw new Error('MSM_E2E_OUT_DIR must be an absolute path.');
  }
  const pickFiles = (env.MSM_E2E_PICK_FILES ?? '').split(delimiter).filter((path) => path !== '');
  for (const path of pickFiles) {
    if (!isAbsolute(path)) throw new Error('MSM_E2E_PICK_FILES must list absolute paths.');
  }
  const modpackDir = env.MSM_E2E_MODPACK_DIR;
  if (modpackDir !== undefined && modpackDir !== '' && !isAbsolute(modpackDir)) {
    throw new Error('MSM_E2E_MODPACK_DIR must be an absolute path.');
  }
  return {
    projectDir,
    outDir: outDir === undefined || outDir === '' ? null : outDir,
    pickFiles,
    modpackDir: modpackDir === undefined || modpackDir === '' ? null : modpackDir,
  };
}

/** Returns `dialogs` with every method replaced by its e2e behaviour when hooks are set. */
export function applyE2eHooks(dialogs: NativeDialogs, hooks: E2eHooks | null): NativeDialogs {
  if (hooks === null) return dialogs;
  return {
    pickDirectory: async ({ title }) =>
      hooks.modpackDir !== null && /modpack/i.test(title) ? hooks.modpackDir : hooks.projectDir,
    pickExportFolder: async () => hooks.outDir,
    confirmDiscard: async () => true,
    openFiles: async () => [...hooks.pickFiles],
    saveFilePath: async ({ defaultName }) =>
      hooks.outDir === null ? null : join(hooks.outDir, defaultName),
  };
}

/**
 * Reads the AI helper's model script named by `MSM_E2E_AI_SCRIPT`, or `null` when it is unset.
 * Throws when the path is relative or the file is not a valid `AiModelScript`.
 */
export function readE2eAiScript(
  env: Readonly<Record<string, string | undefined>>,
  readText: (path: string) => string = (path) => readFileSync(path, 'utf8'),
): AiModelScript | null {
  const path = env.MSM_E2E_AI_SCRIPT;
  if (path === undefined || path === '') return null;
  if (!isAbsolute(path)) throw new Error('MSM_E2E_AI_SCRIPT must be an absolute path.');
  const parsed = aiModelScriptSchema.safeParse(JSON.parse(readText(path)));
  if (!parsed.success) {
    throw new Error(`MSM_E2E_AI_SCRIPT is not a valid model script: ${parsed.error.message}`);
  }
  return parsed.data as AiModelScript;
}

/**
 * The runtime jar folder named by `MSM_E2E_RUNTIME_DIR`, or `null` when it is unset. Throws when
 * the path is relative.
 */
export function readE2eRuntimeDir(
  env: Readonly<Record<string, string | undefined>>,
): string | null {
  const dir = env.MSM_E2E_RUNTIME_DIR;
  if (dir === undefined || dir === '') return null;
  if (!isAbsolute(dir)) throw new Error('MSM_E2E_RUNTIME_DIR must be an absolute path.');
  return dir;
}

/** Whether `MSM_E2E_NEW_INSTALL=1` asks for a brand-new install's launch notice. */
export function readE2eNewInstall(env: Readonly<Record<string, string | undefined>>): boolean {
  return env.MSM_E2E_NEW_INSTALL === '1';
}

/** The catalogue's e2e seam (`MSM_E2E_CATALOGUE`, B862). */
export type E2eCatalogue = Required<
  Pick<
    PluginCatalogueDeps,
    'indexUrl' | 'signatureUrl' | 'baseUrl' | 'hosts' | 'ca' | 'resolve' | 'isForbiddenAddress'
  >
> & {
  /** The fixture key's 32 bytes. */
  publicKey: Uint8Array;
  /**
   * The templates catalogue's folder on the same fixture server (B1456: `templatesBaseUrl`,
   * `https:` on one of `hosts`, ending in `/`), or `null` when the file names none.
   */
  templatesBaseUrl: string | null;
};

/**
 * Reads `MSM_E2E_CATALOGUE`, or `null` when it is unset or e2e mode is off (`MSM_E2E_PROJECT_DIR`
 * unset). Throws when the file or a value in it is not what the seam needs.
 */
export function readE2eCatalogue(
  env: Readonly<Record<string, string | undefined>>,
  readText: (path: string) => string = (path) => readFileSync(path, 'utf8'),
): E2eCatalogue | null {
  const path = env.MSM_E2E_CATALOGUE;
  if (path === undefined || path === '' || readE2eHooks(env) === null) return null;
  if (!isAbsolute(path)) throw new Error('MSM_E2E_CATALOGUE must be an absolute path.');
  const json = JSON.parse(readText(path)) as Record<string, unknown>;
  const { baseUrl, hosts, publicKey, caFile } = json;
  if (
    !Array.isArray(hosts) ||
    hosts.length === 0 ||
    !hosts.every((host) => typeof host === 'string' && /^[a-z0-9.-]+$/.test(host))
  ) {
    throw new Error('MSM_E2E_CATALOGUE: hosts must be a list of host names.');
  }
  const names = hosts as string[];
  if (typeof baseUrl !== 'string' || !baseUrl.endsWith('/')) {
    throw new Error('MSM_E2E_CATALOGUE: baseUrl must be an https: folder address.');
  }
  const base = new URL(baseUrl);
  if (base.protocol !== 'https:' || !names.includes(base.hostname)) {
    throw new Error('MSM_E2E_CATALOGUE: baseUrl must be https: on one of the hosts.');
  }
  const key = typeof publicKey === 'string' ? cataloguePublicKey(publicKey) : null;
  if (key === null) throw new Error('MSM_E2E_CATALOGUE: publicKey must be base64 of 32 bytes.');
  if (typeof caFile !== 'string' || !isAbsolute(caFile)) {
    throw new Error('MSM_E2E_CATALOGUE: caFile must be an absolute path.');
  }
  const templatesBaseUrl = json.templatesBaseUrl;
  if (templatesBaseUrl !== undefined) {
    const templates =
      typeof templatesBaseUrl === 'string' && templatesBaseUrl.endsWith('/')
        ? new URL(templatesBaseUrl)
        : null;
    if (
      templates === null ||
      templates.protocol !== 'https:' ||
      !names.includes(templates.hostname)
    ) {
      throw new Error(
        'MSM_E2E_CATALOGUE: templatesBaseUrl must be an https: folder on one of the hosts.',
      );
    }
  }
  return {
    indexUrl: `${baseUrl}index.json`,
    signatureUrl: `${baseUrl}index.json.sig`,
    baseUrl,
    hosts: names,
    publicKey: key,
    ca: readText(caFile),
    // The fixture hosts stand for public ones on the test's own server; nothing else resolves.
    resolve: async (hostname) => {
      if (names.includes(hostname)) return [{ address: '127.0.0.1', family: 4 }];
      const error = new Error(`getaddrinfo ENOTFOUND ${hostname}`) as NodeJS.ErrnoException;
      error.code = 'ENOTFOUND';
      throw error;
    },
    isForbiddenAddress: (_address, hostname) => !names.includes(hostname),
    templatesBaseUrl: typeof templatesBaseUrl === 'string' ? templatesBaseUrl : null,
  };
}

/**
 * The script named by `MSM_E2E_CONVERTER`, or `null` when it is unset or e2e mode is off
 * (`MSM_E2E_PROJECT_DIR` unset). Throws when the path is relative.
 */
export function readE2eConverter(env: Readonly<Record<string, string | undefined>>): string | null {
  const script = env.MSM_E2E_CONVERTER;
  if (script === undefined || script === '' || readE2eHooks(env) === null) return null;
  if (!isAbsolute(script)) throw new Error('MSM_E2E_CONVERTER must be an absolute path.');
  return script;
}

/** The stand-in converter jar of `MSM_E2E_CONVERTER`: a zip's first bytes, then a name. */
export const E2E_CONVERTER_JAR = new Uint8Array([
  0x50,
  0x4b,
  0x03,
  0x04,
  ...new TextEncoder().encode('msm e2e stand-in converter'),
]);

/**
 * Convert a world's doubles for `MSM_E2E_CONVERTER`: the stand-in jar as the download, the
 * targets' facts with its size and SHA-256, a stand-in Java, and a start that runs `script` with
 * `node` (Electron's own program) and `ELECTRON_RUN_AS_NODE=1` in place of `java -jar`.
 */
export function e2eConverterDeps(
  script: string,
  node: string,
  start: NonNullable<ConvertWorldDeps['start']>,
): Required<Pick<ConvertWorldDeps, 'download' | 'findJava' | 'start' | 'targets'>> {
  const sha256 = createHash('sha256').update(E2E_CONVERTER_JAR).digest('hex');
  return {
    download: async () => E2E_CONVERTER_JAR,
    targets: async () =>
      (await builtInRouteTargets()).map((target) => ({
        ...target,
        facts: {
          ...target.facts,
          chunker: { ...target.facts.chunker, size: E2E_CONVERTER_JAR.length, sha256 },
        },
      })),
    findJava: async (wanted) => {
      const java = {
        home: node,
        program: node,
        major: Math.max(wanted, 25),
        version: String(Math.max(wanted, 25)),
        source: 'path' as const,
      };
      return { ok: true, java, candidates: [java] };
    },
    start: (command) =>
      start({
        ...command,
        program: node,
        args: [script, ...command.args],
        env: { ...command.env, ELECTRON_RUN_AS_NODE: '1' },
      }),
  };
}

/**
 * The local Modrinth stub named by `MSM_E2E_MODRINTH` (ADR 0151 D3, B1240), or `null` when it is
 * unset or e2e mode is off. Throws unless it is an HTTP or HTTPS address on this machine.
 */
export function readE2eModrinth(env: Readonly<Record<string, string | undefined>>): string | null {
  return readE2eLocalBase(env, 'MSM_E2E_MODRINTH');
}

/**
 * A local stub's base address named by `name`, or `null` when it is unset or e2e mode is off.
 * Throws unless it is an HTTP or HTTPS address on this machine.
 */
function readE2eLocalBase(
  env: Readonly<Record<string, string | undefined>>,
  name: 'MSM_E2E_MODRINTH' | 'MSM_E2E_MRPACK_FILES',
): string | null {
  const base = env[name];
  if (base === undefined || base === '' || readE2eHooks(env) === null) return null;
  let parsed: URL;
  try {
    parsed = new URL(base);
  } catch {
    throw new Error(`${name} must be an address.`);
  }
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname);
  if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || !local) {
    throw new Error(`${name} must be an address on this machine.`);
  }
  return base.replace(/\/+$/, '');
}

/**
 * The local stub for a modpack's files from other hosts named by `MSM_E2E_MRPACK_FILES`
 * (ADR 0151 F22, B1352), or `null` when it is unset or e2e mode is off. Throws unless it is an
 * HTTP or HTTPS address on this machine.
 */
export function readE2eMrpackFiles(
  env: Readonly<Record<string, string | undefined>>,
): string | null {
  return readE2eLocalBase(env, 'MSM_E2E_MRPACK_FILES');
}

/**
 * Where the stub `base` serves a modpack's file `url`: `<base>/<host><path><query>`, so the stub
 * sees which allowed host the modpack named. `url` is checked against the allowed hosts first.
 */
export function e2eMrpackFileUrl(base: string, url: string): string {
  const parsed = new URL(url);
  return `${base}/${parsed.hostname}${parsed.pathname}${parsed.search}`;
}

/**
 * The made-up token an e2e run publishes with (B1263): held in memory only, never `mrp_`-like;
 * the window sees its last four characters, `fake`, as it would a real token's.
 */
export const E2E_MODRINTH_TOKEN = 'msm-e2e-made-up-token-fake';

/**
 * Publish to Modrinth's deps in an e2e run (B1263): the local stub `MSM_E2E_MODRINTH` named
 * ({@link readE2eModrinth}) as the only address written to, and a token store in memory that
 * starts with {@link E2E_MODRINTH_TOKEN}, so no token file is read or written.
 */
export function e2ePublishDeps(stubBase: string): Pick<PublishDeps, 'base' | 'token'> {
  return { base: stubBase, token: { kind: 'memory', token: E2E_MODRINTH_TOKEN } };
}

/** The file an e2e run's opened links are written to, in `MSM_E2E_OUT_DIR` (B1456). */
export const E2E_OPENED_LINKS = 'opened-links.txt';

/**
 * In e2e mode, the link opener that writes each address as a line of
 * `<MSM_E2E_OUT_DIR>/opened-links.txt` (nothing when that folder is unset), so no browser opens;
 * `null` outside e2e mode.
 */
export function e2eOpenExternal(
  env: Readonly<Record<string, string | undefined>>,
): ((url: string) => Promise<void>) | null {
  const hooks = readE2eHooks(env);
  if (hooks === null) return null;
  return async (url) => {
    if (hooks.outDir === null) return;
    const { appendFile } = await import('node:fs/promises');
    await appendFile(join(hooks.outDir, E2E_OPENED_LINKS), `${url}\n`, 'utf8');
  };
}

/**
 * Whether working together runs with the e2e seam `MSM_E2E_TOGETHER=1` (ADR 0162 D-h, E11;
 * B1475): no ICE servers, the relay's password in memory. `false` unless e2e mode is on.
 */
export function readE2eTogether(env: Readonly<Record<string, string | undefined>>): boolean {
  return env.MSM_E2E_TOGETHER === '1' && readE2eHooks(env) !== null;
}

/**
 * The e2e seam's autosave time for working together (ADR 0163 D8, ADR 0162 F8; B1497): the whole
 * milliseconds of `MSM_E2E_TOGETHER_AUTOSAVE_MS`, 1,000 to 60,000, when {@link readE2eTogether}
 * holds; `undefined` otherwise, so people's sessions keep the minute (`AUTOSAVE_MS`).
 */
export function readE2eTogetherAutosaveMs(
  env: Readonly<Record<string, string | undefined>>,
): number | undefined {
  if (!readE2eTogether(env)) return undefined;
  const text = env.MSM_E2E_TOGETHER_AUTOSAVE_MS;
  if (text === undefined || !/^\d{1,5}$/.test(text)) return undefined;
  const ms = Number(text);
  return ms >= 1_000 && ms <= 60_000 ? ms : undefined;
}
