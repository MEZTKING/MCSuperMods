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

// --- B1186: frames by hand and vibrations in full (ADR 0138 D24 as amended) ------------------

/**
 * The first-level behaviours of ADR 0138 D20 and D21 as the B1184 probe found them (R41 to R55),
 * played by the stand-in's hand on the game (group `B1186`). Each case lasts past what it checks.
 * A sculk sensor shows what it hears in its own state (its power and phase), and a comparator
 * beside it shows the frequency through the dust it feeds; a comparator behind a frame's block
 * shows the frame's reading the same way. Sensors stand more than 8 blocks from any other lane's
 * events (a plain sensor's range), so each hears its own lane only.
 */
const B1186: Case[] = [];
const FRAME = `${M}item_frame`;
const GLOW = `${M}glow_item_frame`;
const STONE = `${M}stone`;

// R42, R45: a frame and a glow frame hung by hand on the west face of stone, filled, turned
// through all eight steps (with an item, with an empty hand, sneaking), emptied by a hit (its
// rotation kept), used empty-handed while empty (nothing), filled again, emptied sneaking, taken
// down by a hit and hung again; a comparator behind the stone reads rotation + 1 into dust.
{
  const build: [Pos, string][] = [];
  const steps: Step[] = [];
  for (const [z, item] of [
    [0, FRAME],
    [4, GLOW],
  ] as const) {
    build.push(
      b(0, 0, z, 'stone'),
      b(1, 0, z, 'comparator[facing=west]'),
      b(2, 0, z, 'redstone_wire'),
    );
    const cell: Pos = [-1, 0, z];
    const at = (tick: number, step: Record<string, unknown>) =>
      steps.push({ at: tick, ...step } as Step);
    const use = (tick: number, extra: Record<string, unknown> = {}) =>
      at(tick, { do: 'use_frame', pos: cell, facing: 'west', ...extra });
    const hit = (tick: number, extra: Record<string, unknown> = {}) =>
      at(tick, { do: 'hit_frame', pos: cell, facing: 'west', ...extra });
    at(0, { do: 'hang_frame', pos: [0, 0, z], face: 'west', item });
    use(5, { hand: STONE });
    use(10);
    use(15);
    use(20, { hand: STONE });
    use(25, { sneak: true });
    use(30);
    use(35);
    use(40);
    hit(50);
    use(55);
    use(60, { hand: STONE });
    use(65);
    hit(70, { sneak: true });
    hit(75);
    at(80, { do: 'hang_frame', pos: [0, 0, z], face: 'west', item });
    use(85, { hand: `${M}compass` });
  }
  B1186.push({
    name: 'frames_hand',
    group: 'B1186',
    about:
      'A frame (z 0) and a glow frame (z 4) hung by the stand-in on the west face of stone at 0 (sneaking); used with stone at 5, empty-handed at 10 and 15, with stone at 20, sneaking at 25, empty-handed at 30, 35 and 40; hit at 50; used empty-handed at 55; with stone at 60; empty-handed at 65; hit sneaking at 70 and hit at 75; hung again at 80 and given a compass at 85. A comparator behind the stone into dust.',
    build,
    steps,
    ...box(build),
  });
}

// R44 heard: a sensor 4 blocks from the frame hears each hand action (50 ticks apart, past its
// active and cooldown ticks); a comparator beside the sensor shows each event's frequency.
{
  const build = [
    b(0, 0, 0, 'stone'),
    b(-1, 0, 4, 'sculk_sensor'),
    b(0, 0, 4, 'comparator[facing=west]'),
    b(1, 0, 4, 'redstone_wire'),
  ];
  const cell: Pos = [-1, 0, 0];
  B1186.push({
    name: 'frames_hand_heard',
    group: 'B1186',
    about:
      'A frame hung by the stand-in on the west face of stone at 0, given stone at 50, turned at 100, emptied by a hit at 150, taken down by a hit at 200 and a glow frame hung at 250; a sculk sensor 4 blocks south of the frame, a comparator beside it into dust.',
    build,
    steps: [
      { at: 0, do: 'hang_frame', pos: [0, 0, 0], face: 'west', item: FRAME },
      { at: 50, do: 'use_frame', pos: cell, facing: 'west', hand: STONE },
      { at: 100, do: 'use_frame', pos: cell, facing: 'west' },
      { at: 150, do: 'hit_frame', pos: cell, facing: 'west' },
      { at: 200, do: 'hit_frame', pos: cell, facing: 'west' },
      { at: 250, do: 'hang_frame', pos: [0, 0, 0], face: 'west', item: GLOW },
    ],
    ...box(build),
    cap: 320,
  });
}

