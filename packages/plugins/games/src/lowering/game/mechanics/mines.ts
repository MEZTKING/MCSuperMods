/**
 * The mechanic `mines` of `msm:game` (ADR 0132 D12; B888, the B880 spike's K39 and K41, limits
 * GL27 to GL30 and GL34): mines that fill up again with a mix of blocks (Prison).
 *
 * A mine is a box of one of the project's areas, at most 32,768 blocks (32 by 32 by 32: one `fill`
 * and the game rule `max_block_modifications`, GL27). It fills up again the way K39 chose: any
 * player inside is moved to the mine's exit first, the box is filled with its first block (the
 * base), then each other block of the mix is placed over it by `place template` of a box of that
 * block alone, the mechanic's own template file (`mine-template.ts`), with an integrity and a seed
 * of its own drawn by `random value` (GL30: one seed for two ores nests them). The blocks are
 * placed in the mix's order and a later one covers an earlier one, so block `k` is placed with the
 * integrity `share(k) / (1 - share of the blocks after it)`, and every block ends up with its own
 * share of the box by weight (GL29: shares, not veins).
 *
 * A mine fills up again on its clock (`refill_seconds`) and, with `refill_share`, once that share of
 * it is mined: what was mined is counted once a second by `fill ... cave_air replace air` (GL34),
 * which turns each newly mined block's air to cave air and counts it. A mine whose `least_rank` is
 * above the first rank of the game's `ranks` is closed to lower ranks: a player of a lower rank in
 * its box is moved to its exit each tick, with a line saying which rank it is for (K41). A mine's
 * chunks are kept loaded while the game runs (`forceload`, GL28) and let go when it ends or stops.
 *
 * A kind lowers one element at a time and cannot read an area's corners: {@link minesAreaPatches}
 * (a project expander) copies each mine's area corners onto the lowered copy as `from` and `to`,
 * as `floorAreaExpander` does for the floor. A mine without them lowers only what needs no box
 * (the closing by rank uses the area's own tag, and nothing is filled).
 *
 * Functions under `<ns>:msm_games/game/<path>/mines/`:
 *
 * - `load` (every load): the objective `<ns>.msm_mined`, which holds each mine's mined count
 *   (`#<path>.mine<i>`) and clock (`#<path>.mine<i>.clock`);
 * - `start` (hook `starting`): the mines' chunks kept loaded, every mine filled;
 * - `<i>/refill`: players inside moved out, the box filled, the seeds drawn, `<i>/ores` run with
 *   them, the count and clock set to 0 and a line said;
 * - `<i>/ores` (a macro over the storage `<ns>:msm_games/game/<path>/mines`): the ores placed;
 * - `second` (hook `second`): each mine's clock and count, and its refill when due;
 * - `tick` (hook `tick`, only with closed mines): players of a lower rank moved out (`<i>/closed`);
 * - `stop` (hooks `ended`, `stopped`): the chunks let go.
 */
import type {
  Element,
  ElementPatch,
  Json,
  JsonObject,
  OutputFile,
  ProjectExpander,
  TargetFacts,
} from '@msm/plugin-api';
import { kindIfShared } from '../../kind-if-shared';
import { areaTag, blockPos, dataOf, isRecord, num, str, titleOf } from '../../shared-functions';
import type { GameNames } from '../names';
import type { MechanicLowering } from './index';
import {
  addGameIds,
  IdList,
  type MechanicBuild,
  type MechanicIds,
  mechanicBuild,
  mechanicObjective,
  namesOf,
} from './kill-pair';
import { mineTemplateFile } from './mine-template';
import { rankObjective, readRanks } from './ranks';

/**
 * Whether the Game Studio offers `mines` and its lowering is real: `true` since B888.
 */
export const MINES_LISTED = true;

/** The most blocks a mine may hold (32 by 32 by 32; `max_block_modifications`, GL27). */
export const MOST_MINE_BLOCKS = 32768;

/** The highest seed a refill draws (the spike's range). */
export const MOST_SEED = 2000000000;

/** One block of a mine's mix. */
export interface MineBlockSettings {
  readonly block: string;
  readonly weight: number;
}

