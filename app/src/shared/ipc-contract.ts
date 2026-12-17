/**
 * The typed, versioned IPC contract between the renderer and the main process (ADR 0007).
 * One zod schema per request and per response; {@link IpcApi} is derived from them. Binary
 * payloads travel as `Uint8Array` (structured clone).
 *
 * @packageDocumentation
 */

import {
  AI_IMAGES_MAX,
  aiImageSchema,
  aiModeSchema,
  aiPluginToolSchema,
  aiRunLimitsSchema,
  aiSettingsSchema,
  PLUGIN_TOOLS_MAX,
} from '@msm/ai';
import type { Modpack, ModpackMod } from '@msm/core';
import {
  APP_POINT_NAMES,
  type AppPointName,
  CONTENT_CAPABILITIES,
  EXPERIMENTAL_POINTS,
  isPermittedHost,
  isProjectRelativePath,
  MANIFEST_LIMITS,
  PLUGIN_PERMISSION_CODES,
  type PluginCallErrorCode,
  type PluginCapabilityName,
  type PluginPermissionCode,
  POINT_PERMISSIONS,
  VIEW_KIT_VERSION,
} from '@msm/plugin-api';
import { z } from 'zod';
import {
  AI_PICTURE_SERVICES,
  AI_PICTURE_STYLES,
  AI_PICTURES_IMAGE_MAX_BYTES,
  AI_PICTURES_KEY_MAX,
  AI_PICTURES_MAX_COUNT,
  AI_PICTURES_MAX_EDGE,
  AI_PICTURES_MIN_EDGE,
  AI_PICTURES_PROMPT_MAX,
  AI_PICTURES_REFERENCE_MAX_EDGE,
} from './ai-pictures';
import { bedrockDevContract, bedrockExportContract } from './bedrock-export-contract';
import { bringInContract } from './bring-in-contract';
import { changedJarContract } from './changed-jar';
import { convertWorldContract } from './convert-world-contract';
import { copyBuildingContract } from './copy-building-contract';
import { DRAWING_KINDS } from './drawing';
import { historyContract } from './history-contract';
import {
  BROKER_REFUSALS,
  type InvokeChannel,
  InvokeChannels,
  PLUGIN_CAPABILITIES,
  PLUGIN_DATA_MAX_BYTES,
  PLUGIN_DEV_FOLDERS_MAX,
  PLUGIN_FETCH_BODY_MAX_BYTES,
  PLUGIN_FETCH_HEADERS_MAX,
  PLUGIN_FETCH_RESPONSE_MAX_BYTES,
  PLUGIN_FETCH_URL_MAX,
  PLUGIN_LOCALE_MAX_BYTES,
  PLUGIN_LOCALES_MAX,
  PLUGIN_MAIN_MAX_BYTES,
  PLUGIN_PACKAGE_MAX_BYTES,
  PLUGIN_SCHEMA_MAX_BYTES,
  PLUGIN_SCHEMAS_MAX,
  PLUGIN_SOURCES,
  PLUGIN_STATUSES,
  PLUGINS_MAX,
  SAFE_MODE_REASONS,
  UPDATE_DISABLED_REASONS,
  UPDATE_NOTES_MAX,
  UPDATE_STATUS_MESSAGE_MAX,
  VENDORED_KEYS,
} from './ipc-channels';
import {
  MODPACK_DOWNLOAD_MAX,
  MODPACK_DOWNLOAD_MAX_BYTES,
  MODPACK_DOWNLOAD_URLS_MAX,
  MODPACK_FIND_MAX,
  MODPACK_KEPT_MAX,
} from './modpack-bring-in';
import { publishContract } from './publish-contract';
import { RECOVERY_NOTICE_PLUGINS_MAX } from './recovery-notice';
import { templatesContract } from './templates-contract';
import { togetherContract } from './together-contract';

export type {
  AiEventPayload,
  BrokerRefusal,
  InvokeChannel,
  MenuCommand,
  MenuOpenRecent,
  MinecraftProgress,
  PluginCapability,
  PluginProblemCode,
  PluginSource,
  PluginStatus,
  SafeModeReason,
  UpdateDisabledReason,
  UpdateStatus,
  VendoredKeyName,
} from './ipc-channels';
export {
  AI_EVENT_TYPES,
  BROKER_REFUSALS,
  EventChannels,
  InvokeChannels,
  IPC_VERSION,
  isAiEventPayload,
  isMenuCommand,
  isMenuOpenRecent,
  isMinecraftProgress,
  isUpdateStatus,
  MENU_COMMANDS,
  MINECRAFT_PROGRESS_PHASES,
  PLUGIN_CAPABILITIES,
  PLUGIN_DATA_MAX_BYTES,
  PLUGIN_FETCH_BODY_MAX_BYTES,
  PLUGIN_FETCH_HEADERS_MAX,
  PLUGIN_FETCH_RESPONSE_MAX_BYTES,
  PLUGIN_FETCH_URL_MAX,
  PLUGIN_LOCALE_MAX_BYTES,
  PLUGIN_LOCALES_MAX,
  PLUGIN_MAIN_MAX_BYTES,
  PLUGIN_PACKAGE_EXTENSION,
  PLUGIN_PACKAGE_FILES_MAX,
  PLUGIN_PACKAGE_MAX_BYTES,
  PLUGIN_PACKAGE_UNPACKED_MAX_BYTES,
  PLUGIN_SCHEMA_MAX_BYTES,
  PLUGIN_SCHEMAS_MAX,
  PLUGIN_SOURCES,
  PLUGIN_STATUSES,
  PLUGINS_MAX,
  PluginProblemCodes,
  SAFE_MODE_REASONS,
  UNSUPPORTED_PLUGIN_CAPABILITIES,
  UPDATE_DISABLED_REASONS,
  UPDATE_NOTES_MAX,
  VENDORED_KEYS,
} from './ipc-channels';

/** The smallest thumbnail edge length, in pixels. */
export const THUMBNAIL_MIN_SIZE = 8;
/** The largest thumbnail edge length, in pixels. */
export const THUMBNAIL_MAX_SIZE = 512;

/** The largest Home picture a plugin may ship (B849, ADR 0137 D2 `homeRows`). */
export const PLUGIN_PICTURE_MAX_BYTES = 64 * 1024;
/** The most Home pictures one plugin's data file may name (one row of 12 cards). */
export const PLUGIN_PICTURES_MAX = 12;
/** A picture's base64 length at most. */
const PLUGIN_PICTURE_BASE64_MAX = Math.ceil(PLUGIN_PICTURE_MAX_BYTES / 3) * 4;

const noRequest = z.undefined();
const voidResponse = z.void();
const pathRequest = z.object({ path: z.string().min(1) }).strict();
const bytes = z.custom<Uint8Array>((value) => value instanceof Uint8Array, {
  message: 'Expected a Uint8Array',
});
/** A Minecraft version id used as one cache folder name: no separators, not `.` or `..`. */
const mcVersion = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9._+-]+$/)
  .refine((value) => value !== '.' && value !== '..', { message: 'Not a version id' });
/** An absolute path chosen by the user or returned by main; main checks it further. */
/** The most files the read-only Java project scan returns (B822, ADR 0136 D8). */
export const JAVA_SCAN_MAX_FILES = 8000;
/** The most characters of one file the Java project scan returns (one megabyte of bytes). */
export const JAVA_SCAN_MAX_FILE_CHARS = 1024 * 1024;
const absolutePath = z.string().min(1).max(4096);
const fileFilters = z
  .array(z.object({ name: z.string(), extensions: z.array(z.string().min(1)) }).strict())
  .max(16);
/** A plain file name: no directory separators, not `.` or `..`. */
const fileName = z
  .string()
  .min(1)
  .max(255)
  .regex(/^[^/\\\0]+$/)
  .refine((value) => value !== '.' && value !== '..', { message: 'Not a file name' });
const assetCacheInfo = z
  .object({
    version: z.string(),
    jarSha1: z.string(),
    jarPath: z.string().max(4096),
    dataFolders: z.array(z.string().max(256)).max(256),
    fileCount: z.number().int().nonnegative(),
    byteCount: z.number().int().nonnegative(),
    extractedAt: z.string(),
    schemaVersion: z.literal(8),
  })
  .strict();
/** The most worldgen files one answer may carry (both targets have about 1,300; ADR 0119 D4). */
export const WORLDGEN_FILES_MAX = 20_000;
/**
 * A cached vanilla worldgen answer (ADR 0119 D4): folder key to id to JSON. The JSON is not
 * walked here (about 2 MB); main builds it from the cache, and the engine checks every file.
 */
const worldgenFileMap = z
  .record(z.string().min(1).max(256), z.record(z.string().min(1).max(512), z.unknown()))
  .refine(
    (folders) =>
      Object.values(folders).reduce((sum, files) => sum + Object.keys(files).length, 0) <=
      WORLDGEN_FILES_MAX,
    { message: 'Too many worldgen files' },
  );
const vanillaWorldgenFiles = z
  .object({
    version: z.string().max(64),
    files: worldgenFileMap,
    fileCount: z.number().int().nonnegative().max(WORLDGEN_FILES_MAX),
    resolvedBiomeLists: z.record(z.string(), z.unknown()).nullable(),
  })
  .strict();
/**
 * The most vanilla data files one live views answer may carry (all the cache's folders together
 * are about 7,600 on each target with the recipes, B1165; ADR 0120 D11).
 */
export const DATA_FILES_MAX = 20_000;
/** A `data/minecraft/` folder key such as `loot_table` or `tags/item` (`isDataFolder` in interop). */
const dataFolderKey = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[a-z0-9_]+(?:\/[a-z0-9_]+)*$/);
const vanillaDataFiles = z
  .object({
    version: z.string().max(64),
    folders: z
      .record(dataFolderKey, z.record(z.string().min(1).max(512), z.unknown()))
      .refine(
        (folders) =>
          Object.values(folders).reduce((sum, files) => sum + Object.keys(files).length, 0) <=
          DATA_FILES_MAX,
        { message: 'Too many data files' },
      ),
    fileCount: z.number().int().nonnegative().max(DATA_FILES_MAX),
  })
  .strict();
/** The most template ids one `minecraft:structureTemplates` call asks (interop's limit). */
export const STRUCTURE_TEMPLATE_IDS_MAX = 256;
/** The largest structure template file answered (2 MB as stored; vanilla's largest is about 80 KB). */
export const STRUCTURE_TEMPLATE_MAX_BYTES = 2 * 1024 * 1024;
/** The most bytes of templates one answer carries (32 MB; every vanilla template is about 4.2 MB). */
export const STRUCTURE_TEMPLATES_MAX_TOTAL_BYTES = 32 * 1024 * 1024;
/**
 * A vanilla structure template id, `minecraft:<path>` (`isStructureTemplateId` in interop): lower
 * case, digits, `_`, `-`, `.` in `/`-separated parts, no `.` or `..` part, at most 256 after the
 * namespace.
 */
const structureTemplateId = z
  .string()
  .min('minecraft:'.length + 1)
  .max('minecraft:'.length + 256)
  .regex(/^minecraft:[a-z0-9_.-]+(?:\/[a-z0-9_.-]+)*$/)
  .refine(
    (value) =>
      !value
        .slice('minecraft:'.length)
        .split('/')
        .some((part) => /^\.+$/.test(part)),
    {
      message: 'Not a template id',
    },
  );
const vanillaStructureTemplates = z
  .object({
    version: z.string().max(64),
    templates: z
      .record(
        structureTemplateId,
        z.custom<Uint8Array>(
          (value) =>
            value instanceof Uint8Array && value.byteLength <= STRUCTURE_TEMPLATE_MAX_BYTES,
          { message: 'Expected a Uint8Array of at most 2 MB' },
        ),
      )
      .refine(
        (templates) => {
          const values = Object.values(templates);
          return (
            values.length <= STRUCTURE_TEMPLATE_IDS_MAX &&
            values.reduce((sum, bytes) => sum + bytes.byteLength, 0) <=
              STRUCTURE_TEMPLATES_MAX_TOTAL_BYTES
          );
        },
        { message: 'Too many template bytes' },
      ),
    missing: z.array(structureTemplateId).max(STRUCTURE_TEMPLATE_IDS_MAX),
    refused: z.array(structureTemplateId).max(STRUCTURE_TEMPLATE_IDS_MAX),
  })
  .strict();
/** The largest object `minecraft:assetObject` answers (16 MB; B619 3S1). */
export const ASSET_OBJECT_MAX_BYTES = 16 * 1024 * 1024;
/** An asset store index key such as `minecraft/sounds/mob/wolf/bark1.ogg`; main checks it further. */
const assetKey = z
  .string()
  .min(1)
  .max(512)
  .regex(/^minecraft\/[a-z0-9_./-]+$/)
  .refine((value) => !value.split('/').some((part) => part === '' || /^\.+$/.test(part)), {
    message: 'Not an index key',
  });
const assetObjectAnswer = z.union([
  z
    .object({
      ok: z.literal(true),
      bytes: z.custom<Uint8Array>(
        (value) => value instanceof Uint8Array && value.byteLength <= ASSET_OBJECT_MAX_BYTES,
        { message: 'Expected a Uint8Array of at most 16 MB' },
      ),
    })
    .strict(),
  z
    .object({
      ok: z.literal(false),
      reason: z.enum([
        'not_set_up',
        'no_index',
        'not_listed',
        'not_allowed',
        'too_large',
        'missing',
      ]),
    })
    .strict(),
]);
/** The largest of Minecraft's own files the reader answers (ADR 0150 D2). */
export const MINECRAFT_FILE_MAX_BYTES = 16 * 1024 * 1024;
/** The most bytes one `minecraft:readFiles` answer carries in all. */
export const MINECRAFT_FILES_ANSWER_MAX_BYTES = 32 * 1024 * 1024;
/** The most paths one `minecraft:readFiles` request asks for. */
export const MINECRAFT_FILES_MAX_PATHS = 64;
/** The most jar entries and store keys a listing carries (a jar holds at most 65,535 entries). */
export const MINECRAFT_FILES_LIST_MAX = 100_000;
/**
 * A path of one of Minecraft's own files: a jar path below `assets/minecraft/` or
 * `data/minecraft/`, or an asset store key below `minecraft/`; main checks it further.
 */
const minecraftFilePath = z
  .string()
  .min(1)
  .max(1024)
  .regex(/^(?:assets\/minecraft|data\/minecraft|minecraft)\/[A-Za-z0-9_.+/-]+$/)
  .refine((value) => !value.split('/').some((part) => part === '' || /^\.+$/.test(part)), {
    message: "Not a path of Minecraft's files",
  });
const minecraftFileFailure = z.enum(['no-minecraft', 'not-found', 'too-large', 'not-allowed']);
const minecraftFileBytes = z.custom<Uint8Array>(
  (value) => value instanceof Uint8Array && value.byteLength <= MINECRAFT_FILE_MAX_BYTES,
  { message: 'Expected a Uint8Array of at most 16 MB' },
);
const minecraftFileAnswer = z.union([
  z.object({ ok: z.literal(true), bytes: minecraftFileBytes }).strict(),
  z.object({ ok: z.literal(false), reason: minecraftFileFailure }).strict(),
]);
const minecraftPathAnswer = z.union([
  z.object({ path: z.string().max(1024), ok: z.literal(true), bytes: minecraftFileBytes }).strict(),
  z
    .object({ path: z.string().max(1024), ok: z.literal(false), reason: minecraftFileFailure })
    .strict(),
]);
const minecraftFileSize = z.number().int().nonnegative();
const minecraftFilesListing = z
  .object({
    version: z.string().max(128),
    jar: z
      .array(z.object({ path: z.string().max(1024), size: minecraftFileSize }).strict())
      .max(MINECRAFT_FILES_LIST_MAX),
    store: z
      .array(z.object({ key: z.string().max(512), size: minecraftFileSize }).strict())
      .max(MINECRAFT_FILES_LIST_MAX),
  })
  .strict();
/** A built-in target id (main looks it up; an unknown one is refused there). */
const knownTargetId = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9][a-z0-9._-]*$/);
/** The longest vanilla name `minecraft:names` carries (B656). */
export const VANILLA_NAME_MAX = 200;
/** The most names of one sort `minecraft:names` carries (about 1,500 items today). */
export const VANILLA_NAMES_MAX = 10_000;
const vanillaNameMap = (key: RegExp) =>
  z
    .record(z.string().max(160).regex(key), z.string().min(1).max(VANILLA_NAME_MAX))
    .refine((names) => Object.keys(names).length <= VANILLA_NAMES_MAX, {
      message: 'Too many names',
    });
