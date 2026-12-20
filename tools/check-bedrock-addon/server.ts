/**
 * The server check (`--server <folder>`, B1445): MSM's add-ons loaded by a real Bedrock Dedicated
 * Server the user downloaded themselves, after agreeing to Mojang's terms (the Minecraft EULA and
 * Privacy Policy). Local only: this module never downloads anything, and CI never runs it.
 *
 * Each add-on's two packs go into a fresh world's `behavior_packs/` and `resource_packs/` with the
 * world's pack lists written by `@msm/interop`'s `writeBedrockWorldPacks`, the same lists **Put it
 * in a Bedrock world…** writes. Several add-ons share a server start when their namespaces and
 * UUIDs differ; the server is started, stopped as soon as it says "Server started.", and every
 * warning and error of its log (the content log on the console) is given to the add-on whose
 * namespace, pack folder or UUID it names. Lines an empty world gives too are not counted. An
 * add-on with a line, or a batch with a line naming no add-on, is run again on its own, and that
 * run's lines are its answer.
 *
 * @packageDocumentation
 */

import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { access, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { BedrockAddonRecord } from '@msm/exporters/bedrock-addon';
import { writeBedrockWorldPacks } from '@msm/interop';
import { createNodeInstallFileSystem } from '@msm/interop/node';
import type { PackFiles } from './addon.ts';

/** The world the check makes and removes in the server's `worlds/` folder. */
export const CHECK_WORLD = 'msm-check';

/** How long one server start may take before it is stopped. */
export const SERVER_TIMEOUT_MS = 180_000;

/** How many add-ons share one server start. */
export const BATCH_SIZE = 20;

/** One line (or one multi-line message) of the server's log. */
export interface LogEntry {
  level: string;
  text: string;
}

/** A log line's start: `[2026-12-20 22:14:58:588 ERROR] text`. */
const LINE_START = /^\[\d{4}-\d{2}-\d{2} [\d:]+ ([A-Z]+)\] ?(.*)$/;

/**
 * The server's log as messages: each starts at a dated line, and the lines after it up to the
 * next dated line belong to it (blank lines dropped, the text trimmed).
 */
export function parseServerLog(text: string): LogEntry[] {
  const out: LogEntry[] = [];
  let current: { level: string; lines: string[] } | undefined;
  const flush = (): void => {
    if (current === undefined) return;
    const joined = current.lines
      .map((line) => line.trim())
      .filter((line) => line !== '')
      .join(' ');
    out.push({ level: current.level, text: joined });
    current = undefined;
  };
  for (const line of text.split(/\r?\n/)) {
    const match = LINE_START.exec(line);
    if (match !== null) {
      flush();
      current = { level: match[1] as string, lines: [match[2] as string] };
    } else if (current !== undefined) {
      current.lines.push(line);
    }
  }
  flush();
  return out;
}

/** Whether a message is a warning or an error. */
export function isProblem(entry: LogEntry): boolean {
  return entry.level === 'ERROR' || entry.level === 'WARN';
}

/** A message as compared with the empty world's: its level and text with spaces collapsed. */
export function lineKey(entry: LogEntry): string {
  return `${entry.level} ${entry.text.replace(/\s+/g, ' ').trim()}`;
}

/** One add-on as the server check places it. */
export interface ServerAddon {
  /** `sample`, `starter:<id>` or `example:<id>`. */
  key: string;
  /** The namespace every id of the add-on is in. */
  namespace: string;
  uuids: BedrockAddonRecord['uuids'];
  version: readonly [number, number, number];
  packs: { behaviour?: PackFiles; resources?: PackFiles };
}

/** The folder names an add-on's packs take in the world. */
export function packFolders(addon: ServerAddon): { behaviour: string; resources: string } {
  return { behaviour: `${addon.namespace}_bp`, resources: `${addon.namespace}_rp` };
}

/**
 * Four UUIDs made from a name, the same each run, so add-ons in one world do not share any
 * (version 4 form, as the exporter's own).
 */
export function uuidsFor(name: string): BedrockAddonRecord['uuids'] {
  const one = (role: string): string => {
    const hex = createHash('sha256').update(`${name}\u0000${role}`).digest('hex');
    const variant = ((Number.parseInt(hex[16] as string, 16) & 0x3) | 0x8).toString(16);
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
  };
  return {
    behaviour: one('behaviour'),
    behaviourData: one('behaviourData'),
    resources: one('resources'),
    resourcesModule: one('resourcesModule'),
  };
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Whether a message names an add-on: its namespace (`ns:` or `/ns/`), a pack folder or a UUID. */
export function names(entry: LogEntry, addon: ServerAddon): boolean {
  const folders = packFolders(addon);
  const ns = escapeRegExp(addon.namespace);
  const pattern = new RegExp(
    `(^|[^a-z0-9_])(${ns}[:/]|${escapeRegExp(folders.behaviour)}\\b|${escapeRegExp(folders.resources)}\\b)`,
    'i',
  );
  if (pattern.test(entry.text)) return true;
  const lower = entry.text.toLowerCase();
  return Object.values(addon.uuids).some((uuid) => lower.includes(uuid.toLowerCase()));
}

/** What one server start's log says, add-on by add-on. */
export interface Attributed {
  /** The warnings and errors naming each add-on, by key. */
  byAddon: Map<string, LogEntry[]>;
  /** Warnings and errors that name no add-on and that the empty world does not give. */
  unattributed: LogEntry[];
  /** The behaviour packs' UUIDs in the server's `Pack Stack` line, lower case. */
  stack: Set<string>;
}

const STACK_ID = /\(id: ([0-9a-fA-F-]{36})/g;

/**
 * Gives each warning and error to the add-ons it names; a message the empty world gives too
 * (`baseline`, by {@link lineKey}) is dropped.
 */
export function attribute(
  entries: readonly LogEntry[],
  addons: readonly ServerAddon[],
  baseline: ReadonlySet<string>,
): Attributed {
  const byAddon = new Map<string, LogEntry[]>(addons.map((addon) => [addon.key, []]));
  const unattributed: LogEntry[] = [];
  const stack = new Set<string>();
  for (const entry of entries) {
    if (entry.text.startsWith('Pack Stack')) {
      for (const match of entry.text.matchAll(STACK_ID))
        stack.add((match[1] as string).toLowerCase());
    }
    if (!isProblem(entry) || baseline.has(lineKey(entry))) continue;
    const named = addons.filter((addon) => names(entry, addon));
    if (named.length === 0) unattributed.push(entry);
    for (const addon of named) byAddon.get(addon.key)?.push(entry);
  }
  return { byAddon, unattributed, stack };
}

/** A made-up lock for the world lists' writer: the check's world is never open while it writes. */
const NO_LOCK = { platform: 'linux', readFile: async (): Promise<Uint8Array | null> => null };

/**
 * Makes the check's world afresh with the add-ons' packs in its pack folders and its two lists,
 * written by `@msm/interop`'s `writeBedrockWorldPacks` as **Put it in a Bedrock world…** does.
 *
 * @throws Error When a list could not be written.
 */
export async function putInWorld(worldDir: string, addons: readonly ServerAddon[]): Promise<void> {
  await rm(worldDir, { recursive: true, force: true });
  await mkdir(worldDir, { recursive: true });
  const fs = createNodeInstallFileSystem();
  for (const addon of addons) {
    const folders = packFolders(addon);
    for (const pack of ['behaviour', 'resources'] as const) {
      const files = addon.packs[pack];
      if (files === undefined) continue;
      const root = join(
        worldDir,
        pack === 'behaviour' ? 'behavior_packs' : 'resource_packs',
        folders[pack],
      );
      for (const [path, bytes] of files) {
        const at = join(root, ...path.split('/'));
        await mkdir(dirname(at), { recursive: true });
        await writeFile(at, bytes);
      }
    }
    const result = await writeBedrockWorldPacks(fs, {
      worldDir,
      ...(addon.packs.behaviour !== undefined
        ? { behaviour: { uuid: addon.uuids.behaviour, version: addon.version } }
        : {}),
      ...(addon.packs.resources !== undefined
        ? { resources: { uuid: addon.uuids.resources, version: addon.version } }
        : {}),
      backupDir: join(dirname(worldDir), `${CHECK_WORLD}-lists-backup`),
      lock: NO_LOCK,
    });
    if (!result.ok) throw new Error(`The world's pack lists: ${result.message}`);
  }
  await rm(join(dirname(worldDir), `${CHECK_WORLD}-lists-backup`), {
    recursive: true,
    force: true,
  });
}

/** The server's settings the check needs, over the user's own (put back afterwards). */
export const CHECK_PROPERTIES: Readonly<Record<string, string>> = {
  'level-name': CHECK_WORLD,
  'content-log-console-output-enabled': 'true',
  'content-log-level': 'info',
};

/** `server.properties` with `values` set: lines replaced in place, missing keys added at the end. */
export function withProperties(text: string, values: Readonly<Record<string, string>>): string {
  const left = new Map(Object.entries(values));
  const lines = text.split(/\r?\n/).map((line) => {
    const eq = line.indexOf('=');
    if (line.startsWith('#') || eq < 0) return line;
    const key = line.slice(0, eq).trim();
    const value = left.get(key);
    if (value === undefined) return line;
    left.delete(key);
    return `${key}=${value}`;
  });
  if (lines.at(-1) === '') lines.pop();
  for (const [key, value] of left) lines.push(`${key}=${value}`);
  return `${lines.join('\n')}\n`;
}

/** The server program in a folder, by platform. */
function serverProgram(folder: string): string {
  return join(folder, process.platform === 'win32' ? 'bedrock_server.exe' : 'bedrock_server');
}

/**
 * Checks the folder holds a server and the user's own `server.properties`.
 *
 * @throws Error In words when it does not.
 */
export async function checkServerFolder(folder: string): Promise<void> {
  for (const file of [serverProgram(folder), join(folder, 'server.properties')]) {
    try {
      await access(file);
    } catch {
      throw new Error(
        `${file} is missing: --server needs the folder of a Bedrock Dedicated Server you downloaded yourself.`,
      );
    }
  }
}

/**
 * Starts the server once, sends `stop` when it says "Server started." and answers everything it
 * printed. A start that does not finish in {@link SERVER_TIMEOUT_MS} is killed and rejected.
 */
export function runServerOnce(folder: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(serverProgram(folder), [], {
      cwd: folder,
      env: { ...process.env, LD_LIBRARY_PATH: folder },
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let out = '';
    let stopped = false;
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error(`The server did not start and stop within ${SERVER_TIMEOUT_MS / 1000} s.`));
    }, SERVER_TIMEOUT_MS);
    const take = (chunk: Buffer): void => {
      out += chunk.toString('utf8');
      if (!stopped && out.includes('Server started.')) {
        stopped = true;
        child.stdin.write('stop\n');
      }
    };
    child.stdout.on('data', take);
    child.stderr.on('data', take);
    child.on('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on('close', () => {
      clearTimeout(timer);
      if (!stopped) reject(new Error(`The server stopped before it started:\n${out.slice(-2000)}`));
      else resolve(out);
    });
  });
}

