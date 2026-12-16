/**
 * The lobby 2 lowered (B745; ADR 0132 D10, the spike's K23, K26 and K28) on every built-in
 * target: the goldens of the round engine's own files for each lobby sample
 * (`fixtures/<target id>/expected/game/lobby_<sample>.json`, `UPDATE_GOLDENS=1` rewrites them);
 * every function line of the samples and their pieces through `@msm/schemas/mcfunction` with no
 * error and no warning (the team areas' selectors, the ready trigger, the board's macro); the
 * lines that matter read back; and `gamesGeneratedIds` against the files.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { OutputFile } from '@msm/plugin-api';
import { defaultFunctionUri } from '@msm/schemas/mcfunction';
import { builtInTargets, type TargetBundle } from '@msm/targets';
import { beforeAll, describe, expect, it } from 'vitest';
import { gameKind, gamesGeneratedIds, gamesKinds, LOBBY_2_LISTED } from '../../src/index';
import { lobbyFiles, readyObjective } from '../../src/lowering/game/lobby';
import { rolesFiles } from '../../src/lowering/game/roles';
import { roundFiles } from '../../src/lowering/game/round';
import { lowerOn } from '../on-target';
import { projectIdsOf, textOf, toolsFor } from '../pieces-support';
import { LOBBY_PIECES, LOBBY_SAMPLES, lobbyElement } from './lobby-samples';
import { type GameSample, PIECES, SAMPLE_EXTRA_IDS } from './samples';

const UPDATE = process.env.UPDATE_GOLDENS === '1';

const sorted = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(sorted);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, sorted((value as Record<string, unknown>)[key])]),
    );
  }
  return value;
};

/** The round engine's own files of a lobby sample. */
function engineFiles(sample: GameSample, bundle: TargetBundle): OutputFile[] {
  const element = lobbyElement(sample);
  const context = { element, namespace: 'demo', target: bundle.target };
  return [...roundFiles(context), ...lobbyFiles(context), ...rolesFiles(context)];
}

/** Every lobby sample and piece lowered whole by its kind. */
async function allFiles(bundle: TargetBundle): Promise<OutputFile[]> {
  const out: OutputFile[] = [];
  for (const sample of [...LOBBY_SAMPLES, ...PIECES, ...LOBBY_PIECES]) {
    const kind = gamesKinds.find((entry) => entry.id === sample.kind);
    if (kind === undefined) throw new Error(`no kind ${sample.kind}`);
    out.push(...(await lowerOn(bundle.target, kind.lower(lobbyElement(sample), bundle.target))));
  }
  return out;
}

const golden = (files: readonly OutputFile[]): string =>
  `${JSON.stringify(
    sorted(
      files.map((file) => ({
        path: file.path,
        layer: file.layer,
        schema: file.schema ?? null,
        merge: file.merge ?? null,
        ...(file.language === undefined
          ? { contents: file.contents }
          : { language: file.language, lines: textOf(file).split('\n') }),
      })),
    ),
    null,
    2,
  )}\n`;

/** The lines of the function at `path` below the race's game folder. */
const linesOf = (files: readonly OutputFile[], game: string, path: string): string[] => {
  const file = files.find(
    (one) => one.path === `data/demo/function/msm_games/game/${game}/${path}.mcfunction`,
  );
  if (file === undefined) throw new Error(`no function ${path}`);
  return textOf(file)
    .split('\n')
    .filter((line) => line !== '');
};

