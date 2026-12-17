/**
 * The jobs of the bring-in process (ADR 0151 D2, D7 and D10; B1240): open a zip, a jar or a
 * folder with `@msm/interop`'s pack reader, name what it is, read its `pack.mcmeta`, a mod's
 * description and the Mixin classes' targets (class files read for their names only), answer
 * files for **Add to my open mod**, and write a new mod's folder from the review's plan. A
 * Bedrock pack or add-on opens too (ADR 0151 R4, B1260: `./bedrock.ts`), a `.mcpack` inside an
 * add-on read one level deep.
 *
 * Pure code and Node: no `electron` and no `platform/` module, so a test runs every job in its
 * own process. Brought-in files are untrusted: every limit of D2 holds (`@msm/interop`'s
 * `PACK_LIMITS`), nested archives are listed and never opened, and nothing is run.
 *
 * @packageDocumentation
 */

import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { basename } from 'node:path';
import {
  findPackRoot,
  identifyPack,
  listedEntry,
  type ModMeta,
  MrpackReadError,
  mixinClassPath,
  type NestedArchiveReader,
  type OpenedPack,
  openPackArchive,
  openPackFolder,
  type PackLimits,
  type PackListing,
  PackReadError,
  parseLenientJsonBytes,
  type RangeReader,
  readClassNames,
  readFabricModJson,
  readMixinConfig,
  readModsToml,
  readMrpackIndex,
  readPackMeta,
  readQuiltModJson,
} from '@msm/interop';
import { createNodePackFolderReader, openNodeRangeFile } from '@msm/interop/node';
import type { BedrockAddonFacts, Json } from '@msm/plugin-api';
import {
  BRING_IN_ANSWER_MAX_BYTES,
  BRING_IN_MIXIN_CLASSES_MAX,
  BRING_IN_ORIGINAL_MAX_BYTES,
  type BringInBedrock,
  type BringInEntry,
  type BringInMixinConfig,
  type BringInModInfo,
  type BringInOpened,
  type BringInReadAnswer,
  type BringInReadFile,
  bringInFileKind,
} from '../../shared/bring-in';
import { bedrockReadingFacts, nestedReaderOf, openBedrock } from './bedrock';
import { writeModpackKept } from './modpack-kept';
import type {
  BringInJobProgress,
  BringInJobRequest,
  BringInJobResult,
  BringInOpenResult,
} from './protocol';
import { writeProject } from './write-project';

/** The most packs open at once; opening another closes the oldest. */
export const BRING_IN_OPEN_MAX = 8;
/** The largest `pack.mcmeta`, mod description, Mixin configuration or class file read. */
const META_MAX_BYTES = 1024 * 1024;
/** Bytes hashed at a time. */
const HASH_CHUNK_BYTES = 1024 * 1024;

/** What a test may give the jobs instead of the built-in ones. */
export interface BringInJobsOptions {
  /** Smaller limits than ADR 0151 D2's. */
  limits?: Partial<PackLimits>;
  /** The handle of a new opening; random by default. */
  newHandle?(): string;
  /** The process's heap cap in megabytes, for `ping`. */
  heapLimitMb?(): number;
  /** The Bedrock add-on facts a reader needs (`./bedrock.ts`'s by default). */
  bedrockFacts?(): Promise<BedrockAddonFacts | null>;
}

/** The jobs, with the packs they hold open. */
export interface BringInJobs {
  run<T extends BringInJobRequest>(
    request: T,
    onProgress?: (progress: BringInJobProgress) => void,
  ): Promise<BringInJobResult<T['type']>>;
  /** The handles open now, oldest first. */
  handles(): string[];
  /** Closes every open pack. */
  closeAll(): Promise<void>;
}

/** One open pack. */
interface Held {
  pack: OpenedPack;
  prefix: string;
  /** Reads an archive inside it as stored (a modpack's kept jars and zips, B1343). */
  nested: NestedArchiveReader;
  close(): Promise<void>;
  /** The last file read whole, so a large file's parts are inflated once. */
  last: { path: string; bytes: Uint8Array } | null;
}

