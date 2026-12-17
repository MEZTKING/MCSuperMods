/**
 * Working together's settings, the relay's password and the link's ICE configuration (ADR 0162
 * D2, D-f, D-h, E10, E11; B1475): the settings in their own file, the password kept with
 * `safeStorage` and seen by the window only as saved or not, never in a settings file or a log
 * line, handed out only in a link's configuration; the e2e seam with no ICE servers; no test or
 * spec configuration with a real ICE server; the permission handler still refusing Chromium's
 * `media` check. No STUN server or relay is contacted: nothing here opens a connection.
 */
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { SafeStorageLike } from '../src/main/ai/ai-key-store';
import { readE2eTogether, readE2eTogetherAutosaveMs } from '../src/main/e2e-hooks';
import { appOrigins, permissionAllowed } from '../src/main/permissions';
import {
  TOGETHER_RELAY_PASSWORD_FILE,
  TOGETHER_SETTINGS_FILE,
  TOGETHER_STUN_DEFAULT,
} from '../src/main/platform/together-facts';
import { createRelayPasswordStore } from '../src/main/together/password';
import { createTogetherService, type TogetherService } from '../src/main/together/service';
import { parseRelayAddress, togetherLinkConfig } from '../src/main/together/settings';
import { TOGETHER_SENTENCES } from '../src/shared/together';

/** A made-up password, never a real one. */
const PASSWORD = 'made-up-relay-password-7Q2x';
/** A relay host under `.invalid`, which never resolves (RFC 2606). */
const RELAY_HOST = 'relay.example.invalid';

let temp: string;
let logs: string[];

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

function service(
  options: {
    e2e?: boolean;
    available?: boolean;
    userName?: () => string;
    e2eAutosaveMs?: number;
  } = {},
): TogetherService {
  return createTogetherService({
    msmHome: temp,
    password: {
      kind: 'file',
      msmHome: temp,
      safeStorage: fakeSafeStorage(options.available ?? true),
      log: (line) => logs.push(line),
    },
    ...(options.e2e === undefined ? {} : { e2e: options.e2e }),
    // The computer's user name: none here unless a test gives one (B1497).
    userName: options.userName ?? (() => ''),
    ...(options.e2eAutosaveMs === undefined ? {} : { e2eAutosaveMs: options.e2eAutosaveMs }),
    project: {
      currentRoot: async () => null,
      openGuestRoot: async () => ({ ok: true }),
      isGuestRoot: () => false,
      closeRoot: async () => undefined,
    },
    pickDirectory: async () => null,
    log: (line) => logs.push(line),
  });
}

beforeEach(async () => {
  temp = await mkdtemp(join(tmpdir(), 'msm-together-settings-'));
  logs = [];
});

afterEach(async () => {
  expect(logs.join('\n')).not.toContain(PASSWORD);
  await rm(temp, { recursive: true, force: true });
});

