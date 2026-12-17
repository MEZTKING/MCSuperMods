/**
 * The invite and answer codes (ADR 0162 D3 as found, B1476): the two messages WebRTC needs
 * swapped before it connects, carried by the people as one chat message each.
 *
 * A code is a compact binary form of the reduced description (ICE user fragment and
 * password, the SHA-256 key fingerprint, the DTLS setup and the gathered candidates), written
 * as standard base64 after a readable prefix, never compressed (B1471's TQ3: deflate gained
 * nothing). The invite adds the 16-byte one-time secret, the host's clock in seconds and the
 * host's name; the answer adds the guest's name and an HMAC of its own bytes under the
 * invite's secret, so an answer to another invite is refused. Both end in four bytes of the
 * SHA-256 of what comes before, so a damaged copy is told from an answer to another invite.
 * Each side turns the other's code back into SDP with {@link rebuildSdp}.
 *
 * Codes are made after the first candidate ({@link waitForCodeTime}): with no ICE servers
 * gathering never completes, so `complete` is never waited for.
 *
 * @packageDocumentation
 */

import type { LinkClock, PeerLike } from './link';

/** A description reduced to what the other side needs to rebuild it. */
export interface ReducedDescription {
  /** ICE user fragment. */
  readonly u: string;
  /** ICE password. */
  readonly p: string;
  /** The SHA-256 key fingerprint, 32 bytes. */
  readonly f: Uint8Array;
  /** DTLS setup: `actpass`, `active` or `passive`. */
  readonly s: string;
  /** Candidates: `foundation proto priority address port type [tcptype]`. */
  readonly c: readonly string[];
}

/** An invite as read from its code. */
export interface InviteCode extends ReducedDescription {
  /** The one-time secret, 16 bytes. */
  readonly k: Uint8Array;
  /** The host's clock when it was made, in seconds. */
  readonly t: number;
  /** The host's name. */
  readonly n: string;
}

/** An answer as read from its code. */
export interface AnswerCode extends ReducedDescription {
  /** The guest's name. */
  readonly n: string;
  /** The answer's bytes the HMAC covers. */
  readonly signed: Uint8Array;
  /** The HMAC under the invite's secret, 16 bytes. */
  readonly mac: Uint8Array;
}

/** Why a code was refused (the words are in `failure-words.ts`). */
export type CodeProblem =
  | 'code-damaged'
  | 'code-is-invite'
  | 'code-is-answer'
  | 'code-other-version';

/** The invite code's prefix (version 1). */
export const INVITE_PREFIX = 'MSM-INVITE-1:';
/** The answer code's prefix (version 1). */
export const ANSWER_PREFIX = 'MSM-ANSWER-1:';
/** The longest code read (ADR 0162 D4 as found: a code 2,000 characters). */
export const CODE_LIMIT = 2000;
/** The most candidates a code carries (each about 40 characters). */
export const CODE_CANDIDATES = 16;
/** The longest name a code carries, in characters. */
export const NAME_LIMIT = 40;

/**
 * The code's timing (B1471's TQ3, TQ2): after the first candidate, capped. The caps bound the
 * wait for more candidates; with none at all on a computer that is online, the first is waited
 * for up to `firstWhileOnline`, the link's own connect cap (B1505: a starved Chromium took up to
 * 2.9 s for its first `.local` address, which unloaded comes in 5 to 12 ms).
 */
export const CODE_TIMES = {
  afterFirst: 300,
  cap: 1500,
  capWithStun: 2000,
  capWithRelay: 20_000,
  firstWhileOnline: 30_000,
} as const;

/** Whether Chromium sees a network to gather on (`true` where there is no window). */
export function isOnline(): boolean {
  return (globalThis as { navigator?: { onLine?: boolean } }).navigator?.onLine !== false;
}

const enc = new TextEncoder();
const dec = new TextDecoder('utf-8', { fatal: true });
const SETUPS = ['actpass', 'active', 'passive'];
const TYPES = ['host', 'srflx', 'prflx', 'relay'];
const TCP_TYPES = ['', 'active', 'passive', 'so'];
const MDNS = /^([0-9a-f]{8})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{12})\.local$/;
const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

/** A name as a code carries it: one line, no control characters, at most 40 characters. */
export function cleanName(name: string): string {
  // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are removed
  const line = name.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ');
  return [...line.replace(/\s+/g, ' ').trim()].slice(0, NAME_LIMIT).join('');
}

/** Standard base64 without padding (no `_` or `*`, which chat apps turn into italics). */
export function toBase64(bytes: Uint8Array): string {
  let text = '';
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text).replace(/=+$/, '');
}

