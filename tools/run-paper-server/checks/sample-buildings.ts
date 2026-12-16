/**
 * The sample buildings on a Paper server (B1130; ADR 0145 A1): Copy a building must read a box out
 * of each dimension of a world a Paper server made, wherever Paper keeps it: in the target's own
 * layout or in Bukkit-style folders beside the world (`<name>_nether/DIM-1`,
 * `<name>_the_end/DIM1`). The suite notes which: Paper 26.3 build 273 made no Bukkit-style
 * folders for a new world (B1130, 2026-12-09); its Nether and End were under
 * `world/dimensions/minecraft/`.
 *
 * Run on the plain data pack of `fixtures/sample-buildings` (`--datapack`, its `lowered/<target>`
 * folder zipped): the well's function builds it in a cleared box walled in with stone (so no lava of
 * the world's own flows in) in the Overworld, the Nether and the End, the
 * game saves, and the app's own copy-building job (`readWorldBox` in
 * `app/src/main/copy-building/jobs.ts`) reads each box back, given the world folder and the two
 * folders beside it as main hands them over. Each must hold every block of the well's
 * expectations (`fixtures/sample-buildings/expectations.json`).
 *
 * The job is workspace TypeScript, loaded through `tools/shared/workspace-hooks.ts` when this
 * check runs; nothing else here needs it.
 */
