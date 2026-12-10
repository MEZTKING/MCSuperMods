/**
 * `node tools/coverage-check/index.ts [--json]`
 *
 * Prints the coverage table (ADR 0148 D4): every folder of vanilla's data and resource packs
 * and every data-driven registry on each built-in target, with the built-in kind that writes it
 * or the reason in `reasons.json` why none does. Exits 1 when an entry has neither, a reason is
 * stale or a reason breaks the file's rules. The workspace packages import each other without
 * file endings, so this entry first registers the module hooks that resolve them for Node.
 */
import '../shared/workspace-hooks.ts';

const { main } = await import('./cli.ts');
process.exitCode = await main(process.argv.slice(2));
