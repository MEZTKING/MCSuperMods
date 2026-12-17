/**
 * The zod half of the `templates:*` IPC contract (ADR 0161 D4, D5, D8; B1456): what main checks
 * of a request before its handler sees it, and the type of every answer. The types are
 * `./templates.ts`'s. Main checks a package itself with `@msm/core/template` (the format's own
 * checks), so a request's entries are checked here only for their number, paths and bytes, and
 * an answer only for its type. The id and version patterns are the format's, written here so this
 * file (in main's first chunk and the preload) does not load the format; a test holds them equal.
 *
 * @packageDocumentation
 */

import type { TemplateEntry, TemplateIndex } from '@msm/core/template';
import { z } from 'zod';
import {
  TEMPLATE_ENTRIES_MAX,
  TEMPLATE_ENTRIES_MAX_BYTES,
  TEMPLATE_PROBLEM_CODES,
  type TemplateAnswer,
  type TemplateCatalogueView,
  type TemplateListItem,
  type TemplateOpened,
  type TemplateRecord,
} from './templates';

/** `@msm/core/template`'s `TEMPLATE_ID_PATTERN`. */
export const TEMPLATE_ID = /^[a-z0-9][a-z0-9_-]{0,39}\.[a-z0-9][a-z0-9_-]{0,39}$/;
/** `@msm/core/template`'s `TEMPLATE_VERSION_PATTERN`. */
export const TEMPLATE_VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?$/;

const ref = z
  .object({
    id: z.string().max(81).regex(TEMPLATE_ID),
    version: z.string().max(64).regex(TEMPLATE_VERSION),
  })
  .strict();

const entry = z
  .object({
    path: z
      .string()
      .min(1)
      .max(600)
      .refine((path) => !path.startsWith('/') && !path.split('/').includes('..'), {
        message: 'Not a path inside a template',
      }),
    bytes: z.custom<Uint8Array>(
      (value) => value instanceof Uint8Array && value.byteLength <= TEMPLATE_ENTRIES_MAX_BYTES,
      { message: 'Expected bytes' },
    ),
  })
  .strict();

const entries = z
  .array(entry)
  .min(1)
  .max(TEMPLATE_ENTRIES_MAX)
  .refine(
    (list) =>
      list.reduce((sum, item) => sum + item.bytes.byteLength, 0) <= TEMPLATE_ENTRIES_MAX_BYTES,
    { message: 'Too many bytes' },
  );

const handle = z.object({ handle: z.string().min(1).max(64) }).strict();

const count = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const text = (max: number) => z.string().max(max);
const sha256 = z.string().regex(/^[0-9a-f]{64}$/);
/** A PNG of at most 512 KB, as base64. */
const picture = z
  .string()
  .max(Math.ceil((512 * 1024) / 3) * 4)
  .nullable();

/** `template.json` as main read it (`readTemplateManifest`'s checks ran in main). */
const manifest = z
  .object({
    formatVersion: z.literal(1),
    id: z.string().max(81).regex(TEMPLATE_ID),
    title: text(80),
    description: text(200),
    category: text(80),
    version: z.string().max(64).regex(TEMPLATE_VERSION),
    author: text(200),
    licence: z.enum(['CC-BY-4.0', 'CC0-1.0', 'MIT']),
    madeWith: text(64),
    targets: z.array(text(64)).max(16),
    editions: z.array(z.enum(['java', 'bedrock'])).max(2),
    plugins: z.record(text(64), text(64)),
    elements: z.record(text(256), count),
    hasScripts: z.boolean(),
  })
  .strict();

const record = z
  .object({
    id: z.string().max(81).regex(TEMPLATE_ID),
    version: z.string().max(64).regex(TEMPLATE_VERSION),
    sha256,
    size: count,
    source: z.enum(['made-here', 'file', 'catalogue']),
    from: text(4096).nullable(),
    savedAt: text(64),
    manifest,
    hasPicture: z.boolean(),
  })
  .strict();

const recall = z
  .object({ reason: text(1000), date: text(10), note: text(512).nullable() })
  .strict();

