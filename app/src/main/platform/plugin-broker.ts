/**
 * The network broker (ADR 0137 D6; B840's S6; B843): the only way a plugin reaches the internet.
 * A plugin's `context.fetch` becomes a request to main, which:
 *
 * - allows only `https:` to a host on the list the user approved for that plugin, never an
 *   address literal (`127.0.0.1`, `2130706433`, `[::1]`), a URL with a user name or password, or
 *   a plugin that is off;
 * - resolves the name itself in the `lookup` hook of Node's `https` (not Electron's `net`, which
 *   shows the address only after the request was sent) and refuses before connecting when any
 *   answer is loopback, private, link-local, carrier-grade NAT, multicast, unspecified,
 *   IPv4-mapped, unique local or otherwise not public ({@link isNonPublicAddress});
 * - follows no redirect to another host; a redirect on the same approved host is sent as a new,
 *   checked request (at most {@link MAX_REDIRECTS});
 * - sends no cookies or app credentials (Node's client keeps none; `cookie` and the headers that
 *   steer the connection are refused), and asks for the answer unpacked;
 * - caps an answer at {@link PLUGIN_FETCH_RESPONSE_MAX_BYTES}, a request at 30 s, and a plugin at
 *   60 requests a minute.
 *
 * The system proxy is not used: a proxy resolves names itself, so the broker could not check
 * the addresses (the guide says plugins' internet does not go through a proxy).
 *
 * @packageDocumentation
 */

import { lookup as dnsLookup, type LookupAddress } from 'node:dns';
import type { IncomingMessage } from 'node:http';
import { request as httpsRequest, type RequestOptions } from 'node:https';
import { isIP, isIPv4, isIPv6, type LookupFunction } from 'node:net';
import type { PluginCallErrorCode, PluginFetchRequest } from '@msm/plugin-api';
import { isPermittedHost } from '@msm/plugin-api';
import {
  type BrokerRefusal,
  PLUGIN_FETCH_BODY_MAX_BYTES,
  PLUGIN_FETCH_RESPONSE_MAX_BYTES,
} from '../../shared/ipc-channels';
import type { PluginFetchOutcome } from '../../shared/platform';

/** How long one request may take, redirects included (ADR 0137 D7). */
export const FETCH_TIMEOUT_MS = 30_000;

/** Requests one plugin may make in a minute. */
export const FETCH_PER_MINUTE = 60;

/** Redirects on the same host the broker follows. */
export const MAX_REDIRECTS = 5;

/** The user agent every request carries. */
export const BROKER_USER_AGENT = 'MCSuperMods plugin';

/** Headers a plugin may not set: they steer the connection or carry cookies. */
const REFUSED_HEADERS = new Set([
  'host',
  'connection',
  'keep-alive',
  'content-length',
  'transfer-encoding',
  'te',
  'trailer',
  'upgrade',
  'expect',
  'cookie',
  'cookie2',
  'accept-encoding',
  'user-agent',
]);

// --- Addresses -------------------------------------------------------------------------------

/** An IPv4 address as four numbers, or `null`. */
function ipv4Parts(ip: string): number[] | null {
  if (!isIPv4(ip)) return null;
  return ip.split('.').map(Number);
}