/** One mine, with its defaults. */
export interface MineSettings {
  readonly name: string;
  readonly area: string;
  readonly blocks: readonly MineBlockSettings[];
  readonly refillSeconds: number;
  /** The share mined that fills it again, 10 to 100 per cent; `undefined` for the clock only. */
  readonly refillShare: number | undefined;
  readonly exit: readonly [number, number, number];
  readonly leastRank: string | undefined;
  /** The box, from the area's corners the expander copied (`undefined` until it has). */
  readonly box:
    | {
        readonly min: readonly [number, number, number];
        readonly max: readonly [number, number, number];
      }
    | undefined;
}

const ID = /^[a-z0-9_.-]+:[a-z0-9_./-]+$/;

const isPos = (value: Json | undefined): value is [number, number, number] =>
  Array.isArray(value) && value.length === 3 && value.every((n) => Number.isInteger(n));

/** Reads one mine. */
export function readMine(mine: JsonObject, index: number): MineSettings {
  const area = str(mine.area, '');
  const blocks = (Array.isArray(mine.blocks) ? mine.blocks : []).flatMap((one) => {
    if (!isRecord(one) || typeof one.block !== 'string' || !ID.test(one.block)) return [];
    return [
      { block: one.block, weight: Math.min(100, Math.max(1, Math.trunc(num(one.weight, 1)))) },
    ];
  });
  const share = typeof mine.refill_share === 'number' ? Math.trunc(mine.refill_share) : undefined;
  const least =
    typeof mine.least_rank === 'string' && mine.least_rank !== '' ? mine.least_rank : undefined;
  let box: MineSettings['box'];
  if (isPos(mine.from) && isPos(mine.to)) {
    const from = mine.from;
    const to = mine.to;
    box = {
      min: [Math.min(from[0], to[0]), Math.min(from[1], to[1]), Math.min(from[2], to[2])],
      max: [Math.max(from[0], to[0]), Math.max(from[1], to[1]), Math.max(from[2], to[2])],
    };
  }
  return {
    name: str(mine.name, '') || (area === '' ? `Mine ${index + 1}` : titleOf(area)),
    area,
    blocks: blocks.length === 0 ? [{ block: 'minecraft:stone', weight: 1 }] : blocks,
    refillSeconds: Math.min(3600, Math.max(30, Math.trunc(num(mine.refill_seconds, 300)))),
    refillShare: share === undefined ? undefined : Math.min(100, Math.max(10, share)),
    exit: blockPos(mine.exit),
    leastRank: least,
    box,
  };
}

/** Reads a `mines` mechanic's mines. */
export function readMines(mechanic: JsonObject): MineSettings[] {
  const list = Array.isArray(mechanic.mines) ? mechanic.mines : [];
  return list.flatMap((one, index) => (isRecord(one) ? [readMine(one, index)] : []));
}

/** A box's size `[x, y, z]`. */
export const boxSize = (box: NonNullable<MineSettings['box']>): [number, number, number] => [
  box.max[0] - box.min[0] + 1,
  box.max[1] - box.min[1] + 1,
  box.max[2] - box.min[2] + 1,
];

/** How many blocks a box holds. */
export const boxVolume = (box: NonNullable<MineSettings['box']>): number => {
  const [x, y, z] = boxSize(box);
  return x * y * z;
};

/**
 * Each block of a mine's mix with the integrity its template is placed with: the first is the
 * base (filled, integrity 1); every other covers what was placed before it, so its integrity is
 * its share over what the blocks after it leave (K39, GL29).
 */
export function mineIntegrities(blocks: readonly MineBlockSettings[]): number[] {
  const total = blocks.reduce((sum, one) => sum + one.weight, 0);
  const shares = blocks.map((one) => one.weight / total);
  return shares.map((share, k) => {
    if (k === 0) return 1;
    const after = shares.slice(k + 1).reduce((sum, one) => sum + one, 0);
    return Math.min(1, share / (1 - after));
  });
}

/** An integrity as `place template` takes it: four decimals at most, never 0. */
export function integrityText(integrity: number): string {
  const text = Math.max(0.0001, Math.min(1, integrity)).toFixed(4);
  return text.replace(/0+$/, '').replace(/\.$/, '.0');
}

