/**
 * `node tools/community-repo/templates/cli.ts <command> ...`: the template catalogue's tools (see
 * README.md). The check lowers templates with the app's own session and words, so this entry
 * first registers the module hooks that let Node load the workspace's sources, then the commands.
 */
import '../../shared/workspace-hooks.ts';

const { main } = await import('./commands.ts');
process.exitCode = await main(process.argv.slice(2));
