import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  MEASURE_MAX_BYTES,
  measureRequest,
  measureWaitMs,
  parseMeasureResults,
  readMeasureResults,
} from '../src/main/platform/measure-results';
import { InvokeChannels, ipcContract } from '../src/shared/ipc-contract';

/** A made-up version; tests never name a real Minecraft version. */
const VERSION = '9.9-msm-test';

/** A made-up `measure.json` of format 1 (the format's example, with MSM's own functions). */
function report(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    formatVersion: 1,
    mcVersion: VERSION,
    notes: [
      { id: 'per-function', text: 'Only the whole tick.' },
      { id: 'later-runtime-note', text: 'Something a later runtime says.' },
    ],
    seconds: 10,
    seq: 12,
    targetMs: 50,
    tickFunctions: ['ruby:tick', 'ruby:timers/second'],
    tickRate: 20,
    trace: {
      commands: 4,
      file: 'debug/debug-trace-2026-12-11_10.15.42.txt',
      function: 'ruby:heavy',
      functions: [
        {
          calls: 1,
          commands: [
            { command: 'scoreboard players add #c ruby 1', count: 2 },
            { command: 'function ruby:helper', count: 2 },
          ],
          id: 'ruby:heavy',
        },
      ],
    },
    withFunctions: { meanMs: 2.481, p95Ms: 3.902, slowestMs: 7.115, ticks: 200 },
    withoutFunctions: { meanMs: 0.674, p95Ms: 1.02, slowestMs: 2.5, ticks: 200 },
    ...overrides,
  };
}

const text = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;
const resultSchema = ipcContract[InvokeChannels.playMeasureResult].response;

describe('measure.json: the reader (ADR 0154 D7, B1294)', () => {
  it('reads a well-formed file, keeping unknown note ids, and the IPC schema takes it', () => {
    const read = parseMeasureResults(text(report()), VERSION, 12);
    expect(read).not.toBeNull();
    expect(read?.withFunctions.meanMs).toBe(2.481);
    expect(read?.withoutFunctions?.meanMs).toBe(0.674);
    expect(read?.notes.map((note) => note.id)).toEqual(['per-function', 'later-runtime-note']);
    expect(read?.trace?.functions[0]?.commands).toHaveLength(2);
    expect(resultSchema.parse(read)).toEqual(read);
  });

  it('reads a file without the second reading or a trace', () => {
    const read = parseMeasureResults(
      text(report({ withoutFunctions: undefined, trace: undefined })),
      VERSION,
      12,
    );
    expect(read).not.toBeNull();
    expect(read).not.toHaveProperty('withoutFunctions');
    expect(read).not.toHaveProperty('trace');
  });

  it('leaves out keys the format does not name', () => {
    const read = parseMeasureResults(text(report({ extra: { a: 1 } })), VERSION, 12);
    expect(read).not.toHaveProperty('extra');
    expect(resultSchema.safeParse(read).success).toBe(true);
  });

  it('refuses another version, another measure, another format and broken JSON', () => {
    expect(parseMeasureResults(text(report()), '9.8-msm-test', 12)).toBeNull();
    expect(parseMeasureResults(text(report()), VERSION, 11)).toBeNull();
    expect(parseMeasureResults(text(report({ formatVersion: 2 })), VERSION, 12)).toBeNull();
    expect(parseMeasureResults('{"formatVersion":', VERSION, 12)).toBeNull();
    expect(parseMeasureResults('[]', VERSION, 12)).toBeNull();
  });

  it('refuses every value out of shape', () => {
    const bad: Record<string, unknown>[] = [
      { seconds: 4 },
      { seconds: 31 },
      { seconds: 10.5 },
      { tickRate: 0 },
      { targetMs: -50 },
      { withFunctions: undefined },
      { withFunctions: { meanMs: -1, p95Ms: 1, slowestMs: 1, ticks: 200 } },
      { withFunctions: { meanMs: 1, p95Ms: 1, slowestMs: 1, ticks: 2.5 } },
      { withoutFunctions: { meanMs: '1', p95Ms: 1, slowestMs: 1, ticks: 200 } },
      { tickFunctions: ['Ruby:Tick'] },
      { tickFunctions: 'ruby:tick' },
      { notes: [{ id: 'Per Function', text: 'x' }] },
      { notes: [{ id: 'per-function', text: 'x'.repeat(1_001) }] },
      { notes: null },
      { trace: { ...(report().trace as object), file: '../outside.txt' } },
      { trace: { ...(report().trace as object), file: '/abs/debug.txt' } },
      { trace: { ...(report().trace as object), cut: false } },
      {
        trace: {
          ...(report().trace as object),
          functions: [{ calls: 1, commands: [{ command: 'say hi', count: 0 }], id: 'ruby:a' }],
        },
      },
      {
        trace: {
          ...(report().trace as object),
          functions: [
            { calls: 1, commands: [{ command: 'x'.repeat(1_001), count: 1 }], id: 'ruby:a' },
          ],
        },
      },
    ];
    for (const overrides of bad) {
      expect(
        parseMeasureResults(text(report(overrides)), VERSION, 12),
        JSON.stringify(overrides),
      ).toBeNull();
    }
  });
});

