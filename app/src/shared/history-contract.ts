/**
 * The zod half of project history's IPC contract (ADR 0153; B1276): what main checks of a
 * `history:*` request before its handler sees it, and the shape of every answer. The types are
 * `./history.ts`'s. Every list has a longest length, every text a longest size; paths are
 * project-relative and only those a point holds (`msm.project.json`, `content/`, `assets/`;
 * never `.msm/`). Manifests themselves are checked by core's `parsePoint` in main, so an
 * answer's point is checked here only for its outline.
 *
 * @packageDocumentation
 */

import { isProjectRelativePath } from '@msm/plugin-api';
import { z } from 'zod';
import {
  HISTORY_GIT_LOG_MAX,
  HISTORY_HELD_MAX,
  HISTORY_KIND_FOLDERS_MAX,
  HISTORY_LABEL_MAX,
  HISTORY_MAX_FILES,
  HISTORY_NAME_MAX,
  HISTORY_READ_MAX_BYTES,
  HISTORY_RECORD_MAX_BYTES,
  type HistoryDeleteAnswer,
  type HistoryGitLogAnswer,
  type HistoryGitReadRequest,
  type HistoryListAnswer,
  type HistoryNameAnswer,
  type HistoryNameRequest,
  type HistoryPruneAnswer,
  type HistoryPruneRequest,
  type HistoryReadAnswer,
  type HistoryReadRequest,
  type HistoryRecordAnswer,
  type HistoryRecordRequest,
  type HistorySetEnabledAnswer,
  type HistorySizeAnswer,
} from './history';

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

/** A path a point holds (ADR 0153 D1), as core's `inPoint` says, at most 1024 characters. */
export function isHistoryPath(path: string): boolean {
  if (path.length > 1024 || !isProjectRelativePath(path)) return false;
  if (path === 'msm.project.json') return true;
  const segments = path.split('/');
  return (
    segments.length >= 2 &&
    (segments[0] === 'content' || segments[0] === 'assets') &&
    segments.every((segment) => !segment.startsWith('.'))
  );
}

const pointPath = z.string().refine(isHistoryPath, { message: 'Not a path a point holds' });
const paths = z.array(pointPath).max(HISTORY_MAX_FILES);
const count = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const pointId = z.string().regex(/^[A-Za-z0-9._-]{1,128}$/);
const commit = z.string().regex(/^[0-9a-f]{40}$/);
const label = z.string().max(HISTORY_LABEL_MAX);
const name = z.string().trim().min(1).max(HISTORY_NAME_MAX);
const time = z.string().max(64);
const kind = z.enum(['save', 'before', 'named', 'outside', 'published', 'git']);
const kindFolders = z
  .record(z.string().max(256), z.string().max(256))
  .refine((value) => Object.keys(value).length <= HISTORY_KIND_FOLDERS_MAX, {
    message: 'Too many kind-folders',
  });
const noRequest = z.undefined();
const counts = z
  .object({
    elements: count,
    kinds: z.record(z.string().max(256), count),
    pictures: count,
    sounds: count,
    otherAssets: count,
  })
  .strict();
const view = z
  .object({
    id: pointId,
    sequence: count,
    createdAt: time,
    kind,
    label,
    name: z.string().max(HISTORY_NAME_MAX).optional(),
    reason: label.optional(),
    project: z
      .object({
        name: z.string().max(1024),
        targets: z.array(z.string().max(256)).max(64),
        namespaces: z.array(z.string().max(256)).max(4096),
      })
      .strict(),
    counts,
    files: count,
    bytes: count,
  })
  .strict();
const failure = z
  .object({
    ok: z.literal(false),
    code: z.enum([
      'no-project',
      'off',
      'read-only',
      'locked',
      'not-found',
      'damaged',
      'too-large',
      'bad-request',
      'no-repository',
      'git-unreadable',
      'failed',
    ]),
    message: z.string().max(1000),
  })
  .strict();

/** Bytes of at most `max` (zero bytes allowed: an empty file). */
function bytesUpTo(max: number) {
  return z.custom<Uint8Array>((value) => value instanceof Uint8Array && value.byteLength <= max, {
    message: `Expected at most ${max} bytes`,
  });
}

const fileBytes = (max: number) => z.object({ path: pointPath, bytes: bytesUpTo(max) }).strict();

/** The outline of a manifest (main made it with `parsePoint`'s checks). */
const point = z
  .object({
    formatVersion: z.literal(1),
    id: pointId,
    sequence: count,
    createdAt: time,
    kind,
    label,
    name: z.string().max(HISTORY_NAME_MAX).optional(),
    reason: label.optional(),
    project: z
      .object({
        name: z.string().max(1024),
        targets: z.array(z.string().max(256)).max(64),
        namespaces: z.array(z.string().max(256)).max(4096),
        plugins: z.array(z.string().max(256)).max(4096),
        settings: z.record(z.string(), z.unknown()),
      })
      .strict(),
    files: z.record(
      pointPath,
      z
        .object({
          sha256: z.string().regex(/^[0-9a-f]{64}$/),
          size: count,
          bodySha256: z
            .string()
            .regex(/^[0-9a-f]{64}$/)
            .optional(),
        })
        .strict(),
    ),
    counts,
  })
  .strict();

