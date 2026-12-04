/**
 * The mechanic `plots` of `msm:game` (ADR 0132 D2; B748, the B740 spike's K25 and limit GL19): a
 * walled plot for each builder, in rows. Plot `k` (1 to `count`, in rows of `per_row`) has its
 * floor's lowest corner at `origin` moved `k`'s column and row times the pitch (`size` + 2 for the
 * walls + `gap`) along x and z; builders build from the floor up to `height` blocks. Each plot
 * sits in a box of barriers one block outside it (walls, floor and roof, `fill ... outline`, or
 * six faces when the box is bigger than one `fill` takes), built again every `rewall_seconds`
 * while players build: a creative builder can break a barrier like any block (K25).
 *
 * Under `<ns>:msm_games/game/<path>/plots/`:
 *
 * - `load` (every load): the objective `<ns>.msm_plot`, each builder's plot number;
 * - `starting` (hook `starting`): the plots cleared (`reset_between_rounds`: air, a grass floor,
 *   things inside removed), the walls built, nobody's plot kept, building on;
 * - `deal` (hook `player_in`, as each player): the next plot to the player, sent to its middle in
 *   creative mode; a player past the last plot watches (`out`);
 * - `keep` (hook `tick`, `move_back`): a builder outside their plot is moved back to its middle;
 * - `second` (hook `second`) and `walls`: the barrier boxes built again on time;
 * - `stop` (hooks `ended`, `stopped`): building off, builders back to adventure mode.
 *
 * The `voting` mechanic judges the plots in order and turns building off
 * ({@link PLOTS_BUILDING_HOLDER}) when judging starts. Limit (GL19): a vanilla client's reach
 * stops at the barrier, but a modified one can place a few blocks past the wall (up to 5); the
 * wall is built again on time.
 */
import type { Json, JsonObject, OutputFile } from '@msm/plugin-api';
import { blockPos, bool, num } from '../../shared-functions';
import type { GameBuild } from '../build';
import { boxVolume, FILL_LIMIT, type FloorBox, fillParts } from './floor';
import type { MechanicLowering } from './index';
import { addGameIds, IdList, type MechanicIds, mechanicBuild, namesOf } from './kill-pair';

/**
 * Whether the Game Studio offers `plots` and its lowering is real (B748).
 */
export const PLOTS_LISTED = true;

/** A `plots` mechanic read, with its defaults and the schema's limits. */
export interface PlotsSettings {
  readonly origin: readonly [number, number, number];
  readonly size: number;
  readonly height: number;
  readonly count: number;
  readonly perRow: number;
  readonly gap: number;
  readonly rewallSeconds: number;
  readonly moveBack: boolean;
  readonly resetBetweenRounds: boolean;
}

const whole = (value: Json | undefined, fallback: number, low: number, high: number): number =>
  Math.min(high, Math.max(low, Math.trunc(num(value, fallback))));

/** Reads a `plots` mechanic. */
export function readPlots(mechanic: JsonObject): PlotsSettings {
  return {
    origin: blockPos(mechanic.origin),
    size: whole(mechanic.size, 16, 4, 64),
    height: whole(mechanic.height, 32, 4, 128),
    count: whole(mechanic.count, 8, 1, 64),
    perRow: whole(mechanic.per_row, 4, 1, 16),
    gap: whole(mechanic.gap, 4, 0, 32),
    rewallSeconds: whole(mechanic.rewall_seconds, 5, 1, 600),
    moveBack: bool(mechanic.move_back, true),
    resetBetweenRounds: bool(mechanic.reset_between_rounds, true),
  };
}

/** The distance from one plot's corner to the next one's: the plot, its two walls and the gap. */
export const plotPitch = (settings: PlotsSettings): number => settings.size + 2 + settings.gap;

/** The lowest corner of plot `k` (1 to `count`): its floor's first block. */
export function plotCorner(settings: PlotsSettings, k: number): [number, number, number] {
  const i = k - 1;
  const pitch = plotPitch(settings);
  const [x, y, z] = settings.origin;
  return [x + (i % settings.perRow) * pitch, y, z + Math.floor(i / settings.perRow) * pitch];
}

/** Where a builder of plot `k` stands: the middle of its floor, one block up. */
export function plotCentre(settings: PlotsSettings, k: number): [number, number, number] {
  const [x, y, z] = plotCorner(settings, k);
  return [x + settings.size / 2, y + 1, z + settings.size / 2];
}

/** Where judges stand on plot `k`: the middle of its front edge, one block up. */
export function plotViewSpot(settings: PlotsSettings, k: number): [number, number, number] {
  const [x, y, z] = plotCorner(settings, k);
  return [x + settings.size / 2, y + 1, z + 0.5];
}

/** Plot `k`'s inside: its floor and the space above it. */
export function plotInside(settings: PlotsSettings, k: number): FloorBox {
  const [x, y, z] = plotCorner(settings, k);
  const top = settings.size - 1;
  return { min: [x, y, z], max: [x + top, y + settings.height, z + top] };
}

