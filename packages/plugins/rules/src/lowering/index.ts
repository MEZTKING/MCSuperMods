/**
 * Lowering for `msm:rules` (ADR 0082 D3). A rule book's events reach the game as patches to its
 * subjects' definitions (`../expander.ts`); the book itself lowers only its generated script,
 * `msm/<ns>/script/rules/<book path>.ts` (layer `msm`, `language: 'typescript'`), which the
 * content jar exporter transpiles like any script (ADR 0031 D5) and the vanilla pack exporters
 * skip with the rest of the `msm` layer.
 *
 * `lower(element, target)` sees one element only, while the script depends on the whole
 * project (the subjects, their names, the other books). So the expander, which sees the whole
 * project, compiles every book and writes each book's script lines into the expanded copy of
 * the book at {@link RULES_SCRIPT_FIELD}; lowering only turns those lines into the file. A book
 * that is lowered without expansion, or that needs no script, lowers to nothing.
 *
 * The one book the expander picks also lowers the function bridge of ADR 0115 D5 (the signal
 * command and the functions and function tags the games kinds' functions run), from
 * {@link RULES_SIGNAL_FIELD} on its copy (`signal.ts`).
 *
 * Every book with an enabled rule also lowers what the hosts without the mod read (ADR 0144 A2,
 * A3), from {@link RULES_OVERLAY_FIELD} on its copy (`overlay.ts`): the sidecar, the run
 * functions, the tick function of the four player triggers (A9) and the Paper script, all
 * Paper-only files that no Fabric output carries.
 */
import type { Element, Json, OutputFile, TargetFacts } from '@msm/plugin-api';
import { generatedOverlay, lowerOverlay } from './overlay';
import { lowerSignals } from './signal';

export {
  FUNCTION_TAG_SCHEMA,
  type GeneratedOverlay,
  generatedOverlay,
  lowerOverlay,
  RULES_OVERLAY_FIELD,
  rulesOverlayFolder,
} from './overlay';
export {
  generatedSignals,
  lowerSignals,
  RULES_SIGNAL_FIELD,
  rulesGeneratedIds,
} from './signal';

/**
 * The field of an expanded rule book's copy that holds its generated script lines. It is
 * written by the expander only, never saved, and hidden in the editor (`hiddenPaths`).
 */
export const RULES_SCRIPT_FIELD = 'generated_script';

/** The text language id recorded on generated rule scripts, as on `msm:script` outputs. */
export const RULES_SCRIPT_LANGUAGE = 'typescript';

/** Thrown when a rule book cannot be lowered (an unsafe id). */
export class RulesLoweringError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RulesLoweringError';
  }
}

const NAMESPACE_PATTERN = /^[a-z0-9_.-]+$/;
const PATH_PATTERN = /^[a-z0-9_.-]+(\/[a-z0-9_.-]+)*$/;

/**
 * The path of a book's generated script: `msm/<ns>/script/rules/<book path>.ts`.
 *
 * @throws {@link RulesLoweringError} If `bookId` is not a safe resource location.
 */
export function ruleScriptPath(bookId: string): string {
  const { namespace, path } = bookParts(bookId);
  return `msm/${namespace}/script/rules/${path}.ts`;
}

/**
 * A book id's namespace and path, checked as safe parts of a file path.
 *
 * @throws {@link RulesLoweringError} If `bookId` is not a safe resource location.
 */
function bookParts(bookId: string): { namespace: string; path: string } {
  const colon = bookId.indexOf(':');
  const namespace = colon < 0 ? '' : bookId.slice(0, colon);
  const path = colon < 0 ? '' : bookId.slice(colon + 1);
  if (
    !NAMESPACE_PATTERN.test(namespace) ||
    !PATH_PATTERN.test(path) ||
    path.split('/').some((segment) => segment === '.' || segment === '..')
  ) {
    throw new RulesLoweringError(
      `Invalid rule book id ${JSON.stringify(bookId)}: expected <namespace>:<path> in lower case.`,
    );
  }
  return { namespace, path };
}

/** The generated script lines on an expanded book's copy, or undefined. */
export function generatedScript(data: Json): string[] | undefined {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return undefined;
  const lines = data[RULES_SCRIPT_FIELD];
  if (!Array.isArray(lines) || lines.length === 0) return undefined;
  return lines.every((line) => typeof line === 'string') ? (lines as string[]) : undefined;
}

/**
 * Lowers a rule book: its generated script as one TypeScript file, or nothing when the book
 * needs no script (empty, plain rules only) or was not expanded; the function bridge when the
 * expander put it on this book; and the Paper-only files of its overlay, script or no script.
 *
 * @param element - The (expanded) rule book.
 * @param target - The target supplying the function and tag folders of the bridge.
 */
export function lowerRuleBook(element: Element, target: TargetFacts): OutputFile[] {
  const lines = generatedScript(element.data);
  let overlay: OutputFile[] = [];
  if (generatedOverlay(element.data) !== undefined) {
    const { namespace, path } = bookParts(element.id);
    overlay = lowerOverlay(element.data, namespace, path, target);
  }
  // On a target without MSM's Fabric mod the book has no script, but the bridge still stands in
  // the games' hook tags for the no-mod overlay to swap (ADR 0158, B1394); on 26.x a bridge
  // always comes with a script.
  if (lines === undefined) return [...lowerSignals(element.data, target), ...overlay];
  return [
    {
      path: ruleScriptPath(element.id),
      contents: new TextEncoder().encode(`${lines.join('\n')}\n`),
      layer: 'msm',
      language: RULES_SCRIPT_LANGUAGE,
    },
    ...lowerSignals(element.data, target),
    ...overlay,
  ];
}
