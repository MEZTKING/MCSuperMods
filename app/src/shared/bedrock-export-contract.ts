/**
 * The zod half of Export for Bedrock's IPC contract (ADR 0155 D8; B1311): what main checks of a
 * `bedrockExport:*` request before its handler sees it, and the shape of every answer. The types
 * are `./bedrock-export.ts`'s. Every list has a longest length, every text a longest size, every
 * byte array a largest size, and the JSON a request carries is walked once against one budget
 * of values, so a request main accepts is one it can read in bounded time. A file path inside a
 * lowering is a plain relative path (no `..`, no drive, no backslash): main writes those paths
 * into the folders the user chose.
 *
 * @packageDocumentation
 */

import { z } from 'zod';
import {
  BEDROCK_DEV_WORLDS_MAX,
  type BedrockDevFolderAnswer,
  type BedrockDevPutAnswer,
  type BedrockDevStatus,
  type BedrockDevWorldsAnswer,
  type BedrockDevWriteAnswer,
} from './bedrock-dev';
import {
  BEDROCK_EXPORT_ASSETS_MAX,
  BEDROCK_EXPORT_ELEMENTS_MAX,
  BEDROCK_EXPORT_JSON_NODES_MAX,
  BEDROCK_EXPORT_LOWERING_ITEMS_MAX,
  BEDROCK_EXPORT_PREVIEW_MAX_BYTES,
  BEDROCK_EXPORT_STRUCTURE_POSITIONS_MAX,
  type BedrockExportBuildAnswer,
  type BedrockExportFactsAnswer,
  type BedrockExportOpenAnswer,
  type BedrockExportPlanAnswer,
  type BedrockExportPreviewAnswer,
  type BedrockExportPreviewRequest,
  type BedrockExportRequest,
  type BedrockProjectPlanAnswer,
} from './bedrock-export';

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

// ---------------------------------------------------------------------------------------------
// The walker
// ---------------------------------------------------------------------------------------------

/** What one walk may still read. */
interface Budget {
  nodes: number;
}

/** The longest text one value may be. */
const TEXT_MAX = 16 * 1024 * 1024;
/** The deepest a JSON value may nest. */
const DEPTH_MAX = 96;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/** Whether `value` is JSON within the budget (no byte arrays, functions or other objects). */
function isJson(value: unknown, budget: Budget, depth = 0): boolean {
  budget.nodes -= 1;
  if (budget.nodes < 0 || depth > DEPTH_MAX) return false;
  if (value === null || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value === 'string') return value.length <= TEXT_MAX;
  if (Array.isArray(value)) {
    if (value.length > budget.nodes) return false;
    for (const item of value) if (!isJson(item, budget, depth + 1)) return false;
    return true;
  }
  if (!isPlainObject(value)) return false;
  const keys = Object.keys(value);
  if (keys.length > budget.nodes) return false;
  for (const key of keys) {
    if (key.length > 1024) return false;
    if (!isJson(value[key], budget, depth + 1)) return false;
  }
  return true;
}

/** Whether a text holds a control character (U+0000 to U+001F). */
function hasControl(value: string): boolean {
  for (let i = 0; i < value.length; i++) if (value.charCodeAt(i) < 0x20) return true;
  return false;
}

/** Whether a text is at most `max` characters. */
const textUpTo = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.length <= max;

/**
 * Whether a path inside a pack is a plain relative path: POSIX segments, none empty, `.` or
 * `..`, no backslash, colon, control character or leading slash.
 */
export function isPackPath(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 512) return false;
  if (/[\\:]/.test(value) || hasControl(value)) return false;
  return value.split('/').every((segment) => segment !== '' && segment !== '.' && segment !== '..');
}

/**
 * Whether a project path is one of the project's pictures or sounds: `assets/` then plain
 * segments, ending in `.png`, `.png.mcmeta` or `.ogg`.
 */
