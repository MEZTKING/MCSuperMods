/**
 * `node tools/art-quality/index.ts [--out <dir>] [--recipe <id>]`
 *
 * The picture quality report (ADR 0140 D9): draws MSM's Blockloom recipes and the core's
 * materials, measures them with the library's checks and writes the contact sheets,
 * `report.md` and `metrics.json` (see README.md). The checks and recipes come from
 * `@msm/plugin-library`'s sources, so this entry first registers the module hooks that let Node
 * load the workspace packages, then the tool.
 */
import '../shared/workspace-hooks.ts';

const { main } = await import('./run.ts');
process.exitCode = main(process.argv.slice(2));
