/**
 * `node tools/measure-building-facts/index.ts [--target mc-<version>|all] [--check]`
 *
 * Measures the building facts of a target on its own dedicated server and writes them into the
 * target's package (ADR 0145 D8; see README.md). The workspace packages import each other without
 * file endings, so this entry first registers module hooks that resolve those imports for Node,
 * then loads the tool.
 */
import '../shared/workspace-hooks.ts';

const { main } = await import('./cli.ts');
process.exitCode = await main(process.argv.slice(2));
