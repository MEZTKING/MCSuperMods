/**
 * `node tools/measure-bedrock-blocks/index.ts [--target mc-<version>|all] [--check]`
 *
 * Measures the block tables between a target's Java states and the paired Bedrock version's
 * on the target's own dedicated server and the pinned converter, and writes them into the
 * target's package (ADR 0146 A8; see README.md). The workspace packages import each other
 * without file endings, so this entry first registers module hooks that resolve those imports
 * for Node, then loads the tool.
 */
import '../shared/workspace-hooks.ts';

const { main } = await import('./cli.ts');
process.exitCode = await main(process.argv.slice(2));
