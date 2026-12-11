/**
 * A local Modrinth stub for Publish to Modrinth's e2e (ADR 0152 D11; B1268): B1261's in-memory
 * stub of the routes a publish uses (`packages/interop/test/helpers/modrinth-stub.ts`, the
 * answers in Modrinth's documented shapes with made-up ids and names) served over HTTP on
 * `127.0.0.1`, so the app reaches it through `MSM_E2E_MODRINTH` exactly as it would reach
 * Modrinth. Every request is recorded (its method, path, query, the `data` part of a multipart
 * body, each file part's name and SHA-512 and the body's length) and written to a JSON file after
 * each one, which the spec reads. Nothing here reaches the network.
 *
 * Modrinth's game version list is the one thing answered here rather than by B1261's stub: it
 * names the versions the spec gives (the targets' own), so the check step finds the mod's.
 */

import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  createModrinthStub,
  type ModrinthStub,
  type StubOptions,
} from '../../../packages/interop/test/helpers/modrinth-stub';

/** One request the stub received, as the spec compares it with the dry run. */
export interface RecordedRequest {
  method: string;
  /** The path below the stub's `/v2` base, such as `/project`. */
  path: string;
  /** The query, in the order sent. */
  query: [string, string][];
  /** Whether the request carried an `Authorization` header (its value is never recorded). */
  authorised: boolean;
  /** The multipart `data` part, parsed, or `null`. */
  data: unknown;
  /** Each file part's name, file name and SHA-512, in the order sent. */
  files: { part: string; fileName: string | null; sha512: string }[];
  /** A body that is not multipart (a gallery picture): its SHA-512, else `null`. */
  bodySha512: string | null;
  /** The body's length in bytes. */
  bodyLength: number;
  /** The status the stub answered. */
  status: number;
}

/** The running stub server. */
export interface ModrinthStubServer {
  /** `http://127.0.0.1:<port>/v2`, for `MSM_E2E_MODRINTH`. */
  readonly base: string;
  /** B1261's stub: its switches (`options`) can be changed while the server runs. */
  readonly stub: ModrinthStub;
  /** Every request so far, read back from the file the server writes. */
  recorded(): RecordedRequest[];
  close(): Promise<void>;
}

/** What {@link startModrinthStubServer} needs. */
export interface ModrinthStubServerOptions extends Omit<StubOptions, 'base'> {
  /** The JSON file every request is recorded in. */
  recordFile: string;
  /** Modrinth's game versions as `GET /v2/tag/game_version` answers them, newest first. */
  gameVersions: readonly string[];
}

const sha512 = (bytes: Uint8Array): string => createHash('sha512').update(bytes).digest('hex');

async function bodyOf(request: IncomingMessage): Promise<Uint8Array> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return new Uint8Array(Buffer.concat(chunks));
}

/** Starts the stub on a free port of `127.0.0.1`. */
export async function startModrinthStubServer(
  options: ModrinthStubServerOptions,
): Promise<ModrinthStubServer> {
  const { recordFile, gameVersions, ...stubOptions } = options;
  const recorded: RecordedRequest[] = [];
  writeFileSync(recordFile, '[]\n');
  let base = '';
  let stub: ModrinthStub | undefined;

  const server: Server = createServer((request, response) => {
    void (async () => {
      const body = await bodyOf(request);
      const url = new URL(request.url ?? '/', 'http://127.0.0.1');
      const method = request.method ?? 'GET';
      const path = url.pathname.replace(/^\/v2/, '');
      const headers: Record<string, string> = {};
      for (const [name, value] of Object.entries(request.headers)) {
        if (typeof value === 'string') headers[name] = value;
      }
      let status: number;
      let answerHeaders: Record<string, string> = {};
      let answerBody: Uint8Array;
      if (method === 'GET' && path === '/tag/game_version') {
        status = 200;
        answerHeaders = { 'content-type': 'application/json' };
        answerBody = new TextEncoder().encode(
          JSON.stringify(
            gameVersions.map((version, index) => ({
              version,
              version_type: 'release',
              date: `2026-12-${String(10 - index).padStart(2, '0')}T00:00:00Z`,
              major: true,
            })),
          ),
        );
      } else {
        const answer = await (stub as ModrinthStub).fetch(`${base}${path}${url.search}`, {
          method,
          headers,
          ...(body.byteLength > 0 ? { body } : {}),
        } as Parameters<ModrinthStub['fetch']>[1]);
        status = answer.status;
        for (const name of ['content-type', 'x-ratelimit-limit', 'x-ratelimit-reset']) {
          const value = answer.headers.get(name);
          if (value !== null) answerHeaders[name] = value;
        }
        answerBody = new Uint8Array(await answer.arrayBuffer());
      }
      const received = stub?.requests.at(-1);
      const multipart = (headers['content-type'] ?? '').startsWith('multipart/form-data');
      const parts = multipart && received !== undefined ? received.parts : [];
      const data = parts.find((part) => part.name === 'data');
      recorded.push({
        method,
        path,
        query: [...url.searchParams.entries()],
        authorised: headers.authorization !== undefined,
        data: data === undefined ? null : JSON.parse(new TextDecoder().decode(data.bytes)),
        files: parts
          .filter((part) => part.name !== 'data')
          .map((part) => ({
            part: part.name,
            fileName: part.fileName,
            sha512: sha512(part.bytes),
          })),
        bodySha512: !multipart && body.byteLength > 0 ? sha512(body) : null,
        bodyLength: body.byteLength,
        status,
      });
      writeFileSync(recordFile, `${JSON.stringify(recorded, null, 2)}\n`);
      response.writeHead(status, answerHeaders);
      response.end(Buffer.from(answerBody));
    })().catch((problem: unknown) => {
      response.writeHead(500, { 'content-type': 'text/plain' });
      response.end(String(problem));
    });
  });
  await new Promise<void>((settle) => server.listen(0, '127.0.0.1', settle));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v2`;
  stub = createModrinthStub({ ...stubOptions, base });
  const made = stub;
  return {
    base,
    stub: made,
    recorded: () => JSON.parse(readFileSync(recordFile, 'utf8')) as RecordedRequest[],
    close: () => new Promise((settle) => server.close(() => settle())),
  };
}
