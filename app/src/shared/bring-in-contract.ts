/**
 * The zod half of Bring in a pack or mod's IPC contract (ADR 0151 D1 to D3, D7, D10; B1240): what
 * main checks of a `bringIn:*` or `onlinePacks:*` request before its handler sees it, and the
 * shape of every answer. The types are `./bring-in.ts`'s. Every list has a longest length and
 * every text a longest size.
 *
 * @packageDocumentation
 */

import { z } from 'zod';
import {
  BRING_IN_ANSWER_MAX_BYTES,
  BRING_IN_ENTRIES_MAX,
  BRING_IN_GAME_SOURCES_MAX,
  BRING_IN_MIXIN_CLASSES_MAX,
  BRING_IN_PLAN_MAX,
  BRING_IN_PLAN_TEXT_MAX,
  BRING_IN_READ_MAX_PATHS,
  BRING_IN_TEXT_MAX,
  type BringInCloseRequest,
  type BringInGameSources,
  type BringInOpenAnswer,
  type BringInOpenRequest,
  type BringInReadAnswer,
  type BringInReadRequest,
  type BringInRegistered,
  type BringInRegisteredRequest,
  type BringInWriteAnswer,
  type BringInWriteRequest,
  type OnlinePacksByHashAnswer,
  type OnlinePacksByHashRequest,
  type OnlinePacksDownloadAnswer,
  type OnlinePacksDownloadRequest,
  type OnlinePacksProjectAnswer,
  type OnlinePacksSearchAnswer,
  type OnlinePacksSearchRequest,
  type OnlinePacksVersionsAnswer,
  type OnlinePacksVersionsRequest,
} from './bring-in';

/** A schema whose outward type is the hand-written interface `T`, checked by `inner`. */
function typed<T>(inner: z.ZodType): z.ZodType<T, T> {
  return z.custom<T>().superRefine((value, context) => {
    const result = inner.safeParse(value);
    if (result.success) return;
    for (const issue of result.error.issues) {
      context.addIssue({ code: 'custom', message: issue.message, path: [...issue.path] });
    }
  }) as z.ZodType<T, T>;
}

const text = z.string().max(BRING_IN_TEXT_MAX);
const longText = z.string().max(64 * 1024);
const count = z.number().int().min(0);
const size = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
/** A handle the process gave. */
const handle = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/);
/** An id main gave a game source. */
const sourceId = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/);
/** An absolute path chosen by the user or dropped on the window; main checks it further. */
const absolutePath = z
  .string()
  .min(1)
  .max(4096)
  .refine((value) => !value.includes('\0'), { message: 'Not a path' });
/** One plain file or folder name. */
const fileName = z
  .string()
  .min(1)
  .max(255)
  .regex(/^[^/\\\0]+$/)
  .refine((value) => value !== '.' && value !== '..', { message: 'Not a file name' });
/** A path inside a pack, relative to its root: `/` separators, no empty, `.` or `..` part. */
const packPath = z
  .string()
  .min(1)
  .max(1024)
  .refine(
    (value) =>
      !value.includes('\\') &&
      !value.includes('\0') &&
      !value.split('/').some((part) => part === '' || part === '.' || part === '..'),
    { message: 'Not a path inside a pack' },
  );
const sha512 = z.string().regex(/^[0-9a-f]{128}$/);
const sha1 = z.string().regex(/^[0-9a-f]{40}$/);
const mcVersion = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9._+-]+$/)
  .refine((value) => value !== '.' && value !== '..', { message: 'Not a version id' });
const json: z.ZodType = z.lazy(() =>
  z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.null(),
    z.array(json),
    z.record(z.string(), json),
  ]),
);
const packKind = z.enum([
  'datapack',
  'resourcepack',
  'datapack-and-resourcepack',
  'fabric-mod',
  'quilt-mod',
  'forge-mod',
  'neoforge-mod',
  'modpack',
  'bedrock-pack',
  'world',
  'msm-template',
  'unknown',
]);
const packFormat = z.object({ major: count, minor: count }).strict();
const formatRange = z.object({ min: packFormat, max: packFormat }).strict();
const lenientNotes = z
  .object({ byteOrderMark: z.boolean(), comments: z.boolean(), trailingCommas: z.boolean() })
  .strict();
