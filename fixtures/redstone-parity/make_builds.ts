/**
 * `node fixtures/redstone-parity/make_builds.ts` (from the repository root): writes the builds of
 * the redstone parity fixture (plan brief B909, ADR 0138 D2) into `builds/`:
 *
 * - `cases.json`: the B900 spike's 86 cases as its `spike-src/cases.py` wrote them (read from
 *   B902's copy, `packages/sim/test/fixtures/redstone-spike-cases.json`, without the spike's
 *   traces), the four R18 cases among them (group `R18`, project blocks of `r18/`), and three
 *   small cases for what the spike did not measure (RL9): an item frame and a shelf read by a
 *   comparator, and the phase of fluid ticks against scheduled block ticks.
 * - `cases.json` also holds the B1076 spike's kept cases (plan brief B1086, ADR 0138 Part 2),
 *   read from `docs/reference/spikes/b1076/results/mc-26.3/cases-<subject>.json` (the same cases
 *   on both targets), their group the subject: every case of the ten subjects but the flying
 *   machine designs b to f, with the random lanes cut (`THINGS_TNT`, `B1076_CUT`).
 * - `contraptions.json`: the Redstone showroom's 29 contraptions (`@msm/plugin-library`,
 *   B905, B1081, B1092) in the same case format, built from each example's own template for target 26.3: the
 *   blocks above the floor and the parts set into it, in the template's order (bottom up, as a
 *   template places them; the item sorter's hoppers move in that order), its containers filled by
 *   setup lines, its steps from the showroom entry at their ticks, moved into the spike's frame by
 *   the contraption's `offset` (so `y = 0` stands on the floor at `y = -1`).
 *
 * Every block named here is a vanilla block name or one of the fixture's own project blocks; no
 * vanilla file is read or written. The workspace packages import each other without file
 * endings, so this first registers the tools' module hooks.
 */
import '../../tools/shared/workspace-hooks.ts';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const packages = join(root, 'packages');

const { REDSTONE_CONTRAPTIONS, REDSTONE_FLOOR } = await import(
  join(packages, 'plugins/library/src/redstone/index.ts')
);
const { builtInTargets } = await import(join(packages, 'targets/all/src/index.ts'));

type Pos = [number, number, number];
type Step = Record<string, unknown> & { at: number; do: string };
interface Case {
  name: string;
  group: string;
  about?: string;
  build: [Pos, string][];
  steps: Step[];
  lo: Pos;
  hi: Pos;
  setup?: string[];
  settle?: number;
  quiet?: number;
  cap?: number;
  /** Positions compared on the game and in the preview; every position when absent (RL4). */
  compareOnly?: Pos[];
  /** For a contraption: its example and the spike case it was built from. */
  example?: string;
  spikeCase?: string;
}

const M = 'minecraft:';
const KEYS = [
  'name',
  'group',
  'about',
  'example',
  'spikeCase',
  'build',
  'setup',
  'steps',
  'lo',
  'hi',
  'settle',
  'quiet',
  'cap',
  'compareOnly',
];

/** A case's box as `cases.py` draws it: two blocks round the build, three above it. */
function box(build: [Pos, string][]): { lo: Pos; hi: Pos } {
  const xs = build.map(([p]) => p[0]);
  const ys = build.map(([p]) => p[1]);
  const zs = build.map(([p]) => p[2]);
  return {
    lo: [Math.min(...xs) - 2, -1, Math.min(...zs) - 2],
    hi: [Math.max(...xs) + 2, Math.max(...ys) + 3, Math.max(...zs) + 2],
  };
}

function ordered(one: Case): Case {
  const out: Record<string, unknown> = {};
  for (const key of KEYS)
    if ((one as unknown as Record<string, unknown>)[key] !== undefined)
      out[key] = (one as unknown as Record<string, unknown>)[key];
  return out as unknown as Case;
}

// --- the spike's cases ------------------------------------------------------------------------

const spike = JSON.parse(
  readFileSync(join(packages, 'sim/test/fixtures/redstone-spike-cases.json'), 'utf8'),
) as {
  cases: (Case & {
    targets?: unknown;
    sameOnBothTargets?: unknown;
    variants?: unknown;
    phases?: unknown;
  })[];
};

/**
 * Cases whose blocks the game does not place the same on every run, compared at the blocks this
 * gives only (found by recording each case twice): TNT's explosion breaks a random share of the
 * floor round it, so only the build is compared; an arrow's hit point on a target block (and the
 * target's signal from it) follows where the case stands (RL1), so the three target lanes of
 * `sources` are left out.
 */
const COMPARE_ONLY: Readonly<Record<string, (build: [Pos, string][]) => Pos[]>> = {
  tnt: (build) => build.map(([pos]) => pos),
  sources: (build) => [
    [0, 0, 0],
    ...build.map(([pos]) => pos).filter((pos) => !(pos[0] >= 0 && [2, 4, 6].includes(pos[2]))),
  ],
};

