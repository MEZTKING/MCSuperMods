/**
 * The zod half of the `together:*` IPC contract (B1475); the types are `./together.ts`'s. Main
 * checks paths and sizes again against `together-facts.ts`.
 *
 * @packageDocumentation
 */

import { z } from 'zod';
import {
  TOGETHER_ASSET_FILE_MAX_BYTES,
  TOGETHER_FILE_WRITE_MAX_BYTES,
  TOGETHER_HANDLE,
  TOGETHER_IPC_CHUNK_MAX_BYTES,
  TOGETHER_NAME_MAX,
  TOGETHER_PROBLEM_CODES,
  TOGETHER_RELAY_ADDRESS_MAX,
  TOGETHER_RELAY_PASSWORD_MAX,
  TOGETHER_RELAY_USERNAME_MAX,
  TOGETHER_SESSION_ID,
  type TogetherAnswer,
  type TogetherBytesEnd,
  type TogetherLinkConfig,
  type TogetherSettingsView,
} from './together';

const sessionId = z.string().regex(TOGETHER_SESSION_ID);
const session = z.object({ sessionId }).strict();
const handle = z.object({ handle: z.string().regex(TOGETHER_HANDLE) }).strict();

/** A project-relative path: no leading slash, no `..`, no backslash; main checks the rest. */
const projectPath = z
  .string()
  .min(1)
  .max(600)
  .refine(
    (path) =>
      !path.startsWith('/') &&
      !path.includes('\\') &&
      !path.includes('\0') &&
      !path.split('/').some((segment) => segment === '' || segment === '.' || segment === '..'),
    { message: 'Not a path inside a mod' },
  );

const bytesOf = (max: number) =>
  z.custom<Uint8Array>((value) => value instanceof Uint8Array && value.byteLength <= max, {
    message: 'Expected bytes',
  });

const relay = z
  .object({
    address: z.string().min(1).max(TOGETHER_RELAY_ADDRESS_MAX),
    username: z.string().min(1).max(TOGETHER_RELAY_USERNAME_MAX),
    only: z.boolean(),
  })
  .strict();

const settingsView = z
  .object({
    name: z.string().max(TOGETHER_NAME_MAX * 2),
    stun: z.enum(['default', 'none']),
    stunDefault: z.string().max(200),
    relay: relay.nullable(),
    relayPassword: z.object({ set: z.boolean(), encryptionAvailable: z.boolean() }).strict(),
  })
  .strict();

const failure = z
  .object({
    ok: z.literal(false),
    code: z.enum(TOGETHER_PROBLEM_CODES),
    message: z.string().max(500),
  })
  .strict();

/** `{ ok: true, …fields }` or a refusal, typed as the hand-written answer `T`. */
function answer<T>(fields: z.ZodRawShape): z.ZodType<T, T> {
  const schema = z.union([z.object({ ok: z.literal(true), ...fields }).strict(), failure]);
  return z.custom<T>((value) => schema.safeParse(value).success, {
    message: 'Not a working together answer',
  }) as z.ZodType<T, T>;
}

const iceServer = z
  .object({
    urls: z.array(z.string().min(1).max(300)).min(1).max(4),
    username: z.string().max(TOGETHER_RELAY_USERNAME_MAX).optional(),
    credential: z.string().max(TOGETHER_RELAY_PASSWORD_MAX).optional(),
  })
  .strict();

const linkConfig = z
  .object({
    iceServers: z.array(iceServer).max(4),
    iceTransportPolicy: z.enum(['all', 'relay']),
  })
  .strict();

const assetWrite = z
  .object({
    file: projectPath,
    before: projectPath.nullable(),
    after: projectPath,
  })
  .strict();

const bytesEnd = z.union([
  z.object({ ok: z.literal(true), path: projectPath }).strict(),
  z.object({ ok: z.literal(true), effect: assetWrite }).strict(),
  failure,
]);

/** The `together:*` channels' schemas. */
export const togetherContract = {
  settings: { request: z.undefined(), response: settingsView },
  setSettings: {
    request: z
      .object({
        name: z
          .string()
          .max(TOGETHER_NAME_MAX * 2)
          .optional(),
        stun: z.enum(['default', 'none']).optional(),
        relay: z
          .object({
            address: z.string().max(TOGETHER_RELAY_ADDRESS_MAX),
            username: z.string().max(TOGETHER_RELAY_USERNAME_MAX),
            only: z.boolean(),
          })
          .strict()
          .nullable()
          .optional(),
      })
      .strict(),
    response: answer<TogetherAnswer<{ settings: TogetherSettingsView }>>({
      settings: settingsView,
    }),
  },
  setRelayPassword: {
    request: z.object({ password: z.string().min(1).max(TOGETHER_RELAY_PASSWORD_MAX) }).strict(),
    response: answer<TogetherAnswer<{ settings: TogetherSettingsView }>>({
      settings: settingsView,
    }),
  },
  clearRelayPassword: { request: z.undefined(), response: settingsView },
  begin: {
    request: z.object({ role: z.enum(['host', 'guest']) }).strict(),
    response: z.object({ sessionId }).strict(),
  },
  link: {
    request: session,
    response: answer<TogetherAnswer<{ config: TogetherLinkConfig }>>({ config: linkConfig }),
  },
  end: { request: session, response: z.void() },
  folderCreate: { request: session, response: answer<TogetherAnswer>({}) },
  folderWrite: {
    request: z
      .object({ sessionId, path: projectPath, data: bytesOf(TOGETHER_FILE_WRITE_MAX_BYTES) })
      .strict(),
    response: answer<TogetherAnswer>({}),
  },
  folderOpen: {
    request: session,
    response: z.union([
      z.object({ ok: z.literal(true) }).strict(),
      z.object({ ok: z.literal(false), reason: z.string() }).strict(),
    ]),
  },
  bytesBegin: {
    request: z
      .object({
        sessionId,
        path: projectPath,
        size: z.number().int().min(0).max(TOGETHER_ASSET_FILE_MAX_BYTES),
        sha256: z.string().regex(/^[0-9a-f]{64}$/),
        mode: z.enum(['place', 'stage']),
      })
      .strict(),
    response: answer<TogetherAnswer<{ handle: string }>>({
      handle: z.string().regex(TOGETHER_HANDLE),
    }),
  },
  bytesChunk: {
    request: z
      .object({
        handle: z.string().regex(TOGETHER_HANDLE),
        data: bytesOf(TOGETHER_IPC_CHUNK_MAX_BYTES),
      })
      .strict(),
    response: answer<TogetherAnswer>({}),
  },
  bytesEnd: {
    request: handle,
    response: z.custom<TogetherBytesEnd>((value) => bytesEnd.safeParse(value).success, {
      message: 'Not a working together answer',
    }) as z.ZodType<TogetherBytesEnd, TogetherBytesEnd>,
  },
  bytesAbort: { request: handle, response: z.void() },
  keepCopy: {
    request: session,
    response: answer<TogetherAnswer<{ root: string }>>({ root: z.string().min(1).max(4096) }),
  },
} as const;