/** The sentence for a thing that is not a pack or mod MSM brings in, by its kind. */
export function refusalOf(kind: string): string | null {
  switch (kind) {
    case 'modpack':
      return 'This is a Modrinth modpack, not one pack or mod. Bring it in with Bring in a modpack… in the Modpack Studio.';
    case 'bedrock-pack':
      // Opened since B1260 (ADR 0151 R4); said only when the reader's facts cannot be loaded.
      return 'This is a Bedrock pack, but MSM could not read it.';
    case 'world':
      return 'This is a world, not a pack. Use Convert a world to change its edition, or Copy a building to bring a building out of it.';
    case 'msm-template':
      // ADR 0161 D4 as found (B1456): the window hands the file to Open a template….
      return 'This is a template made with MCSuperMods. It opens with Open a template….';
    case 'unknown':
      return 'MSM found no data pack, resource pack or mod in this.';
    default:
      return null;
  }
}

/** The plain sentence of a reader's error. */
function sentenceOf(error: unknown): string {
  if (error instanceof PackReadError) return error.message;
  return 'MSM could not read this file.';
}

/** Lower-case hex SHA-512 and SHA-1 of a file, streamed, with its progress. */
async function hashFile(
  path: string,
  size: number,
  onProgress: (progress: BringInJobProgress) => void,
): Promise<{ sha512: string; sha1: string }> {
  const sha512 = createHash('sha512');
  const sha1 = createHash('sha1');
  let done = 0;
  onProgress({ step: 'reading', done, total: size });
  for await (const chunk of createReadStream(path, { highWaterMark: HASH_CHUNK_BYTES })) {
    const bytes = chunk as Buffer;
    sha512.update(bytes);
    sha1.update(bytes);
    done += bytes.byteLength;
    onProgress({ step: 'reading', done, total: size });
  }
  return { sha512: sha512.digest('hex'), sha1: sha1.digest('hex') };
}

/** A small file of the pack's root (`pack.mcmeta`, a mod's description), or `null`. */
async function readSmall(
  pack: OpenedPack,
  path: string,
  maxBytes = META_MAX_BYTES,
): Promise<Uint8Array | null> {
  const entry = listedEntry(pack.listing, path);
  if (entry === undefined || entry.nested || entry.size > maxBytes) return null;
  try {
    return await pack.read(path, { maxBytes });
  } catch {
    return null;
  }
}

/** A mod's description of itself and its Mixin classes' targets, by its loader. */
async function readModInfo(
  pack: OpenedPack,
  prefix: string,
  kind: string,
): Promise<BringInModInfo | null> {
  const meta: ModMeta[] = [];
  const problems: string[] = [];
  const at = (path: string): string => `${prefix}${path}`;
  const describe = async (path: string, what: string): Promise<Uint8Array | null> => {
    const bytes = await readSmall(pack, at(path));
    if (bytes === null) problems.push(`Its ${what} could not be read.`);
    return bytes;
  };
  if (kind === 'fabric-mod' || kind === 'quilt-mod') {
    const fabric = kind === 'fabric-mod';
    const bytes = await describe(fabric ? 'fabric.mod.json' : 'quilt.mod.json', 'description');
    if (bytes !== null) {
      const read = fabric ? readFabricModJson(bytes) : readQuiltModJson(bytes);
      if (read.ok) meta.push(read.meta);
      else problems.push(read.reason);
    }
  } else if (kind === 'forge-mod' || kind === 'neoforge-mod') {
    const neo = kind === 'neoforge-mod';
    const bytes = await describe(
      neo ? 'META-INF/neoforge.mods.toml' : 'META-INF/mods.toml',
      'description',
    );
    if (bytes !== null) meta.push(...readModsToml(bytes, neo ? 'neoforge' : 'forge'));
  } else {
    return null;
  }

  const mixins: BringInMixinConfig[] = [];
  let classes = 0;
  let mixinsCut = false;
  const seen = new Set<string>();
  for (const mod of meta) {
    for (const ref of mod.mixins) {
      if (seen.has(ref.config)) continue;
      seen.add(ref.config);
      const bytes = await readSmall(pack, at(ref.config));
      const config = bytes === null ? null : readMixinConfig(bytes);
      const entry: BringInMixinConfig = {
        config: ref.config,
        environment: ref.environment,
        package: config?.package ?? null,
        classes: [],
        unreadable: config === null,
      };
      mixins.push(entry);
      if (config === null) continue;
      const lists: [string[], 'both' | 'client' | 'server'][] = [
        [config.mixins, 'both'],
        [config.client, 'client'],
        [config.server, 'server'],
      ];
      for (const [names, side] of lists) {
        for (const name of names) {
          if (classes >= BRING_IN_MIXIN_CLASSES_MAX) {
            mixinsCut = true;
            break;
          }
          classes += 1;
          // The class file is read for its names only: its own and its `@Mixin` targets.
          const classBytes = await readSmall(pack, at(mixinClassPath(config, name)));
          const names = classBytes === null ? null : readClassNames(classBytes);
          entry.classes.push({ name, side, targets: names === null ? null : names.mixinTargets });
        }
      }
    }
  }
  return { meta, problems, mixins, mixinsCut };
}

