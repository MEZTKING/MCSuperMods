/**
 * `NODE_USE_ENV_PROXY=1 node tools/pack-census/index.ts --work <dir> --downloads <dir> [options]`
 *
 * The census of B1237: what real packs and mods hold, measured against MSM's own placement and
 * schemas on each built-in target. Samples Modrinth's most downloaded data packs, resource packs
 * and Fabric mods with a version for each target's Minecraft version, the most downloaded Forge,
 * NeoForge and Quilt mods (their identity files only) and the largest packs it can find under
 * 1 GB; downloads each primary file into a new empty folder of its own under `--downloads`,
 * checks its SHA-512 against Modrinth's, reads it only through `@msm/interop`'s pack reader
 * (never extracted, never run), counts what it holds (`classify.ts`) and deletes it. Each
 * file's counts are kept under `--work` so a stopped run picks up where it was; `--out` gets
 * the counts, slugs and licence ids only. Run by hand, never in CI: it uses the network.
 *
 * The workspace packages import each other without file endings, so this entry registers the
 * module hooks that resolve them first and loads everything else with `await import()`.
 */
import '../shared/workspace-hooks.ts';

import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import type { ElementKind, TargetFacts } from '@msm/plugin-api';
import type { CensusTarget, Counts, PackCensus, ProblemSample } from './classify.ts';

const { builtInTargets, targetById } = await import('@msm/targets');
const { builtInPlugins } = await import('../../app/src/renderer/src/plugins/built-in.ts');
const { minecraftPlaces } = await import('../../app/src/renderer/src/minecraft-files/catalogue.ts');
const { loadSchemaContext, kindLookupFor } = await import(
  '../../app/src/renderer/src/session/schema-context.ts'
);
const { olderContext } = await import('../../app/src/renderer/src/session/older-schemas.ts');
const { openPackArchive, PACK_LIMITS } = await import('@msm/interop');
const { openNodeRangeFile } = await import('@msm/interop/node');
const classify = await import('./classify.ts');
const { add } = classify;

/** The Modrinth API. */
const API = 'https://api.modrinth.com/v2';
/** A generic user agent naming the app; nothing about the person running it. */
const USER_AGENT = 'MCSuperMods-pack-census/1.0';
/** The least time between two API calls: 150 a minute, half Modrinth's 300. */
const API_GAP_MS = 400;
/** The least time between two downloads from the CDN. */
const DOWNLOAD_GAP_MS = 200;

type SampleType =
  | 'datapack'
  | 'resourcepack'
  | 'fabric'
  | 'fabric-content'
  | 'forge'
  | 'neoforge'
  | 'quilt';

/** Every sample type, in the order they are run and written. */
const SAMPLE_TYPES: readonly SampleType[] = [
  'datapack',
  'resourcepack',
  'fabric',
  'fabric-content',
  'forge',
  'neoforge',
  'quilt',
];

/**
 * C10's content mods: Modrinth's categories of mods that add blocks, items, mobs or land (the
 * most downloaded Fabric mods are mostly libraries and client mods, which add none).
 */
const CONTENT_CATEGORIES = ['decoration', 'mobs', 'worldgen', 'equipment', 'food', 'adventure'];

/** Categories of mods that add no content: such hits are passed over for C10's sample. */
const NOT_CONTENT_CATEGORIES = [
  'library',
  'optimization',
  'utility',
  'management',
  'social',
  'cursed',
  'technology',
];

interface Args {
  work: string;
  downloads: string;
  out: string | null;
  targets: string[];
  perType: Record<SampleType, number>;
  largest: number;
  aggregateOnly: boolean;
}

function parseArgs(argv: readonly string[]): Args {
  const value = (name: string): string | undefined => {
    const at = argv.indexOf(name);
    return at === -1 ? undefined : argv[at + 1];
  };
  const work = value('--work');
  const downloads = value('--downloads');
  if (work === undefined || downloads === undefined) {
    throw new Error(
      'Usage: node tools/pack-census/index.ts --work <dir> --downloads <dir> [--out <census.json>] [--targets mc-a,mc-b] [--packs N] [--mods N] [--content-mods N] [--other-mods N] [--largest N] [--aggregate-only]',
    );
  }
  const packs = Number(value('--packs') ?? 35);
  const mods = Number(value('--mods') ?? 30);
  const others = Number(value('--other-mods') ?? 20);
  return {
    work: resolve(work),
    downloads: resolve(downloads),
    out: value('--out') === undefined ? null : resolve(value('--out') as string),
    targets: (value('--targets') ?? builtInTargets.map((bundle) => bundle.target.id).join(','))
      .split(',')
      .filter((id) => id !== ''),
    perType: {
      datapack: packs,
      resourcepack: packs,
      fabric: mods,
      'fabric-content': Number(value('--content-mods') ?? 15),
      forge: others,
      neoforge: others,
      quilt: others,
    },
    largest: Number(value('--largest') ?? 10),
    aggregateOnly: argv.includes('--aggregate-only'),
  };
}

const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