// R43: frames hung by hand at 0 and given stone at 2, each on the west face of stone with a
// comparator behind it into dust and a sensor 3 blocks off (lanes 14 apart). At 20 the block is
// broken (lane 0), set to air and put back after the frame's check at 100 (lane 1, back at 110),
// pulled away by a sticky piston (lane 2), pushed away and back before the check (lane 3, back at
// 45), turned to glass (lane 4), and set to air and put back before the check (lane 5, back at
// 95). A frame whose block does not hold it at its check (100 ticks after hanging) falls, which
// its sensor hears; one whose block holds it then stays, and its comparator reads it again. The
// case ends at 140, before a fallen frame's dropped items could be heard after the sensor's
// cooldown (26.4 repeats their landings, RL21).
{
  const build: [Pos, string][] = [];
  const steps: Step[] = [];
  const lanes = [
    'break',
    'air_back_late',
    'piston_pull',
    'piston_away_and_back',
    'glass',
    'air_back_early',
  ];
  lanes.forEach((what, i) => {
    const z = 14 * i;
    const back = what === 'piston_pull' ? z + 1 : z;
    if (what === 'piston_pull') {
      build.push(
        b(0, 0, z - 2, 'redstone_block'),
        b(0, 0, z - 1, 'sticky_piston[extended=true,facing=south]'),
        b(0, 0, z, 'piston_head[facing=south,short=false,type=sticky]'),
      );
    }
    if (what === 'piston_away_and_back') build.push(b(0, 0, z - 1, 'sticky_piston[facing=south]'));
    build.push(
      b(0, 0, back, 'stone'),
      b(1, 0, back, 'comparator[facing=west]'),
      b(2, 0, back, 'redstone_wire'),
    );
    // The lane whose frame stays shows it by its comparator alone: its sensor would hear the
    // piston pulling back at 45 (`vib_piston` checks that).
    if (what !== 'piston_away_and_back') build.push(b(-3, 0, back + 3, 'sculk_sensor'));
    steps.push(
      { at: 0, do: 'hang_frame', pos: [0, 0, back], face: 'west', item: FRAME },
      { at: 2, do: 'use_frame', pos: [-1, 0, back], facing: 'west', hand: STONE },
    );
    const set = (tick: number, block: string, pos: Pos = [0, 0, back]) =>
      steps.push({ at: tick, do: 'cmd', cmd: `setblock $(${pos.join(',')}) ${M}${block}` });
    switch (what) {
      case 'break':
        steps.push({ at: 20, do: 'break', pos: [0, 0, back] });
        break;
      case 'air_back_late':
        set(20, 'air');
        set(110, 'stone');
        break;
      case 'piston_pull':
        set(20, 'air', [0, 0, z - 2]);
        break;
      case 'piston_away_and_back':
        set(20, 'redstone_block', [0, 0, z - 2]);
        set(45, 'air', [0, 0, z - 2]);
        break;
      case 'glass':
        set(20, 'glass');
        break;
      case 'air_back_early':
        set(20, 'air');
        set(95, 'stone');
        break;
    }
  });
  B1186.push({
    name: 'frames_down',
    group: 'B1186',
    about: `Lanes 14 apart along z (${lanes.map((what, i) => `${14 * i} ${what}`).join(', ')}): a frame hung by the stand-in on the west face of stone at 0 and given stone at 2, a comparator behind the stone into dust, a sculk sensor 3 blocks off; at 20 the block behind is broken, set to air (and stone again at 110 or 95), pulled away by a sticky piston, pushed away and pulled back at 45, or set to glass.`,
    build,
    steps: steps.sort((x, y) => x.at - y.at),
    ...box(build),
    cap: 140,
  });
}