export function isProjectAssetPath(value: unknown): value is string {
  return (
    isPackPath(value) &&
    value.startsWith('assets/') &&
    /\.(?:png|png\.mcmeta|ogg)$/.test(value) &&
    !/[*?"<>|]/.test(value)
  );
}

const PACKS = new Set(['behaviour', 'resources']);
const ENTRY_KINDS = new Set([
  'picture',
  'flipbook',
  'sound',
  'block_sound',
  'entity_sound',
  'language',
]);
const REASONS = new Set([
  'not-yet',
  'java-only',
  'needs-code',
  'no-runtime',
  'no-component',
  'no-twin',
  'no-command',
  'macro',
  'missing-name',
  'not-in-paired-version',
  'not-checked',
  'minecraft-content',
  'minecraft-body',
  'identifier-clash',
  'identifier-changed',
  'out-of-range',
  'too-large',
  'block-state',
  'data-value',
  'language',
  'formatting',
  'structure-entity',
  'unused',
]);

/** Whether an element's id is one line of text of at most 512 characters. */
const isId = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= 512 && !hasControl(value);
/** A kind: `namespace:path`. */
const KIND = /^[a-z0-9_.-]{1,64}:[a-z0-9_./-]{1,192}$/;

function isElementRef(value: unknown): boolean {
  if (!isPlainObject(value)) return false;
  const keys = Object.keys(value);
  return (
    keys.length === 2 && isId(value.id) && typeof value.kind === 'string' && KIND.test(value.kind)
  );
}

/**
 * Whether a text is an RFC 6901 JSON pointer into an element's data (`''` or `/`-led), the
 * place a left-out line names (ADR 0160 D3, plugin API 1.56.0).
 */
function isPointer(value: unknown): boolean {
  return textUpTo(value, 2000) && (value === '' || value.startsWith('/')) && !hasControl(value);
}

/** A Studio section's id, or the well-known `'name'`. */
const SECTION = /^[A-Za-z0-9_.:-]{1,128}$/;

function isLeftOut(value: unknown): boolean {
  if (!isPlainObject(value)) return false;
  for (const key of Object.keys(value)) {
    if (!['element', 'part', 'reason', 'words', 'at', 'section'].includes(key)) return false;
  }
  return (
    isElementRef(value.element) &&
    (value.part === undefined || textUpTo(value.part, 2000)) &&
    typeof value.reason === 'string' &&
    REASONS.has(value.reason) &&
    textUpTo(value.words, 4000) &&
    (value.at === undefined || isPointer(value.at)) &&
    (value.section === undefined ||
      (typeof value.section === 'string' && SECTION.test(value.section)))
  );
}

function isStructureJob(value: unknown, budget: Budget): boolean {
  if (!isPlainObject(value)) return false;
  for (const key of Object.keys(value)) {
    if (!['size', 'palette', 'blocks', 'blockEntities'].includes(key)) return false;
  }
  const { size, palette, blocks, blockEntities } = value;
  if (!Array.isArray(size) || size.length !== 3) return false;
  if (!size.every((n) => Number.isInteger(n) && n >= 1 && n <= 4096)) return false;
  const positions = (size[0] as number) * (size[1] as number) * (size[2] as number);
  if (positions > BEDROCK_EXPORT_STRUCTURE_POSITIONS_MAX) return false;
  if (!(blocks instanceof Int32Array) || blocks.length !== positions) return false;
  if (!Array.isArray(palette) || palette.length > 65_536) return false;
  budget.nodes -= palette.length;
  if (budget.nodes < 0 || !palette.every((state) => textUpTo(state, 4096))) return false;
  if (
    blockEntities !== undefined &&
    (!isPlainObject(blockEntities) || !isJson(blockEntities, budget))
  ) {
    return false;
  }
  return true;
}

function isContents(value: unknown, budget: Budget): boolean {
  if (!isPlainObject(value)) return false;
  const keys = Object.keys(value);
  if (keys.length !== 1) return false;
  const [key] = keys;
  const inner = value[key as string];
  switch (key) {
    case 'json':
    case 'lines':
      return isJson(inner, budget);
    case 'text':
      return textUpTo(inner, TEXT_MAX);
    case 'bytes':
      return inner instanceof Uint8Array && inner.byteLength <= TEXT_MAX * 4;
    case 'structure':
      return isStructureJob(inner, budget);
    default:
      return false;
  }
}

function isFile(value: unknown, budget: Budget): boolean {
  if (!isPlainObject(value)) return false;
  for (const key of Object.keys(value)) {
    if (!['pack', 'path', 'contents'].includes(key)) return false;
  }
  return (
    typeof value.pack === 'string' &&
    PACKS.has(value.pack) &&
    isPackPath(value.path) &&
    isContents(value.contents, budget)
  );
}

function isEntry(value: unknown, budget: Budget): boolean {
  return (
    isPlainObject(value) &&
    typeof value.kind === 'string' &&
    ENTRY_KINDS.has(value.kind) &&
    isJson(value, budget)
  );
}

function isLowering(value: unknown, budget: Budget): boolean {
  if (!isPlainObject(value)) return false;
  for (const key of Object.keys(value)) {
    if (!['files', 'entries', 'leftOut'].includes(key)) return false;
  }
  const { files, entries, leftOut } = value;
  const list = (items: unknown, check: (item: unknown) => boolean): boolean => {
    if (!Array.isArray(items) || items.length > BEDROCK_EXPORT_LOWERING_ITEMS_MAX) return false;
    budget.nodes -= items.length;
    return budget.nodes >= 0 && items.every(check);
  };
  return (
    list(files, (file) => isFile(file, budget)) &&
    list(entries, (entry) => isEntry(entry, budget)) &&
    list(leftOut, isLeftOut)
  );
}

function isAddonElement(value: unknown, budget: Budget): boolean {
  if (!isPlainObject(value)) return false;
  for (const key of Object.keys(value)) {
    if (!['element', 'name', 'lowering', 'leftOut'].includes(key)) return false;
  }
  budget.nodes -= 1;
  return (
    budget.nodes >= 0 &&
    isElementRef(value.element) &&
    (value.name === undefined || textUpTo(value.name, 512)) &&
    (value.leftOut === undefined || textUpTo(value.leftOut, 4000)) &&
    (value.lowering === undefined || isLowering(value.lowering, budget))
  );
}

// ---------------------------------------------------------------------------------------------
// The schemas
// ---------------------------------------------------------------------------------------------

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const uuid = z.string().regex(UUID);
const uuids = z
  .object({ behaviour: uuid, behaviourData: uuid, resources: uuid, resourcesModule: uuid })
  .strict();
const versionPart = z.number().int().min(0).max(65_535);
const version = z.tuple([versionPart, versionPart, versionPart]);
const targetId = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z0-9._-]+$/);
const exportId = z.string().regex(/^bedrock-[0-9]{1,9}$/);
const output = z.enum(['mcaddon', 'mcpacks', 'folders']);
const count = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);

