/**
 * Bringing a made-up pack in, end to end, for B1246's tests: the pack zipped into a temporary
 * folder, opened and written by main's real bring-in service run in place (B1240), mapped by
 * B1242's `mapPack`, and the new mod opened by a session over the folder on disk. Every file is
 * MSM's own made-up bytes.
 */

import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMemoryFileSystem, type ProjectFileSystem, type ResourceLocation } from '@msm/core';
import { builtInTargets } from '@msm/targets';
import { strToU8, zipSync } from 'fflate';
import type { BringInJobs } from '../../src/main/bring-in/jobs';
import type { FromBringIn } from '../../src/main/bring-in/protocol';
import { type BringInPort, serveBringIn } from '../../src/main/bring-in/serve';
import {
  type BringInChild,
  type BringInService,
  createBringInService,
} from '../../src/main/platform/bring-in';
import { createScopedFileSystem } from '../../src/main/platform/scoped-fs';
import { readPackFiles } from '../../src/renderer/src/bring-in/add-to-mod';
import {
  type BringInPlan,
  type MapPackOptions,
  mapPack,
} from '../../src/renderer/src/bring-in/map';
import type { SourceRecord } from '../../src/renderer/src/bring-in/source-record';
import { openedForMapping } from '../../src/renderer/src/bring-in/write';
import { builtInPlugins } from '../../src/renderer/src/plugins/built-in';
import { ProjectSession } from '../../src/renderer/src/session/project-session';
import type { BringInOpened } from '../../src/shared/bring-in';
import { fakePlatform, now } from '../session-fixture';
import { type MadeUpFile, mapOptions } from './fixture';

const encoder = new TextEncoder();

/** The bytes of a made-up file. */
export function bytesOf(file: MadeUpFile): Uint8Array {
  if (typeof file === 'string') return encoder.encode(file);
  if (file instanceof Uint8Array) return file;
  return encoder.encode(JSON.stringify(file.json, null, 2));
}

/** A made-up sound: Ogg's signature and MSM's own bytes (copied, never played). */
export function madeUpOgg(): Uint8Array {
  return new Uint8Array([...strToU8('OggS'), 0, 2, ...strToU8('MSM made-up tone')]);
}

/** A folder for a test, and everything made in it, removed by {@link BringInRig.dispose}. */
export interface BringInRig {
  readonly temp: string;
  readonly service: BringInService;
  /** Zips `files` (the pack's root at the zip's root) and opens it through main. */
  openPack(files: Readonly<Record<string, MadeUpFile>>, name?: string): Promise<BringInOpened>;
  /** Maps an opened pack (its files read through main). */
  map(opened: BringInOpened, extra?: Partial<MapPackOptions>): Promise<BringInPlan>;
  /** A session whose file system follows the mod it opens, with main's bring-in service. */
  session(): ProjectSession;
  /** Every file the sessions' save dialog was given (an export's zip), in order. */
  readonly saved: { defaultName: string; data: Uint8Array }[];
  /** A folder for new mods. */
  parent(): Promise<string>;
  /** Every file below a folder, relative, sorted. */
  filesBelow(root: string): Promise<string[]>;
  dispose(): Promise<void>;
}

/** A process run in place: the jobs served over a port, messages passed on the next turn. */
function inPlaceChild(made: BringInJobs[]): BringInChild {
  let toJobs: ((event: { data: never }) => void) | null = null;
  const fromJobs: ((message: FromBringIn) => void)[] = [];
  const port: BringInPort = {
    on: (_event, listener) => {
      toJobs = listener as never;
    },
    postMessage: (message) =>
      setImmediate(() => {
        for (const listener of fromJobs) listener(message);
      }),
  };
  made.push(serveBringIn(port));
  return {
    postMessage: (message) => setImmediate(() => toJobs?.({ data: message as never })),
    onMessage: (listener) => {
      fromJobs.push(listener);
    },
    onExit: () => {},
    kill: () => {},
  };
}

/** A file system that is the scoped one of the root opened last. */
function followingFs(root: () => string | null): ProjectFileSystem {
  const scoped = new Map<string, ProjectFileSystem>();
  const current = (): ProjectFileSystem => {
    const at = root();
    if (at === null) return createMemoryFileSystem();
    let fs = scoped.get(at);
    if (fs === undefined) {
      fs = createScopedFileSystem(at);
      scoped.set(at, fs);
    }
    return fs;
  };
  return {
    readFile: (path) => current().readFile(path),
    writeFile: (path, data) => current().writeFile(path, data),
    readDir: (path) => current().readDir(path),
    exists: (path) => current().exists(path),
    mkdirp: (path) => current().mkdirp(path),
    remove: (path) => current().remove(path),
  };
}