/** The bytes of {@link toBase64}'s text, or `undefined` when it is not base64. */
export function fromBase64(text: string): Uint8Array | undefined {
  if (!/^[A-Za-z0-9+/]*$/.test(text) || text.length % 4 === 1) return undefined;
  try {
    return Uint8Array.from(atob(text + '='.repeat((4 - (text.length % 4)) % 4)), (ch) =>
      ch.charCodeAt(0),
    );
  } catch {
    return undefined;
  }
}

/** The SHA-256 of `bytes`. */
export async function sha256(bytes: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as BufferSource));
}

/** The HMAC-SHA-256 of `data` under `key`. */
export async function hmac(key: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey(
    'raw',
    key as BufferSource,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data as BufferSource));
}

/** Whether two byte arrays are equal, in time independent of where they differ. */
export function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

/** Reduces an SDP to what {@link rebuildSdp} needs; `undefined` without a SHA-256 fingerprint. */
export function reduceSdp(sdp: string): ReducedDescription | undefined {
  const lines = sdp.split(/\r?\n/);
  const get = (prefix: string) => lines.find((l) => l.startsWith(prefix))?.slice(prefix.length);
  const fingerprint = get('a=fingerprint:sha-256 ');
  const u = get('a=ice-ufrag:');
  const p = get('a=ice-pwd:');
  if (fingerprint === undefined || u === undefined || p === undefined) return undefined;
  const f = Uint8Array.from(fingerprint.trim().split(':'), (h) => Number.parseInt(h, 16));
  if (f.length !== 32 || f.some((b) => Number.isNaN(b))) return undefined;
  const c: string[] = [];
  for (const line of lines) {
    if (!line.startsWith('a=candidate:')) continue;
    // foundation component protocol priority address port typ type [raddr x rport y] [tcptype t]
    const parts = line.slice(12).split(' ');
    const tcp = parts.indexOf('tcptype');
    c.push(
      [parts[0], parts[2], parts[3], parts[4], parts[5], parts[7]]
        .concat(tcp > 0 ? [parts[tcp + 1] ?? ''] : [])
        .join(' '),
    );
  }
  return { u: u.trim(), p: p.trim(), f, s: (get('a=setup:') ?? 'actpass').trim(), c };
}

/** The fingerprint of an SDP's SHA-256 line, or `undefined`. */
export function fingerprintOf(sdp: string | undefined): Uint8Array | undefined {
  return sdp === undefined ? undefined : reduceSdp(sdp)?.f;
}

/**
 * An offer or answer rebuilt from its reduced form, as Chromium accepts it (B1471's
 * `rebuild`): one data channel section, the candidates, the credentials and the fingerprint.
 */
export function rebuildSdp(
  r: ReducedDescription,
  type: 'offer' | 'answer',
): RTCSessionDescriptionInit {
  const fp = [...r.f].map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(':');
  const session = crypto.getRandomValues(new Uint32Array(2));
  const setup = type === 'offer' ? 'actpass' : r.s === 'actpass' ? 'active' : r.s;
  const lines = [
    'v=0',
    `o=- ${session[0]}${session[1]} 2 IN IP4 127.0.0.1`,
    's=-',
    't=0 0',
    'a=group:BUNDLE 0',
    'a=extmap-allow-mixed',
    'a=msid-semantic: WMS',
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
    'c=IN IP4 0.0.0.0',
    ...r.c.map((candidate) => {
      const [foundation, protocol, priority, address, port, kind, tcptype] = candidate.split(' ');
      const related = kind === 'host' ? '' : ' raddr 0.0.0.0 rport 0';
      const tcp = protocol === 'tcp' ? ` tcptype ${tcptype || 'passive'}` : '';
      return `a=candidate:${foundation} 1 ${protocol} ${priority} ${address} ${port} typ ${kind}${related}${tcp} generation 0`;
    }),
    `a=ice-ufrag:${r.u}`,
    `a=ice-pwd:${r.p}`,
    'a=ice-options:trickle',
    `a=fingerprint:sha-256 ${fp}`,
    `a=setup:${setup}`,
    'a=mid:0',
    'a=sctp-port:5000',
    'a=max-message-size:262144',
    '',
  ];
  return { type, sdp: lines.join('\r\n') };
}

