/**
 * Why a brought-in file is **kept as is** or **left out** (ADR 0151 D4, D6), in plain words. The
 * words are the census's (B1237, `docs/reference/spikes/b1237/README.md`, "What the later briefs
 * must do differently" and C2's owners): a folder read by OptiFine or another named program, a
 * folder of a mod's own below its namespace, a mod's icon, a file Minecraft does not read, and
 * for a file MSM thinks is wrong, the cause the census sampled most (a mod's own type, an older
 * Minecraft's form). No id or path appears in the words but a namespace, which is the pack's own
 * name for its things. Pure.
 *
 * @packageDocumentation
 */

import type { SchemaProblem } from '@msm/schemas';
import { words } from '../minecraft-files/groups';
import { PLAIN_PROBLEMS } from '../session/plain-problems';

/** Why a file is kept as is. */
export type KeptReasonId =
  /** OptiFine's folders (`optifine/`, and its older `mcpatcher/`). */
  | 'optifine'
  /** A folder another named program reads (`emf/`, `optigui/`, `polytone/` and the rest). */
  | 'read-by'
  /** A folder of its own below a namespace that is not Minecraft's. */
  | 'mod-folder'
  /** A picture straight below `assets/<namespace>/` in a mod. */
  | 'mod-icon'
  /** A licence, readme or credits file at the pack's root. */
  | 'root-file'
  /** Any other file no kind or asset folder places. */
  | 'not-read'
  /** A file of an overlay for another version of Minecraft. */
  | 'other-version'
  /** D6 cause 5: a type a mod's code registers (`schema.unknown-dispatch-key`). */
  | 'mod-type'
  /** D6 cause 3: an older Minecraft's form (`schema.missing-discriminator`). */
  | 'older-form'
  /** D6: any other problem; the words are the first problem's sentence. */
  | 'problem'
  /** Not JSON, even read leniently. */
  | 'not-json'
  /** An id Minecraft does not accept (census cause 10). */
  | 'bad-name'
  /**
   * Another file of the pack took the same id first in an id space this file's kind shares
   * (ADR 0156 D8): files of different kinds share a name freely, so a single pack never has one.
   */
  | 'same-name'
  /** MSM could not read the file as its kind (a structure template the reader refused). */
  | 'cannot-read';

/** A kept file's reason. */
export interface KeptReason {
  readonly id: KeptReasonId;
  /** The reason in plain words. */
  readonly words: string;
}

/** Why a file is left out. */
export type LeftOutReasonId =
  /** `__MACOSX/`, `.DS_Store`, `Thumbs.db`, `desktop.ini`. */
  | 'junk'
  /** Beside the pack's own folder in the archive. */
  | 'outside'
  /** An archive inside (a mod's `META-INF/jars/`): listed, never opened. */
  | 'nested'
  /** Larger than the reader reads. */
  | 'too-large'
  /** A mod's code and the files beside it, outside `assets/` and `data/`: they stay with the jar. */
  | 'with-the-mod'
  /** A base file the overlay for the chosen version replaces. */
  | 'overlay-replaced'
  /** A file in an older folder whose newer folder holds the same file. */
  | 'older-copy';

/** A left-out file's reason. */
export interface LeftOutReason {
  readonly id: LeftOutReasonId;
  readonly words: string;
}

/**
 * The programs that read a folder Minecraft does not, by the folder's name below a namespace
 * (the census's C2, with the folders it met once or twice).
 */
const READ_BY: Readonly<Record<string, string>> = {
  optigui: 'OptiGUI',
  emf: 'Entity Model Features',
  etf: 'Entity Texture Features',
  polytone: 'Polytone',
  celestial: 'Celestial',
  fabricskyboxes: 'FabricSkyboxes',
  citresewn: 'CIT Resewn',
  continuity: 'Continuity',
  animatica: 'Animatica',
  lambdynlights: 'LambDynamicLights',
};

/** OptiFine's folders. */
const OPTIFINE_FOLDERS: ReadonlySet<string> = new Set(['optifine', 'mcpatcher']);