/** Plot `k`'s barrier box: one block outside its inside, all round. */
export function plotWalls(settings: PlotsSettings, k: number): FloorBox {
  const { min, max } = plotInside(settings, k);
  return {
    min: [min[0] - 1, min[1] - 1, min[2] - 1],
    max: [max[0] + 1, max[1] + 1, max[2] + 1],
  };
}

/** The six faces of a box, each one block thick (for a box bigger than one `fill` takes). */
export function boxFaces({ min, max }: FloorBox): FloorBox[] {
  const [x1, y1, z1] = min;
  const [x2, y2, z2] = max;
  return [
    { min: [x1, y1, z1], max: [x2, y1, z2] },
    { min: [x1, y2, z1], max: [x2, y2, z2] },
    { min: [x1, y1 + 1, z1], max: [x2, y2 - 1, z1] },
    { min: [x1, y1 + 1, z2], max: [x2, y2 - 1, z2] },
    { min: [x1, y1 + 1, z1 + 1], max: [x1, y2 - 1, z2 - 1] },
    { min: [x2, y1 + 1, z1 + 1], max: [x2, y2 - 1, z2 - 1] },
  ];
}

/** The plot objective: each builder's plot number, `<ns>.msm_plot`. */
export const plotObjective = (namespace: string): string => `${namespace}.msm_plot`;

/** The holder of the number of plots dealt this round (the last plot judged). */
export const PLOTS_DEALT_HOLDER = 'plots_dealt';

/** The holder that is 1 while players build (walls kept, builders moved back), else 0. */
export const PLOTS_BUILDING_HOLDER = 'plots_building';

/** The holder of the seconds until the walls are built again. */
const REWALL_HOLDER = 'plots_rewall';

/** The block a plot's floor is made of when it is cleared. */
export const PLOT_FLOOR = 'minecraft:grass_block';

/** The block of the walls. */
export const PLOT_WALL = 'minecraft:barrier';

/** The game's `plots` mechanic, if it has one. */
export const plotsOf = (mechanics: readonly JsonObject[]): PlotsSettings | undefined => {
  const found = mechanics.find((one) => one.type === 'plots');
  return found === undefined ? undefined : readPlots(found);
};

/** A `fill` of `box` with `block`, in the game's dimension. */
function fillLine(build: GameBuild, box: FloorBox, block: string, outline = false): string {
  const [x1, y1, z1] = box.min;
  const [x2, y2, z2] = box.max;
  return build.form('in_run', {
    dimension: build.game.dimension,
    command: build.form(outline ? 'fill_outline' : 'fill', { x1, y1, z1, x2, y2, z2, block }),
  });
}

/** The lines that build plot `k`'s barrier box. */
export function wallLines(build: GameBuild, settings: PlotsSettings, k: number): string[] {
  const walls = plotWalls(settings, k);
  if (boxVolume(walls) <= FILL_LIMIT) return [fillLine(build, walls, PLOT_WALL, true)];
  return boxFaces(walls).flatMap((face) =>
    fillParts(face).map((part) => fillLine(build, part, PLOT_WALL)),
  );
}

/** The lines that clear plot `k`: air inside, a grass floor, things inside removed. */
export function resetLines(build: GameBuild, settings: PlotsSettings, k: number): string[] {
  const inside = plotInside(settings, k);
  const [x, y, z] = inside.min;
  const floor: FloorBox = { min: inside.min, max: [inside.max[0], y, inside.max[2]] };
  const above: FloorBox = { min: [x, y + 1, z], max: inside.max };
  const span = settings.size - 1;
  return [
    ...fillParts(above).map((part) => fillLine(build, part, 'minecraft:air')),
    ...fillParts(floor).map((part) => fillLine(build, part, PLOT_FLOOR)),
    build.form('in_run', {
      dimension: build.game.dimension,
      command: build.form('kill', {
        entities: `@e[type=!minecraft:player,x=${x},y=${y},z=${z},dx=${span},dy=${settings.height},dz=${span}]`,
      }),
    }),
  ];
}

/** The selector of plot `k`'s builder still in the round. */
const builderOf = (build: GameBuild, namespace: string, k: number): string =>
  `@a[tag=${build.names.tag('in')},scores={${plotObjective(namespace)}=${k}}]`;