let lastApiCall = 0;
let apiCalls = 0;
const rateHeaders: { limit: string | null; seenLowest: number } = { limit: null, seenLowest: 300 };

/** One API call, spaced and kept well under the rate limit. */
async function api(path: string): Promise<{ status: number; json: unknown; headers: Headers }> {
  const wait = lastApiCall + API_GAP_MS - Date.now();
  if (wait > 0) await sleep(wait);
  lastApiCall = Date.now();
  apiCalls += 1;
  const response = await fetch(`${API}${path}`, { headers: { 'User-Agent': USER_AGENT } });
  rateHeaders.limit = response.headers.get('x-ratelimit-limit');
  const remaining = Number(response.headers.get('x-ratelimit-remaining') ?? 300);
  rateHeaders.seenLowest = Math.min(rateHeaders.seenLowest, remaining);
  if (remaining < 60) {
    await sleep(1000 * (Number(response.headers.get('x-ratelimit-reset') ?? 30) + 1));
  }
  const text = await response.text();
  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: response.status, json, headers: response.headers };
}

const q = (value: unknown): string => encodeURIComponent(JSON.stringify(value));

interface Hit {
  project_id: string;
  slug: string;
  project_type: string;
  all_project_types?: string[];
  license: string;
  downloads: number;
  latest_version: string;
  categories?: string[];
}

interface VersionFile {
  url: string;
  filename: string;
  size: number;
  primary: boolean;
  hashes: { sha1: string; sha512: string };
}

interface Version {
  id: string;
  files: VersionFile[];
  game_versions: string[];
  loaders: string[];
}

function facetsFor(type: SampleType, mcVersion: string | null): string[][] {
  const facets: string[][] = [];
  if (type === 'datapack' || type === 'resourcepack') facets.push([`project_type:${type}`]);
  else if (type === 'fabric-content') {
    facets.push(
      ['project_type:mod'],
      ['categories:fabric'],
      CONTENT_CATEGORIES.map((category) => `categories:${category}`),
    );
  } else facets.push(['project_type:mod'], [`categories:${type}`]);
  if (mcVersion !== null) facets.push([`versions:${mcVersion}`]);
  return facets;
}

const LOADER: Record<SampleType, string> = {
  datapack: 'datapack',
  resourcepack: 'minecraft',
  fabric: 'fabric',
  'fabric-content': 'fabric',
  forge: 'forge',
  neoforge: 'neoforge',
  quilt: 'quilt',
};

async function search(type: SampleType, mcVersion: string | null, offset: number): Promise<Hit[]> {
  const answer = await api(
    `/search?limit=100&offset=${offset}&index=downloads&facets=${q(facetsFor(type, mcVersion))}`,
  );
  return ((answer.json as { hits?: Hit[] } | null)?.hits ?? []) as Hit[];
}

function primaryOf(version: Version): VersionFile | undefined {
  return version.files.find((file) => file.primary) ?? version.files[0];
}

/** The newest version of a project for a loader and Minecraft version. */
async function versionFor(
  projectId: string,
  type: SampleType,
  mcVersion: string,
): Promise<Version | null> {
  const answer = await api(
    `/project/${projectId}/version?loaders=${q([LOADER[type]])}&game_versions=${q([mcVersion])}`,
  );
  const list = (answer.json as Version[] | null) ?? [];
  return list[0] ?? null;
}

let lastDownload = 0;

/** Downloads a file into a new empty folder of its own, checking its SHA-512 as it comes. */
async function download(
  file: VersionFile,
  downloads: string,
  name: string,
): Promise<{ path: string; folder: string; ms: number }> {
  const wait = lastDownload + DOWNLOAD_GAP_MS - Date.now();
  if (wait > 0) await sleep(wait);
  lastDownload = Date.now();
  const url = new URL(file.url);
  if (url.protocol !== 'https:' || url.hostname !== 'cdn.modrinth.com') {
    throw new Error('The file is not on Modrinth’s CDN.');
  }
  const folder = join(downloads, name);
  await rm(folder, { recursive: true, force: true });
  await mkdir(folder, { recursive: true });
  const path = join(folder, 'download.bin');
  const started = performance.now();
  const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!response.ok || response.body === null) throw new Error(`HTTP ${response.status}`);
  const hash = createHash('sha512');
  const body = Readable.fromWeb(response.body as import('node:stream/web').ReadableStream);
  body.on('data', (chunk: Buffer) => hash.update(chunk));
  await pipeline(body, createWriteStream(path));
  const sha512 = hash.digest('hex');
  if (sha512 !== file.hashes.sha512) {
    await rm(folder, { recursive: true, force: true });
    throw new Error('The SHA-512 does not match Modrinth’s.');
  }
  return { path, folder, ms: Math.round(performance.now() - started) };
}

