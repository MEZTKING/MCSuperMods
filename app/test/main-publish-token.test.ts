/**
 * Publish to Modrinth's token store (ADR 0152 D2, B1263): the AI key store's file and
 * encryption under its own name, the status the window sees, the owner kept in memory, the
 * encryption-unavailable path through the service, and no log line with the token in it.
 */
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createModrinthStub } from '../../packages/interop/test/helpers/modrinth-stub';
import type { SafeStorageLike } from '../src/main/ai/ai-key-store';
import { createPublishService } from '../src/main/platform/publish';
import { createModrinthTokenStore, MODRINTH_TOKEN_FILE } from '../src/main/publish/token-store';

/** A made-up token, never `mrp_`-like. */
const TOKEN = 'made-up-modrinth-token-0000-wxyz';

let temp: string;
let logs: string[];

beforeEach(async () => {
  temp = await mkdtemp(join(tmpdir(), 'msm-publish-token-'));
  logs = [];
});

afterEach(async () => {
  expect(logs.join('\n')).not.toContain(TOKEN);
  await rm(temp, { recursive: true, force: true });
});

/** A reversible fake: a marker plus the reversed text. */
function fakeSafeStorage(available = true): SafeStorageLike {
  return {
    isAsyncEncryptionAvailable: async () => available,
    encryptStringAsync: async (text: string) =>
      Buffer.from(`enc:${[...text].reverse().join('')}`, 'utf8'),
    decryptStringAsync: async (bytes: Buffer) => {
      const text = bytes.toString('utf8');
      if (!text.startsWith('enc:')) throw new Error('Error while decrypting the ciphertext');
      return { result: [...text.slice(4)].reverse().join(''), shouldReEncrypt: false };
    },
  };
}

describe('Modrinth token store', () => {
  it('saves the token encrypted in its own file and shows only its tail', async () => {
    const store = createModrinthTokenStore({
      msmHome: temp,
      safeStorage: fakeSafeStorage(),
      log: (line) => logs.push(line),
    });
    expect(await store.status()).toEqual({
      set: false,
      tail: null,
      encryptionAvailable: true,
      username: null,
    });
    await store.set(`  ${TOKEN}\n`);
    expect(await readdir(temp)).toEqual([MODRINTH_TOKEN_FILE]);
    const onDisk = await readFile(join(temp, MODRINTH_TOKEN_FILE), 'utf8');
    expect(onDisk).not.toContain(TOKEN);
    expect(await store.read()).toBe(TOKEN);
    expect(await store.status()).toEqual({
      set: true,
      tail: 'wxyz',
      encryptionAvailable: true,
      username: null,
    });
    await store.clear();
    expect(await readdir(temp)).toEqual([]);
  });

  it('keeps the checked user name in memory and forgets it when the token changes', async () => {
    const store = createModrinthTokenStore({ msmHome: temp, safeStorage: fakeSafeStorage() });
    await store.set(TOKEN);
    store.rememberOwner({ userId: 'USER0001', username: 'msm_tester' });
    expect((await store.status()).username).toBe('msm_tester');
    await store.set(`${TOKEN}-2`);
    expect((await store.status()).username).toBeNull();
    store.rememberOwner({ userId: 'USER0001', username: 'msm_tester' });
    await store.clear();
    expect(store.owner()).toBeNull();
  });

  it('reads an unreadable file as no token, with a log line that does not hold it', async () => {
    await writeFile(join(temp, MODRINTH_TOKEN_FILE), `garbage ${TOKEN}`);
    const store = createModrinthTokenStore({
      msmHome: temp,
      safeStorage: fakeSafeStorage(),
      log: (line) => logs.push(line),
    });
    expect(await store.read()).toBeNull();
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatch(/^MSM Modrinth publishing: /);
  });

  it('answers in words when encryption is not available, and writes nothing', async () => {
    const store = createModrinthTokenStore({
      msmHome: temp,
      safeStorage: fakeSafeStorage(false),
      log: (line) => logs.push(line),
    });
    const stub = createModrinthStub();
    const service = createPublishService({
      token: { kind: 'store', store: store },
      fetch: stub.fetch,
      log: (line) => logs.push(line),
    });
    const answer = await service.setToken({ token: TOKEN });
    expect(answer).toEqual({
      ok: false,
      code: 'encryption-unavailable',
      message: 'Encrypted storage is not available on this system, so the token cannot be saved.',
      retryAfterSeconds: null,
      missingScope: null,
    });
    expect(await readdir(temp)).toEqual([]);
    expect((await service.tokenStatus()).encryptionAvailable).toBe(false);
    expect(stub.requests).toHaveLength(0);
  });

  it('treats Linux’s fixed-password backend as no encryption', async () => {
    const store = createModrinthTokenStore({
      msmHome: temp,
      safeStorage: { ...fakeSafeStorage(), getSelectedStorageBackend: () => 'basic_text' },
      platform: 'linux',
    });
    await expect(store.set(TOKEN)).rejects.toThrow(/not available/);
    expect(await readdir(temp)).toEqual([]);
  });
});
