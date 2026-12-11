/**
 * Where a built add-on's files go (ADR 0155 D8, D9; ADR 0145 D10's path rules; B1311): the
 * assembler gives files by path relative to the chosen place, and this lays them out under the
 * place the user chose in the save dialog. Pure: no files are touched here.
 *
 * - One `.mcaddon`: the user chose the file itself (its name may differ from the project's); the
 *   report goes beside it.
 * - Two `.mcpack` files or two folders: the user chose a folder; every file goes at its path
 *   under it, each pack folder written whole.
 *
 * Every path is checked to be a plain relative path that stays inside the chosen folder.
 *
 * @packageDocumentation
 */

import { basename, dirname, join, relative, sep } from 'node:path';
import type { BedrockAddonOutput } from '@msm/exporters/bedrock-addon';
import {
  BEDROCK_EXPORT_OUTPUT_MAX_BYTES,
  type BedrockExportWrittenFile,
} from '../../shared/bedrock-export';
import { isPackPath } from '../../shared/bedrock-export-contract';

/** One file to write. */
export interface BedrockWrite {
  /** The absolute path. */
  path: string;
  bytes: Uint8Array;
}

/** The writes of one add-on. */
export interface BedrockPlacement {
  /** The folder everything goes in. */
  dir: string;
  writes: BedrockWrite[];
  /**
   * Folders written whole (the two pack folders of the folders layout), by absolute path: each
   * replaces an earlier export of the same add-on, never anything else.
   */
  folders: string[];
  /** What is written next to the others, by its own name, sorted. */
  written: BedrockExportWrittenFile[];
  /** The `.mcaddon` written, for **Open in Minecraft**. */
  addon?: string;
  /** What **Show in folder** shows. */
  reveal: string;
}

/** Why the files cannot be laid out. */
export class BedrockPlacementRefused extends Error {
  readonly code: 'too-large' | 'failed';
  constructor(code: 'too-large' | 'failed', message: string) {
    super(message);
    this.name = 'BedrockPlacementRefused';
    this.code = code;
  }
}

/** Whether `path` is `dir` itself or inside it. */
function inside(dir: string, path: string): boolean {
  const rel = relative(dir, path);
  return rel !== '' && !rel.startsWith(`..${sep}`) && rel !== '..' && !rel.startsWith(sep);
}

/** The file a save dialog chose, with the `.mcaddon` ending when the name lacks it. */
export function addonPathOf(chosen: string, extension: string): string {
  return chosen.toLowerCase().endsWith(extension.toLowerCase()) ? chosen : `${chosen}${extension}`;
}

/**
 * Lays out an add-on's files under the chosen place.
 *
 * @param output - The layout the assembler wrote.
 * @param files - The assembler's files, by path relative to the chosen place.
 * @param chosen - The `.mcaddon` file the user chose (`mcaddon`), or the folder (otherwise).
 * @param extensions - The facts' endings of a `.mcaddon` and a `.mcpack`.
 * @throws BedrockPlacementRefused when a path is not plain or the add-on is too large.
 */
export function placeAddon(
  output: BedrockAddonOutput,
  files: readonly { path: string; bytes: Uint8Array }[],
  chosen: string,
  extensions: { addon: string; pack: string },
): BedrockPlacement {
  const addonExtension = extensions.addon;
  let total = 0;
  for (const file of files) {
    if (!isPackPath(file.path)) {
      throw new BedrockPlacementRefused(
        'failed',
        'The add-on names a file MCSuperMods will not write.',
      );
    }
    total += file.bytes.byteLength;
  }
  if (total > BEDROCK_EXPORT_OUTPUT_MAX_BYTES) {
    throw new BedrockPlacementRefused(
      'too-large',
      `This add-on comes to more than MCSuperMods writes (${BEDROCK_EXPORT_OUTPUT_MAX_BYTES / 1024 ** 3} GB).`,
    );
  }

  if (output === 'mcaddon') {
    const addonPath = addonPathOf(chosen, addonExtension);
    const dir = dirname(addonPath);
    const addons = files.filter((file) => file.path.endsWith(addonExtension));
    const others = files.filter((file) => !file.path.endsWith(addonExtension));
    const [addon] = addons;
    if (
      addon === undefined ||
      addons.length !== 1 ||
      others.some((file) => file.path.includes('/'))
    ) {
      throw new BedrockPlacementRefused('failed', 'The add-on was not made as one file.');
    }
    const writes: BedrockWrite[] = [{ path: addonPath, bytes: addon.bytes }];
    for (const file of others) writes.push({ path: join(dir, file.path), bytes: file.bytes });
    if (new Set(writes.map((write) => write.path)).size !== writes.length) {
      throw new BedrockPlacementRefused(
        'failed',
        'The add-on cannot have the same name as its report. Choose another name.',
      );
    }
    return {
      dir,
      writes,
      folders: [],
      written: writes
        .map((write) => ({ name: basename(write.path), bytes: write.bytes.byteLength }))
        .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)),
      addon: addonPath,
      reveal: addonPath,
    };
  }

  const dir = chosen;
  const writes: BedrockWrite[] = [];
  const tops = new Map<string, number>();
  const folders = new Set<string>();
  for (const file of files) {
    const path = join(dir, ...file.path.split('/'));
    if (!inside(dir, path)) {
      throw new BedrockPlacementRefused(
        'failed',
        'The add-on names a file MCSuperMods will not write.',
      );
    }
    const [top = file.path] = file.path.split('/');
    tops.set(top, (tops.get(top) ?? 0) + file.bytes.byteLength);
    if (file.path.includes('/')) folders.add(join(dir, top));
    writes.push({ path, bytes: file.bytes });
  }
  const written = [...tops]
    .map(([name, bytes]) => ({ name, bytes }))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const first = written.find(
    (entry) => folders.has(join(dir, entry.name)) || entry.name.endsWith(extensions.pack),
  );
  return {
    dir,
    writes,
    folders: [...folders].sort(),
    written,
    reveal: join(dir, first?.name ?? written[0]?.name ?? ''),
  };
}