const opened = z
  .object({
    handle: z.string().min(1).max(64),
    fileName: text(4096),
    sha256,
    size: count,
    source: z.enum(['file', 'catalogue']),
    manifest,
    picture,
    kept: z.boolean(),
  })
  .strict();

const failure = z
  .object({
    ok: z.literal(false),
    code: z.enum(TEMPLATE_PROBLEM_CODES),
    message: text(2000),
  })
  .strict();

/** `{ ok: true, …fields }` or a refusal, typed as the hand-written answer `T`. */
function answer<T>(fields: z.ZodRawShape): z.ZodType<T, T> {
  const schema = z.union([z.object({ ok: z.literal(true), ...fields }).strict(), failure]);
  return z.custom<T>((value) => schema.safeParse(value).success, {
    message: 'Not a templates answer',
  }) as z.ZodType<T, T>;
}

/** A value of the hand-written type `T`, checked by `inner`. */
function typed<T>(inner: z.ZodType): z.ZodType<T, T> {
  return z.custom<T>((value) => inner.safeParse(value).success, {
    message: 'Not a templates answer',
  }) as z.ZodType<T, T>;
}

/** The catalogue's index as main checked it (`readTemplateIndex`'s checks ran in main). */
const index = z.custom<TemplateIndex>(
  (value) =>
    typeof value === 'object' &&
    value !== null &&
    (value as { indexVersion?: unknown }).indexVersion === 1 &&
    Array.isArray((value as { templates?: unknown }).templates) &&
    Array.isArray((value as { recalled?: unknown }).recalled),
  { message: 'Not a templates index' },
);

const catalogueView = z
  .object({
    open: z.boolean(),
    state: z.enum(['not-open', 'ok', 'offline', 'refused', 'not-checked', 'updating']),
    message: text(1000).nullable(),
    checkedAt: text(64).nullable(),
    index: index.nullable(),
    updates: z
      .array(
        z
          .object({
            id: z.string().max(81).regex(TEMPLATE_ID),
            from: z.string().max(64).regex(TEMPLATE_VERSION),
            to: z.string().max(64).regex(TEMPLATE_VERSION),
            changelog: text(4000),
          })
          .strict(),
      )
      .max(10_000),
  })
  .strict();

/** The `templates:*` channels' schemas. */
export const templatesContract = {
  list: {
    request: z.undefined(),
    response: typed<TemplateListItem[]>(
      z.array(record.extend({ recall: recall.nullable() }).strict()).max(100_000),
    ),
  },
  picture: { request: ref, response: picture },
  read: {
    request: ref,
    response: answer<TemplateAnswer<{ record: TemplateRecord; entries: TemplateEntry[] }>>({
      record,
      entries,
    }),
  },
  save: {
    request: z.object({ entries, replace: z.boolean().optional() }).strict(),
    response: answer<TemplateAnswer<{ record: TemplateRecord }>>({ record }),
  },
  remove: { request: ref, response: z.void() },
  saveAsFile: {
    request: ref,
    response: answer<TemplateAnswer<{ path: string }>>({ path: text(4096) }),
  },
  share: {
    request: ref,
    response: answer<TemplateAnswer<{ path: string; address: string }>>({
      path: text(4096),
      address: z.string().max(4096).startsWith('https://'),
    }),
  },
  openFile: {
    request: z.object({ path: z.string().min(1).max(4096).optional() }).strict(),
    response: answer<TemplateAnswer<{ opened: TemplateOpened }>>({ opened }),
  },
  openedEntries: {
    request: handle,
    response: answer<TemplateAnswer<{ entries: TemplateEntry[] }>>({ entries }),
  },
  keep: {
    request: handle,
    response: answer<TemplateAnswer<{ record: TemplateRecord }>>({ record }),
  },
  catalogue: {
    request: z.object({ refresh: z.enum(['never', 'auto', 'open']) }).strict(),
    response: typed<TemplateCatalogueView>(catalogueView),
  },
  cataloguePicture: { request: ref, response: picture },
  fromCatalogue: {
    request: ref,
    response: answer<TemplateAnswer<{ opened: TemplateOpened }>>({ opened }),
  },
} as const;
