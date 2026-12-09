/**
 * `node tools/run-fabric-server/world-converter-parity.ts [options]`
 *
 * The world converter's parity check (ADR 0146 D9 as amended by A11; see
 * `fixtures/world-converter-parity/README.md`). The workspace packages import each other without
 * file endings, so this entry first registers module hooks that resolve those imports for Node,
 * then loads the check.
 */
import '../shared/workspace-hooks.ts';

const { main } = await import('./world-converter-parity-check.ts');
process.exitCode = await main(process.argv.slice(2));