const vanillaIdNames = vanillaNameMap(/^minecraft:[a-z0-9_]+$/);
/** The English names of a target's vanilla things (ADR 0124 D3, B656). */
const vanillaNames = z
  .object({
    version: z.string().max(64),
    blocks: vanillaIdNames,
    items: vanillaIdNames,
    entityTypes: vanillaIdNames,
    biomes: vanillaIdNames,
    effects: vanillaIdNames,
    enchantments: vanillaIdNames,
    potions: vanillaIdNames,
    subtitles: vanillaNameMap(/^[a-z0-9_]+(?:\.[a-z0-9_]+)*$/),
  })
  .strict();
/** A guide page name: a file of the guide folder without `.md` (ADR 0124 D14). */
const guidePageName = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/);
/** The largest guide page served (main refuses larger files). */
export const GUIDE_PAGE_MAX_CHARS = 1024 * 1024;
/** The most guide pages and sections an index carries. */
export const GUIDE_INDEX_PAGES_MAX = 200;
export const GUIDE_INDEX_SECTIONS_MAX = 5000;
const guideIndex = z
  .object({
    pages: z
      .array(z.object({ page: guidePageName, title: z.string().max(200) }).strict())
      .max(GUIDE_INDEX_PAGES_MAX),
    sections: z
      .array(
        z
          .object({
            page: guidePageName,
            level: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
            heading: z.string().min(1).max(200),
            anchor: z.string().max(256),
            alias: z.string().min(1).max(256).optional(),
            sentence: z.string().max(300),
          })
          .strict(),
      )
      .max(GUIDE_INDEX_SECTIONS_MAX),
  })
  .strict();
/** A pack zip file name, as written by installs and combined exports. */
export const PACK_FILE_NAME = /^[A-Za-z0-9._ -]+\.zip$/;
const packFileName = z.string().max(255).regex(PACK_FILE_NAME);
/** A world folder name under `saves/`: one path segment, not `.` or `..`. */
const worldDir = z
  .string()
  .min(1)
  .max(255)
  .regex(/^[^/\\\0:]+$/)
  .refine((value) => value !== '.' && value !== '..', { message: 'Not a folder name' });

/** The largest mcfunction source accepted over IPC (mirrors the service's 2 MB guard). */
export const MCFUNCTION_MAX_SOURCE_LENGTH = 2 * 1024 * 1024;
/** The most project ids, over all categories, one mcfunction request may declare. */
export const MCFUNCTION_MAX_PROJECT_IDS = 50_000;
/** The largest completion limit a request may ask for. */
export const MCFUNCTION_MAX_COMPLETION_LIMIT = 10_000;
/**
 * The most files one export folder write may hold: two pack zips for a combined export, or
 * every structure file of a plugin exporter (`structure-nbt`, `sponge-schematic`).
 */
export const EXPORT_MAX_FILES = 4096;

/**
 * Whether `name` may be written into an export folder: a single pack zip name, or a relative
 * `/`-separated path (structure files, or whatever a plugin exporter writes) of at most
 * {@link EXPORT_TREE_MAX_DEPTH} segments, each matching {@link EXPORT_TREE_SEGMENT} and not
 * starting with `.` (so no `.`, `..` or hidden files). At most 255 characters. Main also
 * checks the real path stays inside the picked folder.
 */
export function isExportFileName(name: string): boolean {
  if (name.length > 255) return false;
  if (PACK_FILE_NAME.test(name)) return true;
  const segments = name.split('/');
  return (
    segments.length <= EXPORT_TREE_MAX_DEPTH &&
    segments.every((segment) => EXPORT_TREE_SEGMENT.test(segment) && !segment.startsWith('.'))
  );
}

/** The deepest path an export tree may hold, in segments (ADR 0033 D4). */
export const EXPORT_TREE_MAX_DEPTH = 16;
/** The most files one export tree may hold (ADR 0033 D4). */
export const EXPORT_TREE_MAX_FILES = 4096;
/** One segment of an export tree path. */
export const EXPORT_TREE_SEGMENT = /^[A-Za-z0-9_.-]+$/;

/**
 * Whether `path` may be written by `exports.writeTree`: `/`-separated segments of
 * {@link EXPORT_TREE_SEGMENT}, none `.` or `..`, at least two (root folder and file) and at
 * most {@link EXPORT_TREE_MAX_DEPTH}, at most 1024 characters.
 */
export function isExportTreePath(path: string): boolean {
  if (path.length === 0 || path.length > 1024) return false;
  const segments = path.split('/');
  return (
    segments.length >= 2 &&
    segments.length <= EXPORT_TREE_MAX_DEPTH &&
    segments.every(
      (segment) => EXPORT_TREE_SEGMENT.test(segment) && segment !== '.' && segment !== '..',
    )
  );
}

const exportTreePath = z.string().max(1024).refine(isExportTreePath, {
  message: 'Not an export tree path',
});

/** The largest script source accepted over IPC (as mcfunction's). */
export const SCRIPT_MAX_SOURCE_LENGTH = MCFUNCTION_MAX_SOURCE_LENGTH;
/** The largest typings text accepted over IPC. */
export const SCRIPT_MAX_TYPINGS_LENGTH = 1024 * 1024;
/** A script's name: its output path (`msm/<ns>/script/<path>.ts`). */
export const SCRIPT_NAME = /^[A-Za-z0-9_./-]+$/;
const scriptColumn = z.number().int().nonnegative();
const scriptName = z.string().min(1).max(512).regex(SCRIPT_NAME);
const scriptDiagnostic = z
  .object({
    severity: z.enum(['error', 'warning']),
    code: z.enum(['typescript.syntax', 'typescript.semantic']),
    tsCode: z.number().int().nonnegative(),
    message: z.string().max(8192),
    line: scriptColumn,
    start: scriptColumn,
    end: scriptColumn,
    offset: z.object({ start: scriptColumn, end: scriptColumn }).strict(),
  })
  .strict();

const exportFileName = z.string().max(255).refine(isExportFileName, {
  message: 'Not an export file name',
});

const targetId = z.string().min(1).max(128);
/** A mod loader Play and Test in Minecraft run on (ADR 0159 D6, B1414). */
const playLoader = z.enum(['fabric', 'neoforge']);
const mcfunctionSource = z.string().max(MCFUNCTION_MAX_SOURCE_LENGTH);
const mcfunctionUri = z.string().min(1).max(4096);
const projectIds = z
  .record(
    z
      .string()
      .min(1)
      .max(128)
      .regex(/^[a-z0-9_./-]+$/),
    z.array(z.string().min(1).max(512)),
  )
  .refine(
    (record) =>
      Object.values(record).reduce((total, ids) => total + ids.length, 0) <=
      MCFUNCTION_MAX_PROJECT_IDS,
    { message: `At most ${MCFUNCTION_MAX_PROJECT_IDS} project ids` },
  );
const lineRange = z.number().int().nonnegative();
const mcfunctionProblem = z
  .object({
    severity: z.enum(['error', 'warning', 'info']),
    code: z.string().regex(/^mcfunction\.(parse|check|lint\..+)$/),
    message: z.string(),
    line: lineRange,
    start: lineRange,
    end: lineRange,
    offset: z.object({ start: lineRange, end: lineRange }).strict(),
  })
  .strict();
const mcfunctionCompletion = z
  .object({
    label: z.string(),
    insertText: z.string(),
    kind: z.string(),
    detail: z.string().optional(),
  })
  .strict();
const worldInfo = z
  .object({ dir: z.string().min(1), name: z.string(), lastModified: z.string() })
  .strict();

const updateSettings = z.object({ autoCheck: z.boolean() }).strict();

/** The most backups per world `backups.keep` may ask for (ADR 0102 D1). */
export const WORLD_BACKUPS_KEEP_MAX = 50;

/**
 * The longest style text that crosses IPC (ADR 0140 D4): 200 picks in each of six families,
 * the pinned looks and the kept palettes stay well below it.
 */
export const ART_STYLE_MAX_CHARS = 4 * 1024 * 1024;

/** A problem with a style file, in a plain sentence. */
const artStyleProblem = z.string().max(1000);
/** The default of `backups.keep`. */
export const WORLD_BACKUPS_KEEP_DEFAULT = 5;

const worldBackupSettings = z
  .object({
    beforeInstall: z.boolean(),
    keep: z.number().int().min(1).max(WORLD_BACKUPS_KEEP_MAX),
  })
  .strict();

/** The offer card's settings (ADR 0133 D3). */
const instanceSettings = z
  .object({
    ask: z.enum(['first-time', 'always', 'never']),
    madeByItself: z.array(z.enum(['test', 'plain', 'pack', 'map', 'server'])).max(5),
  })
  .strict();

/** The local server's settings (ADR 0133 D7). */
const localServerSettings = z.object({ whiteList: z.boolean(), onlineMode: z.boolean() }).strict();

/** The looks settings main keeps (ADR 0143 D11: **Size of everything**). */
const looksSettings = z
  .object({
    size: z.union([
      z.literal('auto'),
      z.literal(90),
      z.literal(100),
      z.literal(110),
      z.literal(125),
      z.literal(150),
    ]),
  })
  .strict();

/** A backup folder name under `<msmHome>/backups/`: one safe segment. */
const backupSegment = worldDir;

const worldBackupRef = z
  .object({
    path: absolutePath,
    fileName: backupSegment,
    location: backupSegment,
    worldDir: backupSegment,
  })
  .strict();

const worldBackupList = z
  .object({
    folder: absolutePath,
    groups: z.array(
      z
        .object({
          location: backupSegment,
          locationName: z.string(),
          available: z.boolean(),
          worldDir: backupSegment,
          backups: z.array(
            z
              .object({
                fileName: backupSegment,
                path: absolutePath,
                size: z.number().int().nonnegative(),
                createdAt: z.string(),
              })
              .strict(),
          ),
        })
        .strict(),
    ),
  })
  .strict();

/** The most manually added folders per launcher list in settings. */
export const LAUNCHER_ROOTS_MAX = 16;
/** The launchers MSM reads (ADR 0019); mirrors `LauncherKind`. */
export const LAUNCHER_KINDS = ['official', 'prism', 'multimc', 'curseforge'] as const;
/** Mod loaders recognised in instances; mirrors `LoaderKind`. */
export const LOADER_KINDS = [
  'fabric',
  'quilt',
  'forge',
  'neoforge',
  'liteloader',
  'unknown',
] as const;
/** Problem codes a game location may carry; mirrors `GameLocationProblemView['code']`. */
export const GAME_LOCATION_PROBLEM_CODES = [
  'location.no-minecraft-component',
  'location.unreadable-metadata',
  'location.game-dir-missing',
  'location.unsupported-instance-type',
] as const;
/** An absolute path on any host: POSIX `/...`, Windows `C:\...` or `C:/...`, or UNC `\\server\...`. */
const ABSOLUTE_PATH = /^(?:\/|[A-Za-z]:[\\/]|\\\\)/;
/** An absolute path that main will store (settings); main also checks it with `node:path`. */
const absoluteHostPath = absolutePath
  .regex(ABSOLUTE_PATH, { message: 'Expected an absolute path' })
  .refine((value) => !value.includes('\0'), { message: 'Not a path' });
/** An instance folder name: one path segment, not `.` or `..`. */
const instanceFolder = z
  .string()
  .min(1)
  .max(255)
  .regex(/^[^/\\\0:]+$/)
  .refine((value) => value !== '.' && value !== '..', { message: 'Not a folder name' });
/**
 * {@link GameLocationRef} as a schema: `instance` is required for launcher instances and
 * absent for the official launcher.
 */
export const gameLocationRefSchema = z
  .object({
    launcher: z.enum(LAUNCHER_KINDS),
    root: absoluteHostPath,
    instance: instanceFolder.optional(),
  })
  .strict()
  .refine((ref) => (ref.launcher === 'official') === (ref.instance === undefined), {
    message: 'Only launcher instances name an instance folder',
  });
const launcherRoots = z.array(absoluteHostPath).max(LAUNCHER_ROOTS_MAX);
/** {@link LauncherSettings} as a schema. */
export const launcherSettingsSchema = z
  .object({
    prismDataDirs: launcherRoots,
    multimcRoots: launcherRoots,
    curseForgeRoots: launcherRoots,
  })
  .strict();
const locationWarning = z
  .object({ code: z.string().min(1).max(128), message: z.string() })
  .strict();
/** {@link GameLocationView} as a schema. */
const gameLocationView = z
  .object({
    ref: gameLocationRefSchema,
    id: z
      .string()
      .min(1)
      .max(512)
      .regex(/^[A-Za-z0-9_.:-]+$/),
    displayName: z.string(),
    mcVersion: z.string().nullable(),
    loader: z
      .object({ kind: z.enum(LOADER_KINDS), version: z.string().nullable() })
      .strict()
      .nullable(),
    gameDir: absolutePath,
    modsDir: absolutePath.nullable(),
    problems: z.array(
      z.object({ code: z.enum(GAME_LOCATION_PROBLEM_CODES), message: z.string() }).strict(),
    ),
    warnings: z.array(locationWarning),
  })
  .strict();
/** A Fabric mod id (`fabric.mod.json` `id`): a lower-case letter, then 1 to 63 of `a-z0-9_-`. */
export const FABRIC_MOD_ID = /^[a-z][a-z0-9_-]{1,63}$/;
const fabricModId = z.string().regex(FABRIC_MOD_ID);

/** The most member jars or extra mods one modpack call carries (ADR 0046). */
const MODPACK_IPC_MAX = 512;
const modpackText = z.string().min(1).max(256);
const modpackModObject = z
  .object({
    projectId: modpackText,
    versionId: modpackText,
    title: modpackText,
    fileName,
    url: z.string().max(2048),
    sha1: z.string().regex(/^[0-9a-f]{40}$/),
    sha512: z.string().regex(/^[0-9a-f]{128}$/),
    size: z.number().int().positive(),
    // ADR 0151 R3 (B1259, B1343): what a brought-in modpack said the client and server need.
    env: z
      .object({
        client: z.enum(['required', 'optional', 'unsupported', 'unknown']),
        server: z.enum(['required', 'optional', 'unsupported', 'unknown']),
      })
      .strict()
      .optional(),
  })
  .strict();
/**
 * {@link ModpackMod} as a schema: its optional `env` (B1259) is left out when absent, never
 * `undefined`, so the parsed value is the core type as it is.
 */
const modpackMod = modpackModObject as unknown as z.ZodType<ModpackMod, ModpackMod>;
const sha512Hex = z.string().regex(/^[0-9a-f]{128}$/);
/** A failed Modrinth call, as `onlinePacks:*` answers one. */
const onlineFailure = z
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
    message: z.string().max(2000),
    retryAfterSeconds: z.number().int().min(0).nullable(),
  })
  .strict();
/** A kept file's game-folder path (core's `isModpackKeptPath` checks it fully). */
const keptPath = z
  .string()
  .min(1)
  .max(1024)
  .refine(
    (value) =>
      !value.startsWith('/') &&
      // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are refused.
      !/[\u0000-\u001f:\\]/.test(value) &&
      !value.split('/').some((part) => part === '' || part === '.' || part === '..'),
    { message: 'Not a game-folder path' },
  );
const keptSide = z.enum(['both', 'client', 'server']);
const keptRef = z.object({ path: keptPath, side: keptSide }).strict();
const keptBytes = z.object({ path: keptPath, side: keptSide, data: bytes }).strict();
/** A modpack's kept file (ADR 0151 R3, B1259). */
const modpackKept = z
  .object({
    path: keptPath,
    side: keptSide,
    sha512: z.string().regex(/^[0-9a-f]{128}$/),
    size: z.number().int().min(0),
  })
  .strict();