describe('Settings > Working together (ADR 0162 D2, E10)', () => {
  it('starts with no name, the default STUN and no relay, and keeps changes in its own file', async () => {
    const together = service();
    expect(await together.settings()).toEqual({
      name: '',
      stun: 'default',
      stunDefault: TOGETHER_STUN_DEFAULT,
      relay: null,
      relayPassword: { set: false, encryptionAvailable: true },
    });
    const changed = await together.setSettings({
      name: '  Ann  ',
      stun: 'none',
      relay: { address: ` ${RELAY_HOST} `, username: 'ann', only: false },
    });
    expect(changed).toMatchObject({
      ok: true,
      settings: {
        name: 'Ann',
        stun: 'none',
        relay: { address: RELAY_HOST, username: 'ann', only: false },
      },
    });
    expect(await readFile(join(temp, TOGETHER_SETTINGS_FILE), 'utf8')).toBe(
      `{\n  "name": "Ann",\n  "relay": {\n    "address": "${RELAY_HOST}",\n    "only": false,\n    "username": "ann"\n  },\n  "stun": "none"\n}\n`,
    );
    expect(await readdir(temp)).toEqual([TOGETHER_SETTINGS_FILE]);
    // A field left out keeps its value; `relay: null` removes the relay.
    expect(await together.setSettings({ stun: 'default', relay: null })).toMatchObject({
      settings: { name: 'Ann', stun: 'default', relay: null },
    });
  });

  it('answers the computer’s user name when no name is saved, and saves none (B1497)', async () => {
    // ADR 0163 D8, ADR 0162 F13: vetoable default 4.
    const together = service({ userName: () => '  rakib  ' });
    expect((await together.settings()).name).toBe('rakib');
    // A change of something else answers the default again and writes no name.
    expect(await together.setSettings({ stun: 'none' })).toMatchObject({
      settings: { name: 'rakib', stun: 'none' },
    });
    expect(JSON.parse(await readFile(join(temp, TOGETHER_SETTINGS_FILE), 'utf8'))).toEqual({
      stun: 'none',
    });
    // A user name that cannot be shown, or cannot be read, leaves the field empty.
    expect((await service({ userName: () => 'x'.repeat(200) }).settings()).name).toBe('');
    const unreadable = service({
      userName: () => {
        throw new Error('no such user');
      },
    });
    expect((await unreadable.settings()).name).toBe('');
    // A saved name wins, and it is editable.
    expect(await together.setSettings({ name: 'Ann' })).toMatchObject({
      settings: { name: 'Ann' },
    });
    expect((await together.settings()).name).toBe('Ann');
    // The main answer that leaves this computer (each link's configuration) never holds it.
    const linked = service({ e2e: true, userName: () => 'rakib' });
    const { sessionId } = await linked.begin({ role: 'host' });
    expect(JSON.stringify(await linked.link({ sessionId }))).not.toContain('rakib');
    await linked.end({ sessionId });
  });

  it('answers the e2e autosave only with the e2e seam (B1497)', async () => {
    expect((await service({ e2eAutosaveMs: 3_000 }).settings()).autosaveMs).toBeUndefined();
    expect((await service({ e2e: true }).settings()).autosaveMs).toBeUndefined();
    expect((await service({ e2e: true, e2eAutosaveMs: 3_000 }).settings()).autosaveMs).toBe(3_000);
  });

  it('refuses a relay without a user name or with an address that is not one, in words', async () => {
    const together = service();
    for (const relay of [
      { address: RELAY_HOST, username: '  ', only: false },
      { address: `${RELAY_HOST}/x`, username: 'ann', only: false },
      { address: `${RELAY_HOST}:99999`, username: 'ann', only: true },
      { address: '', username: 'ann', only: false },
    ]) {
      expect(await together.setSettings({ relay })).toEqual({
        ok: false,
        code: 'relay',
        message: 'A relay needs a user name and a password.',
      });
    }
    expect((await together.settings()).relay).toBeNull();
    expect(parseRelayAddress(`${RELAY_HOST}:3478`)).toEqual({ host: RELAY_HOST, port: 3478 });
    expect(parseRelayAddress('[::1]:5349')).toEqual({ host: '[::1]', port: 5349 });
    expect(parseRelayAddress('a b')).toBeNull();
  });

  it('reads a damaged settings file as the defaults', async () => {
    await writeFile(join(temp, TOGETHER_SETTINGS_FILE), '{ not json');
    expect(await service().settings()).toMatchObject({ name: '', stun: 'default', relay: null });
    await writeFile(
      join(temp, TOGETHER_SETTINGS_FILE),
      JSON.stringify({ name: 'x'.repeat(200), stun: 'loud', relay: { address: 7 } }),
    );
    expect(await service().settings()).toMatchObject({ name: '', stun: 'default', relay: null });
  });
});

