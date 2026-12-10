/**
 * How the git reader says no (ADR 0153 D8). Every refusal is a thrown {@link GitReadError}
 * whose `message` is one plain sentence the app can show as it is; `detail` carries what a
 * developer needs (a path, an object id) and is never shown in the default view.
 *
 * @packageDocumentation
 */

/** Why a repository, or part of one, cannot be read. */
export type GitRefusalCode =
  /** `extensions.objectformat` names SHA-256: object names this reader does not know. */
  | 'sha256'
  /** `extensions.refstorage` names reftable: branches kept in a format this reader does not know. */
  | 'reftable'
  /** An object is not in the repository: a shallow copy's end, or a repository missing parts. */
  | 'missing-object'
  /** A pack file is over 2 GB. */
  | 'pack-too-large'
  /** An object is over 64 MB (or over the `maxBytes` a caller gave). */
  | 'object-too-large'
  /** A delta chain is longer than the reader follows. */
  | 'delta-too-deep'
  /** A pack index of an old version, or a repository format version this reader does not know. */
  | 'unsupported'
  /** A path that would leave the project or the repository: a ref, a `.git` file, a tree entry. */
  | 'unsafe-path'
  /** Bytes that are not what git writes: a cut-short object, a bad header, a wrong length. */
  | 'damaged';

/** The sentence of each refusal: plain words, no ids, no paths. */
export const GIT_REFUSAL_SENTENCES: Readonly<Record<GitRefusalCode, string>> = Object.freeze({
  sha256: 'This Git repository names its objects with SHA-256, which MCSuperMods cannot read yet.',
  reftable:
    'This Git repository keeps its branches in the reftable format, which MCSuperMods cannot read yet.',
  'missing-object': "Git's history ends here: the rest is not in this copy of the repository.",
  'pack-too-large': 'A Git pack file is over 2 GB, too large for MCSuperMods to read.',
  'object-too-large': "A file in Git's history is over 64 MB, too large for MCSuperMods to read.",
  'delta-too-deep':
    "A file in Git's history is stored as a longer chain of changes than MCSuperMods follows.",
  unsupported: 'This Git repository uses a format MCSuperMods cannot read.',
  'unsafe-path':
    'This Git repository names a file or folder in a way Git itself would not, so MCSuperMods does not read it.',
  damaged: 'Part of this Git repository is damaged and cannot be read.',
});

/** The sentence for a file whose contents Git LFS keeps outside the repository. */
export const GIT_LFS_SENTENCE =
  'This file is kept by Git LFS, so its contents are not in the repository.';

/** The sentence for a folder that is a Git submodule. */
export const GIT_SUBMODULE_SENTENCE =
  'This folder is a Git submodule, whose files are in another repository.';

/** A refusal of the git reader. `message` is the code's sentence. */
export class GitReadError extends Error {
  override readonly name = 'GitReadError';
  readonly code: GitRefusalCode;
  /** What a developer needs to find the cause (a path, an id); never shown by default. */
  readonly detail: string | undefined;

  constructor(code: GitRefusalCode, detail?: string) {
    super(GIT_REFUSAL_SENTENCES[code]);
    this.code = code;
    this.detail = detail;
  }
}

/** True when `error` is a {@link GitReadError}, optionally of one code. */
export function isGitReadError(error: unknown, code?: GitRefusalCode): error is GitReadError {
  return error instanceof GitReadError && (code === undefined || error.code === code);
}