/** One sampled file's record, kept under `--work`. */
interface Row {
  type: SampleType | 'largest';
  target: string;
  slug: string;
  licence: string;
  downloads: number;
  fileSize: number;
  fileName: string;
  sha512Checked: boolean;
  downloadMs: number;
  error: string | null;
  /** C6: the ADR's limits this file passes, or the refusal's code. */
  limits: string | null;
  census: PackCensus | null;
  /** C7: the reader's index time and the time to read every entry once. */
  timing: { indexMs: number; everyEntryMs: number } | null;
}

interface Loaded {
  on: CensusTarget;
  target: TargetFacts;
}

async function loadTarget(id: string): Promise<Loaded> {
  const bundle = targetById(id);
  if (bundle === undefined) throw new Error(`Unknown target ${id}.`);
  const kinds: ElementKind[] = builtInPlugins.flatMap(
    (plugin) => plugin.contributes.elementKinds ?? [],
  );
  const target = bundle.target;
  const places = await minecraftPlaces(kinds, target);
  const readVendored = async (targetId: string, key: string): Promise<Uint8Array> => {
    const found = targetById(targetId);
    if (found === undefined) throw new Error(`Unknown target ${targetId}.`);
    const url = found.vendored[key as keyof typeof found.vendored];
    if (url === undefined) throw new Error(`The target ${targetId} has no vendored file ${key}.`);
    const buffer = await readFile(fileURLToPath(url));
    return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  };
  const platform = { targets: { readVendored } } as unknown as Parameters<
    typeof loadSchemaContext
  >[0];
  const lookup = kindLookupFor(builtInPlugins);
  const load = (
    one: typeof target,
    idsFor?: (ids: Record<string, string[]>) => Record<string, string[]>,
  ) => loadSchemaContext(platform, one, lookup, [], idsFor);
  // An older target's elements are in the current formats: checked with the schemas of the
  // target they are converted from, as the app checks them (ADR 0158 A5, B1377b; B1377c).
  const schema =
    target.support === 'older'
      ? await olderContext(
          load,
          target,
          builtInTargets.map((one) => one.target),
        )
      : await load(target);
  // MSM's own structure reader: the structures plugin's `.nbt` importer, as Import Structure uses.
  const importer = builtInPlugins
    .flatMap((plugin) => plugin.contributes.importers ?? [])
    .find((candidate) => candidate.extensions.includes('nbt'));
  const importStructure =
    importer === undefined
      ? undefined
      : async (bytes: Uint8Array) => {
          const result = await importer.import({ name: 'census.nbt', bytes }, 'census');
          return result.elements[0]?.data ?? null;
        };
  return {
    target,
    on: {
      target,
      places,
      kinds: new Map(kinds.map((kind) => [kind.id, kind])),
      schema,
      ...(importStructure === undefined ? {} : { importStructure }),
    },
  };
}

const safeName = (text: string): string => text.replace(/[^a-z0-9_.-]/gi, '_').slice(0, 80);

/** Reads one downloaded file through the reader: the ADR's limits, then the census. */
async function readOne(
  path: string,
  on: CensusTarget,
  samples: ProblemSample[],
  options: { timing: boolean; deep: boolean; listingOnly?: boolean },
): Promise<Pick<Row, 'limits' | 'census' | 'timing' | 'error'>> {
  const file = await openNodeRangeFile(path);
  try {
    let limits: string;
    try {
      await openPackArchive(file.read, file.size);
      limits = 'within';
    } catch (error) {
      limits = (error as { code?: string }).code ?? 'error';
    }
    // The census itself reads with no limit but the reader's hard ones, to measure past them.
    const huge = {
      maxFileBytes: Number.MAX_SAFE_INTEGER,
      maxEntries: Number.MAX_SAFE_INTEGER,
      maxEntryBytes: 512 * 1024 * 1024,
      maxTotalBytes: Number.MAX_SAFE_INTEGER,
    };
    const indexStarted = performance.now();
    let pack: Awaited<ReturnType<typeof openPackArchive>>;
    try {
      pack = await openPackArchive(file.read, file.size, { limits: huge });
    } catch (error) {
      return { limits, census: null, timing: null, error: (error as Error).message };
    }
    const indexMs = Math.round(performance.now() - indexStarted);
    let timing: Row['timing'] = null;
    if (options.timing) {
      const readStarted = performance.now();
      for (const entry of pack.listing.entries) {
        if (entry.nested || entry.tooLarge) continue;
        await pack.read(entry.path);
      }
      timing = { indexMs, everyEntryMs: Math.round(performance.now() - readStarted) };
    }
    const census = options.listingOnly
      ? await classify.censusOfPack(pack, on, samples, { deep: false, listingOnly: true })
      : await classify.censusOfPack(pack, on, samples, { deep: options.deep, sampleLimit: 400 });
    census.times.indexMs = indexMs;
    return { limits, census, timing, error: null };
  } finally {
    await file.close();
  }
}

async function exists(path: string): Promise<boolean> {
  try {
    await readFile(path);
    return true;
  } catch {
    return false;
  }
}

