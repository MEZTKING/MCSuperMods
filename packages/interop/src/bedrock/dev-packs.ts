/**
 * Writing an add-on's two packs as folders into Bedrock's development pack folders (ADR 0160
 * D5 and its amendment, B1430), where Bedrock reads them each time a world is opened, without a
 * version change.
 *
 * - Each pack's folder is named from its manifest's header name, made safe for Windows, or from
 *   the name the caller gives (B1434: MSM's manifests name a language key, `pack.name`).
 * - MSM replaces only its own earlier folders, found by the manifest header's UUID; a folder of
 *   another add-on is never touched, so a name it holds is passed over for `<name> (2)`.
 * - A pack is built in `<folder>/.msm-staging/<id>/` (the stamp of ADR 0133's staging first)
 *   and moved into place with one rename; an earlier folder of the same name is moved aside
 *   first and moved back if the move fails. Bedrock skips the staging folder: it has no
 *   `manifest.json` at its top.
 * - Every path stays inside the chosen folder: file paths are checked segment by segment, and
 *   an earlier folder whose real path leaves the development folder is refused.
 *
 * Everything goes through the injected {@link InstallFileSystem}; `rename` is required. Never
 * throws: the answer is a {@link BedrockDevPacksResult}.
 *
 * @packageDocumentation
 */

import { isAbsoluteInstallPath, isPathInside, isSafeSegment } from '../launchers/paths';
import { type InstallFileSystem, joinInstallPath } from '../minecraft-install/fs';
import { BEDROCK_UPDATE_SENTENCE, type BedrockDevFolders } from './locations';

/** Which development folder a pack goes to. */
export type BedrockDevPackRole = 'behaviour' | 'resources';

/** One pack of an add-on: its files by path inside the pack, `manifest.json` among them. */
export interface BedrockDevPack {
  role: BedrockDevPackRole;
  /**
   * The folder's name, made safe for Windows; the manifest header's name when absent (B1434:
   * an MSM add-on's header names a language key, so its export folder's name is given).
   */
  name?: string;
  files: readonly { path: string; bytes: Uint8Array }[];
}

/** A pack written into a development folder. */
export interface BedrockDevPackWritten {
  role: BedrockDevPackRole;
  /** The pack folder's absolute path. */
  folder: string;
  /** Its name inside the development folder. */
  name: string;
  /** The manifest header's UUID, as written in the manifest. */
  uuid: string;
  /** The manifest header's version. */
  version: readonly [number, number, number];
  /** MSM's earlier folders of this pack that were replaced or removed, absolute and sorted. */
  replaced: readonly string[];
}

/** Why {@link writeBedrockDevPacks} wrote nothing (more). */
export type BedrockDevPackErrorCode =
  /** The file system cannot move a folder in one step. */
  | 'no-rename'
  /** The development folder is not an absolute path. */
  | 'not-absolute'
  /** The Store app's old game: too old for the add-on. */
  | 'not-writable'
  /** A pack has no `manifest.json`, or its header has no UUID or version. */
  | 'bad-manifest'
  /** A file's path would leave its pack folder. */
  | 'unsafe-path'
  /** An earlier folder of this pack leads outside the development folder. */
  | 'outside-folder'
  /** Every name from `<name>` to `<name> (99)` is taken by other add-ons. */
  | 'no-free-name'
  /** A file call failed. */
  | 'write-failed';

/** What {@link writeBedrockDevPacks} answers. It never throws. */
export type BedrockDevPacksResult =
  | { ok: true; written: readonly BedrockDevPackWritten[] }
  | {
      ok: false;
      code: BedrockDevPackErrorCode;
      /** One plain sentence. */
      message: string;
      /** The packs written before the refusal, in order. */
      written: readonly BedrockDevPackWritten[];
    };

/** The staging folder's name inside a development folder (as ADR 0133's staging). */
export const BEDROCK_DEV_STAGING_FOLDER = '.msm-staging';
/** The stamp written first into every staging folder. */
export const BEDROCK_DEV_STAGING_STAMP = '.msm-managed.json';
/** The manifest at a pack's top. */
export const BEDROCK_MANIFEST_FILE = 'manifest.json';
/** The longest pack folder name MSM makes, before any ` (2)`. */
export const BEDROCK_DEV_NAME_MAX = 64;

const STAGING_ID = /^[A-Za-z0-9-]{1,64}$/;
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$/i;