/** The request's fields, each element walked against one budget. */
const requestFields = {
  targetId,
  projectName: z.string().max(256),
  description: z.string().max(4096),
  authors: z.array(z.string().max(256)).max(64).optional(),
  elements: z
    .array(z.unknown())
    .max(BEDROCK_EXPORT_ELEMENTS_MAX)
    .superRefine((elements, context) => {
      const budget: Budget = { nodes: BEDROCK_EXPORT_JSON_NODES_MAX };
      elements.forEach((element, index) => {
        if (!isAddonElement(element, budget)) {
          context.addIssue({
            code: 'custom',
            message:
              budget.nodes < 0
                ? 'The elements hold more than MCSuperMods reads at once'
                : 'Not an element with its Bedrock lowering',
            path: [index],
          });
        }
      });
    }),
  assets: z
    .array(z.custom<string>(isProjectAssetPath, { message: 'Not a picture or sound path' }))
    .max(BEDROCK_EXPORT_ASSETS_MAX),
  packPicture: z
    .custom<string>((value) => isProjectAssetPath(value) && (value as string).endsWith('.png'), {
      message: 'Not a picture path',
    })
    .optional(),
  record: z
    .unknown()
    .refine((value) => value === undefined || isJson(value, { nodes: 64 }), {
      message: 'Not an add-on record',
    })
    .optional(),
  output,
  newUuids: z.boolean().optional(),
  uuids: uuids.optional(),
  version: version.optional(),
};