// R47: a sticky piston pushing out at 0 and pulling back at 50 (a redstone block set behind it
// and taken away by commands, which send nothing), a sculk sensor nearer its head than its base:
// the game sends `block_activate` and `block_deactivate` from the base.
{
  const build = [
    b(0, 0, 0, 'sticky_piston[facing=south]'),
    b(0, 0, 1, 'stone'),
    b(-3, 0, 4, 'sculk_sensor'),
  ];
  B1186.push({
    name: 'vib_piston',
    group: 'B1186',
    about:
      'A sticky piston at (0,0,0) facing south with stone in front; a redstone block set behind it at 0 and taken away at 50 by commands; a sculk sensor at (-3,0,4), 5 blocks from the base and about 4 from the head.',
    build,
    steps: [
      { at: 0, do: 'cmd', cmd: `setblock $(0,0,-1) ${M}redstone_block` },
      { at: 50, do: 'cmd', cmd: `setblock $(0,0,-1) ${M}air` },
    ],
    ...box([...build, b(0, 0, -1, 'redstone_block')]),
  });
}

// R53: a comparator beside a plain sculk sensor, beside a calibrated one and through a stone from
// a plain one, each into dust; a lever 3 blocks west of the sensors on at 0 and off at 60.
{
  const build = [
    b(0, 0, 0, 'lever[face=floor,facing=north]'),
    b(3, 0, -4, 'sculk_sensor'),
    b(4, 0, -4, 'comparator[facing=west]'),
    b(5, 0, -4, 'redstone_wire'),
    b(3, 0, 0, 'calibrated_sculk_sensor[facing=north]'),
    b(4, 0, 0, 'comparator[facing=west]'),
    b(5, 0, 0, 'redstone_wire'),
    b(3, 0, 4, 'sculk_sensor'),
    b(4, 0, 4, 'stone'),
    b(5, 0, 4, 'comparator[facing=west]'),
    b(6, 0, 4, 'redstone_wire'),
  ];
  B1186.push({
    name: 'vib_comparator',
    group: 'B1186',
    about:
      'A lever at (0,0,0) used at 0 and 60; a plain sculk sensor (3,0,-4), a calibrated one (3,0,0) and a plain one (3,0,4), each read by a comparator into dust: beside it, beside it, and through a stone.',
    build,
    steps: [
      { at: 0, do: 'use', pos: [0, 0, 0] },
      { at: 60, do: 'use', pos: [0, 0, 0] },
    ],
    ...box(build),
  });
}

// R54: three calibrated sensors facing north, with nothing at their backs (input 0), a comparator
// reading a chest of eight stacks (input 5) and a redstone block (input 15), against events of
// six frequencies 50 ticks apart near (0,0,0): a lever on (10) and off (9), the stand-in placing
// stone (13), the level breaking it (12), a frame hung (14) and taken down (15, with 11).
{
  const build = [
    b(0, 0, 0, 'lever[face=floor,facing=north]'),
    b(0, 0, -2, 'stone'),
    b(4, 0, -6, 'calibrated_sculk_sensor[facing=north]'),
    b(4, 0, 0, 'calibrated_sculk_sensor[facing=north]'),
    b(4, 0, 2, 'chest[facing=north]'),
    b(4, 0, 1, 'comparator[facing=south]'),
    b(4, 0, 6, 'calibrated_sculk_sensor[facing=north]'),
    b(4, 0, 7, 'redstone_block'),
  ];
  B1186.push({
    name: 'vib_calibrated_inputs',
    group: 'B1186',
    about:
      'Calibrated sculk sensors facing north at (4,0,-6) with no input, (4,0,0) with a comparator reading a chest of eight stacks of stone into its back (5) and (4,0,6) with a redstone block at its back (15); the stand-in uses a lever at (0,0,0) at 0 and 50, places stone on (0,0,-2) at 100, the level breaks it at 150, a frame is hung on the west face of (0,0,-2) at 200 and taken down at 250.',
    build,
    setup: [
      ...[0, 1, 2, 3, 4, 5, 6, 7].map(
        (slot) => `item replace block $(4,0,2) container.${slot} with ${STONE} 64`,
      ),
      `item replace entity Pat weapon.mainhand with ${STONE}`,
    ],
    steps: [
      { at: 0, do: 'use', pos: [0, 0, 0] },
      { at: 50, do: 'use', pos: [0, 0, 0] },
      { at: 100, do: 'use', pos: [0, 0, -2], face: 'up' },
      { at: 150, do: 'break', pos: [0, 1, -2] },
      { at: 200, do: 'hang_frame', pos: [0, 0, -2], face: 'west', item: FRAME },
      { at: 250, do: 'hit_frame', pos: [-1, 0, -2], facing: 'west' },
    ],
    ...box(build),
    cap: 320,
  });
}

