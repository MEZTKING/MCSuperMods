/**
 * **Make a changed copy for my game** across the window and main (ADR 0151 R2 as amended after
 * the spike B1341; B1258): the types of the `changedJar:*` channels and the zod half of their
 * contract. The window sends the add-on's changes (files written whole and paths taken out,
 * worked out by `renderer/src/bring-in/changed-jar-plan.ts`); main hands the base and the
 * changes to the bring-in process, which writes the copy (`main/bring-in/changed-jar.ts`), and
 * puts a copy into a game folder with the original moved aside, or takes it out again.
 *
 * No path crosses to the window: game folders are named by ids main gives. The window gives the
 * add-on's own copy of the mod by its absolute path (the add-on's `original/` file, as **Change
 * this mod** opens it), or a Modrinth-pinned base by the SHA-512 and name it has in MSM's
 * download cache (fetched first by `onlinePacks:download`, which checks it; ADR 0151 F17,
 * B1350), and main checks it by its SHA-512 in the process.
 *
 * @packageDocumentation
 */

import { z } from 'zod';

/** The most files one copy writes or takes out. */
export const CHANGED_JAR_CHANGES_MAX = 20_000;
/** The largest file one change writes (the bring-in answer's cap). */
export const CHANGED_JAR_FILE_MAX_BYTES = 32 * 1024 * 1024;
/** The largest copy (the largest original Bring in keeps, ADR 0151 D7). */
export const CHANGED_JAR_MAX_BYTES = 256 * 1024 * 1024;
/** The most game folders listed. */
export const CHANGED_JAR_FOLDERS_MAX = 500;

/**
 * The mod an add-on changes, as the copy is made from it (D11): the add-on's own copy in
 * `original/` (an absolute path), with the SHA-512 it was brought in with; or the Modrinth-pinned
 * file in MSM's download cache, by the pin's SHA-512 and its file name (B1350).
 */
export type ChangedJarBase =
  | { original: { path: string; sha512: string } }
  | { download: { sha512: string; fileName: string } };

/** **Make a changed copy for my game**. */
export interface ChangedJarMakeRequest {
  base: ChangedJarBase;
  /** Files written whole, by their path in the jar (`assets/<ns>/…`, `data/<ns>/…`). */
  put: { path: string; bytes: Uint8Array }[];
  /** Paths taken out of the jar. */
  remove: string[];
}

/** Why a copy was not made. */
export type ChangedJarRefusal =
  | 'missing'
  | 'changed'
  | 'too-large'
  | 'zip64'
  | 'damaged'
  | 'unsupported'
  | 'not-allowed'
  | 'failed';

/** The copy, or the sentence why not. */
export type ChangedJarMakeAnswer =
  | {
      ok: true;
      /** `<original name>-changed.jar`. */
      fileName: string;
      bytes: Uint8Array;
      sha512: string;
      /** The mod's own file name, which Put it in my game moves aside. */
      baseFileName: string;
      counts: { copied: number; replaced: number; added: number; removed: number };
      /** Whether the mod was signed by its author (its signature files were left out). */
      signed: boolean;
    }
  | { ok: false; code: ChangedJarRefusal; reason: string };

/** A game folder a copy can go into, by an id main gave it. */
export interface ChangedJarFolder {
  id: string;
  name: string;
}

/** The game folders MSM found. */
export interface ChangedJarFolders {
  folders: ChangedJarFolder[];
}

/** **Put it in my game…**: the copy into a game folder, the base moved aside. */
export interface ChangedJarPutRequest {
  folderId: string;
  /** The copy as made. */
  fileName: string;
  bytes: Uint8Array;
  /** The mod's own file: its name, and its SHA-512 as brought in (found in `mods/` by it). */
  base: { fileName: string; sha512: string };
  /** The mod's name, for the words. */
  modName: string;
}

/** What Put it in my game did. */
export type ChangedJarPutAnswer =
  | {
      ok: true;
      folderName: string;
      /** Whether the mod's own file was in the game and is now in `mods/.msm-replaced/`. */
      movedAside: boolean;
    }
  | { ok: false; reason: string };

/** Where copies of one mod are in the user's games. */
export interface ChangedJarPlacedRequest {
  baseSha512: string;
}

/** One game holding a changed copy of the mod. */
export interface ChangedJarPlace {
  folderId: string;
  folderName: string;
  fileName: string;
  /** When the copy was put in (ISO 8601). */
  at: string;
}

/** The games holding a changed copy of the mod. */
export interface ChangedJarPlaced {
  places: ChangedJarPlace[];
}

/** **Put the original back** in one game. */
export interface ChangedJarPutBackRequest {
  folderId: string;
  baseSha512: string;
}

/** What Put the original back did. */
export type ChangedJarPutBackAnswer =
  | { ok: true; folderName: string }
  | { ok: false; reason: string };

/** **Save it as a file…** (the window shows it only where the licence allows sharing). */
export interface ChangedJarSaveRequest {
  fileName: string;
  bytes: Uint8Array;
}

/** Saved, cancelled, or the sentence why not. */
export type ChangedJarSaveAnswer = { ok: true; saved: boolean } | { ok: false; reason: string };

/** The window's side of the changed copy (`window.msm.changedJar`). */
export interface ChangedJarPlatform {
  make(request: ChangedJarMakeRequest): Promise<ChangedJarMakeAnswer>;
  folders(): Promise<ChangedJarFolders>;
  putInGame(request: ChangedJarPutRequest): Promise<ChangedJarPutAnswer>;
  placed(request: ChangedJarPlacedRequest): Promise<ChangedJarPlaced>;
  putBack(request: ChangedJarPutBackRequest): Promise<ChangedJarPutBackAnswer>;
  save(request: ChangedJarSaveRequest): Promise<ChangedJarSaveAnswer>;
}