const packMeta = z
  .object({
    packFormat: packFormat.nullable(),
    supportedFormats: formatRange.nullable(),
    minFormat: packFormat.nullable(),
    maxFormat: packFormat.nullable(),
    range: formatRange.nullable(),
    description: json.nullable(),
    descriptionText: longText,
    overlays: z
      .array(z.object({ directory: text, formats: formatRange.nullable() }).strict())
      .max(4096),
    filter: z
      .array(z.object({ namespace: text.optional(), path: text.optional() }).strict())
      .max(4096),
    features: z.array(text).max(4096),
    lenient: lenientNotes,
    problems: z.array(text).max(256),
    json,
  })
  .strict();
const dependency = z.object({ id: text, versions: z.array(text).max(256) }).strict();
const modMeta = z
  .object({
    loader: z.enum(['fabric', 'quilt', 'forge', 'neoforge']),
    id: text,
    version: text.nullable(),
    name: text.nullable(),
    description: longText.nullable(),
    authors: z.array(text).max(1024),
    contact: z.record(z.string().max(256), text),
    licences: z.array(text).max(256),
    icon: text.nullable(),
    environment: text.nullable(),
    entrypoints: z
      .array(z.object({ kind: text, classNames: z.array(text).max(4096) }).strict())
      .max(1024),
    mixins: z.array(z.object({ config: text, environment: text.nullable() }).strict()).max(1024),
    accessWidener: text.nullable(),
    depends: z.array(dependency).max(1024),
    recommends: z.array(dependency).max(1024),
    suggests: z.array(dependency).max(1024),
    breaks: z.array(dependency).max(1024),
    jars: z.array(text).max(4096),
  })
  .strict();
const mod = z
  .object({
    meta: z.array(modMeta).max(256),
    problems: z.array(text).max(256),
    mixins: z
      .array(
        z
          .object({
            config: text,
            environment: text.nullable(),
            package: text.nullable(),
            classes: z
              .array(
                z
                  .object({
                    name: text,
                    side: z.enum(['both', 'client', 'server']),
                    targets: z.array(text).max(256).nullable(),
                  })
                  .strict(),
              )
              .max(BRING_IN_MIXIN_CLASSES_MAX),
            unreadable: z.boolean(),
          })
          .strict(),
      )
      .max(1024),
    mixinsCut: z.boolean(),
  })
  .strict();
const fileKind = z.enum([
  'json',
  'mcmeta',
  'function',
  'structure',
  'picture',
  'sound',
  'text',
  'shader',
  'font',
  'class',
  'archive',
  'other',
]);
const leftOut = z.object({ path: z.string().max(4096), size }).strict();
const versionText = z.string().max(64).nullable();
const bedrock = z
  .object({
    addon: z.boolean(),
    packs: z
      .array(
        z
          .object({
            folder: z.string().max(4096),
            from: z.enum(['top', 'folder', 'mcpack']),
            name: text,
            description: text,
            uuid: z.string().max(64).nullable(),
            version: versionText,
            minEngineVersion: versionText,
            moduleTypes: z.array(z.string().max(64)).max(64),
            authors: z.array(text).max(64),
            generatedWith: z.array(z.string().max(64)).max(64),
          })
          .strict(),
      )
      .max(256),
    refused: z.array(z.object({ path: z.string().max(4096), reason: text }).strict()).max(256),
  })
  .strict();
