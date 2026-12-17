/**
 * **Test in Bedrock**'s main service (ADR 0160 D5 and its amendment; B1434): what the
 * `bedrockDev:*` channels do. On Windows it builds the add-on as Export for Bedrock does (the
 * same preparation, `@msm/exporters/bedrock-addon`'s `build` in the folders layout), writes its
 * two packs as folders into Bedrock's development pack folders (`@msm/interop`
 * `writeBedrockDevPacks`: only MSM's own earlier folders are replaced, found by the manifest's
 * UUID), and opens Bedrock by its registered link (`minecraft://`, `minecraft-preview://` for the
 * Preview's folders; B1426 BPQ7) through the injected `openExternal`, never a link in the window.
 * **Reload** writes the folders again and opens nothing. **Put it in a Bedrock world…** writes
 * the packs, then adds them to a closed world's `world_behavior_packs.json` and
 * `world_resource_packs.json` after copying both into `<msmHome>/backups/bedrock-worlds/`
 * (`writeBedrockWorldPacks`, which refuses a world Bedrock has open). Nothing of a world is read
 * beyond those two lists, its lock and its name (`level.dat`, `levelname.txt`).
 *
 * Which folders: the one chosen in Settings > **Bedrock** when there is one, else the game found
 * on this computer, release before Preview (`pickBedrockDevFolders`); with only the Store app's
 * old game MSM writes nothing and says to update Bedrock. On Mac and Linux every write is refused
 * with `not-windows` (the window's door is Export for Bedrock… there).
 *
 * The add-on keeps its record's version, so a test never moves the version an export would use;
 * the first test makes the record, which the window keeps in the project's settings.
 *
 * Loaded on first use (`bedrock-dev-lazy.ts`) as a chunk of its own.
 *
 * @packageDocumentation
 */

import { readFile } from 'node:fs/promises';
import { build as buildAddon, readRecord } from '@msm/exporters/bedrock-addon';
import {
  BEDROCK_LEVEL_DAT,
  BEDROCK_LEVEL_NAME_FILE,
  type BedrockDevFolders,
  type BedrockDevPackRole,
  type BedrockEnv,
  type BedrockWorldFolder,
  bedrockDevFoldersIn,
  bedrockDevPacksFromFolders,
  findBedrockDevFolders,
  findBedrockWorldFolders,
  type InstallFileSystem,
  joinInstallPath,
  pickBedrockDevFolders,
  readBedrockLevelDat,
  writeBedrockDevPacks,
  writeBedrockWorldPacks,
} from '@msm/interop';
import type { Json, Problem } from '@msm/plugin-api';
import {
  BEDROCK_DEV_WORLDS_MAX,
  BEDROCK_LINKS,
  type BedrockDevFailure,
  type BedrockDevFailureCode,
  type BedrockDevFolderAnswer,
  type BedrockDevPlatform,
  type BedrockDevPutAnswer,
  type BedrockDevStatus,
  type BedrockDevWorld,
  type BedrockDevWriteAnswer,
  type BedrockDevWritten,
} from '../../shared/bedrock-dev';
import {
  BEDROCK_EXPORT_ASSET_MAX_BYTES,
  type BedrockExportRequest,
} from '../../shared/bedrock-export';
import { type BedrockGround, groundCache, mcstructureWriter } from '../bedrock-export/jobs';
import { BedrockInputRefused, inputOf, readAssets } from '../bedrock-export/plan';
import { projectFilesOf } from './bedrock-export';
import type { NativeDialogs } from './node-platform';
import type { SettingsStore } from './settings';

/** The service the IPC layer serves `bedrockDev:*` from. */
export type BedrockDevService = BedrockDevPlatform;

/** What the service needs from its host. */
export interface BedrockDevDeps {
  /** The open project's folder, or `null`. */
  currentRoot(): Promise<string | null>;
  /** MCSuperMods' own version, for the manifests' `generated_with`. */
  msmVersion: string;
  /** `<msmHome>`: the world lists' backups go under `backups/bedrock-worlds/`. */
  msmHome: string;
  /** The chosen folder and whether the first time's words were said. */
  settings: Pick<
    SettingsStore,
    'bedrockDevFolder' | 'setBedrockDevFolder' | 'bedrockDevHelpShown' | 'setBedrockDevHelpShown'
  >;
  /** Main's folder dialog (through the e2e hooks in end-to-end runs). */
  dialogs: Pick<NativeDialogs, 'pickDirectory'>;
  /** Opens a registered link (Electron's `shell.openExternal`). */
  openExternal(url: string): Promise<void>;
  /** The machine: its platform, `%APPDATA%` and `%LOCALAPPDATA%`. */
  env: BedrockEnv;
  /** The file system the packs and lists are written through; it must have `rename`. */
  fs: InstallFileSystem;
  /** Reads a world's lock file; `null` when it is not there (rejects as Node's reads do). */
  readLock?(path: string): Promise<Uint8Array | null>;
  /** Loads a target's ground; {@link groundCache} over the target's hooks by default. */
  ground?: (targetId: string) => Promise<BedrockGround | null>;
  /** The clock, for the backup folder's name. */
  now?(): Date;
}