/** Starts a rig in a new temporary folder. */
export async function bringInRig(): Promise<BringInRig> {
  const temp = await mkdtemp(join(tmpdir(), 'msm-b1246-'));
  const made: BringInJobs[] = [];
  const sessions: ProjectSession[] = [];
  const service = createBringInService({
    dialogs: { openFiles: async () => [], pickDirectory: async () => null },
    locations: {
      resolve: async () => ({ locations: [], selected: null, targetMissing: false }) as never,
    },
    managedGameDir: () => null,
    cacheDir: join(temp, 'downloads'),
    start: async () => inPlaceChild(made),
  });
  let packs = 0;
  let parents = 0;
  const saved: { defaultName: string; data: Uint8Array }[] = [];
  return {
    temp,
    service,
    saved,
    async openPack(files, name = 'Made-up pack.zip') {
      packs += 1;
      const folder = join(temp, `pack-${packs}`);
      await mkdir(folder);
      const path = join(folder, name);
      const input: Record<string, Uint8Array> = {};
      for (const [at, file] of Object.entries(files)) input[at] = bytesOf(file);
      await writeFile(path, zipSync(input, { level: 1 }));
      const answer = await service.open({ source: { type: 'path', path } });
      if (!answer.ok) throw new Error(`The made-up pack did not open: ${answer.reason}`);
      return answer.opened;
    },
    async map(opened, extra = {}) {
      const read = async (path: string): Promise<Uint8Array> => {
        const got = await readPackFiles(service, opened.handle, [path]);
        const bytes = got.files.get(path);
        if (bytes === undefined) throw new Error(got.failed[0]?.message ?? `No file ${path}`);
        return bytes;
      };
      return mapPack(openedForMapping(opened), read, await mapOptions(extra));
    },
    session() {
      let root: string | null = null;
      const { platform } = fakePlatform(createMemoryFileSystem());
      const save = platform.dialogs.saveFile;
      platform.dialogs.saveFile = async (request) => {
        saved.push({ defaultName: request.defaultName, data: request.data });
        return save(request);
      };
      const session = new ProjectSession(
        {
          ...platform,
          project: {
            ...platform.project,
            openRoot: async (path) => {
              root = path;
              return { ok: true };
            },
            createRoot: async (path) => {
              root = path;
              return { ok: true };
            },
            currentRoot: async () => root,
          },
          fs: followingFs(() => root),
          bringIn: { ...service, onProgress: service.onProgress },
        },
        { plugins: builtInPlugins, targets: builtInTargets, now },
      );
      sessions.push(session);
      return session;
    },
    async parent() {
      parents += 1;
      const folder = join(temp, `mods-${parents}`);
      await mkdir(folder);
      return folder;
    },
    async filesBelow(root) {
      const out: string[] = [];
      const walk = async (dir: string, prefix: string): Promise<void> => {
        for (const entry of await readdir(dir, { withFileTypes: true })) {
          const rel = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
          if (entry.isDirectory()) await walk(join(dir, entry.name), rel);
          else out.push(rel);
        }
      };
      await walk(root, '');
      return out.sort();
    },
    async dispose() {
      // An undo puts a removed asset back by moving its bytes out of the trash after the step
      // (the session queues the move, it does not block the command). Wait for those moves, or
      // a restore still writing makes removing the folder fail with ENOTEMPTY under load.
      for (const session of sessions) {
        let pending: Promise<void>;
        do {
          pending = session.flushAssetFiles();
          await pending;
        } while (pending !== session.flushAssetFiles());
        session.dispose();
      }
      service.dispose();
      for (const jobs of made.splice(0)) await jobs.closeAll();
      await rm(temp, { recursive: true, force: true });
    },
  };
}

/** A made-up source record (D13): MSM's own words, the pack's real SHA-512 not needed. */
export function madeUpSource(fileName = 'Made-up pack.zip'): SourceRecord {
  return {
    name: 'Made-up pack',
    authors: ['MSM tests'],
    licence: { id: 'MIT', name: 'MIT License' },
    sha512: 'a'.repeat(128),
    fileName,
    kind: 'datapack',
    broughtIn: '2026-12-11T00:00:00.000Z',
  };
}

/** The plugins a new mod lists, as `session.newProject` lists them. */
export function newModPlugins(): string[] {
  return builtInPlugins
    .filter((plugin) => (plugin.contributes.elementKinds ?? []).length > 0)
    .map((plugin) => plugin.id);
}

/** Reads a file of a folder as text. */
export async function textAt(root: string, path: string): Promise<string> {
  return readFile(join(root, ...path.split('/')), 'utf8');
}

/** An element of the open project by id and kind. */
export function elementIn(session: ProjectSession, id: string, kind: string) {
  return session.snapshot.project?.namespaces
    .flatMap((namespace) => namespace.elements)
    .find((element) => element.id === (id as ResourceLocation) && element.kind === kind);
}