/** A side support of a modpack file's `env` (ADR 0151 R3, B1343). */
const sideSupport = z.enum(['required', 'optional', 'unsupported', 'unknown']);
const mrpackSide = z.enum(['both', 'client', 'server']);
/** The largest index `@msm/interop`'s reader takes is 4,096 files; overrides as D2's entries. */
const MRPACK_FILES_MAX = 4096;
const webAddress = z.string().min(1).max(4096);
const host = z.string().min(1).max(256);
/** `@msm/interop`'s `MrpackIndex`, as the open answer carries it (B1343). */
const mrpackIndex = z
  .object({
    formatVersion: z.literal(1),
    name: z.string().max(512),
    versionId: z.string().max(512),
    summary: z.string().max(2048).optional(),
    minecraft: z.string().max(256).nullable(),
    loaders: z
      .array(
        z
          .object({
            id: z.enum(['fabric-loader', 'quilt-loader', 'forge', 'neoforge']),
            version: z.string().max(256),
          })
          .strict(),
      )
      .max(8),
    otherDependencies: z.array(z.string().max(256)).max(256),
    files: z
      .array(
        z
          .object({
            path: packPath,
            sha1,
            sha512,
            env: z.object({ client: sideSupport, server: sideSupport }).strict(),
            downloads: z.array(webAddress).max(64),
            hosts: z.array(host).max(64),
            fileSize: size,
          })
          .strict(),
      )
      .max(MRPACK_FILES_MAX),
    skipped: z
      .array(
        z
          .object({
            path: z.string().max(1024),
            reason: z.enum(['no-hashes', 'duplicate', 'not-a-file']),
          })
          .strict(),
      )
      .max(MRPACK_FILES_MAX),
    overrides: z
      .array(
        z
          .object({
            path: packPath,
            side: mrpackSide,
            entry: packPath,
            size,
            nested: z.boolean(),
            tooLarge: z.boolean(),
          })
          .strict(),
      )
      .max(BRING_IN_ENTRIES_MAX),
    found: z
      .array(
        z
          .object({
            path: packPath,
            side: mrpackSide,
            kind: z.enum([
              'resourcepack',
              'datapack',
              'datapack-and-resourcepack',
              'shaderpack',
              'mod',
            ]),
            archive: z.boolean(),
            files: z.array(packPath).max(BRING_IN_ENTRIES_MAX),
          })
          .strict(),
      )
      .max(BRING_IN_ENTRIES_MAX),
    outside: z.array(z.string().max(1024)).max(BRING_IN_ENTRIES_MAX),
  })
  .strict();
const opened = z
  .object({
    handle,
    name: fileName,
    source: z.enum(['archive', 'folder']),
    fileBytes: size.nullable(),
    sha512: sha512.nullable(),
    sha1: sha1.nullable(),
    identity: z
      .object({
        kind: packKind,
        hasPackMeta: z.boolean(),
        hasData: z.boolean(),
        hasAssets: z.boolean(),
      })
      .strict(),
    rootPrefix: z.string().max(1024),
    packMeta: z
      .union([
        z.object({ ok: z.literal(true), meta: packMeta }).strict(),
        z.object({ ok: z.literal(false), reason: text }).strict(),
      ])
      .nullable(),
    mod: mod.nullable(),
    entries: z
      .array(
        z
          .object({
            path: packPath,
            size,
            kind: fileKind,
            nested: z.boolean(),
            tooLarge: z.boolean(),
          })
          .strict(),
      )
      .max(BRING_IN_ENTRIES_MAX),
    junk: z.array(leftOut).max(BRING_IN_ENTRIES_MAX),
    outside: z.array(leftOut).max(BRING_IN_ENTRIES_MAX),
    totalBytes: size,
    originalKeepable: z.boolean(),
    bedrock: bedrock.optional(),
    modpack: mrpackIndex.optional(),
  })
  .strict();
const openAnswer = z.union([
  z.object({ ok: z.literal(true), opened }).strict(),
  z
    .object({
      ok: z.literal(false),
      cancelled: z.boolean(),
      reason: text,
      kind: packKind.nullable(),
      path: absolutePath.optional(),
    })
    .strict(),
]);
const source = z.union([
  z.object({ type: z.literal('pick'), what: z.enum(['file', 'folder']) }).strict(),
  z.object({ type: z.literal('path'), path: absolutePath }).strict(),
  z.object({ type: z.literal('game'), id: sourceId }).strict(),
  z.object({ type: z.literal('download'), sha512, fileName }).strict(),
]);
const progressId = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/);
const readBytes = z.custom<Uint8Array>(
  (value) => value instanceof Uint8Array && value.byteLength <= BRING_IN_ANSWER_MAX_BYTES,
  { message: 'Expected a Uint8Array of at most 32 MB' },
);
const readAnswer = z.union([
  z.object({ path: packPath, ok: z.literal(true), bytes: readBytes, from: size, size }).strict(),
  z
    .object({
      path: packPath,
      ok: z.literal(false),
      reason: z.enum(['not-found', 'too-large', 'not-allowed', 'damaged', 'later']),
      message: text,
    })
    .strict(),
]);
const planPath = z.string().min(1).max(1024);
const writeAnswer = z.union([
  z
    .object({
      ok: z.literal(true),
      root: absolutePath,
      files: count,
      copied: count,
      bytes: size,
      original: z.enum(['kept', 'not-asked', 'too-large', 'folder']),
      leftOut: z
        .array(z.object({ to: z.string().max(1024), reason: text }).strict())
        .max(BRING_IN_PLAN_MAX)
        .optional(),
    })
    .strict(),
  z.object({ ok: z.literal(false), reason: text }).strict(),
]);
const gameSources = z
  .object({
    sources: z
      .array(
        z
          .object({
            id: sourceId,
            type: z.enum(['resourcepack', 'datapack', 'mod']),
            name: fileName,
            isFolder: z.boolean(),
            size: size.nullable(),
            gameFolder: z.object({ id: text, name: text }).strict(),
            world: z.object({ folder: fileName, name: text }).strict().nullable(),
          })
          .strict(),
      )
      .max(BRING_IN_GAME_SOURCES_MAX),
    cut: z.boolean(),
  })
  .strict();
