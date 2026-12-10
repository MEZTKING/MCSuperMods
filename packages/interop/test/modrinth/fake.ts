/**
 * A made-up Modrinth for the tests: answers written by hand in the shapes Modrinth's API gives
 * (ADR 0151 P5), with MSM's own made-up names. Nothing here reaches the network.
 */

import type { ModrinthAnswer, ModrinthApi } from '../../src/index';

/** One answer: JSON (any value) with a status and headers, or bytes as they are. */
export interface FakeAnswer {
  status?: number;
  headers?: Record<string, string>;
  json?: unknown;
  bytes?: Uint8Array;
}

/** A {@link ModrinthApi} whose answers are looked up by the start of the address asked. */
export function fakeModrinth(
  routes: Record<string, FakeAnswer | (() => never)>,
  base?: string,
): { api: ModrinthApi; asked: string[] } {
  const asked: string[] = [];
  const api: ModrinthApi = {
    ...(base === undefined ? {} : { base }),
    get: async (url) => {
      asked.push(url);
      const key = Object.keys(routes)
        .filter((prefix) => url.startsWith(prefix))
        .sort((a, b) => b.length - a.length)[0];
      const route = key === undefined ? { status: 404, json: { error: 'not_found' } } : routes[key];
      if (typeof route === 'function') route();
      const answer = route as FakeAnswer;
      const headers = new Map(
        Object.entries(answer.headers ?? {}).map(([name, value]) => [name.toLowerCase(), value]),
      );
      const result: ModrinthAnswer = {
        status: answer.status ?? 200,
        header: (name) => headers.get(name.toLowerCase()) ?? null,
        body: answer.bytes ?? new TextEncoder().encode(JSON.stringify(answer.json ?? null)),
      };
      return result;
    },
  };
  return { api, asked };
}

/** The API's own base, as the calls build their addresses. */
export const API = 'https://api.modrinth.com/v2';

/** A Minecraft version made up for the tests (real ones live only in the targets). */
export const GAME = 'msm-test-1';

/** Lower-case hex of `count` copies of `digit`. */
export function hex(digit: string, count: number): string {
  return digit.repeat(count);
}