class DevPackError extends Error {
  readonly code: BedrockDevPackErrorCode;
  constructor(code: BedrockDevPackErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

/** What a manifest's header says, read strictly (MSM writes plain JSON). */
interface Header {
  name: string;
  uuid: string;
  version: [number, number, number];
}

function versionOf(value: unknown): [number, number, number] | null {
  const parts = typeof value === 'string' ? value.split('.').map((part) => Number(part)) : value;
  if (!Array.isArray(parts) || parts.length !== 3) return null;
  if (!parts.every((part) => typeof part === 'number' && Number.isInteger(part) && part >= 0)) {
    return null;
  }
  return [parts[0], parts[1], parts[2]] as [number, number, number];
}

/** The header of a manifest's bytes, or `null` when it is not one MSM can read. */
export function readBedrockManifestHeader(bytes: Uint8Array): Header | null {
  let value: unknown;
  try {
    let text = new TextDecoder('utf-8').decode(bytes);
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null) return null;
  const header = (value as { header?: unknown }).header;
  if (typeof header !== 'object' || header === null) return null;
  const { name, uuid, version } = header as { name?: unknown; uuid?: unknown; version?: unknown };
  const parsed = versionOf(version);
  if (typeof uuid !== 'string' || uuid === '' || parsed === null) return null;
  return { name: typeof name === 'string' ? name : '', uuid, version: parsed };
}

/**
 * A pack folder's name from its manifest's name, safe on Windows: no `<>:"/\|?*` or control
 * characters, no trailing dot or space, not a reserved device name, at most
 * {@link BEDROCK_DEV_NAME_MAX} characters; `MSM behaviour pack` or `MSM resource pack` when
 * nothing is left.
 */
export function safeBedrockPackFolderName(name: string, role: BedrockDevPackRole): string {
  let safe = '';
  for (const char of name) {
    const code = char.codePointAt(0) ?? 0;
    safe += code < 0x20 || code === 0x7f || '<>:"/\\|?*'.includes(char) ? ' ' : char;
  }
  safe = safe.replace(/\s+/g, ' ').trim();
  safe = [...safe].slice(0, BEDROCK_DEV_NAME_MAX).join('');
  safe = safe.replace(/[. ]+$/, '');
  if (WINDOWS_RESERVED.test(safe)) safe = `${safe} pack`;
  if (safe === '' || !isSafeSegment(safe)) {
    return role === 'behaviour' ? 'MSM behaviour pack' : 'MSM resource pack';
  }
  return safe;
}

/** A pack file's path as safe segments, or `null` when it would leave the pack folder. */
function safeSegments(path: string): string[] | null {
  if (path === '' || path.includes('\\') || path.startsWith('/') || isAbsoluteInstallPath(path)) {
    return null;
  }
  const segments = path.split('/');
  if (!segments.every((segment) => isSafeSegment(segment))) return null;
  return segments;
}

function sameUuid(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

async function listFolders(fs: InstallFileSystem, dir: string): Promise<string[]> {
  try {
    return (await fs.readDir(dir))
      .filter((entry) => entry.kind === 'directory')
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b, 'en'));
  } catch {
    return [];
  }
}

async function headerAt(fs: InstallFileSystem, folder: string): Promise<Header | null> {
  const path = joinInstallPath(folder, BEDROCK_MANIFEST_FILE);
  try {
    if (!(await fs.exists(path))) return null;
    return readBedrockManifestHeader(await fs.readFile(path));
  } catch {
    return null;
  }
}

async function realOr(fs: InstallFileSystem, path: string): Promise<string> {
  return fs.realpath === undefined ? path : fs.realpath(path);
}

async function isStamped(fs: InstallFileSystem, dir: string): Promise<boolean> {
  try {
    const parsed: unknown = JSON.parse(
      new TextDecoder().decode(await fs.readFile(joinInstallPath(dir, BEDROCK_DEV_STAGING_STAMP))),
    );
    return (
      typeof parsed === 'object' &&
      parsed !== null &&
      (parsed as { generator?: unknown }).generator === 'MCSuperMods' &&
      (parsed as { staging?: unknown }).staging === true
    );
  } catch {
    return false;
  }
}

/** Removes the staging folders an earlier run left (those with the stamp), then the empty root. */
async function clearStaging(fs: InstallFileSystem, devDir: string): Promise<void> {
  const root = joinInstallPath(devDir, BEDROCK_DEV_STAGING_FOLDER);
  for (const name of await listFolders(fs, root)) {
    const dir = joinInstallPath(root, name);
    if (STAGING_ID.test(name) && (await isStamped(fs, dir))) await fs.remove(dir);
  }
  try {
    if ((await fs.exists(root)) && (await fs.readDir(root)).length === 0) await fs.remove(root);
  } catch {
    // Left as it is.
  }
}

function sentence(code: BedrockDevPackErrorCode, detail = ''): string {
  switch (code) {
    case 'no-rename':
      return 'MSM cannot move folders here, so it did not write the packs.';
    case 'not-absolute':
      return 'The development folder must be a full path.';
    case 'not-writable':
      return BEDROCK_UPDATE_SENTENCE;
    case 'bad-manifest':
      return `The ${detail} pack has no manifest MSM can read, so it was not written.`;
    case 'unsafe-path':
      return `The file ${detail} would land outside its pack folder, so the pack was not written.`;
    case 'outside-folder':
      return `MSM's earlier folder ${detail} leads outside the development folder, so MSM left it alone and wrote nothing.`;
    case 'no-free-name':
      return `Every name for the folder ${detail} is taken by other packs.`;
    case 'write-failed':
      return `A file could not be written in the development folder: ${detail}`;
  }
}

async function writeOne(
  fs: InstallFileSystem & Required<Pick<InstallFileSystem, 'rename'>>,
  devDir: string,
  pack: BedrockDevPack,
  stagingId: string,
): Promise<BedrockDevPackWritten> {
  const label = pack.role === 'behaviour' ? 'behaviour' : 'resource';
  const manifest = pack.files.find((file) => file.path === BEDROCK_MANIFEST_FILE);
  const header = manifest === undefined ? null : readBedrockManifestHeader(manifest.bytes);
  if (header === null) throw new DevPackError('bad-manifest', sentence('bad-manifest', label));
  const files: { segments: string[]; bytes: Uint8Array }[] = [];
  for (const file of pack.files) {
    const segments = safeSegments(file.path);
    if (segments === null)
      throw new DevPackError('unsafe-path', sentence('unsafe-path', file.path));
    files.push({ segments, bytes: file.bytes });
  }

  await fs.mkdirp(devDir);
  await clearStaging(fs, devDir);
  const realDev = await realOr(fs, devDir);

  // MSM's earlier folders of this pack, by the manifest header's UUID.
  const ours: string[] = [];
  for (const name of await listFolders(fs, devDir)) {
    if (name === BEDROCK_DEV_STAGING_FOLDER) continue;
    const folder = joinInstallPath(devDir, name);
    const earlier = await headerAt(fs, folder);
    if (earlier === null || !sameUuid(earlier.uuid, header.uuid)) continue;
    if (!isPathInside(realDev, await realOr(fs, folder))) {
      throw new DevPackError('outside-folder', sentence('outside-folder', name));
    }
    ours.push(name);
  }

  const wanted = safeBedrockPackFolderName(pack.name ?? header.name, pack.role);
  let name: string | undefined;
  for (let n = 1; n <= 99 && name === undefined; n++) {
    const candidate = n === 1 ? wanted : `${wanted} (${n})`;
    if (ours.includes(candidate) || !(await fs.exists(joinInstallPath(devDir, candidate)))) {
      name = candidate;
    }
  }
  if (name === undefined) throw new DevPackError('no-free-name', sentence('no-free-name', wanted));

  const target = joinInstallPath(devDir, name);
  const root = joinInstallPath(devDir, BEDROCK_DEV_STAGING_FOLDER);
  const staging = joinInstallPath(root, stagingId);
  const staged = joinInstallPath(staging, 'pack');
  const aside = joinInstallPath(staging, 'earlier');
  await fs.mkdirp(staging);
  try {
    await fs.writeFile(
      joinInstallPath(staging, BEDROCK_DEV_STAGING_STAMP),
      new TextEncoder().encode(`${JSON.stringify({ generator: 'MCSuperMods', staging: true })}\n`),
    );
    await fs.mkdirp(staged);
    for (const file of files) {
      const path = joinInstallPath(staged, ...file.segments);
      if (!isPathInside(staged, path)) {
        throw new DevPackError('unsafe-path', sentence('unsafe-path', file.segments.join('/')));
      }
      if (file.segments.length > 1) {
        await fs.mkdirp(joinInstallPath(staged, ...file.segments.slice(0, -1)));
      }
      await fs.writeFile(path, file.bytes);
    }
    const replacing = ours.includes(name);
    if (replacing) await fs.rename(target, aside);
    try {
      await fs.rename(staged, target);
    } catch (error) {
      if (replacing) await fs.rename(aside, target);
      throw error;
    }
  } finally {
    await fs.remove(staging);
    try {
      if ((await fs.readDir(root)).length === 0) await fs.remove(root);
    } catch {
      // Already gone.
    }
  }
  // MSM's earlier folders under other names (the pack was renamed) go once the new one is in.
  for (const earlier of ours) {
    if (earlier !== name) await fs.remove(joinInstallPath(devDir, earlier));
  }
  return {
    role: pack.role,
    folder: target,
    name,
    uuid: header.uuid,
    version: header.version,
    replaced: ours.map((earlier) => joinInstallPath(devDir, earlier)).sort(),
  };
}

/**
 * Writes each pack into its development folder (behaviour packs into
 * {@link BedrockDevFolders.behaviour}, resource packs into {@link BedrockDevFolders.resources}),
 * one after another. A refusal stops before the pack it concerns; the packs written before it
 * are in the answer.
 *
 * @param stagingIds - Staging ids to use in order (tests); random UUIDs otherwise.
 */
export async function writeBedrockDevPacks(
  fs: InstallFileSystem,
  folders: Pick<BedrockDevFolders, 'behaviour' | 'resources' | 'writable'>,
  packs: readonly BedrockDevPack[],
  stagingIds: readonly string[] = [],
): Promise<BedrockDevPacksResult> {
  const written: BedrockDevPackWritten[] = [];
  const refuse = (
    code: BedrockDevPackErrorCode,
    message = sentence(code),
  ): BedrockDevPacksResult => ({
    ok: false,
    code,
    message,
    written,
  });
  if (!folders.writable) return refuse('not-writable');
  if (fs.rename === undefined) return refuse('no-rename');
  const renaming = fs as InstallFileSystem & Required<Pick<InstallFileSystem, 'rename'>>;
  for (const [index, pack] of packs.entries()) {
    const devDir = pack.role === 'behaviour' ? folders.behaviour : folders.resources;
    if (!isAbsoluteInstallPath(devDir)) return refuse('not-absolute');
    const id = stagingIds[index] ?? crypto.randomUUID();
    if (!STAGING_ID.test(id)) return refuse('write-failed', sentence('write-failed', id));
    try {
      written.push(await writeOne(renaming, devDir, pack, id));
    } catch (error) {
      if (error instanceof DevPackError) return refuse(error.code, error.message);
      const detail = error instanceof Error ? error.message : String(error);
      return refuse('write-failed', sentence('write-failed', detail));
    }
  }
  return { ok: true, written };
}

/**
 * The packs of an add-on written as folders (the export's `folders` output: `<folder>/<path>`),
 * grouped by their top folder, which names the pack's folder; files at the top (the report) are
 * left out. The role is given by `roleOf` from each pack's manifest bytes (the caller asks the
 * facts' module types).
 */
export function bedrockDevPacksFromFolders(
  files: readonly { path: string; bytes: Uint8Array }[],
  roleOf: (manifest: Uint8Array) => BedrockDevPackRole | null,
): BedrockDevPack[] {
  const groups = new Map<string, { path: string; bytes: Uint8Array }[]>();
  for (const file of files) {
    const slash = file.path.indexOf('/');
    if (slash <= 0) continue;
    const top = file.path.slice(0, slash);
    const inside = groups.get(top) ?? [];
    inside.push({ path: file.path.slice(slash + 1), bytes: file.bytes });
    groups.set(top, inside);
  }
  const packs: BedrockDevPack[] = [];
  for (const top of [...groups.keys()].sort((a, b) => a.localeCompare(b, 'en'))) {
    const inside = groups.get(top) ?? [];
    const manifest = inside.find((file) => file.path === BEDROCK_MANIFEST_FILE);
    const role = manifest === undefined ? null : roleOf(manifest.bytes);
    if (role !== null) packs.push({ role, name: top, files: inside });
  }
  return packs;
}