const cases: Case[] = spike.cases.map((one) => {
  const { targets: _t, sameOnBothTargets: _s, variants: _v, phases: _p, ...rest } = one;
  const only = COMPARE_ONLY[one.name]?.(one.build);
  return ordered(only === undefined ? rest : { ...rest, compareOnly: only });
});

// --- RL9: what the spike did not measure ------------------------------------------------------

const b = (x: number, y: number, z: number, state: string): [Pos, string] => [
  [x, y, z],
  state.includes(':') ? state : M + state,
];

// An item frame read by a comparator through a solid block (ComparatorBlock reads a frame only in
// the block beyond the conductor behind it, and only one facing the comparator's own way): each
// frame hangs on the west side of the stone behind a comparator (facing west), one holding stone
// and turned one step every 10 ticks, one empty until it is given stone. The frame is made by the
// test itself (`do: frame`), so no summon line's frame direction can go wrong.
{
  const build = [
    b(0, 0, 0, 'stone'),
    b(1, 0, 0, 'comparator[facing=west]'),
    b(2, 0, 0, 'redstone_wire'),
    b(3, 0, 0, 'redstone_lamp'),
    b(0, 0, 3, 'stone'),
    b(1, 0, 3, 'comparator[facing=west]'),
    b(2, 0, 3, 'redstone_wire'),
    b(3, 0, 3, 'redstone_lamp'),
  ];
  cases.push(
    ordered({
      name: 'item_frame_reading',
      group: 'RL9',
      about:
        'An item frame on the far side of the stone behind a comparator (read through it): one frame with stone turned a step every 10 ticks from 0 to 7, one empty frame given stone at tick 40.',
      build,
      steps: [
        { at: 0, do: 'frame', pos: [-1, 0, 0], facing: 'west', item: `${M}stone`, rotation: 0 },
        { at: 0, do: 'frame', pos: [-1, 0, 3], facing: 'west', rotation: 0 },
        ...[1, 2, 3, 4, 5, 6, 7].map((rotation, k) => ({
          at: 10 * (k + 1),
          do: 'frame',
          pos: [-1, 0, 0],
          rotation,
        })),
        { at: 40, do: 'frame', pos: [-1, 0, 3], item: `${M}stone` },
      ],
      ...box(build),
      cap: 200,
    }),
  );
}

// A shelf read by comparators at its back, its side and its front, filled one slot at a time.
{
  const build = [
    b(0, 0, 0, 'oak_shelf[facing=north]'),
    b(0, 0, 1, 'comparator[facing=north]'),
    b(0, 0, 2, 'redstone_wire'),
    b(0, 0, 3, 'redstone_lamp'),
    b(1, 0, 0, 'comparator[facing=west]'),
    b(2, 0, 0, 'redstone_wire'),
    b(3, 0, 0, 'redstone_lamp'),
    b(0, 0, -1, 'comparator[facing=south]'),
    b(0, 0, -2, 'redstone_wire'),
    b(0, 0, -3, 'redstone_lamp'),
  ];
  cases.push(
    ordered({
      name: 'shelf_reading',
      group: 'RL9',
      about:
        'An oak shelf facing north, a comparator at its back, its east side and its front, each into dust (which shows the strength) and a lamp; one stone into slot 0, 1 and 2 at ticks 0, 10 and 20, a stack of 64 into slot 1 at tick 30.',
      build,
      steps: [
        { at: 0, do: 'cmd', cmd: `item replace block $(0,0,0) container.0 with ${M}stone 1` },
        { at: 10, do: 'cmd', cmd: `item replace block $(0,0,0) container.1 with ${M}stone 1` },
        { at: 20, do: 'cmd', cmd: `item replace block $(0,0,0) container.2 with ${M}stone 1` },
        { at: 30, do: 'cmd', cmd: `item replace block $(0,0,0) container.1 with ${M}stone 64` },
      ],
      ...box(build),
    }),
  );
}

