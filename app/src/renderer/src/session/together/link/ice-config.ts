/**
 * The connection's ICE configuration (ADR 0162 D2 as found, B1476): from the choices main
 * keeps in Settings > **Working together**, built each time someone invites or joins.
 *
 * - The address check (STUN): the default address main hands over, or **None**.
 * - **A relay of your own**: `turn:` over UDP and `turns:` over TCP at the address given, with
 *   its user name and password (Chromium refuses a relay without both, so one is never built);
 *   **Only through my relay** sets `iceTransportPolicy: 'relay'`.
 *
 * The password is in the window's memory only inside this configuration while a connection
 * lives. Nothing reads the configuration back (`getConfiguration()` shows it in clear), logs
 * it or sends it.
 *
 * @packageDocumentation
 */

/** The relay as Settings keeps it, with its password handed over by main for this link. */
export interface RelayChoice {
  /** `host`, `host:port`, or a `turn:` or `turns:` address. */
  readonly address: string;
  readonly username: string;
  readonly password: string;
  /** **Only through my relay**. */
  readonly only: boolean;
}

/** What the link is built with. */
export interface IceChoice {
  /** The STUN address to use (main's default), or `null` for **None**. */
  readonly stun: string | null;
  readonly relay?: RelayChoice | undefined;
}

/** A configuration and what it holds, for the time caps and the failure's words. */
export interface IcePlan {
  readonly config: RTCConfiguration;
  readonly stun: boolean;
  readonly relay: boolean;
  readonly relayOnly: boolean;
}

/** The configuration for `choice`, or `'relay-needs-login'` for a relay without both. */
export function iceConfig(choice: IceChoice): IcePlan | 'relay-needs-login' {
  const servers: RTCIceServer[] = [];
  if (choice.stun !== null && choice.stun !== '') servers.push({ urls: choice.stun });
  const relay = choice.relay;
  if (relay !== undefined && relay.address.trim() !== '') {
    if (relay.username === '' || relay.password === '') return 'relay-needs-login';
    servers.push({
      urls: relayUrls(relay.address),
      username: relay.username,
      credential: relay.password,
    });
  }
  const hasRelay = relay !== undefined && relay.address.trim() !== '';
  const relayOnly = hasRelay && relay.only;
  return {
    config: { iceServers: servers, ...(relayOnly ? { iceTransportPolicy: 'relay' as const } : {}) },
    stun: choice.stun !== null && choice.stun !== '',
    relay: hasRelay,
    relayOnly,
  };
}

/** The relay's addresses: `turn:` over UDP, and `turns:` over TCP when no port was given. */
export function relayUrls(address: string): string[] {
  const text = address.trim();
  if (/^turns?:/i.test(text)) return [text];
  if (/^(\[[^\]]+\]|[^:[\]]+):\d+$/.test(text)) return [`turn:${text}?transport=udp`];
  return [`turn:${text}:3478?transport=udp`, `turns:${text}:5349?transport=tcp`];
}
