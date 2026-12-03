/**
 * The words of Settings > Plugins and the question before install (ADR 0137 D4, D14): one
 * sentence per permission, the extra line when a plugin can read the mod and use the internet,
 * and what each contribution point adds, in plain words. Codes and hosts in full belong under
 * More options; the sentences name a site by its short name ("example.com").
 *
 * @packageDocumentation
 */

import type {
  AppPointName,
  ContentCapability,
  PluginPermission,
  PluginPermissionCode,
} from '@msm/plugin-api';

/** One sentence per permission (ADR 0137 D4); `network` takes the sites, {@link networkSentence}. */
export const PERMISSION_SENTENCES: Readonly<
  Record<Exclude<PluginPermissionCode, 'network'>, string>
> = Object.freeze({
  'project:read': 'See everything in the mod you have open',
  'assets:read': "See your mod's pictures, sounds and models",
  'project:write': 'Change your mod. Every change can be undone',
  'files:pick': 'Read or save a file you choose',
  'clipboard:write': 'Copy things for you to paste',
  storage: 'Remember its own settings',
  'ai:tools': 'Give the AI helper new skills',
  'game:hooks': 'Run when you export or press Play',
});

/** What a plugin that asks for nothing may do. */
export const NOTHING_MORE = 'Nothing more than adding things to your mods.';

/**
 * The short name of a site ("example.com" for "api.example.com"): its last two labels, or three
 * when the second to last is a short second-level name such as "co" in "example.co.uk".
 */
export function siteName(host: string): string {
  const labels = host.toLowerCase().replace(/\.$/, '').split('.');
  if (labels.length <= 2) return labels.join('.');
  const second = labels[labels.length - 2] ?? '';
  const top = labels[labels.length - 1] ?? '';
  const keep = top.length === 2 && second.length <= 3 ? 3 : 2;
  return labels.slice(-keep).join('.');
}

/** The distinct short names of `hosts`, in their order. */
export function siteNames(hosts: readonly string[]): string[] {
  return [...new Set(hosts.map(siteName))];
}

/** "a", "a and b", "a, b and c". */
export function joinWords(words: readonly string[]): string {
  if (words.length <= 1) return words[0] ?? '';
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

/** "Send and get things from example.com" (ADR 0137 D4). */
export function networkSentence(hosts: readonly string[]): string {
  const sites = siteNames(hosts);
  return sites.length === 0
    ? 'Send and get things on the internet'
    : `Send and get things from ${joinWords(sites)}`;
}

/** The code of a permission. */
export function permissionCode(permission: PluginPermission): PluginPermissionCode {
  return typeof permission === 'string' ? permission : permission.code;
}

/** The hosts a list of permissions names, in order, without repeats. */
export function permissionHosts(permissions: readonly PluginPermission[]): string[] {
  const hosts: string[] = [];
  for (const permission of permissions) {
    if (typeof permission === 'string') continue;
    for (const host of permission.hosts) if (!hosts.includes(host)) hosts.push(host);
  }
  return hosts;
}

/** One line of "What it may do". */
export interface PermissionLine {
  /** The permission's code (shown only under More options), or `send` for the combined line. */
  code: PluginPermissionCode | 'send';
  /** The sentence, in plain words. */
  text: string;
}

/** The sentence of one permission. */
export function permissionSentence(permission: PluginPermission): string {
  return typeof permission === 'string'
    ? PERMISSION_SENTENCES[permission]
    : networkSentence(permission.hosts);
}

/**
 * "It can send what is in your mod to example.com." when a plugin may read the mod (or its
 * pictures and sounds) and use the internet; `null` otherwise.
 */
export function sendLine(permissions: readonly PluginPermission[]): string | null {
  const codes = new Set(permissions.map(permissionCode));
  if (!codes.has('network') || !(codes.has('project:read') || codes.has('assets:read'))) {
    return null;
  }
  const sites = siteNames(permissionHosts(permissions));
  return sites.length === 0
    ? 'It can send what is in your mod to the internet.'
    : `It can send what is in your mod to ${joinWords(sites)}.`;
}

/**
 * The lines of "What it may do", in the order of ADR 0137 D4's table, then the combined line;
 * empty when the plugin asks for nothing.
 */
export function permissionLines(permissions: readonly PluginPermission[]): PermissionLine[] {
  const order = Object.keys(PERMISSION_SENTENCES) as PluginPermissionCode[];
  order.splice(3, 0, 'network');
  const sorted = [...permissions].sort(
    (a, b) => order.indexOf(permissionCode(a)) - order.indexOf(permissionCode(b)),
  );
  const lines: PermissionLine[] = sorted.map((permission) => ({
    code: permissionCode(permission),
    text: permissionSentence(permission),
  }));
  const send = sendLine(permissions);
  if (send !== null) lines.push({ code: 'send', text: send });
  return lines;
}

/** A permission as More options shows it: its code, and the hosts in full for `network`. */
export function permissionDetail(permission: PluginPermission): string {
  return typeof permission === 'string'
    ? permission
    : `${permission.code}: ${permission.hosts.join(', ')}`;
}

/** What each point a plugin declares adds, in plain words ("What it adds"). */
export const CAPABILITY_WORDS: Readonly<Record<ContentCapability | AppPointName, string>> =
  Object.freeze({
    elementKinds: 'New kinds of things to make',
    elementTemplates: 'Things to add to your mod',
    projectStarters: 'Ready-made mods to begin with',
    examples: 'Examples',
    validators: 'Checks that find things to fix',
    exporters: 'Ways to export your mod',
    importers: 'Ways to bring files in',
    commands: 'Commands',
    shortcuts: 'Keyboard shortcuts',
    homeRows: 'A row on Home',
    settingsPages: 'A page in Settings',
    studioLayouts: 'Studios for its things',
    studioSections: 'Parts of Studios',
    views: 'Panels and windows',
    liveViews: 'Live previews',
    fixes: 'Fixes in Things to fix',
    aiTools: 'Skills for the AI helper',
    themes: 'Colour themes',
    tryItTools: 'Tools in Try it',
    exportSteps: 'Steps when you export',
    hooks: 'Actions when you export or press Play',
    text: 'Its words in other languages',
  });

/** The "What it adds" lines of a manifest's `capabilities`, without repeats. */
export function capabilityLines(capabilities: readonly string[]): string[] {
  const out: string[] = [];
  for (const capability of capabilities) {
    const words = (CAPABILITY_WORDS as Record<string, string>)[capability];
    if (words !== undefined && !out.includes(words)) out.push(words);
  }
  return out;
}