describe('measure.json: the file in the game folder', () => {
  let temp: string;
  let gameDir: string;
  beforeEach(async () => {
    temp = await mkdtemp(join(tmpdir(), 'msm-measure-'));
    gameDir = join(temp, 'minecraft');
    await mkdir(join(gameDir, 'msm-dev'), { recursive: true });
  });
  afterEach(async () => {
    await rm(temp, { recursive: true, force: true });
  });

  it('reads the file inside the game folder Play reported, and nothing without one', async () => {
    await writeFile(join(gameDir, 'msm-dev', 'measure.json'), text(report()));
    const read = await readMeasureResults({ mcVersion: VERSION, seq: 12, managedGameDir: gameDir });
    expect(read?.seq).toBe(12);
    expect(
      await readMeasureResults({ mcVersion: VERSION, seq: 12, managedGameDir: null }),
    ).toBeNull();
    expect(
      await readMeasureResults({
        mcVersion: VERSION,
        seq: 12,
        managedGameDir: join(temp, 'missing'),
      }),
    ).toBeNull();
  });

  it('refuses a file over 1 MB', async () => {
    const big = report({ notes: [{ id: 'padding', text: 'x'.repeat(999) }] });
    const padded = `${text(big)}${' '.repeat(MEASURE_MAX_BYTES)}`;
    await writeFile(join(gameDir, 'msm-dev', 'measure.json'), padded);
    expect(
      await readMeasureResults({ mcVersion: VERSION, seq: 12, managedGameDir: gameDir }),
    ).toBeNull();
  });

  it.skipIf(process.platform === 'win32')(
    'refuses a link that leads outside the game folder',
    async () => {
      const outside = join(temp, 'outside.json');
      await writeFile(outside, text(report()));
      await symlink(outside, join(gameDir, 'msm-dev', 'measure.json'));
      expect(
        await readMeasureResults({ mcVersion: VERSION, seq: 12, managedGameDir: gameDir }),
      ).toBeNull();
    },
  );
});

describe('the measure request', () => {
  it('is the format’s request, with no trace key when there is none', () => {
    expect(measureRequest(12, { seconds: 10, compareWithout: true, trace: 'ruby:heavy' })).toEqual({
      action: 'measure',
      assets: false,
      changes: 0,
      compareWithout: true,
      format: 1,
      seconds: 10,
      seq: 12,
      trace: 'ruby:heavy',
    });
    expect(
      measureRequest(3, { seconds: 5, compareWithout: false, trace: null }),
    ).not.toHaveProperty('trace');
  });

  it('waits as long as the game’s client does', () => {
    expect(measureWaitMs(10)).toBe(140_000);
  });
});