/** A modpack's shape; main validates it fully with `parseModpack` before writing. */
const modpackShapeObject = z
  .object({
    formatVersion: z.literal(1),
    name: modpackText,
    version: modpackText,
    summary: modpackText.optional(),
    targetId,
    projects: z
      .array(z.object({ path: z.string().min(1).max(1024) }).strict())
      .max(MODPACK_IPC_MAX),
    mods: z.array(modpackMod).max(MODPACK_IPC_MAX),
    kept: z.array(modpackKept).max(MODPACK_KEPT_MAX).optional(),
    /** A brought-in pack's own Fabric Loader (ADR 0151 F19, B1351); `parseModpack` checks it. */
    fabricLoader: z.string().min(1).max(256).optional(),
    /** The modpack's loader and a NeoForge pack's own build (ADR 0159 D6, B1415). */
    loader: z.enum(['fabric', 'neoforge']).optional(),
    neoforge: z.string().min(1).max(256).optional(),
  })
  .strict();
/** {@link Modpack} as a schema: its optional `summary` and `kept` are left out when absent. */
const modpackShape = modpackShapeObject as unknown as z.ZodType<Modpack, Modpack>;
const modpackView = z
  .object({
    root: absolutePath,
    modpack: modpackShape,
    members: z
      .array(
        z
          .object({
            path: z.string().min(1).max(1024),
            root: absolutePath,
            found: z.boolean(),
            name: z.string().max(256).nullable(),
            targetId: z.string().max(128).nullable(),
          })
          .strict(),
      )
      .max(MODPACK_IPC_MAX),
  })
  .strict();
const shortVersion = z.string().min(1).max(128);
/** {@link TestInMinecraftStatus} as a schema. */
const testInMinecraftStatus = z
  .object({
    mcVersion: shortVersion,
    loader: shortVersion,
    // Empty on NeoForge, which needs no Fabric API.
    api: shortVersion.or(z.literal('')),
    modLoader: playLoader.optional(),
    location: gameLocationView.nullable(),
    mode: z.enum(['launch', 'install-only', 'blocked']),
    reason: z.string().max(1024).nullable(),
    launcherProgram: absolutePath.nullable(),
    managedInstanceName: z.string().min(1).max(255),
    managedInstanceSelected: z.boolean(),
    canCreateInstance: z.boolean(),
  })
  .strict();
/** {@link UpdateStatus} as a schema. */
export const updateStatusSchema = z.discriminatedUnion('state', [
  z.object({ state: z.literal('idle') }).strict(),
  z.object({ state: z.literal('checking') }).strict(),
  z
    .object({
      state: z.literal('available'),
      version: z.string().max(256),
      notes: z.string().max(UPDATE_NOTES_MAX).optional(),
    })
    .strict(),
  z
    .object({
      state: z.literal('not-available'),
      reason: z.literal('no-published-release').optional(),
    })
    .strict(),
  z
    .object({
      state: z.literal('downloading'),
      percent: z.number().min(0).max(100),
      version: z.string().max(256).optional(),
    })
    .strict(),
  z
    .object({
      state: z.literal('downloaded'),
      version: z.string().max(256),
      notes: z.string().max(UPDATE_NOTES_MAX).optional(),
    })
    .strict(),
  z
    .object({ state: z.literal('error'), message: z.string().max(UPDATE_STATUS_MESSAGE_MAX) })
    .strict(),
  z.object({ state: z.literal('disabled'), reason: z.enum(UPDATE_DISABLED_REASONS) }).strict(),
]);

/** The most recent projects kept in settings and sent over IPC. */
export const RECENT_PROJECTS_MAX = 10;
/** A recent project root named by the renderer; main checks it against the stored list. */
const recentRootRequest = z.object({ root: absoluteHostPath }).strict();
const recentProjectView = z
  .object({
    root: absolutePath,
    name: z.string().max(1024),
    openedAt: z.string().max(64),
    exists: z.boolean(),
  })
  .strict();

const rootResult = z.union([
  z.object({ ok: z.literal(true) }).strict(),
  z.object({ ok: z.literal(false), reason: z.string() }).strict(),
]);

/** The request and response schema of every invoke channel. */
/** A plugin id (ADR 0035 D2): lower case, digits, `.` and `-`, starting with a letter. */
export const PLUGIN_ID = /^[a-z][a-z0-9.-]*$/;
/** Namespaces no external plugin may use (ADR 0035 D2). */
export const RESERVED_PLUGIN_NAMESPACES: readonly string[] = Object.freeze(['minecraft', 'msm']);
/** A plugin's own version: semver `x.y.z` with optional pre-release and build parts. */
export const PLUGIN_VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
/** The characters of a semver range; the renderer checks the range itself. */
export const PLUGIN_API_RANGE = /^[0-9A-Za-z.^~<>=|*+ -]+$/;

/** The namespace of a plugin id: its first `.`-separated segment. */
export function pluginNamespace(id: string): string {
  return id.split('.')[0] ?? id;
}

export const pluginIdSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(PLUGIN_ID, { message: 'The id must match /^[a-z][a-z0-9.-]*$/.' })
  .refine((id) => !RESERVED_PLUGIN_NAMESPACES.includes(pluginNamespace(id)), {
    message: 'The id must not start with "msm." or "minecraft." (reserved namespaces).',
  });

const pluginRelativePath = z.string().min(1).max(512).refine(isProjectRelativePath, {
  message: 'The path must be relative, use "/" and stay inside the plugin folder.',
});

const pluginManifestBaseShape = {
  id: pluginIdSchema,
  name: z.string().trim().min(1).max(80),
  version: z.string().max(64).regex(PLUGIN_VERSION, { message: 'The version must be semver.' }),
  apiVersion: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(PLUGIN_API_RANGE, { message: 'The apiVersion must be a semver range.' }),
  main: pluginRelativePath,
  schemas: z.array(pluginRelativePath).max(PLUGIN_SCHEMAS_MAX).default([]),
  description: z.string().max(1000).optional(),
  author: z.string().max(200).optional(),
  licence: z.string().max(100).optional(),
  homepage: z
    .string()
    .max(512)
    .regex(/^https:\/\/\S+$/, { message: 'The homepage must be an https: URL.' })
    .optional(),
};

/** The manifest version 1 (ADR 0035 D2). Unknown fields are refused. */
export const pluginManifestV1Schema = z
  .object({
    manifestVersion: z.literal(1),
    ...pluginManifestBaseShape,
    capabilities: z.array(z.enum(PLUGIN_CAPABILITIES)).max(PLUGIN_CAPABILITIES.length),
  })
  .strict();

/** Every point a version 2 manifest may declare: the content points and the app points. */
const PLUGIN_V2_CAPABILITIES = [...CONTENT_CAPABILITIES, ...APP_POINT_NAMES] as [
  PluginCapabilityName,
  ...PluginCapabilityName[],
];

const LOCALE_FILE = /^locales\/[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*\.json$/;

/** The `network` permission with its hosts (ADR 0137 D6): exact host names, no wildcard. */
const networkPermissionSchema = z
  .object({
    code: z.literal('network'),
    hosts: z
      .array(
        z.string().refine(isPermittedHost, {
          message: 'Not an exact host name (no wildcard, address, port or scheme).',
        }),
      )
      .min(1)
      .max(MANIFEST_LIMITS.networkHosts)
      .refine((hosts) => new Set(hosts).size === hosts.length, {
        message: 'A host is listed twice.',
      })
      .readonly(),
  })
  .strict();

const plainPermissionCodes = PLUGIN_PERMISSION_CODES.filter((code) => code !== 'network') as [
  Exclude<PluginPermissionCode, 'network'>,
  ...Exclude<PluginPermissionCode, 'network'>[],
];

/** One entry of a version 2 manifest's `permissions` (ADR 0137 D4). */
export const pluginPermissionSchema = z.union([
  z.enum(plainPermissionCodes),
  networkPermissionSchema,
]);

const permissionCodeOf = (permission: z.output<typeof pluginPermissionSchema>): string =>
  typeof permission === 'string' ? permission : permission.code;

/**
 * The manifest version 2 (ADR 0137 D4, D13), with the rules of `validateManifest` in
 * `@msm/plugin-api` (a test compares the two). Unknown fields are refused.
 */
export const pluginManifestV2Schema = z
  .object({
    manifestVersion: z.literal(2),
    ...pluginManifestBaseShape,
    capabilities: z.array(z.enum(PLUGIN_V2_CAPABILITIES)).max(PLUGIN_V2_CAPABILITIES.length),
    permissions: z
      .array(pluginPermissionSchema)
      .refine((list) => new Set(list.map(permissionCodeOf)).size === list.length, {
        message: 'A permission is listed twice.',
      })
      .optional(),
    experimental: z
      .array(z.enum(APP_POINT_NAMES as unknown as [AppPointName, ...AppPointName[]]))
      .refine((list) => new Set(list).size === list.length, {
        message: 'A point is listed twice.',
      })
      .optional(),
    viewKit: z.number().int().min(1).max(VIEW_KIT_VERSION).optional(),
    locales: z
      .array(
        z.string().regex(LOCALE_FILE, { message: 'A locale file is locales/<language>.json.' }),
      )
      .max(PLUGIN_LOCALES_MAX)
      .refine((list) => new Set(list).size === list.length, {
        message: 'A locale file is listed twice.',
      })
      .optional(),
    data: pluginRelativePath.optional(),
  })
  .strict()
  .superRefine((manifest, context) => {
    const capabilities = manifest.capabilities as readonly string[];
    const experimental = new Set<string>(manifest.experimental ?? []);
    for (const capability of capabilities) {
      if ((EXPERIMENTAL_POINTS as readonly string[]).includes(capability)) {
        if (!experimental.has(capability)) {
          context.addIssue({
            code: 'custom',
            path: ['experimental'],
            message: `The point ${capability} is experimental: list it in "experimental" to use it.`,
          });
        }
      }
    }
    const granted = new Set((manifest.permissions ?? []).map(permissionCodeOf));
    for (const [point, permission] of Object.entries(POINT_PERMISSIONS)) {
      if (capabilities.includes(point) && !granted.has(permission)) {
        context.addIssue({
          code: 'custom',
          path: ['permissions'],
          message: `The point ${point} needs the permission ${permission}.`,
        });
      }
    }
    if (manifest.viewKit === undefined && capabilities.includes('views')) {
      context.addIssue({
        code: 'custom',
        path: ['viewKit'],
        message: 'A plugin with views must name the viewKit it is written for.',
      });
    }
  });

/**
 * The manifest `msm-plugin.json`, version 1 (ADR 0035 D2) or 2 (ADR 0137 D4, D13). Unknown
 * fields are refused.
 */
export const pluginManifestSchema = z.discriminatedUnion('manifestVersion', [
  pluginManifestV1Schema,
  pluginManifestV2Schema,
]);

const ipcProblem = z
  .object({
    severity: z.enum(['error', 'warning', 'info']),
    code: z.string().min(1).max(128),
    message: z.string().max(4096),
    path: z.string().max(1024).optional(),
    file: z.string().max(1024).optional(),
  })
  .strict();

const externalPluginEntry = z
  .object({
    id: z.string().min(1).max(255),
    folder: z.string().min(1).max(255),
    manifest: pluginManifestSchema.nullable(),
    problems: z.array(ipcProblem).max(64),
  })
  .strict();

const grantedPermissions = z.array(pluginPermissionSchema).max(PLUGIN_PERMISSION_CODES.length);

const safeModeInfoSchema = z
  .object({ on: z.boolean(), reason: z.enum(SAFE_MODE_REASONS).nullable() })
  .strict();

// --- The catalogue (ADR 0137 D8, D9; B858) ---------------------------------------------------

/** The longest URL the catalogue's index holds. */
const CATALOGUE_URL_MAX = 512;
/** The longest text (a changelog, a recall's reason) the catalogue's index holds. */
const CATALOGUE_TEXT_MAX = 4000;
const SHA256_HEX = /^[0-9a-f]{64}$/;
const CATALOGUE_DATE = /^\d{4}-\d{2}-\d{2}$/;
const CATALOGUE_SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const CATALOGUE_PICTURE = /^[a-z][a-z0-9.-]*\/pictures\/[a-z0-9][a-z0-9_-]*\.png$/;

/** An `https:` URL with a host name: no credentials, no address literal. */
const catalogueUrl = z
  .string()
  .min(1)
  .max(CATALOGUE_URL_MAX)
  .refine(
    (text) => {
      try {
        const url = new URL(text);
        return (
          url.protocol === 'https:' &&
          url.username === '' &&
          url.password === '' &&
          url.hostname.includes('.') &&
          !/^[\d.]+$/.test(url.hostname) &&
          !url.hostname.startsWith('[')
        );
      } catch {
        return false;
      }
    },
    { message: 'Must be an https: address with a host name.' },
  );

const catalogueVersionSchema = z
  .object({
    version: z.string().max(64).regex(CATALOGUE_SEMVER),
    url: catalogueUrl,
    sha256: z.string().regex(SHA256_HEX),
    size: z.number().int().min(1).max(PLUGIN_PACKAGE_MAX_BYTES),
    api: z.string().min(1).max(64),
    permissions: z.array(pluginPermissionSchema).max(32),
    capabilities: z
      .array(
        z
          .string()
          .regex(/^[A-Za-z]+$/)
          .max(64),
      )
      .max(64),
    experimental: z
      .array(
        z
          .string()
          .regex(/^[A-Za-z]+$/)
          .max(64),
      )
      .max(64),
    livePreview: z.boolean(),
    changelog: z.string().min(1).max(CATALOGUE_TEXT_MAX),
    date: z.string().regex(CATALOGUE_DATE),
    // The re-check's mark (ADR 0161 D9, B1455): added before any app read an index; a new
    // field after the catalogue opens needs a new `indexVersion`, so every level stays strict.
    checked: z
      .object({ msm: z.string().max(64).regex(CATALOGUE_SEMVER), works: z.boolean() })
      .strict()
      .optional(),
  })
  .strict();

const cataloguePluginSchema = z
  .object({
    id: pluginIdSchema,
    name: z.string().min(1).max(80),
    sentence: z.string().min(1).max(200),
    author: z.string().min(1).max(200),
    source: catalogueUrl,
    licence: z.string().min(1).max(100),
    pictures: z.array(z.string().max(200).regex(CATALOGUE_PICTURE)).max(4),
    versions: z.array(catalogueVersionSchema).min(1).max(200),
  })
  .strict();

const catalogueRecallSchema = z
  .object({
    id: z.string().min(1).max(64).regex(PLUGIN_ID),
    version: z.union([z.literal('*'), z.string().max(64).regex(CATALOGUE_SEMVER)]),
    reason: z.string().min(1).max(CATALOGUE_TEXT_MAX),
    date: z.string().regex(CATALOGUE_DATE),
    note: catalogueUrl.optional(),
  })
  .strict();

/**
 * The catalogue's `plugins/index.json`, version 1 (B857's `format.ts`): main reads the signed
 * index with it, and the renderer's answers are checked with it. An unknown `indexVersion` or
 * field is refused.
 */
export const catalogueIndexSchema = z
  .object({
    indexVersion: z.literal(1),
    plugins: z.array(cataloguePluginSchema).max(2000),
    recalled: z.array(catalogueRecallSchema).max(10_000),
    updated: z.string().regex(CATALOGUE_DATE).nullable(),
  })
  .strict();

const catalogueViewSchema = z
  .object({
    open: z.boolean(),
    state: z.enum(['not-open', 'ok', 'offline', 'refused', 'not-checked', 'updating']),
    message: z.string().max(1000).nullable(),
    lookForUpdates: z.boolean(),
    checkedAt: z.string().max(64).nullable(),
    index: catalogueIndexSchema.nullable(),
  })
  .strict();

const installedPluginSchema = z
  .object({
    id: z.string().min(1).max(255),
    folder: z.string().min(1).max(255),
    manifest: pluginManifestSchema.nullable(),
    source: z.enum(PLUGIN_SOURCES),
    pinned: z.boolean(),
    status: z.enum(PLUGIN_STATUSES),
    granted: grantedPermissions,
    offForProjects: z.array(z.string().max(4096)).max(256),
    installedAt: z.string().max(64).nullable(),
    packageSha256: z
      .string()
      .regex(/^[0-9a-f]{64}$/)
      .nullable(),
    previousVersion: z.string().max(64).nullable(),
    recall: z
      .object({
        reason: z.string().max(CATALOGUE_TEXT_MAX),
        note: z.string().max(CATALOGUE_URL_MAX).nullable(),
        date: z.string().max(10),
      })
      .strict()
      .nullable()
      .optional(),
    problems: z.array(ipcProblem).max(64),
  })
  .strict();

const pluginsOverviewSchema = z
  .object({
    safeMode: safeModeInfoSchema,
    allOff: z.boolean(),
    // The folders main lists and the lock file's entries whose folders are gone.
    plugins: z.array(installedPluginSchema).max(PLUGINS_MAX * 2),
  })
  .strict();

/** A folder loaded in dev mode (B859): its id may be a folder's name while its manifest is unusable. */
const devPluginIdSchema = z.string().min(1).max(255);

const devPluginSchema = z
  .object({
    id: devPluginIdSchema,
    path: z.string().min(1).max(4096),
    manifest: pluginManifestSchema.nullable(),
    problems: z.array(ipcProblem).max(64),
    granted: grantedPermissions,
    newPermissions: grantedPermissions,
    apiNames: z.array(z.string().max(128)).max(1024),
  })
  .strict();

const devPluginsSchema = z.array(devPluginSchema).max(PLUGIN_DEV_FOLDERS_MAX);

/** A staged package's id: 32 hex characters main made up. */
const stageIdSchema = z.string().regex(/^[0-9a-f]{32}$/);

const pluginResultFailure = z
  .object({ ok: z.literal(false), code: z.string().min(1).max(128), message: z.string().max(4096) })
  .strict();

const stagePluginResultSchema = z.discriminatedUnion('ok', [
  z
    .object({
      ok: z.literal(true),
      staged: z
        .object({
          stageId: stageIdSchema,
          fileName: z.string().min(1).max(255),
          manifest: pluginManifestSchema,
          packageSha256: z.string().regex(/^[0-9a-f]{64}$/),
          packedBytes: z.number().int().min(0),
          unpackedBytes: z.number().int().min(0),
          files: z.number().int().min(0),
          permissions: grantedPermissions,
          replaces: z
            .object({ version: z.string().max(64), granted: grantedPermissions })
            .strict()
            .nullable(),
          newPermissions: grantedPermissions,
          source: z.enum(['file', 'link', 'catalogue', 'dev']).optional(),
        })
        .strict(),
    })
    .strict(),
  pluginResultFailure,
]);

const pluginChangeResultSchema = z.discriminatedUnion('ok', [
  z
    .object({ ok: z.literal(true), id: pluginIdSchema, version: z.string().max(64).nullable() })
    .strict(),
  pluginResultFailure,
]);

const FETCH_HEADER_NAME = /^[!#$%&'*+.^_`|~0-9A-Za-z-]{1,128}$/;

/** `PluginFetchRequest` with the broker's bounds (ADR 0137 D6). */
const pluginFetchRequestSchema = z
  .object({
    url: z.string().min(1).max(PLUGIN_FETCH_URL_MAX),
    method: z.enum(['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE']).optional(),
    headers: z
      .record(z.string().regex(FETCH_HEADER_NAME), z.string().max(8192))
      .refine((headers) => Object.keys(headers).length <= PLUGIN_FETCH_HEADERS_MAX, {
        message: `At most ${PLUGIN_FETCH_HEADERS_MAX} headers.`,
      })
      .optional(),
    body: z
      .union([
        z.string().max(PLUGIN_FETCH_BODY_MAX_BYTES),
        bytes.refine((value) => value.byteLength <= PLUGIN_FETCH_BODY_MAX_BYTES, {
          message: `The body is over ${PLUGIN_FETCH_BODY_MAX_BYTES} bytes.`,
        }),
      ])
      .optional(),
  })
  .strict();

const PLUGIN_CALL_ERROR_CODES = [
  'plugin.permission-denied',
  'plugin.change-not-asked',
  'plugin.timeout',
  'plugin.too-large',
  'plugin.bad-request',
  'plugin.unavailable',
  'plugin.deprecated-api',
  'plugin.experimental-not-declared',
] as const satisfies readonly PluginCallErrorCode[];

const pluginFetchOutcomeSchema = z.discriminatedUnion('ok', [
  z
    .object({
      ok: z.literal(true),
      response: z
        .object({
          url: z.string().max(PLUGIN_FETCH_URL_MAX),
          status: z.number().int().min(100).max(999),
          headers: z.record(z.string().max(256), z.string().max(16_384)),
          body: bytes.refine((value) => value.byteLength <= PLUGIN_FETCH_RESPONSE_MAX_BYTES, {
            message: `The answer is over ${PLUGIN_FETCH_RESPONSE_MAX_BYTES} bytes.`,
          }),
        })
        .strict(),
    })
    .strict(),
  z
    .object({
      ok: z.literal(false),
      code: z.enum(PLUGIN_CALL_ERROR_CODES),
      reason: z.enum(BROKER_REFUSALS),
      message: z.string().max(4096),
    })
    .strict(),
]);

/** The longest user message of one AI helper run (characters). */
export const AI_TEXT_MAX = 64 * 1024;
/** The most context blocks of one AI helper run. */
export const AI_CONTEXT_BLOCKS_MAX = 8;
/** The longest context block (characters). */
export const AI_CONTEXT_BLOCK_MAX = 64 * 1024;
/** The longest API key `setKey` accepts (characters). */
export const AI_KEY_MAX = 512;
/** The longest tool result content (characters). */
export const AI_TOOL_RESULT_MAX = 2 * 1024 * 1024;
/** The longest run, request and conversation id. */
const AI_ID_MAX = 200;

const aiId = z.string().min(1).max(AI_ID_MAX);
/** `AiStartRequest` with the IPC size bounds (ADR 0041 D3). */
const aiStartRequest = z
  .object({
    runId: aiId,
    conversationId: aiId,
    mode: aiModeSchema,
    text: z.string().max(AI_TEXT_MAX),
    contextBlocks: z.array(z.string().max(AI_CONTEXT_BLOCK_MAX)).max(AI_CONTEXT_BLOCKS_MAX),
    // Screenshots and pictures (ADR 0048), base64 within the API's size limit.
    images: z.array(aiImageSchema.strict()).max(AI_IMAGES_MAX).optional(),
    limits: aiRunLimitsSchema.strict().optional(),
    // Skills from plugins (B854), outside the pinned prompt; main counts them again.
    pluginTools: z.array(aiPluginToolSchema.strict()).max(PLUGIN_TOOLS_MAX).optional(),
    // Copy a building's photo run (B1124): the run offers `propose_building_plan`.
    photoRun: z.literal(true).optional(),
  })
  .strict();
/** `AppSettings.ai` as sent by the renderer. */
const aiSettings = aiSettingsSchema.strict();
const aiKeyTestResult = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), model: z.string().max(200) }).strict(),
  z
    .object({
      ok: z.literal(false),
      error: z.string().max(2000),
      errorClass: z.string().max(200),
    })
    .strict(),
]);