const readAnswer = typed<HistoryReadAnswer>(
  z.union([
    z
      .object({
        ok: z.literal(true),
        point,
        files: z.array(fileBytes(HISTORY_READ_MAX_BYTES)).max(HISTORY_MAX_FILES),
        lfs: paths.optional(),
      })
      .strict(),
    failure,
  ]),
);

/** The `history:*` channels' schemas, by `HistoryPlatform` method. */
export const historyContract = {
  record: {
    request: typed<HistoryRecordRequest>(
      z
        .object({
          kind: z.enum(['save', 'before', 'named', 'outside', 'published']),
          label,
          name: name.optional(),
          reason: label.optional(),
          contentFiles: z
            .array(fileBytes(HISTORY_RECORD_MAX_BYTES))
            .max(HISTORY_MAX_FILES)
            .refine(
              (files) =>
                files.reduce((sum, file) => sum + file.bytes.byteLength, 0) <=
                HISTORY_RECORD_MAX_BYTES,
              { message: 'Too many bytes' },
            )
            .optional(),
          kindFolders: kindFolders.optional(),
        })
        .strict(),
    ),
    response: typed<HistoryRecordAnswer>(
      z.union([
        z
          .object({
            ok: z.literal(true),
            made: z.boolean(),
            point: view.nullable(),
            blobsWritten: count,
            bytesWritten: count,
            ms: count,
          })
          .strict(),
        failure,
      ]),
    ),
  },
  list: {
    request: noRequest,
    response: typed<HistoryListAnswer>(
      z.union([
        z
          .object({
            ok: z.literal(true),
            enabled: z.boolean(),
            writable: z.boolean(),
            notice: z.string().max(1000).nullable(),
            points: z.array(view).max(1_000_000),
            damaged: z
              .array(z.object({ file: z.string().max(256), reason: z.string().max(1000) }).strict())
              .max(1_000_000),
          })
          .strict(),
        failure,
      ]),
    ),
  },
  read: {
    request: typed<HistoryReadRequest>(z.object({ id: pointId, paths: paths.optional() }).strict()),
    response: readAnswer,
  },
  name: {
    request: typed<HistoryNameRequest>(z.object({ id: pointId, name: name.nullable() }).strict()),
    response: typed<HistoryNameAnswer>(
      z.union([z.object({ ok: z.literal(true), point: view }).strict(), failure]),
    ),
  },
  delete: {
    request: typed<{ id: string }>(z.object({ id: pointId }).strict()),
    response: typed<HistoryDeleteAnswer>(
      z.union([
        z.object({ ok: z.literal(true), blobsDeleted: count, bytesFreed: count }).strict(),
        failure,
      ]),
    ),
  },
  size: {
    request: noRequest,
    response: typed<HistorySizeAnswer>(
      z.union([
        z.object({ ok: z.literal(true), bytes: count, points: count, blobs: count }).strict(),
        failure,
      ]),
    ),
  },
  prune: {
    request: typed<HistoryPruneRequest>(
      z
        .object({
          capBytes: count.nullable().optional(),
          held: z.array(pointId).max(HISTORY_HELD_MAX).optional(),
          dryRun: z.boolean().optional(),
          utcOffsetMinutes: z.number().int().min(-1440).max(1440).optional(),
        })
        .strict(),
    ),
    response: typed<HistoryPruneAnswer>(
      z.union([
        z
          .object({
            ok: z.literal(true),
            dryRun: z.boolean(),
            removed: z
              .array(
                z.object({ id: pointId, sequence: count, reason: z.enum(['age', 'cap']) }).strict(),
              )
              .max(1_000_000),
            bytesBefore: count,
            bytesAfter: count,
            blobsDeleted: count,
          })
          .strict(),
        failure,
      ]),
    ),
  },
  gitLog: {
    request: typed<{ limit?: number }>(
      z.object({ limit: z.number().int().min(1).max(HISTORY_GIT_LOG_MAX).optional() }).strict(),
    ),
    response: typed<HistoryGitLogAnswer>(
      z.union([
        z
          .object({
            ok: z.literal(true),
            repository: z.boolean(),
            commits: z
              .array(
                z
                  .object({
                    commit,
                    subject: z.string().max(64 * 1024),
                    author: z.string().max(1024),
                    createdAt: time,
                  })
                  .strict(),
              )
              .max(HISTORY_GIT_LOG_MAX),
            sentence: z.string().max(1000).nullable(),
          })
          .strict(),
        failure,
      ]),
    ),
  },
  gitRead: {
    request: typed<HistoryGitReadRequest>(
      z.object({ commit, paths: paths.optional(), kindFolders: kindFolders.optional() }).strict(),
    ),
    response: readAnswer,
  },
  setEnabled: {
    request: typed<{ enabled: boolean }>(z.object({ enabled: z.boolean() }).strict()),
    response: typed<HistorySetEnabledAnswer>(
      z.union([z.object({ ok: z.literal(true), enabled: z.boolean() }).strict(), failure]),
    ),
  },
} as const;