/** Samples one type on one target until `want` files have been read. */
async function sampleType(
  args: Args,
  loaded: Loaded,
  type: SampleType,
  samples: ProblemSample[],
): Promise<void> {
  const want = args.perType[type];
  const mc = loaded.target.mcVersion;
  const resultsDir = join(args.work, 'results');
  await mkdir(resultsDir, { recursive: true });
  let done = 0;
  for (let offset = 0; done < want && offset < 400; offset += 100) {
    const hits = await search(type, mc, offset);
    if (hits.length === 0) break;
    for (const hit of hits) {
      if (done >= want) break;
      if (
        type === 'fabric-content' &&
        (hit.categories ?? []).some((category) => NOT_CONTENT_CATEGORIES.includes(category))
      ) {
        continue;
      }
      const record = join(resultsDir, `${loaded.target.id}-${type}-${safeName(hit.slug)}.json`);
      if (await exists(record)) {
        const old = JSON.parse(await readFile(record, 'utf8')) as Row;
        if (old.census !== null) done += 1;
        continue;
      }
      const row: Row = {
        type,
        target: loaded.target.id,
        slug: hit.slug,
        licence: hit.license,
        downloads: hit.downloads,
        fileSize: 0,
        fileName: '',
        sha512Checked: false,
        downloadMs: 0,
        error: null,
        limits: null,
        census: null,
        timing: null,
      };
      try {
        const version = await versionFor(hit.project_id, type, mc);
        const file = version === null ? undefined : primaryOf(version);
        if (file === undefined) {
          row.error = 'no file for this version';
        } else if (file.size > PACK_LIMITS.maxFileBytes) {
          row.error = 'over 1 GB';
          row.fileSize = file.size;
        } else {
          row.fileSize = file.size;
          row.fileName = file.filename.slice(file.filename.lastIndexOf('.'));
          const got = await download(
            file,
            args.downloads,
            `${loaded.target.id}-${type}-${safeName(hit.slug)}`,
          );
          row.sha512Checked = true;
          row.downloadMs = got.ms;
          try {
            const answer = await readOne(got.path, loaded.on, samples, {
              timing: false,
              deep:
                type === 'datapack' ||
                type === 'resourcepack' ||
                type === 'fabric' ||
                type === 'fabric-content',
              listingOnly: type === 'forge' || type === 'neoforge' || type === 'quilt',
            });
            Object.assign(row, answer);
          } finally {
            await rm(got.folder, { recursive: true, force: true });
          }
        }
      } catch (error) {
        row.error = (error as Error).message;
      }
      await writeFile(record, `${JSON.stringify(row)}\n`);
      if (row.census !== null) done += 1;
      console.log(
        `${loaded.target.id} ${type} ${done}/${want} ${hit.slug}: ${row.error ?? `${row.census?.entries} files`}`,
      );
    }
  }
}

/** C6 and C7: the largest packs found under 1 GB, read with timing. */
async function sampleLargest(args: Args, loaded: Loaded, samples: ProblemSample[]): Promise<void> {
  const resultsDir = join(args.work, 'results');
  await mkdir(resultsDir, { recursive: true });
  const listFile = join(args.work, 'largest-candidates.json');
  let candidates: { slug: string; licence: string; downloads: number; file: VersionFile }[];
  if (await exists(listFile)) {
    candidates = JSON.parse(await readFile(listFile, 'utf8'));
  } else {
    const hits: Hit[] = [];
    for (const target of args.targets) {
      const mc = (targetById(target) as { target: TargetFacts }).target.mcVersion;
      for (const type of ['datapack', 'resourcepack'] as const) {
        for (let offset = 0; offset < 300; offset += 100)
          hits.push(...(await search(type, mc, offset)));
      }
    }
    const byVersion = new Map<string, Hit>();
    for (const hit of hits) byVersion.set(hit.latest_version, hit);
    const ids = [...byVersion.keys()];
    const found: typeof candidates = [];
    for (let at = 0; at < ids.length; at += 80) {
      const answer = await api(`/versions?ids=${q(ids.slice(at, at + 80))}`);
      for (const version of (answer.json as Version[] | null) ?? []) {
        const file = primaryOf(version);
        const hit = byVersion.get(version.id);
        if (file === undefined || hit === undefined) continue;
        if (!/\.(zip|jar)$/i.test(file.filename)) continue;
        found.push({ slug: hit.slug, licence: hit.license, downloads: hit.downloads, file });
      }
    }
    const seen = new Set<string>();
    candidates = found
      .filter((item) => item.file.size < PACK_LIMITS.maxFileBytes)
      .sort((a, b) => b.file.size - a.file.size)
      .filter((item) => !seen.has(item.file.hashes.sha512) && seen.add(item.file.hashes.sha512))
      .slice(0, args.largest);
    await writeFile(listFile, `${JSON.stringify(candidates)}\n`);
  }
  for (const [index, item] of candidates.entries()) {
    const record = join(resultsDir, `largest-${safeName(item.slug)}.json`);
    if (await exists(record)) continue;
    const row: Row = {
      type: 'largest',
      target: loaded.target.id,
      slug: item.slug,
      licence: item.licence,
      downloads: item.downloads,
      fileSize: item.file.size,
      fileName: item.file.filename.slice(item.file.filename.lastIndexOf('.')),
      sha512Checked: false,
      downloadMs: 0,
      error: null,
      limits: null,
      census: null,
      timing: null,
    };
    try {
      const got = await download(item.file, args.downloads, `largest-${safeName(item.slug)}`);
      row.sha512Checked = true;
      row.downloadMs = got.ms;
      try {
        Object.assign(
          row,
          await readOne(got.path, loaded.on, samples, { timing: index < 5, deep: false }),
        );
      } finally {
        await rm(got.folder, { recursive: true, force: true });
      }
    } catch (error) {
      row.error = (error as Error).message;
    }
    await writeFile(record, `${JSON.stringify(row)}\n`);
    console.log(`largest ${index + 1}/${candidates.length} ${item.slug}: ${row.error ?? 'read'}`);
  }
}