// ---- AI pictures (ADR 0093). ----

const aiPictureService = z.enum(AI_PICTURE_SERVICES);
const aiPictureErrorClass = z.enum([
  'no_key',
  'bad_key',
  'quota',
  'rate_limit',
  'refused',
  'network',
  'timeout',
  'cancelled',
  'server',
  'bad_response',
]);
const aiPictureKeyState = z
  .object({ set: z.boolean(), tail: z.string().max(4).nullable() })
  .strict();
/** The status the renderer sees: whether keys are set and their tails, never a key. */
const aiPicturesStatus = z
  .object({
    service: aiPictureService,
    keys: z.object({ 'retro-diffusion': aiPictureKeyState, openai: aiPictureKeyState }).strict(),
    encryptionAvailable: z.boolean(),
  })
  .strict();
const aiPictureFailure = z
  .object({ ok: z.literal(false), error: z.string().max(2000), errorClass: aiPictureErrorClass })
  .strict();
const aiPictureKeyTest = z.union([z.object({ ok: z.literal(true) }).strict(), aiPictureFailure]);
/** RGB pixels of a reference or palette picture: exactly width × height × 3 bytes. */
const aiPictureRaster = z
  .object({
    width: z.number().int().min(1).max(AI_PICTURES_REFERENCE_MAX_EDGE),
    height: z.number().int().min(1).max(AI_PICTURES_REFERENCE_MAX_EDGE),
    rgb: bytes,
  })
  .strict()
  .refine((value) => value.rgb.length === value.width * value.height * 3, {
    message: 'The picture has the wrong number of bytes',
  });
const aiPictureRequest = z
  .object({
    requestId: aiId,
    prompt: z.string().trim().min(1).max(AI_PICTURES_PROMPT_MAX),
    style: z.enum(AI_PICTURE_STYLES),
    size: z.number().int().min(8).max(64),
    width: z.number().int().min(AI_PICTURES_MIN_EDGE).max(AI_PICTURES_MAX_EDGE).optional(),
    height: z.number().int().min(AI_PICTURES_MIN_EDGE).max(AI_PICTURES_MAX_EDGE).optional(),
    count: z.number().int().min(1).max(AI_PICTURES_MAX_COUNT),
    transparent: z.boolean(),
    reference: aiPictureRaster.optional(),
    strength: z.number().min(0).max(1).optional(),
    palette: aiPictureRaster.optional(),
    seed: z.number().int().min(0).max(2_147_483_647).optional(),
  })
  .strict();
/** A price asked before a request: the request without its id. */
const aiPictureCostRequest = aiPictureRequest.omit({ requestId: true });
const aiPictureCost = z.union([
  z
    .object({
      ok: z.literal(true),
      usd: z.number().min(0).max(1000).nullable(),
      balanceUsd: z.number().min(-1e9).max(1e9).nullable(),
    })
    .strict(),
  aiPictureFailure,
]);
const aiPictureResult = z.union([
  z
    .object({
      ok: z.literal(true),
      images: z
        .array(bytes.refine((value) => value.length <= AI_PICTURES_IMAGE_MAX_BYTES))
        .max(AI_PICTURES_MAX_COUNT),
    })
    .strict(),
  aiPictureFailure,
]);

// ---- One-click Play and Reload (ADR 0084). ----

/** The most lowered files one Play or Reload carries. */
export const PLAY_OUTPUTS_MAX = 50_000;
/** The most chest items one Play carries. */
export const PLAY_ITEMS_MAX = 4096;
/** A jar path of a lowered file: relative, `/`-separated, no empty, `.` or `..` segments. */
const playJarPath = z
  .string()
  .min(1)
  .max(1024)
  .refine(
    (path) =>
      !path.includes('\\') &&
      !path.startsWith('/') &&
      path.split('/').every((part) => part !== '' && part !== '.' && part !== '..'),
    { message: 'Not a jar path' },
  );
const playOutputFile = z
  .object({
    path: playJarPath,
    contents: z.union([bytes, z.json()]),
    elementId: z.string().min(1).max(512).optional(),
  })
  .strict();
const playNamespace = z.string().regex(/^[a-z0-9_.-]{1,64}$/);
/** Play my game's settings (ADR 0116 D1). */
const playGame = z
  .object({
    preset: z
      .string()
      .regex(/^[a-z0-9_.-]{1,64}:[a-z0-9_./-]{1,256}$/)
      .refine((id) => !id.includes('//') && !id.endsWith('/'), { message: 'Not a world type id' }),
    gameMode: z.enum(['survival', 'creative', 'adventure', 'spectator']),
    difficulty: z.enum(['peaceful', 'easy', 'normal', 'hard']),
  })
  .strict();
/** The mod an add-on changes (ADR 0151 D11): a Modrinth file, or the add-on's copy of it. */
const playAddOn = z
  .object({
    namespaces: z.array(playNamespace).min(1).max(64),
    base: z.union([
      z.object({ modrinth: modpackMod }).strict(),
      z
        .object({
          original: z
            .object({ fileName, sha512: z.string().regex(/^[0-9a-f]{128}$/), data: bytes })
            .strict(),
        })
        .strict(),
    ]),
    // ADR 0151 R2 (B1258): the changed copy Play installs in place of the mod.
    changed: z
      .object({ fileName: fileName.refine((name) => name.endsWith('.jar')), data: bytes })
      .strict()
      .optional(),
  })
  .strict();
const playInput = z
  .object({
    targetId,
    modId: fabricModId,
    jar: bytes,
    outputs: z.array(playOutputFile).max(PLAY_OUTPUTS_MAX),
    namespaces: z.array(playNamespace).min(1).max(64),
    items: z
      .array(
        z
          .object({
            id: z.string().min(3).max(256),
            count: z.number().int().min(1).max(99).optional(),
          })
          .strict(),
      )
      .max(PLAY_ITEMS_MAX),
    game: playGame.optional(),
    addOn: playAddOn.optional(),
    loader: playLoader.optional(),
  })
  .strict();
const reloadInput = z
  .object({
    targetId,
    loader: playLoader.optional(),
    modId: fabricModId,
    outputs: z.array(playOutputFile).max(PLAY_OUTPUTS_MAX),
    jar: bytes.optional(),
    names: z.record(z.string().max(512), z.string().max(256)).optional(),
  })
  .strict();
const playFailure = z
  .object({
    ok: z.literal(false),
    code: z.enum([
      'no-prism',
      'instance-not-managed',
      'game-not-closing',
      'jar-locked',
      'not-played',
      'not-in-world',
      'game-running',
      'script-error',
      'busy',
      'bad-input',
      'failed',
    ]),
    message: z.string().max(4096),
  })
  .strict();
const playRestartReason = z
  .object({
    reason: z.string().max(64),
    path: z.string().max(1024),
    from: z.string().max(1024).optional(),
    kind: z.string().max(64).optional(),
    elementId: z.string().max(512).optional(),
    text: z.string().max(1024),
  })
  .strict();
const playResult = z.union([
  z
    .object({
      ok: z.literal(true),
      instanceName: z.string().min(1).max(255),
      instanceCreated: z.boolean(),
      gameDir: absolutePath,
      world: worldDir,
      restarted: z.boolean(),
      launched: z.boolean(),
      note: z.string().max(1024).nullable(),
      fabricApi: z.enum(['installed', 'present', 'user-copy']),
      itemsLeftOut: z.number().int().nonnegative(),
      seq: z.number().int().positive(),
    })
    .strict(),
  playFailure,
]);
const reloadResult = z.union([
  z
    .object({
      ok: z.literal(true),
      action: z.enum(['reload', 'reopen', 'none']),
      seq: z.number().int().positive().nullable(),
      changes: z.number().int().nonnegative(),
      assets: z.boolean(),
      counts: z
        .object({
          data: z.number().int().nonnegative(),
          scripts: z.number().int().nonnegative(),
          events: z.number().int().nonnegative(),
          assets: z.number().int().nonnegative(),
          worldData: z.number().int().nonnegative(),
          removed: z.number().int().nonnegative(),
        })
        .strict(),
      restart: z.array(playRestartReason),
      message: z.string().max(1024),
    })
    .strict(),
  playFailure,
]);
/** `PlayStatus` as a schema. */
/** A dimension or function id as the runtime reads one (`namespace:path`). */
const playResourceId = z.string().regex(/^[a-z0-9_.-]{1,64}:[a-z0-9_./-]{1,448}$/);
/** The player's place in Play's game (ADR 0145 D4, D11). */
const playPlayer = z
  .object({
    dimension: playResourceId,
    x: z.number().finite(),
    y: z.number().finite(),
    z: z.number().finite(),
  })
  .strict();
/** `play:runFunction`: a building's function at a spot (ADR 0145 D11; main checks the rest). */
const playRunFunctionInput = z
  .object({
    targetId,
    loader: playLoader.optional(),
    function: playResourceId,
    dimension: playResourceId,
    position: z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]),
  })
  .strict();

/** `play:measure` (ADR 0154 D7): main checks the trace against the project's namespaces. */
const playMeasureInput = z
  .object({
    targetId,
    loader: playLoader.optional(),
    seconds: z.number().int().min(5).max(30),
    compareWithout: z.boolean(),
    trace: playResourceId.nullable(),
  })
  .strict();
/** A non-negative finite number of `measure.json`. */
const measureNumber = z.number().finite().nonnegative();
const playMeasureReading = z
  .object({
    ticks: z.number().int().nonnegative(),
    meanMs: measureNumber,
    p95Ms: measureNumber,
    slowestMs: measureNumber,
  })
  .strict();