/** Opens a file or folder and reads what it is. */
async function openThing(
  path: string,
  name: string,
  limits: Partial<PackLimits> | undefined,
  bedrockFacts: () => Promise<BedrockAddonFacts | null>,
  onProgress: (progress: BringInJobProgress) => void,
  wantModpack = false,
): Promise<{ result: BringInOpenResult; held: Held | null }> {
  let info: Awaited<ReturnType<typeof stat>>;
  try {
    info = await stat(path);
  } catch {
    return {
      result: { ok: false, reason: 'That file or folder is no longer there.', kind: null },
      held: null,
    };
  }
  const options = limits === undefined ? {} : { limits };
  let pack: OpenedPack;
  let close: () => Promise<void> = async () => {};
  let hashes: { sha512: string; sha1: string } | null = null;
  let archiveFile: { read: RangeReader } | null = null;
  try {
    if (info.isDirectory()) {
      pack = await openPackFolder(createNodePackFolderReader(), path, options);
    } else if (info.isFile()) {
      const file = await openNodeRangeFile(path);
      close = () => file.close();
      try {
        pack = await openPackArchive(file.read, file.size, options);
        archiveFile = file;
        hashes = await hashFile(path, file.size, onProgress);
      } catch (error) {
        await file.close();
        throw error;
      }
    } else {
      return {
        result: { ok: false, reason: 'That is not a file or folder MSM can open.', kind: null },
        held: null,
      };
    }
  } catch (error) {
    return { result: { ok: false, reason: sentenceOf(error), kind: null }, held: null };
  }

  let root = findPackRoot(pack.listing.entries);
  let prefix = root.prefix;
  let manifest: Json | undefined;
  if (root.entries.some((entry) => entry.path === 'manifest.json')) {
    const bytes = await readSmall(pack, `${prefix}manifest.json`);
    try {
      if (bytes !== null) manifest = parseLenientJsonBytes(bytes).value;
    } catch {
      // Not JSON: not a Bedrock pack's manifest either.
    }
  }
  let identity = identifyPack(
    root.entries.map((entry) => entry.path),
    manifest === undefined ? {} : { manifest },
  );
  // A Bedrock pack, or an add-on of folders and `.mcpack` files (ADR 0151 R4).
  let bedrock: BringInBedrock | undefined;
  if (identity.kind === 'bedrock-pack' || identity.kind === 'unknown') {
    try {
      const facts = await bedrockFacts();
      const found =
        facts === null
          ? null
          : await openBedrock(
              pack,
              facts,
              nestedReaderOf(pack, archiveFile, createNodePackFolderReader()),
            );
      if (found !== null) {
        pack = found.pack;
        root = findPackRoot(pack.listing.entries);
        prefix = found.prefix;
        bedrock = found.bedrock;
        identity = { kind: 'bedrock-pack', hasPackMeta: false, hasData: false, hasAssets: false };
      }
    } catch (error) {
      await close();
      return { result: { ok: false, reason: sentenceOf(error), kind: null }, held: null };
    }
  }
  // ADR 0151 R3 (B1343): the Modpack Studio asks for a modpack, and only a modpack opens there.
  let modpack: BringInOpened['modpack'];
  if (wantModpack) {
    if (identity.kind !== 'modpack') {
      await close();
      return {
        result: {
          ok: false,
          reason:
            'This is not a Modrinth modpack (.mrpack). Bring packs and mods in with Bring in a pack or mod….',
          kind: identity.kind,
        },
        held: null,
      };
    }
    try {
      modpack = await readMrpackIndex(pack, { prefix });
    } catch (error) {
      await close();
      const reason =
        error instanceof MrpackReadError || error instanceof PackReadError
          ? error.message
          : 'MSM could not read this modpack.';
      return { result: { ok: false, reason, kind: 'modpack' }, held: null };
    }
  }
  const refusal = bedrock === undefined && modpack === undefined ? refusalOf(identity.kind) : null;
  if (refusal !== null) {
    await close();
    // A modpack's refusal names its file, for the Modpack Studio's review (B1353), and a
    // template's for Open a template… (B1456).
    return {
      result: {
        ok: false,
        reason: refusal,
        kind: identity.kind,
        ...(identity.kind === 'modpack' || identity.kind === 'msm-template' ? { path } : {}),
      },
      held: null,
    };
  }

  let packMeta: BringInOpened['packMeta'] = null;
  if (identity.hasPackMeta) {
    const bytes = await readSmall(pack, `${prefix}pack.mcmeta`);
    packMeta =
      bytes === null
        ? { ok: false, reason: 'Its pack.mcmeta could not be read.' }
        : readPackMeta(bytes);
  }
  const mod = bedrock === undefined ? await readModInfo(pack, prefix, identity.kind) : null;
  const entries: BringInEntry[] = root.entries.map((entry) => ({
    path: entry.path,
    size: entry.size,
    kind: bringInFileKind(entry.path),
    nested: entry.nested,
    tooLarge: entry.tooLarge,
  }));
  const isArchive = pack.listing.source === 'archive';
  const opened: Omit<BringInOpened, 'handle'> = {
    name,
    source: pack.listing.source,
    fileBytes: isArchive ? Number(info.size) : null,
    sha512: hashes?.sha512 ?? null,
    sha1: hashes?.sha1 ?? null,
    identity,
    rootPrefix: prefix,
    packMeta,
    mod,
    entries,
    junk: root.junk.map(({ path: junkPath, size }) => ({ path: junkPath, size })),
    outside: root.outside.map(({ path: outsidePath, size }) => ({ path: outsidePath, size })),
    totalBytes: totalOf(pack.listing),
    originalKeepable: isArchive && Number(info.size) <= BRING_IN_ORIGINAL_MAX_BYTES,
    ...(bedrock === undefined ? {} : { bedrock }),
    ...(modpack === undefined ? {} : { modpack }),
  };
  return {
    result: { ok: true, opened: { ...opened, handle: '' } },
    held: {
      pack,
      prefix,
      nested: nestedReaderOf(pack, archiveFile, createNodePackFolderReader()),
      close,
      last: null,
    },
  };
}