describe('the lobby 2 flag', () => {
  it('is listed', () => {
    expect(LOBBY_2_LISTED).toBe(true);
    expect(readyObjective('demo')).toBe('demo.msm_ready');
  });
});

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle] as const))(
  'the lobby 2 lowered for %s',
  (targetId, bundle) => {
    beforeAll(async () => {
      await toolsFor(bundle);
    });

    it.each(LOBBY_SAMPLES.map((sample) => [sample.name, sample] as const))(
      '%s matches the golden',
      async (_name, sample) => {
        const actual = golden(engineFiles(sample, bundle));
        const url = new URL(
          `../fixtures/${targetId}/expected/game/lobby_${sample.name}.json`,
          import.meta.url,
        );
        if (UPDATE) {
          await mkdir(dirname(fileURLToPath(url)), { recursive: true });
          await writeFile(url, actual);
        }
        expect(actual).toBe(await readFile(url, 'utf8'));
      },
    );

    it('every function line passes the mcfunction checker with no error and no warning', async () => {
      const tools = await toolsFor(bundle);
      const all = await allFiles(bundle);
      const folders = bundle.target.folders.data;
      const projectIds = projectIdsOf(all, folders, SAMPLE_EXTRA_IDS);
      const found: string[] = [];
      let lines = 0;
      for (const file of all.filter((entry) => entry.language === 'mcfunction')) {
        const match = /^data\/([^/]+)\/[^/]+\/(.+)\.mcfunction$/.exec(file.path);
        const [, namespace, path] = match as unknown as [string, string, string];
        lines += textOf(file)
          .split('\n')
          .filter((line) => line.trim() !== '').length;
        const problems = await tools.mcfunction.check(textOf(file), {
          uri: defaultFunctionUri(namespace, path, folders.function),
          projectIds,
        });
        for (const problem of problems) {
          if (problem.severity === 'error' || problem.severity === 'warning') {
            found.push(`${file.path}:${problem.line + 1} ${problem.severity} ${problem.message}`);
          }
        }
      }
      expect(found).toEqual([]);
      expect(lines).toBeGreaterThan(200);
    }, 180_000);

    it('walks players onto a team, takes ready by trigger and writes the board as a time', async () => {
      const files = engineFiles(LOBBY_SAMPLES[0] as GameSample, bundle);
      const waiting = linesOf(files, 'race', 'state/waiting').join('\n');
      // K23: the team area's own tag (its whole box, by the area's predicate) moves a player who
      // is not on the team yet.
      expect(waiting).toContain('@a[tag=demo.area.red_pad,team=!demo.red,gamemode=!spectator]');
      expect(waiting).toContain('@a[tag=demo.area.blue_pad,team=!demo.blue,gamemode=!spectator]');
      expect(waiting).toContain('demo:msm_games/game/race/lobby/team/1');
      // K28: a trigger use is read and the trigger enabled again.
      expect(waiting).toContain('@a[scores={demo.msm_ready=1}]');
      expect(waiting).toContain('@a[scores={demo.msm_ready=2..}]');
      const rearm = linesOf(files, 'race', 'lobby/ready/yes').join('\n');
      expect(rearm).toContain('scoreboard players enable @s demo.msm_ready');
      // K26: the time as text through a macro, fixed number format on the chosen objective.
      const write = linesOf(files, 'race', 'lobby/board/write');
      expect(write).toEqual([
        '$scoreboard players display numberformat @s demo.best_time fixed {"text":"$(m):$(s1)$(s2).$(c1)$(c2)"}',
      ]);
      const show = linesOf(files, 'race', 'lobby/board/show').join('\n');
      expect(show).toContain('scoreboard objectives setdisplay sidebar demo.best_time');
      const load = files.find((one) => one.path.endsWith('/race/load.mcfunction'));
      expect(load === undefined ? '' : textOf(load)).toContain(
        'scoreboard objectives add demo.msm_ready trigger',
      );
    });

    it('starts a duel at a count of ready players and shows plain numbers', () => {
      const files = engineFiles(LOBBY_SAMPLES[1] as GameSample, bundle);
      const second = linesOf(files, 'duel', 'second/waiting').join('\n');
      expect(second).toContain(
        'if score #duel.ready demo.msm_game matches 2.. run function demo:msm_games/game/duel/start',
      );
      expect(files.some((one) => one.path.includes('/duel/lobby/board/write'))).toBe(false);
      expect(files.some((one) => one.path.includes('/duel/lobby/team/'))).toBe(false);
    });

    it.each(LOBBY_SAMPLES.map((sample) => [sample.name, sample] as const))(
      'gamesGeneratedIds lists every id %s defines and no other',
      async (_name, sample) => {
        const element = lobbyElement(sample);
        const files = await lowerOn(bundle.target, gameKind.lower(element, bundle.target));
        const ids = projectIdsOf(files, bundle.target.folders.data);
        expect(gamesGeneratedIds(element)).toEqual(
          Object.fromEntries(Object.entries(ids).sort(([a], [b]) => (a < b ? -1 : 1))),
        );
      },
    );
  },
);
