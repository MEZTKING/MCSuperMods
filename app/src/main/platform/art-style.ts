/**
 * My style, kept by main (ADR 0140 D4): one style per user, across projects, in
 * `<msmHome>/art/my-style.json`, never in a project or in the renderer's storage.
 *
 * - **Read** gives the file's text exactly as it is on disk, after `parseArtStyle` has accepted
 *   it. A file the library refuses (hand-broken, not JSON, from a newer major version) is moved
 *   aside as `my-style.broken-<stamp>.json` beside it, never deleted, and the read answers no
 *   style and a notice in plain sentences; the notice stays until the style is next written or
 *   forgotten in this run, so Settings can show it.
 * - **Write** checks the text with `parseArtStyle` and stores `serialiseArtStyle`'s text
 *   through a temporary file and a rename, so a reader never sees half a file and the file is
 *   always in MSM's own layout (sorted keys, two-space indents). A refused text changes nothing.
 *   Writing the text of a saved style file gives the same bytes back (the layout is stable).
 * - **Forget** removes the file.
 *
 * The library's taste functions are pure and have no Node APIs; nothing else of the library
 * is used here.
 *
 * @packageDocumentation
 */

import { lstat, mkdir, readFile, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { minecraftArt } from '@msm/plugin-library';
import type { ArtStyleFile, ArtStylePlatform, ArtStyleWriteResult } from '../../shared/platform';

/** The folder below the MSM home that holds My style. */
export const ART_DIR = 'art';

/** My style's file name in {@link ART_DIR}. */
export const ART_STYLE_FILE = 'my-style.json';

/** The longest style file read (larger files are treated as broken). */
export const ART_STYLE_MAX_BYTES = 4 * 1024 * 1024;

/** What the service needs. */
export interface ArtStyleServiceOptions {
  /** The MSM home folder (`MSM_HOME` or `~/.msm`). */
  readonly msmHome: string;
  /** Writes a file through a temporary file and a rename (`node-platform.ts`). */
  writeFileAtomic(path: string, data: Uint8Array): Promise<void>;
  /** The time, for the broken file's name; defaults to now. */
  now?(): Date;
}

/** A stamp for a file name: `YYYY-MM-DD_HH-mm-ss` in UTC. */
function stamp(date: Date): string {
  return date.toISOString().slice(0, 19).replace('T', '_').replace(/:/g, '-');
}

function errorCode(error: unknown): string | undefined {
  return error !== null && typeof error === 'object' && 'code' in error
    ? String((error as { code: unknown }).code)
    : undefined;
}

/** The notice for a broken style file moved aside. */
export function brokenStyleNotice(movedTo: string | null, problems: readonly string[]): string {
  const where =
    movedTo === null
      ? 'MCSuperMods could not move it aside, so it is left where it was.'
      : `MCSuperMods put it aside as ${movedTo} and starts your style afresh.`;
  return [`Your style file could not be used. ${where}`, ...problems].join('\n');
}

/** My style's main side (ADR 0140 D4). */
export function createArtStyleService(options: ArtStyleServiceOptions): ArtStylePlatform {
  const dir = join(options.msmHome, ART_DIR);
  const path = join(dir, ART_STYLE_FILE);
  const now = options.now ?? (() => new Date());
  let notice: string | null = null;

  /** Moves the broken file aside; its new name, or `null` when it could not be moved. */
  async function moveAside(): Promise<string | null> {
    const base = `my-style.broken-${stamp(now())}`;
    for (let n = 1; n <= 50; n++) {
      const name = n === 1 ? `${base}.json` : `${base}-${n}.json`;
      const target = join(dir, name);
      try {
        await lstat(target);
        continue;
      } catch (error) {
        if (errorCode(error) !== 'ENOENT') return null;
      }
      try {
        await rename(path, target);
        return name;
      } catch {
        return null;
      }
    }
    return null;
  }

  async function read(): Promise<ArtStyleFile> {
    let bytes: Uint8Array;
    try {
      bytes = await readFile(path);
    } catch (error) {
      if (errorCode(error) === 'ENOENT') return { text: null, notice };
      const message = error instanceof Error ? error.message : String(error);
      return { text: null, notice: `Your style file could not be read: ${message}` };
    }
    // The file's text when the library accepts it, else the problems that refuse it.
    const checked = ((): readonly string[] | string => {
      if (bytes.byteLength > ART_STYLE_MAX_BYTES) return ['It is larger than a style file can be.'];
      let text: string;
      try {
        text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      } catch {
        return ['It is not text.'];
      }
      const parsed = minecraftArt.parseArtStyle(text);
      return parsed.ok ? text : parsed.problems;
    })();
    if (typeof checked === 'string') return { text: checked, notice };
    notice = brokenStyleNotice(await moveAside(), checked);
    return { text: null, notice };
  }

  async function write(text: string): Promise<ArtStyleWriteResult> {
    const parsed = minecraftArt.parseArtStyle(text);
    if (!parsed.ok) return { ok: false, problems: [...parsed.problems] };
    const stored = minecraftArt.serialiseArtStyle(parsed.style);
    await mkdir(dir, { recursive: true });
    await options.writeFileAtomic(path, new TextEncoder().encode(stored));
    notice = null;
    return { ok: true, text: stored };
  }

  async function forget(): Promise<void> {
    await rm(path, { force: true });
    notice = null;
  }

  return { read, write, forget };
}