/** C12: the API as ADR 0151's P5 says, checked again. */
async function checkApi(args: Args): Promise<Record<string, unknown>> {
  const mc = (targetById(args.targets[0] as string) as { target: TargetFacts }).target.mcVersion;
  const findings: Record<string, unknown> = {};
  const dp = await api(`/search?limit=1&index=downloads&facets=${q(facetsFor('datapack', mc))}`);
  const hit = ((dp.json as { hits: Hit[] }).hits[0] ?? null) as
    | (Hit & Record<string, unknown>)
    | null;
  findings.searchWithoutKey = dp.status;
  findings.searchHitKeys = hit === null ? [] : Object.keys(hit).sort();
  findings.dataPackHitProjectType = hit?.project_type ?? null;
  findings.dataPackHitAllTypesHasDatapack = hit?.all_project_types?.includes('datapack') ?? null;
  findings.rateLimitHeader = dp.headers.get('x-ratelimit-limit');
  if (hit !== null) {
    const project = await api(`/project/${hit.project_id}`);
    const body = project.json as { license?: unknown; source_url?: unknown };
    findings.projectLicenceKeys =
      typeof body.license === 'object' && body.license !== null
        ? Object.keys(body.license).sort()
        : null;
    findings.projectHasSourceUrlKey = 'source_url' in (body ?? {});
    const version = await versionFor(hit.project_id, 'datapack', mc);
    const file = version === null ? undefined : primaryOf(version);
    findings.versionFileKeys = file === undefined ? null : Object.keys(file).sort();
    findings.versionFileHost = file === undefined ? null : new URL(file.url).hostname;
    if (file !== undefined) {
      const known = await api(`/version_file/${file.hashes.sha1}?algorithm=sha1`);
      findings.hashLookupKnown = known.status;
    }
  }
  const unknown = await api(`/version_file/${'0'.repeat(40)}?algorithm=sha1`);
  findings.hashLookupUnknown = unknown.status;
  const rp = await api(
    `/search?limit=1&index=downloads&facets=${q(facetsFor('resourcepack', mc))}`,
  );
  const rpHit = (rp.json as { hits: Hit[] }).hits[0];
  if (rpHit !== undefined) {
    const v = await versionFor(rpHit.project_id, 'resourcepack', mc);
    findings.resourcePackLoaderMinecraftFindsVersion = v !== null;
    findings.resourcePackLoaders = v?.loaders ?? null;
  }
  return findings;
}

function sum(into: Counts, from: Counts | undefined): void {
  for (const [key, value] of Object.entries(from ?? {})) into[key] = (into[key] ?? 0) + value;
}

const sorted = (counts: Counts): Counts =>
  Object.fromEntries(
    Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
  );

