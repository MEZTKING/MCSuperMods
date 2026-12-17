/**
 * Main's half of working together (ADR 0162 D1, D2, D6, D7, D-i; B1475): the `together:*`
 * answers. Refusals are one sentence, never a path or a password. Loaded on first use by
 * `platform/together.ts`.
 *
 * @packageDocumentation
 */

import { createHash, randomBytes } from 'node:crypto';
import { type FileHandle, mkdir, open, readFile, rename, rm } from 'node:fs/promises';
import { userInfo } from 'node:os';
import { dirname, join } from 'node:path';
import type { RootResult } from '../../shared/platform';
import {
  TOGETHER_SENTENCES,
  type TogetherBytesBegin,
  type TogetherBytesEnd,
  type TogetherFailure,
  type TogetherPlatform,
  type TogetherProblemCode,
  type TogetherRole,
  type TogetherSettingsView,
} from '../../shared/together';
import { createScopedFileSystem, PathEscapeError } from '../platform/scoped-fs';
import {
  TOGETHER_ASSET_MAX_BYTES,
  TOGETHER_CHUNK_MAX_BYTES,
  TOGETHER_JOIN_MAX_BYTES,
  TOGETHER_MESSAGE_MAX_BYTES,
  TOGETHER_OPEN_RECEIVES_MAX,
  TOGETHER_SESSIONS_MAX,
  TOGETHER_STUN_DEFAULT,
  TOGETHER_UNDO_PREFIX,
} from '../platform/together-facts';
import {
  containedPath,
  copyModFiles,
  deleteSessionFolder,
  type IsAlive,
  incomingFolder,
  isAlive,
  isAssetPath,
  isModJsonPath,
  makeSessionFolder,
  sweepTogetherFolders,
  type TogetherOwner,
  thisOwner,
  togetherRoot,
  workingFolder,
} from './folders';
import { type RelayPasswordSource, relayPasswordStoreOf } from './password';
import {
  applyTogetherPatch,
  cleanTogetherName,
  createTogetherSettingsStore,
  type TogetherStoredSettings,
  togetherLinkConfig,
} from './settings';

/** The project service the working folder is opened with (main's `platform.project`). */
export interface TogetherProject {
  currentRoot(): Promise<string | null>;
  openGuestRoot(path: string): Promise<RootResult>;
  isGuestRoot(root: string): boolean;
  closeRoot(): Promise<void>;
}

/** What the service needs. */
export interface TogetherDeps {
  /** The MSM home directory (the settings, the password and the sessions' folders). */
  msmHome: string;
  /** Where the relay's password is kept. */
  password: RelayPasswordSource;
  /** The e2e seam `MSM_E2E_TOGETHER`: no ICE servers at all, whatever the settings say. */
  e2e?: boolean;
  project: TogetherProject;
  /** Asks for a folder (Keep a copy…); through the e2e hooks in end-to-end runs. */
  pickDirectory(options: { title: string; mustBeEmpty: boolean }): Promise<string | null>;
  /** This process as a folder's owner (tests). */
  owner?: TogetherOwner;
  /** Whether a process runs (tests). */
  alive?: IsAlive;
  /** The computer's user name, the shown name's default (tests; `os.userInfo()` by default). */
  userName?: () => string;
  /** The e2e seam's autosave time in milliseconds (`MSM_E2E_TOGETHER_AUTOSAVE_MS`); e2e only. */
  e2eAutosaveMs?: number;
  /** Where a failure's cause is written for a developer; never a password. */
  log?: (message: string) => void;
}

/** The service: the platform's calls, the start sweep and letting go when the app quits. */
export interface TogetherService extends TogetherPlatform {
  /** Deletes the folders of sessions that are gone (ADR 0162 E7); answers the names deleted. */
  sweep(): Promise<string[]>;
  /** Ends every session of this run (the app quits). */
  dispose(): Promise<void>;
}

/** Thrown inside the service to answer a refusal. */
class Refusal extends Error {
  readonly code: TogetherProblemCode;
  constructor(code: TogetherProblemCode) {
    super(TOGETHER_SENTENCES[code]);
    this.code = code;
  }
}

