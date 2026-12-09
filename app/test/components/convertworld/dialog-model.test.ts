/**
 * Convert a world's dialog model (B1146; ADR 0146 D1, A2, A3, A5, A6): **To**'s order, **Where**'s
 * places, the panel **What will not come along** for a Java world going back a version, a
 * server world and a 26.4 source and result, the progress words and the report main sent.
 */
import { describe, expect, it } from 'vitest';
import {
  asksForPlayer,
  orderRoutes,
  PACKING_SENTENCE,
  playerLabel,
  progressView,
  projectBlocks,
  refusalTitle,
  reportView,
  sourceGroups,
  spaceWords,
  stepsSeen,
  whereChoices,
  willNotComeAlong,
} from '../../../src/renderer/src/convertworld/dialog-model';
import type {
  ConvertWorldLine,
  ConvertWorldPlan,
  ConvertWorldRoute,
} from '../../../src/shared/convert-world';

const route = (
  id: string,
  edition: 'java' | 'bedrock',
  extra: Partial<ConvertWorldRoute> = {},
): ConvertWorldRoute => ({
  id,
  edition,
  name: id,
  how: 'converter',
  older: false,
  default: false,
  note: null,
  ...extra,
});

function plan(extra: Partial<ConvertWorldPlan> = {}): ConvertWorldPlan {
  return {
    id: 'plan-1',
    source: { id: 's', name: 'New World', edition: 'java', version: 'Java 26.3' },
    routes: [],
    route: 'r',
    runs: 1,
    upgrade: false,
    where: null,
    resultName: 'New World (Bedrock 1.26.60)',
    players: [],
    needsPlayer: false,
    player: null,
    space: { worldBytes: 100 * 1024 ** 2, neededBytes: 300 * 1024 ** 2, freeBytes: 2 * 1024 ** 3 },
    heap: { megabytes: 2048, mayBeTooLarge: false },
    mapping: [],
    willNotComeAlong: [],
    notes: [],
    eulaNeeded: false,
    downloadsConverter: true,
    problems: [],
    canStart: true,
    ...extra,
  };
}

const keys = (lines: readonly ConvertWorldLine[]) => lines.map((line) => line.key);

describe('To and Where', () => {
  it('puts Bedrock first for a Java world and older versions apart', () => {
    const routes = [
      route('java:26.4', 'java', { how: 'game' }),
      route('bedrock:old', 'bedrock', { older: true }),
      route('bedrock:1.26.60', 'bedrock', { default: true }),
      route('java:1.21', 'java', { older: true }),
    ];
    const ordered = orderRoutes(plan({ routes }));
    expect(ordered.shown.map((entry) => entry.id)).toEqual(['bedrock:1.26.60', 'java:26.4']);
    expect(ordered.older.map((entry) => entry.id)).toEqual(['bedrock:old', 'java:1.21']);
  });

  it('puts Java 26.3, the default, first for a Bedrock world', () => {
    const routes = [route('java:26.4', 'java'), route('java:26.3', 'java', { default: true })];
    const ordered = orderRoutes(
      plan({ routes, source: { id: 's', name: 'B', edition: 'bedrock', version: '1.26.60' } }),
    );
    expect(ordered.shown.map((entry) => entry.id)).toEqual(['java:26.3', 'java:26.4']);
  });

  it('offers the places of the result’s edition, a folder, and a .mcworld file for Bedrock', () => {
    const destinations = [
      { id: 'saves:prism', kind: 'saves' as const, edition: 'java' as const, name: 'Prism' },
      { id: 'bedrock:0', kind: 'bedrock' as const, edition: 'bedrock' as const, name: 'Bedrock' },
      { id: 'chosen:1', kind: 'folder' as const, edition: null, name: 'Worlds' },
    ];
    expect(whereChoices(destinations, 'java').map((choice) => choice.id)).toEqual([
      'saves:prism',
      'chosen:1',
      'choose-folder',
    ]);
    expect(whereChoices(destinations, 'bedrock').map((choice) => choice.id)).toEqual([
      'bedrock:0',
      'chosen:1',
      'choose-folder',
      'choose-mcworld',
    ]);
  });

  it('groups the sources Java first, by place', () => {
    const groups = sourceGroups([
      {
        id: 'b',
        name: 'Phone world',
        edition: 'bedrock',
        kind: 'bedrock',
        place: 'Bedrock',
        version: null,
        lastPlayed: null,
      },
      {
        id: 'a',
        name: 'New World',
        edition: 'java',
        kind: 'game',
        place: 'Prism',
        version: '26.3',
        lastPlayed: null,
      },
    ]);
    expect(groups.map((group) => group.label)).toEqual(['Java: Prism', 'Bedrock: Bedrock']);
  });
});

