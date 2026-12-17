/**
 * Export for Bedrock's main service (ADR 0155 D8, D9; B1311): what the `bedrockExport:*` channels
 * do. The window sends each element's Bedrock lowering and names the project's pictures and
 * sounds; main loads the target's add-on facts and measured tables once (`../bedrock-export/
 * jobs.ts`), reads the named files from the open project's folder, runs the assembler
 * (`@msm/exporters/bedrock-addon`) with `@msm/interop`'s structure writer passed in, asks where to
 * save, and writes the add-on and its report.
 *
 * Rules kept here (ADR 0145 D10's):
 * - No path comes from the window. Project files are read only inside the open project's folder
 *   (real paths); the add-on goes only where the user chose in the save dialog; every file path
 *   the assembler gives is a plain relative path under that place.
 * - A pack folder is written whole, and replaces a folder of that name only when it is an earlier
 *   export of the same add-on (its manifest's UUID is the record's); otherwise nothing is written.
 * - Every file goes through a temporary file and one rename; a pack folder is made beside its
 *   place and renamed into it.
 * - Answers carry no path: a written add-on is named by an id this service gave it.
 * - The record is returned for the window to keep in the project's settings; main never writes
 *   the project.
 *
 * `projectPlan` is the editor's plan of a Bedrock or Both project (ADR 0160 D3, D7; B1432,
 * `../bedrock-export/project-plan.ts`): the same preparation and `plan`, the project's files read
 * through the asset reads' cache.
 *
 * Loaded on first use (`bedrock-export-lazy.ts`) as a minified chunk with the assembler.
 *
 * @packageDocumentation
 */

import { randomBytes } from 'node:crypto';
import { mkdir, readFile, realpath, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, join, relative, sep } from 'node:path';
import {
  type BedrockAddonInput,
  type BedrockAddonRecord,
  build as buildAddon,
  plan as planAddon,
  readRecord,
  recordJson,
} from '@msm/exporters/bedrock-addon';
import type { Json } from '@msm/plugin-api';
import {
  BEDROCK_EXPORT_ASSET_MAX_BYTES,
  BEDROCK_EXPORT_KEPT_MAX,
  type BedrockExportFailure,
  type BedrockExportFailureCode,
  type BedrockExportPlatform,
  type BedrockExportRequest,
} from '../../shared/bedrock-export';
import { placeAddon } from '../bedrock-export/build';
import { type BedrockGround, groundCache, mcstructureWriter } from '../bedrock-export/jobs';
import {
  type AssetReadCache,
  BedrockInputRefused,
  createAssetReadCache,
  inputOf,
  type ProjectFiles,
  readAssets,
} from '../bedrock-export/plan';
import { previewAnswer, previewInput } from '../bedrock-export/preview';
import { createProjectPlanner } from '../bedrock-export/project-plan';
import type { NativeDialogs } from './node-platform';

/** What the service needs from its host. */
export interface BedrockExportDeps {
  /** The open project's folder, or `null`. */
  currentRoot(): Promise<string | null>;
  /** MCSuperMods' own version, for the manifests' `generated_with`. */
  msmVersion: string;
  /** The save dialogs (through the e2e hooks in end-to-end runs). */
  dialogs: Pick<NativeDialogs, 'saveFilePath' | 'pickDirectory' | 'pickExportFolder'>;
  /** Opens a file with its program (Electron's `shell.openPath`); resolves an error text or `''`. */
  openPath(path: string): Promise<string>;
  /** Shows a file in the system's file manager. */
  showItemInFolder(path: string): void;
  /** The operating system; `process.platform` by default. */
  platform?: NodeJS.Platform;
  /** Loads a target's ground; {@link groundCache} over the target's hooks by default. */
  ground?: (targetId: string) => Promise<BedrockGround | null>;
}

/** The service the IPC layer serves `bedrockExport:*` from. */
export type BedrockExportService = Required<BedrockExportPlatform>;