// The zod half ------------------------------------------------------------------------------

/** A schema whose outward type is the hand-written interface `T`, checked by `inner`. */
function typed<T>(inner: z.ZodType): z.ZodType<T, T> {
  return z.custom<T>().superRefine((value, context) => {
    const result = inner.safeParse(value);
    if (result.success) return;
    for (const issue of result.error.issues) {
      context.addIssue({ code: 'custom', message: issue.message, path: [...issue.path] });
    }
  }) as z.ZodType<T, T>;
}

const bytesAtMost = (max: number) =>
  z.custom<Uint8Array>((value) => value instanceof Uint8Array && value.byteLength <= max, {
    message: 'Not bytes, or too many',
  });
const text = z.string().max(4096);
const count = z.number().int().min(0);
const sha512 = z.string().regex(/^[0-9a-f]{128}$/);
const folderId = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/);
/** A plain `.jar` file name, one segment. */
const jarName = z
  .string()
  .min(5)
  .max(255)
  .regex(/^[^/\\\0]+\.jar$/i)
  .refine((value) => !value.startsWith('.'), { message: 'Not a jar name' });
const absolutePath = z
  .string()
  .min(1)
  .max(4096)
  .refine((value) => !value.includes('\0'), { message: 'Not a path' });
/** A path inside the jar that a change may name: below `assets/` or `data/`, never a class. */
const changePath = z
  .string()
  .min(1)
  .max(1024)
  .refine(
    (value) =>
      /^(?:assets|data)\//.test(value) &&
      !value.includes('\\') &&
      !value.includes('\0') &&
      !value.toLowerCase().endsWith('.class') &&
      !value.split('/').some((part) => part === '' || part === '.' || part === '..'),
    { message: 'Not a path a changed copy changes' },
  );
const base = z.union([
  z.object({ original: z.object({ path: absolutePath, sha512 }).strict() }).strict(),
  z.object({ download: z.object({ sha512, fileName: jarName }).strict() }).strict(),
]);
const refusal = z.enum([
  'missing',
  'changed',
  'too-large',
  'zip64',
  'damaged',
  'unsupported',
  'not-allowed',
  'failed',
]);

/** The contract of every `changedJar:*` channel. */
export const changedJarContract = {
  make: {
    request: typed<ChangedJarMakeRequest>(
      z
        .object({
          base,
          put: z
            .array(
              z
                .object({ path: changePath, bytes: bytesAtMost(CHANGED_JAR_FILE_MAX_BYTES) })
                .strict(),
            )
            .max(CHANGED_JAR_CHANGES_MAX),
          remove: z.array(changePath).max(CHANGED_JAR_CHANGES_MAX),
        })
        .strict(),
    ),
    response: typed<ChangedJarMakeAnswer>(
      z.union([
        z
          .object({
            ok: z.literal(true),
            fileName: jarName,
            bytes: bytesAtMost(CHANGED_JAR_MAX_BYTES),
            sha512,
            baseFileName: jarName,
            counts: z
              .object({ copied: count, replaced: count, added: count, removed: count })
              .strict(),
            signed: z.boolean(),
          })
          .strict(),
        z.object({ ok: z.literal(false), code: refusal, reason: text }).strict(),
      ]),
    ),
  },
  folders: {
    request: z.undefined(),
    response: typed<ChangedJarFolders>(
      z
        .object({
          folders: z
            .array(z.object({ id: folderId, name: text }).strict())
            .max(CHANGED_JAR_FOLDERS_MAX),
        })
        .strict(),
    ),
  },
  putInGame: {
    request: typed<ChangedJarPutRequest>(
      z
        .object({
          folderId,
          fileName: jarName,
          bytes: bytesAtMost(CHANGED_JAR_MAX_BYTES),
          base: z.object({ fileName: jarName, sha512 }).strict(),
          modName: text,
        })
        .strict(),
    ),
    response: typed<ChangedJarPutAnswer>(
      z.union([
        z.object({ ok: z.literal(true), folderName: text, movedAside: z.boolean() }).strict(),
        z.object({ ok: z.literal(false), reason: text }).strict(),
      ]),
    ),
  },
  placed: {
    request: typed<ChangedJarPlacedRequest>(z.object({ baseSha512: sha512 }).strict()),
    response: typed<ChangedJarPlaced>(
      z
        .object({
          places: z
            .array(
              z
                .object({ folderId, folderName: text, fileName: jarName, at: z.string().max(64) })
                .strict(),
            )
            .max(CHANGED_JAR_FOLDERS_MAX),
        })
        .strict(),
    ),
  },
  putBack: {
    request: typed<ChangedJarPutBackRequest>(z.object({ folderId, baseSha512: sha512 }).strict()),
    response: typed<ChangedJarPutBackAnswer>(
      z.union([
        z.object({ ok: z.literal(true), folderName: text }).strict(),
        z.object({ ok: z.literal(false), reason: text }).strict(),
      ]),
    ),
  },
  save: {
    request: typed<ChangedJarSaveRequest>(
      z.object({ fileName: jarName, bytes: bytesAtMost(CHANGED_JAR_MAX_BYTES) }).strict(),
    ),
    response: typed<ChangedJarSaveAnswer>(
      z.union([
        z.object({ ok: z.literal(true), saved: z.boolean() }).strict(),
        z.object({ ok: z.literal(false), reason: text }).strict(),
      ]),
    ),
  },
} as const;