describe('the relay password (ADR 0162 D2, E10)', () => {
  it('is kept encrypted in its own file, shown only as saved, never in a settings file, and cleared', async () => {
    const together = service();
    await together.setSettings({
      relay: { address: RELAY_HOST, username: 'ann', only: false },
    });
    const saved = await together.setRelayPassword({ password: `  ${PASSWORD}\n` });
    expect(saved).toMatchObject({
      ok: true,
      settings: { relayPassword: { set: true, encryptionAvailable: true } },
    });
    expect(JSON.stringify(saved)).not.toContain(PASSWORD);
    expect(JSON.stringify(await together.settings())).not.toContain(PASSWORD);
    expect((await readdir(temp)).sort()).toEqual(
      [TOGETHER_RELAY_PASSWORD_FILE, TOGETHER_SETTINGS_FILE].sort(),
    );
    const onDisk = await readFile(join(temp, TOGETHER_RELAY_PASSWORD_FILE), 'utf8');
    expect(onDisk).not.toContain(PASSWORD);
    expect(await readFile(join(temp, TOGETHER_SETTINGS_FILE), 'utf8')).not.toContain(PASSWORD);

    // The password leaves main only inside a link's configuration.
    const { sessionId } = await together.begin({ role: 'host' });
    const link = await together.link({ sessionId });
    expect(link).toEqual({
      ok: true,
      config: {
        iceServers: [
          { urls: [TOGETHER_STUN_DEFAULT] },
          {
            urls: [
              `turn:${RELAY_HOST}:3478?transport=udp`,
              `turns:${RELAY_HOST}:5349?transport=tcp`,
            ],
            username: 'ann',
            credential: PASSWORD,
          },
        ],
        iceTransportPolicy: 'all',
      },
    });

    expect(await together.clearRelayPassword()).toMatchObject({
      relayPassword: { set: false },
    });
    expect(await readdir(temp)).toEqual([TOGETHER_SETTINGS_FILE]);
    // Without its password the relay is left out of a link.
    expect(await together.link({ sessionId })).toEqual({
      ok: true,
      config: { iceServers: [{ urls: [TOGETHER_STUN_DEFAULT] }], iceTransportPolicy: 'all' },
    });
  });

  it('never reaches a log line, also when its file cannot be decrypted or encryption is missing', async () => {
    const store = createRelayPasswordStore({
      msmHome: temp,
      safeStorage: fakeSafeStorage(),
      log: (line) => logs.push(line),
    });
    await store.set(PASSWORD);
    expect(await store.read()).toBe(PASSWORD);
    await writeFile(join(temp, TOGETHER_RELAY_PASSWORD_FILE), `damaged ${PASSWORD}`);
    expect(await store.read()).toBeNull();
    expect(logs.length).toBeGreaterThan(0);

    const missing = service({ available: false });
    expect(await missing.setRelayPassword({ password: PASSWORD })).toEqual({
      ok: false,
      code: 'failed',
      message: TOGETHER_SENTENCES.failed,
    });
    expect((await missing.settings()).relayPassword).toEqual({
      set: false,
      encryptionAvailable: false,
    });
  });

  it('with Only through my relay: the relay alone, or the relay sentence when it is not whole', async () => {
    const together = service();
    await together.setSettings({
      relay: { address: `${RELAY_HOST}:3479`, username: 'ann', only: true },
    });
    const { sessionId } = await together.begin({ role: 'guest' });
    expect(await together.link({ sessionId })).toEqual({
      ok: false,
      code: 'relay',
      message: TOGETHER_SENTENCES.relay,
    });
    await together.setRelayPassword({ password: PASSWORD });
    expect(await together.link({ sessionId })).toEqual({
      ok: true,
      config: {
        iceServers: [
          {
            urls: [
              `turn:${RELAY_HOST}:3479?transport=udp`,
              `turn:${RELAY_HOST}:3479?transport=tcp`,
            ],
            username: 'ann',
            credential: PASSWORD,
          },
        ],
        iceTransportPolicy: 'relay',
      },
    });
    // An unknown session is refused.
    expect(await together.link({ sessionId: '0'.repeat(32) })).toMatchObject({
      code: 'no-session',
    });
  });
});