// R50, R52: a stone item falling from (0.5,2) and an arrow from (0.5,6) onto stone and onto white
// wool (lanes 12 apart), a sensor east of each landing with a comparator into dust: 3 blocks off
// for an item (it lands on the block's top), 7 for an arrow (it lands in the block), out of reach
// of the arrow's shot as it is summoned (R50: `projectile_shoot` after its first move), so the
// sensor is free for the landing. The case ends at 58, before the first vibration's cooldown
// ends, so 26.4's repeated landings of an item (RL21) are not read.
{
  const build: [Pos, string][] = [];
  const steps: Step[] = [];
  const lanes = [
    ['stone', 'item'],
    ['white_wool', 'item'],
    ['stone', 'arrow'],
    ['white_wool', 'arrow'],
  ] as const;
  lanes.forEach(([block, thing], i) => {
    const z = 12 * i;
    const x = thing === 'item' ? 3 : 7;
    build.push(
      b(0, 0, z, block),
      b(x, 0, z, 'sculk_sensor'),
      b(x + 1, 0, z, 'comparator[facing=west]'),
      b(x + 2, 0, z, 'redstone_wire'),
    );
    steps.push({ at: 10, do: 'drop', pos: [0.5, thing === 'item' ? 2 : 6, z + 0.5], thing });
  });
  B1186.push({
    name: 'vib_things',
    group: 'B1186',
    about: `Lanes 12 apart along z (${lanes.map(([block, thing], i) => `${12 * i} ${thing} on ${block}`).join(', ')}): at 10 a stone item (no motion) at (0.5,2,z+0.5) or an arrow (moving 0.1 down) at (0.5,6,z+0.5) falls onto the block at (0,0,z); a sculk sensor at (3,0,z) for an item and (7,0,z) for an arrow, with a comparator into dust. Ends at 58.`,
    build,
    steps,
    ...box(build),
    cap: 58,
  });
}

// R49: a pig with no AI hit by the stand-in at 10 and killed by its attack at 60, a sensor 4
// blocks off with a comparator into dust. The case ends at 100, before the death's cooldown ends,
// so the drops' landings are not read (random in the game, R37).
{
  const build = [
    b(0, 0, 4, 'sculk_sensor'),
    b(1, 0, 4, 'comparator[facing=west]'),
    b(2, 0, 4, 'redstone_wire'),
  ];
  B1186.push({
    name: 'vib_mob',
    group: 'B1186',
    about:
      'A pig with no AI summoned at (0.5,0,0.5) at the build; the stand-in hits it at 10 and kills it with an attack at 60; a sculk sensor at (0,0,4) with a comparator into dust. Ends at 100.',
    build,
    setup: [`summon pig $f(0.5,0,0.5) {NoAI:1b,PersistenceRequired:1b,Rotation:[0f,0f]}`],
    steps: [
      { at: 10, do: 'attack', pos: [0.5, 0, 0.5] },
      { at: 60, do: 'attack', pos: [0.5, 0, 0.5], kill: true },
    ],
    ...box(build),
    cap: 100,
  });
}