/** The objective a mine's mined count and clock are kept on: `<ns>.msm_mined`. */
export const minedObjective = (namespace: string): string => mechanicObjective(namespace, 'mined');

/** The path of mine `i`'s template of its block `k` below the game's folder. */
export const mineTemplatePath = (i: number, k: number): string => `mines/${i}_${k}`;

/** The selector box of a mine (`x=..,dx=..`), every block of it inside. */
export function mineSelectorBox(box: NonNullable<MineSettings['box']>): string {
  const [x, y, z] = box.min;
  const [dx, dy, dz] = boxSize(box).map((n) => n - 1) as [number, number, number];
  return `x=${x},y=${y},z=${z},dx=${dx},dy=${dy},dz=${dz}`;
}

/** The rank index a mine needs (0 for anyone), from the game's `ranks`. */
export function leastRankIndex(mine: MineSettings, mechanics: readonly JsonObject[]): number {
  if (mine.leastRank === undefined) return 0;
  const ranks = mechanics.find((one) => one.type === 'ranks');
  if (ranks === undefined) return 0;
  return Math.max(
    0,
    readRanks(ranks).ranks.findIndex((rank) => rank.id === mine.leastRank),
  );
}

/** The structure file of a template of the game, `data/<ns>/<structure>/msm_games/game/<path>/<name>.nbt`. */
function templateFile(
  build: MechanicBuild,
  target: TargetFacts,
  name: string,
  contents: Uint8Array,
): OutputFile {
  const { game } = build;
  return {
    path: `data/${game.namespace}/${target.folders.data.structure}/msm_games/game/${game.path}/${name}.nbt`,
    contents,
    layer: 'datapack',
  };
}

/** The line that tells the players of the game `text`. */
const tellPlayers = (build: MechanicBuild, text: string): string =>
  build.say(`@a[tag=${build.names.tag('in')}]`, text);

