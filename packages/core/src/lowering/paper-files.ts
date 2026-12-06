/**
 * Paper-only files (ADR 0134 D10; B785): the Paper settings of a game are lowered to
 * `msm/<namespace>/paper/<game path>.json` on the `msm` layer, only when one is set. Only the
 * Paper exporter (`@msm/exporters/paper-plugin`, B786) reads them. Everything else leaves them
 * out: the Fabric content jar and the Java eject (the Fabric runtime would warn about an unknown
 * definition kind), the export report's count of files a pack leaves out, the app's "has `msm`
 * content" check, Play and Reload's files and the Game Studio's **What it is made of**, so a
 * game with Paper settings still plays without mods.
 */

/** The folder under `msm/<namespace>/` that holds the Paper settings. */
export const PAPER_FOLDER = 'paper';

const PAPER_PATH = /^msm\/[^/]+\/paper\/./;

/** The path of the Paper settings of a game `<namespace>:<path>`. */
export function paperFilePath(namespace: string, path: string): string {
  return `msm/${namespace}/${PAPER_FOLDER}/${path}.json`;
}

/**
 * Whether a lowered file is a Paper-only file: on the `msm` layer, under `msm/<namespace>/paper/`.
 * A file whose layer is not given (Play's files, keyed by jar path) is judged by its path alone.
 */
export function isPaperOnlyFile(file: { readonly path: string; readonly layer?: string }): boolean {
  return (file.layer === undefined || file.layer === 'msm') && PAPER_PATH.test(file.path);
}
