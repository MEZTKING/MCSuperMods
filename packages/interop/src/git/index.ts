/**
 * `@msm/interop` `git/`: a read-only reader of a project's git repository (ADR 0153 D8). It
 * finds the repository, reads `HEAD`, branches and `packed-refs`, loose objects and version 2
 * packs with their version 2 index and deltas, commits and trees, and answers the log of the
 * mod's files, a commit's files and a blob's bytes. It never writes, never runs `git` or any
 * program or hook, and reads only through an injected {@link GitFileReader}.
 *
 * @packageDocumentation
 */

export {
  type GitCommit,
  type GitPerson,
  type GitTag,
  parseCommit,
  parsePerson,
  parseTag,
} from './commit';
export { applyDelta, type DeltaHeader, readDeltaHeader } from './delta';
export {
  GIT_LFS_SENTENCE,
  GIT_REFUSAL_SENTENCES,
  GIT_SUBMODULE_SENTENCE,
  GitReadError,
  type GitRefusalCode,
  isGitReadError,
} from './errors';
export { GIT_LOG_LIMIT, type GitLog, type GitLogEnd, type GitLogOptions, readGitLog } from './log';
export {
  DEFAULT_GIT_OBJECT_LIMITS,
  fflateGitInflate,
  type GitInflate,
  type GitObject,
  type GitObjectHeader,
  type GitObjectLimits,
  type GitObjectStats,
  GitObjectStore,
  isObjectId,
  MAX_DELTA_DEPTH,
  MAX_OBJECT_BYTES,
} from './objects';
export { type GitObjectType, MAX_PACK_BYTES, parsePackIndex } from './pack';
export type { GitDirEntry, GitFileReader } from './paths';
export { type GitBranch, type GitHead, isSafeRefName, parsePackedRefs } from './refs';
export {
  findRepository,
  GIT_LFS_POINTER_START,
  type GitBlob,
  type GitLfsPointer,
  type GitLocation,
  GitRepository,
  type GitTreeFile,
  type GitTreeFiles,
  type OpenRepositoryOptions,
  openProjectRepository,
  openRepository,
  parseGitConfig,
  parseLfsPointer,
  type ReadTreeFilesOptions,
} from './repository';
export { type GitTreeEntry, type GitTreeEntryKind, parseTree } from './tree';
