/**
 * The zod half of Convert a world's IPC contract (ADR 0146 D8; B1145): what main checks of a
 * `convertWorld:*` request before its handler sees it, and the shape of every answer. The types
 * are `./convert-world.ts`'s. Every list has a longest length and every text a longest size.
 *
 * @packageDocumentation
 */

import { z } from 'zod';
import {
  CONVERT_WORLD_DESTINATIONS_MAX,
  CONVERT_WORLD_LAST_LINES_MAX,
  CONVERT_WORLD_MAPPING_MAX,
  CONVERT_WORLD_PLAYERS_MAX,
  CONVERT_WORLD_PROJECT_BLOCKS_MAX,
  CONVERT_WORLD_REPORT_MAX,
  CONVERT_WORLD_ROUTES_MAX,
  CONVERT_WORLD_SOURCES_MAX,
  CONVERT_WORLD_STEPS,
  CONVERT_WORLD_TEXT_MAX,
  type ConvertWorldListRequest,
  type ConvertWorldPlanAnswer,
  type ConvertWorldPlanRequest,
  type ConvertWorldProgress,
  type ConvertWorldReport,
  type ConvertWorldSources,
  type ConvertWorldStartAnswer,
  type ConvertWorldStartRequest,
} from './convert-world';

/** The most characters a report's summary is as JSON. */
export const CONVERT_WORLD_SUMMARY_MAX_LENGTH = 4 * 1024 * 1024;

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

/** An id main gave: a source, a destination, a route, a plan or a run. */
const id = z
  .string()
  .min(1)
  .max(600)
  .refine((value) => !value.includes('\0'), { message: 'Not an id' });
const text = z.string().max(CONVERT_WORLD_TEXT_MAX);
const count = z.number().int().min(0);
const edition = z.enum(['java', 'bedrock']);
const iso = z.string().max(64).nullable();
const resourceId = z
  .string()
  .max(256)
  .regex(/^[a-z0-9_.-]+:[a-z0-9_./-]+$/);
const uuid = z
  .string()
  .max(64)
  .regex(/^[0-9a-fA-F-]{32,36}$/);
const refusalCode = z.enum([
  'unknown-source',
  'not-a-world',
  'world-open',
  'unsupported-version',
  'no-java',
  'no-space',
  'no-where',
  'no-route',
  'needs-player',
  'eula-needed',
  'busy',
  'cancelled',
  'unknown-plan',
  'failed',
]);
const refusal = z.object({ ok: z.literal(false), code: refusalCode, message: text }).strict();

const source = z
  .object({
    id,
    name: text,
    edition,
    kind: z.enum(['game', 'bedrock', 'folder', 'mcworld']),
    place: text,
    version: text.nullable(),
    lastPlayed: iso,
  })
  .strict();

const sources = z
  .object({
    sources: z.array(source).max(CONVERT_WORLD_SOURCES_MAX),
    destinations: z
      .array(
        z
          .object({
            id,
            kind: z.enum(['saves', 'bedrock', 'folder', 'mcworld']),
            edition: edition.nullable(),
            name: text,
          })
          .strict(),
      )
      .max(CONVERT_WORLD_DESTINATIONS_MAX),
    converter: z
      .object({
        name: text,
        tag: text,
        licence: text,
        copyright: text,
        downloaded: z.boolean(),
      })
      .strict()
      .nullable(),
    chosen: id.nullable(),
    chosenProblem: text.nullable(),
  })
  .strict();

const route = z
  .object({
    id,
    edition,
    name: text,
    how: z.enum(['converter', 'game', 'converter-and-game']),
    older: z.boolean(),
    default: z.boolean(),
    note: text.nullable(),
  })
  .strict();

const line = z.object({ key: text, text, count: count.optional() }).strict();

const plan = z
  .object({
    id,
    source: z.object({ id, name: text, edition, version: text.nullable() }).strict(),
    routes: z.array(route).max(CONVERT_WORLD_ROUTES_MAX),
    route: id,
    runs: z.number().int().min(0).max(4),
    upgrade: z.boolean(),
    where: z
      .object({
        destination: id,
        kind: z.enum(['saves', 'bedrock', 'folder', 'mcworld']),
        name: text,
        path: text,
      })
      .strict()
      .nullable(),
    resultName: text,
    players: z
      .array(z.object({ uuid, name: text.nullable(), lastPlayed: iso }).strict())
      .max(CONVERT_WORLD_PLAYERS_MAX),
    needsPlayer: z.boolean(),
    player: uuid.nullable(),
    space: z
      .object({ worldBytes: count, neededBytes: count, freeBytes: count.nullable() })
      .strict(),
    heap: z.object({ megabytes: count, mayBeTooLarge: z.boolean() }).strict().nullable(),
    mapping: z
      .array(
        z
          .object({
            from: text,
            to: text,
            count,
            reason: z.enum(['project', 'stand-in', 'unknown-mod', 'property']),
          })
          .strict(),
      )
      .max(CONVERT_WORLD_MAPPING_MAX),
    willNotComeAlong: z.array(line).max(200),
    notes: z.array(text).max(50),
    eulaNeeded: z.boolean(),
    downloadsConverter: z.boolean(),
    problems: z.array(z.object({ code: refusalCode, message: text }).strict()).max(20),
    canStart: z.boolean(),
  })
  .strict();