function failure(code: TogetherProblemCode): TogetherFailure {
  return { ok: false, code, message: TOGETHER_SENTENCES[code] };
}

/** One session this run began. */
interface Session {
  id: string;
  role: TogetherRole;
  /** The receives open now, by handle. */
  receives: Set<string>;
  /** Bytes a guest's working folder took in (the join's limit). */
  taken: number;
  /** Whether its folder under `<msmHome>/together/` was made. */
  folder: boolean;
}

/** One file's bytes being received. */
interface Receive {
  handle: string;
  session: Session;
  request: TogetherBytesBegin;
  file: FileHandle;
  temp: string;
  hash: ReturnType<typeof createHash>;
  received: number;
}

/** Creates the service. */
export function createTogetherService(deps: TogetherDeps): TogetherService {
  const owner = deps.owner ?? thisOwner();
  const alive = deps.alive ?? isAlive;
  const log = deps.log ?? ((message: string) => console.warn(`[together] ${message}`));
  const settingsStore = createTogetherSettingsStore(deps.msmHome);
  const passwords = relayPasswordStoreOf(deps.password);
  const sessions = new Map<string, Session>();
  const receives = new Map<string, Receive>();

  /**
   * The shown name when none is saved (ADR 0163 D8, ADR 0162 F13; B1497): the computer's user
   * name, cleaned as a saved one is, or `''` when it cannot be read or shown. It is only answered
   * to the window, which fills the name field with it; nothing is saved until the person changes
   * it, and it travels only as the name they invite with.
   */
  const defaultName = (): string => {
    try {
      return cleanTogetherName((deps.userName ?? (() => userInfo().username))()) ?? '';
    } catch {
      return '';
    }
  };

  const view = async (stored?: TogetherStoredSettings): Promise<TogetherSettingsView> => {
    const settings = stored ?? (await settingsStore.read());
    return {
      name: settings.name === '' ? defaultName() : settings.name,
      stun: settings.stun,
      stunDefault: TOGETHER_STUN_DEFAULT,
      relay: settings.relay === null ? null : { ...settings.relay },
      relayPassword: await passwords.status(),
      ...(deps.e2e === true && deps.e2eAutosaveMs !== undefined
        ? { autosaveMs: deps.e2eAutosaveMs }
        : {}),
    };
  };

  /** Runs a call, answering a refusal or an unexpected error in words. */
  const run = async <T>(what: string, body: () => Promise<T>): Promise<T | TogetherFailure> => {
    try {
      return await body();
    } catch (error) {
      if (error instanceof Refusal) return failure(error.code);
      if (error instanceof PathEscapeError) return failure('bad-path');
      // The cause's own words only: nothing here holds a password.
      log(`${what} failed: ${error instanceof Error ? error.message : String(error)}`);
      return failure('failed');
    }
  };

  const session = (sessionId: string, role?: TogetherRole): Session => {
    const found = sessions.get(sessionId);
    if (found === undefined) throw new Refusal('no-session');
    if (role !== undefined && found.role !== role) throw new Refusal('no-session');
    return found;
  };

  const ensureFolder = async (found: Session): Promise<void> => {
    if (found.folder) return;
    await makeSessionFolder(deps.msmHome, found.id, owner);
    found.folder = true;
  };

  /** Whether the open mod is `found`'s working folder (a guest's) or a mod of its own (a host's). */
  const openRootFor = async (found: Session): Promise<string> => {
    const root = await deps.project.currentRoot();
    if (root === null) throw new Refusal('no-project');
    const guest = deps.project.isGuestRoot(root);
    if (found.role === 'host' ? guest : !guest || root !== workingFolder(deps.msmHome, found.id)) {
      throw new Refusal('no-project');
    }
    return root;
  };

  const closeReceive = async (receive: Receive): Promise<void> => {
    receives.delete(receive.handle);
    receive.session.receives.delete(receive.handle);
    await receive.file.close().catch(() => undefined);
    await rm(receive.temp, { force: true });
  };

  const endSession = async (found: Session): Promise<void> => {
    for (const handle of [...found.receives]) {
      const receive = receives.get(handle);
      if (receive !== undefined) await closeReceive(receive);
    }
    sessions.delete(found.id);
    if (found.role === 'guest') {
      const root = await deps.project.currentRoot();
      if (root !== null && root === workingFolder(deps.msmHome, found.id)) {
        await deps.project.closeRoot();
      }
    }
    await deleteSessionFolder(deps.msmHome, found.id);
  };

  /** Puts a checked file in place: renamed into a working folder, or staged in the open mod. */
  const finish = async (receive: Receive): Promise<TogetherBytesEnd> => {
    const { request, session: found, temp } = receive;
    if (request.mode === 'place') {
      const target = await containedPath(workingFolder(deps.msmHome, found.id), request.path);
      await mkdir(dirname(target), { recursive: true });
      await rename(temp, target);
      return { ok: true, path: request.path };
    }
    const root = await openRootFor(found);
    const fs = createScopedFileSystem(root);
    const bytes = new Uint8Array(await readFile(temp));
    const dir = `${TOGETHER_UNDO_PREFIX}${randomBytes(8).toString('hex')}`;
    const before = (await fs.exists(request.path)) ? `${dir}/before` : null;
    if (before !== null) await fs.writeFile(before, await fs.readFile(request.path));
    await fs.writeFile(`${dir}/after`, bytes);
    await rm(temp, { force: true });
    return { ok: true, effect: { file: request.path, before, after: `${dir}/after` } };
  };

  return {
    settings: () => view(),
    setSettings: (patch) =>
      run('Changing the settings', async () => {
        const next = applyTogetherPatch(await settingsStore.read(), patch);
        if (next === 'relay') throw new Refusal('relay');
        if (next === 'name') throw new Refusal('failed');
        await settingsStore.write(next);
        return { ok: true as const, settings: await view(next) };
      }),
    setRelayPassword: (request) =>
      run('Keeping the relay password', async () => {
        if (request.password.trim() === '') throw new Refusal('relay');
        await passwords.set(request.password);
        return { ok: true as const, settings: await view() };
      }),
    clearRelayPassword: async () => {
      await passwords.clear();
      return view();
    },
    async begin(request) {
      if (sessions.size >= TOGETHER_SESSIONS_MAX) {
        throw new Error('Too many sessions of working together at once.');
      }
      const id = randomBytes(16).toString('hex');
      sessions.set(id, { id, role: request.role, receives: new Set(), taken: 0, folder: false });
      return { sessionId: id };
    },
    link: (request) =>
      run('Starting a link', async () => {
        session(request.sessionId);
        const settings = await settingsStore.read();
        const password = deps.e2e === true ? null : await passwords.read();
        const config = togetherLinkConfig(settings, password, { e2e: deps.e2e === true });
        if (config === 'relay') throw new Refusal('relay');
        return { ok: true as const, config };
      }),
    async end(request) {
      const found = sessions.get(request.sessionId);
      if (found !== undefined) await endSession(found);
    },
    folderCreate: (request) =>
      run('Making the working folder', async () => {
        const found = session(request.sessionId, 'guest');
        const folder = workingFolder(deps.msmHome, found.id);
        const root = await deps.project.currentRoot();
        if (root !== null && root === folder) await deps.project.closeRoot();
        await ensureFolder(found);
        await rm(folder, { recursive: true, force: true });
        await mkdir(folder, { recursive: true });
        found.taken = 0;
        return { ok: true as const };
      }),
    folderWrite: (request) =>
      run('Writing the working folder', async () => {
        const found = session(request.sessionId, 'guest');
        if (!isModJsonPath(request.path)) throw new Refusal('bad-path');
        const size = request.data.byteLength;
        if (size > TOGETHER_MESSAGE_MAX_BYTES || found.taken + size > TOGETHER_JOIN_MAX_BYTES) {
          throw new Refusal('too-large');
        }
        await ensureFolder(found);
        const folder = workingFolder(deps.msmHome, found.id);
        await mkdir(folder, { recursive: true });
        await createScopedFileSystem(folder).writeFile(request.path, request.data);
        found.taken += size;
        return { ok: true as const };
      }),
    async folderOpen(request) {
      const found = sessions.get(request.sessionId);
      if (found === undefined || found.role !== 'guest' || !found.folder) {
        return { ok: false, reason: TOGETHER_SENTENCES['no-session'] };
      }
      return deps.project.openGuestRoot(workingFolder(deps.msmHome, found.id));
    },
    bytesBegin: (request) =>
      run('Receiving a file', async () => {
        const found = session(request.sessionId);
        if (!isAssetPath(request.path)) throw new Refusal('bad-path');
        if (request.mode === 'place' && found.role !== 'guest') throw new Refusal('no-project');
        if (request.size > TOGETHER_ASSET_MAX_BYTES) throw new Refusal('too-large');
        if (found.receives.size >= TOGETHER_OPEN_RECEIVES_MAX) throw new Refusal('too-large');
        if (request.mode === 'place') {
          if (found.taken + request.size > TOGETHER_JOIN_MAX_BYTES) throw new Refusal('too-large');
          // Checked now, so a path that leads outside is refused before any byte is taken.
          await containedPath(workingFolder(deps.msmHome, found.id), request.path);
        } else {
          const root = await openRootFor(found);
          await containedPath(root, request.path);
        }
        await ensureFolder(found);
        const folder = incomingFolder(deps.msmHome, found.id);
        await mkdir(folder, { recursive: true });
        const handle = randomBytes(12).toString('hex');
        const temp = join(folder, `${handle}.part`);
        const file = await open(temp, 'wx');
        if (request.mode === 'place') found.taken += request.size;
        found.receives.add(handle);
        receives.set(handle, {
          handle,
          session: found,
          request: { ...request },
          file,
          temp,
          hash: createHash('sha256'),
          received: 0,
        });
        return { ok: true as const, handle };
      }),
    bytesChunk: (request) =>
      run('Receiving a file', async () => {
        const receive = receives.get(request.handle);
        if (receive === undefined) throw new Refusal('no-session');
        const size = request.data.byteLength;
        if (size > TOGETHER_CHUNK_MAX_BYTES || receive.received + size > receive.request.size) {
          await closeReceive(receive);
          throw new Refusal('too-large');
        }
        await receive.file.write(request.data);
        receive.hash.update(request.data);
        receive.received += size;
        return { ok: true as const };
      }),
    bytesEnd: (request) =>
      run('Receiving a file', async () => {
        const receive = receives.get(request.handle);
        if (receive === undefined) throw new Refusal('no-session');
        receives.delete(receive.handle);
        receive.session.receives.delete(receive.handle);
        await receive.file.close();
        const whole =
          receive.received === receive.request.size &&
          receive.hash.digest('hex') === receive.request.sha256;
        if (!whole) {
          await rm(receive.temp, { force: true });
          throw new Refusal('hash');
        }
        try {
          return await finish(receive);
        } finally {
          await rm(receive.temp, { force: true });
        }
      }),
    async bytesAbort(request) {
      const receive = receives.get(request.handle);
      if (receive !== undefined) await closeReceive(receive);
    },
    keepCopy: (request) =>
      run('Keeping a copy', async () => {
        const found = session(request.sessionId, 'guest');
        if (!found.folder) throw new Refusal('no-session');
        const picked = await deps.pickDirectory({ title: 'Keep a copy', mustBeEmpty: true });
        if (picked === null) throw new Refusal('cancelled');
        // Never inside the sessions' folders, which are deleted when a session ends.
        const root = togetherRoot(deps.msmHome);
        if (picked === root || picked.startsWith(`${root}/`) || picked.startsWith(`${root}\\`)) {
          throw new Refusal('not-empty');
        }
        if (!(await copyModFiles(workingFolder(deps.msmHome, found.id), picked))) {
          throw new Refusal('not-empty');
        }
        return { ok: true as const, root: picked };
      }),
    sweep: () => sweepTogetherFolders(deps.msmHome, owner, alive),
    async dispose() {
      for (const found of [...sessions.values()]) {
        try {
          await endSession(found);
        } catch {
          // The next start's sweep deletes what is left.
        }
      }
    },
  };
}
