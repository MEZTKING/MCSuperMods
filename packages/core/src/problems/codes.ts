/**
 * Stable problem codes reported by `@msm/core`.
 *
 * @packageDocumentation
 */

/** Problem codes reported while loading, lowering and refactoring a project. */
export const ProblemCodes = {
  /** `msm.project.json` has a field of the wrong type; a default was used. */
  projectInvalidShape: 'project.invalid-shape',
  /**
   * `msm.project.json`'s `msm.loaders` setting names a mod loader MCSuperMods does not know, or
   * is not a list (ADR 0159 D6). The name is left out; with none left, the mod is Fabric's.
   */
  projectUnknownLoader: 'project.unknown-loader',
  /**
   * `msm.project.json`'s `msm.edition` setting is not `"java"`, `"bedrock"` or `"both"` (ADR 0160
   * D1). The mod is read as made for Java.
   */
  projectEditionUnknown: 'project.edition-unknown',
  /**
   * In a mod made for Bedrock or for both, a part of an element Bedrock leaves out or changes
   * (ADR 0160 D3): a warning, one a part, at the element's field (`path`) when the part names
   * one. Reported by the app from the project's Bedrock plan, never by a load.
   */
  bedrockLeftOut: 'bedrock.left-out',
  /**
   * In a mod made for Bedrock or for both, a name that breaks Bedrock's identifier rules or is
   * the same on Bedrock as another's, or a namespace Bedrock refuses or keeps for itself (ADR 0160
   * D3): an error in a mod made for Bedrock, a warning in one made for both.
   */
  bedrockIdentifier: 'bedrock.identifier',
  /** A namespace directory exists on disk but is not listed in `msm.project.json`. */
  projectUnlistedNamespace: 'project.unlisted-namespace',
  /** An element's kind is not registered. The element is still loaded and saved unchanged. */
  elementUnknownKind: 'element.unknown-kind',
  /** An element file is not at the path its kind's folder and its id imply. */
  elementFolderMismatch: 'element.folder-mismatch',
  /** An element file is not valid JSON. The file is skipped. */
  elementInvalidJson: 'element.invalid-json',
  /** An element file is valid JSON but not a valid element. The file is skipped. */
  elementInvalidShape: 'element.invalid-shape',
  /** An element's id namespace differs from the namespace directory it was found in. */
  elementIdMismatch: 'element.id-mismatch',
  /** Two element files declare the same id. The later file (in path order) is skipped. */
  elementDuplicateId: 'element.duplicate-id',
  /** An element's kind is not registered, so `lowerProject` cannot lower it. */
  loweringUnknownKind: 'lowering.unknown-kind',
  /** A kind's `lower` function threw. The element contributes no output files. */
  loweringFailed: 'lowering.failed',
  /**
   * Two output files share a layer and path and cannot merge (no `merge`, mixed modes or
   * differing schemas). The first element's file is kept.
   */
  loweringConflict: 'lowering.conflict',
  /**
   * Two mergeable output files (`OutputFile.merge`) at one path disagree: the same key has
   * different values, or contents do not have the merge mode's shape. The first value is kept.
   */
  loweringMergeConflict: 'lowering.merge-conflict',
  /**
   * A kind's `lower` function returned a Promise to the synchronous `lowerProject`. The
   * element contributes no output files; hosts lower such projects with `lowerProjectAsync`.
   */
  loweringAsyncNotSupported: 'lowering.async-not-supported',
  /**
   * Two project expander patches set the same element and path (ADR 0082 D9). Reported on the
   * later patch's origin; the first value is kept.
   */
  expansionConflict: 'core.expansion-conflict',
  /**
   * A project expander threw, rejected, returned a malformed result or (in synchronous
   * lowering) a Promise. Reported on each element of its kinds; its patches are ignored.
   */
  expansionFailed: 'core.expansion-failed',
  /**
   * A project expander patch names an unknown element, has a malformed path or origin, or runs
   * through a value that is not an object or list. Reported on its origin; not applied.
   */
  expansionInvalidPatch: 'core.expansion-invalid-patch',
  /** A rename's new id is already used by another element. Nothing is renamed. */
  refsRenameConflict: 'refs.rename-conflict',
} as const;

/** Any problem code reported by `@msm/core`. */
export type ProblemCode = (typeof ProblemCodes)[keyof typeof ProblemCodes];