/** Lowers the `mines` mechanic. */
export const lowerMines: MechanicLowering = (mechanic, context): OutputFile[] => {
  const mines = readMines(mechanic);
  if (mines.length === 0) return [];
  const build = mechanicBuild(context);
  const { game, names, target } = build;
  const objective = minedObjective(game.namespace);
  const rank = rankObjective(game.namespace);
  const storage = build.storage('mines');
  const inGame = (command: string): string =>
    build.form('in_run', { dimension: game.dimension, command });
  const holder = (name: string): string => names.holder(name);
  const files: OutputFile[] = [];
  const start: string[] = [];
  const stop: string[] = [];
  const second: string[] = [];
  const tick: string[] = [];

  mines.forEach((mine, i) => {
    const fn = (name: string): string => `mines/${i}/${name}`;
    const [ex, ey, ez] = mine.exit;
    const toExit = (entities: string): string =>
      build.form('teleport', { entities, x: ex + 0.5, y: ey, z: ez + 0.5 });
    const least = leastRankIndex(mine, game.mechanics);
    if (least > 0) {
      const ranks = game.mechanics.find((one) => one.type === 'ranks');
      const rankName =
        ranks === undefined
          ? mine.leastRank
          : (readRanks(ranks).ranks[least]?.name ?? mine.leastRank);
      // The mine and the layer above it: a player standing on a closed mine is moved off too.
      const inBox =
        mine.box === undefined
          ? `tag=${areaTag(mine.area)}`
          : mineSelectorBox({
              min: mine.box.min,
              max: [mine.box.max[0], mine.box.max[1] + 1, mine.box.max[2]],
            });
      tick.push(
        inGame(
          build.form('as_run', {
            entities: `@a[${inBox},scores={${rank}=..${least - 1}}]`,
            command: build.run(fn('closed')),
          }),
        ),
      );
      files.push(
        build.file(fn('closed'), [
          inGame(toExit('@s')),
          build.say('@s', `${mine.name} is for rank ${rankName} and up: rank up to mine here.`),
        ]),
      );
    }
    const box = mine.box;
    if (box === undefined) return;
    const [x1, y1, z1] = box.min;
    const [x2, y2, z2] = box.max;
    const size = boxSize(box);
    const volume = boxVolume(box);
    const integrities = mineIntegrities(mine.blocks);
    const [base] = mine.blocks as [MineBlockSettings];
    const mined = holder(`mine${i}`);
    const clock = holder(`mine${i}.clock`);
    const count = holder('mined');
    const ores: string[] = [];
    const seeds: string[] = [];
    mine.blocks.forEach((one, k) => {
      if (k === 0) return;
      const template = names.fn(mineTemplatePath(i, k));
      files.push(
        templateFile(
          build,
          target,
          mineTemplatePath(i, k),
          mineTemplateFile(size, one.block, target.dataVersion),
        ),
      );
      seeds.push(
        build.form('store_result_storage_run', {
          storage,
          nbt_path: `s${k}`,
          scale: 1,
          command: build.form('random_value', { min: 1, max: MOST_SEED }),
        }),
      );
      // A macro line (GL42: not checked offline): the seed drawn into the storage.
      ores.push(
        `$${inGame(
          build.form('place_template', {
            template,
            x: x1,
            y: y1,
            z: z1,
            rotation: 'none',
            mirror: 'none',
            integrity: integrityText(integrities[k] as number),
            seed: `$(s${k})`,
          }),
        )}`,
      );
    });
    const refill = [
      inGame(toExit(`@a[${mineSelectorBox(box)}]`)),
      inGame(build.form('fill', { x1, y1, z1, x2, y2, z2, block: base.block })),
      ...seeds,
      ...(ores.length === 0
        ? []
        : [build.form('function_with_storage', { function: names.fn(fn('ores')), storage })]),
      build.form('score_set', { holders: mined, objective, score: 0 }),
      build.form('score_set', { holders: clock, objective, score: 0 }),
      tellPlayers(build, `${mine.name} has filled up again.`),
    ];
    files.push(build.file(fn('refill'), refill));
    if (ores.length > 0) files.push(build.file(fn('ores'), ores));
    start.push(inGame(build.form('forceload_add', { x1, z1, x2, z2 })), build.run(fn('refill')));
    stop.push(inGame(build.form('forceload_remove', { x1, z1, x2, z2 })));
    second.push(
      build.form('score_add', { holders: clock, objective, score: 1 }),
      inGame(
        build.form('store_result_score_run', {
          holder: count,
          objective,
          command: build.form('fill_replace', {
            x1,
            y1,
            z1,
            x2,
            y2,
            z2,
            block: 'minecraft:cave_air',
            block_predicate: 'minecraft:air',
          }),
        }),
      ),
      build.form('score_operation', {
        holders: mined,
        objective,
        score_operation: '+=',
        holder_2: count,
        objective_2: objective,
      }),
    );
    if (mine.refillShare !== undefined) {
      const due = Math.max(1, Math.ceil((volume * mine.refillShare) / 100));
      second.push(
        build.form('if_score_run', {
          holder: mined,
          objective,
          range: `${due}..`,
          command: build.run(fn('refill')),
        }),
      );
    }
    second.push(
      build.form('if_score_run', {
        holder: clock,
        objective,
        range: `${mine.refillSeconds}..`,
        command: build.run(fn('refill')),
      }),
    );
  });

  files.push(
    ...build.loadFiles('mines/load', [
      build.form('objective_add', { objective, criterion: 'dummy' }),
    ]),
  );
  if (start.length > 0) {
    files.push(
      build.file('mines/start', start),
      build.file('mines/second', second),
      build.file('mines/stop', stop),
      build.onHook('starting', 'mines/start'),
      build.onHook('second', 'mines/second'),
      build.onHook('ended', 'mines/stop'),
      build.onHook('stopped', 'mines/stop'),
    );
  }
  if (tick.length > 0)
    files.push(build.file('mines/tick', tick), build.onHook('tick', 'mines/tick'));
  return files;
};