/** What the server said of one add-on. */
export interface ServerAddonResult {
  key: string;
  errors: LogEntry[];
  warnings: LogEntry[];
  /** Whether the behaviour pack was in the server's pack stack (true when it has none). */
  inStack: boolean;
}

/** What one target's server check found. */
export interface ServerCheck {
  /** Each add-on's answer, from the run it had alone when its batch's lines needed one. */
  results: ServerAddonResult[];
  /** How many times the server was started (the empty world first). */
  starts: number;
}

/** Runs the server with the add-ons in its world and answers its log, add-on by add-on. */
async function startWith(
  folder: string,
  addons: readonly ServerAddon[],
  baseline: ReadonlySet<string>,
): Promise<Attributed> {
  await putInWorld(join(folder, 'worlds', CHECK_WORLD), addons);
  return attribute(parseServerLog(await runServerOnce(folder)), addons, baseline);
}

/**
 * One add-on's answer from a start; `alone` when it was the only add-on in the world, so a line
 * naming no add-on is its too.
 */
function resultOf(addon: ServerAddon, attributed: Attributed, alone: boolean): ServerAddonResult {
  const lines = [
    ...(attributed.byAddon.get(addon.key) ?? []),
    ...(alone ? attributed.unattributed : []),
  ];
  return {
    key: addon.key,
    errors: lines.filter((line) => line.level === 'ERROR'),
    warnings: lines.filter((line) => line.level !== 'ERROR'),
    inStack:
      addon.packs.behaviour === undefined ||
      attributed.stack.has(addon.uuids.behaviour.toLowerCase()),
  };
}