// R55: a lever 3 blocks from a sensor with an amethyst block beside it; a second sensor 10 blocks
// from the lever (out of a plain sensor's range) and 6 from the amethyst hears the resonance. Each
// sensor read by a comparator into dust; the lever on at 0 and off at 60.
{
  const build = [
    b(0, 0, 0, 'lever[face=floor,facing=north]'),
    b(3, 0, 0, 'sculk_sensor'),
    b(4, 0, 0, 'amethyst_block'),
    b(3, 0, 1, 'comparator[facing=north]'),
    b(3, 0, 2, 'redstone_wire'),
    b(10, 0, 0, 'sculk_sensor'),
    b(11, 0, 0, 'comparator[facing=west]'),
    b(12, 0, 0, 'redstone_wire'),
  ];
  B1186.push({
    name: 'vib_resonance',
    group: 'B1186',
    about:
      'A lever at (0,0,0) used at 0 and 60; a sculk sensor at (3,0,0) with an amethyst block at (4,0,0) and a comparator (3,0,1) into dust; a second sensor at (10,0,0), out of the lever’s reach, with a comparator into dust.',
    build,
    steps: [
      { at: 0, do: 'use', pos: [0, 0, 0] },
      { at: 60, do: 'use', pos: [0, 0, 0] },
    ],
    ...box(build),
  });
}
cases.push(...B1186.map(ordered));

// --- B1214: dispense behaviours (ADR 0149 D4) ---------------------------------------------------

/**
 * What a dispenser does with an item whose behaviour is each first-level type the preview plays
 * (ADR 0149 D4, plan brief B1214), and the dropper's own behaviour, on a game that has dispense
 * behaviours (`builds/dispense.json`, played only on such a target). The project items are the
 * fixture's `targets/<target id>/` files (namespace `b1214`): one item a type, its behaviour
 * written in place, `b1214:packer` naming the project's behaviour file `b1214:pack`, and the
 * block `b1214:placed` whose item places it; a few vanilla items beside them (a bucket, a water
 * bucket, a glass bottle) play vanilla's own behaviours from the target's facts.
 *
 * Each lane: a dispenser (or dropper) facing east at x 0, a floor lever north of it used at tick
 * 0, a comparator west of it reading its slots into dust (so what leaves or changes in it shows),
 * and what stands in front at x 1: air, a water source held by stone on three sides, a chest read
 * by a comparator east of it, TNT or an unlit campfire. Lanes stand 4 blocks apart in z.
 */
