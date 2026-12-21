/**
 * `node tools/measure-bedrock-recipes/index.ts --server <folder> [--check]`
 *
 * Reads Minecraft's own Bedrock furnace recipes from an unpacked Bedrock Dedicated Server and
 * writes, into each target with Bedrock add-on facts, the Java items they cook at each station
 * (ADR 0160 F22, FX15; see README.md). Local only, never in CI. The workspace packages import
 * each other without file endings, so this entry first registers module hooks that resolve those
 * imports for Node, then loads the tool.
 */
import '../shared/workspace-hooks.ts';

const { main } = await import('./cli.ts');
process.exitCode = await main(process.argv.slice(2));
