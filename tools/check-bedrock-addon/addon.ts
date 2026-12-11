/**
 * An add-on as the checks read it: its two packs' files by path, found in a `.mcaddon` (packs as
 * `.mcpack` files or folders inside), two `.mcpack` files, two pack folders, or an export's
 * result. Each pack is known by its manifest's module type, not by its name.
 *
 * @packageDocumentation
 */

import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { BedrockAddonFacts } from '@msm/plugin-api';
import { unzipSync } from 'fflate';
import type { Pack } from './schemas.ts';

/** One pack's files by POSIX path inside the pack. */
export type PackFiles = Map<string, Uint8Array>;

/** A zip the add-on was read from, kept for the zip check. */
export interface AddonZip {
  name: string;
  bytes: Uint8Array;
}

/** An add-on read for checking. */
export interface Addon {
  packs: Partial<Record<Pack, PackFiles>>;
  /** The zips it was read from (the `.mcaddon` and the `.mcpack` files). */
  zips: AddonZip[];
  /** Files that belong to neither pack (other than MSM's report), and why. */
  stray: string[];
}

const decoder = new TextDecoder();

/** The pack a set of files is, by its manifest's first module type. */
function packOf(files: PackFiles, facts: BedrockAddonFacts): Pack | undefined {
  const manifest = files.get(facts.paths.manifest);
  if (manifest === undefined) return undefined;
  try {
    const json = JSON.parse(decoder.decode(manifest)) as { modules?: { type?: string }[] };
    const type = json.modules?.[0]?.type;
    return (['behaviour', 'resources'] as const).find(
      (pack) => facts.manifest.modules[pack] === type,
    );
  } catch {
    return undefined;
  }
}

/** Groups flat entries (`<folder>/<path>`) by their first folder. */
function byFolder(entries: Iterable<[string, Uint8Array]>): Map<string, PackFiles> {
  const folders = new Map<string, PackFiles>();
  for (const [path, bytes] of entries) {
    const slash = path.indexOf('/');
    if (slash < 0 || path.endsWith('/')) continue;
    const folder = path.slice(0, slash);
    let files = folders.get(folder);
    if (files === undefined) {
      files = new Map();
      folders.set(folder, files);
    }
    files.set(path.slice(slash + 1), bytes);
  }
  return folders;
}

/** Adds one set of pack files to the add-on, by its manifest. */
function addPack(addon: Addon, files: PackFiles, where: string, facts: BedrockAddonFacts): void {
  const pack = packOf(files, facts);
  if (pack === undefined) {
    addon.stray.push(`${where} has no manifest naming a behaviour or resource pack`);
  } else if (addon.packs[pack] !== undefined) {
    addon.stray.push(`${where} is a second ${pack} pack`);
  } else {
    addon.packs[pack] = files;
  }
}

/** The files of a `.mcpack` (a pack's files at the zip's root). */
function readMcpack(addon: Addon, name: string, bytes: Uint8Array, facts: BedrockAddonFacts): void {
  addon.zips.push({ name, bytes });
  const files: PackFiles = new Map();
  for (const [path, data] of Object.entries(unzipSync(bytes))) {
    if (!path.endsWith('/')) files.set(path, data);
  }
  addPack(addon, files, name, facts);
}

/** Reads the add-on from files by name (an export's result, or files read from disk). */
export function addonFromFiles(
  files: readonly { path: string; bytes: Uint8Array }[],
  facts: BedrockAddonFacts,
  report = 'MSM Bedrock report.txt',
): Addon {
  const addon: Addon = { packs: {}, zips: [], stray: [] };
  const ext = facts.paths.extensions;
  const loose: [string, Uint8Array][] = [];
  for (const file of files) {
    if (file.path === report) continue;
    if (file.path.endsWith(ext.addon)) {
      addon.zips.push({ name: file.path, bytes: file.bytes });
      const inside = Object.entries(unzipSync(file.bytes));
      const folders: [string, Uint8Array][] = [];
      for (const [path, bytes] of inside) {
        if (path.endsWith('/')) continue;
        if (path.endsWith(ext.pack) && !path.includes('/')) readMcpack(addon, path, bytes, facts);
        else folders.push([path, bytes]);
      }
      for (const [folder, packFiles] of byFolder(folders)) {
        addPack(addon, packFiles, `${file.path}: ${folder}/`, facts);
      }
      for (const [path] of folders) {
        if (!path.includes('/')) addon.stray.push(`${file.path}: ${path}`);
      }
    } else if (file.path.endsWith(ext.pack) && !file.path.includes('/')) {
      readMcpack(addon, file.path, file.bytes, facts);
    } else if (file.path.includes('/')) {
      loose.push([file.path, file.bytes]);
    } else {
      addon.stray.push(file.path);
    }
  }
  for (const [folder, packFiles] of byFolder(loose)) addPack(addon, packFiles, `${folder}/`, facts);
  return addon;
}

/** Every file under a folder, by POSIX path relative to it. */
async function walk(root: string, prefix = ''): Promise<{ path: string; bytes: Uint8Array }[]> {
  const out: { path: string; bytes: Uint8Array }[] = [];
  const entries = await readdir(join(root, prefix), { withFileTypes: true });
  for (const entry of entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
    const path = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
    if (entry.isDirectory()) out.push(...(await walk(root, path)));
    else if (entry.isFile())
      out.push({ path, bytes: new Uint8Array(await readFile(join(root, path))) });
  }
  return out;
}

/**
 * Reads an add-on from disk: a `.mcaddon`, `.mcpack` files, pack folders, or a folder holding
 * any of those (an export's folder).
 */
export async function readAddon(
  paths: readonly string[],
  facts: BedrockAddonFacts,
): Promise<Addon> {
  const files: { path: string; bytes: Uint8Array }[] = [];
  for (const path of paths) {
    const info = await stat(path);
    const name =
      path
        .split(/[\\/]/)
        .filter((part) => part !== '')
        .at(-1) ?? path;
    if (info.isDirectory()) {
      const inside = await walk(path);
      if (inside.some((file) => file.path === facts.paths.manifest)) {
        files.push(...inside.map((file) => ({ path: `${name}/${file.path}`, bytes: file.bytes })));
      } else {
        files.push(...inside);
      }
    } else {
      files.push({ path: name, bytes: new Uint8Array(await readFile(path)) });
    }
  }
  return addonFromFiles(files, facts);
}