describe('nothing online (ADR 0162 D-h, E11)', () => {
  it('reads the seam only in e2e mode', () => {
    expect(readE2eTogether({ MSM_E2E_TOGETHER: '1' })).toBe(false);
    expect(readE2eTogether({ MSM_E2E_PROJECT_DIR: '/tmp/p' })).toBe(false);
    expect(readE2eTogether({ MSM_E2E_PROJECT_DIR: '/tmp/p', MSM_E2E_TOGETHER: '0' })).toBe(false);
    expect(readE2eTogether({ MSM_E2E_PROJECT_DIR: '/tmp/p', MSM_E2E_TOGETHER: '1' })).toBe(true);
    // B1497: the autosave seam only with the together seam, and only a whole time it can use.
    const on = { MSM_E2E_PROJECT_DIR: '/tmp/p', MSM_E2E_TOGETHER: '1' };
    expect(readE2eTogetherAutosaveMs({ ...on, MSM_E2E_TOGETHER_AUTOSAVE_MS: '3000' })).toBe(3_000);
    expect(readE2eTogetherAutosaveMs(on)).toBeUndefined();
    for (const bad of ['999', '60001', '3e3', '-3000', '', '3000.5']) {
      expect(readE2eTogetherAutosaveMs({ ...on, MSM_E2E_TOGETHER_AUTOSAVE_MS: bad }), bad).toBe(
        undefined,
      );
    }
    expect(
      readE2eTogetherAutosaveMs({
        MSM_E2E_PROJECT_DIR: '/tmp/p',
        MSM_E2E_TOGETHER_AUTOSAVE_MS: '3000',
      }),
    ).toBeUndefined();
  });

  it('links with no ICE servers at all under the seam, whatever the settings say', async () => {
    const together = service({ e2e: true });
    await together.setSettings({
      stun: 'default',
      relay: { address: RELAY_HOST, username: 'ann', only: true },
    });
    await together.setRelayPassword({ password: PASSWORD });
    const { sessionId } = await together.begin({ role: 'host' });
    expect(await together.link({ sessionId })).toEqual({
      ok: true,
      config: { iceServers: [], iceTransportPolicy: 'all' },
    });
    expect(
      togetherLinkConfig({ name: '', stun: 'default', relay: null }, null, { e2e: true }),
    ).toEqual({ iceServers: [], iceTransportPolicy: 'all' });
  });

  it('has no test or spec configuration with a real ICE server, nor the default STUN address', async () => {
    const appDir = join(__dirname, '..');
    const files: string[] = [];
    const walk = async (dir: string): Promise<void> => {
      for (const entry of await readdir(dir, { withFileTypes: true })) {
        if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
        const path = join(dir, entry.name);
        if (entry.isDirectory()) await walk(path);
        else if (/\.(?:ts|tsx|js|mjs|json)$/.test(entry.name)) files.push(path);
      }
    };
    await walk(join(appDir, 'test'));
    await walk(join(appDir, 'e2e'));
    const offenders: string[] = [];
    // An ICE server address whose host is not under `.invalid` (which never resolves) nor in
    // IPv6's documentation range 2001:db8::/32 (RFC 3849, never routed).
    const iceUrl = /\b(?:stun|stuns|turn|turns):(?:\/\/)?([A-Za-z0-9.[\]:-]+)/g;
    for (const file of files) {
      const text = await readFile(file, 'utf8');
      for (const match of text.matchAll(iceUrl)) {
        const host = (match[1] as string).replace(/:\d+$/, '');
        const documentation = /^\[2001:db8:/i.test(host);
        if (!host.endsWith('.invalid') && !host.startsWith('$') && !documentation) {
          offenders.push(`${relative(appDir, file)}: ${match[0]}`);
        }
      }
      if (text.includes(TOGETHER_STUN_DEFAULT.replace(/^stun:/, ''))) {
        offenders.push(`${relative(appDir, file)}: the default STUN address`);
      }
    }
    expect(offenders).toEqual([]);
    // The default is one STUN address, used only when a link starts with the default chosen.
    const [scheme, host, port] = TOGETHER_STUN_DEFAULT.split(':');
    expect([scheme, /^[a-z0-9.-]+$/.test(host ?? ''), Number(port) > 0]).toEqual([
      'stun',
      true,
      true,
    ]);
  });

  it('leaves the permission handler refusing Chromium’s media check (TQ12)', () => {
    const origins = appOrigins(undefined);
    expect(permissionAllowed('media', 'msm-app://app/index.html', origins)).toBe(false);
    expect(
      permissionAllowed('clipboard-sanitized-write', 'msm-app://app/index.html', origins),
    ).toBe(true);
  });
});