const failure = (code: BedrockDevFailureCode, message: string): BedrockDevFailure => ({
  ok: false,
  code,
  message,
});

/** The sentences main says (the window adds Reload's and the first time's). */
export const BEDROCK_DEV_SENTENCES = {
  notWindows:
    'Test in Bedrock works on Windows. Export for Bedrock… makes an add-on that opens on any device where Bedrock can import it.',
  noFacts: 'This version of Minecraft cannot make Bedrock add-ons yet.',
  noProject: 'Open the mod first: its pictures and sounds are read from its folder.',
  chosen: 'Test in Bedrock writes into the folder you chose.',
  found:
    'Test in Bedrock writes into the development folders of the Minecraft Bedrock on this computer.',
  foundPreview:
    'Test in Bedrock writes into the development folders of Minecraft Bedrock Preview on this computer.',
  unknownWorld: 'That world is not known any more. List the worlds again.',
  chooseTitle: 'Choose Bedrock’s com.mojang folder',
} as const;

/** The world lists' backups below `<msmHome>`. */
export const BEDROCK_WORLD_BACKUPS = ['backups', 'bedrock-worlds'] as const;

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** A backup folder's name from a date: `YYYY-MM-DD_HH-mm-ss`. */
function stamp(date: Date): string {
  const two = (value: number): string => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}_${two(
    date.getHours(),
  )}-${two(date.getMinutes())}-${two(date.getSeconds())}`;
}

/** A world folder's name made safe as one folder name. */
function safeName(name: string): string {
  const safe = name.replace(/[^A-Za-z0-9._+=-]/g, '_').slice(0, 96);
  return safe === '' || /^\.+$/.test(safe) ? 'world' : safe;
}

/** The name a world shows: `level.dat`'s `LevelName`, else `levelname.txt`, else its folder. */
async function worldName(fs: InstallFileSystem, world: BedrockWorldFolder): Promise<string> {
  try {
    const level = readBedrockLevelDat(
      await fs.readFile(joinInstallPath(world.path, BEDROCK_LEVEL_DAT)),
    );
    const name = (level.root.v as Record<string, { v?: unknown } | undefined>).LevelName?.v;
    if (typeof name === 'string' && name.trim() !== '') return name.trim().slice(0, 512);
  } catch {
    // The name file or the folder's name instead.
  }
  try {
    const text = new TextDecoder().decode(
      await fs.readFile(joinInstallPath(world.path, BEDROCK_LEVEL_NAME_FILE)),
    );
    if (text.trim() !== '') return text.trim().slice(0, 512);
  } catch {
    // The folder's name.
  }
  return world.folder.slice(0, 512);
}

/** Creates the service. */
export function createBedrockDevService(deps: BedrockDevDeps): BedrockDevService {
  const groundOf = deps.ground ?? groundCache();
  const windows = deps.env.platform === 'win32';
  const worlds = new Map<string, BedrockWorldFolder & { name: string }>();
  let nextWorld = 1;

  /** Where the packs go, or why nowhere. */
  const folders = async (): Promise<
    | { ok: true; folders: BedrockDevFolders; status: BedrockDevStatus }
    | { ok: false; failure: BedrockDevFailure; status: BedrockDevStatus }
  > => {
    if (!windows) {
      const status: BedrockDevStatus = {
        windows: false,
        folder: {
          kind: 'not-windows',
          game: null,
          folder: null,
          message: BEDROCK_DEV_SENTENCES.notWindows,
        },
      };
      return { ok: false, failure: failure('not-windows', status.folder.message), status };
    }
    const chosen = await deps.settings.bedrockDevFolder().catch(() => null);
    if (chosen !== null) {
      return {
        ok: true,
        folders: bedrockDevFoldersIn(chosen),
        status: {
          windows: true,
          folder: {
            kind: 'chosen',
            game: 'chosen',
            folder: chosen,
            message: BEDROCK_DEV_SENTENCES.chosen,
          },
        },
      };
    }
    const choice = pickBedrockDevFolders(await findBedrockDevFolders(deps.env, deps.fs));
    if (choice.kind === 'found') {
      const game = choice.folders.install ?? 'release';
      return {
        ok: true,
        folders: choice.folders,
        status: {
          windows: true,
          folder: {
            kind: 'found',
            game,
            folder: choice.folders.comMojang,
            message:
              game === 'preview' ? BEDROCK_DEV_SENTENCES.foundPreview : BEDROCK_DEV_SENTENCES.found,
          },
        },
      };
    }
    const status: BedrockDevStatus = {
      windows: true,
      folder:
        choice.kind === 'update-bedrock'
          ? {
              kind: 'update-bedrock',
              game: 'store-app',
              folder: choice.folders.comMojang,
              message: choice.message,
            }
          : { kind: 'none', game: null, folder: null, message: choice.message },
    };
    return {
      ok: false,
      failure: failure(
        choice.kind === 'update-bedrock' ? 'update-bedrock' : 'no-folder',
        choice.message,
      ),
      status,
    };
  };

  /** Builds the add-on in the folders layout and writes its packs; never throws. */
  const writePacks = async (
    request: BedrockExportRequest,
  ): Promise<
    | {
        ok: true;
        written: BedrockDevWritten;
        game: BedrockDevStatus['folder']['game'];
        refs: Partial<
          Record<BedrockDevPackRole, { uuid: string; version: readonly [number, number, number] }>
        >;
      }
    | BedrockDevFailure
  > => {
    const place = await folders();
    if (!place.ok) return place.failure;
    const ground = await groundOf(request.targetId).catch(() => null);
    if (ground === null) return failure('no-facts', BEDROCK_DEV_SENTENCES.noFacts);
    const root = await deps.currentRoot();
    const wantsFiles = request.assets.length > 0 || request.packPicture !== undefined;
    if (wantsFiles && root === null) return failure('no-project', BEDROCK_DEV_SENTENCES.noProject);
    let files: readonly { path: string; bytes: Uint8Array }[];
    let recordJson: Json;
    let problems: Problem[];
    try {
      const own = root === null ? null : projectFilesOf(root);
      const assets = own === null ? [] : await readAssets(request.assets, own);
      const packPicture =
        own === null || request.packPicture === undefined
          ? undefined
          : ((await own.read(request.packPicture, BEDROCK_EXPORT_ASSET_MAX_BYTES)) ?? undefined);
      const record = readRecord(request.record as Json | undefined);
      // A test keeps the record's version: only an export moves it.
      const kept =
        request.version === undefined && record !== undefined && request.newUuids !== true
          ? { version: [...record.version] as [number, number, number] }
          : {};
      const input = inputOf(
        { ...request, ...kept, output: 'folders' },
        {
          ground,
          assets,
          msmVersion: deps.msmVersion,
          writeMcstructure: mcstructureWriter(ground),
          ...(packPicture === undefined ? {} : { packPicture }),
          ...(record === undefined ? {} : { record }),
        },
      );
      const result = buildAddon(input);
      files = result.files;
      recordJson = JSON.parse(JSON.stringify(result.record)) as Json;
      problems = [...result.problems].slice(0, 1000);
    } catch (error) {
      if (error instanceof BedrockInputRefused) {
        return failure('too-large', error.message);
      }
      return failure('failed', `The add-on could not be made: ${messageOf(error)}`);
    }
    const types = ground.facts.manifest.modules;
    const roleOf = (manifest: Uint8Array): BedrockDevPackRole | null => {
      try {
        const modules = (JSON.parse(new TextDecoder().decode(manifest)) as { modules?: unknown })
          .modules;
        const type = Array.isArray(modules)
          ? (modules[0] as { type?: unknown } | undefined)?.type
          : undefined;
        if (type === types.behaviour) return 'behaviour';
        if (type === types.resources) return 'resources';
      } catch {
        // Not a manifest MSM wrote: left out.
      }
      return null;
    };
    const packs = bedrockDevPacksFromFolders(files, roleOf);
    const result = await writeBedrockDevPacks(deps.fs, place.folders, packs);
    if (!result.ok) {
      return failure(
        result.code === 'not-writable' ? 'update-bedrock' : 'write-failed',
        result.message,
      );
    }
    const firstTime = !(await deps.settings.bedrockDevHelpShown().catch(() => true));
    const refs: Partial<
      Record<BedrockDevPackRole, { uuid: string; version: readonly [number, number, number] }>
    > = {};
    for (const pack of result.written) refs[pack.role] = { uuid: pack.uuid, version: pack.version };
    return {
      ok: true,
      game: place.status.folder.game,
      refs,
      written: {
        ok: true,
        packs: result.written.map((pack) => ({ role: pack.role, name: pack.name })),
        recordJson,
        firstTime,
        opened: false,
        problems,
      },
    };
  };

  const folderAnswer = async (): Promise<BedrockDevFolderAnswer> => {
    const place = await folders();
    return { ok: true, ...place.status };
  };

  return {
    async status() {
      return (await folders()).status;
    },

    async test(request): Promise<BedrockDevWriteAnswer> {
      const done = await writePacks(request);
      if (!done.ok) return done;
      const link = done.game === 'preview' ? BEDROCK_LINKS.preview : BEDROCK_LINKS.release;
      let opened = true;
      try {
        await deps.openExternal(link);
      } catch {
        opened = false;
      }
      if (done.written.firstTime) await deps.settings.setBedrockDevHelpShown().catch(() => {});
      return { ...done.written, opened };
    },

    async reload(request): Promise<BedrockDevWriteAnswer> {
      const done = await writePacks(request);
      return done.ok ? { ...done.written, firstTime: false } : done;
    },

    async worlds() {
      if (!windows) return failure('not-windows', BEDROCK_DEV_SENTENCES.notWindows);
      worlds.clear();
      const found = (await findBedrockWorldFolders(deps.env, deps.fs)).filter(
        (world) => world.install !== 'store-app',
      );
      const listed: BedrockDevWorld[] = [];
      for (const world of found.slice(0, BEDROCK_DEV_WORLDS_MAX)) {
        const id = `world-${nextWorld}`;
        nextWorld += 1;
        const name = await worldName(deps.fs, world);
        worlds.set(id, { ...world, name });
        listed.push({ id, name, game: world.install === 'preview' ? 'preview' : 'release' });
      }
      return { ok: true, worlds: listed };
    },

    async putInWorld(request): Promise<BedrockDevPutAnswer> {
      const world = worlds.get(request.worldId);
      if (world === undefined) return failure('unknown-world', BEDROCK_DEV_SENTENCES.unknownWorld);
      const { worldId: _worldId, ...exportRequest } = request;
      const done = await writePacks(exportRequest);
      if (!done.ok) return done;
      const readLock =
        deps.readLock ??
        (async (path: string): Promise<Uint8Array | null> => {
          try {
            return new Uint8Array(await readFile(path));
          } catch (error) {
            if ((error as { code?: unknown }).code === 'ENOENT') return null;
            throw error;
          }
        });
      const when = (deps.now ?? (() => new Date()))();
      const lists = await writeBedrockWorldPacks(deps.fs, {
        worldDir: world.path,
        ...(done.refs.behaviour === undefined ? {} : { behaviour: done.refs.behaviour }),
        ...(done.refs.resources === undefined ? {} : { resources: done.refs.resources }),
        backupDir: joinInstallPath(
          deps.msmHome,
          ...BEDROCK_WORLD_BACKUPS,
          safeName(world.folder),
          stamp(when),
        ),
        lock: { platform: deps.env.platform, readFile: readLock },
      });
      if (!lists.ok) return failure(lists.code, lists.message);
      if (done.written.firstTime) await deps.settings.setBedrockDevHelpShown().catch(() => {});
      return {
        ...done.written,
        firstTime: false,
        world: world.name,
        lists: [...lists.written],
        ...(lists.notice === undefined ? {} : { notice: lists.notice }),
      };
    },

    async chooseFolder() {
      if (!windows) return failure('not-windows', BEDROCK_DEV_SENTENCES.notWindows);
      const chosen = await deps.dialogs.pickDirectory({ title: BEDROCK_DEV_SENTENCES.chooseTitle });
      if (chosen === null) return failure('cancelled', 'Nothing was chosen.');
      await deps.settings.setBedrockDevFolder(chosen);
      return folderAnswer();
    },

    async useFoundFolder() {
      await deps.settings.setBedrockDevFolder(null);
      return folderAnswer();
    },
  };
}
