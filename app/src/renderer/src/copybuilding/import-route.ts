/**
 * Import Structure…'s route to Copy a building (ADR 0145 D3; B1125): the plugin's importers in
 * the window keep the small structure files; a `.litematic`, `.schematic` or Bedrock
 * `.mcstructure` (B1147), and a `.nbt` or `.schem` over 1 MB or larger than one piece, go to
 * main's worker through the Copy a building dialog instead. A lazy chunk of its own, loaded when Import Structure… opens its file picker.
 *
 * @packageDocumentation
 */

import type { Target } from '@msm/plugin-api';
import { COPY_BUILDING_GIVEN_FILE_MAX_BYTES } from '../../../shared/copy-building';
import {
  type ImporterFileFilter,
  importerFor,
  type RegisteredImporter,
} from '../session/importers';
import { overOnePiece } from './dialog-model';

/** Files only Copy a building reads. */
export const BUILDING_EXTENSIONS = ['litematic', 'schematic', 'mcstructure'] as const;

/** A structure file larger than this goes to main without being opened here. */
export const LARGE_STRUCTURE_BYTES = 1024 * 1024;

type Picked = { name: string; data: Uint8Array };

/** Where a file goes: main, a look at its size first, or the window's importers. */
export function routeOf(name: string, bytes: number): 'main' | 'check' | 'importers' {
  const extension = name.slice(name.lastIndexOf('.') + 1).toLowerCase();
  if ((BUILDING_EXTENSIONS as readonly string[]).includes(extension)) return 'main';
  if (extension !== 'nbt' && extension !== 'schem') return 'importers';
  return bytes > LARGE_STRUCTURE_BYTES ? 'main' : 'check';
}

/** The picker's filters with Copy a building's files added to the first. */
export function withBuildingFilters(filters: readonly ImporterFileFilter[]): ImporterFileFilter[] {
  const [first, ...rest] = filters;
  const all = [...new Set([...(first?.extensions ?? []), ...BUILDING_EXTENSIONS])];
  return [
    { name: first?.name ?? 'All supported files', extensions: all },
    ...(first === undefined ? [] : rest),
  ];
}

/**
 * Splits picked files: the first that goes to main (with a sentence when it cannot be handed
 * over), the others main would take (one file at a time), and the rest for the importers. A file
 * to `check` is read by its importer here and goes to main when a structure in it is larger than
 * one piece.
 */
export async function splitImport(
  files: readonly Picked[],
  importers: readonly RegisteredImporter[],
  namespace: string,
  target: Target,
): Promise<{ main: (Picked & { tooLarge?: true }) | null; waiting: string[]; rest: Picked[] }> {
  const toMain: Picked[] = [];
  const rest: Picked[] = [];
  for (const file of files) {
    let route = routeOf(file.name, file.data.length);
    if (route === 'check') {
      route = 'importers';
      const entry = importerFor(importers, file.name);
      try {
        const result = await entry?.run({ name: file.name, bytes: file.data }, namespace, target);
        for (const element of result?.elements ?? []) {
          const size = (element.data as { size?: unknown }).size;
          if (Array.isArray(size) && overOnePiece(size as number[])) route = 'main';
        }
      } catch {
        // The importer says what is wrong when the file is imported.
      }
    }
    (route === 'main' ? toMain : rest).push(file);
  }
  const [first, ...others] = toMain;
  return {
    main:
      first === undefined
        ? null
        : first.data.length > COPY_BUILDING_GIVEN_FILE_MAX_BYTES
          ? { ...first, tooLarge: true }
          : first,
    waiting: others.map((file) => file.name),
    rest,
  };
}

/**
 * Imports the rest as before and says what happens to the file main takes: the Copy a building
 * dialog opens on From a file with it (or asks for it again when it is too large to hand over).
 */
export async function handOver(
  split: Awaited<ReturnType<typeof splitImport>>,
  importRest: (files: Picked[]) => Promise<{
    imported: readonly string[];
    problems: readonly { severity: string; message: string }[];
  }>,
): Promise<{ importOpen: string | null; file?: Picked; notice: string }> {
  const lines: string[] = [];
  if (split.rest.length > 0) {
    const result = await importRest(split.rest);
    lines.push(`Imported ${result.imported.length} other file(s).`);
    for (const problem of result.problems)
      if (problem.severity !== 'info') lines.push(problem.message);
  }
  if (split.waiting.length > 0) {
    lines.push(
      `Copy a building takes one file at a time: bring in ${split.waiting.join(', ')} after this one.`,
    );
  }
  const main = split.main as Picked & { tooLarge?: true };
  const importOpen = lines.length > 0 ? lines.join(' ') : null;
  if (main.tooLarge === true) {
    return {
      importOpen,
      notice: `${main.name} is too large to hand over from there: choose it again here.`,
    };
  }
  return {
    importOpen,
    file: { name: main.name, data: main.data },
    notice: `${main.name} is large or from another tool, so it comes in as a building made of pieces.`,
  };
}

/**
 * Import Structure…'s whole route, for `App.tsx`: when a picked file goes to main, imports the
 * rest, says so through `say`, and answers where the Copy a building dialog starts; `null` leaves
 * every file to the importers.
 */
export async function take(
  files: readonly Picked[],
  session: {
    importers: readonly RegisteredImporter[];
    target: Target;
    importFiles(files: Picked[], namespace: string): ReturnType<Parameters<typeof handOver>[1]>;
  },
  namespace: string,
  say: (text: string) => void,
): Promise<{ source: 'file'; file?: Picked; notice: string } | null> {
  const split = await splitImport(files, session.importers, namespace, session.target);
  if (split.main === null) return null;
  const { importOpen, ...start } = await handOver(split, (part) =>
    session.importFiles(part, namespace),
  );
  if (importOpen !== null) say(importOpen);
  return { source: 'file', ...start };
}
