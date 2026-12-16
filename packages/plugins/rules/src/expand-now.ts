/**
 * The rules plugin's project expander (ADR 0082 D3, D9; plugin API 1.15.0): compiles every
 * `msm:rules` book of the project together and returns
 *
 * - the patches to the subjects' definitions (generated events and trigger components; books
 *   sharing a subject and trigger share one event, so no path is patched twice), and
 * - one patch per book that needs a script, writing its generated lines into the book's copy at
 *   `generated_script` for the kind's lowering to turn into `msm/<ns>/script/rules/<path>.ts`
 *   (a hand-written `generated_script` in a saved book is cleared the same way),
 *
 * - one patch on the first book (in id order) with a rule on an area, a timer or a one block,
 *   writing the function bridge at `generated_signal` (ADR 0115 D5): the namespace of the signal
 *   command and every signal a rule listens to, for the kind's lowering to turn into the
 *   command, the bridge's functions and its function tags (`lowering/signal.ts`),
 * - one patch per book with an enabled rule, writing what the hosts without MSM's Fabric mod
 *   read at `generated_overlay` (ADR 0144 A2, A3): the sidecar, the run functions of the
 *   function-routed hooks and the Paper script (`compile/overlay.ts`, `lowering/overlay.ts`);
 *   none of it reaches a Fabric output,
 *
 * plus the compiler's problems (`RULES_COMPILE_CODES`), each on its book with a pointer to the
 * rule. Books are compiled in id order, so the result does not depend on the project's order.
 *
 * This module is the compiler's side of the expander: it imports the checker, the script writer
 * and `hosts.ts`, so a bundled app loads it only through the door in `expander.ts`
 * (`loadRulesCompiler()`, ADR 0144 A10). Evaluating it hands `expandRules` to the door, which is
 * how an unbundled run (Node: the tests, the tools, a headless export) has the compiler at once.
 */
import type { Element, ElementPatch, ExpansionInput, ExpansionResult, Json } from '@msm/plugin-api';
import { asObject } from './book';
import { compileRuleBooks } from './compile';
import { compileOverlays } from './compile/overlay';
import { RULES_COMPILE_CODES } from './compile/types';
import { elementIndex } from './element-index';
import { registerRulesCompiler } from './expander';
import { ruleRoutes } from './hosts';
import { RULES_KIND } from './kinds';
import { RULES_OVERLAY_FIELD, RULES_SCRIPT_FIELD, RULES_SIGNAL_FIELD } from './lowering';

const byId = (a: Element, b: Element): number => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** Expands a project's rule books (pure; the same input gives the same patches). */
export function expandRules({ elements, target }: ExpansionInput): ExpansionResult {
  const books = elements.filter((element) => element.kind === RULES_KIND).sort(byId);
  if (books.length === 0) return { patches: [], problems: [] };
  const compiled = compileRuleBooks(books, elements, target);
  const overlays = compileOverlays(books, elements, target);
  const patches: ElementPatch[] = [...compiled.patches];
  const project = elementIndex(elements);
  for (const book of books) {
    const script = compiled.scripts.get(book.id);
    const saved = asObject(book.data)?.[RULES_SCRIPT_FIELD];
    if (script !== undefined || saved !== undefined) {
      patches.push({
        elementId: book.id,
        ...project.kindIfShared(book),
        path: [RULES_SCRIPT_FIELD],
        value: script === undefined ? null : [...script],
        origin: { elementId: book.id, ...project.kindIfShared(book), pointer: '' },
      });
    }
    const signals = compiled.signals?.host === book.id ? compiled.signals : undefined;
    const savedSignal = asObject(book.data)?.[RULES_SIGNAL_FIELD];
    if (signals !== undefined || savedSignal !== undefined) {
      patches.push({
        elementId: book.id,
        ...project.kindIfShared(book),
        path: [RULES_SIGNAL_FIELD],
        value:
          signals === undefined
            ? null
            : {
                namespace: signals.namespace,
                signals: signals.signals.map((signal) => ({ ...signal })),
              },
        origin: { elementId: book.id, ...project.kindIfShared(book), pointer: '' },
      });
    }
    const overlay = overlays.get(book.id);
    if (overlay !== undefined || asObject(book.data)?.[RULES_OVERLAY_FIELD] !== undefined) {
      patches.push({
        elementId: book.id,
        ...project.kindIfShared(book),
        path: [RULES_OVERLAY_FIELD],
        value: overlay === undefined ? null : (overlay as unknown as Json),
        origin: { elementId: book.id, ...project.kindIfShared(book), pointer: '' },
      });
    }
  }
  return { patches, problems: playedWithoutTheMod(compiled.problems, books, elements, target) };
}

/**
 * The compiler's problems less `rules.no-scripts` on a book whose every rule needing a script
 * with the mod plays from the data pack's own functions (ADR 0144 A2): on a target without MSM's
 * Fabric mod (ADR 0158, B1394) nothing of such a book is lost, so nothing is refused.
 */
function playedWithoutTheMod(
  problems: ExpansionResult['problems'],
  books: readonly Element[],
  elements: readonly Element[],
  target: ExpansionInput['target'],
): ExpansionResult['problems'] {
  if (target.fabric !== undefined) return problems;
  if (!problems.some((problem) => problem.code === RULES_COMPILE_CODES.noScripts)) return problems;
  const inPack = new Map(
    ruleRoutes(books, elements, target, 'vanilla').rules.map((row) => [
      `${row.book}|${row.index}`,
      row.runs,
    ]),
  );
  const lost = new Set(
    ruleRoutes(books, elements, target, 'fabric')
      .rules.filter(
        (row) => row.route === 'script' && inPack.get(`${row.book}|${row.index}`) !== true,
      )
      .map((row) => row.book),
  );
  return problems.filter(
    (problem) =>
      problem.code !== RULES_COMPILE_CODES.noScripts ||
      problem.elementId === undefined ||
      lost.has(problem.elementId),
  );
}

registerRulesCompiler(expandRules);
