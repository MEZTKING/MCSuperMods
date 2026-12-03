/**
 * A plugin's requests to the internet (ADR 0137 D6 `network`, B842): the renderer's half. The
 * host has already checked, before this file, that the plugin was granted `network` and that
 * the URL is `https:` to one of its approved hosts (`permissions.ts`); here the request's shape
 * is checked, the plugin is held to 60 requests a minute, and the request is handed to main's
 * broker (B843), which checks the addresses a name resolves to before connecting, follows no
 * redirect to another host, sends no cookies, and caps the answer at 10 MB and 30 s. The
 * renderer never fetches for a plugin itself, and the CSP stays `connect-src 'self'`.
 *
 * Until main offers the broker (`platform.plugins.fetch`, B843's seam), every request is
 * `plugin.unavailable`.
 *
 * @packageDocumentation
 */

import {
  APP_PLUGIN_LIMITS,
  type PluginFetchRequest,
  type PluginFetchResponse,
} from '@msm/plugin-api';
import type { PluginsPlatform } from '../../../../shared/platform';
import { HostCallError } from '../sandbox/host';

/** Main's broker (B843): one checked request for one plugin. */
export interface PluginBroker {
  fetch(pluginId: string, request: PluginFetchRequest): Promise<PluginFetchResponse>;
}

/**
 * The broker over main's `plugins.fetch` (B843): main checks the plugin's granted hosts and the
 * addresses they resolve to, and answers with an outcome; a refusal comes back to the plugin
 * with its code. `undefined` when main offers no broker.
 */
export function platformBroker(
  plugins: Pick<PluginsPlatform, 'fetch'> | undefined,
): PluginBroker | undefined {
  const fetch = plugins?.fetch;
  if (fetch === undefined) return undefined;
  return {
    async fetch(pluginId, request) {
      const outcome = await fetch(pluginId, request);
      if (outcome.ok) return outcome.response;
      throw new HostCallError(outcome.code, outcome.message);
    },
  };
}

/** The methods a plugin may use. */
export const FETCH_METHODS: ReadonlySet<string> = new Set([
  'GET',
  'HEAD',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
]);

/** Headers a plugin may not set: the broker sends no cookies or credentials of the app's. */
export const FORBIDDEN_HEADERS: ReadonlySet<string> = new Set([
  'cookie',
  'cookie2',
  'authorization',
  'proxy-authorization',
  'host',
  'origin',
  'referer',
  'connection',
  'content-length',
  'transfer-encoding',
]);

/** The largest request body, in bytes. */
export const FETCH_BODY_MAX_BYTES = 10 * 1024 * 1024;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Checks a request's shape; throws `plugin.bad-request` with the reason. */
export function checkFetchRequest(value: unknown): PluginFetchRequest {
  const bad = (message: string) => new HostCallError('plugin.bad-request', message);
  if (!isRecord(value) || typeof value.url !== 'string') throw bad('A request needs a url.');
  const method = value.method ?? 'GET';
  if (typeof method !== 'string' || !FETCH_METHODS.has(method)) {
    throw bad(`The method must be one of ${[...FETCH_METHODS].join(', ')}.`);
  }
  const headers: Record<string, string> = {};
  if (value.headers !== undefined) {
    if (!isRecord(value.headers)) throw bad('headers must be an object of strings.');
    for (const [name, text] of Object.entries(value.headers)) {
      if (typeof text !== 'string' || !/^[A-Za-z0-9!#$%&'*+.^_`|~-]+$/.test(name)) {
        throw bad(`The header ${JSON.stringify(name)} is not a header name with a text value.`);
      }
      if (FORBIDDEN_HEADERS.has(name.toLowerCase())) {
        throw bad(`A plugin may not set the header ${name}.`);
      }
      headers[name] = text;
    }
  }
  const body = value.body;
  if (body !== undefined && typeof body !== 'string' && !(body instanceof Uint8Array)) {
    throw bad('The body must be text or bytes.');
  }
  const size = typeof body === 'string' ? body.length : (body?.byteLength ?? 0);
  if (size > FETCH_BODY_MAX_BYTES) {
    throw new HostCallError('plugin.too-large', 'The request body is over 10 MB.');
  }
  return {
    url: value.url,
    method: method as NonNullable<PluginFetchRequest['method']>,
    headers,
    ...(body === undefined ? {} : { body }),
  };
}

/** The answers of `network.fetch`, with a rate limit per plugin (60 a minute). */
export function createFetchService(broker: PluginBroker | undefined, now: () => number = Date.now) {
  const recent = new Map<string, number[]>();
  return {
    async fetch(pluginId: string, args: unknown[]): Promise<PluginFetchResponse> {
      const request = checkFetchRequest(args[0]);
      const minuteAgo = now() - 60_000;
      const times = (recent.get(pluginId) ?? []).filter((time) => time > minuteAgo);
      if (times.length >= APP_PLUGIN_LIMITS.fetchPerMinute) {
        throw new HostCallError(
          'plugin.too-large',
          `A plugin may send at most ${APP_PLUGIN_LIMITS.fetchPerMinute} requests a minute.`,
        );
      }
      times.push(now());
      recent.set(pluginId, times);
      if (broker === undefined) {
        throw new HostCallError(
          'plugin.unavailable',
          'Plugins cannot reach the internet in this version of MCSuperMods yet.',
        );
      }
      const response = await broker.fetch(pluginId, request);
      if (
        !isRecord(response) ||
        typeof response.status !== 'number' ||
        !(response.body instanceof Uint8Array) ||
        response.body.byteLength > APP_PLUGIN_LIMITS.fetchResponseBytes
      ) {
        throw new HostCallError('plugin.unavailable', 'The answer could not be read.');
      }
      return response;
    },
  };
}