/** The counts of one type on one target. */
function aggregate(rows: Row[]): Record<string, unknown> {
  const read = rows.filter((row) => row.census !== null);
  const c = (row: Row): PackCensus => row.census as PackCensus;
  const totals = {
    entries: 0,
    bytes: 0,
    junk: 0,
    plural: 0,
    jsonFiles: 0,
    jsonLenientOnly: 0,
    jsonNotJson: 0,
    jsonDuplicateKeys: 0,
    jsonUnsafeNumbers: 0,
    structures: 0,
    structuresRefused: 0,
    validated: 0,
    failed: 0,
    warningsOnly: 0,
    noSchema: 0,
    skippedBinary: 0,
    roundTrip: 0,
    roundTripSame: 0,
  };
  const categories: Counts = {};
  const roots: Counts = {};
  const elements: Counts = {};
  const assets: Counts = {};
  const keptFolders: Counts = {};
  const keptFoldersPacks: Counts = {};
  const keptOwners: Counts = {};
  const rootFiles: Counts = {};
  const notStrictByKind: Counts = {};
  const checkedByKind: Counts = {};
  const failedByKind: Counts = {};
  const firstCode: Counts = {};
  const firstCodeByKind: Record<string, Counts> = {};
  const rtReasons: Counts = {};
  const rtByKind: Record<string, Counts> = {};
  const formats: Counts = {};
  const ranges: Counts = {};
  const overlays: Counts = {};
  const licences: Counts = {};
  const licenceIds: Counts = {};
  const kinds: Counts = {};
  const junkFolders: Counts = {};
  const packs = {
    nothingKept: 0,
    nothingKeptButRootFiles: 0,
    withJunk: 0,
    withOverlays: 0,
    withOverlayForTarget: 0,
    withPlural: 0,
    withNotStrictJson: 0,
    withFailures: 0,
    allRoundTripSame: 0,
    inFolder: 0,
    metaWithComments: 0,
    metaCoversTarget: 0,
    metaNewerThanTarget: 0,
    metaOlder: 0,
    metaNone: 0,
    withSupportedFormats: 0,
    withMinMax: 0,
  };
  for (const row of rows) {
    add(licences, classify.licenceFamily(row.licence));
    add(licenceIds, row.licence ?? 'none');
  }
  for (const row of read) {
    const census = c(row);
    add(kinds, census.kind);
    totals.entries += census.entries;
    totals.bytes += census.totalBytes;
    totals.junk += census.junk;
    totals.plural += census.pluralFiles;
    totals.jsonFiles += census.json.files;
    totals.jsonLenientOnly += census.json.lenientOnly;
    totals.jsonNotJson += census.json.notJson;
    totals.jsonDuplicateKeys += census.json.duplicateKeys;
    totals.jsonUnsafeNumbers += census.json.unsafeNumbers;
    totals.structures += census.structures.files;
    totals.structuresRefused += census.structures.refused;
    totals.validated += census.validation.checked;
    totals.failed += census.validation.failed;
    totals.warningsOnly += census.validation.warningsOnly;
    totals.noSchema += census.validation.noSchema;
    totals.skippedBinary += census.validation.skippedBinary;
    totals.roundTrip += census.roundTrip.checked;
    totals.roundTripSame += census.roundTrip.same;
    sum(categories, census.categories);
    sum(roots, census.roots);
    sum(elements, census.elementsByKind);
    sum(assets, census.assetsByRole);
    sum(keptFolders, census.keptByFolder);
    for (const folder of Object.keys(census.keptByFolder)) add(keptFoldersPacks, folder);
    sum(keptOwners, census.keptByOwner);
    sum(rootFiles, census.rootFiles);
    sum(notStrictByKind, census.json.notStrictByKind);
    sum(checkedByKind, census.validation.checkedByKind);
    sum(failedByKind, census.validation.failedByKind);
    sum(firstCode, census.validation.firstCode);
    for (const [kind, codes] of Object.entries(census.validation.firstCodeByKind)) {
      firstCodeByKind[kind] ??= {};
      sum(firstCodeByKind[kind] as Counts, codes);
    }
    sum(rtReasons, census.roundTrip.byReason);
    for (const [kind, reasons] of Object.entries(census.roundTrip.byKindReason)) {
      rtByKind[kind] ??= {};
      sum(rtByKind[kind] as Counts, reasons);
    }
    sum(junkFolders, census.junkFolders);
    const keptFiles = census.categories.kept ?? 0;
    const rootOthers = Object.entries(census.rootFiles)
      .filter(([name]) => !['pack.mcmeta', 'pack.png'].includes(name))
      .reduce((total, [, count]) => total + count, 0);
    if (keptFiles === 0) packs.nothingKeptButRootFiles += 1;
    if (keptFiles === 0 && rootOthers === 0) packs.nothingKept += 1;
    if (census.junk > 0) packs.withJunk += 1;
    if (census.inFolder) packs.inFolder += 1;
    if ((census.meta?.overlays ?? 0) > 0) packs.withOverlays += 1;
    if ((census.meta?.overlaysForTarget ?? 0) > 0) packs.withOverlayForTarget += 1;
    if (census.pluralFiles > 0) packs.withPlural += 1;
    if (census.json.lenientOnly + census.json.notJson > 0) packs.withNotStrictJson += 1;
    if (census.validation.failed > 0) packs.withFailures += 1;
    if (census.roundTrip.checked > 0 && census.roundTrip.same === census.roundTrip.checked) {
      packs.allRoundTripSame += 1;
    }
    if (census.meta === null) packs.metaNone += 1;
    else {
      add(formats, census.meta.packFormat ?? '(none)');
      add(ranges, census.meta.range ?? '(none)');
      if (census.meta.comments || census.meta.trailingCommas || census.meta.byteOrderMark) {
        packs.metaWithComments += 1;
      }
      if (census.meta.coversTarget === true) packs.metaCoversTarget += 1;
      else if (census.meta.newerThanTarget === true) packs.metaNewerThanTarget += 1;
      else packs.metaOlder += 1;
      if (census.meta.hasSupportedFormats) packs.withSupportedFormats += 1;
      if (census.meta.hasMinMax) packs.withMinMax += 1;
      add(overlays, String(census.meta.overlays));
    }
  }
  return {
    sampled: rows.length,
    read: read.length,
    notRead: sorted(
      rows
        .filter((row) => row.census === null)
        .reduce<Counts>((counts, row) => {
          add(counts, row.error ?? 'unknown');
          return counts;
        }, {}),
    ),
    kinds: sorted(kinds),
    totals,
    packs,
    categories: sorted(categories),
    roots: sorted(roots),
    elementsByKind: sorted(elements),
    assetsByRole: sorted(assets),
    keptByFolder: sorted(keptFolders),
    keptFolderInPacks: sorted(keptFoldersPacks),
    keptByOwner: sorted(keptOwners),
    rootFiles: sorted(rootFiles),
    junk: sorted(junkFolders),
    jsonNotStrictByKind: sorted(notStrictByKind),
    validatedByKind: sorted(checkedByKind),
    failedByKind: sorted(failedByKind),
    firstProblemCode: sorted(firstCode),
    firstProblemCodeByKind: Object.fromEntries(
      Object.entries(firstCodeByKind).map(([kind, codes]) => [kind, sorted(codes)]),
    ),
    roundTripReasons: sorted(rtReasons),
    roundTripByKind: Object.fromEntries(
      Object.entries(rtByKind).map(([kind, reasons]) => [kind, sorted(reasons)]),
    ),
    packFormats: sorted(formats),
    formatRanges: sorted(ranges),
    overlayCounts: sorted(overlays),
    licenceFamilies: sorted(licences),
    licenceIds: sorted(licenceIds),
  };
}