/** `play:measureResult`: `measure.json` as main read and checked it (the reader's limits). */
const playMeasureReportSchema = z
  .object({
    seq: z.number().int().positive(),
    mcVersion: shortVersion,
    seconds: z.number().int().min(5).max(30),
    tickRate: z.number().finite().positive(),
    targetMs: z.number().finite().positive(),
    withFunctions: playMeasureReading,
    withoutFunctions: playMeasureReading.optional(),
    tickFunctions: z.array(playResourceId).max(2_000),
    trace: z
      .object({
        function: playResourceId,
        file: z.string().min(1).max(512),
        commands: z.number().int().nonnegative(),
        functions: z
          .array(
            z
              .object({
                id: playResourceId,
                calls: z.number().int().nonnegative(),
                commands: z.array(
                  z
                    .object({
                      command: z.string().max(1_000),
                      count: z.number().int().positive(),
                    })
                    .strict(),
                ),
              })
              .strict(),
          )
          .max(10_000),
        cut: z.literal(true).optional(),
      })
      .strict()
      .optional(),
    notes: z
      .array(
        z
          .object({ id: z.string().regex(/^[a-z0-9-]{1,64}$/), text: z.string().max(1_000) })
          .strict(),
      )
      .max(64),
  })
  .strict();

export const playStatusSchema = z
  .object({
    targetId,
    loader: playLoader.optional(),
    mcVersion: shortVersion,
    instanceName: z.string().min(1).max(255),
    instance: z.enum(['ready', 'missing', 'no-prism']),
    gameDir: absolutePath.nullable(),
    state: z.enum([
      'no-prism',
      'not-running',
      'starting',
      'test-world',
      'game-world',
      'other-world',
    ]),
    testWorld: worldDir.nullable(),
    world: worldDir.nullable(),
    seed: z
      .string()
      .regex(/^-?\d{1,20}$/)
      .nullable(),
    handled: z
      .object({
        seq: z.number().int().positive(),
        ok: z.boolean(),
        message: z.string().optional(),
        result: z.literal('started').optional(),
      })
      .strict()
      .nullable(),
    player: playPlayer.optional(),
    canReload: z.boolean(),
    restartNeeded: z.array(playRestartReason),
    label: z.string().max(128),
    busy: z.enum(['play', 'reload', 'restart']).nullable(),
    progress: z.string().max(256).nullable(),
  })
  .strict();

// ---- Export as a map and builds from the game (ADR 0116 D2, D3). ----

/** The most worlds one `maps:listWorlds` source carries (mirrors the service's cap). */
export const MAP_WORLDS_MAX = 500;
/** The most structure saves `maps:listStructureSaves` returns (500 per world, 64 worlds). */
export const MAP_STRUCTURE_SAVES_MAX = 32_000;
/** The most jars a map `.mrpack` carries. */
export const MAP_JARS_MAX = 16;
/** The largest `.mrpack` index text. */
export const MAP_INDEX_MAX = 1024 * 1024;

const mapSourceId = z.string().min(1).max(300);
/** A map's world folder name (as `isMapFolderName` in `@msm/interop`). */
const mapName = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9 ._()'!,&-]+$/)
  .refine((value) => !/^[ .]|[ .]$/.test(value), { message: 'Not a map name' });
/** A structure save id: `<ns>:<path>` (as `isStructureSaveId` in `@msm/interop`). */
const structureSaveId = z
  .string()
  .max(1200)
  .regex(/^[a-z0-9_.-]{1,64}:[a-z0-9_.-]{1,128}(?:\/[a-z0-9_.-]{1,128}){0,8}$/)
  .refine((value) => !value.split(/[:/]/).some((part) => /^\.+$/.test(part)), {
    message: 'Not a structure name',
  });
const mapJarName = z
  .string()
  .max(255)
  .regex(/^[A-Za-z0-9][A-Za-z0-9._+-]*\.jar$/);
const mapWorldSource = z
  .object({
    id: mapSourceId,
    name: z.string().max(1024),
    managed: z.boolean(),
    worlds: z.array(worldInfo).max(MAP_WORLDS_MAX),
  })
  .strict();
const mapExportRequest = z
  .object({
    targetId,
    sourceId: mapSourceId,
    worldDir,
    keepPlayerData: z.boolean(),
    mapName,
    dataPack: z.object({ fileName: packFileName, data: bytes }).strict().optional(),
    resourcePack: bytes.optional(),
    mrpack: z
      .object({
        index: z.string().min(2).max(MAP_INDEX_MAX),
        jars: z
          .array(z.object({ fileName: mapJarName, data: bytes }).strict())
          .min(1)
          .max(MAP_JARS_MAX),
      })
      .strict()
      .optional(),
  })
  .strict()
  .refine(
    (value) => value.mrpack === undefined || (value.dataPack ?? value.resourcePack) === undefined,
    {
      message: 'A .mrpack map carries no separate packs',
    },
  );
const mapExportResult = z
  .object({
    path: absolutePath,
    kind: z.enum(['world-zip', 'mrpack']),
    entries: z.number().int().min(0),
    leftOut: z
      .array(
        z
          .object({
            path: z.string().min(1).max(4096),
            reason: z.enum(['lock', 'dev-pack', 'player-data', 'replaced']),
          })
          .strict(),
      )
      .max(10_000),
  })
  .strict();
const structureSaveInfo = z
  .object({
    world: worldDir,
    id: structureSaveId,
    size: z.number().int().min(0),
    lastModified: z.string().max(64),
  })
  .strict();

// ---- Instances for anything and the local server (ADR 0133). ----

/** The most content jars one instance or server call carries. */
export const INSTANCE_JARS_MAX = 64;
/** The most managed instances and servers `instances:list` returns. */
export const MANAGED_THINGS_MAX = 2000;
/** The most log lines `localServer:log` returns (the service keeps at most this many). */
export const LOCAL_SERVER_LOG_MAX = 2000;
/** The longest log line kept (longer lines are cut). */
export const LOCAL_SERVER_LINE_MAX = 2000;

const managedKind = z.enum(['test', 'plain', 'pack', 'map', 'server']);
const loaderKind = z.enum(['none', 'fabric', 'quilt', 'neoforge', 'forge']);
/** A modpack's or map's name as an instance owner (as `isSafeOwner` in `@msm/interop`). */
const ownerName = z
  .string()
  .min(1)
  .max(256)
  .refine((value) => value.trim() !== '' && !value.includes('\0'), { message: 'Not a name' });
const serverAddress = z
  .object({
    host: z
      .string()
      .min(1)
      .max(253)
      .regex(/^[A-Za-z0-9.-]+$/),
    port: z.number().int().min(1).max(65535),
  })
  .strict();
const instanceAction = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('test'),
      join: serverAddress.optional(),
      loader: playLoader.optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal('game'),
      join: serverAddress.optional(),
      loader: playLoader.optional(),
    })
    .strict(),
  z.object({ kind: z.literal('plain'), join: serverAddress.optional() }).strict(),
  z
    .object({
      kind: z.literal('modpack'),
      name: ownerName,
      modIds: z.array(fabricModId).min(1).max(MODPACK_IPC_MAX),
    })
    .strict(),
  z.object({ kind: z.literal('map'), name: ownerName }).strict(),
  z.object({ kind: z.literal('server') }).strict(),
]);
const instanceProject = z
  .object({
    namespace: playNamespace,
    modId: fabricModId.nullable(),
    playsWithoutMods: z.boolean(),
  })
  .strict();
const instanceJars = z
  .array(z.object({ modId: fabricModId, data: bytes }).strict())
  .max(INSTANCE_JARS_MAX);
const instancePlanRequest = z
  .object({ targetId, action: instanceAction, project: instanceProject })
  .strict();
const instanceEnsureRequest = z
  .object({
    targetId,
    action: instanceAction,
    project: instanceProject,
    jars: instanceJars,
    remember: z.boolean().optional(),
  })
  .strict();
const instanceFailure = z
  .object({
    ok: z.literal(false),
    code: z.enum([
      'not-yet',
      'no-launcher',
      'needs-mod',
      'no-fabric',
      'bad-input',
      'busy',
      'not-found',
      'not-managed',
      'no-free-name',
      'running',
      'not-running',
      'eula-needed',
      'no-java',
      'port-taken',
      'download-failed',
      'launcher-changed',
      'no-paper',
      'not-for-paper',
      'failed',
    ]),
    message: z.string().max(4096),
  })
  .strict();
const instanceRecipeView = z
  .object({
    purpose: z.enum(['test', 'game', 'plain', 'modpack', 'map', 'server']),
    owner: z.string().min(1).max(256),
    mcVersion: shortVersion,
    channel: z.enum(['release', 'snapshot']),
    java: z.number().int().positive(),
    loader: z.object({ kind: loaderKind, version: shortVersion.nullable() }).strict(),
    place: z
      .object({ kind: z.enum(['instance', 'server']), name: z.string().min(1).max(255) })
      .strict(),
    mods: z
      .array(
        z
          .object({
            role: z.enum(['content', 'fabric-api', 'extra']),
            fileName: z.string().min(1).max(255),
          })
          .strict(),
      )
      .max(MODPACK_IPC_MAX * 2),
    resourcePacks: z.array(z.string().min(1).max(255)).max(64),
    world: z.object({ folder: worldDir, copied: z.boolean() }).strict().nullable(),
    join: serverAddress.nullable(),
  })
  .strict();
/** An id of `instances:list`: `instance:` or `server:` and the folder. */
const managedId = z
  .string()
  .max(4200)
  .regex(/^(?:instance|server):.+$/s);
const instanceDone = z.union([z.object({ ok: z.literal(true) }).strict(), instanceFailure]);
const instanceLaunchResult = z.union([
  z
    .object({
      ok: z.literal(true),
      name: z.string().min(1).max(255),
      launched: z.boolean(),
      note: z.string().max(1024).nullable(),
    })
    .strict(),
  instanceFailure,
]);
const localServerSoftware = z.enum(['fabric', 'paper', 'neoforge']);
/** A Paper plugin's file name in `plugins/` (main checks it again). */
const paperPluginFile = z
  .string()
  .min(5)
  .max(255)
  .regex(/^[A-Za-z0-9][A-Za-z0-9._+-]*\.jar$/);
const localServerState = z.enum([
  'stopped',
  'preparing',
  'starting',
  'downloading',
  'running',
  'stopping',
  'eula-needed',
  'port-taken',
  'crashed',
]);
/** `LocalServerStatus` as a schema. */
export const localServerStatusSchema = z
  .object({
    state: localServerState,
    label: z.string().max(128),
    server: z
      .object({
        folder: worldDir,
        name: z.string().min(1).max(255),
        software: localServerSoftware.optional(),
        targetId,
        mcVersion: shortVersion,
        owner: z.string().min(1).max(256),
        port: z.number().int().min(1).max(65535),
        eulaAccepted: z.boolean(),
        path: absolutePath,
      })
      .strict()
      .nullable(),
    java: z
      .union([
        z
          .object({ ok: z.literal(true), version: shortVersion.nullable(), path: absolutePath })
          .strict(),
        z.object({ ok: z.literal(false), message: z.string().max(4096) }).strict(),
      ])
      .nullable(),
    progress: z.string().max(256).nullable(),
    message: z.string().max(4096).nullable(),
    addresses: z.array(z.string().min(1).max(64)).max(32),
    logSeq: z.number().int().nonnegative(),
  })
  .strict();
const localServerResult = z.union([
  z.object({ ok: z.literal(true), status: localServerStatusSchema }).strict(),
  instanceFailure,
]);
const localServerRequest = z
  .object({
    targetId,
    project: instanceProject,
    jars: instanceJars,
    software: localServerSoftware.optional(),
    plugin: z.object({ fileName: paperPluginFile, data: bytes }).strict().optional(),
  })
  .strict();

// ---- Try it's worlds (ADR 0087), read-only. ----

/** The most worlds `tryit:listWorlds` returns (mirrors the service's cap). */
export const TRYIT_WORLDS_MAX = 2000;
/** The largest world icon returned, in bytes (mirrors the service's cap). */
export const TRYIT_ICON_MAX_BYTES = 256 * 1024;
/** The Try it area's cell count: 48 x 32 x 48. */
export const TRYIT_AREA_CELLS = 48 * 32 * 48;
/** Block X and Z a typed centre may name (the world border's reach). */
export const TRYIT_COORDINATE_MAX = 30_000_000;
/** The most block entities an area brings (mirrors the service's cap; ADR 0147 D10). */
export const TRYIT_AREA_BLOCK_ENTITIES_MAX = 4096;
/** The most entities an area brings (mirrors the service's cap). */
export const TRYIT_AREA_ENTITIES_MAX = 1024;
/** The most dimensions a listed world names. */
export const TRYIT_DIMENSIONS_MAX = 256;

/** A Try it world id: `<game folder id>/<world folder>` (the service checks it again). */
const tryItWorldId = z
  .string()
  .min(3)
  .max(600)
  .regex(/^[A-Za-z0-9_.:-]+\/[^/\\\0:]+$/)
  .refine((value) => !value.endsWith('/.') && !value.endsWith('/..'), {
    message: 'Not a world id',
  });
const tryItCoordinate = z.number().int().min(-TRYIT_COORDINATE_MAX).max(TRYIT_COORDINATE_MAX);
/** A dimension's id (`minecraft:the_nether`, `mymod:sky`). */
const tryItDimension = z
  .string()
  .max(256)
  .regex(/^[a-z0-9_.-]+:[a-z0-9_./-]+$/);
const tryItWorldInfo = z
  .object({
    id: tryItWorldId,
    name: z.string().max(1024),
    folder: worldDir,
    gameFolder: z
      .object({ id: z.string().min(1).max(300), name: z.string().max(1024), selected: z.boolean() })
      .strict(),
    lastPlayed: z.string().max(64).nullable(),
    versionName: z.string().max(256).nullable(),
    dataVersion: z.number().int().nullable(),
    readable: z.boolean(),
    icon: bytes.refine((value) => value.length <= TRYIT_ICON_MAX_BYTES).nullable(),
    // A 64-bit seed in decimal (B574 WS17), or null.
    seed: z
      .string()
      .regex(/^-?[0-9]{1,19}$/)
      .nullable(),
    dimensions: z.array(tryItDimension).max(TRYIT_DIMENSIONS_MAX).optional(),
    singlePlayer: z.object({ dimension: tryItDimension }).strict().nullable().optional(),
  })
  .strict();
const tryItAreaRequest = z
  .object({
    worldId: tryItWorldId,
    dimension: tryItDimension.optional(),
    centre: z.union([
      z.literal('spawn'),
      z.literal('lastStood'),
      z.object({ x: tryItCoordinate, z: tryItCoordinate }).strict(),
    ]),
  })
  .strict();
const tryItAreaCell = z.tuple([
  z.number().int().min(0).max(47),
  z.number().int().min(0).max(31),
  z.number().int().min(0).max(47),
]);
const tryItJsonObject = z.record(z.string(), z.json());
const uint16Array = z.custom<Uint16Array>((value) => value instanceof Uint16Array, {
  message: 'Expected a Uint16Array',
});
const tryItWorldArea = z
  .object({
    format: z.literal(1),
    world: z.string().max(1024),
    dataVersion: z.number().int(),
    dimension: tryItDimension.optional(),
    origin: z.object({ x: z.number().int(), y: z.number().int(), z: z.number().int() }).strict(),
    size: z.object({ x: z.literal(48), y: z.literal(32), z: z.literal(48) }).strict(),
    palette: z.array(z.string().min(1).max(4096)).min(1).max(65_536),
    blocks: uint16Array.refine((value) => value.length === TRYIT_AREA_CELLS, {
      message: 'Wrong cell count',
    }),
    blockEntities: z
      .array(z.object({ pos: tryItAreaCell, data: tryItJsonObject }).strict())
      .max(TRYIT_AREA_BLOCK_ENTITIES_MAX)
      .optional(),
    entities: z
      .array(
        z
          .object({
            id: z.string().min(1).max(256),
            pos: z.tuple([
              z.number().min(0).max(48),
              z.number().min(0).max(32),
              z.number().min(0).max(48),
            ]),
            yaw: z.number(),
            kind: z.enum(['frame', 'stand', 'mob']),
            data: tryItJsonObject.optional(),
          })
          .strict(),
      )
      .max(TRYIT_AREA_ENTITIES_MAX)
      .optional(),
    skipped: z
      .object({
        blockEntities: z.number().int().min(0),
        entities: z.number().int().min(0),
        missingChunks: z.number().int().min(0),
      })
      .strict(),
    warnings: z.array(z.string().max(4096)).max(1000),
  })
  .strict()
  .refine((area) => area.palette[0] === 'minecraft:air', { message: 'palette[0] must be air' });

