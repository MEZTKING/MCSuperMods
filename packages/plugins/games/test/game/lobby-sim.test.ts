/**
 * The lobby 2 played through in Try it's function engine (B745; ADR 0132 D10, the spike's K23,
 * K26 and K28): a lowered race and its pieces run in `@msm/sim`'s `LocalWorldSource` with four
 * practice players while Try it's own player watches from outside. They walk into the two team
 * areas and are on those teams; each says ready with `/trigger` (once until the game enables it
 * again); once all are ready the countdown runs and the round starts with the teams they walked
 * to; a best time on the board shows as `m:ss.cc` text; the round is won and everyone goes back
 * to the lobby, where the ready marks are cleared for the next round. A ready count starts a
 * round as soon as that many are ready. The sim is loaded by file path, as `round-sim.test.ts`
 * loads it.
 */
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { Element, Json, OutputFile } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { beforeAll, describe, expect, it } from 'vitest';
import { gamesKinds } from '../../src/index';
import { ENDING_SECONDS } from '../../src/lowering/game/names';
import { element } from '../pieces-support';

type Place =
  | { readonly pos: readonly [number, number, number] }
  | {
      readonly box: {
        readonly from: readonly [number, number, number];
        readonly to: readonly [number, number, number];
      };
    };

/** The parts of `@msm/sim`'s `LocalWorldSource` this test reads. */
interface SimSource {
  tick(): void;
  chat(line: string): { result: string; answer: readonly string[] };
  readonly practice: {
    add(name: string, options?: { at?: Place }): unknown;
    act(action: Record<string, Json | Place>): { ok: boolean; said: string };
    setUserAway(away: boolean): void;
    views(): readonly {
      name: string;
      team: string | null;
      pos: readonly [number, number, number];
      walking: boolean;
    }[];
  };
  readonly functions: {
    readonly state: {
      score(holder: string, objective: string): number | undefined;
      readonly tags: ReadonlyMap<string, ReadonlySet<string>>;
      readonly holderDisplays: ReadonlyMap<string, { numberFormat?: string }>;
    };
  };
  readonly lines: readonly { readonly text: string; readonly onlyInMinecraft?: boolean }[];
}

interface SimModule {
  LocalWorldSource: new (options: {
    files: Map<string, string | Uint8Array>;
    target: unknown;
    seed?: number;
    logLimit?: number;
  }) => SimSource;
}

const REPO_ROOT = fileURLToPath(new URL('../../../../../', import.meta.url));

let sim: SimModule;
beforeAll(async () => {
  sim = (await import(
    pathToFileURL(join(REPO_ROOT, 'packages/sim/src/index.ts')).href
  )) as SimModule;
}, 120_000);

const [bundle] = builtInTargets;
if (bundle === undefined) throw new Error('no built-in target');
const target = bundle.target;

/** The lowered files of `elements`, every tag file merged as the export merges them. */
async function lowered(elements: readonly Element[]): Promise<Map<string, string | Uint8Array>> {
  const byPath = new Map<string, OutputFile[]>();
  for (const one of elements) {
    const kind = gamesKinds.find((entry) => entry.id === one.kind);
    if (kind === undefined) throw new Error(`no kind ${one.kind}`);
    for (const file of await kind.lower(one, target)) {
      byPath.set(file.path, [...(byPath.get(file.path) ?? []), file]);
    }
  }
  const files = new Map<string, string | Uint8Array>();
  for (const [path, list] of byPath) {
    const [first] = list;
    if (first === undefined) continue;
    if (first.contents instanceof Uint8Array) files.set(path, first.contents);
    else if (first.merge === 'tag') {
      const values = list.flatMap((file) => (file.contents as { values: string[] }).values);
      files.set(path, JSON.stringify({ values }));
    } else files.set(path, JSON.stringify(first.contents));
  }
  return files;
}

const RED_PAD = { from: [2, 1, 2], to: [5, 3, 5] } as const;
const BLUE_PAD = { from: [26, 1, 26], to: [29, 3, 29] } as const;

