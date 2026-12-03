/**
 * The network broker (ADR 0137 D6, B843) against a local HTTPS server. Only loopback is used:
 * the test's own resolver lets `plugin.test` and `other.test` reach the server on 127.0.0.1 as if
 * it were a public address; every other loopback, private or link-local answer is refused as in
 * the app. The certificate in `fixtures/plugin-broker/` is a test-only self-signed one for those
 * names.
 */

import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:https';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  BROKER_USER_AGENT,
  createPluginBroker,
  isNonPublicAddress,
  type PluginBrokerDeps,
} from '../src/main/platform/plugin-broker';

const key = readFileSync(new URL('./fixtures/plugin-broker/key.pem', import.meta.url));
const cert = readFileSync(new URL('./fixtures/plugin-broker/cert.pem', import.meta.url));

const NAMES: Record<string, { address: string; family: number }[]> = {
  'plugin.test': [{ address: '127.0.0.1', family: 4 }],
  'other.test': [{ address: '127.0.0.1', family: 4 }],
  'private.test': [{ address: '127.0.0.1', family: 4 }],
  'ten.test': [{ address: '10.1.2.3', family: 4 }],
  'link.test': [{ address: '169.254.169.254', family: 4 }],
  'six.test': [{ address: '::1', family: 6 }],
  'mixed.test': [
    { address: '127.0.0.1', family: 4 },
    { address: '192.168.1.1', family: 4 },
  ],
};
/** The names whose loopback answer stands for a public address. */
const PUBLIC_STAND_INS = new Set(['plugin.test', 'other.test']);

let server: Server;
let port = 0;
let connections = 0;
const seen: { url: string; headers: Record<string, string | string[] | undefined> }[] = [];