const LEFT_OUT_WORDS: Readonly<Record<LeftOutReasonId, string>> = {
  junk: 'Left behind by a computer’s file browser: not part of the pack.',
  outside: 'Beside the pack’s own folder, not inside it.',
  nested: 'An archive inside: listed, never opened.',
  'too-large': 'Too large for MCSuperMods to read.',
  'with-the-mod': 'Part of the mod’s code: it stays with the mod.',
  'overlay-replaced': 'The pack’s own copy for this version of Minecraft takes its place.',
  'older-copy': 'An older copy of a file that comes in from its newer folder.',
};

/** The reason a file is left out. */
export function leftOutReason(id: LeftOutReasonId): LeftOutReason {
  return { id, words: LEFT_OUT_WORDS[id] };
}

const FIXED_WORDS: Readonly<
  Record<
    Exclude<KeptReasonId, 'read-by' | 'mod-folder' | 'mod-type' | 'problem' | 'same-name'>,
    string
  >
> = {
  optifine: 'Read by OptiFine, not by Minecraft.',
  'mod-icon': 'The mod’s icon.',
  'root-file': 'Kept at the top of the pack, so its notice goes wherever the pack goes.',
  'not-read': 'A file Minecraft does not read.',
  'other-version': 'For another version of Minecraft: kept so the pack still works there.',
  'older-form': 'Written for an older Minecraft.',
  'not-json': 'Not written in a form Minecraft can read.',
  'bad-name': 'Its name has letters Minecraft does not accept, so the game skips it too.',
  'cannot-read': 'MCSuperMods could not read it, so it is kept as it is.',
};

/** A kept reason whose words need nothing more than its id. */
export function keptReason(
  id: Exclude<KeptReasonId, 'read-by' | 'mod-folder' | 'mod-type' | 'problem' | 'same-name'>,
): KeptReason {
  return { id, words: FIXED_WORDS[id] };
}

/**
 * Why a file is kept when another file of the pack took its id first and the two kinds' id
 * spaces meet (ADR 0156 D8): the words say which thing has the name. `holderKindId` is the kind
 * of the file that took it.
 */
export function sameNameReason(holderKindId: string): KeptReason {
  return {
    id: 'same-name',
    words: `The pack’s ${kindWordsOf(holderKindId)} has the same name, and the two cannot share one: this one is kept as it is.`,
  };
}

/**
 * Why a file no kind or asset folder places is kept, from where it is: `folder` is its first
 * folder below `<root>/<namespace>/` (`''` for a file straight below the namespace), `namespace`
 * the namespace, `isMod` whether the thing brought in is a mod; {@link keptReason}`('not-read')`
 * when the folder says nothing more than that Minecraft does not read it.
 */
export function keptReasonOfFolder(
  namespace: string,
  folder: string,
  name: string,
  isMod: boolean,
): KeptReason {
  if (OPTIFINE_FOLDERS.has(folder)) return keptReason('optifine');
  const reader = READ_BY[folder];
  if (reader !== undefined) return { id: 'read-by', words: `Read by ${reader}, not by Minecraft.` };
  if (folder === '') {
    return isMod && name.toLowerCase().endsWith('.png')
      ? keptReason('mod-icon')
      : keptReason('not-read');
  }
  if (namespace !== 'minecraft') {
    return { id: 'mod-folder', words: `Read by the mod that owns “${namespace}”.` };
  }
  return keptReason('not-read');
}

/** The names of a licence, readme or credits file at a pack's root. */
const ROOT_NOTICE = /^(licen[cs]e|copying|readme|credits|authors|notice)([._-]|$)/i;

/** Whether a file at a pack's root is a notice to keep with the pack (D4). */
export function isRootNotice(name: string): boolean {
  return ROOT_NOTICE.test(name);
}

/** The value at an RFC 6901 pointer, or `undefined`. */
function valueAt(data: unknown, pointer: string): unknown {
  if (pointer === '') return data;
  let at: unknown = data;
  for (const raw of pointer.slice(1).split('/')) {
    const key = raw.replaceAll('~1', '/').replaceAll('~0', '~');
    if (typeof at !== 'object' || at === null) return undefined;
    at = (at as Record<string, unknown>)[key];
  }
  return at;
}

