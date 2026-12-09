/**
 * `node tools/measure-block-states/index.ts [--check]`
 *
 * Packs each built-in target's block state sweep (`packages/targets/<id>/src/preview-facts/
 * measured.jsonl`, written by the parity build's `blockStateSweepParity -PupdateBlockStates`)
 * into its preview facts (ADR 0147 D16; see README.md). The workspace packages import each other
 * without file endings, so this entry first registers module hooks that resolve those imports
 * for Node, then loads the tool.
 */
import '../shared/workspace-hooks.ts';

const { main } = await import('./cli.ts');
process.exitCode = await main(process.argv.slice(2));