class Writer {
  readonly #bytes: number[] = [];
  u8(n: number): this {
    this.#bytes.push(n & 0xff);
    return this;
  }
  u16(n: number): this {
    return this.u8(n >>> 8).u8(n);
  }
  u32(n: number): this {
    return this.u16(n >>> 16).u16(n);
  }
  raw(bytes: Uint8Array): this {
    for (const b of bytes) this.#bytes.push(b);
    return this;
  }
  str(text: string): this {
    const bytes = enc.encode(text).subarray(0, 255);
    return this.u8(bytes.length).raw(bytes);
  }
  done(): Uint8Array {
    return Uint8Array.from(this.#bytes);
  }
}

class Reader {
  #at = 0;
  readonly bytes: Uint8Array;
  constructor(bytes: Uint8Array) {
    this.bytes = bytes;
  }
  u8(): number {
    const b = this.bytes[this.#at++];
    if (b === undefined) throw new RangeError('short');
    return b;
  }
  u16(): number {
    return (this.u8() << 8) | this.u8();
  }
  u32(): number {
    return ((this.u16() << 16) | this.u16()) >>> 0;
  }
  raw(n: number): Uint8Array {
    if (this.#at + n > this.bytes.length) throw new RangeError('short');
    this.#at += n;
    return this.bytes.slice(this.#at - n, this.#at);
  }
  str(): string {
    return dec.decode(this.raw(this.u8()));
  }
  get at(): number {
    return this.#at;
  }
}

function writeDescription(w: Writer, r: ReducedDescription): void {
  w.str(r.u)
    .str(r.p)
    .raw(r.f)
    .u8(Math.max(0, SETUPS.indexOf(r.s)));
  const candidates = r.c.slice(0, CODE_CANDIDATES);
  w.u8(candidates.length);
  for (const candidate of candidates) {
    const [foundation = '', protocol, priority, address = '', port, kind = 'host', tcptype = ''] =
      candidate.split(' ');
    const numeric = /^\d{1,9}$/.test(foundation);
    const mdns = MDNS.exec(address);
    const ipv4 = IPV4.exec(address);
    const addressKind = mdns !== null ? 0 : ipv4 !== null ? 1 : 3;
    w.u8(
      (protocol === 'tcp' ? 1 : 0) |
        (Math.max(0, TCP_TYPES.indexOf(tcptype)) << 1) |
        (Math.max(0, TYPES.indexOf(kind)) << 3) |
        (addressKind << 5) |
        (numeric ? 0x80 : 0),
    );
    if (numeric) w.u32(Number(foundation));
    else w.str(foundation);
    w.u32(Number(priority) >>> 0);
    if (mdns !== null) {
      const hex = mdns.slice(1).join('');
      for (let i = 0; i < 32; i += 2) w.u8(Number.parseInt(hex.slice(i, i + 2), 16));
    } else if (ipv4 !== null) for (const part of ipv4.slice(1)) w.u8(Number(part));
    else w.str(address);
    w.u16(Number(port));
  }
}

function readDescription(r: Reader): ReducedDescription {
  const u = r.str();
  const p = r.str();
  const f = r.raw(32);
  const s = SETUPS[r.u8()];
  if (s === undefined || !/^[A-Za-z0-9+/]{4,256}$/.test(u) || !/^[A-Za-z0-9+/]{22,256}$/.test(p)) {
    throw new RangeError('description');
  }
  const c: string[] = [];
  for (let count = r.u8(); count > 0; count--) {
    const flags = r.u8();
    const foundation = flags & 0x80 ? String(r.u32()) : r.str();
    const priority = r.u32();
    const addressKind = (flags >> 5) & 3;
    let address: string;
    if (addressKind === 0) {
      const hex = [...r.raw(16)].map((b) => b.toString(16).padStart(2, '0')).join('');
      address = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}.local`;
    } else if (addressKind === 1) address = [...r.raw(4)].join('.');
    else address = r.str();
    const port = r.u16();
    const kind = TYPES[(flags >> 3) & 3] ?? 'host';
    const tcp = (flags & 1) === 1;
    // Nothing read from a code may break the SDP it is rebuilt into.
    if (!/^[A-Za-z0-9+/]{1,32}$/.test(foundation) || !/^[A-Za-z0-9.:-]{1,253}$/.test(address)) {
      throw new RangeError('candidate');
    }
    const parts = [foundation, tcp ? 'tcp' : 'udp', String(priority), address, String(port), kind];
    if (tcp) parts.push(TCP_TYPES[(flags >> 1) & 3] || 'passive');
    c.push(parts.join(' '));
  }
  return { u, p, f, s, c };
}

async function seal(prefix: string, body: Uint8Array): Promise<string> {
  const check = (await sha256(body)).subarray(0, 4);
  const all = new Uint8Array(body.length + 4);
  all.set(body);
  all.set(check, body.length);
  return prefix + toBase64(all);
}

async function open(
  code: string,
  prefix: string,
  other: string,
): Promise<Uint8Array | CodeProblem> {
  const text = code.replace(/\s+/g, '');
  if (text.startsWith(other)) return other === INVITE_PREFIX ? 'code-is-invite' : 'code-is-answer';
  if (!text.startsWith(prefix)) {
    return /^MSM-(INVITE|ANSWER)-\d+:/.test(text) ? 'code-other-version' : 'code-damaged';
  }
  if (text.length > CODE_LIMIT) return 'code-damaged';
  const all = fromBase64(text.slice(prefix.length));
  if (all === undefined || all.length < 8) return 'code-damaged';
  const body = all.subarray(0, all.length - 4);
  const check = (await sha256(body)).subarray(0, 4);
  return sameBytes(check, all.subarray(all.length - 4)) ? body : 'code-damaged';
}

/** The invite code for an offer's reduced form, a fresh secret, the time and the host's name. */
export async function writeInvite(invite: InviteCode): Promise<string> {
  const w = new Writer();
  writeDescription(w, invite);
  w.raw(invite.k).u32(invite.t).str(cleanName(invite.n));
  return seal(INVITE_PREFIX, w.done());
}

/** An invite read from its code, or why it was refused. */
export async function readInvite(code: string): Promise<InviteCode | CodeProblem> {
  const body = await open(code, INVITE_PREFIX, ANSWER_PREFIX);
  if (typeof body === 'string') return body;
  try {
    const r = new Reader(body);
    const description = readDescription(r);
    const invite = { ...description, k: r.raw(16), t: r.u32(), n: cleanName(r.str()) };
    return r.at === body.length && invite.s === 'actpass' ? invite : 'code-damaged';
  } catch {
    return 'code-damaged';
  }
}

/** The answer code for an answer's reduced form and the guest's name, signed with `secret`. */
export async function writeAnswer(
  answer: ReducedDescription & { readonly n: string },
  secret: Uint8Array,
): Promise<string> {
  const w = new Writer();
  writeDescription(w, answer);
  w.str(cleanName(answer.n));
  const signed = w.done();
  return seal(
    ANSWER_PREFIX,
    new Writer()
      .raw(signed)
      .raw((await hmac(secret, signed)).subarray(0, 16))
      .done(),
  );
}

/** An answer read from its code (not yet checked against an invite), or why it was refused. */
export async function readAnswer(code: string): Promise<AnswerCode | CodeProblem> {
  const body = await open(code, ANSWER_PREFIX, INVITE_PREFIX);
  if (typeof body === 'string') return body;
  try {
    const r = new Reader(body);
    const description = readDescription(r);
    const n = cleanName(r.str());
    const signed = body.slice(0, r.at);
    const mac = r.raw(16);
    return r.at === body.length && description.s !== 'actpass'
      ? { ...description, n, signed, mac }
      : 'code-damaged';
  } catch {
    return 'code-damaged';
  }
}

/** Whether `answer` was made for the invite whose secret is `secret`. */
export async function answers(answer: AnswerCode, secret: Uint8Array): Promise<boolean> {
  return sameBytes((await hmac(secret, answer.signed)).subarray(0, 16), answer.mac);
}

/**
 * Resolves when a code can be made: the first candidate (with a relay configured, the first
 * relay candidate) plus 300 ms, capped at 1.5 s (2 s with STUN, 20 s with a relay). Gathering's
 * `complete` is ignored (it never comes with no ICE servers). When the cap comes with nothing
 * gathered and no relay, a computer that is offline gets no code at once; one that is online
 * waits for its first candidate (plus 300 ms) up to 30 s from the start, since a busy computer's
 * browser can take seconds to name its first address (B1505). Resolves with the number of
 * candidates gathered by then.
 *
 * @param peer - The connection, after its local description was set.
 * @param ice - What the configuration holds.
 * @param clock - The link's timers.
 * @param online - Whether the computer has a network ({@link isOnline} by default).
 */
export function waitForCodeTime(
  peer: PeerLike,
  ice: { readonly stun: boolean; readonly relay: boolean },
  clock: LinkClock,
  online: () => boolean = isOnline,
): Promise<number> {
  return new Promise((resolve) => {
    let gathered = 0;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      clock.clear(cap);
      if (soon !== undefined) clock.clear(soon);
      peer.removeEventListener('icecandidate', onCandidate);
      resolve(gathered);
    };
    let soon: unknown;
    const onCandidate = (event: Event) => {
      const candidate = (event as RTCPeerConnectionIceEvent).candidate;
      if (candidate === null || candidate === undefined || candidate.candidate === '') return;
      gathered++;
      if (soon === undefined && (!ice.relay || candidate.type === 'relay')) {
        soon = clock.set(finish, CODE_TIMES.afterFirst);
      }
    };
    const capMs = ice.relay
      ? CODE_TIMES.capWithRelay
      : ice.stun
        ? CODE_TIMES.capWithStun
        : CODE_TIMES.cap;
    let cap = clock.set(() => {
      // Nothing yet, but a network to gather on: the first candidate ends the wait as usual.
      if (gathered === 0 && !ice.relay && online()) {
        cap = clock.set(finish, CODE_TIMES.firstWhileOnline - capMs);
      } else {
        finish();
      }
    }, capMs);
    peer.addEventListener('icecandidate', onCandidate);
  });
}
