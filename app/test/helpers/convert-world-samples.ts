/**
 * One valid and one invalid request and response for every `convertWorld:*` channel (B1145),
 * for `ipc-contract.test.ts`'s table.
 */
import type {
  ConvertWorldPlan,
  ConvertWorldPlatform,
  ConvertWorldProgress,
} from '../../src/shared/convert-world';

const progress: ConvertWorldProgress = {
  id: 'run-0a1b2c3d4e5f6071',
  step: 'converting',
  message: 'Converting',
  percent: 42.5,
  run: 1,
  elapsedMs: 12_000,
  quietMs: 300,
  beat: 12,
};

export const convertWorldPlanSample: ConvertWorldPlan = {
  id: 'plan-0a1b2c3d4e5f6071',
  source: { id: 'game:prism/New World', name: 'New World', edition: 'java', version: 'Java 26.3' },
  routes: [
    {
      id: 'format:BEDROCK_R26_60',
      edition: 'bedrock',
      name: 'Bedrock 1.26.60',
      how: 'converter',
      older: false,
      default: true,
      note: null,
    },
    {
      id: 'java:mc-26.4',
      edition: 'java',
      name: 'Java 26.4',
      how: 'game',
      older: false,
      default: false,
      note: 'Minecraft’s own server opens the new world once.',
    },
  ],
  route: 'format:BEDROCK_R26_60',
  runs: 2,
  upgrade: false,
  where: {
    destination: 'chosen:1',
    kind: 'mcworld',
    name: 'New World.mcworld',
    path: '/home/a/New World.mcworld',
  },
  resultName: 'New World (Bedrock 1.26.60)',
  players: [
    {
      uuid: '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0',
      name: 'Ann',
      lastPlayed: '2026-12-09T10:00:00.000Z',
    },
  ],
  needsPlayer: false,
  player: '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0',
  space: { worldBytes: 1_000_000, neededBytes: 3_000_000, freeBytes: 9_000_000 },
  heap: { megabytes: 2048, mayBeTooLarge: false },
  mapping: [
    { from: 'ruby:ruby_bricks', to: 'minecraft:red_nether_bricks', count: 40, reason: 'project' },
  ],
  willNotComeAlong: [{ key: 'entities', text: 'Mobs and other things', count: 3 }],
  notes: [],
  eulaNeeded: false,
  downloadsConverter: true,
  problems: [],
  canStart: true,
};

type Samples = Record<
  keyof Omit<ConvertWorldPlatform, 'onProgress'>,
  { request: [unknown, unknown]; response: [unknown, unknown] }
>;

export const convertWorldSamples: Samples = {
  listSources: {
    request: [{ choose: 'mcworld' }, { choose: 'disk' }],
    response: [
      {
        sources: [
          {
            id: 'game:prism/New World',
            name: 'New World',
            edition: 'java',
            kind: 'game',
            place: 'My Pack',
            version: 'Java 26.3',
            lastPlayed: '2026-12-09T10:00:00.000Z',
          },
        ],
        destinations: [
          { id: 'saves:prism', kind: 'saves', edition: 'java', name: 'My Pack' },
          { id: 'chosen:1', kind: 'folder', edition: null, name: 'Worlds' },
        ],
        converter: {
          name: 'Chunker',
          tag: '1.21.0',
          licence: 'MIT',
          copyright: 'Copyright (c) 2024 Hive Games',
          downloaded: false,
        },
        chosen: null,
        chosenProblem: null,
      },
      { sources: [], destinations: [], converter: null, chosen: null },
    ],
  },
  plan: {
    request: [
      {
        source: 'game:prism/New World',
        route: 'format:BEDROCK_R26_60',
        where: { kind: 'destination', destination: 'chosen:1' },
        player: '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0',
        projectBlocks: [{ id: 'ruby:ruby_bricks', look: 'minecraft:red_nether_bricks' }],
      },
      { source: 'game:prism/New World', where: { kind: 'path', path: '/etc' } },
    ],
    response: [
      { ok: true, plan: convertWorldPlanSample },
      { ok: true, plan: { ...convertWorldPlanSample, runs: -1 } },
    ],
  },
  start: {
    request: [
      { plan: 'plan-0a1b2c3d4e5f6071', eula: { accepted: true, at: '2026-12-09T10:00:00Z' } },
      { plan: 'plan-0a1b2c3d4e5f6071', eula: { accepted: false, at: '2026-12-09T10:00:00Z' } },
    ],
    response: [
      { ok: true, run: 'run-0a1b2c3d4e5f6071' },
      { ok: false, code: 'no-such-code', message: 'No.' },
    ],
  },
  progress: {
    request: [{ id: 'run-0a1b2c3d4e5f6071' }, { id: '' }],
    response: [progress, { ...progress, step: 'dancing' }],
  },
  cancel: {
    request: [{ id: 'run-0a1b2c3d4e5f6071' }, { run: 'run-0a1b2c3d4e5f6071' }],
    response: [{ ok: true }, { ok: 'yes' }],
  },
  report: {
    request: [{ run: 'run-0a1b2c3d4e5f6071' }, { run: 1 }],
    response: [
      {
        state: 'done',
        result: {
          name: 'New World (Bedrock 1.26.60)',
          path: '/home/a/New World.mcworld',
          kind: 'mcworld',
        },
        text: 'MSM conversion report',
        summary: { from: 'Java 26.3', to: 'Bedrock 1.26.60' },
        backup: '/home/a/.msm/backups/prism-My_Pack-0a1b2c3d/New World/2026-12-09_10-00-00.zip',
      },
      { state: 'failed', code: 'failed', message: 'It stopped.', lastLines: ['x'.repeat(3000)] },
    ],
  },
  openResult: {
    request: [
      { run: 'run-0a1b2c3d4e5f6071', what: 'report' },
      { run: 'run-0a1b2c3d4e5f6071', what: 'world' },
    ],
    response: [{ ok: true }, {}],
  },
};
