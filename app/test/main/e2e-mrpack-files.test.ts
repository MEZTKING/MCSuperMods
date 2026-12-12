/**
 * The e2e seam for a modpack's files from other hosts (ADR 0151 F22, B1352): `MSM_E2E_MRPACK_FILES`
 * is off in a normal start, takes only an address on this machine, and sends **Download them**'s
 * requests to the local stub while the allowed hosts are still checked on each file's own address.
 * The files are MSM's own made-up bytes, served by a stub started here.
 */

import { createHash } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { e2eMrpackFileUrl, readE2eMrpackFiles } from '../../src/main/e2e-hooks';
import { createModpackService } from '../../src/main/platform/modpacks';
import { writeFileAtomic } from '../../src/main/platform/node-platform';

const GOOD = new TextEncoder().encode('MSM made-up helper file\n');
const SERVED_WRONG = new TextEncoder().encode('MSM made-up bytes that are not the named file\n');
const NAMED_WRONG = new TextEncoder().encode('MSM made-up bytes the modpack names\n');

function sha512(bytes: Uint8Array): string {
  return createHash('sha512').update(bytes).digest('hex');
}

let temp: string;
let server: Server | undefined;

beforeEach(async () => {
  temp = await mkdtemp(join(tmpdir(), 'msm-e2e-mrpack-files-'));
});

afterEach(async () => {
  const open = server;
  server = undefined;
  if (open !== undefined) await new Promise<void>((settle) => open.close(() => settle()));
  await rm(temp, { recursive: true, force: true });
});

/** A local stub serving `files` by `/<host><path>` under `/files`; returns its base and requests. */
async function startStub(
  files: Record<string, Uint8Array>,
): Promise<{ base: string; requests: string[] }> {
  const requests: string[] = [];
  server = createServer((request, response) => {
    const path = request.url ?? '/';
    requests.push(path);
    const bytes = path.startsWith('/files/') ? files[path.slice('/files/'.length)] : undefined;
    if (bytes === undefined) {
      response.writeHead(404);
      response.end();
      return;
    }
    response.writeHead(200, { 'Content-Length': String(bytes.byteLength) });
    response.end(Buffer.from(bytes));
  });
  const listening = server;
  await new Promise<void>((settle) => listening.listen(0, '127.0.0.1', settle));
  return {
    base: `http://127.0.0.1:${(listening.address() as AddressInfo).port}/files`,
    requests,
  };
}

describe('MSM_E2E_MRPACK_FILES', () => {
  it('is off in a normal start and takes only an address on this machine', () => {
    const e2e = { MSM_E2E_PROJECT_DIR: temp };
    expect(readE2eMrpackFiles({ MSM_E2E_MRPACK_FILES: 'http://127.0.0.1:4321/files' })).toBeNull();
    expect(readE2eMrpackFiles({})).toBeNull();
    expect(readE2eMrpackFiles(e2e)).toBeNull();
    expect(
      readE2eMrpackFiles({ ...e2e, MSM_E2E_MRPACK_FILES: 'http://127.0.0.1:4321/files/' }),
    ).toBe('http://127.0.0.1:4321/files');
    expect(
      readE2eMrpackFiles({ ...e2e, MSM_E2E_MRPACK_FILES: 'http://localhost:4321/files' }),
    ).toBe('http://localhost:4321/files');
    expect(() =>
      readE2eMrpackFiles({ ...e2e, MSM_E2E_MRPACK_FILES: 'https://github.com/files' }),
    ).toThrow('MSM_E2E_MRPACK_FILES must be an address on this machine.');
    expect(() =>
      readE2eMrpackFiles({ ...e2e, MSM_E2E_MRPACK_FILES: 'file:///127.0.0.1/files' }),
    ).toThrow('MSM_E2E_MRPACK_FILES must be an address on this machine.');
    expect(() => readE2eMrpackFiles({ ...e2e, MSM_E2E_MRPACK_FILES: 'not an address' })).toThrow(
      'MSM_E2E_MRPACK_FILES must be an address.',
    );
  });

  it('names the allowed host and path under the stub', () => {
    expect(
      e2eMrpackFileUrl(
        'http://127.0.0.1:4321/files',
        'https://github.com/msm-made-up/helper/releases/download/1/msm-helper.jar?x=1',
      ),
    ).toBe(
      'http://127.0.0.1:4321/files/github.com/msm-made-up/helper/releases/download/1/msm-helper.jar?x=1',
    );
  });

  it('downloads over the stub, checked by SHA-512, and asks nothing for a host not allowed', async () => {
    const stub = await startStub({
      'github.com/msm-made-up/helper/1/msm-helper.jar': GOOD,
      'raw.githubusercontent.com/msm-made-up/helper/main/msm-broken.jar': SERVED_WRONG,
    });
    const cacheDir = join(temp, 'downloads');
    const service = createModpackService({
      settings: {
        modpackRoots: async () => [],
        addModpackRoot: async () => [],
        removeModpackRoot: async () => [],
      },
      pickDirectory: async () => null,
      writeFileAtomic,
      caseInsensitive: false,
      cacheDir,
      filesStubBase: stub.base,
    });
    const results = await service.downloadFiles([
      {
        name: 'msm-helper.jar',
        urls: ['https://github.com/msm-made-up/helper/1/msm-helper.jar'],
        sha512: sha512(GOOD),
        size: GOOD.byteLength,
      },
      {
        name: 'msm-broken.jar',
        urls: ['https://raw.githubusercontent.com/msm-made-up/helper/main/msm-broken.jar'],
        sha512: sha512(NAMED_WRONG),
        size: SERVED_WRONG.byteLength,
      },
      {
        name: 'elsewhere.jar',
        urls: ['https://msm-made-up.invalid/elsewhere.jar'],
        sha512: 'c'.repeat(128),
        size: 1,
      },
    ]);
    expect(results).toEqual([
      { sha512: sha512(GOOD), ok: true },
      {
        sha512: sha512(NAMED_WRONG),
        ok: false,
        message:
          'The download of msm-broken.jar is not the file the modpack names, so MCSuperMods leaves it out.',
      },
      {
        sha512: 'c'.repeat(128),
        ok: false,
        message:
          'elsewhere.jar is not on a site modpacks may download from, so MCSuperMods leaves it out.',
      },
    ]);
    expect(stub.requests).toEqual([
      '/files/github.com/msm-made-up/helper/1/msm-helper.jar',
      '/files/raw.githubusercontent.com/msm-made-up/helper/main/msm-broken.jar',
    ]);
    const folder = join(cacheDir, 'modpack-files');
    expect(await readdir(folder)).toEqual([sha512(GOOD)]);
    expect(sha512(new Uint8Array(await readFile(join(folder, sha512(GOOD)))))).toBe(sha512(GOOD));
  });
});
