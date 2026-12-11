/**
 * `node tools/check-bedrock-addon/index.ts [add-on files or folders...] [--sample] [--library]
 * [--target <target id>|all] [--json] [--write-floor]`
 *
 * Checks Bedrock add-ons without Bedrock (ADR 0155 D14; see README.md). The workspace packages
 * import each other without file endings, as the bundlers allow, so this entry first registers
 * module hooks that resolve those imports for Node, then loads the checker.
 */
import '../shared/workspace-hooks.ts';

const { main } = await import('./cli.ts');
process.exitCode = await main(process.argv.slice(2));