/** Lowers the `plots` mechanic. */
export const lowerPlots: MechanicLowering = (mechanic, context): OutputFile[] => {
  const build = mechanicBuild(context);
  const { names, form, game } = build;
  const settings = readPlots(mechanic);
  const plot = plotObjective(game.namespace);
  const fn = (name: string): string => `plots/${name}`;
  const run = (name: string): string => build.run(fn(name));
  const inGame = (command: string): string =>
    form('in_run', { dimension: game.dimension, command });
  const plots = Array.from({ length: settings.count }, (_unused, i) => i + 1);

  const load = [form('objective_add', { objective: plot, criterion: 'dummy' })];
  const walls = plots.flatMap((k) => wallLines(build, settings, k));
  const starting = [
    build.setHolder(PLOTS_DEALT_HOLDER, 0),
    build.setHolder(PLOTS_BUILDING_HOLDER, 1),
    build.setHolder(REWALL_HOLDER, settings.rewallSeconds),
    form('score_reset', { holders: '@a', objective: plot }),
    ...(settings.resetBetweenRounds ? [run('reset')] : []),
    run('walls'),
  ];
  const deal = [
    form('score_add', {
      holders: names.holder(PLOTS_DEALT_HOLDER),
      objective: names.objective,
      score: 1,
    }),
    build.ifHolder(PLOTS_DEALT_HOLDER, `..${settings.count}`, run('take')),
    build.ifHolder(PLOTS_DEALT_HOLDER, `${settings.count + 1}..`, run('none')),
  ];
  const take = [
    form('score_operation', {
      holders: '@s',
      objective: plot,
      score_operation: '=',
      holder_2: names.holder(PLOTS_DEALT_HOLDER),
      objective_2: names.objective,
    }),
    form('game_mode', { game_mode: 'creative', players: '@s' }),
    run('home'),
    build.tell('@s', [
      { text: 'This is your plot: build here. It is plot ' },
      { score: { name: '@s', objective: plot } },
      { text: '.' },
    ]),
  ];
  const home = plots.map((k) => {
    const [x, y, z] = plotCentre(settings, k);
    return form('if_score_run', {
      holder: '@s',
      objective: plot,
      range: String(k),
      command: inGame(form('teleport', { entities: '@s', x, y, z })),
    });
  });
  const none = [
    form('score_remove', {
      holders: names.holder(PLOTS_DEALT_HOLDER),
      objective: names.objective,
      score: 1,
    }),
    build.say('@s', 'Every plot is taken, so you watch this round.'),
    build.run('out'),
  ];
  const keep = plots.map((k) => {
    const [x, y, z] = plotCorner(settings, k);
    const [cx, cy, cz] = plotCentre(settings, k);
    const span = settings.size - 1;
    return inGame(
      form('as_unless_entity_run', {
        entities: builderOf(build, game.namespace, k),
        entities_2: `@s[x=${x},y=${y},z=${z},dx=${span},dy=${settings.height},dz=${span}]`,
        command: form('teleport', { entities: '@s', x: cx, y: cy, z: cz }),
      }),
    );
  });
  const second = [build.ifHolder(PLOTS_BUILDING_HOLDER, '1', run('count'))];
  const count = [
    form('score_remove', {
      holders: names.holder(REWALL_HOLDER),
      objective: names.objective,
      score: 1,
    }),
    build.ifHolder(REWALL_HOLDER, '..0', run('rewall')),
  ];
  const rewall = [build.setHolder(REWALL_HOLDER, settings.rewallSeconds), run('walls')];
  const stop = [
    build.setHolder(PLOTS_BUILDING_HOLDER, 0),
    form('game_mode', {
      game_mode: 'adventure',
      players: `@a[scores={${plot}=1..}]`,
    }),
  ];

  const files: OutputFile[] = [
    ...build.loadFiles(fn('load'), load),
    build.file(fn('walls'), walls),
    build.file(fn('starting'), starting),
    build.onHook('starting', fn('starting')),
    build.file(fn('deal'), deal),
    build.onHook('player_in', fn('deal')),
    build.file(fn('take'), take),
    build.file(fn('home'), home),
    build.file(fn('none'), none),
    build.file(fn('second'), second),
    build.onHook('second', fn('second')),
    build.file(fn('count'), count),
    build.file(fn('rewall'), rewall),
    build.file(fn('stop'), stop),
    build.onHook('ended', fn('stop')),
    build.onHook('stopped', fn('stop')),
  ];
  if (settings.resetBetweenRounds) {
    files.push(
      build.file(
        fn('reset'),
        plots.flatMap((k) => resetLines(build, settings, k)),
      ),
    );
  }
  if (settings.moveBack) {
    files.push(
      build.file(fn('tick'), [build.ifHolder(PLOTS_BUILDING_HOLDER, '1', run('keep'))]),
      build.onHook('tick', fn('tick')),
      build.file(fn('keep'), keep),
    );
  }
  return files;
};

/** The ids the `plots` mechanic of a game writes. */
export const plotsGeneratedIds: MechanicIds = (mechanic, element) => {
  const names = namesOf(element);
  const settings = readPlots(mechanic);
  const functions = [
    'load',
    'walls',
    'starting',
    'deal',
    'take',
    'home',
    'none',
    'second',
    'count',
    'rewall',
    'stop',
  ];
  const hooks = ['starting', 'player_in', 'second', 'ended', 'stopped'];
  if (settings.resetBetweenRounds) functions.push('reset');
  if (settings.moveBack) {
    functions.push('tick', 'keep');
    hooks.push('tick');
  }
  return addGameIds(
    new IdList(),
    names,
    functions.map((name) => `plots/${name}`),
    hooks,
    true,
  )
    .add('objective', plotObjective(names.namespace))
    .done();
};