/** The namespace of a type a problem names (`create:crushing` is `create`), from the data. */
function dispatchNamespace(problem: SchemaProblem, data: unknown, fallback: string): string {
  const candidates = [valueAt(data, problem.path), valueAt(data, `${problem.path}/type`)];
  for (const value of candidates) {
    if (typeof value === 'string' && value.includes(':')) {
      const namespace = value.slice(0, value.indexOf(':')).replace(/^#/, '');
      if (namespace !== '' && namespace !== 'minecraft') return namespace;
    }
  }
  return fallback;
}

/** How a validated file comes in (ADR 0151 D6 as amended after the census). */
export type ProblemVerdict =
  /** No errors: an element. */
  | { readonly verdict: 'clean' }
  /**
   * Only unknown fields: an element, those fields kept as they are and listed with `words`
   * ("Settings Minecraft does not read", or "for another version" when the pack is older).
   */
  | {
      readonly verdict: 'unknown-fields';
      readonly fields: readonly string[];
      readonly words: string;
    }
  /** Anything else: kept as is with the reason. */
  | { readonly verdict: 'kept'; readonly reason: KeptReason };

/**
 * What the problems of one validated file mean for it (D6 amended): none, only
 * `schema.unknown-field` (it comes in editable), or a reason to keep it as is: a mod's own type
 * (`schema.unknown-dispatch-key`, or an unknown `type` id of another namespace beside errors, as
 * a mod's recipe type reads; the mod named by the type's namespace), an older form
 * (`schema.missing-discriminator`) or the first error's sentence. Warnings never keep a file.
 *
 * @param kindWords The kind's name in words, lower case (`recipe`).
 * @param olderPack Whether the pack says it is for an older Minecraft than the one it comes in on.
 */
export function verdictOfProblems(
  problems: readonly SchemaProblem[],
  data: unknown,
  namespace: string,
  kindWords: string,
  olderPack: boolean,
): ProblemVerdict {
  const errors = problems.filter((problem) => problem.severity === 'error');
  if (errors.length === 0) return { verdict: 'clean' };
  // A mod's own type: a dispatch key MSM's schema does not know, or (as for recipes, whose type
  // is an id) an unknown id of another namespace at a `type` with errors beside it.
  const modType =
    errors.find((problem) => problem.code === 'schema.unknown-dispatch-key') ??
    problems.find(
      (problem) =>
        problem.code === 'schema.unknown-id' &&
        /(^|\/)type$/.test(problem.path) &&
        dispatchNamespace(problem, data, '') !== '',
    );
  if (modType !== undefined) {
    const owner = dispatchNamespace(modType, data, namespace);
    return {
      verdict: 'kept',
      reason: { id: 'mod-type', words: `Made for the mod “${owner}”’s own kind of ${kindWords}.` },
    };
  }
  if (errors.every((problem) => problem.code === 'schema.unknown-field')) {
    return {
      verdict: 'unknown-fields',
      fields: errors.map((problem) => problem.path),
      words: olderPack
        ? 'Settings for another version of Minecraft.'
        : 'Settings Minecraft does not read.',
    };
  }
  if (errors.some((problem) => problem.code === 'schema.missing-discriminator')) {
    return { verdict: 'kept', reason: keptReason('older-form') };
  }
  const first = errors.find((problem) => problem.code !== 'schema.unknown-field') ?? errors[0];
  const entry = first === undefined ? undefined : PLAIN_PROBLEMS[first.code];
  return {
    verdict: 'kept',
    reason: {
      id: 'problem',
      words:
        entry === undefined
          ? 'MCSuperMods thinks something in it is wrong.'
          : entry.words('This file'),
    },
  };
}

/** A kind's name in words, lower case, from its id (`minecraft:worldgen/placed_feature` is `placed feature`). */
export function kindWordsOf(kindId: string): string {
  const path = kindId.slice(kindId.indexOf(':') + 1);
  if (path.startsWith('tag/'))
    return `list of ${words(path.slice(path.lastIndexOf('/') + 1)).toLowerCase()}s`;
  return words(path.slice(path.lastIndexOf('/') + 1)).toLowerCase();
}