/** Whether an IPv4 address is not a public unicast one. */
function isNonPublicIpv4(parts: readonly number[]): boolean {
  const [a = 0, b = 0, c = 0] = parts;
  return (
    a === 0 || // "this network", unspecified
    a === 10 || // private
    a === 127 || // loopback
    (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
    (a === 169 && b === 254) || // link-local
    (a === 172 && b >= 16 && b <= 31) || // private
    (a === 192 && b === 0 && c === 0) || // IETF protocol assignments
    (a === 192 && b === 0 && c === 2) || // documentation
    (a === 192 && b === 88 && c === 99) || // 6to4 relay anycast
    (a === 192 && b === 168) || // private
    (a === 198 && (b === 18 || b === 19)) || // benchmarking
    (a === 198 && b === 51 && c === 100) || // documentation
    (a === 203 && b === 0 && c === 113) || // documentation
    a >= 224 // multicast, reserved, broadcast
  );
}

/** An IPv6 address as 16 bytes, or `null` (zone ids are dropped). */
export function ipv6Bytes(ip: string): Uint8Array | null {
  const address = ip.replace(/^\[|\]$/g, '').split('%')[0] ?? '';
  if (!isIPv6(address)) return null;
  let text = address.toLowerCase();
  const lastColon = text.lastIndexOf(':');
  const last = text.slice(lastColon + 1);
  if (last.includes('.')) {
    // An IPv4 tail stands for the last two groups.
    const parts = ipv4Parts(last);
    if (parts === null) return null;
    const [a = 0, b = 0, c = 0, d = 0] = parts;
    text = `${text.slice(0, lastColon + 1)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const halves = text.split('::');
  if (halves.length > 2) return null;
  const split = (part: string | undefined) =>
    part === undefined || part === '' ? [] : part.split(':');
  const head = split(halves[0]);
  const rest = split(halves[1]);
  const missing = 8 - head.length - rest.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
  const groups = [
    ...head,
    ...new Array<string>(halves.length === 1 ? 0 : missing).fill('0'),
    ...rest,
  ];
  const bytes = new Uint8Array(16);
  for (let index = 0; index < 8; index += 1) {
    const group = Number.parseInt(groups[index] ?? '', 16);
    if (!(group >= 0 && group <= 0xffff)) return null;
    bytes[index * 2] = group >> 8;
    bytes[index * 2 + 1] = group & 0xff;
  }
  return bytes;
}

const startsWith = (bytes: Uint8Array, prefix: readonly number[], bits: number): boolean => {
  for (let bit = 0; bit < bits; bit += 1) {
    const byte = bit >> 3;
    const mask = 0x80 >> (bit & 7);
    if (((bytes[byte] ?? 0) & mask) !== ((prefix[byte] ?? 0) & mask)) return false;
  }
  return true;
};

/**
 * Whether an address (IPv4 or IPv6) is anything but a public unicast address: loopback,
 * private, link-local, carrier-grade NAT, multicast, unspecified, reserved, documentation,
 * IPv4-mapped or -compatible, unique local, site-local; NAT64 and 6to4 addresses are judged by
 * the IPv4 address inside them. Anything that does not parse counts as not public.
 */
export function isNonPublicAddress(ip: string): boolean {
  const v4 = ipv4Parts(ip);
  if (v4 !== null) return isNonPublicIpv4(v4);
  const bytes = ipv6Bytes(ip);
  if (bytes === null) return true;
  const embedded = (offset: number) => [...bytes.subarray(offset, offset + 4)];
  if (startsWith(bytes, [], 96)) return true; // ::, ::1 and IPv4-compatible
  if (startsWith(bytes, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0xff, 0xff], 96)) return true; // mapped
  if (startsWith(bytes, [0x00, 0x64, 0xff, 0x9b], 96)) return isNonPublicIpv4(embedded(12)); // NAT64
  if (startsWith(bytes, [0x00, 0x64, 0xff, 0x9b, 0x00, 0x01], 48)) return true; // local NAT64
  if (startsWith(bytes, [0x01, 0x00], 64)) return true; // discard
  if (startsWith(bytes, [0x20, 0x01, 0x0d, 0xb8], 32)) return true; // documentation
  if (startsWith(bytes, [0x20, 0x02], 16)) return isNonPublicIpv4(embedded(2)); // 6to4
  if (startsWith(bytes, [0xfc], 7)) return true; // unique local
  if (startsWith(bytes, [0xfe, 0x80], 10)) return true; // link-local
  if (startsWith(bytes, [0xfe, 0xc0], 10)) return true; // site-local
  if (startsWith(bytes, [0xff], 8)) return true; // multicast
  return false;
}

// --- The broker ------------------------------------------------------------------------------

/** Resolves a name to every address it has. */
export type Resolver = (hostname: string) => Promise<LookupAddress[]>;

const systemResolver: Resolver = (hostname) =>
  new Promise((resolve, reject) => {
    dnsLookup(hostname, { all: true, verbatim: true }, (error, addresses) => {
      if (error) reject(error);
      else resolve(addresses);
    });
  });

/** Dependencies of {@link createPluginBroker}. */
export interface PluginBrokerDeps {
  /**
   * The hosts a plugin may reach right now: those the user approved with its `network`
   * permission, or `null` when it has none or is not running.
   */
  hostsFor(pluginId: string): Promise<readonly string[] | null> | readonly string[] | null;
  /** Name resolution (tests give their own; the default asks the system). */
  resolve?: Resolver;
  /**
   * Which resolved addresses are refused (tests let a loopback address stand for a public one
   * for one name).
   */
  isForbiddenAddress?: (address: string, hostname: string) => boolean;
  /** Extra certificate authorities (tests only). */
  ca?: string | Buffer;
  /** The clock, in milliseconds. */
  now?: () => number;
  /** Limits (tests make them small). */
  timeoutMs?: number;
  responseMaxBytes?: number;
  perMinute?: number;
}

/** The broker main serves `msm:v1:plugins:fetch` with. */
export interface PluginBroker {
  fetch(pluginId: string, request: PluginFetchRequest): Promise<PluginFetchOutcome>;
}

type Refused = Extract<PluginFetchOutcome, { ok: false }>;

const refuse = (code: PluginCallErrorCode, reason: BrokerRefusal, message: string): Refused => ({
  ok: false,
  code,
  reason,
  message,
});

/** A refusal raised inside a request (the lookup hook, the cap). */
class BrokerError extends Error {
  readonly refusal: Refused;

  constructor(refusal: Refused) {
    super(refusal.message);
    this.refusal = refusal;
  }
}

/**
 * The broker.
 *
 * @param deps - Who may reach which hosts, and test seams.
 */
export function createPluginBroker(deps: PluginBrokerDeps): PluginBroker {
  const resolve = deps.resolve ?? systemResolver;
  const forbidden = deps.isForbiddenAddress ?? isNonPublicAddress;
  const now = deps.now ?? Date.now;
  const timeoutMs = deps.timeoutMs ?? FETCH_TIMEOUT_MS;
  const capBytes = deps.responseMaxBytes ?? PLUGIN_FETCH_RESPONSE_MAX_BYTES;
  const perMinute = deps.perMinute ?? FETCH_PER_MINUTE;
  const recent = new Map<string, number[]>();

  /** The `lookup` hook: every answer is checked before Node connects to any of them. */
  const checkedLookup: LookupFunction = (hostname, options, callback) => {
    resolve(hostname).then(
      (addresses) => {
        const bad = addresses.find((entry) => forbidden(entry.address, hostname));
        if (addresses.length === 0 || bad !== undefined) {
          const error = new BrokerError(
            refuse(
              'plugin.permission-denied',
              'private-address',
              bad === undefined
                ? `${hostname} has no address.`
                : `${hostname} leads to ${bad.address}, an address inside this computer or its network; plugins may reach only the internet.`,
            ),
          );
          callback(error as NodeJS.ErrnoException, '', 0);
          return;
        }
        const family = options.family === 4 || options.family === 6 ? options.family : 0;
        const usable = family === 0 ? addresses : addresses.filter((a) => a.family === family);
        if (options.all) callback(null, usable);
        else {
          const first = usable[0];
          if (first === undefined) {
            callback(new Error(`${hostname} has no usable address.`), '', 0);
          } else callback(null, first.address, first.family);
        }
      },
      (error: Error) => callback(error as NodeJS.ErrnoException, '', 0),
    );
  };

  /** Checks a URL against the plugin's hosts. */
  const checkUrl = (text: string, hosts: readonly string[]): URL | Refused => {
    let url: URL;
    try {
      url = new URL(text);
    } catch {
      return refuse('plugin.bad-request', 'bad-url', 'The address is not a web address.');
    }
    if (url.protocol !== 'https:') {
      return refuse(
        'plugin.permission-denied',
        'not-https',
        'Plugins may use only https: addresses.',
      );
    }
    if (url.username !== '' || url.password !== '') {
      return refuse(
        'plugin.bad-request',
        'bad-url',
        'The address may not carry a name or password.',
      );
    }
    const host = url.hostname.replace(/^\[|\]$/g, '');
    if (isIP(host) !== 0) {
      return refuse(
        'plugin.permission-denied',
        'address-literal',
        `${url.hostname} is a numeric address; plugins may reach only the hosts they name.`,
      );
    }
    if (!isPermittedHost(host) || !hosts.includes(host)) {
      return refuse(
        'plugin.permission-denied',
        'host-not-approved',
        `${host} is not one of the hosts this plugin may reach.`,
      );
    }
    return url;
  };

  /** Checks and copies the plugin's headers. */
  const checkHeaders = (
    headers: Readonly<Record<string, string>> | undefined,
  ): { ok: true; headers: Record<string, string> } | Refused => {
    const out: Record<string, string> = {};
    for (const [name, value] of Object.entries(headers ?? {})) {
      const lower = name.toLowerCase();
      if (REFUSED_HEADERS.has(lower) || lower.startsWith('proxy-') || lower.startsWith('sec-')) {
        return refuse(
          'plugin.bad-request',
          'bad-header',
          `Plugins may not set the ${name} header.`,
        );
      }
      if (/[\r\n\0]/.test(value)) {
        return refuse('plugin.bad-request', 'bad-header', `The ${name} header holds a line break.`);
      }
      out[lower] = value;
    }
    out['user-agent'] = BROKER_USER_AGENT;
    out['accept-encoding'] = 'identity';
    return { ok: true, headers: out };
  };

  /** One request, no redirect followed. */
  const once = (
    url: URL,
    method: string,
    headers: Record<string, string>,
    body: Uint8Array | null,
    deadline: number,
  ): Promise<
    | { kind: 'answer'; status: number; headers: Record<string, string>; body: Uint8Array }
    | { kind: 'redirect'; status: number; location: string | null }
    | Refused
  > =>
    new Promise((settle) => {
      let done = false;
      const finish = (value: Parameters<typeof settle>[0]): void => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        settle(value);
      };
      const options: RequestOptions = {
        method,
        headers:
          body === null ? headers : { ...headers, 'content-length': String(body.byteLength) },
        lookup: checkedLookup,
        agent: false,
        ...(deps.ca === undefined ? {} : { ca: deps.ca }),
      };
      const request = httpsRequest(url, options, (response: IncomingMessage) => {
        const status = response.statusCode ?? 0;
        if (status >= 300 && status < 400 && status !== 304) {
          response.resume();
          request.destroy();
          const location = response.headers.location;
          finish({
            kind: 'redirect',
            status,
            location: typeof location === 'string' ? location : null,
          });
          return;
        }
        const declared = Number(response.headers['content-length']);
        const tooLarge = refuse(
          'plugin.too-large',
          'response-too-large',
          `The answer is larger than ${capBytes} bytes.`,
        );
        if (Number.isFinite(declared) && declared > capBytes) {
          request.destroy();
          finish(tooLarge);
          return;
        }
        const chunks: Buffer[] = [];
        let received = 0;
        response.on('data', (chunk: Buffer) => {
          received += chunk.byteLength;
          if (received > capBytes) {
            request.destroy();
            finish(tooLarge);
            return;
          }
          chunks.push(chunk);
        });
        response.on('error', () =>
          finish(refuse('plugin.unavailable', 'network-error', 'The answer broke off.')),
        );
        response.on('end', () => {
          const out: Record<string, string> = {};
          for (const [name, value] of Object.entries(response.headers)) {
            if (value === undefined || name === 'set-cookie') continue;
            out[name] = Array.isArray(value) ? value.join(', ') : value;
          }
          finish({
            kind: 'answer',
            status,
            headers: out,
            body: new Uint8Array(Buffer.concat(chunks)),
          });
        });
      });
      const timer = setTimeout(
        () => {
          request.destroy();
          finish(refuse('plugin.timeout', 'timeout', `No answer within ${timeoutMs / 1000} s.`));
        },
        Math.max(0, deadline - now()),
      );
      request.on('error', (error: Error) => {
        if (error instanceof BrokerError) finish(error.refusal);
        else
          finish(
            refuse('plugin.unavailable', 'network-error', `The request failed: ${error.message}`),
          );
      });
      if (body !== null) request.end(Buffer.from(body));
      else request.end();
    });

  return {
    async fetch(pluginId, input) {
      const hosts = await deps.hostsFor(pluginId);
      if (hosts === null || hosts.length === 0) {
        return refuse(
          'plugin.permission-denied',
          'plugin-off',
          'This plugin may not use the internet (it is off, or the user did not allow it).',
        );
      }
      const at = now();
      const times = (recent.get(pluginId) ?? []).filter((time) => at - time < 60_000);
      if (times.length >= perMinute) {
        recent.set(pluginId, times);
        return refuse(
          'plugin.too-large',
          'rate-limit',
          `A plugin may send at most ${perMinute} requests a minute.`,
        );
      }
      times.push(at);
      recent.set(pluginId, times);

      let url = checkUrl(input.url, hosts);
      if (!(url instanceof URL)) return url;
      const checkedHeaders = checkHeaders(input.headers);
      if (!checkedHeaders.ok) return checkedHeaders;
      const headers = checkedHeaders.headers;
      let method = input.method ?? 'GET';
      let body: Uint8Array | null =
        input.body === undefined
          ? null
          : typeof input.body === 'string'
            ? new TextEncoder().encode(input.body)
            : input.body;
      if (body !== null && body.byteLength > PLUGIN_FETCH_BODY_MAX_BYTES) {
        return refuse(
          'plugin.too-large',
          'body-too-large',
          `A request may carry at most ${PLUGIN_FETCH_BODY_MAX_BYTES} bytes.`,
        );
      }
      if (method === 'GET' || method === 'HEAD') body = null;
      const deadline = at + timeoutMs;
      for (let hop = 0; ; hop += 1) {
        const answer = await once(url, method, headers, body, deadline);
        if ('ok' in answer) return answer;
        if (answer.kind === 'answer') {
          return {
            ok: true,
            response: {
              url: url.href,
              status: answer.status,
              headers: answer.headers,
              body: answer.body,
            },
          };
        }
        if (hop >= MAX_REDIRECTS) {
          return refuse('plugin.unavailable', 'too-many-redirects', 'Too many redirects.');
        }
        let next: URL;
        try {
          next = new URL(answer.location ?? '', url);
        } catch {
          return refuse('plugin.unavailable', 'network-error', 'The redirect is not an address.');
        }
        if (next.protocol !== 'https:' || next.hostname !== url.hostname) {
          return refuse(
            'plugin.permission-denied',
            'redirect-other-host',
            `The answer sends the plugin on to ${next.host}, which it may not reach.`,
          );
        }
        const checked = checkUrl(next.href, hosts);
        if (!(checked instanceof URL)) return checked;
        url = checked;
        if (
          answer.status === 303 ||
          ((answer.status === 301 || answer.status === 302) && method === 'POST')
        ) {
          method = 'GET';
          body = null;
        }
      }
    },
  };
}
