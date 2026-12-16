/**
 * The zod half of Publish to Modrinth's IPC contract (ADR 0152 D2, D8, D11, D13; B1263): what
 * main checks of a `publish:*` request before its handler sees it, and the shape of every
 * answer. The types are `./publish.ts`'s and `@msm/interop`'s. Every list has a longest length,
 * every text a longest size and every byte array a largest size. No answer has a field that
 * could hold the token: the token status carries only its last four characters.
 *
 * @packageDocumentation
 */

import type { PublishPlan } from '@msm/interop';
import { z } from 'zod';
import {
  PUBLISH_DRY_RUN_MAX_LINES,
  PUBLISH_MAX_BYTES,
  PUBLISH_MAX_REQUESTS,
  PUBLISH_SCREENSHOT_MAX_BYTES,
  PUBLISH_SCREENSHOTS_MAX,
  PUBLISH_TOKEN_MAX,
  PUBLISH_TOKEN_TAIL_LENGTH,
  type PublishCategoriesAnswer,
  type PublishCheckTokenAnswer,
  type PublishDryRunAnswer,
  type PublishFindProjectAnswer,
  type PublishGameVersionsAnswer,
  type PublishLoadersAnswer,
  type PublishScreenshotAnswer,
  type PublishScreenshotsAnswer,
  type PublishSendAnswer,
  type PublishSendRequest,
  type PublishSlugFreeAnswer,
  type PublishTokenAnswer,
  type PublishTokenStatus,
} from './publish';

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

/** Bytes of at most `max`. */
function bytesUpTo(max: number) {
  return z.custom<Uint8Array>(
    (value) => value instanceof Uint8Array && value.byteLength > 0 && value.byteLength <= max,
    { message: `Expected at most ${max} bytes` },
  );
}