/** A written add-on, kept for **Show in folder** and **Open in Minecraft**. */
interface Written {
  reveal: string;
  addon?: string;
}

const failure = (code: BedrockExportFailureCode, message: string): BedrockExportFailure => ({
  ok: false,
  code,
  message,
});

const NO_FACTS = 'This version of Minecraft cannot export for Bedrock yet.';
const NO_PROJECT = 'Open the mod first: its pictures and sounds are read from its folder.';

/** Whether `path` is inside `dir` (not `dir` itself). */
function inside(dir: string, path: string): boolean {
  const rel = relative(dir, path);
  return rel !== '' && rel !== '..' && !rel.startsWith(`..${sep}`) && !rel.startsWith(sep);
}

/** Bytes over a buffer of their own. */
function own(buffer: Buffer): Uint8Array {
  return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
}

/** The open project's files, read only inside its folder (real paths). */
export function projectFilesOf(root: string): ProjectFiles {
  const base = realpath(root);
  const large = new Set<string>();
  return {
    async stamp(path) {
      try {
        const realBase = await base;
        const real = await realpath(join(realBase, ...path.split('/')));
        if (!inside(realBase, real)) return null;
        const info = await stat(real);
        return info.isFile() ? { size: info.size, modified: info.mtimeMs } : null;
      } catch {
        return null;
      }
    },
    async read(path, max) {
      let real: string;
      let realBase: string;
      try {
        realBase = await base;
        real = await realpath(join(realBase, ...path.split('/')));
      } catch {
        return null;
      }
      if (!inside(realBase, real)) return null;
      try {
        const info = await stat(real);
        if (!info.isFile()) return null;
        if (info.size > max) {
          large.add(path);
          return null;
        }
        return own(await readFile(real));
      } catch {
        return null;
      }
    },
    tooLarge: (path) => large.has(path),
  };
}

/** A unique suffix for temporary names. */
const tempSuffix = (): string => `.msm-${randomBytes(6).toString('hex')}`;

/** Writes one file through a temporary file and one rename. */
async function writeAtomic(path: string, bytes: Uint8Array): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const temp = `${path}${tempSuffix()}.tmp`;
  try {
    await writeFile(temp, bytes);
    await rename(temp, path);
  } catch (error) {
    await rm(temp, { force: true }).catch(() => undefined);
    throw error;
  }
}

/** Whether a path is there (anything). */
async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

/** The header UUID of the pack manifest in a folder, or `null`. */
async function manifestUuid(folder: string, manifest: string): Promise<string | null> {
  try {
    const text = await readFile(join(folder, ...manifest.split('/')), 'utf8');
    const uuid = (JSON.parse(text) as { header?: { uuid?: unknown } }).header?.uuid;
    return typeof uuid === 'string' ? uuid : null;
  } catch {
    return null;
  }
}

/** The system error code of a failed write, for the sentence (never the path). */
function errorCode(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' && /^[A-Z]{2,16}$/.test(code) ? ` (${code})` : '';
}

