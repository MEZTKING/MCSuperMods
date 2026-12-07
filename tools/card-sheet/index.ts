/**
 * `node tools/card-sheet/index.ts --out <file.png> [--title <words>]`
 *
 * The card pictures' contact sheet (ADR 0143 D8, B1053; see README.md). It draws the cards
 * through the app's and the library's sources, so this entry first registers the module hooks
 * that let Node load the workspace's TypeScript, then the tool.
 */
import '../shared/workspace-hooks.ts';

const { main } = await import('./run.ts');
process.exitCode = await main(process.argv.slice(2));