export const ipcContract = {
  [InvokeChannels.projectPickDirectory]: {
    request: z
      .object({
        title: z.string(),
        mustBeEmpty: z.boolean().optional(),
        purpose: z.literal('project').optional(),
      })
      .strict(),
    response: z.string().nullable(),
  },
  [InvokeChannels.projectOpenRoot]: { request: pathRequest, response: rootResult },
  [InvokeChannels.projectCreateRoot]: { request: pathRequest, response: rootResult },
  [InvokeChannels.projectCloseRoot]: { request: noRequest, response: voidResponse },
  [InvokeChannels.projectCurrentRoot]: { request: noRequest, response: z.string().nullable() },
  [InvokeChannels.projectDefaultParent]: { request: noRequest, response: z.string().max(4096) },
  [InvokeChannels.projectRecent]: {
    request: noRequest,
    response: z.array(recentProjectView).max(RECENT_PROJECTS_MAX),
  },
  [InvokeChannels.projectOpenRecent]: { request: recentRootRequest, response: rootResult },
  [InvokeChannels.projectRemoveRecent]: { request: recentRootRequest, response: voidResponse },
  [InvokeChannels.projectRecentSummary]: {
    request: recentRootRequest,
    response: z
      .object({
        things: z.number().int().min(0),
        picture: bytes.nullable(),
        pictureFrom: z.enum(['pack', 'texture']).nullable(),
      })
      .strict(),
  },
  [InvokeChannels.projectClearRecent]: { request: noRequest, response: voidResponse },
  [InvokeChannels.fsReadFile]: { request: pathRequest, response: bytes },
  [InvokeChannels.fsWriteFile]: {
    request: z.object({ path: z.string().min(1), data: bytes }).strict(),
    response: voidResponse,
  },
  [InvokeChannels.fsReadDir]: {
    request: pathRequest,
    response: z.array(z.object({ name: z.string(), kind: z.enum(['file', 'directory']) }).strict()),
  },
  [InvokeChannels.fsExists]: { request: pathRequest, response: z.boolean() },
  [InvokeChannels.fsMkdirp]: { request: pathRequest, response: voidResponse },
  [InvokeChannels.fsRemove]: { request: pathRequest, response: voidResponse },
  [InvokeChannels.appInfo]: {
    request: noRequest,
    response: z
      .object({ version: z.string(), electron: z.string(), platform: z.string() })
      .strict(),
  },
  [InvokeChannels.dialogConfirmDiscard]: {
    request: z.object({ message: z.string() }).strict(),
    response: z.boolean(),
  },
  [InvokeChannels.dialogPickFiles]: {
    request: z.object({ title: z.string(), filters: fileFilters.optional() }).strict(),
    response: z.array(
      z.object({ path: absolutePath, name: z.string().min(1), data: bytes }).strict(),
    ),
  },
  [InvokeChannels.dialogSaveFile]: {
    request: z
      .object({
        title: z.string(),
        defaultName: fileName,
        filters: fileFilters.optional(),
        data: bytes,
      })
      .strict(),
    response: absolutePath.nullable(),
  },
  [InvokeChannels.shellShowItemInFolder]: {
    request: z.object({ path: absolutePath }).strict(),
    response: voidResponse,
  },
  [InvokeChannels.shellOpenFolder]: {
    request: z.object({ path: absolutePath }).strict(),
    response: voidResponse,
  },
  [InvokeChannels.targetsReadVendored]: {
    request: z.object({ targetId: z.string().min(1), key: z.enum(VENDORED_KEYS) }).strict(),
    response: bytes,
  },
  [InvokeChannels.settingsGet]: {
    request: noRequest,
    response: z
      .object({
        minecraftDir: absolutePath.nullable(),
        updates: updateSettings,
        launchers: launcherSettingsSchema.optional(),
        installTarget: gameLocationRefSchema.nullable().optional(),
        ai: aiSettings.optional(),
        backups: worldBackupSettings.optional(),
        instances: instanceSettings.optional(),
        localServers: localServerSettings.optional(),
        looks: looksSettings.optional(),
        detectedMinecraftDir: absolutePath.nullable(),
      })
      .strict(),
  },
  [InvokeChannels.settingsSet]: {
    // A partial update: fields left out keep their stored value.
    request: z
      .object({
        minecraftDir: absolutePath.nullable().optional(),
        updates: updateSettings.optional(),
        launchers: launcherSettingsSchema.optional(),
        installTarget: gameLocationRefSchema.nullable().optional(),
        ai: aiSettings.optional(),
        backups: worldBackupSettings.optional(),
        instances: instanceSettings.optional(),
        localServers: localServerSettings.optional(),
        looks: looksSettings.optional(),
      })
      .strict(),
    response: voidResponse,
  },
  [InvokeChannels.minecraftStatus]: {
    request: z.object({ mcVersion }).strict(),
    response: z
      .object({
        minecraftDir: absolutePath.nullable(),
        installed: z.array(z.object({ id: z.string() }).strict()),
        chosen: z.object({ id: z.string() }).strict().nullable(),
        cache: assetCacheInfo.nullable(),
        // Launcher fields (ADR 0019): main always sends them; optional like `MinecraftStatus`.
        target: gameLocationView.nullable().optional(),
        targetMissing: z.boolean().optional(),
        jar: z
          .object({ versionId: z.string(), launcher: z.enum(LAUNCHER_KINDS) })
          .strict()
          .nullable()
          .optional(),
        warnings: z.array(locationWarning).optional(),
        cacheOutdated: z.boolean().optional(),
      })
      .strict(),
  },
  [InvokeChannels.minecraftListLocations]: {
    request: z.object({ mcVersion }).strict(),
    response: z
      .object({
        locations: z.array(gameLocationView),
        selected: z.string().nullable(),
      })
      .strict(),
  },
  [InvokeChannels.minecraftExtract]: {
    request: z.object({ mcVersion }).strict(),
    response: assetCacheInfo,
  },
  [InvokeChannels.minecraftReadAsset]: {
    request: z.object({ mcVersion, path: z.string().min(1).max(1024) }).strict(),
    response: bytes.nullable(),
  },
  [InvokeChannels.minecraftListAssets]: {
    request: z.object({ mcVersion, prefix: z.string().max(1024) }).strict(),
    response: z.array(z.string()),
  },
  [InvokeChannels.minecraftWorldgenFiles]: {
    request: z.object({ mcVersion }).strict(),
    response: vanillaWorldgenFiles.nullable(),
  },
  [InvokeChannels.minecraftDataFiles]: {
    request: z.object({ mcVersion, folders: z.array(dataFolderKey).min(1).max(64) }).strict(),
    response: vanillaDataFiles.nullable(),
  },
  [InvokeChannels.minecraftNames]: {
    request: z.object({ targetId: knownTargetId }).strict(),
    response: vanillaNames.nullable(),
  },
  [InvokeChannels.minecraftAssetObject]: {
    request: z.object({ mcVersion, key: assetKey }).strict(),
    response: assetObjectAnswer,
  },
  [InvokeChannels.minecraftListFiles]: {
    request: z.object({ mcVersion }).strict(),
    response: minecraftFilesListing.nullable(),
  },
  [InvokeChannels.minecraftReadFile]: {
    request: z.object({ mcVersion, path: minecraftFilePath }).strict(),
    response: minecraftFileAnswer,
  },
  [InvokeChannels.minecraftReadFiles]: {
    request: z
      .object({
        mcVersion,
        paths: z.array(minecraftFilePath).min(1).max(MINECRAFT_FILES_MAX_PATHS),
      })
      .strict(),
    response: z
      .array(minecraftPathAnswer)
      .max(MINECRAFT_FILES_MAX_PATHS)
      .refine(
        (answers) =>
          answers.reduce((sum, answer) => sum + (answer.ok ? answer.bytes.byteLength : 0), 0) <=
          MINECRAFT_FILES_ANSWER_MAX_BYTES,
        { message: 'Too many bytes in one answer' },
      ),
  },
  [InvokeChannels.minecraftStructureTemplates]: {
    request: z
      .object({
        mcVersion,
        ids: z.array(structureTemplateId).min(1).max(STRUCTURE_TEMPLATE_IDS_MAX),
      })
      .strict(),
    response: vanillaStructureTemplates.nullable(),
  },
  [InvokeChannels.minecraftInstallResourcePack]: {
    request: z
      .object({
        fileName: packFileName,
        data: bytes,
      })
      .strict(),
    response: z.object({ path: absolutePath }).strict(),
  },
  [InvokeChannels.minecraftListWorlds]: {
    request: noRequest,
    response: z.array(worldInfo),
  },
  [InvokeChannels.minecraftInstallDataPack]: {
    request: z.object({ worldDir, fileName: packFileName, data: bytes }).strict(),
    response: z
      .object({ path: absolutePath, backup: worldBackupRef.nullable().optional() })
      .strict(),
  },
  [InvokeChannels.mcfunctionCheck]: {
    request: z
      .object({
        targetId,
        source: mcfunctionSource,
        options: z.object({ uri: mcfunctionUri, projectIds }).strict(),
      })
      .strict(),
    response: z.array(mcfunctionProblem),
  },
  [InvokeChannels.mcfunctionComplete]: {
    request: z
      .object({
        targetId,
        source: mcfunctionSource,
        offset: z.number().int().nonnegative().max(MCFUNCTION_MAX_SOURCE_LENGTH),
        options: z
          .object({
            uri: mcfunctionUri,
            projectIds,
            limit: z.number().int().min(1).max(MCFUNCTION_MAX_COMPLETION_LIMIT).optional(),
          })
          .strict(),
      })
      .strict(),
    response: z.array(mcfunctionCompletion),
  },
  [InvokeChannels.exportsPickFolder]: {
    request: z.object({ title: z.string().max(256) }).strict(),
    response: absolutePath.nullable(),
  },
  [InvokeChannels.exportsWriteFiles]: {
    request: z
      .object({
        folder: absolutePath,
        files: z
          .array(z.object({ name: exportFileName, data: bytes }).strict())
          .min(1)
          .max(EXPORT_MAX_FILES),
      })
      .strict(),
    response: z.object({ paths: z.array(absolutePath) }).strict(),
  },
  [InvokeChannels.exportsRuntimeJar]: {
    request: z.object({ targetId }).strict(),
    response: bytes.nullable(),
  },
  [InvokeChannels.exportsPaperRuntimeJar]: {
    request: z.object({ targetId }).strict(),
    response: bytes.nullable(),
  },
  [InvokeChannels.exportsPaperRhinoJar]: {
    request: z.object({ targetId }).strict(),
    response: bytes.nullable(),
  },
  [InvokeChannels.exportsGeckolibJar]: {
    request: z.object({ targetId }).strict(),
    response: bytes.nullable(),
  },
  [InvokeChannels.exportsNeoForgeRuntimeJar]: {
    request: z.object({ targetId }).strict(),
    response: bytes.nullable(),
  },
  [InvokeChannels.exportsNeoForgeGeckolibJar]: {
    request: z.object({ targetId }).strict(),
    response: bytes.nullable(),
  },
  [InvokeChannels.exportsWriteTree]: {
    request: z
      .object({
        folder: absolutePath,
        files: z
          .array(z.object({ path: exportTreePath, data: bytes }).strict())
          .min(1)
          .max(EXPORT_TREE_MAX_FILES),
      })
      .strict(),
    response: z.discriminatedUnion('ok', [
      z
        .object({ ok: z.literal(true), root: absolutePath, count: z.number().int().nonnegative() })
        .strict(),
      z
        .object({ ok: z.literal(false), reason: z.literal('folder-not-empty'), root: absolutePath })
        .strict(),
    ]),
  },
  [InvokeChannels.exportsGradleWrapper]: {
    request: noRequest,
    response: z
      .object({
        jar: bytes,
        gradlew: z.string().max(1024 * 1024),
        gradlewBat: z.string().max(1024 * 1024),
      })
      .strict()
      .nullable(),
  },
  [InvokeChannels.exportsScanJavaProject]: {
    request: z.object({ title: z.string().max(256) }).strict(),
    response: z
      .object({
        folder: absolutePath,
        files: z
          .array(
            z
              .object({
                path: z.string().min(1).max(4096),
                text: z.string().max(JAVA_SCAN_MAX_FILE_CHARS),
              })
              .strict(),
          )
          .max(JAVA_SCAN_MAX_FILES),
        javaFiles: z.number().int().nonnegative(),
        truncated: z.boolean().optional(),
      })
      .strict()
      .nullable(),
  },

  [InvokeChannels.scriptingTranspile]: {
    request: z
      .object({ source: z.string().max(SCRIPT_MAX_SOURCE_LENGTH), name: scriptName })
      .strict(),
    response: z.union([
      z.object({ js: z.string() }).strict(),
      z.object({ problems: z.array(scriptDiagnostic) }).strict(),
    ]),
  },
  [InvokeChannels.scriptingCheck]: {
    request: z
      .object({
        source: z.string().max(SCRIPT_MAX_SOURCE_LENGTH),
        name: scriptName,
        typings: z.string().max(SCRIPT_MAX_TYPINGS_LENGTH),
      })
      .strict(),
    response: z.array(scriptDiagnostic),
  },
  [InvokeChannels.testInMinecraftStatus]: {
    request: z.object({ targetId, loader: playLoader.optional() }).strict(),
    response: testInMinecraftStatus,
  },
  [InvokeChannels.testInMinecraftCreateInstance]: {
    request: z.object({ targetId, loader: playLoader.optional() }).strict(),
    response: testInMinecraftStatus,
  },
  [InvokeChannels.testInMinecraftRun]: {
    request: z
      .object({
        targetId,
        modId: fabricModId,
        data: bytes,
        // ADR 0151 R2 (B1349): an add-on's changed copy, in place of the mod.
        changed: z
          .object({
            fileName: fileName.refine((name) => name.endsWith('.jar')),
            data: bytes,
            replaces: fileName,
          })
          .strict()
          .optional(),
        loader: playLoader.optional(),
      })
      .strict(),
    response: z
      .object({
        jarPath: absolutePath,
        replaced: z.boolean(),
        removed: z.array(fileName).max(256),
        fabricApi: z.enum(['installed', 'present', 'user-copy']),
        fabricApiFile: fileName,
        launched: z.boolean(),
        note: z.string().max(1024).nullable(),
      })
      .strict(),
  },
  [InvokeChannels.testInMinecraftRunModpack]: {
    request: z
      .object({
        targetId,
        jars: z.array(z.object({ modId: fabricModId, data: bytes }).strict()).max(MODPACK_IPC_MAX),
        mods: z.array(modpackMod).max(MODPACK_IPC_MAX),
        name: ownerName.optional(),
        kept: z.array(keptBytes).max(MODPACK_KEPT_MAX).optional(),
        loader: z.literal('neoforge').optional(),
        neoforge: z.string().min(1).max(256).optional(),
      })
      .strict(),
    response: z
      .object({
        modsDir: absolutePath,
        installed: z.array(fileName).max(MODPACK_IPC_MAX * 2),
        removed: z.array(fileName).max(4096),
        fabricApi: z.enum(['installed', 'present', 'user-copy']),
        fabricApiFile: fileName,
        launched: z.boolean(),
        note: z.string().max(1024).nullable(),
        instanceName: z.string().min(1).max(512).optional(),
        kept: z
          .object({ installed: z.number().int().min(0), notInstalled: z.number().int().min(0) })
          .strict()
          .optional(),
      })
      .strict(),
  },
  [InvokeChannels.modpacksList]: {
    request: noRequest,
    response: z
      .array(
        z.object({ root: absolutePath, name: modpackText.nullable(), found: z.boolean() }).strict(),
      )
      .max(256),
  },
  [InvokeChannels.modpacksCreate]: {
    request: z.object({ name: z.string().max(256), targetId }).strict(),
    response: modpackView.nullable(),
  },
  [InvokeChannels.modpacksAddExisting]: { request: noRequest, response: modpackView.nullable() },
  [InvokeChannels.modpacksForget]: {
    request: z.object({ root: absolutePath }).strict(),
    response: z.undefined(),
  },
  [InvokeChannels.modpacksRead]: {
    request: z.object({ root: absolutePath }).strict(),
    response: modpackView,
  },
  [InvokeChannels.modpacksWrite]: {
    request: z.object({ root: absolutePath, modpack: modpackShape }).strict(),
    response: modpackView,
  },
  [InvokeChannels.modpacksAddProject]: {
    request: z.object({ root: absolutePath, projectRoot: absolutePath.nullable() }).strict(),
    response: modpackView.nullable(),
  },
  [InvokeChannels.modpacksReadProject]: {
    request: z.object({ root: absolutePath, path: z.string().min(1).max(1024) }).strict(),
    response: z
      .array(z.object({ path: z.string().min(1).max(1024), data: bytes }).strict())
      .max(20_000),
  },
  [InvokeChannels.modpacksMemberSummary]: {
    request: z.object({ root: absolutePath, path: z.string().min(1).max(1024) }).strict(),
    response: z
      .object({
        things: z.number().int().min(0),
        picture: bytes.nullable(),
        pictureFrom: z.enum(['pack', 'texture']).nullable(),
        target: z.string().max(64).optional(),
        modId: z.string().max(256).nullable(),
        modName: z.string().max(1024).nullable(),
        modVersion: z.string().max(256).nullable(),
      })
      .strict(),
  },
  [InvokeChannels.modpacksLookupMod]: {
    request: z
      .object({
        input: z.string().min(1).max(512),
        gameVersion: z.string().min(1).max(64),
        loader: z.enum(['fabric', 'neoforge']).optional(),
      })
      .strict(),
    response: z
      .object({
        file: modpackMod,
        versionNumber: z.string().max(256),
        requiredProjects: z.array(z.string().max(64)).max(256),
      })
      .strict(),
  },
  [InvokeChannels.modpacksCheckMods]: {
    request: z
      .object({
        sha1s: z.array(z.string().regex(/^[0-9a-f]{40}$/)).max(MODPACK_IPC_MAX),
        gameVersion: z.string().min(1).max(64),
        loader: z.enum(['fabric', 'neoforge']).optional(),
      })
      .strict(),
    response: z
      .array(
        z
          .object({
            from: z.string().regex(/^[0-9a-f]{40}$/),
            file: modpackModObject.omit({ title: true, env: true }),
            versionNumber: z.string().max(256),
          })
          .strict(),
      )
      .max(MODPACK_IPC_MAX),
  },
  // ADR 0151 R3 (B1343): Bring in a modpack… in the Modpack Studio.
  [InvokeChannels.modpacksFindMods]: {
    request: z.object({ sha512s: z.array(sha512Hex).max(MODPACK_FIND_MAX) }).strict(),
    response: z.union([
      z
        .object({
          ok: z.literal(true),
          found: z
            .array(
              z
                .object({
                  sha512: sha512Hex,
                  projectId: z.string().regex(/^[A-Za-z0-9]{1,64}$/),
                  versionId: z.string().regex(/^[A-Za-z0-9]{1,64}$/),
                  title: z.string().min(1).max(256),
                  versionNumber: z.string().max(256),
                  licence: z
                    .object({
                      id: z.string().max(256),
                      name: z.string().max(256),
                      url: z.string().max(4096).nullable(),
                    })
                    .strict()
                    .nullable(),
                })
                .strict(),
            )
            .max(MODPACK_FIND_MAX),
        })
        .strict(),
      onlineFailure,
    ]),
  },
  [InvokeChannels.modpacksDownloadFiles]: {
    request: z
      .object({
        files: z
          .array(
            z
              .object({
                name: z.string().min(1).max(255),
                urls: z.array(z.string().min(1).max(4096)).min(1).max(MODPACK_DOWNLOAD_URLS_MAX),
                sha512: sha512Hex,
                size: z.number().int().min(0).max(MODPACK_DOWNLOAD_MAX_BYTES),
              })
              .strict(),
          )
          .max(MODPACK_DOWNLOAD_MAX),
      })
      .strict(),
    response: z
      .array(
        z.union([
          z.object({ sha512: sha512Hex, ok: z.literal(true) }).strict(),
          z
            .object({ sha512: sha512Hex, ok: z.literal(false), message: z.string().max(2000) })
            .strict(),
        ]),
      )
      .max(MODPACK_DOWNLOAD_MAX),
  },
  [InvokeChannels.modpacksBringIn]: {
    request: z
      .object({
        handle: z
          .string()
          .min(1)
          .max(64)
          .regex(/^[A-Za-z0-9_-]+$/),
        name: modpackText,
        version: modpackText,
        summary: modpackText.optional(),
        targetId,
        fabricLoader: z.string().min(1).max(256).optional(),
        loader: z.enum(['fabric', 'neoforge']).optional(),
        neoforge: z.string().min(1).max(256).optional(),
        mods: z.array(modpackMod).max(MODPACK_IPC_MAX),
        kept: z
          .array(
            z
              .object({
                path: keptPath,
                side: keptSide,
                from: z.union([
                  z
                    .object({ type: z.literal('pack'), entry: z.string().min(1).max(1024) })
                    .strict(),
                  z.object({ type: z.literal('download'), sha512: sha512Hex }).strict(),
                ]),
              })
              .strict(),
          )
          .max(MODPACK_KEPT_MAX),
      })
      .strict(),
    response: z.union([
      z
        .object({
          ok: z.literal(true),
          view: modpackView,
          files: z.number().int().min(0),
          bytes: z.number().int().min(0),
        })
        .strict(),
      z
        .object({ ok: z.literal(false), cancelled: z.boolean(), reason: z.string().max(2000) })
        .strict(),
    ]),
  },
  [InvokeChannels.modpacksReadKept]: {
    request: z
      .object({ root: absolutePath, files: z.array(keptRef).max(MODPACK_KEPT_MAX).optional() })
      .strict(),
    response: z.array(keptBytes).max(MODPACK_KEPT_MAX),
  },
  [InvokeChannels.testInMinecraftPickLauncherProgram]: {
    request: z.object({ launcher: z.enum(['prism', 'multimc']) }).strict(),
    response: absolutePath.nullable(),
  },
  [InvokeChannels.thumbnailsGet]: {
    request: z
      .object({
        assetPath: z.string().min(1).max(1024),
        size: z.number().int().min(THUMBNAIL_MIN_SIZE).max(THUMBNAIL_MAX_SIZE),
      })
      .strict(),
    response: bytes,
  },
  [InvokeChannels.updatesCheck]: { request: noRequest, response: updateStatusSchema },
  [InvokeChannels.updatesInstall]: { request: noRequest, response: voidResponse },
  [InvokeChannels.updatesCurrent]: { request: noRequest, response: updateStatusSchema },
  [InvokeChannels.appLaunchNotice]: {
    request: noRequest,
    response: z.enum(['welcome', 'whats-new']).nullable(),
  },
  // B1159 (ADR 0147 D15, A14): software drawing.
  [InvokeChannels.appDrawing]: {
    request: noRequest,
    response: z.object({ softwareDrawing: z.boolean(), drawing: z.enum(DRAWING_KINDS) }).strict(),
  },
  [InvokeChannels.appSetSoftwareDrawing]: {
    request: z.object({ on: z.boolean() }).strict(),
    response: voidResponse,
  },
  [InvokeChannels.appRecoveryNotice]: {
    request: noRequest,
    response: z
      .object({
        plugins: z.array(z.string().max(80)).max(RECOVERY_NOTICE_PLUGINS_MAX),
        pluginsOff: z.boolean(),
      })
      .strict()
      .nullable(),
  },
  [InvokeChannels.pluginsList]: {
    request: noRequest,
    response: z.array(externalPluginEntry).max(PLUGINS_MAX),
  },
  [InvokeChannels.pluginsRead]: {
    request: z.object({ id: pluginIdSchema }).strict(),
    response: z
      .object({
        manifest: pluginManifestSchema,
        main: z.string().max(PLUGIN_MAIN_MAX_BYTES),
        schemas: z.array(z.string().max(PLUGIN_SCHEMA_MAX_BYTES)).max(PLUGIN_SCHEMAS_MAX),
        granted: z.array(pluginPermissionSchema).max(PLUGIN_PERMISSION_CODES.length).optional(),
        data: z.string().max(PLUGIN_DATA_MAX_BYTES).nullable().optional(),
        locales: z
          .record(z.string().max(512), z.string().max(PLUGIN_LOCALE_MAX_BYTES))
          .refine((record) => Object.keys(record).length <= PLUGIN_LOCALES_MAX, {
            message: `At most ${PLUGIN_LOCALES_MAX} locale files.`,
          })
          .optional(),
        pictures: z
          .record(z.string().max(512), z.string().max(PLUGIN_PICTURE_BASE64_MAX))
          .refine((record) => Object.keys(record).length <= PLUGIN_PICTURES_MAX, {
            message: `At most ${PLUGIN_PICTURES_MAX} pictures.`,
          })
          .optional(),
      })
      .strict(),
  },
  [InvokeChannels.pluginsOpenFolder]: { request: noRequest, response: voidResponse },
  [InvokeChannels.pluginsState]: { request: noRequest, response: pluginsOverviewSchema },
  [InvokeChannels.pluginsSafeMode]: { request: noRequest, response: safeModeInfoSchema },
  [InvokeChannels.pluginsLeaveSafeMode]: { request: noRequest, response: safeModeInfoSchema },
  [InvokeChannels.pluginsPickPackage]: {
    request: noRequest,
    response: stagePluginResultSchema.nullable(),
  },
  [InvokeChannels.pluginsStagePackage]: {
    request: z.object({ path: z.string().min(1).max(4096) }).strict(),
    response: stagePluginResultSchema,
  },
  [InvokeChannels.pluginsDiscardStaged]: {
    request: z.object({ stageId: stageIdSchema }).strict(),
    response: voidResponse,
  },
  [InvokeChannels.pluginsInstall]: {
    request: z.object({ stageId: stageIdSchema }).strict(),
    response: pluginChangeResultSchema,
  },
  [InvokeChannels.pluginsRemove]: {
    request: z.object({ id: pluginIdSchema }).strict(),
    response: pluginChangeResultSchema,
  },
  [InvokeChannels.pluginsRestorePrevious]: {
    request: z.object({ id: pluginIdSchema }).strict(),
    response: pluginChangeResultSchema,
  },
  [InvokeChannels.pluginsSetEnabled]: {
    request: z.object({ id: pluginIdSchema, enabled: z.boolean() }).strict(),
    response: pluginsOverviewSchema,
  },
  [InvokeChannels.pluginsSetAllOff]: {
    request: z.object({ off: z.boolean() }).strict(),
    response: pluginsOverviewSchema,
  },
  [InvokeChannels.pluginsSetOffForProject]: {
    request: z
      .object({ id: pluginIdSchema, root: z.string().min(1).max(4096), off: z.boolean() })
      .strict(),
    response: pluginsOverviewSchema,
  },
  [InvokeChannels.pluginsFetch]: {
    request: z.object({ pluginId: pluginIdSchema, request: pluginFetchRequestSchema }).strict(),
    response: pluginFetchOutcomeSchema,
  },
  [InvokeChannels.pluginsDevList]: { request: noRequest, response: devPluginsSchema },
  [InvokeChannels.pluginsDevAdd]: {
    request: noRequest,
    response: z
      .discriminatedUnion('ok', [
        z.object({ ok: z.literal(true), plugin: devPluginSchema }).strict(),
        pluginResultFailure,
      ])
      .nullable(),
  },
  [InvokeChannels.pluginsDevAnswer]: {
    request: z
      .object({ id: devPluginIdSchema, permissions: grantedPermissions, agreed: z.boolean() })
      .strict(),
    response: devPluginsSchema,
  },
  [InvokeChannels.pluginsDevRemove]: {
    request: z.object({ id: devPluginIdSchema }).strict(),
    response: devPluginsSchema,
  },
  [InvokeChannels.pluginsCatalogue]: {
    request: z.object({ refresh: z.enum(['never', 'auto', 'open']) }).strict(),
    response: catalogueViewSchema,
  },
  [InvokeChannels.pluginsCataloguePicture]: {
    request: z
      .object({ id: pluginIdSchema, path: z.string().max(200).regex(CATALOGUE_PICTURE) })
      .strict(),
    // At most 512 KB of PNG, as base64.
    response: z
      .string()
      .max(Math.ceil((512 * 1024) / 3) * 4)
      .nullable(),
  },
  [InvokeChannels.pluginsStageFromCatalogue]: {
    request: z
      .object({ id: pluginIdSchema, version: z.string().max(64).regex(CATALOGUE_SEMVER) })
      .strict(),
    response: stagePluginResultSchema,
  },
  [InvokeChannels.pluginsStageFromLink]: {
    request: z.object({ url: z.string().min(1).max(PLUGIN_FETCH_URL_MAX) }).strict(),
    response: stagePluginResultSchema,
  },
  [InvokeChannels.pluginsSetLookForUpdates]: {
    request: z.object({ on: z.boolean() }).strict(),
    response: voidResponse,
  },
  [InvokeChannels.aiKeyStatus]: {
    request: noRequest,
    response: z
      .object({
        set: z.boolean(),
        tail: z.string().max(4).nullable(),
        encryptionAvailable: z.boolean(),
      })
      .strict(),
  },
  [InvokeChannels.aiSetKey]: {
    request: z.object({ key: z.string().trim().min(1).max(AI_KEY_MAX) }).strict(),
    response: voidResponse,
  },
  [InvokeChannels.aiClearKey]: { request: noRequest, response: voidResponse },
  [InvokeChannels.aiTestKey]: { request: noRequest, response: aiKeyTestResult },
  [InvokeChannels.aiStart]: { request: aiStartRequest, response: voidResponse },
  [InvokeChannels.aiCancel]: {
    request: z.object({ runId: aiId }).strict(),
    response: voidResponse,
  },
  [InvokeChannels.aiToolResult]: {
    request: z
      .object({
        runId: aiId,
        requestId: aiId,
        content: z.string().max(AI_TOOL_RESULT_MAX),
        isError: z.boolean(),
      })
      .strict(),
    response: voidResponse,
  },
  [InvokeChannels.aiNewConversation]: {
    request: z.object({ conversationId: aiId }).strict(),
    response: voidResponse,
  },
  [InvokeChannels.aiDropConversation]: {
    request: z.object({ conversationId: aiId }).strict(),
    response: voidResponse,
  },
  [InvokeChannels.aiPicturesStatus]: { request: noRequest, response: aiPicturesStatus },
  [InvokeChannels.aiPicturesSetService]: {
    request: z.object({ service: aiPictureService }).strict(),
    response: voidResponse,
  },
  [InvokeChannels.aiPicturesSetKey]: {
    request: z
      .object({
        service: aiPictureService,
        key: z.string().trim().min(1).max(AI_PICTURES_KEY_MAX),
      })
      .strict(),
    response: voidResponse,
  },
  [InvokeChannels.aiPicturesClearKey]: {
    request: z.object({ service: aiPictureService }).strict(),
    response: voidResponse,
  },
  [InvokeChannels.aiPicturesTestKey]: {
    request: z.object({ service: aiPictureService }).strict(),
    response: aiPictureKeyTest,
  },
  [InvokeChannels.aiPicturesGenerate]: {
    request: aiPictureRequest,
    response: aiPictureResult,
  },
  [InvokeChannels.aiPicturesCancel]: {
    request: z.object({ requestId: aiId }).strict(),
    response: voidResponse,
  },
  [InvokeChannels.aiPicturesCost]: {
    request: aiPictureCostRequest,
    response: aiPictureCost,
  },
  [InvokeChannels.playStatus]: {
    request: z.object({ targetId, loader: playLoader.optional() }).strict(),
    response: playStatusSchema,
  },
  [InvokeChannels.playPlay]: { request: playInput, response: playResult },
  [InvokeChannels.playReload]: { request: reloadInput, response: reloadResult },
  [InvokeChannels.playRestart]: { request: playInput, response: playResult },
  [InvokeChannels.playRunFunction]: {
    request: playRunFunctionInput,
    response: z.object({ seq: z.number().int().positive() }).strict(),
  },
  [InvokeChannels.playMeasure]: {
    request: playMeasureInput,
    response: z.object({ seq: z.number().int().positive() }).strict(),
  },
  [InvokeChannels.playMeasureResult]: {
    request: z
      .object({ targetId, seq: z.number().int().positive(), loader: playLoader.optional() })
      .strict(),
    response: playMeasureReportSchema.nullable(),
  },
  [InvokeChannels.playNewWorld]: {
    request: z
      .object({
        targetId,
        namespace: playNamespace,
        kind: z.enum(['test', 'game']).optional(),
        loader: playLoader.optional(),
      })
      .strict(),
    response: z.union([
      z.object({ ok: z.literal(true), renamedTo: worldDir.nullable() }).strict(),
      playFailure,
    ]),
  },
  [InvokeChannels.tryItListWorlds]: {
    request: noRequest,
    response: z.array(tryItWorldInfo).max(TRYIT_WORLDS_MAX),
  },
  [InvokeChannels.tryItReadArea]: { request: tryItAreaRequest, response: tryItWorldArea },
  [InvokeChannels.copyBuildingReadFile]: copyBuildingContract.readFile,
  [InvokeChannels.copyBuildingListWorldBox]: copyBuildingContract.listWorldBox,
  [InvokeChannels.copyBuildingReadWorldBox]: copyBuildingContract.readWorldBox,
  [InvokeChannels.copyBuildingReadHeights]: copyBuildingContract.readHeights,
  [InvokeChannels.copyBuildingVoxelise]: copyBuildingContract.voxelise,
  [InvokeChannels.copyBuildingBuildPlan]: copyBuildingContract.buildPlan,
  [InvokeChannels.copyBuildingBlockColours]: copyBuildingContract.blockColours,
  [InvokeChannels.copyBuildingMesh]: copyBuildingContract.mesh,
  [InvokeChannels.copyBuildingMakePieces]: copyBuildingContract.makePieces,
  [InvokeChannels.copyBuildingPlaceInSave]: copyBuildingContract.placeInSave,
  [InvokeChannels.copyBuildingTakeBackOut]: copyBuildingContract.takeBackOut,
  [InvokeChannels.copyBuildingInstallForGame]: copyBuildingContract.installForGame,
  [InvokeChannels.copyBuildingExportMcstructure]: copyBuildingContract.exportMcstructure,
  [InvokeChannels.copyBuildingCancel]: copyBuildingContract.cancel,
  [InvokeChannels.convertWorldListSources]: convertWorldContract.listSources,
  [InvokeChannels.convertWorldPlan]: convertWorldContract.plan,
  [InvokeChannels.convertWorldStart]: convertWorldContract.start,
  [InvokeChannels.convertWorldProgress]: convertWorldContract.progress,
  [InvokeChannels.convertWorldCancel]: convertWorldContract.cancel,
  [InvokeChannels.convertWorldReport]: convertWorldContract.report,
  [InvokeChannels.convertWorldOpenResult]: convertWorldContract.openResult,
  [InvokeChannels.bringInOpen]: bringInContract.open,
  [InvokeChannels.bringInRead]: bringInContract.read,
  [InvokeChannels.bringInClose]: bringInContract.close,
  [InvokeChannels.bringInWriteProject]: bringInContract.writeProject,
  [InvokeChannels.bringInGameSources]: bringInContract.gameSources,
  [InvokeChannels.bringInRegistered]: bringInContract.registered,
  [InvokeChannels.changedJarMake]: changedJarContract.make,
  [InvokeChannels.changedJarFolders]: changedJarContract.folders,
  [InvokeChannels.changedJarPutInGame]: changedJarContract.putInGame,
  [InvokeChannels.changedJarPlaced]: changedJarContract.placed,
  [InvokeChannels.changedJarPutBack]: changedJarContract.putBack,
  [InvokeChannels.changedJarSave]: changedJarContract.save,
  [InvokeChannels.onlinePacksSearch]: bringInContract.search,
  [InvokeChannels.onlinePacksProject]: bringInContract.project,
  [InvokeChannels.onlinePacksVersions]: bringInContract.versions,
  [InvokeChannels.onlinePacksDownload]: bringInContract.download,
  [InvokeChannels.onlinePacksByHash]: bringInContract.byHash,
  [InvokeChannels.publishTokenStatus]: publishContract.tokenStatus,
  [InvokeChannels.publishSetToken]: publishContract.setToken,
  [InvokeChannels.publishClearToken]: publishContract.clearToken,
  [InvokeChannels.publishCheckToken]: publishContract.checkToken,
  [InvokeChannels.publishFindProject]: publishContract.findProject,
  [InvokeChannels.publishSlugFree]: publishContract.slugFree,
  [InvokeChannels.publishGameVersions]: publishContract.gameVersions,
  [InvokeChannels.publishLoaders]: publishContract.loaders,
  [InvokeChannels.publishCategories]: publishContract.categories,
  [InvokeChannels.publishDryRun]: publishContract.dryRun,
  [InvokeChannels.publishSend]: publishContract.send,
  [InvokeChannels.publishCancel]: publishContract.cancel,
  [InvokeChannels.publishScreenshots]: publishContract.screenshots,
  [InvokeChannels.publishScreenshot]: publishContract.screenshot,
  [InvokeChannels.historyRecord]: historyContract.record,
  [InvokeChannels.historyList]: historyContract.list,
  [InvokeChannels.historyRead]: historyContract.read,
  [InvokeChannels.historyName]: historyContract.name,
  [InvokeChannels.historyDelete]: historyContract.delete,
  [InvokeChannels.historySize]: historyContract.size,
  [InvokeChannels.historyPrune]: historyContract.prune,
  [InvokeChannels.historyGitLog]: historyContract.gitLog,
  [InvokeChannels.historyGitRead]: historyContract.gitRead,
  [InvokeChannels.historySetEnabled]: historyContract.setEnabled,
  [InvokeChannels.templatesList]: templatesContract.list,
  [InvokeChannels.templatesPicture]: templatesContract.picture,
  [InvokeChannels.templatesRead]: templatesContract.read,
  [InvokeChannels.templatesSave]: templatesContract.save,
  [InvokeChannels.templatesRemove]: templatesContract.remove,
  [InvokeChannels.templatesSaveAsFile]: templatesContract.saveAsFile,
  [InvokeChannels.templatesShare]: templatesContract.share,
  [InvokeChannels.templatesOpenFile]: templatesContract.openFile,
  [InvokeChannels.templatesOpenedEntries]: templatesContract.openedEntries,
  [InvokeChannels.templatesKeep]: templatesContract.keep,
  [InvokeChannels.templatesCatalogue]: templatesContract.catalogue,
  [InvokeChannels.templatesCataloguePicture]: templatesContract.cataloguePicture,
  [InvokeChannels.templatesFromCatalogue]: templatesContract.fromCatalogue,
  [InvokeChannels.togetherSettings]: togetherContract.settings,
  [InvokeChannels.togetherSetSettings]: togetherContract.setSettings,
  [InvokeChannels.togetherSetRelayPassword]: togetherContract.setRelayPassword,
  [InvokeChannels.togetherClearRelayPassword]: togetherContract.clearRelayPassword,
  [InvokeChannels.togetherBegin]: togetherContract.begin,
  [InvokeChannels.togetherLink]: togetherContract.link,
  [InvokeChannels.togetherEnd]: togetherContract.end,
  [InvokeChannels.togetherFolderCreate]: togetherContract.folderCreate,
  [InvokeChannels.togetherFolderWrite]: togetherContract.folderWrite,
  [InvokeChannels.togetherFolderOpen]: togetherContract.folderOpen,
  [InvokeChannels.togetherBytesBegin]: togetherContract.bytesBegin,
  [InvokeChannels.togetherBytesChunk]: togetherContract.bytesChunk,
  [InvokeChannels.togetherBytesEnd]: togetherContract.bytesEnd,
  [InvokeChannels.togetherBytesAbort]: togetherContract.bytesAbort,
  [InvokeChannels.togetherKeepCopy]: togetherContract.keepCopy,
  [InvokeChannels.bedrockExportFacts]: bedrockExportContract.facts,
  [InvokeChannels.bedrockExportPlan]: bedrockExportContract.plan,
  [InvokeChannels.bedrockExportBuild]: bedrockExportContract.build,
  [InvokeChannels.bedrockExportPreviewElement]: bedrockExportContract.previewElement,
  [InvokeChannels.bedrockExportOpenInMinecraft]: bedrockExportContract.openInMinecraft,
  [InvokeChannels.bedrockExportShowInFolder]: bedrockExportContract.showInFolder,
  [InvokeChannels.bedrockExportProjectPlan]: bedrockExportContract.projectPlan,
  [InvokeChannels.bedrockDevStatus]: bedrockDevContract.status,
  [InvokeChannels.bedrockDevTest]: bedrockDevContract.test,
  [InvokeChannels.bedrockDevReload]: bedrockDevContract.reload,
  [InvokeChannels.bedrockDevWorlds]: bedrockDevContract.worlds,
  [InvokeChannels.bedrockDevPutInWorld]: bedrockDevContract.putInWorld,
  [InvokeChannels.bedrockDevChooseFolder]: bedrockDevContract.chooseFolder,
  [InvokeChannels.bedrockDevUseFoundFolder]: bedrockDevContract.useFoundFolder,
  [InvokeChannels.worldBackupsList]: { request: noRequest, response: worldBackupList },
  [InvokeChannels.worldBackupsRestore]: {
    request: z
      .object({ location: backupSegment, worldDir: backupSegment, fileName: backupSegment })
      .strict(),
    response: z.object({ dir: backupSegment, path: absolutePath }).strict(),
  },
  [InvokeChannels.worldBackupsOpenFolder]: { request: noRequest, response: voidResponse },
  [InvokeChannels.artStyleRead]: {
    request: noRequest,
    response: z
      .object({
        text: z.string().max(ART_STYLE_MAX_CHARS).nullable(),
        notice: z.string().max(4000).nullable(),
      })
      .strict(),
  },
  [InvokeChannels.artStyleWrite]: {
    request: z.object({ text: z.string().max(ART_STYLE_MAX_CHARS) }).strict(),
    response: z.discriminatedUnion('ok', [
      z.object({ ok: z.literal(true), text: z.string().max(ART_STYLE_MAX_CHARS) }).strict(),
      z.object({ ok: z.literal(false), problems: z.array(artStyleProblem).max(16) }).strict(),
    ]),
  },
  [InvokeChannels.artStyleForget]: { request: noRequest, response: voidResponse },
  [InvokeChannels.mapsListWorlds]: {
    request: z.object({ targetId }).strict(),
    response: z.array(mapWorldSource).max(64),
  },
  [InvokeChannels.mapsExport]: {
    request: mapExportRequest,
    response: mapExportResult.nullable(),
  },
  [InvokeChannels.mapsListStructureSaves]: {
    request: z.object({ targetId }).strict(),
    response: z.array(structureSaveInfo).max(MAP_STRUCTURE_SAVES_MAX),
  },
  [InvokeChannels.mapsReadStructureSave]: {
    request: z.object({ targetId, world: worldDir, id: structureSaveId }).strict(),
    response: bytes,
  },
  [InvokeChannels.guideIndex]: { request: noRequest, response: guideIndex },
  [InvokeChannels.guidePage]: {
    request: z.object({ page: guidePageName }).strict(),
    response: z
      .object({ page: guidePageName, markdown: z.string().max(GUIDE_PAGE_MAX_CHARS) })
      .strict(),
  },
  [InvokeChannels.instancesPlan]: {
    request: instancePlanRequest,
    response: z.union([
      z
        .object({
          ok: z.literal(true),
          recipe: instanceRecipeView,
          kind: managedKind,
          title: z.string().min(1).max(256),
          sentences: z.array(z.string().max(1024)).max(16),
          launcher: z.enum(['prism', 'multimc', 'polymc']).nullable(),
          existing: z
            .object({ id: managedId, name: z.string().min(1).max(255) })
            .strict()
            .nullable(),
          ask: z.boolean(),
        })
        .strict(),
      instanceFailure,
    ]),
  },
  [InvokeChannels.instancesEnsure]: {
    request: instanceEnsureRequest,
    response: z.union([
      z
        .object({
          ok: z.literal(true),
          id: managedId,
          name: z.string().min(1).max(255),
          created: z.boolean(),
          updated: z.boolean(),
          gameDir: absolutePath,
          mods: z.array(z.string().min(1).max(255)).max(MODPACK_IPC_MAX * 2),
        })
        .strict(),
      instanceFailure,
    ]),
  },
  [InvokeChannels.instancesList]: {
    request: noRequest,
    response: z
      .array(
        z
          .object({
            id: managedId,
            kind: managedKind,
            name: z.string().min(1).max(255),
            owner: z.string().min(1).max(256).nullable(),
            mcVersion: shortVersion,
            loader: z.object({ kind: loaderKind, version: shortVersion.nullable() }).strict(),
            launcher: z.enum(['prism', 'multimc', 'polymc']).nullable(),
            path: absolutePath,
            eulaAccepted: z.boolean().nullable(),
            running: z.boolean(),
          })
          .strict(),
      )
      .max(MANAGED_THINGS_MAX),
  },
  [InvokeChannels.instancesRemove]: {
    request: z.object({ id: managedId }).strict(),
    response: instanceDone,
  },
  [InvokeChannels.instancesShowInFolder]: {
    request: z.object({ id: managedId }).strict(),
    response: instanceDone,
  },
  [InvokeChannels.instancesLaunch]: {
    request: instancePlanRequest,
    response: instanceLaunchResult,
  },
  [InvokeChannels.instancesPlayPlain]: {
    request: z
      .object({
        targetId,
        project: instanceProject,
        world: worldDir.optional(),
        dataPack: z.object({ fileName: packFileName, data: bytes }).strict().optional(),
        resourcePack: bytes.optional(),
      })
      .strict(),
    response: instanceLaunchResult,
  },
  [InvokeChannels.instancesOpenMap]: {
    request: z
      .object({
        targetId,
        project: instanceProject,
        mapName: ownerName,
        sourceId: mapSourceId,
        worldDir,
        jars: instanceJars,
        keepPlayerData: z.boolean().optional(),
        dataPack: z.object({ fileName: packFileName, data: bytes }).strict().optional(),
        resourcePack: bytes.optional(),
      })
      .strict(),
    response: instanceLaunchResult,
  },
  [InvokeChannels.instancesCurseForgeProfile]: {
    request: z.object({ targetId, project: instanceProject, jars: instanceJars }).strict(),
    response: z.union([
      z.object({ ok: z.literal(true), path: absolutePath.nullable() }).strict(),
      instanceFailure,
    ]),
  },
  [InvokeChannels.localServerStatus]: { request: noRequest, response: localServerStatusSchema },
  [InvokeChannels.localServerPrepare]: { request: localServerRequest, response: localServerResult },
  [InvokeChannels.localServerAcceptEula]: {
    request: z
      .object({
        folder: worldDir,
        acceptance: z
          .object({
            accepted: z.literal(true),
            at: z.iso.datetime({ offset: true }),
          })
          .strict(),
      })
      .strict(),
    response: localServerResult,
  },
  [InvokeChannels.localServerStart]: { request: localServerRequest, response: localServerResult },
  [InvokeChannels.localServerStop]: { request: noRequest, response: localServerResult },
  [InvokeChannels.localServerRestart]: { request: localServerRequest, response: localServerResult },
  [InvokeChannels.localServerLog]: {
    request: z.object({ since: z.number().int().nonnegative() }).strict(),
    response: z
      .object({
        from: z.number().int().nonnegative(),
        next: z.number().int().nonnegative(),
        lines: z.array(z.string().max(LOCAL_SERVER_LINE_MAX)).max(LOCAL_SERVER_LOG_MAX),
      })
      .strict(),
  },
} as const satisfies Record<InvokeChannel, { request: z.ZodType; response: z.ZodType }>;

/** The contract as a whole. */
export type IpcContract = typeof ipcContract;

/** The request type of a channel. */
export type IpcRequest<C extends InvokeChannel> = z.input<IpcContract[C]['request']>;

/** The response type of a channel. */
export type IpcResponse<C extends InvokeChannel> = z.output<IpcContract[C]['response']>;

/** One async function per invoke channel. */
export type IpcApi = { [C in InvokeChannel]: (request: IpcRequest<C>) => Promise<IpcResponse<C>> };