/**
 * Loads the add-ons on the server in batches, then alone where a batch's lines need it. The
 * user's `server.properties` is put back, and the check's world removed, whatever happens.
 */
export async function checkOnServer(
  folder: string,
  addons: readonly ServerAddon[],
  options: { batchSize?: number; log?: (line: string) => void } = {},
): Promise<ServerCheck> {
  await checkServerFolder(folder);
  const propertiesPath = join(folder, 'server.properties');
  const original = await readFile(propertiesPath, 'utf8');
  const log = options.log ?? (() => {});
  let starts = 0;
  try {
    await writeFile(propertiesPath, withProperties(original, CHECK_PROPERTIES));
    starts++;
    const empty = await startWith(folder, [], new Set());
    const baseline = new Set(empty.unattributed.map(lineKey));
    log(`the empty world: ${baseline.size} warnings and errors of its own`);
    const results = new Map<string, ServerAddonResult>();
    const again: ServerAddon[] = [];
    const size = options.batchSize ?? BATCH_SIZE;
    for (let at = 0; at < addons.length; at += size) {
      const batch = addons.slice(at, at + size);
      starts++;
      const attributed = await startWith(folder, batch, baseline);
      log(`started with ${at + batch.length} of ${addons.length} add-ons`);
      for (const addon of batch) {
        const result = resultOf(addon, attributed, batch.length === 1);
        results.set(addon.key, result);
        const lines = result.errors.length + result.warnings.length;
        const unclear = attributed.unattributed.length > 0 || lines > 0 || !result.inStack;
        if (batch.length > 1 && unclear) again.push(addon);
      }
    }
    for (const addon of again) {
      starts++;
      results.set(addon.key, resultOf(addon, await startWith(folder, [addon], baseline), true));
    }
    return {
      results: addons.map((addon) => results.get(addon.key) as ServerAddonResult),
      starts,
    };
  } finally {
    await writeFile(propertiesPath, original);
    await rm(join(folder, 'worlds', CHECK_WORLD), { recursive: true, force: true });
  }
}
