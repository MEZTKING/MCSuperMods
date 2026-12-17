/**
 * Settings > **Working together**'s model (ADR 0162 D2, E10; B1478): the page's words, the STUN
 * default's sentence made from main's `stunDefault` (`together-facts.ts`, so a changed answer to
 * question 10 is one place), and the checks of a relay before it goes to main. Main checks every
 * field again (`main/together/settings.ts`); nothing here contacts a relay or a STUN server.
 *
 * @packageDocumentation
 */

import type { TogetherRelay } from '../../../../shared/together';

/**
 * Main's limits (`shared/together.ts`: `TOGETHER_NAME_MAX`, `TOGETHER_RELAY_ADDRESS_MAX`,
 * `TOGETHER_RELAY_USERNAME_MAX`, `TOGETHER_RELAY_PASSWORD_MAX`), copied so this chunk does not
 * carry that module's sentences; a test holds them equal.
 */
export const TOGETHER_SETTINGS_LIMITS = { name: 40, address: 260, username: 128, password: 512 };

/** Every sentence and label the page shows (new user-facing words, B1478). */
export const TOGETHER_SETTINGS_WORDS = {
  heading: 'Working together',
  nameLabel: 'Your name for others',
  nameHint: 'Shown beside your changes to the people you work with.',
  nameSaved: 'Your name is saved.',
  nameRefused: 'That name cannot be shown to others.',
  findingLabel: 'Finding each other',
  findingDefault: 'A free address check',
  findingNone: 'None',
  noneSentence: 'Only the same network, a VPN you both use or your own relay will work.',
  relayLabel: 'A relay of your own',
  relayIntro:
    'A relay passes the connection through a computer you choose, for when the two computers cannot reach each other.',
  relayAddress: 'Address',
  relayUsername: 'User name',
  relayPassword: 'Password',
  passwordReplace: 'Saved; type a new one to replace it',
  relayOnly: 'Only through my relay',
  relayOnlyHint: 'Nothing goes straight between the two computers; it can be slower.',
  relaySave: 'Save relay',
  relayRemove: 'Remove',
  relayNone: 'No relay',
  relaySaved: 'Relay saved: ',
  passwordSaved: 'Password saved',
  passwordNone: 'No password saved',
  savedNotice: 'The relay is saved.',
  removedNotice: 'The relay is removed.',
  needsAddress: 'A relay needs an address.',
  needsLogin: 'A relay needs a user name and a password.',
  badAddress: 'That is not a relay address: write a name such as relay.example.org:3478.',
  noEncryption:
    'This computer cannot encrypt the password, so it cannot be kept. On Linux, a keyring such as GNOME Keyring fixes this.',
} as const;

/** The host of a `stun:host:port` address (`stun:` and the port left out). */
export function stunHost(address: string): string {
  return address.replace(/^stuns?:/i, '').replace(/(?::\d+)?(?:\?.*)?$/, '');
}

/**
 * What the default STUN server learns, in one sentence: "A free address check run by Cloudflare
 * tells each computer its public address and port; it sees nothing of your mod." (ADR 0162 D2
 * as found). A provider not known by name is named by its host, so a changed default stays one
 * place (`together-facts.ts`).
 */
export function stunSentence(address: string): string {
  const host = stunHost(address).toLowerCase();
  const who = /(?:^|\.)cloudflare\.com$/.test(host) ? 'run by Cloudflare' : `at ${host}`;
  return `A free address check ${who} tells each computer its public address and port; it sees nothing of your mod.`;
}

/** The relay fields as typed; `password` `''` keeps a saved one. */
export interface RelayFields {
  address: string;
  username: string;
  password: string;
  only: boolean;
}

/** A relay ready for main, or why not in words. */
export type RelayCheck =
  | { ok: true; relay: TogetherRelay; password: string | null }
  | { ok: false; message: string };

/** An address as main keeps it: trimmed, a `turn:` or `turns:` and `?transport=` left out. */
export function cleanRelayAddress(address: string): string {
  return address
    .trim()
    .replace(/^turns?:/i, '')
    .replace(/\?.*$/, '');
}

/**
 * Whether `address` (cleaned) looks like one main keeps: a host name, an IPv4 address or a
 * bracketed IPv6 address, with an optional port. Main checks it exactly (`parseRelayAddress`).
 */
export function isRelayAddress(address: string): boolean {
  const match =
    /^(?:[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?|\[[0-9A-Fa-f:.]+\])(?::(\d{1,5}))?$/.exec(
      address,
    );
  const port = Number(match?.[1] ?? 1);
  return (
    match !== null &&
    address.length <= TOGETHER_SETTINGS_LIMITS.address &&
    port >= 1 &&
    port < 65_536
  );
}

/**
 * Checks a relay before it is saved: an address, a user name and a password (typed now or saved
 * before). Chromium refuses a relay without both (ADR 0162 D2 as found), so the page refuses it
 * first, in words.
 */
export function checkRelay(fields: RelayFields, passwordSaved: boolean): RelayCheck {
  const W = TOGETHER_SETTINGS_WORDS;
  const address = cleanRelayAddress(fields.address);
  const username = fields.username.trim();
  const password = fields.password === '' ? null : fields.password;
  if (address === '') return { ok: false, message: W.needsAddress };
  if (!isRelayAddress(address)) return { ok: false, message: W.badAddress };
  if (
    username === '' ||
    username.length > TOGETHER_SETTINGS_LIMITS.username ||
    (password === null
      ? !passwordSaved
      : password.trim() === '' || password.length > TOGETHER_SETTINGS_LIMITS.password)
  ) {
    return { ok: false, message: W.needsLogin };
  }
  return { ok: true, relay: { address, username, only: fields.only }, password };
}