const request = z.object(requestFields).strict();
const previewRequest = z
  .object({
    ...requestFields,
    element: z.custom<{ id: string; kind: string }>(isElementRef, { message: 'Not an element' }),
  })
  .strict();

/** A JSON answer of at most `max` values (main builds it; the bound keeps a mistake small). */
const jsonAnswer = (max: number) =>
  z.custom<unknown>((value) => isPlainObject(value) && isJson(value, { nodes: max }), {
    message: 'Not plain data',
  });

const failure = z
  .object({
    ok: z.literal(false),
    code: z.enum([
      'cancelled',
      'no-facts',
      'no-project',
      'too-large',
      'exists',
      'write-failed',
      'unknown-export',
      'not-windows',
      'not-an-addon',
      'open-failed',
      'failed',
    ]),
    message: z.string().max(1000),
  })
  .strict();

const problem = z
  .object({
    severity: z.enum(['error', 'warning', 'info']),
    code: z.string().max(128),
    message: z.string().max(8000),
    elementId: z.string().max(512).optional(),
    elementKind: z.string().max(256).optional(),
    file: z.string().max(1024).optional(),
  })
  .passthrough();
const problems = z.array(problem).max(100_000);

const plan = jsonAnswer(BEDROCK_EXPORT_JSON_NODES_MAX);
const leftOut = z.custom<unknown>(isLeftOut, { message: 'Not a left-out line' });
const pack = z.enum(['behaviour', 'resources']);
const previewFile = z.union([
  z
    .object({
      pack,
      path: z.string().max(512),
      text: z.string().max(BEDROCK_EXPORT_PREVIEW_MAX_BYTES),
    })
    .strict(),
  z
    .object({
      pack,
      path: z.string().max(512),
      bytes: z.custom<Uint8Array>(
        (value) =>
          value instanceof Uint8Array && value.byteLength <= BEDROCK_EXPORT_PREVIEW_MAX_BYTES,
        { message: 'Too many bytes' },
      ),
    })
    .strict(),
  z.object({ pack, path: z.string().max(512), size: count }).strict(),
]);

/** The `bedrockExport:*` contract, by operation. */
export const bedrockExportContract = {
  facts: {
    request: typed<{ targetId: string }>(z.object({ targetId }).strict()),
    response: typed<BedrockExportFactsAnswer>(
      z.union([z.object({ ok: z.literal(true), facts: jsonAnswer(1_000_000) }).strict(), failure]),
    ),
  },
  plan: {
    request: typed<BedrockExportRequest>(request),
    response: typed<BedrockExportPlanAnswer>(
      z.union([z.object({ ok: z.literal(true), plan }).strict(), failure]),
    ),
  },
  build: {
    request: typed<BedrockExportRequest>(request),
    response: typed<BedrockExportBuildAnswer>(
      z.union([
        z
          .object({
            ok: z.literal(true),
            exportId,
            output,
            written: z
              .array(z.object({ name: z.string().min(1).max(512), bytes: count }).strict())
              .max(16),
            report: z.string().max(64 * 1024 * 1024),
            plan,
            record: z.object({ uuids, version }).strict(),
            recordJson: jsonAnswer(64),
            canOpenInMinecraft: z.boolean(),
            problems,
          })
          .strict(),
        failure,
      ]),
    ),
  },
  previewElement: {
    request: typed<BedrockExportPreviewRequest>(previewRequest),
    response: typed<BedrockExportPreviewAnswer>(
      z.union([
        z
          .object({
            ok: z.literal(true),
            element: jsonAnswer(64).nullable(),
            files: z.array(previewFile).max(BEDROCK_EXPORT_LOWERING_ITEMS_MAX),
            leftOut: z.array(leftOut).max(BEDROCK_EXPORT_LOWERING_ITEMS_MAX),
          })
          .strict(),
        failure,
      ]),
    ),
  },
  projectPlan: {
    request: typed<BedrockExportRequest>(request),
    response: typed<BedrockProjectPlanAnswer>(
      z.union([z.object({ ok: z.literal(true), plan }).strict(), failure]),
    ),
  },
  openInMinecraft: {
    request: typed<{ exportId: string }>(z.object({ exportId }).strict()),
    response: typed<BedrockExportOpenAnswer>(
      z.union([z.object({ ok: z.literal(true) }).strict(), failure]),
    ),
  },
  showInFolder: {
    request: typed<{ exportId: string }>(z.object({ exportId }).strict()),
    response: typed<BedrockExportOpenAnswer>(
      z.union([z.object({ ok: z.literal(true) }).strict(), failure]),
    ),
  },
} as const;