const area = (id: string, box: { from: readonly number[]; to: readonly number[] }): Element =>
  element('msm:area', id, {
    name: id,
    dimension: 'minecraft:overworld',
    from: [...box.from],
    to: [...box.to],
  });

const PIECES: readonly Element[] = [
  element('msm:team', 'demo:red', { name: 'Red', colour: 'red' }),
  element('msm:team', 'demo:blue', { name: 'Blue', colour: 'blue' }),
  area('demo:lobby', { from: [0, 0, 0], to: [31, 10, 31] }),
  area('demo:red_pad', RED_PAD),
  area('demo:blue_pad', BLUE_PAD),
  element('msm:objective', 'demo:laps', {
    criterion: 'dummy',
    name: 'Laps',
    display: 'none',
    render: 'integer',
  }),
  element('msm:objective', 'demo:best_time', {
    criterion: 'dummy',
    name: 'Best time',
    display: 'none',
    render: 'integer',
  }),
];

const race = (ready: Json): Element =>
  element('msm:game', 'demo:race', {
    type: 'custom',
    name: 'Race',
    players: { min: 2, max: 8 },
    round: {
      kind: 'rounds',
      start: 'command',
      countdown: 2,
      win: [{ type: 'score_target', objective: 'demo:laps', target: 1, by: 'teams' }],
      after: 'lobby',
    },
    lobby: {
      spawn: [16, 1, 16],
      area: 'demo:lobby',
      teams: 'auto',
      team_areas: [
        { team: 'demo:red', area: 'demo:red_pad' },
        { team: 'demo:blue', area: 'demo:blue_pad' },
      ],
      ready,
      board: { objective: 'demo:best_time', shows: 'time', slot: 'sidebar' },
    },
    mechanics: [
      {
        type: 'team_base',
        bases: [
          { team: 'demo:red', bed: [8, 1, 12], spawn: [8, 1, 14] },
          { team: 'demo:blue', bed: [24, 1, 12], spawn: [24, 1, 14] },
        ],
        respawn_seconds: 5,
      },
    ],
  });

const OBJECTIVE = 'demo.msm_game';
const PLAYERS = ['Ann', 'Bo', 'Cy', 'Di'] as const;

async function play(ready: Json) {
  const source = new sim.LocalWorldSource({
    files: await lowered([race(ready), ...PIECES]),
    target,
    seed: 1,
    logLimit: 100_000,
  });
  source.chat('/fill 0 0 0 31 0 31 minecraft:stone');
  source.practice.setUserAway(true);
  for (const name of PLAYERS) source.practice.add(name, { at: { pos: [16, 1, 16] } });
  return {
    source,
    state: () => source.functions.state.score('#race.state', OBJECTIVE),
    ticks: (n: number) => {
      for (let i = 0; i < n; i += 1) source.tick();
    },
    /** What Ann was told: lines to everyone, and lines to Ann alone (`To Ann: `). */
    heard: () =>
      source.lines
        .filter((line) => !line.onlyInMinecraft)
        .map((line) => line.text)
        .filter((text) => text.startsWith('To Ann: ') || !/^To [^:]+: /.test(text))
        .map((text) => text.replace(/^To Ann: /, '')),
    view: (name: string) => source.practice.views().find((one) => one.name === name),
    ready: (name: string) => source.functions.state.tags.get(name)?.has('demo.game.race.ready'),
  };
}