const progress = z
  .object({
    id,
    step: z.enum(CONVERT_WORLD_STEPS),
    message: text,
    percent: z.number().min(0).max(100).nullable(),
    run: z.number().int().min(1).max(4).nullable(),
    elapsedMs: count,
    quietMs: count,
    beat: count,
  })
  .strict();

const summaryUpTo = (value: unknown): boolean => {
  try {
    return (JSON.stringify(value)?.length ?? 0) <= CONVERT_WORLD_SUMMARY_MAX_LENGTH;
  } catch {
    return false;
  }
};

const report = z.union([
  z.object({ state: z.literal('running'), progress: progress.nullable() }).strict(),
  z
    .object({
      state: z.literal('done'),
      result: z.object({ name: text, path: text, kind: z.enum(['folder', 'mcworld']) }).strict(),
      text: z.string().max(CONVERT_WORLD_REPORT_MAX),
      summary: z.unknown().refine(summaryUpTo, { message: 'The summary is too large' }),
      backup: text.nullable(),
    })
    .strict(),
  z
    .object({
      state: z.enum(['failed', 'cancelled']),
      code: refusalCode,
      message: text,
      lastLines: z.array(z.string().max(2000)).max(CONVERT_WORLD_LAST_LINES_MAX),
    })
    .strict(),
]);

/** The progress payload's check, for the preload. */
export const convertWorldProgressSchema = typed<ConvertWorldProgress>(progress);

/** The schemas of the seven `convertWorld:*` channels. */
export const convertWorldContract = {
  listSources: {
    request: typed<ConvertWorldListRequest | undefined>(
      z
        .object({ choose: z.enum(['folder', 'mcworld']).optional() })
        .strict()
        .optional(),
    ),
    response: typed<ConvertWorldSources>(sources),
  },
  plan: {
    request: typed<ConvertWorldPlanRequest>(
      z
        .object({
          source: id,
          route: id.optional(),
          where: z
            .union([
              z.object({ kind: z.literal('destination'), destination: id }).strict(),
              z.object({ kind: z.literal('folder') }).strict(),
              z.object({ kind: z.literal('mcworld') }).strict(),
            ])
            .optional(),
          player: uuid.optional(),
          projectBlocks: z
            .array(z.object({ id: resourceId, look: resourceId.nullable() }).strict())
            .max(CONVERT_WORLD_PROJECT_BLOCKS_MAX)
            .optional(),
        })
        .strict(),
    ),
    response: typed<ConvertWorldPlanAnswer>(
      z.union([z.object({ ok: z.literal(true), plan }).strict(), refusal]),
    ),
  },
  start: {
    request: typed<ConvertWorldStartRequest>(
      z
        .object({
          plan: id,
          eula: z
            .object({ accepted: z.literal(true), at: z.iso.datetime({ offset: true }) })
            .strict()
            .optional(),
        })
        .strict(),
    ),
    response: typed<ConvertWorldStartAnswer>(
      z.union([z.object({ ok: z.literal(true), run: id }).strict(), refusal]),
    ),
  },
  progress: {
    request: typed<{ id: string }>(z.object({ id }).strict()),
    response: typed<ConvertWorldProgress | null>(progress.nullable()),
  },
  cancel: {
    request: typed<{ id: string }>(z.object({ id }).strict()),
    response: typed<{ ok: boolean }>(z.object({ ok: z.boolean() }).strict()),
  },
  report: {
    request: typed<{ run: string }>(z.object({ run: id }).strict()),
    response: typed<ConvertWorldReport>(report),
  },
  openResult: {
    request: typed<{ run: string; what: 'folder' | 'report' }>(
      z.object({ run: id, what: z.enum(['folder', 'report']) }).strict(),
    ),
    response: typed<{ ok: boolean }>(z.object({ ok: z.boolean() }).strict()),
  },
} as const;