/** Creates the service. */
export function createBedrockExportService(deps: BedrockExportDeps): BedrockExportService {
  const groundOf = deps.ground ?? groundCache();
  const system = deps.platform ?? process.platform;
  const written = new Map<string, Written>();
  let nextId = 1;

  /** The assembler's input for a request, or why there is none. */
  const prepare = async (
    request: BedrockExportRequest,
    cache?: AssetReadCache,
  ): Promise<{ input: BedrockAddonInput; ground: BedrockGround } | BedrockExportFailure> => {
    const ground = await groundOf(request.targetId).catch(() => null);
    if (ground === null) return failure('no-facts', NO_FACTS);
    const wantsFiles = request.assets.length > 0 || request.packPicture !== undefined;
    const root = wantsFiles ? await deps.currentRoot() : null;
    if (wantsFiles && root === null) return failure('no-project', NO_PROJECT);
    try {
      const own = root === null ? null : projectFilesOf(root);
      const files =
        own === null || root === null || cache === undefined ? own : cache.begin(root, own);
      const assets = files === null ? [] : await readAssets(request.assets, files);
      const packPicture =
        files === null || request.packPicture === undefined
          ? undefined
          : ((await files.read(request.packPicture, BEDROCK_EXPORT_ASSET_MAX_BYTES)) ?? undefined);
      if (files !== own) cache?.end();
      const record = readRecord(request.record as Json | undefined);
      const input = inputOf(request, {
        ground,
        assets,
        msmVersion: deps.msmVersion,
        writeMcstructure: mcstructureWriter(ground),
        ...(packPicture === undefined ? {} : { packPicture }),
        ...(record === undefined ? {} : { record }),
      });
      return { input, ground };
    } catch (error) {
      if (error instanceof BedrockInputRefused) return failure(error.code, error.message);
      throw error;
    }
  };

  /** Asks where the add-on goes: the `.mcaddon` file, or a folder for the other layouts. */
  const choosePlace = async (
    output: BedrockAddonInput['output'],
    defaultName: string,
    extension: string,
  ): Promise<string | null> => {
    if (output === 'mcaddon') {
      return deps.dialogs.saveFilePath({
        title: 'Export for Bedrock',
        defaultName,
        filters: [{ name: 'Bedrock add-on', extensions: [extension.replace(/^\./, '')] }],
      });
    }
    const title =
      output === 'mcpacks'
        ? 'Choose the folder for the two Bedrock packs'
        : 'Choose the folder for the two Bedrock pack folders';
    return deps.dialogs.pickExportFolder !== undefined
      ? deps.dialogs.pickExportFolder({ title })
      : deps.dialogs.pickDirectory({ title });
  };

  const assetCache = createAssetReadCache();
  const projectPlanner = createProjectPlanner({
    prepare: async (request) => {
      const prepared = await prepare(request, assetCache);
      return 'ok' in prepared ? prepared : prepared.input;
    },
    plan: (input) => planAddon(input),
  });

  const remember = (entry: Written): string => {
    const id = `bedrock-${nextId}`;
    nextId += 1;
    written.set(id, entry);
    while (written.size > BEDROCK_EXPORT_KEPT_MAX) {
      const [oldest] = written.keys();
      if (oldest === undefined) break;
      written.delete(oldest);
    }
    return id;
  };

  return {
    async facts(request) {
      const ground = await groundOf(request.targetId).catch(() => null);
      return ground === null ? failure('no-facts', NO_FACTS) : { ok: true, facts: ground.facts };
    },

    async plan(request) {
      const prepared = await prepare(request);
      if ('ok' in prepared) return prepared;
      try {
        return { ok: true, plan: planAddon(prepared.input) };
      } catch (error) {
        return failure(
          'failed',
          `What goes to Bedrock could not be worked out: ${messageOf(error)}`,
        );
      }
    },

    projectPlan: (request) => projectPlanner.plan(request),

    async previewElement(request) {
      const prepared = await prepare(request);
      if ('ok' in prepared) return prepared;
      try {
        const result = buildAddon(previewInput(prepared.input, request.element));
        return previewAnswer(result, request.element);
      } catch (error) {
        return failure('failed', `The Bedrock files could not be made: ${messageOf(error)}`);
      }
    },

    async build(request) {
      const prepared = await prepare(request);
      if ('ok' in prepared) return prepared;
      const { input, ground } = prepared;
      let result: ReturnType<typeof buildAddon>;
      try {
        result = buildAddon(input);
      } catch (error) {
        return failure('failed', `The add-on could not be made: ${messageOf(error)}`);
      }
      const record = result.record as BedrockAddonRecord;
      const extensions = ground.facts.paths.extensions;
      const addonFile = result.files.find((file) => file.path.endsWith(extensions.addon));
      const chosen = await choosePlace(
        input.output,
        addonFile?.path ?? `Add-on${extensions.addon}`,
        extensions.addon,
      );
      if (chosen === null) return failure('cancelled', 'Nothing was saved.');

      let placement: ReturnType<typeof placeAddon>;
      try {
        placement = placeAddon(input.output, result.files, chosen, extensions);
      } catch (error) {
        const code = (error as { code?: unknown }).code === 'too-large' ? 'too-large' : 'failed';
        return failure(code, messageOf(error));
      }

      // A pack folder replaces only an earlier export of this add-on.
      const previous = input.record;
      const ours = new Set([
        record.uuids.behaviour,
        record.uuids.resources,
        ...(previous === undefined ? [] : [previous.uuids.behaviour, previous.uuids.resources]),
      ]);
      for (const folder of placement.folders) {
        if (!(await exists(folder))) continue;
        const uuid = await manifestUuid(folder, ground.facts.paths.manifest);
        if (uuid === null || !ours.has(uuid)) {
          return failure(
            'exists',
            `A folder called “${basename(folder)}” is already there and is not an earlier export of this add-on. Choose another folder, or move that one away first.`,
          );
        }
      }

      const staged: { folder: string; staging: string }[] = [];
      try {
        await mkdir(placement.dir, { recursive: true });
        for (const folder of placement.folders) {
          staged.push({
            folder,
            staging: join(dirname(folder), `.${basename(folder)}${tempSuffix()}`),
          });
        }
        for (const write of placement.writes) {
          const stage = staged.find((entry) => inside(entry.folder, write.path));
          if (stage === undefined) {
            await writeAtomic(write.path, write.bytes);
          } else {
            const path = join(stage.staging, relative(stage.folder, write.path));
            await mkdir(dirname(path), { recursive: true });
            await writeFile(path, write.bytes);
          }
        }
        for (const { folder, staging } of staged) {
          await rm(folder, { recursive: true, force: true });
          await rename(staging, folder);
        }
      } catch (error) {
        for (const { staging } of staged) {
          await rm(staging, { recursive: true, force: true }).catch(() => undefined);
        }
        return failure('write-failed', `The add-on could not be written${errorCode(error)}.`);
      }

      const exportId = remember({
        reveal: placement.reveal,
        ...(placement.addon === undefined ? {} : { addon: placement.addon }),
      });
      return {
        ok: true,
        exportId,
        output: input.output,
        written: placement.written,
        report: result.report,
        plan: result.plan,
        record,
        recordJson: recordJson(record),
        canOpenInMinecraft: placement.addon !== undefined && system === 'win32',
        problems: [...result.problems],
      };
    },

    async openInMinecraft(request) {
      const entry = written.get(request.exportId);
      if (entry === undefined) return failure('unknown-export', UNKNOWN);
      if (system !== 'win32') {
        return failure(
          'not-windows',
          'Open in Minecraft works on Windows. Copy the add-on to the device that runs Bedrock and open it there.',
        );
      }
      if (entry.addon === undefined) {
        return failure('not-an-addon', 'Only a .mcaddon file opens in Minecraft this way.');
      }
      if (!(await exists(entry.addon))) return failure('unknown-export', MOVED);
      const error = await deps
        .openPath(entry.addon)
        .catch((caught) => messageOf(caught) || 'error');
      return error === ''
        ? { ok: true }
        : failure('open-failed', 'The system could not open the add-on. Is Minecraft installed?');
    },

    async showInFolder(request) {
      const entry = written.get(request.exportId);
      if (entry === undefined) return failure('unknown-export', UNKNOWN);
      if (!(await exists(entry.reveal))) return failure('unknown-export', MOVED);
      deps.showItemInFolder(entry.reveal);
      return { ok: true };
    },
  };
}

const UNKNOWN = 'That add-on is not known any more. Export it again.';
const MOVED = 'The add-on is not where it was written any more. Export it again.';

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