const registryId = z
  .string()
  .max(512)
  .regex(/^[a-z0-9_.-]+:[a-z0-9_./-]+$/);
const finite = z.number().finite();
const registered = z
  .object({
    readAt: z.string().max(64),
    file: z
      .object({
        formatVersion: z.literal(1),
        mcVersion,
        namespaces: z.record(
          z.string().regex(/^[a-z0-9_.-]{1,64}$/),
          z
            .object({
              blocks: z.array(
                z
                  .object({ id: registryId, hardness: finite, resistance: finite, light: count })
                  .strict(),
              ),
              items: z.array(
                z
                  .object({ id: registryId, maxStack: count, maxDamage: count, food: z.boolean() })
                  .strict(),
              ),
              entities: z.array(
                z
                  .object({ id: registryId, category: text, width: finite, height: finite })
                  .strict(),
              ),
              sounds: z.array(registryId),
            })
            .strict(),
        ),
      })
      .strict(),
  })
  .strict()
  .nullable();

const failure = z
  .object({
    ok: z.literal(false),
    code: z.enum([
      'rate-limited',
      'unreachable',
      'bad-answer',
      'bad-request',
      'refused-address',
      'too-large',
      'hash-mismatch',
    ]),
    message: text,
    retryAfterSeconds: count.nullable(),
  })
  .strict();
const modrinthId = z.string().regex(/^[A-Za-z0-9_.+-]{1,64}$/);
const loader = z.string().regex(/^[a-z0-9_-]{1,32}$/);
const address = z.string().max(2048);
const hit = z
  .object({
    projectId: modrinthId,
    slug: modrinthId,
    title: text,
    author: text,
    description: longText,
    downloads: count,
    iconUrl: address.nullable(),
    licenceId: text,
    updated: text,
    types: z.array(text).max(16),
  })
  .strict();
const versionFile = z
  .object({
    fileName,
    size,
    primary: z.boolean(),
    url: address,
    sha1: z.string().regex(/^(?:[0-9a-f]{40})?$/),
    sha512: z.string().regex(/^(?:[0-9a-f]{128})?$/),
  })
  .strict();
const version = z
  .object({
    versionId: text,
    projectId: text,
    name: text,
    versionNumber: text,
    published: text,
    loaders: z.array(text).max(64),
    gameVersions: z.array(text).max(4096),
    files: z.array(versionFile).max(64),
  })
  .strict();
const project = z
  .object({
    projectId: modrinthId,
    slug: modrinthId,
    title: text,
    description: longText,
    types: z.array(text).max(16),
    licence: z.object({ id: text, name: text, url: address.nullable() }).strict(),
    sourceUrl: address.nullable(),
    issuesUrl: address.nullable(),
    pageUrl: address,
    iconUrl: address.nullable(),
    members: z.array(text).max(256),
  })
  .strict();