beforeAll(async () => {
  server = createServer({ key, cert }, (request, response) => {
    seen.push({ url: request.url ?? '', headers: request.headers });
    const path = new URL(request.url ?? '/', 'https://x').pathname;
    if (path === '/ok') {
      response.setHeader('set-cookie', 'a=b');
      response.setHeader('content-type', 'text/plain');
      response.end('hello');
    } else if (path === '/echo') {
      const chunks: Buffer[] = [];
      request.on('data', (chunk: Buffer) => chunks.push(chunk));
      request.on('end', () => response.end(Buffer.concat(chunks)));
    } else if (path === '/redirect-other') {
      response.writeHead(302, { location: `https://other.test:${port}/ok` });
      response.end();
    } else if (path === '/redirect-same') {
      response.writeHead(302, { location: '/ok' });
      response.end();
    } else if (path === '/redirect-http') {
      response.writeHead(301, { location: `http://plugin.test:${port}/ok` });
      response.end();
    } else if (path === '/loop') {
      response.writeHead(302, { location: '/loop' });
      response.end();
    } else if (path === '/big') {
      response.writeHead(200, { 'content-type': 'application/octet-stream' });
      const chunk = Buffer.alloc(64 * 1024, 1);
      let sent = 0;
      const pump = (): void => {
        while (sent < 4 * 1024 * 1024) {
          sent += chunk.byteLength;
          if (!response.write(chunk)) {
            response.once('drain', pump);
            return;
          }
        }
        response.end();
      };
      pump();
    } else if (path === '/declared-big') {
      response.writeHead(200, { 'content-length': String(50 * 1024 * 1024) });
      response.write('x');
    } else if (path === '/hang') {
      // Never answers.
    } else {
      response.writeHead(404);
      response.end();
    }
  });
  server.on('connection', () => {
    connections += 1;
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  port = (server.address() as AddressInfo).port;
});

afterAll(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

function broker(overrides: Partial<PluginBrokerDeps> = {}) {
  return createPluginBroker({
    hostsFor: (id) =>
      id === 'sample.net'
        ? [
            'plugin.test',
            'other.test',
            'private.test',
            'ten.test',
            'link.test',
            'six.test',
            'mixed.test',
          ]
        : id === 'sample.few'
          ? ['plugin.test']
          : null,
    resolve: async (hostname) => {
      const answer = NAMES[hostname];
      if (answer === undefined) throw new Error(`ENOTFOUND ${hostname}`);
      return answer;
    },
    isForbiddenAddress: (address, hostname) =>
      PUBLIC_STAND_INS.has(hostname) && address === '127.0.0.1'
        ? false
        : isNonPublicAddress(address),
    ca: cert,
    ...overrides,
  });
}

const url = (host: string, path: string) => `https://${host}:${port}${path}`;

describe('the broker', () => {
  it('answers an approved host, with no cookie and the broker user agent', async () => {
    const before = seen.length;
    const result = await broker().fetch('sample.net', {
      url: url('plugin.test', '/ok'),
      headers: { 'X-Plugin': 'yes', Authorization: 'Bearer its-own' },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(new TextDecoder().decode(result.response.body)).toBe('hello');
    expect(result.response.status).toBe(200);
    expect(result.response.headers['content-type']).toBe('text/plain');
    expect(result.response.headers['set-cookie']).toBeUndefined();
    const request = seen[before];
    expect(request?.headers.cookie).toBeUndefined();
    expect(request?.headers['user-agent']).toBe(BROKER_USER_AGENT);
    expect(request?.headers['accept-encoding']).toBe('identity');
    expect(request?.headers['x-plugin']).toBe('yes');
  });

  it('sends a body', async () => {
    const result = await broker().fetch('sample.net', {
      url: url('plugin.test', '/echo'),
      method: 'POST',
      body: 'ping',
    });
    expect(result.ok && new TextDecoder().decode(result.response.body)).toBe('ping');
  });

  it.each([
    ['http:', `http://plugin.test:1/ok`, 'not-https'],
    ['a host not approved', 'https://example.org/ok', 'host-not-approved'],
    ['127.0.0.1', 'https://127.0.0.1/ok', 'address-literal'],
    ['a decimal address', 'https://2130706433/ok', 'address-literal'],
    ['[::1]', 'https://[::1]/ok', 'address-literal'],
    ['10.0.0.1', 'https://10.0.0.1/ok', 'address-literal'],
    ['a name and password', 'https://a:b@plugin.test/ok', 'bad-url'],
    ['not a URL', 'plugin.test/ok', 'bad-url'],
    ['a trailing dot', 'https://plugin.test./ok', 'host-not-approved'],
  ])('refuses %s before any connection', async (_name, address, reason) => {
    const before = connections;
    const result = await broker().fetch('sample.net', { url: address });
    expect(result).toMatchObject({ ok: false, reason });
    expect(connections).toBe(before);
  });

  it.each([
    ['loopback', 'private.test'],
    ['10.0.0.0/8', 'ten.test'],
    ['169.254.0.0/16', 'link.test'],
    ['::1', 'six.test'],
    ['one private answer among public ones', 'mixed.test'],
  ])('refuses a name that resolves to %s, and the server sees no connection', async (_n, host) => {
    const before = connections;
    const result = await broker().fetch('sample.net', { url: url(host, '/ok') });
    expect(result).toMatchObject({
      ok: false,
      code: 'plugin.permission-denied',
      reason: 'private-address',
    });
    expect(connections).toBe(before);
  });

  it('refuses a redirect to another host, even an approved one', async () => {
    const result = await broker().fetch('sample.few', {
      url: url('plugin.test', '/redirect-other'),
    });
    expect(result).toMatchObject({ ok: false, reason: 'redirect-other-host' });
  });

  it('refuses a redirect to http:', async () => {
    const result = await broker().fetch('sample.net', {
      url: url('plugin.test', '/redirect-http'),
    });
    expect(result).toMatchObject({ ok: false, reason: 'redirect-other-host' });
  });

  it('follows a redirect on the same host as a new checked request', async () => {
    const result = await broker().fetch('sample.net', {
      url: url('plugin.test', '/redirect-same'),
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.response.url).toBe(url('plugin.test', '/ok'));
  });

  it('stops after five redirects', async () => {
    const result = await broker().fetch('sample.net', { url: url('plugin.test', '/loop') });
    expect(result).toMatchObject({ ok: false, reason: 'too-many-redirects' });
  });

  it('caps the answer', async () => {
    const result = await broker({ responseMaxBytes: 1024 * 1024 }).fetch('sample.net', {
      url: url('plugin.test', '/big'),
    });
    expect(result).toMatchObject({
      ok: false,
      code: 'plugin.too-large',
      reason: 'response-too-large',
    });
    const declared = await broker({ responseMaxBytes: 1024 * 1024 }).fetch('sample.net', {
      url: url('plugin.test', '/declared-big'),
    });
    expect(declared).toMatchObject({ ok: false, reason: 'response-too-large' });
  });

  it('gives up after its deadline', async () => {
    const result = await broker({ timeoutMs: 300 }).fetch('sample.net', {
      url: url('plugin.test', '/hang'),
    });
    expect(result).toMatchObject({ ok: false, code: 'plugin.timeout', reason: 'timeout' });
  });

  it('limits the requests a plugin may make in a minute', async () => {
    let clock = 1_000_000;
    const limited = broker({ now: () => clock, perMinute: 3 });
    for (let index = 0; index < 3; index += 1) {
      const result = await limited.fetch('sample.net', { url: 'https://example.org/' });
      expect(result).toMatchObject({ reason: 'host-not-approved' });
    }
    await expect(
      limited.fetch('sample.net', { url: 'https://example.org/' }),
    ).resolves.toMatchObject({ ok: false, reason: 'rate-limit' });
    // Another plugin has its own count.
    await expect(
      limited.fetch('sample.few', { url: 'https://example.org/' }),
    ).resolves.toMatchObject({ reason: 'host-not-approved' });
    clock += 60_001;
    await expect(
      limited.fetch('sample.net', { url: 'https://example.org/' }),
    ).resolves.toMatchObject({ reason: 'host-not-approved' });
  });

  it('refuses a plugin without the network permission or that is off', async () => {
    const result = await broker().fetch('sample.none', { url: url('plugin.test', '/ok') });
    expect(result).toMatchObject({
      ok: false,
      code: 'plugin.permission-denied',
      reason: 'plugin-off',
    });
  });

  it.each(['Cookie', 'Host', 'Proxy-Authorization', 'Transfer-Encoding', 'User-Agent'])(
    'refuses the %s header',
    async (name) => {
      const result = await broker().fetch('sample.net', {
        url: url('plugin.test', '/ok'),
        headers: { [name]: 'x' },
      });
      expect(result).toMatchObject({ ok: false, code: 'plugin.bad-request', reason: 'bad-header' });
    },
  );

  it('refuses a body over 256 KB', async () => {
    const result = await broker().fetch('sample.net', {
      url: url('plugin.test', '/echo'),
      method: 'POST',
      body: new Uint8Array(256 * 1024 + 1),
    });
    expect(result).toMatchObject({ ok: false, reason: 'body-too-large' });
  });
});

describe('isNonPublicAddress', () => {
  it.each([
    '0.0.0.0',
    '10.0.0.1',
    '100.64.0.1',
    '100.127.255.255',
    '127.0.0.1',
    '127.255.0.9',
    '169.254.169.254',
    '172.16.0.1',
    '172.31.255.255',
    '192.168.0.1',
    '192.0.2.1',
    '198.18.0.1',
    '224.0.0.1',
    '239.255.255.250',
    '255.255.255.255',
    '::',
    '::1',
    '::ffff:127.0.0.1',
    '::ffff:8.8.8.8',
    '::ffff:7f00:1',
    '::127.0.0.1',
    'fe80::1',
    'fe80::1%eth0',
    'fc00::1',
    'fd12:3456::1',
    'fec0::1',
    'ff02::1',
    '64:ff9b::10.0.0.1',
    '2002:c0a8:0101::1',
    '2001:db8::1',
    'not an address',
  ])('refuses %s', (address) => {
    expect(isNonPublicAddress(address)).toBe(true);
  });

  it.each([
    '8.8.8.8',
    '1.1.1.1',
    '100.63.255.255',
    '100.128.0.1',
    '172.15.0.1',
    '172.32.0.1',
    '169.253.1.1',
    '2606:4700:4700::1111',
    '2a00:1450:4001::200e',
    '64:ff9b::8.8.8.8',
    '2002:0808:0808::1',
  ])('allows %s', (address) => {
    expect(isNonPublicAddress(address)).toBe(false);
  });
});