describe('the lobby 2 in Try it', () => {
  it('picks two teams by walking, starts when all are ready, shows a time and comes back', async () => {
    const { source, state, ticks, heard, view, ready } = await play({
      by: 'trigger',
      needed: 'all',
    });
    ticks(2);
    expect(state()).toBe(0);
    expect(heard()).toContain('Walk into a team’s area to join that team.');

    // K23: walking into a team's area puts the player on that team.
    for (const [i, name] of PLAYERS.entries()) {
      const box = i < 2 ? RED_PAD : BLUE_PAD;
      expect(source.practice.act({ do: 'walk', who: name, to: { box } }).ok).toBe(true);
    }
    ticks(200);
    expect(PLAYERS.map((name) => view(name)?.team)).toEqual(['Red', 'Red', 'Blue', 'Blue']);
    expect(heard()).toContain('Ann joined Red.');
    expect(heard()).toContain('Di joined Blue.');
    expect(source.functions.state.score('Cy', 'demo.msm_team')).toBe(2);

    // K28: ready by /trigger; three of four is not enough.
    for (const name of PLAYERS.slice(0, 3)) {
      expect(
        source.practice.act({ do: 'trigger', who: name, objective: 'demo.msm_ready' }).ok,
      ).toBe(true);
    }
    ticks(21);
    expect(heard()).toContain('Ann is ready.');
    expect(ready('Cy')).toBe(true);
    expect(ready('Di')).not.toBe(true);
    expect(state()).toBe(0);
    // Said again, once enabled again: still ready, said once.
    source.practice.act({ do: 'trigger', who: 'Ann', objective: 'demo.msm_ready' });
    ticks(21);
    expect(heard().filter((line) => line === 'Ann is ready.')).toHaveLength(1);

    source.practice.act({ do: 'trigger', who: 'Di', objective: 'demo.msm_ready' });
    ticks(21);
    expect(heard()).toContain('Di is ready.');
    expect(state()).toBe(1);
    ticks(60);
    expect(state()).toBe(2);
    expect(heard()).toContain('Race: the round has started.');
    // The teams they walked to are the teams they play on; the ready marks are gone.
    expect(PLAYERS.map((name) => view(name)?.team)).toEqual(['Red', 'Red', 'Blue', 'Blue']);
    expect(PLAYERS.some((name) => ready(name))).toBe(false);

    // K26: a best time of 1234 ticks shows as text on the board.
    source.chat('/scoreboard players set Ann demo.best_time 1234');
    ticks(21);
    expect(source.functions.state.holderDisplays.get('demo.best_time\nAnn')?.numberFormat).toBe(
      '1:01.70',
    );
    expect(source.functions.state.score('Ann', 'demo.best_time')).toBe(1234);

    // Red wins; everyone goes back to the lobby and can ready up again.
    source.chat('/scoreboard players set Bo demo.laps 1');
    ticks(2);
    expect(state()).toBe(3);
    ticks(20 * ENDING_SECONDS + 2);
    expect(state()).toBe(0);
    for (const name of PLAYERS) {
      const pos = view(name)?.pos ?? [0, 0, 0];
      expect([pos[0], pos[2]], name).toEqual([16.5, 16.5]);
    }
    source.practice.act({ do: 'trigger', who: 'Bo', objective: 'demo.msm_ready' });
    ticks(21);
    expect(ready('Bo')).toBe(true);
    expect(heard().filter((line) => line === 'Bo is ready.')).toHaveLength(2);
  });

  it('starts at a count of ready players, and a player can take it back', async () => {
    const { source, state, ticks, heard, ready } = await play({
      by: 'trigger',
      needed: 'count',
      count: 2,
    });
    // The game enables the trigger once a second.
    ticks(21);
    expect(source.practice.act({ do: 'trigger', who: 'Ann', objective: 'demo.msm_ready' }).ok).toBe(
      true,
    );
    ticks(21);
    expect(state()).toBe(0);
    source.practice.act({ do: 'trigger', who: 'Ann', objective: 'demo.msm_ready', value: 2 });
    ticks(21);
    expect(ready('Ann')).not.toBe(true);
    expect(heard()).toContain('Ann is not ready any more.');
    source.practice.act({ do: 'trigger', who: 'Bo', objective: 'demo.msm_ready' });
    source.practice.act({ do: 'trigger', who: 'Cy', objective: 'demo.msm_ready' });
    ticks(21);
    expect(state()).toBe(1);
  });
});