/** Entry point kinds Fabric's loader and API name; any other kind is another mod's own. */
const LOADER_ENTRYPOINTS = [
  'main',
  'client',
  'server',
  'preLaunch',
  'fabric-datagen',
  'fabric-gametest',
  'fabric-client-gametest',
];

/** C9 to C11: the mods' facts summed. */
function aggregateMods(rows: Row[]): Record<string, unknown> {
  const mods = rows.map((row) => row.census?.mod).filter((mod) => mod != null);
  const totals = {
    mods: mods.length,
    metaRead: 0,
    classes: 0,
    withMixins: 0,
    mixinConfigs: 0,
    mixinClassesListed: 0,
    mixinClassesRead: 0,
    withAccessWidener: 0,
    withNestedJars: 0,
    nestedJars: 0,
    withEntrypoints: 0,
  };
  const targets: Counts = {};
  const entrypoints: Counts = {};
  const conditions: Counts = {};
  const named: Counts = {};
  const identity: Counts = {};
  const ownLicences: Counts = {};
  const modsWithMojangOnly = { mojangOnly: 0, anyByNumber: 0, noMinecraftTarget: 0 };
  const coverage = { blocksNamedByStatesAndLang: 0, itemsNamedByDefinitionsAndLang: 0 };
  const perMod: { blockStates: number; langBlocks: number; itemDefs: number; langItems: number }[] =
    [];
  for (const mod of mods) {
    if (mod.metaRead) totals.metaRead += 1;
    totals.classes += mod.classes;
    if (mod.mixinConfigs > 0) totals.withMixins += 1;
    totals.mixinConfigs += mod.mixinConfigs;
    totals.mixinClassesListed += mod.mixinClassesListed;
    totals.mixinClassesRead += mod.mixinClassesRead;
    if (mod.accessWidener) totals.withAccessWidener += 1;
    if (mod.nestedJars > 0) totals.withNestedJars += 1;
    totals.nestedJars += mod.nestedJars;
    if (Object.keys(mod.entrypointKinds).length > 0) totals.withEntrypoints += 1;
    sum(targets, mod.mixinTargets);
    for (const kind of Object.keys(mod.entrypointKinds)) {
      add(entrypoints, LOADER_ENTRYPOINTS.includes(kind) ? kind : "another mod's own kind");
    }
    sum(conditions, mod.loadConditions);
    sum(named, mod.named);
    add(identity, mod.identityFiles.join(' + ') || '(none)');
    for (const licence of mod.licences) add(ownLicences, classify.licenceFamily(licence));
    const mojang = mod.mixinTargets["Minecraft's class by Mojang's name"] ?? 0;
    const byNumber = mod.mixinTargets["Minecraft's class by number (class_NNN)"] ?? 0;
    if (byNumber > 0) modsWithMojangOnly.anyByNumber += 1;
    else if (mojang > 0) modsWithMojangOnly.mojangOnly += 1;
    else modsWithMojangOnly.noMinecraftTarget += 1;
    const n = mod.named;
    perMod.push({
      blockStates: n['block states'] ?? 0,
      langBlocks: n['language: blocks'] ?? 0,
      itemDefs: n['item definitions'] ?? 0,
      langItems: n['language: items'] ?? 0,
    });
  }
  for (const mod of perMod) {
    if (mod.langBlocks > 0 && mod.blockStates >= mod.langBlocks)
      coverage.blocksNamedByStatesAndLang += 1;
    if (mod.langItems > 0 && mod.itemDefs >= mod.langItems)
      coverage.itemsNamedByDefinitionsAndLang += 1;
  }
  return {
    totals,
    mixinTargets: sorted(targets),
    modsByMixinTargetNames: modsWithMojangOnly,
    entrypointKinds: sorted(entrypoints),
    loadConditions: sorted(conditions),
    named: sorted(named),
    modsWithBlocksInLanguage: perMod.filter((mod) => mod.langBlocks > 0).length,
    modsWithItemsInLanguage: perMod.filter((mod) => mod.langItems > 0).length,
    coverage,
    identityFiles: sorted(identity),
    ownLicenceFamilies: sorted(ownLicences),
  };
}

