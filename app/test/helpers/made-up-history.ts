/**
 * MSM's own made-up mods for the history store's tests (B1276): a project folder with
 * `msm.project.json`, element files and pictures written by hand, the files the window would
 * send, and a snapshot of a folder for "nothing else was written".
 */

import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';
import { stableStringify } from '@msm/core';
import type { HistoryContentFile } from '../../src/shared/history';

const encoder = new TextEncoder();

/** A made-up mod in memory: its project file, elements and assets by project-relative path. */
export interface MadeUpMod {
  project: Record<string, unknown>;
  content: Map<string, string>;
  assets: Map<string, Uint8Array>;
}

/** The kind-folders the window would name for the made-up kinds. */
export const MADE_UP_KIND_FOLDERS: Record<string, string> = {
  recipe: 'minecraft:recipe',
  'msm/block': 'msm:block',
  'msm/item': 'msm:item',
};

/** A small mod: two blocks, an item, a recipe, two pictures and a sound. */
export function smallMod(name = 'Ruby Mod'): MadeUpMod {
  const content = new Map<string, string>();
  const element = (id: string, data: Record<string, unknown>) =>
    stableStringify({ data, formatVersion: 1, id } as never);
  content.set(
    'content/ruby/msm/block/ruby_block.json',
    element('ruby:ruby_block', { hardness: 3 }),
  );
  content.set('content/ruby/msm/block/ruby_ore.json', element('ruby:ruby_ore', { hardness: 2 }));
  content.set('content/ruby/msm/item/ruby.json', element('ruby:ruby', { stack: 64 }));
  content.set(
    'content/ruby/recipe/ruby_block.json',
    element('ruby:ruby_block', { result: 'ruby:ruby_block' }),
  );
  const assets = new Map<string, Uint8Array>();
  assets.set('assets/ruby/textures/block/ruby_block.png', pseudoBytes('ruby_block', 600));
  assets.set('assets/ruby/textures/item/ruby.png', pseudoBytes('ruby', 400));
  assets.set('assets/ruby/sounds/ruby_chime.ogg', pseudoBytes('chime', 2000));
  return {
    project: {
      formatVersion: 1,
      name,
      namespaces: ['ruby'],
      plugins: [],
      settings: {},
      targets: ['mc-26.3'],
    },
    content,
    assets,
  };
}

/** A large mod: `elements` element files and `pictures` pictures of a few KB. */
export function largeMod(elements: number, pictures: number): MadeUpMod {
  const mod = smallMod('Big Mod');
  mod.content.clear();
  mod.assets.clear();
  for (let i = 0; i < elements; i++) {
    const folder = i % 2 === 0 ? 'msm/block' : 'msm/item';
    mod.content.set(
      `content/ruby/${folder}/thing_${i}.json`,
      stableStringify({
        data: { hardness: i % 7, name: `Thing ${i}`, tags: ['a', 'b', 'c'], weight: i },
        formatVersion: 1,
        id: `ruby:thing_${i}`,
      } as never),
    );
  }
  for (let i = 0; i < pictures; i++) {
    mod.assets.set(`assets/ruby/textures/block/thing_${i}.png`, pseudoBytes(`picture ${i}`, 4096));
  }
  return mod;
}

/** Deterministic bytes that do not compress to nothing. */
export function pseudoBytes(seed: string, length: number): Uint8Array {
  const out = new Uint8Array(length);
  let block = createHash('sha256').update(seed).digest();
  for (let at = 0; at < length; at += block.length) {
    out.set(block.subarray(0, Math.min(block.length, length - at)), at);
    block = createHash('sha256').update(block).digest();
  }
  return out;
}

/** The project file's bytes as save writes them. */
export function projectBytes(mod: MadeUpMod): Uint8Array {
  return encoder.encode(stableStringify(mod.project as never));
}

/** The files the window sends with `record`: the project file and every element file. */
export function contentFiles(mod: MadeUpMod): HistoryContentFile[] {
  const files: HistoryContentFile[] = [{ path: 'msm.project.json', bytes: projectBytes(mod) }];
  for (const [path, text] of mod.content) files.push({ path, bytes: encoder.encode(text) });
  return files;
}

/** Writes the mod into a folder as save and the asset writers would. */
export async function writeMod(root: string, mod: MadeUpMod): Promise<void> {
  const put = async (path: string, bytes: Uint8Array) => {
    const abs = join(root, ...path.split('/'));
    await mkdir(dirname(abs), { recursive: true });
    await writeFile(abs, bytes);
  };
  await put('msm.project.json', projectBytes(mod));
  for (const [path, text] of mod.content) await put(path, encoder.encode(text));
  for (const [path, bytes] of mod.assets) await put(path, bytes);
}

/**
 * Every file and folder under `root` with its size, time and hash, by `/`-joined relative path,
 * leaving out the folder `skip` (relative, for example `.msm/history`).
 */
export async function snapshot(root: string, skip?: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const visit = async (dir: string): Promise<void> => {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const abs = join(dir, entry.name);
      const rel = relative(root, abs).split(sep).join('/');
      if (skip !== undefined && (rel === skip || rel.startsWith(`${skip}/`))) continue;
      if (entry.isDirectory()) {
        out.set(`${rel}/`, 'dir');
        await visit(abs);
      } else {
        const info = await stat(abs);
        const hash = createHash('sha1')
          .update(await readFile(abs))
          .digest('hex');
        out.set(rel, `${info.size}:${info.mtimeMs}:${hash}`);
      }
    }
  };
  await visit(root);
  return out;
}
