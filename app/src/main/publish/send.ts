/**
 * **Publish** (ADR 0152 D8, D9, D11, D13; B1263): a kept dry run sent with `@msm/interop`'s
 * `modrinthSend`, one request at a time, with the token added here and nowhere else. The answer
 * says what reached Modrinth; a refusal is Modrinth's answer in words, scrubbed of the token.
 *
 * @packageDocumentation
 */

import {
  type ModrinthFetch,
  type ModrinthPublishAnswer,
  ModrinthPublishError,
  type ModrinthSendProgress,
  modrinthSend,
} from '@msm/interop';
import type { PublishSendAnswer } from '../../shared/publish';
import { failureOf, type KeptDryRun, publishBaseAllowed } from './guards';

/** How a kept dry run is sent. */
export interface SendOptions {
  fetch: ModrinthFetch;
  /** The user's token, read by the caller just before. */
  token: string;
  base: string;
  userAgent: string;
  signal: { readonly aborted: boolean };
  onProgress: (progress: ModrinthSendProgress) => void;
  /** Waits on a 429 (tests inject one). */
  sleep?: (ms: number) => Promise<void>;
}

/** Sends `kept`; never throws. */
export async function sendKept(kept: KeptDryRun, options: SendOptions): Promise<PublishSendAnswer> {
  if (!publishBaseAllowed(options.base)) {
    return {
      ...failureOf(
        new ModrinthPublishError(
          'refused-address',
          'MCSuperMods only sends to Modrinth (api.modrinth.com).',
        ),
      ),
      sent: null,
    };
  }
  try {
    const answer = await modrinthSend(kept.requests, {
      fetch: options.fetch,
      token: options.token,
      base: options.base,
      userAgent: options.userAgent,
      signal: options.signal,
      onProgress: options.onProgress,
      ...(options.sleep === undefined ? {} : { sleep: options.sleep }),
    });
    return { ok: true, answer };
  } catch (error) {
    const sent: ModrinthPublishAnswer | null =
      error instanceof ModrinthPublishError ? error.sent : null;
    return { ...failureOf(error, options.token), sent };
  }
}