function totalOf(listing: PackListing): number {
  return listing.entries.reduce((sum, entry) => sum + entry.size, 0);
}

/** Reads files for the window, at most {@link BRING_IN_ANSWER_MAX_BYTES} in one answer. */
async function readFiles(
  held: Held,
  files: readonly BringInReadFile[],
): Promise<BringInReadAnswer[]> {
  let budget = BRING_IN_ANSWER_MAX_BYTES;
  let answered = false;
  const answers: BringInReadAnswer[] = [];
  for (const file of files) {
    const full = `${held.prefix}${file.path}`;
    const entry = listedEntry(held.pack.listing, full);
    const fail = (
      reason: Extract<BringInReadAnswer, { ok: false }>['reason'],
      message: string,
    ): void => {
      answers.push({ path: file.path, ok: false, reason, message });
    };
    if (entry === undefined) {
      fail('not-found', 'That file is not in the pack.');
      continue;
    }
    if (entry.nested || bringInFileKind(file.path) === 'class') {
      fail('not-allowed', 'MSM does not read code or archives inside a pack.');
      continue;
    }
    if (entry.tooLarge) {
      fail('too-large', 'That file is larger than MSM reads.');
      continue;
    }
    const from = Math.max(0, Math.floor(file.from ?? 0));
    if (from > entry.size) {
      fail('not-found', 'That part of the file is past its end.');
      continue;
    }
    const wanted = entry.size - from;
    if (budget <= 0 || (wanted > budget && answered)) {
      // The answer is full: this file comes whole, or in parts from the start of an answer.
      fail('later', 'Ask for this file again.');
      continue;
    }
    let bytes: Uint8Array;
    if (held.last !== null && held.last.path === full) {
      bytes = held.last.bytes;
    } else {
      try {
        bytes = await held.pack.read(full);
      } catch (error) {
        const code = error instanceof PackReadError ? error.code : 'damaged';
        fail(code === 'entry-too-large' ? 'too-large' : 'damaged', sentenceOf(error));
        continue;
      }
      held.last = { path: full, bytes };
    }
    const part = bytes.slice(from, from + Math.min(wanted, budget));
    budget -= part.byteLength;
    answered = true;
    answers.push({ path: file.path, ok: true, bytes: part, from, size: entry.size });
  }
  return answers;
}