// The fluid tick phase: in each of three lanes a lever starts two repeaters (2 and 4 ticks) into
// dust that powers a lamp, and water placed beside that dust one tick later in each lane washes
// it away (stone on the water's other three sides, so it can only flow onto the dust). In the lane where the water reaches the dust in the tick the second repeater turns on,
// the lamp lights (and goes out four ticks later) if scheduled block ticks run before fluid
// ticks, and never lights if fluid ticks run first.
{
  const build: [Pos, string][] = [];
  const steps: Step[] = [];
  for (let lane = 0; lane < 3; lane++) {
    const z = lane * 4;
    build.push(
      b(0, 0, z, 'lever[face=floor,facing=north]'),
      b(1, 0, z, 'repeater[delay=1,facing=west]'),
      b(2, 0, z, 'repeater[delay=2,facing=west]'),
      b(3, 0, z, 'redstone_wire'),
      b(4, 0, z, 'redstone_lamp'),
      b(2, 0, z + 1, 'stone'),
      b(4, 0, z + 1, 'stone'),
      b(3, 0, z + 2, 'stone'),
    );
    steps.push({ at: 0, do: 'use', pos: [0, 0, z] });
    steps.push({ at: lane, do: 'place', pos: [3, 0, z + 1], block: `${M}water` });
  }
  cases.push(
    ordered({
      name: 'fluid_tick_phase',
      group: 'RL9',
      about:
        'Three lanes: a lever at tick 0 into repeaters of 2 and 4 ticks into dust and a lamp; water placed south of the dust at tick 0, 1 and 2. Whether the lamp of the lane whose water arrives as the repeater turns on lights tells whether scheduled block ticks run before fluid ticks.',
      build,
      steps,
      ...box(build),
      cap: 200,
    }),
  );
}

// --- B1076: the spike's kept cases (plan brief B1086) -----------------------------------------

/** The ten subjects of B1076's results, in its README's order. */
const B1076_SUBJECTS = [
  'qc',
  'sticking',
  'attached',
  'frames',
  'fluids',
  'things',
  'vibrations',
  'contraptions',
  'timing',
  'commands',
] as const;

/** The flying machine designs B1076 did not keep (R32: b and c do not fly, e and f start themselves). */
const B1076_DROPPED = new Set([
  'contraption_flying_machine_b',
  'contraption_flying_machine_c',
  'contraption_flying_machine_d',
  'contraption_flying_machine_e',
  'contraption_flying_machine_f',
]);

/**
 * The lanes B1076 found random in the game (R37, R38), cut from their cases: every block, step and
 * setup line whose position's `z` is one of a lane's (each lane its own row of `z`). A killed pig's
 * drops press the oak and light weighted plates (`things_mob`, lanes 3 and 6); the dispenser's
 * thrown item lands at a different tick in every run, and the observer lane fired at a different
 * tick in every run (`vib_events`, lanes 220 and 260).
 */
const B1076_CUT: Readonly<Record<string, readonly number[]>> = {
  things_mob: [3, 6],
  vib_events: [220, 260],
};

/**
 * Lit TNT's crater is random (R37), so `things_tnt` ends at its explosion (tick 79) and is
 * compared at the TNT and the dust beside it only: primed at tick 0, the dust broken at 79 (a
 * block beside the explosion always breaks). The fuse is checked; the crater is not.
 */
const THINGS_TNT = { cap: 79, compareOnly: [[3, 0, 0] as Pos, [4, 0, 0] as Pos] };

/** A position's `z` named in a setup or command line by `$(x,y,z)` (one in the lines B1076 cuts). */
function lineZ(line: string): number | undefined {
  const m =
    /\$c?\((-?\d+),(-?\d+),(-?\d+)\)/.exec(line) ??
    /\$f\(-?[\d.]+,-?[\d.]+,(-?[\d.]+)\)/.exec(line);
  if (m === null) return undefined;
  return Math.floor(Number(m[m.length - 1]));
}

interface B1076Raw extends Case {
  subject: string;
  measured?: unknown;
  meta?: unknown;
  variants?: unknown;
}

const B1076_RESULTS = join(root, 'docs/reference/spikes/b1076/results/mc-26.3');
const b1076: Case[] = [];
for (const subject of B1076_SUBJECTS) {
  const file = JSON.parse(readFileSync(join(B1076_RESULTS, `cases-${subject}.json`), 'utf8')) as {
    cases: B1076Raw[];
  };
  for (const one of file.cases) {
    if (B1076_DROPPED.has(one.name)) continue;
    const { subject: _s, measured: _m, meta: _x, variants: _v, ...rest } = one;
    let kept: Case = { ...rest, group: subject };
    const lanes = B1076_CUT[one.name];
    if (lanes !== undefined) {
      const cut = (z: number | undefined): boolean => z !== undefined && lanes.includes(z);
      kept = {
        ...kept,
        build: kept.build.filter(([pos]) => !cut(pos[2])),
        steps: kept.steps.filter((step) => {
          const pos = step.pos as Pos | undefined;
          if (pos !== undefined) return !cut(pos[2]);
          return typeof step.cmd !== 'string' || !cut(lineZ(step.cmd));
        }),
        ...(kept.setup === undefined
          ? {}
          : { setup: kept.setup.filter((line) => !cut(lineZ(line))) }),
      };
    }
    if (one.name === 'things_tnt') {
      kept = {
        ...kept,
        ...THINGS_TNT,
        steps: kept.steps.filter((step) => step.at <= THINGS_TNT.cap),
      };
    }
    b1076.push(ordered(kept));
  }
}
cases.push(...b1076);

