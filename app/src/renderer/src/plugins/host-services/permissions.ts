/**
 * Permissions in the host (ADR 0137 D4, B842): what a plugin was granted, and the check every
 * host call passes before any service sees it. The check lives here, in the renderer's host,
 * never in the worker's bootstrap alone: the bootstrap only builds the calls.
 *
 * What counts as granted: the permissions the manifest declares, cut down to what the user
 * granted at install, which main reads from `<msmHome>/plugins.lock.json` and sends with the
 * bundle (`ExternalPluginBundle.granted`, B843). A folder copied in by hand was granted
 * nothing. A plugin can never be granted more than its manifest declares.
 *
 * @packageDocumentation
 */

import {
  HOST_CALL_PERMISSIONS,
  type HostCallName,
  isPermittedHost,
  type PluginCallErrorCode,
  type PluginPermission,
  type PluginPermissionCode,
} from '@msm/plugin-api';
import type { PluginManifest } from '../../../../shared/platform';

/** What one plugin may reach: permission codes, and the hosts of `network`. */
export interface GrantedPermissions {
  readonly codes: ReadonlySet<PluginPermissionCode>;
  /** The exact host names of the `network` permission. */
  readonly hosts: ReadonlySet<string>;
}

/** Nothing: a version 1 plugin, or a plugin whose user agreed to nothing. */
export const NO_PERMISSIONS: GrantedPermissions = Object.freeze({
  codes: new Set<PluginPermissionCode>(),
  hosts: new Set<string>(),
});

/** A permissions list (a manifest's, or what main says was granted) as codes and hosts. */
export function permissionsOf(list: readonly PluginPermission[] | undefined): GrantedPermissions {
  const codes = new Set<PluginPermissionCode>();
  const hosts = new Set<string>();
  for (const entry of list ?? []) {
    if (typeof entry === 'string') {
      codes.add(entry);
    } else if (entry !== null && typeof entry === 'object' && entry.code === 'network') {
      codes.add('network');
      for (const host of entry.hosts) if (isPermittedHost(host)) hosts.add(host);
    }
  }
  return { codes, hosts };
}

/** The permissions a manifest declares (version 1 declares none). */
export function declaredPermissions(manifest: PluginManifest): GrantedPermissions {
  return manifest.manifestVersion === 2 ? permissionsOf(manifest.permissions) : NO_PERMISSIONS;
}

/**
 * What a plugin may use: what its manifest declares, cut down to what main says the user
 * granted (`ExternalPluginBundle.granted`). `undefined` comes only from test doubles written
 * before B843, and lets the declaration stand.
 */
export function grantedPermissions(
  manifest: PluginManifest,
  granted?: readonly PluginPermission[] | GrantedPermissions,
): GrantedPermissions {
  const declared = declaredPermissions(manifest);
  if (granted === undefined) return declared;
  const agreed = Array.isArray(granted)
    ? permissionsOf(granted as readonly PluginPermission[])
    : (granted as GrantedPermissions);
  return {
    codes: new Set([...declared.codes].filter((code) => agreed.codes.has(code))),
    hosts: new Set([...declared.hosts].filter((host) => agreed.hosts.has(host))),
  };
}

/** A refused call: the code the worker is answered with and a sentence. */
export interface CallRefusal {
  code: PluginCallErrorCode;
  message: string;
}

/** Whether `name` is a host call of protocol 2. */
export function isHostCallName(name: unknown): name is HostCallName {
  return typeof name === 'string' && Object.hasOwn(HOST_CALL_PERMISSIONS, name);
}

/** The host of an `https:` URL, or `null` when it is not one. */
export function httpsHost(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' || parsed.username !== '' || parsed.password !== '') {
    return null;
  }
  return parsed.hostname;
}

/**
 * Checks one host call against what the plugin was granted: the call exists, its permission
 * was granted, and a `network.fetch` goes over `https:` to a host on the granted list (main's
 * broker checks the addresses again, B843). `null` lets the call through.
 */
export function checkHostCall(
  name: unknown,
  args: unknown,
  granted: GrantedPermissions,
): CallRefusal | null {
  if (!isHostCallName(name)) {
    return { code: 'plugin.unavailable', message: `The host has no call ${String(name)}.` };
  }
  const permission = HOST_CALL_PERMISSIONS[name];
  if (!granted.codes.has(permission)) {
    return {
      code: 'plugin.permission-denied',
      message: `${name} needs the permission ${permission}, which this plugin does not have.`,
    };
  }
  if (name === 'network.fetch') {
    const request = Array.isArray(args) ? (args[0] as { url?: unknown } | undefined) : undefined;
    const host = httpsHost(request?.url);
    if (host === null) {
      return {
        code: 'plugin.permission-denied',
        message: 'A plugin may only send https: requests, without a user name or password.',
      };
    }
    if (!granted.hosts.has(host)) {
      return {
        code: 'plugin.permission-denied',
        message: `${host} is not one of the sites this plugin may reach.`,
      };
    }
  }
  return null;
}

/** One refused call, for the inspector (ADR 0137 D11) and the tests. */
export interface DeniedCall {
  /** The call. */
  name: string;
  /** Why. */
  code: PluginCallErrorCode;
  /** When, from `Date.now()`. */
  at: number;
}

/** The refused calls of one plugin: counted by code, the last few kept. */
export class PermissionLog {
  readonly #counts = new Map<PluginCallErrorCode, number>();
  readonly #recent: DeniedCall[] = [];
  readonly #keep: number;

  /** @param keep - How many refused calls to keep (default 50). */
  constructor(keep = 50) {
    this.#keep = keep;
  }

  /** Records one refused call. */
  record(name: string, code: PluginCallErrorCode, at = Date.now()): void {
    this.#counts.set(code, (this.#counts.get(code) ?? 0) + 1);
    this.#recent.push({ name, code, at });
    if (this.#recent.length > this.#keep) this.#recent.shift();
  }

  /** How many calls were refused with `code`, or with any code. */
  count(code?: PluginCallErrorCode): number {
    if (code !== undefined) return this.#counts.get(code) ?? 0;
    let total = 0;
    for (const value of this.#counts.values()) total += value;
    return total;
  }

  /** The last refused calls, oldest first. */
  get recent(): readonly DeniedCall[] {
    return [...this.#recent];
  }
}