async function readRows(work: string): Promise<Row[]> {
  const dir = join(work, 'results');
  const rows: Row[] = [];
  for (const name of (await readdir(dir)).sort()) {
    if (name.endsWith('.json')) rows.push(JSON.parse(await readFile(join(dir, name), 'utf8')));
  }
  return rows;
}

/** The per-file rows of census.json: counts, slugs and licence ids only. */
function publicRow(row: Row): Record<string, unknown> {
  const census = row.census;
  return {
    slug: row.slug,
    licence: row.licence,
    fileSize: row.fileSize,
    ...(row.error === null ? {} : { notRead: row.error }),
    ...(row.limits === null ? {} : { limits: row.limits }),
    ...(census === null
      ? {}
      : {
          kind: census.kind,
          files: census.entries,
          inflatedBytes: census.totalBytes,
          largestFile: census.largestEntry,
          elements: census.categories.element ?? 0,
          assets: census.categories.asset ?? 0,
          kept: census.categories.kept ?? 0,
          junk: census.junk,
          notStrictJson: census.json.lenientOnly + census.json.notJson,
          validated: census.validation.checked,
          failed: census.validation.failed,
          roundTripSame: census.roundTrip.same,
          roundTripChecked: census.roundTrip.checked,
          packFormat: census.meta?.packFormat ?? null,
          formatRange: census.meta?.range ?? null,
          coversTarget: census.meta?.coversTarget ?? null,
          overlays: census.meta?.overlays ?? 0,
          readMs: census.times.readAllMs,
          ...(census.mod === null
            ? {}
            : {
                classes: census.mod.classes,
                mixinConfigs: census.mod.mixinConfigs,
                identityFiles: census.mod.identityFiles,
              }),
        }),
    ...(row.timing === null ? {} : { timing: row.timing }),
  };
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  await mkdir(args.work, { recursive: true });
  await mkdir(args.downloads, { recursive: true });
  const samplesFile = join(args.work, 'problem-samples.json');
  const samples: ProblemSample[] = (await exists(samplesFile))
    ? JSON.parse(await readFile(samplesFile, 'utf8'))
    : [];
  let apiFindings: Record<string, unknown> = {};
  const apiFile = join(args.work, 'api.json');
  if (!args.aggregateOnly) {
    if (await exists(apiFile)) apiFindings = JSON.parse(await readFile(apiFile, 'utf8'));
    else {
      apiFindings = await checkApi(args);
      await writeFile(apiFile, `${JSON.stringify(apiFindings, null, 2)}\n`);
    }
    for (const id of args.targets) {
      const loaded = await loadTarget(id);
      for (const type of SAMPLE_TYPES) {
        const before = samples.length;
        const perTarget: ProblemSample[] = [];
        await sampleType(args, loaded, type, perTarget);
        samples.push(...perTarget.map((sample) => ({ ...sample, kind: `${id} ${sample.kind}` })));
        if (samples.length !== before) await writeFile(samplesFile, `${JSON.stringify(samples)}\n`);
      }
      if (id === args.targets[0]) await sampleLargest(args, loaded, []);
    }
  } else if (await exists(apiFile)) {
    apiFindings = JSON.parse(await readFile(apiFile, 'utf8'));
  }
  const rows = await readRows(args.work);
  const byTarget: Record<string, unknown> = {};
  for (const id of args.targets) {
    const mine = rows.filter((row) => row.target === id && row.type !== 'largest');
    const types: Record<string, unknown> = {};
    for (const type of SAMPLE_TYPES) {
      const of = mine.filter((row) => row.type === type);
      types[type] = {
        ...aggregate(of),
        ...(type === 'datapack' || type === 'resourcepack' ? {} : { mods: aggregateMods(of) }),
        files: of.map(publicRow),
      };
    }
    byTarget[id] = types;
  }
  const largest = rows.filter((row) => row.type === 'largest');
  const output = {
    brief: 'B1237',
    measured: new Date().toISOString().slice(0, 10),
    note: 'Counts, slugs and licence ids only. Nothing downloaded is kept.',
    limits: PACK_LIMITS,
    api: { ...apiFindings, callsThisRun: apiCalls, lowestRemainingSeen: rateHeaders.seenLowest },
    targets: byTarget,
    largest: { ...aggregate(largest), files: largest.map(publicRow) },
  };
  if (args.out !== null) {
    await mkdir(resolve(args.out, '..'), { recursive: true });
    await writeFile(args.out, `${JSON.stringify(output, null, 2)}\n`);
  }
  console.log(`Rows: ${rows.length}; problem samples: ${samples.length}; API calls: ${apiCalls}.`);
}

await main();