// --- the showroom's contraptions --------------------------------------------------------------

const target = builtInTargets.find(
  (one: { target: { id: string } }) => one.target.id === 'mc-26.3',
).target;

interface TemplateData {
  size: Pos;
  palette: string[];
  blocks: [number, number, number, number][];
  block_entities?: { pos: Pos; nbt: string }[];
}

const spikeByName = new Map<string, Case>(spike.cases.map((one) => [one.name, one]));
for (const subject of B1076_SUBJECTS) {
  const file = JSON.parse(readFileSync(join(B1076_RESULTS, `cases-${subject}.json`), 'utf8')) as {
    cases: Case[];
  };
  for (const one of file.cases) spikeByName.set(one.name, one);
}
const contraptions: Case[] = [];
for (const { example, source } of REDSTONE_CONTRAPTIONS as {
  example: {
    id: string;
    showroom: { group: string; steps: Record<string, unknown>[] };
    build: (
      c: unknown,
    ) =>
      | Promise<{ elements: { kind: string; data: TemplateData }[] }>
      | { elements: { kind: string; data: TemplateData }[] };
  };
  source: { spikeCase: string; offset: Pos; buildTick: number; compareOnly?: Pos[] };
}[]) {
  const bundle = await example.build({
    namespace: 'showcase',
    projectName: 'showcase',
    target,
    values: {},
  });
  const template = bundle.elements.find((one) => one.kind === 'minecraft:structure_template')?.data;
  if (template === undefined) throw new Error(`${example.id}: no template`);
  const [ox, oy, oz] = source.offset;
  const toCase = (p: readonly number[]): Pos => [
    (p[0] as number) - ox,
    (p[1] as number) - oy,
    (p[2] as number) - oz,
  ];
  const build: [Pos, string][] = [];
  for (const [x, y, z, index] of template.blocks) {
    const state = template.palette[index] as string;
    if (state === `${M}air` || (y === 0 && state === REDSTONE_FLOOR)) continue;
    build.push([toCase([x, y, z]), state]);
  }
  const setup: string[] = [];
  for (const entity of template.block_entities ?? []) {
    const [x, y, z] = toCase(entity.pos);
    for (const m of entity.nbt.matchAll(/\{Slot:(\d+)b,count:(\d+),id:"([^"]+)"\}/g)) {
      setup.push(`item replace block $(${x},${y},${z}) container.${m[1]} with ${m[3]} ${m[2]}`);
    }
    if (entity.nbt.includes('Command:')) {
      // The template's command block runs a function its example brings; here a vanilla line
      // that changes no block stands in for it (the spike's own).
      setup.push(`data merge block $(${x},${y},${z}) {Command:"say The round starts"}`);
    }
  }
  const steps: Step[] = [];
  let now = 0;
  for (const step of example.showroom.steps) {
    switch (step.do) {
      case 'wait':
        now += step.ticks as number;
        break;
      case 'use':
      case 'step_on':
        steps.push({ at: now, do: step.do, pos: toCase(step.pos as number[]) });
        break;
      case 'step_off':
        steps.push({ at: now, do: 'step_off' });
        break;
      case 'set_time':
        steps.push({ at: now, do: 'cmd', cmd: `time set ${step.time}` });
        break;
      default:
        throw new Error(`${example.id}: step ${String(step.do)}`);
    }
  }
  const from = spikeByName.get(source.spikeCase);
  if (from === undefined) throw new Error(`${example.id}: no spike case ${source.spikeCase}`);
  contraptions.push(
    ordered({
      name: example.id,
      group: example.showroom.group,
      example: example.id,
      spikeCase: source.spikeCase,
      build,
      ...(setup.length > 0 ? { setup } : {}),
      steps,
      ...box(build),
      settle: -source.buildTick,
      ...(from.quiet === undefined ? {} : { quiet: from.quiet }),
      ...(from.cap === undefined ? {} : { cap: from.cap }),
      ...(source.compareOnly === undefined ? {} : { compareOnly: source.compareOnly.map(toCase) }),
    }),
  );
}

const header = (what: string): string =>
  `${what} Written by make_builds.ts; positions relative to the case's origin (x east, y up, z south; y 0 stands on the floor at y -1).`;
writeFileSync(
  join(here, 'builds/cases.json'),
  `${JSON.stringify({ about: header("The B900 spike's cases (R18 among them), three for RL9 and the B1076 spike's kept cases (group: its subject)."), format: 1, cases }, null, 1)}\n`,
);
writeFileSync(
  join(here, 'builds/contraptions.json'),
  `${JSON.stringify({ about: header(`The Redstone showroom's ${contraptions.length} contraptions, from their templates.`), format: 1, cases: contraptions }, null, 1)}\n`,
);
console.log(
  `${cases.length} cases (${b1076.length} of B1076), ${contraptions.length} contraptions`,
);