/** The ids the `mines` mechanic writes, for `gamesGeneratedIds`. */
export const minesGeneratedIds: MechanicIds = (mechanic, element) => {
  const mines = readMines(mechanic);
  if (mines.length === 0) return {};
  const names = namesOf(element);
  const game = dataOf(element.data);
  const mechanics = (Array.isArray(game.mechanics) ? game.mechanics : []).filter(isRecord);
  const functions = ['mines/load'];
  const hooks: string[] = [];
  const list = new IdList();
  let filled = false;
  let closed = false;
  mines.forEach((mine, i) => {
    if (leastRankIndex(mine, mechanics) > 0) {
      closed = true;
      functions.push(`mines/${i}/closed`);
    }
    // The registry view and the checker read the project before the expander copies the
    // corners, so a mine that names an area counts as boxed here (B888's merge).
    if (mine.box === undefined && mine.area === '') return;
    filled = true;
    functions.push(`mines/${i}/refill`);
    if (mine.blocks.length > 1) functions.push(`mines/${i}/ores`);
    mine.blocks.forEach((_one, k) => {
      if (k > 0) list.add('structure', names.fn(mineTemplatePath(i, k)));
    });
  });
  if (filled) {
    functions.push('mines/start', 'mines/second', 'mines/stop');
    hooks.push('starting', 'second', 'ended', 'stopped');
  }
  if (closed) {
    functions.push('mines/tick');
    hooks.push('tick');
  }
  return addGameIds(list, names, functions, hooks, true)
    .add('objective', minedObjective(names.namespace))
    .done();
};

/** The game's names, for the round view and tests. */
export type { GameNames };

/**
 * The project expander that gives each mine of a game's `mines` its area's corners (`from` and
 * `to`) on the copy that is lowered, so the mine can be filled: a kind lowers one element at a
 * time and cannot read the area itself (as `floorAreaExpander` does for the floor). A mine that
 * already has both corners, or whose area the project does not have, is left as it is (the check
 * reports a missing area).
 */
export const minesAreaExpander: ProjectExpander = {
  id: 'msm.games.mines-area',
  kinds: ['msm:game', 'msm:area'],
  expand: ({ elements }) => ({ patches: minesAreaPatches(elements), problems: [] }),
};

/** The patches of {@link minesAreaExpander}. */
export function minesAreaPatches(elements: readonly Element[]): ElementPatch[] {
  const areas = new Map<string, JsonObject>(
    elements.filter((one) => one.kind === 'msm:area').map((one) => [one.id, dataOf(one.data)]),
  );
  const patches: ElementPatch[] = [];
  const kindOf = kindIfShared(elements);
  for (const game of elements.filter((one) => one.kind === 'msm:game')) {
    const mechanics = dataOf(game.data).mechanics;
    if (!Array.isArray(mechanics)) continue;
    mechanics.forEach((mechanic, index) => {
      if (!isRecord(mechanic) || mechanic.type !== 'mines' || !Array.isArray(mechanic.mines)) {
        return;
      }
      mechanic.mines.forEach((mine, m) => {
        if (!isRecord(mine) || (isPos(mine.from) && isPos(mine.to))) return;
        const area = typeof mine.area === 'string' ? areas.get(mine.area) : undefined;
        if (area === undefined || !isPos(area.from) || !isPos(area.to)) return;
        const origin = {
          elementId: game.id,
          ...kindOf(game),
          pointer: `/mechanics/${index}/mines/${m}/area`,
        };
        for (const corner of ['from', 'to'] as const) {
          patches.push({
            elementId: game.id,
            ...kindOf(game),
            path: ['mechanics', index, 'mines', m, corner],
            value: area[corner] as Json,
            origin,
          });
        }
      });
    });
  }
  return patches;
}

/**
 * The game `element` with every mine's corners copied from the project's areas (the expander's
 * patches applied), for tests and the app's round view where the expansion does not run.
 */
export function withMineBoxes(element: Element, elements: readonly Element[]): Element {
  const patches = minesAreaPatches([element, ...elements.filter((one) => one.kind === 'msm:area')]);
  if (patches.length === 0) return element;
  const data = structuredClone(element.data) as JsonObject;
  for (const patch of patches) {
    let at: Json = data;
    const path = patch.path;
    for (const key of path.slice(0, -1)) {
      at = (at as Record<string | number, Json>)[key as never] as Json;
    }
    (at as Record<string | number, Json>)[path[path.length - 1] as never] = patch.value as Json;
  }
  return { ...element, data };
}