// ---------------------------------------------------------------------------------------------
// Test in Bedrock (ADR 0160 D5; B1434): the same request as the export's, answers without paths
// but the development folder Settings shows.
// ---------------------------------------------------------------------------------------------

const devFailure = z
  .object({
    ok: z.literal(false),
    code: z.enum([
      'not-windows',
      'update-bedrock',
      'no-folder',
      'no-facts',
      'no-project',
      'too-large',
      'failed',
      'write-failed',
      'open',
      'bad-list',
      'unknown-world',
      'cancelled',
    ]),
    message: z.string().max(1000),
  })
  .strict();

const devStatusFields = {
  windows: z.boolean(),
  folder: z
    .object({
      kind: z.enum(['found', 'chosen', 'update-bedrock', 'none', 'not-windows']),
      game: z.enum(['release', 'preview', 'store-app', 'chosen']).nullable(),
      folder: z.string().max(4096).nullable(),
      message: z.string().max(1000),
    })
    .strict(),
};

const devWrittenFields = {
  ok: z.literal(true),
  packs: z
    .array(
      z
        .object({ role: z.enum(['behaviour', 'resources']), name: z.string().min(1).max(256) })
        .strict(),
    )
    .max(2),
  recordJson: jsonAnswer(64),
  firstTime: z.boolean(),
  opened: z.boolean(),
  problems,
};

const worldId = z.string().regex(/^world-[0-9]{1,9}$/);

/** The `bedrockDev:*` contract, by operation. */
export const bedrockDevContract = {
  status: {
    request: z.undefined(),
    response: typed<BedrockDevStatus>(z.object(devStatusFields).strict()),
  },
  test: {
    request: typed<BedrockExportRequest>(request),
    response: typed<BedrockDevWriteAnswer>(
      z.union([z.object(devWrittenFields).strict(), devFailure]),
    ),
  },
  reload: {
    request: typed<BedrockExportRequest>(request),
    response: typed<BedrockDevWriteAnswer>(
      z.union([z.object(devWrittenFields).strict(), devFailure]),
    ),
  },
  worlds: {
    request: z.undefined(),
    response: typed<BedrockDevWorldsAnswer>(
      z.union([
        z
          .object({
            ok: z.literal(true),
            worlds: z
              .array(
                z
                  .object({
                    id: worldId,
                    name: z.string().max(512),
                    game: z.enum(['release', 'preview']),
                  })
                  .strict(),
              )
              .max(BEDROCK_DEV_WORLDS_MAX),
          })
          .strict(),
        devFailure,
      ]),
    ),
  },
  putInWorld: {
    request: typed<BedrockExportRequest & { worldId: string }>(
      z.object({ ...requestFields, worldId }).strict(),
    ),
    response: typed<BedrockDevPutAnswer>(
      z.union([
        z
          .object({
            ...devWrittenFields,
            world: z.string().max(512),
            lists: z.array(z.string().max(64)).max(2),
            notice: z.string().max(1000).optional(),
          })
          .strict(),
        devFailure,
      ]),
    ),
  },
  chooseFolder: {
    request: z.undefined(),
    response: typed<BedrockDevFolderAnswer>(
      z.union([z.object({ ok: z.literal(true), ...devStatusFields }).strict(), devFailure]),
    ),
  },
  useFoundFolder: {
    request: z.undefined(),
    response: typed<BedrockDevFolderAnswer>(
      z.union([z.object({ ok: z.literal(true), ...devStatusFields }).strict(), devFailure]),
    ),
  },
} as const;
