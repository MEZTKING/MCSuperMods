/**
 * `node tools/community-repo/plugins/cli.ts <command> ...`: the catalogue's tools (see
 * README.md). The checks read packages with main's own reader and words from the app, so this
 * entry first registers the module hooks that let Node load the workspace's sources, then the
 * commands.
 */
import '../../shared/workspace-hooks.ts';

const { main } = await import('./commands.ts');
process.exitCode = await main(process.argv.slice(2));