function randomHandle(): string {
  return `pack-${createHash('sha1').update(`${Date.now()}:${Math.random()}`).digest('hex').slice(0, 16)}`;
}

/** Creates the jobs. */
export function createBringInJobs(options: BringInJobsOptions = {}): BringInJobs {
  const held = new Map<string, Held>();
  const newHandle = options.newHandle ?? randomHandle;
  const bedrockFacts = options.bedrockFacts ?? bedrockReadingFacts;
  const noProgress = (): void => {};

  const closeHandle = async (handle: string): Promise<void> => {
    const pack = held.get(handle);
    if (pack === undefined) return;
    held.delete(handle);
    await pack.close().catch(() => undefined);
  };

  const heldOf = (handle: string): Held => {
    const pack = held.get(handle);
    if (pack === undefined) throw new Error('This pack is no longer open. Open it again.');
    return pack;
  };

  const run = async (
    request: BringInJobRequest,
    onProgress: (progress: BringInJobProgress) => void,
  ): Promise<unknown> => {
    switch (request.type) {
      case 'ping':
        return { pid: process.pid, heapLimitMb: options.heapLimitMb?.() ?? null };
      case 'open': {
        const { result, held: pack } = await openThing(
          request.path,
          request.name || basename(request.path),
          options.limits,
          bedrockFacts,
          onProgress,
          request.modpack === true,
        );
        if (!result.ok || pack === null) return result;
        const handle = newHandle();
        held.set(handle, pack);
        while (held.size > BRING_IN_OPEN_MAX) {
          await closeHandle(held.keys().next().value as string);
        }
        return { ok: true, opened: { ...result.opened, handle } };
      }
      case 'read':
        return readFiles(heldOf(request.handle), request.files);
      case 'close':
        await closeHandle(request.handle);
        return null;
      case 'modpackKept': {
        const pack = heldOf(request.handle);
        return writeModpackKept(
          pack.pack,
          pack.nested,
          pack.pack.limits.maxEntryBytes,
          request.target,
          request.files,
          onProgress,
        );
      }
      case 'write': {
        const pack = heldOf(request.handle);
        return writeProject(
          pack.pack,
          pack.prefix,
          {
            target: request.target,
            files: request.files,
            copies: request.copies,
            original: request.original,
          },
          onProgress,
        );
      }
    }
  };

  return {
    run: (request, onProgress) => run(request, onProgress ?? noProgress) as never,
    handles: () => [...held.keys()],
    async closeAll() {
      for (const handle of [...held.keys()]) await closeHandle(handle);
    },
  };
}
