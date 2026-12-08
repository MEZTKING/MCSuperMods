/**
 * `node fixtures/redstone-parity/write_sweep.ts <target id> <out.json>` (from the repository
 * root): writes what a target's facts say a piston does to every block of its registry (plan
 * brief B1086, ADR 0138 D9), for `PistonSweepParityTest` to check on the real game. The parity
 * build's `pistonSweepFacts` task runs it into its build folder; the file is never committed.
 *
 * - `vanilla`: every block of the target's vendored block list (`vendor/mcmeta/blocks.json`) but
 *   those `pistons.sweep.notTried` names, with `push` (`moves`, `breaks` or `stays`), `pull` and
 *   `slimePull` (`moves` or `stays`) as `pistons.sweep` says: a block in neither `breaks` nor
 *   `stays` moves, is pulled unless `notPulled` names it and is dragged by slime unless
 *   `notSticky` names it; a block that breaks or stays is neither pulled nor dragged. A part that
 *   pops off counts as staying (R30), on both sides.
 * - `notTried`: `pistons.sweep.notTried` (the air blocks, and soul fire, which does not stand on
 *   grass).
 * - `project`: the fixture jar's project blocks (`r18/msm/<namespace>/block/`) by their runtime
 *   block type, as `pistons.sweep.project` says: `b900:crate` is a container, `b900:press` a
 *   machine, `b900:emitter` and `b900:listener` plain blocks, and `b1076:t_<type>` one block of each
 *   type, with the type's second block where it has one (`b1076:t_torch_wall` under `torch_wall`).
 *
 * The workspace packages import each other without file endings, so this first registers the
 * tools' module hooks.
 */
import '../../tools/shared/workspace-hooks.ts';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');

const [targetId, out] = process.argv.slice(2);
if (targetId === undefined || out === undefined) {
  throw new Error('usage: node fixtures/redstone-parity/write_sweep.ts <target id> <out.json>');
}

const { builtInTargets } = await import(join(root, 'packages/targets/all/src/index.ts'));
const bundle = (builtInTargets as { target: { id: string; redstone?: unknown } }[]).find(
  (one) => one.target.id === targetId,
);
if (bundle === undefined) throw new Error(`no built-in target ${targetId}`);

type Push = 'moves' | 'breaks' | 'stays';
type Pull = 'moves' | 'stays';
interface Outcomes {
  push: Push;
  pull: Pull;
  slimePull: Pull;
}
interface Sweep {
  tried: number;
  notTried: readonly string[];
  breaks: readonly string[];
  stays: readonly string[];
  notPulled: readonly string[];
  notSticky: readonly string[];
  project: Readonly<Record<string, { push: Push; pull: Pull | 'pops'; slimePull: Pull | 'pops' }>>;
}

const sweep = (bundle.target.redstone as { pistons?: { sweep?: Sweep } } | undefined)?.pistons
  ?.sweep;
if (sweep === undefined) throw new Error(`${targetId} has no pistons.sweep`);

const breaks = new Set(sweep.breaks);
const stays = new Set(sweep.stays);
const notPulled = new Set(sweep.notPulled);
const notSticky = new Set(sweep.notSticky);
const notTried = new Set(sweep.notTried);

const registry = Object.keys(
  JSON.parse(
    readFileSync(join(root, 'packages/targets', targetId, 'vendor/mcmeta/blocks.json'), 'utf8'),
  ) as Record<string, unknown>,
).sort();
if (registry.length !== sweep.tried) {
  throw new Error(
    `${targetId}: ${registry.length} vendored blocks, the sweep tried ${sweep.tried}`,
  );
}

const vanilla: Record<string, Outcomes> = {};
for (const id of registry) {
  if (notTried.has(id)) continue;
  const push: Push = breaks.has(id) ? 'breaks' : stays.has(id) ? 'stays' : 'moves';
  vanilla[id] = {
    push,
    pull: push === 'moves' && !notPulled.has(id) ? 'moves' : 'stays',
    slimePull: push === 'moves' && !notSticky.has(id) ? 'moves' : 'stays',
  };
}

const asStays = (outcome: Pull | 'pops'): Pull => (outcome === 'pops' ? 'stays' : outcome);
function projectOutcomes(type: string): Outcomes {
  const one = sweep?.project[type];
  if (one === undefined) throw new Error(`${targetId}: pistons.sweep.project has no ${type}`);
  return { push: one.push, pull: asStays(one.pull), slimePull: asStays(one.slimePull) };
}

/**
 * A definition's type in the sweep's terms: a container or a machine (a block entity over a vanilla
 * block, whatever its `type`), else its `type`, else a plain block.
 */
function typeOf(definition: { type?: string; components?: Record<string, unknown> }): string {
  if (definition.components?.['msm:container'] !== undefined) return 'container';
  if (definition.components?.['msm:machine'] !== undefined) return 'machine';
  return definition.type ?? 'block';
}

const project: Record<string, Outcomes> = {};
const msm = join(here, 'r18/msm');
for (const namespace of readdirSync(msm).sort()) {
  const blocks = join(msm, namespace, 'block');
  for (const file of readdirSync(blocks).sort()) {
    if (!file.endsWith('.json')) continue;
    const name = file.slice(0, -'.json'.length);
    const type = typeOf(JSON.parse(readFileSync(join(blocks, file), 'utf8')));
    project[`${namespace}:${name}`] = projectOutcomes(type);
    // The type's second block (`torch_wall`, `stem_attached`, ...), named by the runtime after the
    // first one; the project facts list it under the type and its word.
    for (const key of Object.keys(sweep.project)) {
      if (!key.startsWith(`${type}_`) || sweep.project[key] === undefined) continue;
      const second = `${namespace}:${name}${key.slice(type.length)}`;
      if (
        project[second] === undefined &&
        !readdirSync(blocks).includes(`${second.split(':')[1]}.json`)
      ) {
        project[second] = projectOutcomes(key);
      }
    }
  }
}

writeFileSync(
  out,
  `${JSON.stringify(
    {
      about: `What ${targetId}'s pistons.sweep says a piston does to each block (write_sweep.ts, B1086); checked on the game by PistonSweepParityTest. Not committed.`,
      format: 1,
      notTried: [...notTried].sort(),
      project,
      target: targetId,
      tried: sweep.tried,
      vanilla,
    },
    null,
    1,
  )}\n`,
);
console.log(
  `${targetId}: ${Object.keys(vanilla).length} vanilla blocks (${notTried.size} not tried), ${Object.keys(project).length} project blocks`,
);
