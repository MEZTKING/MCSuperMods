/**
 * Settings > **Working together** (ADR 0162 D2, E10; B1475) in `<msmHome>/together.json`, and the
 * ICE configuration a link starts with.
 *
 * @packageDocumentation
 */

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  TOGETHER_NAME_MAX,
  TOGETHER_RELAY_ADDRESS_MAX,
  TOGETHER_RELAY_USERNAME_MAX,
  type TogetherIceServer,
  type TogetherLinkConfig,
  type TogetherRelay,
  type TogetherSettingsPatch,
  type TogetherStunChoice,
} from '../../shared/together';
import { writeFileAtomic } from '../platform/node-platform';
import { TOGETHER_SETTINGS_FILE, TOGETHER_STUN_DEFAULT } from '../platform/together-facts';

/** The settings as kept (no password). */
export interface TogetherStoredSettings {
  name: string;
  stun: TogetherStunChoice;
  relay: TogetherRelay | null;
}

/** The settings of a new install: no name yet, the default STUN, no relay. */
export function defaultTogetherSettings(): TogetherStoredSettings {
  return { name: '', stun: 'default', relay: null };
}

/** Whether `text` holds a control character, which a name shown to others never needs. */
function hasControl(text: string): boolean {
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    if (code < 0x20 || (code >= 0x7f && code <= 0x9f)) return true;
  }
  return false;
}

/** A name as kept: trimmed, at most {@link TOGETHER_NAME_MAX} characters, no control characters. */
export function cleanTogetherName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (hasControl(trimmed) || [...trimmed].length > TOGETHER_NAME_MAX) return null;
  return trimmed;
}

// A host name (letters, digits, dots, hyphens), an IPv4 address or a bracketed IPv6 address, with
// an optional port.
const RELAY_HOST =
  /^(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*|\[[0-9A-Fa-f:.]{2,45}\])$/;

/** A relay address split into its host and port, or `null` when it is not one. */
export function parseRelayAddress(address: string): { host: string; port: number | null } | null {
  if (address.length === 0 || address.length > TOGETHER_RELAY_ADDRESS_MAX) return null;
  const match = /^(.*?)(?::(\d{1,5}))?$/.exec(address);
  if (match === null) return null;
  const host = match[1] as string;
  if (!RELAY_HOST.test(host)) return null;
  if (match[2] === undefined) return { host, port: null };
  const port = Number(match[2]);
  return port >= 1 && port <= 65_535 ? { host, port } : null;
}

/** A relay as kept, or `null` when it is not a whole one (an address and a user name). */
export function cleanTogetherRelay(value: unknown): TogetherRelay | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const { address, username, only } = value as Record<string, unknown>;
  if (typeof address !== 'string' || typeof username !== 'string') return null;
  const trimmedAddress = address.trim();
  const trimmedUser = username.trim();
  if (parseRelayAddress(trimmedAddress) === null) return null;
  if (trimmedUser === '' || trimmedUser.length > TOGETHER_RELAY_USERNAME_MAX) return null;
  if (hasControl(trimmedUser)) return null;
  return { address: trimmedAddress, username: trimmedUser, only: only === true };
}

/** The settings a file holds; anything unreadable keeps its default. */
export function cleanTogetherSettings(value: unknown): TogetherStoredSettings {
  const settings = defaultTogetherSettings();
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return settings;
  const record = value as Record<string, unknown>;
  const name = cleanTogetherName(record.name);
  return {
    name: name ?? settings.name,
    stun: record.stun === 'none' ? 'none' : 'default',
    relay: cleanTogetherRelay(record.relay),
  };
}

/** Why a change to the settings was refused. */
export type TogetherSettingsRefusal = 'relay' | 'name';

/** The settings after `patch`, or why it was refused (a relay not whole, a name not shown). */
export function applyTogetherPatch(
  current: TogetherStoredSettings,
  patch: TogetherSettingsPatch,
): TogetherStoredSettings | TogetherSettingsRefusal {
  let name = current.name;
  if (patch.name !== undefined) {
    const cleaned = cleanTogetherName(patch.name);
    if (cleaned === null) return 'name';
    name = cleaned;
  }
  let relay = current.relay;
  if (patch.relay !== undefined) {
    if (patch.relay === null) relay = null;
    else {
      const cleaned = cleanTogetherRelay(patch.relay);
      if (cleaned === null) return 'relay';
      relay = cleaned;
    }
  }
  return { name, stun: patch.stun ?? current.stun, relay };
}

/** The settings file's text: sorted keys, 2-space, a final line feed; defaults left out. */
export function togetherSettingsText(settings: TogetherStoredSettings): string {
  const stored: Record<string, unknown> = {};
  if (settings.name !== '') stored.name = settings.name;
  if (settings.relay !== null) {
    stored.relay = {
      address: settings.relay.address,
      only: settings.relay.only,
      username: settings.relay.username,
    };
  }
  stored.stun = settings.stun;
  const sorted = Object.fromEntries(Object.entries(stored).sort(([a], [b]) => (a < b ? -1 : 1)));
  return `${JSON.stringify(sorted, null, 2)}\n`;
}

/** Reads and writes `<msmHome>/together.json`. */
export interface TogetherSettingsStore {
  read(): Promise<TogetherStoredSettings>;
  write(settings: TogetherStoredSettings): Promise<void>;
}

/** The settings store over `<msmHome>/together.json`. */
export function createTogetherSettingsStore(msmHome: string): TogetherSettingsStore {
  const file = join(msmHome, TOGETHER_SETTINGS_FILE);
  return {
    async read() {
      try {
        return cleanTogetherSettings(JSON.parse(await readFile(file, 'utf8')));
      } catch {
        return defaultTogetherSettings();
      }
    },
    async write(settings) {
      await writeFileAtomic(file, new TextEncoder().encode(togetherSettingsText(settings)));
    },
  };
}

/** The relay's ICE server (D2 as found): `turn:` 3478 and `turns:` 5349, or `turn:` on its port. */
export function relayIceServer(relay: TogetherRelay, password: string): TogetherIceServer {
  const parsed = parseRelayAddress(relay.address);
  if (parsed === null) throw new Error('Not a relay address.');
  const urls =
    parsed.port === null
      ? [`turn:${parsed.host}:3478?transport=udp`, `turns:${parsed.host}:5349?transport=tcp`]
      : [
          `turn:${parsed.host}:${parsed.port}?transport=udp`,
          `turn:${parsed.host}:${parsed.port}?transport=tcp`,
        ];
  return { urls, username: relay.username, credential: password };
}

/**
 * A link's ICE configuration (D2 as found): none under the seam; STUN unless **None** or relay
 * only; the relay when whole; `'relay'` when only the relay may be used and it is not whole.
 */
export function togetherLinkConfig(
  settings: TogetherStoredSettings,
  password: string | null,
  options: { e2e: boolean; stunDefault?: string },
): TogetherLinkConfig | 'relay' {
  if (options.e2e) return { iceServers: [], iceTransportPolicy: 'all' };
  const relay = settings.relay;
  const whole = relay !== null && password !== null && password !== '';
  if (relay?.only === true) {
    if (!whole) return 'relay';
    return { iceServers: [relayIceServer(relay, password)], iceTransportPolicy: 'relay' };
  }
  const iceServers: TogetherIceServer[] = [];
  if (settings.stun === 'default') {
    iceServers.push({ urls: [options.stunDefault ?? TOGETHER_STUN_DEFAULT] });
  }
  if (whole) iceServers.push(relayIceServer(relay, password));
  return { iceServers, iceTransportPolicy: 'all' };
}