import { access, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';
import type { CheckContext, Row } from './sample-game-modes.ts';

type Vec3 = [number, number, number];

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

/** A flat world, so that nothing of the Overworld's land is in the way. */
export const LEVEL_TYPE = 'minecraft:flat';
export const PROPERTIES = [
  'generate-structures=false',
  'generator-settings={"layers":[{"block":"minecraft:bedrock","height":1},{"block":"minecraft:dirt","height":2},{"block":"minecraft:grass_block","height":1}],"biome":"minecraft:plains"}',
];

/** The building, and where it is built in each dimension (its origin block). */
export const WELL = 'well';
export const SPOTS: readonly { dimension: string; spot: Vec3 }[] = [
  { dimension: 'minecraft:overworld', spot: [40, -60, 40] },
  { dimension: 'minecraft:the_nether', spot: [40, 64, 40] },
  { dimension: 'minecraft:the_end', spot: [40, 80, 40] },
];

/** What the box is walled in with before it is cleared: a block no fluid flows through. */
export const SHELL = 'minecraft:stone';

/** The corners of the box grown by one block on every side (the shell, the box inside it). */
export function shellOf(min: Vec3, max: Vec3): [number, number, number, number, number, number] {
  return [min[0] - 1, min[1] - 1, min[2] - 1, max[0] + 1, max[1] + 1, max[2] + 1];
}

/** The target whose Paper server this suite runs on: the only one with Paper (`Target.paper`). */
export const TARGET = 'mc-26.3';

/** The facts' folder layouts of a dimension, as `@msm/interop` reads them. */
type Layouts = Record<
  'current' | 'bukkit',
  Record<string, { worldSuffix?: string; region: string } | undefined>
>;

/** One building's first turn in the expectations: its function, box and cells. */
export interface Expected {
  function: string;
  from: Vec3;
  size: Vec3;
  palette: string[];
  /** 0 unchecked, 1 air, then the palette; `x + sx * (z + sz * y)`. */
  cells: Uint16Array;
}

/** Reads a building's plain turn out of the expectations file's text. */
export function expectedOf(text: string, name: string): Expected {
  const file = JSON.parse(text) as {
    buildings: {
      name: string;
      turns: { function: string; from: Vec3; size: Vec3; palette: string[]; cells: string }[];
    }[];
  };
  const turn = file.buildings.find((building) => building.name === name)?.turns[0];
  if (turn === undefined) throw new Error(`the expectations have no building ${name}`);
  const bytes = inflateRawSync(Buffer.from(turn.cells, 'base64'));
  const cells = new Uint16Array(bytes.length / 2);
  for (let index = 0; index < cells.length; index++) cells[index] = bytes.readUInt16LE(index * 2);
  return {
    function: turn.function,
    from: turn.from,
    size: turn.size,
    palette: turn.palette,
    cells,
  };
}

/**
 * Compares a box read from the save (`palette`, and `blocks` as x, y, z and a palette index a
 * block, air left out) with the expected cells. Returns the positions checked and what differs.
 */
export function compareBox(
  expected: Expected,
  read: { size: Vec3; palette: string[]; blocks: Int32Array },
): { checked: number; differ: string[] } {
  const [sx, , sz] = expected.size;
  const got = new Map<number, string>();
  for (let i = 0; i < read.blocks.length; i += 4) {
    const [x, y, z, state] = [
      read.blocks[i],
      read.blocks[i + 1],
      read.blocks[i + 2],
      read.blocks[i + 3],
    ] as number[];
    got.set(
      (x as number) + sx * ((z as number) + sz * (y as number)),
      read.palette[state as number] as string,
    );
  }
  const differ: string[] = [];
  if (read.size.join(',') !== expected.size.join(',')) {
    differ.push(`the box read is ${read.size.join('x')}, not ${expected.size.join('x')}`);
  }
  let checked = 0;
  expected.cells.forEach((cell, index) => {
    if (cell === 0) return;
    checked++;
    const wanted = cell === 1 ? 'minecraft:air' : (expected.palette[cell] as string);
    const found = got.get(index) ?? 'minecraft:air';
    if (found !== wanted) {
      const x = index % sx;
      const z = Math.floor(index / sx) % sz;
      const y = Math.floor(index / (sx * sz));
      differ.push(`${x},${y},${z}: ${found} for ${wanted}`);
    }
  });
  return { checked, differ };
}

export async function sampleBuildings(ctx: CheckContext): Promise<Row[]> {
  const rows: Row[] = [];
  const check = (test: string, name: string, pass: boolean, detail: unknown = ''): void => {
    const row = { test, name, pass, detail: String(detail).slice(0, 300) };
    rows.push(row);
    ctx.report(row);
  };
  const note = (test: string, name: string, detail: unknown): void => {
    const row = { test, name, pass: null, detail: String(detail).slice(0, 300) };
    rows.push(row);
    ctx.report(row);
  };
  const c = ctx.commands;
  const runDir = ctx.runDir;
  if (runDir === undefined) {
    check('sample_buildings', 'the run folder', false, 'the check was not told the run folder');
    return rows;
  }
  const expected = expectedOf(
    await readFile(join(root, 'fixtures', 'sample-buildings', 'expectations.json'), 'utf8'),
    WELL,
  );
  for (const { dimension, spot } of SPOTS) {
    const min: Vec3 = [
      spot[0] + expected.from[0],
      spot[1] + expected.from[1],
      spot[2] + expected.from[2],
    ];
    const max: Vec3 = [
      min[0] + expected.size[0] - 1,
      min[1] + expected.size[1] - 1,
      min[2] + expected.size[2] - 1,
    ];
    const forced = await c.ask(
      `execute in ${dimension} run forceload add ${min[0]} ${min[2]} ${max[0]} ${max[2]}`,
      /chunk/i,
    );
    // A shell of stone one block thick around the box first, then the box cleared: where the well
    // has no block, the land (netherrack, end stone) would stay, and the world's own lava beside
    // the box (the Nether's, on a seed that has some there) would flow into the well's air before
    // the save is read (CI, 2026-12-16). The shell keeps the check on MSM's placing.
    await c.ask(
      `execute in ${dimension} run fill ${shellOf(min, max).join(' ')} ${SHELL}`,
      /fill|No blocks|Successfully/i,
    );
    await c.ask(
      `execute in ${dimension} run fill ${min.join(' ')} ${max.join(' ')} minecraft:air`,
      /fill|No blocks|Successfully/i,
    );
    const built = await c.ask(
      `execute in ${dimension} positioned ${spot.join(' ')} run function ${expected.function}`,
      /function/i,
    );
    check(
      'sample_buildings',
      `${dimension}: the well's function runs`,
      built !== undefined,
      `${forced ?? 'no answer'}; ${built ?? 'no answer'}`,
    );
  }
  await ctx.sleep(1000);
  const saved = await c.ask('save-all flush', /^Saved the game/);
  check('sample_buildings', 'the game saves', saved !== undefined, saved ?? 'no answer');

  await import('../../shared/workspace-hooks.ts');
  const { createJobRunner } = await import(join(root, 'app/src/main/copy-building/jobs.ts'));
  const { builtInTargets } = await import(join(root, 'packages/targets/all/src/index.ts'));
  const target = (
    builtInTargets as {
      target: { id: string; loadBuildingFacts(): Promise<{ save: { folders: Layouts } }> };
    }[]
  ).find((entry) => entry.target.id === TARGET)?.target;
  if (target === undefined) throw new Error(`no target ${TARGET}`);
  const { folders } = (await target.loadBuildingFacts()).save;
  const exists = (path: string) =>
    access(path).then(
      () => true,
      () => false,
    );
  // Where the server put each dimension: the target's own layout, or the Bukkit-style one beside
  // the world (the facts' layouts, not written here).
  const beside: string[] = [];
  for (const { dimension } of SPOTS) {
    const found: string[] = [];
    for (const [layout, entry] of [
      ["the target's", folders.current[dimension]],
      ['Bukkit-style', folders.bukkit[dimension]],
    ] as const) {
      if (entry === undefined) continue;
      const folder = `world${entry.worldSuffix ?? ''}`;
      if (await exists(join(runDir, folder, entry.region))) {
        found.push(`${layout} ${folder}/${entry.region}`);
        if (entry.worldSuffix !== undefined && !beside.includes(join(runDir, folder)))
          beside.push(join(runDir, folder));
      }
    }
    note(
      'sample_buildings',
      `${dimension}: where Paper keeps its region files`,
      found.join(', ') || 'none found',
    );
  }
  const runner = createJobRunner();
  // As main hands the world over: the world folder and the folders beside it that exist.
  const world = { dir: join(runDir, 'world'), beside };
  let job = 0;
  for (const { dimension, spot } of SPOTS) {
    const min: Vec3 = [
      spot[0] + expected.from[0],
      spot[1] + expected.from[1],
      spot[2] + expected.from[2],
    ];
    const max: Vec3 = [
      min[0] + expected.size[0] - 1,
      min[1] + expected.size[1] - 1,
      min[2] + expected.size[2] - 1,
    ];
    job += 1;
    const out = await runner.run(
      {
        kind: 'job',
        job,
        targetId: TARGET,
        colours: null,
        request: {
          type: 'readWorldBox',
          as: 'copy',
          id: `well-${job}`,
          world,
          worldName: 'world',
          dimension,
          from: min,
          to: max,
        },
      },
      { ask: async () => ({ ok: true }) },
    );
    const answer = out.result as {
      ok: boolean;
      packed?: { size: Vec3; palette: string[]; blocks: Int32Array };
      report?: { chunks: { read: number; missing: number; notFull: number } };
      problems?: { message: string }[];
    };
    if (answer.ok !== true || answer.packed === undefined) {
      check(
        'sample_buildings',
        `${dimension}: the box is read from the save`,
        false,
        JSON.stringify(answer.problems ?? answer),
      );
      continue;
    }
    const compared = compareBox(expected, answer.packed);
    check(
      'sample_buildings',
      `${dimension}: the box read from the save is the well`,
      compared.differ.length === 0 && (answer.report?.chunks.read ?? 0) > 0,
      `${compared.checked} positions, ${compared.differ.length} differ${compared.differ.length > 0 ? ` (${compared.differ.slice(0, 4).join('; ')})` : ''}; chunks ${JSON.stringify(answer.report?.chunks)}`,
    );
  }
  return rows;
}