/** The `bringIn:*` and `onlinePacks:*` channels' schemas, by the name each is served under. */
export const bringInContract = {
  open: {
    request: typed<BringInOpenRequest>(
      z
        .object({
          source,
          progressId: progressId.optional(),
          accept: z.literal('modpack').optional(),
        })
        .strict(),
    ),
    response: typed<BringInOpenAnswer>(openAnswer),
  },
  read: {
    request: typed<BringInReadRequest>(
      z
        .object({
          handle,
          files: z
            .array(z.object({ path: packPath, from: size.optional() }).strict())
            .min(1)
            .max(BRING_IN_READ_MAX_PATHS),
        })
        .strict(),
    ),
    response: typed<BringInReadAnswer[]>(
      z
        .array(readAnswer)
        .max(BRING_IN_READ_MAX_PATHS)
        .refine(
          (answers) =>
            answers.reduce((sum, answer) => sum + (answer.ok ? answer.bytes.byteLength : 0), 0) <=
            BRING_IN_ANSWER_MAX_BYTES,
          { message: 'Too many bytes in one answer' },
        ),
    ),
  },
  close: {
    request: typed<BringInCloseRequest>(z.object({ handle }).strict()),
    response: z.void(),
  },
  writeProject: {
    request: typed<BringInWriteRequest>(
      z
        .object({
          handle,
          parent: absolutePath,
          folderName: fileName,
          files: z
            .array(
              z.object({ path: planPath, text: z.string().max(BRING_IN_PLAN_TEXT_MAX) }).strict(),
            )
            .min(1)
            .max(BRING_IN_PLAN_MAX),
          copies: z
            .array(
              z
                .object({
                  from: packPath,
                  to: planPath,
                  convert: z.literal('tga-to-png').optional(),
                })
                .strict(),
            )
            .max(BRING_IN_PLAN_MAX),
          keepOriginal: z.boolean(),
          progressId: progressId.optional(),
        })
        .strict(),
    ),
    response: typed<BringInWriteAnswer>(writeAnswer),
  },
  gameSources: {
    request: z.undefined(),
    response: typed<BringInGameSources>(gameSources),
  },
  registered: {
    request: typed<BringInRegisteredRequest>(z.object({ mcVersion }).strict()),
    response: typed<BringInRegistered | null>(registered),
  },
  search: {
    request: typed<OnlinePacksSearchRequest>(
      z
        .object({
          query: z.string().max(200),
          type: z.enum(['datapack', 'resourcepack', 'mod', 'modpack']),
          mcVersion: mcVersion.nullable().optional(),
          loader: loader.optional(),
          sort: z.enum(['relevance', 'downloads', 'newest']).optional(),
          offset: z.number().int().min(0).max(100_000).optional(),
          limit: z.number().int().min(1).max(100).optional(),
        })
        .strict(),
    ),
    response: typed<OnlinePacksSearchAnswer>(
      z.union([
        z
          .object({
            ok: z.literal(true),
            hits: z.array(hit).max(100),
            total: count,
            offset: count,
            limit: count,
          })
          .strict(),
        failure,
      ]),
    ),
  },
  project: {
    request: typed<{ id: string }>(z.object({ id: modrinthId }).strict()),
    response: typed<OnlinePacksProjectAnswer>(
      z.union([z.object({ ok: z.literal(true), project: project.nullable() }).strict(), failure]),
    ),
  },
  versions: {
    request: typed<OnlinePacksVersionsRequest>(
      z
        .object({
          id: modrinthId,
          loaders: z.array(loader).max(8),
          mcVersion: mcVersion.nullable().optional(),
        })
        .strict(),
    ),
    response: typed<OnlinePacksVersionsAnswer>(
      z.union([
        z.object({ ok: z.literal(true), versions: z.array(version).max(4096) }).strict(),
        failure,
      ]),
    ),
  },
  download: {
    request: typed<OnlinePacksDownloadRequest>(
      z
        .object({
          file: z.object({ fileName, url: address, size, sha512 }).strict(),
        })
        .strict(),
    ),
    response: typed<OnlinePacksDownloadAnswer>(
      z.union([
        z
          .object({
            ok: z.literal(true),
            download: z.object({ sha512, fileName, size }).strict(),
          })
          .strict(),
        failure,
      ]),
    ),
  },
  byHash: {
    request: typed<OnlinePacksByHashRequest>(z.object({ sha1 }).strict()),
    response: typed<OnlinePacksByHashAnswer>(
      z.union([z.object({ ok: z.literal(true), version: version.nullable() }).strict(), failure]),
    ),
  },
} as const;
