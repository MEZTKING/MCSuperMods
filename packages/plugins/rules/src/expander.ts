/**
 * The door to the rules plugin's project expander (ADR 0082 D3, D9; plugin API 1.15.0). What the
 * expander does is in `expand-now.ts`, with the compiler; this module is the small part every
 * host loads with the plugin: the expander's id, the kinds it reads, and the way to the compiler.
 *
 * The compiler is not first-paint code (ADR 0144 A10): a bundled app loads it once, by
 * {@link loadRulesCompiler}, awaited where a project opens. Until then the expander answers with
 * a Promise (plugin API 1.15.0 allows it); from then on it answers at once, so the synchronous
 * expansion (`expandProjectSync`) works. A project with no rule book never needs the compiler.
 * An unbundled run (Node: the tests, the tools, a headless export) takes the package's `node`
 * entry (`node.ts`), which evaluates `expand-now.ts`, and that hands the compiler over at once.
 */
import type { ExpansionInput, ExpansionResult, ProjectExpander } from '@msm/plugin-api';
import { KIT_KIND, OBJECTIVE_KIND, TEAM_KIND, TRIGGERS } from './catalogue';
import { RULES_KIND } from './kinds';

/** The id of the rules expander. */
export const RULES_EXPANDER_ID = 'msm.rules.expand';

type Expand = (input: ExpansionInput) => ExpansionResult;

let compiler: Expand | undefined;
let loading: Promise<void> | undefined;

/** Hands the door the compiler's expander (called by `expand-now.ts` when it is evaluated). */
export function registerRulesCompiler(expand: Expand): void {
  compiler = expand;
}

/** Whether the compiler is loaded, so the expander answers at once. */
export const rulesCompilerLoaded = (): boolean => compiler !== undefined;

/**
 * Loads the compiler (once; later calls share the first). Await it before a synchronous
 * expansion of a project that may hold rule books.
 */
export function loadRulesCompiler(): Promise<void> {
  if (compiler !== undefined) return Promise.resolve();
  loading ??= import('./expand-now').then(
    (module) => {
      compiler = module.expandRules;
    },
    (error: unknown) => {
      loading = undefined;
      throw error;
    },
  );
  return loading;
}

/** The expander: at once when the compiler is loaded or there is no rule book, else after it. */
function expand(input: ExpansionInput): ExpansionResult | Promise<ExpansionResult> {
  if (compiler !== undefined) return compiler(input);
  if (!input.elements.some((element) => element.kind === RULES_KIND)) {
    return { patches: [], problems: [] };
  }
  return loadRulesCompiler().then(() => (compiler as Expand)(input));
}

/**
 * The kinds the expander reads: rule books, every kind a rule's subject may be (a changed
 * block or item changes its patches too), and the teams, objectives and kits steps name.
 */
export const RULES_EXPANDER_KINDS: readonly string[] = Object.freeze([
  RULES_KIND,
  ...[
    ...new Set([
      ...TRIGGERS.flatMap((trigger) => trigger.subjectKinds),
      TEAM_KIND,
      OBJECTIVE_KIND,
      // Steps name kits, and "Set most hearts" reads a game's mechanics (B729).
      KIT_KIND,
    ]),
  ].sort(),
]);

export const rulesExpander: ProjectExpander = {
  id: RULES_EXPANDER_ID,
  kinds: RULES_EXPANDER_KINDS,
  expand,
};
