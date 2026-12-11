/**
 * `node tools/bedrock-names/index.ts --check`
 *
 * The names check of ADR 0155 A3: fails (exit 1) when a Bedrock name in either built-in
 * target's add-on facts is not in the installed `@minecraft/vanilla-data` or
 * `@minecraft/bedrock-schemas`, or when either package's version differs from a target's paired
 * Bedrock version (`ConversionFacts.bedrock.version`). The workspace packages import each other
 * without file endings, so this entry first registers the module hooks that resolve them for
 * Node.
 */
import '../shared/workspace-hooks.ts';

const { main } = await import('./cli.ts');
process.exitCode = await main(process.argv.slice(2));