const noRequest = z.undefined();
const longText = z.string().max(256 * 1024);
const count = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const modrinthId = z.string().regex(/^[A-Za-z0-9_.+-]{1,64}$/);
const slug = z.string().regex(/^[\w!@$()`.+,"\-']{3,64}$/);
const loader = z.string().regex(/^[a-z0-9_-]{1,32}$/);
const gameVersion = z.string().regex(/^[A-Za-z0-9._+-]{1,64}$/);
const category = z.string().regex(/^[a-z0-9_-]{1,64}$/);
const address = z.string().max(2048);
const sha512 = z.string().regex(/^[0-9a-f]{128}$/);
const hash = z.string().regex(/^[0-9a-f]{64}$/);
const scope = z.string().regex(/^[A-Z_]{1,32}$/);
const imageExt = z.enum(['png', 'jpg', 'jpeg', 'gif', 'webp']);
const route = z.enum(['fabric-mod', 'neoforge-mod', 'data-pack', 'resource-pack', 'paper-plugin']);
const requestKind = z.enum(['create-project', 'create-version', 'add-gallery-image']);
/** A plain file name: no separators, quotes or line breaks; not `.` or `..`. */
const fileName = z
  .string()
  .min(1)
  .max(255)
  .regex(/^[^/\\\0"\r\n]+$/)
  .refine((value) => value !== '.' && value !== '..', { message: 'Not a file name' });

const tokenStatus = z
  .object({
    set: z.boolean(),
    tail: z.string().max(PUBLISH_TOKEN_TAIL_LENGTH).nullable(),
    encryptionAvailable: z.boolean(),
    username: z.string().max(256).nullable(),
  })
  .strict();

const failureFields = {
  ok: z.literal(false),
  code: z.enum([
    'rate-limited',
    'unreachable',
    'bad-answer',
    'bad-request',
    'refused-address',
    'too-large',
    'hash-mismatch',
    'unauthorised',
    'slug-taken',
    'version-taken',
    'file-refused',
    'not-a-member',
    'no-token',
    'encryption-unavailable',
    'no-dry-run',
    'files-changed',
    'busy',
    'unavailable',
  ]),
  message: z.string().max(1000),
  retryAfterSeconds: count.nullable(),
  missingScope: scope.nullable(),
};
const failure = z.object(failureFields).strict();

const picture = z.object({ ext: imageExt, bytes: bytesUpTo(PUBLISH_MAX_BYTES) }).strict();
const optionalLink = address.nullable().optional();
const projectData = z
  .object({
    title: z.string().max(256),
    summary: z.string().max(1024),
    body: longText,
    categories: z.array(category).max(32),
    additionalCategories: z.array(category).max(32),
    licenceId: z.string().max(128),
    licenceUrl: address.nullable(),
    issuesUrl: optionalLink,
    sourceUrl: optionalLink,
    wikiUrl: optionalLink,
    discordUrl: optionalLink,
  })
  .strict();
const projectStep = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('new'),
      slug,
      data: projectData,
      icon: picture.nullable(),
    })
    .strict(),
  z.object({ kind: z.enum(['recorded', 'existing']), projectId: modrinthId }).strict(),
]);
const dependency = z
  .object({
    projectId: modrinthId.optional(),
    versionId: modrinthId.optional(),
    type: z.enum(['required', 'optional', 'incompatible', 'embedded']),
  })
  .strict();
const environment = z.enum([
  'client_and_server',
  'client_only',
  'client_only_server_optional',
  'singleplayer_only',
  'server_only',
  'server_only_client_optional',
  'dedicated_server_only',
  'client_or_server',
  'client_or_server_prefers_both',
]);
const versionData = z
  .object({
    name: z.string().max(256),
    versionNumber: z.string().max(64),
    changelog: longText,
    dependencies: z.array(dependency).max(64),
    gameVersions: z.array(gameVersion).min(1).max(16),
    versionType: z.enum(['release', 'beta', 'alpha']),
    loaders: z.array(loader).min(1).max(8),
    featured: z.boolean(),
    environment: environment.nullable().optional(),
  })
  .strict();
const publishFile = z
  .object({
    fileName,
    bytes: bytesUpTo(PUBLISH_MAX_BYTES),
    fileType: z
      .enum([
        'required-resource-pack',
        'optional-resource-pack',
        'sources-jar',
        'dev-jar',
        'javadoc-jar',
        'signature',
      ])
      .nullable()
      .optional(),
  })
  .strict();
const version = z
  .object({ route, data: versionData, files: z.array(publishFile).min(1).max(8) })
  .strict();
const galleryItem = z
  .object({
    ext: imageExt,
    bytes: bytesUpTo(PUBLISH_MAX_BYTES),
    featured: z.boolean(),
    title: z.string().max(256),
    description: z.string().max(2048),
    ordering: z.number().int().min(-1_000_000).max(1_000_000).optional(),
  })
  .strict();
/** The plan with its bytes; `publishRequests` checks every field again in main. */
const plan = z
  .object({
    project: projectStep,
    versions: z.array(version).max(PUBLISH_MAX_REQUESTS),
    gallery: z.array(galleryItem).max(PUBLISH_MAX_REQUESTS),
  })
  .strict()
  .superRefine((value, context) => {
    let total = value.project.kind === 'new' ? (value.project.icon?.bytes.byteLength ?? 0) : 0;
    for (const entry of value.versions) {
      for (const file of entry.files) total += file.bytes.byteLength;
    }
    for (const item of value.gallery) total += item.bytes.byteLength;
    if (total > PUBLISH_MAX_BYTES) {
      context.addIssue({ code: 'custom', message: 'The plan is larger than one publish sends.' });
    }
  });

const ownProject = z
  .object({
    projectId: modrinthId,
    slug: z.string().max(256),
    title: z.string().max(512),
    status: z.string().max(64),
    members: z
      .array(
        z
          .object({
            userId: z.string().max(64),
            username: z.string().max(256),
            role: z.string().max(256),
            accepted: z.boolean(),
          })
          .strict(),
      )
      .max(1024),
    versions: z
      .array(
        z
          .object({
            versionId: z.string().max(64),
            versionNumber: z.string().max(256),
            status: z.string().max(64),
          })
          .strict(),
      )
      .max(65_536),
    member: z.boolean(),
  })
  .strict();

const madeVersion = z
  .object({
    index: count,
    route: route.nullable(),
    versionId: modrinthId,
    versionNumber: z.string().max(256),
  })
  .strict();
const publishAnswer = z
  .object({
    projectId: modrinthId.nullable(),
    slug: z.string().max(256).nullable(),
    versions: z.array(madeVersion).max(PUBLISH_MAX_REQUESTS),
    gallery: z.array(count).max(PUBLISH_MAX_REQUESTS),
    sent: count,
    stopped: z.boolean(),
  })
  .strict();

/** Every `publish:*` channel's request and answer. */
export const publishContract = {
  tokenStatus: {
    request: noRequest,
    response: typed<PublishTokenStatus>(tokenStatus),
  },
  setToken: {
    request: typed<{ token: string }>(
      z
        .object({
          token: z
            .string()
            .trim()
            .min(1)
            .max(PUBLISH_TOKEN_MAX)
            .regex(/^[\x21-\x7e]+$/),
        })
        .strict(),
    ),
    response: typed<PublishTokenAnswer>(
      z.union([z.object({ ok: z.literal(true), status: tokenStatus }).strict(), failure]),
    ),
  },
  clearToken: {
    request: noRequest,
    response: typed<PublishTokenAnswer>(
      z.union([z.object({ ok: z.literal(true), status: tokenStatus }).strict(), failure]),
    ),
  },
  checkToken: {
    request: noRequest,
    response: typed<PublishCheckTokenAnswer>(
      z.union([
        z
          .object({ ok: z.literal(true), username: z.string().max(256), status: tokenStatus })
          .strict(),
        failure,
      ]),
    ),
  },
  findProject: {
    request: typed<{ idOrSlug: string }>(z.object({ idOrSlug: modrinthId }).strict()),
    response: typed<PublishFindProjectAnswer>(
      z.union([
        z.object({ ok: z.literal(true), project: ownProject.nullable() }).strict(),
        failure,
      ]),
    ),
  },
  slugFree: {
    request: typed<{ slug: string }>(z.object({ slug }).strict()),
    response: typed<PublishSlugFreeAnswer>(
      z.union([z.object({ ok: z.literal(true), free: z.boolean() }).strict(), failure]),
    ),
  },
  gameVersions: {
    request: noRequest,
    response: typed<PublishGameVersionsAnswer>(
      z.union([
        z
          .object({
            ok: z.literal(true),
            versions: z
              .array(
                z
                  .object({
                    version: z.string().max(128),
                    type: z.string().max(64),
                    major: z.boolean(),
                  })
                  .strict(),
              )
              .max(16_384),
          })
          .strict(),
        failure,
      ]),
    ),
  },
  loaders: {
    request: noRequest,
    response: typed<PublishLoadersAnswer>(
      z.union([
        z
          .object({
            ok: z.literal(true),
            loaders: z
              .array(
                z
                  .object({
                    name: z.string().max(128),
                    projectTypes: z.array(z.string().max(64)).max(64),
                  })
                  .strict(),
              )
              .max(1024),
          })
          .strict(),
        failure,
      ]),
    ),
  },
  categories: {
    request: noRequest,
    response: typed<PublishCategoriesAnswer>(
      z.union([
        z
          .object({
            ok: z.literal(true),
            categories: z
              .array(
                z
                  .object({
                    name: z.string().max(128),
                    projectType: z.string().max(64),
                    header: z.string().max(128),
                  })
                  .strict(),
              )
              .max(4096),
          })
          .strict(),
        failure,
      ]),
    ),
  },
  dryRun: {
    request: typed<{ plan: PublishPlan }>(z.object({ plan }).strict()),
    response: typed<PublishDryRunAnswer>(
      z.union([
        z
          .object({
            ok: z.literal(true),
            hash,
            lines: z.array(z.string().max(512 * 1024)).max(PUBLISH_DRY_RUN_MAX_LINES),
            requests: z
              .array(
                z
                  .object({ kind: requestKind, route: route.nullable(), bodyLength: count })
                  .strict(),
              )
              .max(PUBLISH_MAX_REQUESTS),
            totalBytes: count,
            keptUntil: count,
          })
          .strict(),
        failure,
      ]),
    ),
  },
  send: {
    request: typed<PublishSendRequest>(
      z
        .object({
          hash,
          files: z.array(sha512).max(PUBLISH_MAX_REQUESTS * 8 + 1),
        })
        .strict(),
    ),
    response: typed<PublishSendAnswer>(
      z.union([
        z.object({ ok: z.literal(true), answer: publishAnswer }).strict(),
        z.object({ ...failureFields, sent: publishAnswer.nullable() }).strict(),
      ]),
    ),
  },
  cancel: {
    request: noRequest,
    response: z.void(),
  },
  screenshots: {
    request: noRequest,
    response: typed<PublishScreenshotsAnswer>(
      z.union([
        z
          .object({
            ok: z.literal(true),
            available: z.boolean(),
            screenshots: z
              .array(z.object({ fileName, size: count, modifiedAt: count }).strict())
              .max(PUBLISH_SCREENSHOTS_MAX),
          })
          .strict(),
        failure,
      ]),
    ),
  },
  screenshot: {
    request: typed<{ fileName: string }>(z.object({ fileName }).strict()),
    response: typed<PublishScreenshotAnswer>(
      z.union([
        z.object({ ok: z.literal(true), bytes: bytesUpTo(PUBLISH_SCREENSHOT_MAX_BYTES) }).strict(),
        failure,
      ]),
    ),
  },
} as const;