describe('What will not come along (A3)', () => {
  it('is shown on a Java world going back a version, mobs first, though main listed them later', () => {
    const panel = willNotComeAlong(
      plan({
        routes: [route('java:1.21', 'java', { older: true })],
        route: 'java:1.21',
        willNotComeAlong: [
          { key: 'datapacks', text: 'The data packs are copied across as they are.' },
          { key: 'entities', text: 'Mobs and other entities are not carried: 324.', count: 324 },
          { key: 'never', text: 'Also not carried: raids.' },
        ],
      }),
    );
    expect(panel?.title).toBe('What will not come along');
    expect(keys(panel?.lines ?? [])).toEqual(['entities', 'datapacks', 'never']);
  });

  it('still says the converter never carries mobs when the world has none', () => {
    const panel = willNotComeAlong(plan({ willNotComeAlong: [] }));
    expect(keys(panel?.lines ?? [])).toEqual(['entities']);
    expect(panel?.lines[0]?.text).toMatch(/never carried/);
  });

  it('asks which player is you on a server world, and says the others stay behind', () => {
    const server = plan({
      needsPlayer: true,
      players: [
        { uuid: '0a1b2c3d-0000-0000-0000-000000000001', name: 'Ann', lastPlayed: null },
        {
          uuid: '0a1b2c3d-0000-0000-0000-000000000002',
          name: null,
          lastPlayed: '2026-12-01T10:00:00.000Z',
        },
      ],
      willNotComeAlong: [
        { key: 'players', text: 'No player is carried: 2 players’ things stay behind.', count: 2 },
        { key: 'entities', text: 'Mobs and other entities are not carried: 5.', count: 5 },
      ],
      canStart: false,
      problems: [{ code: 'needs-player', message: 'Choose which player is you.' }],
    });
    expect(asksForPlayer(server, null)).toBe(true);
    expect(keys(willNotComeAlong(server)?.lines ?? [])).toEqual(['entities', 'players']);
    expect(server.players.map(playerLabel)).toEqual([
      'Ann',
      'A player last here on 2026-12-01 (0a1b2c3d)',
    ]);
    expect(refusalTitle('needs-player')).toBe('Choose which player is you');
    // A world whose level.dat names the player asks nothing.
    expect(asksForPlayer(plan({ players: server.players }), null)).toBe(false);
  });

  it('keeps 26.4’s lines for a 26.4 source and a 26.4 result', () => {
    const source = willNotComeAlong(
      plan({
        source: { id: 's', name: 'Snap', edition: 'java', version: 'Java 26.4-snapshot-7' },
        willNotComeAlong: [
          { key: 'entities', text: 'Mobs…', count: 3 },
          { key: 'biomes_approximate', text: 'This world is read as an older version…' },
        ],
      }),
    );
    expect(keys(source?.lines ?? [])).toEqual(['entities', 'biomes_approximate']);
    // To 26.4 from Bedrock: the converter, then the game.
    const result = willNotComeAlong(
      plan({
        upgrade: true,
        willNotComeAlong: [
          { key: 'biomes_remade', text: '26.4 makes every biome again…' },
          { key: 'entities', text: 'Mobs…', count: 1 },
        ],
      }),
    );
    expect(keys(result?.lines ?? [])).toEqual(['entities', 'biomes_remade']);
    // 26.3 to 26.4 is the game's own upgrade: no converter run, only the biomes line.
    const upgrade = willNotComeAlong(
      plan({
        runs: 0,
        upgrade: true,
        willNotComeAlong: [{ key: 'biomes_remade', text: '26.4 makes every biome again…' }],
      }),
    );
    expect(keys(upgrade?.lines ?? [])).toEqual(['upgrade', 'biomes_remade']);
    expect(willNotComeAlong(plan({ runs: 0, upgrade: true }))).toBeNull();
  });
});

