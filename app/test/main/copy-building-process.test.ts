/**
 * Copy a building's worker as a process of its own (ADR 0145's amendment of 2026-12-09,
 * B1123b), with real processes: a Node child (`helpers/copy-building-process.mjs`) stands in for
 * the Electron utility process and speaks the same protocol. A job that runs it past its heap
 * cap ends that process alone: the job is refused in plain words, this process (main's stand-in)
 * goes on, and the session's next job answers from a fresh process. `cancel` kills a running
 * one. The bundled entry itself runs as a utility process in `smoke` and `smoke:packaged`.
 */
import { type ChildProcess, fork } from 'node:child_process';
import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defaultTargetId } from '@msm/targets';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  COPY_BUILDING_CANCELLED,
  COPY_BUILDING_TOO_LARGE,
  COPY_BUILDING_WORKER_HEAP_MB,
  type CopyBuildingWorker,
  type CopyBuildingWorkerOptions,
  createCopyBuildingService,
} from '../../src/main/platform/copy-building';

const standIn = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  'helpers',
  'copy-building-process.mjs',
);

/**
 * The stand-in's heap cap in megabytes: small, so a runaway ends in a moment. (The service
 * still asks for its own cap, which the test checks it was given.)
 */
const TEST_CAP_MB = 64;

let temp: string;

beforeEach(async () => {
  temp = await realpath(await mkdtemp(join(tmpdir(), 'msm-copy-building-process-')));
});

afterEach(async () => {
  await rm(temp, { recursive: true, force: true });
});

function rig() {
  const asked: CopyBuildingWorkerOptions[] = [];
  const children: ChildProcess[] = [];
  const service = createCopyBuildingService({
    msmHome: join(temp, 'msm-home'),
    locations: { resolve: async () => ({ locations: [] }) } as never,
    settings: { backupSettings: async () => ({ beforeInstall: true, keep: 5 }) },
    dialogs: { openFiles: async () => [], pickDirectory: async () => null },
    assetCache: async () => null,
    createWorker: async (options): Promise<CopyBuildingWorker> => {
      asked.push(options);
      const child = fork(standIn, [], {
        execArgv: [`--max-old-space-size=${TEST_CAP_MB}`],
        serialization: 'advanced',
        // V8's fatal error goes to the child's own stderr, kept out of the test's output.
        stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
      });
      children.push(child);
      await new Promise<void>((resolve, reject) => {
        child.once('spawn', resolve);
        child.once('error', reject);
      });
      return {
        postMessage: (message) => {
          child.send(message);
        },
        on: (event: 'message' | 'error' | 'exit', listener: (value: never) => void) => {
          if (event === 'exit') child.on('exit', (code) => listener((code ?? -1) as never));
          else child.on(event, listener as (value: unknown) => void);
        },
        terminate: () => child.kill(),
      };
    },
  });
  return { service, asked, children };
}

const ended = (child: ChildProcess | undefined): Promise<void> =>
  new Promise((resolve) => {
    if (child === undefined || child.exitCode !== null || child.signalCode !== null) resolve();
    else child.once('exit', () => resolve());
  });

describe('the worker in a process of its own', () => {
  it('refuses a job that runs it past its heap cap, lives on, and starts a fresh one', async () => {
    const { service, asked, children } = rig();
    const session = 'dialog-1';
    const first = await service.ping({ session });
    expect(first).toMatchObject({ heapLimitMb: TEST_CAP_MB, pid: children[0]?.pid });
    expect(first.pid).not.toBe(process.pid);
    expect(asked).toEqual([
      { name: 'MCSuperMods Copy a building', heapMb: COPY_BUILDING_WORKER_HEAP_MB },
    ]);

    await expect(service.ping({ session, runaway: true })).rejects.toThrow(COPY_BUILDING_TOO_LARGE);
    await ended(children[0]);
    // V8 ended the stand-in itself (a fatal error), not the service.
    expect(children[0]?.killed).toBe(false);
    expect([children[0]?.exitCode, children[0]?.signalCode]).not.toEqual([0, null]);

    const next = await service.ping({ session });
    expect(children).toHaveLength(2);
    expect(next.pid).toBe(children[1]?.pid);
    expect(next.pid).not.toBe(first.pid);
    await service.cancel({ session, forget: true });
    await ended(children[1]);
    expect(children[1]?.killed).toBe(true);
  }, 60_000);

  it('kills the process of a job that is cancelled, and the next job starts a fresh one', async () => {
    const { service, children } = rig();
    const session = 'dialog-2';
    // The stand-in never answers a read: the job runs until it is cancelled.
    const reading = service.readFile({
      session,
      targetId: defaultTargetId,
      file: { name: 'hut.schem', data: new Uint8Array(16) },
    });
    for (let i = 0; i < 400 && children.length === 0; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
    await service.cancel({ session });
    await expect(reading).rejects.toThrow(COPY_BUILDING_CANCELLED);
    await ended(children[0]);
    expect(children[0]?.killed).toBe(true);

    const next = await service.ping({ session });
    expect(children).toHaveLength(2);
    expect(next.pid).toBe(children[1]?.pid);
    service.dispose();
    await ended(children[1]);
  }, 30_000);

  it('a ping without a session starts a process for it and stops it again', async () => {
    const { service, children } = rig();
    const answer = await service.ping();
    expect(answer.pid).toBe(children[0]?.pid);
    expect(answer.startMs).toBeGreaterThanOrEqual(0);
    await ended(children[0]);
    expect(children[0]?.killed).toBe(true);
  }, 30_000);
});