const DISPENSE: Case[] = [];
{
  interface Lane {
    readonly block?: 'dispenser' | 'dropper';
    readonly item: string;
    readonly front?: 'air' | 'water' | 'chest' | 'tnt' | 'campfire';
  }
  const lanes = (
    name: string,
    about: string,
    list: readonly Lane[],
    extra: Partial<Case> = {},
    after: readonly Step[] = [],
  ) => {
    const build: [Pos, string][] = [];
    const setup: string[] = [];
    const steps: Step[] = [];
    list.forEach((lane, k) => {
      const z = 4 * k;
      build.push(
        b(0, 0, z, `${lane.block ?? 'dispenser'}[facing=east]`),
        b(-1, 0, z, 'comparator[facing=east]'),
        b(-2, 0, z, 'redstone_wire'),
      );
      switch (lane.front ?? 'air') {
        case 'water':
          build.push(
            b(1, 0, z - 1, 'stone'),
            b(1, 0, z + 1, 'stone'),
            b(2, 0, z, 'stone'),
            b(1, 0, z, 'water'),
          );
          break;
        case 'chest':
          build.push(
            b(1, 0, z, 'chest[facing=west]'),
            b(2, 0, z, 'comparator[facing=west]'),
            b(3, 0, z, 'redstone_wire'),
          );
          break;
        case 'tnt':
          build.push(b(1, 0, z, 'tnt'));
          break;
        case 'campfire':
          build.push(b(1, 0, z, 'campfire[facing=north,lit=false]'));
          break;
        case 'air':
          break;
      }
      build.push(b(0, 0, z - 1, 'lever[face=floor,facing=north]'));
      setup.push(`item replace block $(0,0,${z}) container.0 with ${lane.item} 1`);
      steps.push({ at: 0, do: 'use', pos: [0, 0, z - 1] });
    });
    steps.push(...after);
    DISPENSE.push(
      ordered({ name, group: 'B1214', about, build, setup, steps, ...box(build), ...extra }),
    );
  };
  lanes(
    'dispense_project_items',
    'Project items whose behaviour drops the item (z 0), shoots it with no spread (z 4), places its block (b1214:placed, z 8), tries to place a block for an item that is none and then drops it (z 12), and puts it into the container in front (b1214:packer naming b1214:pack, a chest at z 16, air at z 20); one of each, so the comparator shows it leaving. A floor lever north of each dispenser at 0; a comparator west of it into dust.',
    [
      { item: 'b1214:dropping' },
      { item: 'b1214:shooting' },
      { item: 'b1214:placed' },
      { item: 'b1214:not_a_block' },
      { item: 'b1214:packer', front: 'chest' },
      { item: 'b1214:packer' },
    ],
  );
  lanes(
    'dispense_fire_and_tnt',
    'Project items that ignite (air in front at z 0, TNT at z 4, an unlit campfire at z 8) and spawn lit TNT (z 12). Ended at tick 30, before the fire on grass first ticks (its delay and age are random); the lit TNT is killed at 29, before it explodes beside the next case.',
    [
      { item: 'b1214:lighter' },
      { item: 'b1214:lighter', front: 'tnt' },
      { item: 'b1214:lighter', front: 'campfire' },
      { item: 'b1214:tnt_maker' },
    ],
    { cap: 30 },
    [{ at: 29, do: 'cmd', cmd: 'kill @e[type=minecraft:tnt]' }],
  );
  lanes(
    'dispense_buckets_and_bottles',
    'A project item that fills a bucket (z 0) and a bucket (z 4) before a water source; a project item that empties a bucket, else drops (z 8), and a water bucket (z 12) before air; a project item that fills a bottle (z 16) and a glass bottle (z 20) before a water source. The water is held by stone on three sides.',
    [
      { item: 'b1214:scoop', front: 'water' },
      { item: 'minecraft:bucket', front: 'water' },
      { item: 'b1214:pour' },
      { item: 'minecraft:water_bucket' },
      { item: 'b1214:bottler', front: 'water' },
      { item: 'minecraft:glass_bottle', front: 'water' },
    ],
  );
  lanes(
    'dispense_dropper',
    'Droppers (their own behaviour, read from the data: into the container in front, else drop): a project item into a chest (z 0) and before air (z 4), a stone into a chest (z 8).',
    [
      { block: 'dropper', item: 'b1214:dropping', front: 'chest' },
      { block: 'dropper', item: 'b1214:dropping' },
      { block: 'dropper', item: 'minecraft:stone', front: 'chest' },
    ],
  );
}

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
  `${JSON.stringify({ about: header("The B900 spike's cases (R18 among them), three for RL9, the B1076 spike's kept cases (group: its subject) and B1186's frames by hand and vibrations (group B1186)."), format: 1, cases }, null, 1)}\n`,
);
writeFileSync(
  join(here, 'builds/dispense.json'),
  `${JSON.stringify({ about: header("B1214's dispense behaviours (group B1214), played only on a target whose game has them, with the project items of targets/<target id>/."), format: 1, cases: DISPENSE }, null, 1)}\n`,
);
writeFileSync(
  join(here, 'builds/contraptions.json'),
  `${JSON.stringify({ about: header(`The Redstone showroom's ${contraptions.length} contraptions, from their templates.`), format: 1, cases: contraptions }, null, 1)}\n`,
);
console.log(
  `${cases.length} cases (${b1076.length} of B1076, ${B1186.length} of B1186), ${DISPENSE.length} of B1214, ${contraptions.length} contraptions`,
);