describe('space, progress and the report', () => {
  it('says the space in MB and GB', () => {
    expect(spaceWords(plan().space)).toBe(
      'The world is 100 MB. Converting it needs about 300 MB free while it runs. 2.0 GB are free.',
    );
  });

  it('shows the figure as given, the run of the runs, the compaction sentence and no time left', () => {
    const view = progressView(
      {
        id: 'run',
        step: 'converting',
        message: 'Converting',
        percent: 62.31,
        run: 2,
        elapsedMs: 9000,
        quietMs: 31_000,
        beat: 4,
      },
      2,
    );
    expect(view).toEqual({
      step: 'Converting (run 2 of 2)',
      figure: '62.31%',
      sentence: null,
      dots: '..',
      quiet: 'Nothing new printed for 31 seconds; it is still running.',
    });
    const packing = progressView(
      {
        id: 'run',
        step: 'packing',
        message: 'Packing',
        percent: null,
        run: null,
        elapsedMs: 1,
        quietMs: 0,
        beat: 5,
      },
      1,
    );
    expect(packing.sentence).toBe(PACKING_SENTENCE);
    expect(JSON.stringify([view, packing])).not.toMatch(/left|remaining/i);
    expect(stepsSeen(new Set(['copying', 'checking', 'converting']), 'converting')).toEqual([
      { step: 'checking', state: 'done' },
      { step: 'copying', state: 'done' },
      { step: 'converting', state: 'now' },
    ]);
  });

  it('reads the report main sent, leaving out what is malformed', () => {
    const view = reportView({
      from: 'Java 26.3',
      to: 'Bedrock 1.26.60',
      backup: '/backups/a.zip',
      method: 'Every chunk was counted.',
      dimensions: [
        {
          dimension: 'minecraft:overworld',
          name: 'The Overworld',
          counts: [{ label: 'Chunks', source: 729, result: 729 }, { label: 'bad' }],
        },
      ],
      world: [{ label: 'Players', source: 1, result: 1 }],
      sameBlock: [{ text: 'Grass Block', count: 12, detail: [{ text: 'grass' }, 3] }],
      becameAnother: [],
      biomes: 'no',
      leftOut: [{ text: 'Zombie', count: 4 }],
      notes: ['Redstone may behave differently.', 7],
    });
    expect(view?.dimensions[0]?.counts).toEqual([{ label: 'Chunks', source: 729, result: 729 }]);
    expect(view?.groups.map((group) => [group.title, group.lines.length])).toEqual([
      ['The same block under Bedrock’s name', 1],
      ['Became another block', 0],
      ['Biomes that changed', 0],
      ['Left out', 1],
    ]);
    expect(view?.groups[0]?.lines[0]?.detail).toEqual([{ text: 'grass' }]);
    expect(view?.notes).toEqual(['Redstone may behave differently.']);
    expect(reportView(null)).toBeNull();
    expect(reportView({ from: 1 })).toBeNull();
  });

  it('sends the project’s own blocks for the mapping, not Minecraft’s', () => {
    expect(
      projectBlocks(
        [
          {
            name: 'elm',
            elements: [
              { id: 'elm:ruby_block', kind: 'msm:block' },
              { id: 'elm:ruby', kind: 'msm:item' },
            ],
          },
          { name: 'minecraft', elements: [{ id: 'minecraft:stone', kind: 'msm:block' }] },
        ],
        10,
      ),
    ).toEqual([{ id: 'elm:ruby_block', look: null }]);
  });
});
