/**
 * Shared fixtures for the Convert a world runner's tests (B1142): made-up conversion facts in
 * the shape the runner reads them, an in-memory file system with the three extra calls a copy
 * uses, a fake child process the test drives by hand, and a clock with timers.
 *
 * Every value is invented: no format, version or console line here is a real one.
 */

import type {
  ChunkerRelease,
  ChunkerRunFacts,
  ConvertCommand,
  ConvertFileSystem,
  ConvertProcess,
  ConvertTimers,
  StartProcess,
} from '../../src/convert/index';
import { webCryptoSha256 } from '../../src/index';
import { MemoryInstallFileSystem } from '../helpers/memory-install-fs';

export const sha256 = webCryptoSha256;

export const CACHE = '/home/alex/.msm/downloads';
export const SCRATCH = '/home/alex/.msm/convert/run-1';

/** Made-up format names. */
export const JAVA_FORMAT = 'JAVA_99_1';
export const BEDROCK_FORMAT = 'BEDROCK_R99_10';

export function text(value: string): Uint8Array {
  return new TextEncoder().encode(value);
}

/** A jar's bytes: a zip's first four bytes, then `body`. */
export function jar(body: string): Uint8Array {
  const tail = text(body);
  const out = new Uint8Array(4 + tail.length);
  out.set([0x50, 0x4b, 0x03, 0x04]);
  out.set(tail, 4);
  return out;
}

export const JAR = jar('the converter');

/** A made-up release whose checksum is that of {@link JAR}. */
export async function release(overrides: Partial<ChunkerRelease> = {}): Promise<ChunkerRelease> {
  return {
    tag: '9.9.9',
    asset: 'converter-cli-9.9.9.jar',
    url: 'https://downloads.example.org/converter/releases/download/9.9.9/converter-cli-9.9.9.jar',
    hosts: ['downloads.example.org', 'assets.example.net'],
    size: JAR.byteLength,
    sha256: await sha256(JAR),
    ...overrides,
  };
}

/** Made-up run facts: the settings, the console patterns and the exit status. */
export const RUN_FACTS: ChunkerRunFacts & {
  settings: Record<string, boolean>;
  skippedStatuses: string[];
} = {
  settings: {
    mapConversion: true,
    lootTableConversion: true,
    itemConversion: true,
    blockConnections: true,
    enableCompact: true,
    discardEmptyChunks: false,
    preventYBiomeBlending: false,
    customIdentifiers: false,
  },
  skippedStatuses: ['empty', 'structure_starts', 'noise', 'surface', 'carvers'],
  console: {
    start: '^Converting from (.+) to (.+)$',
    progress: '^(\\d+\\.\\d\\d)%$',
    compacting: '^Compacting world, this may take a while\\.\\.\\.$',
    compacted: '^Finished compacting world\\.$',
    missing: {
      blockEntity: '^Missing block entity mapping for (.+)$',
      block: '^Missing block mapping for (.+)$',
      entity: '^Missing entity mapping for (.+)$',
      biome: '^Missing biome mapping for (.+)$',
    },
    done: '^Conversion complete! Took ',
  },
  exit: { done: 0 },
};

/** An in-memory {@link ConvertFileSystem}. */
export class ConvertMemoryFs extends MemoryInstallFileSystem implements ConvertFileSystem {
  /** Last-changed times by path. */
  readonly times = new Map<string, number>();
  /** What {@link freeBytes} answers; `null` for "cannot be told". */
  free: number | null = null;
  /** Paths whose `remove` rejects. */
  readonly stuck = new Set<string>();

  async stat(absPath: string): Promise<{ size: number; modified: number | null } | null> {
    const data = this.files.get(this.resolve(absPath));
    if (data === undefined) return null;
    return { size: data.byteLength, modified: this.times.get(this.resolve(absPath)) ?? null };
  }

  async freeBytes(): Promise<number | null> {
    return this.free;
  }

  override async remove(absPath: string): Promise<void> {
    if (this.stuck.has(absPath)) throw new Error(`EBUSY: ${absPath}`);
    await super.remove(absPath);
  }

  /** The paths of every file at or under `dir`, sorted. */
  under(dir: string): string[] {
    return [...this.files.keys()].filter((path) => path.startsWith(`${dir}/`)).sort();
  }

  /** The files at or under `dir`, as copies, for a before-and-after comparison. */
  snapshot(dir: string): Map<string, Uint8Array> {
    return new Map(
      this.under(dir).map((path) => [path, (this.files.get(path) as Uint8Array).slice()]),
    );
  }

  /** Every logged write or remove at or under `dir`. */
  changesUnder(dir: string): string[] {
    return this.log.filter((line) => {
      const path = line.slice(line.indexOf(' ') + 1);
      return path === dir || path.startsWith(`${dir}/`);
    });
  }
}

/** A child process the test drives: it prints, is written to, is killed and ends on command. */
export class FakeProcess implements ConvertProcess {
  private listener: ((text: string) => void) | null = null;
  private end: (value: { code: number | null }) => void = () => {};
  readonly exited: Promise<{ code: number | null }>;
  readonly written: string[] = [];
  killed = 0;
  /** Called on `kill`; by default the process ends as a stopped one does (no status). */
  onKill: () => void = () => this.exit(null);
  /** Called on each `write`. */
  onWrite: (text: string) => void = () => {};

  constructor() {
    this.exited = new Promise((resolve) => {
      this.end = resolve;
    });
  }

  onOutput(listener: (text: string) => void): void {
    this.listener = listener;
  }

  print(output: string): void {
    this.listener?.(output);
  }

  exit(code: number | null): void {
    this.end({ code });
  }

  write(input: string): void {
    this.written.push(input);
    this.onWrite(input);
  }

  kill(): void {
    this.killed += 1;
    this.onKill();
  }
}

/** A starter that records every command and hands out one {@link FakeProcess} a start. */
export function fakeStarter(): {
  start: StartProcess;
  commands: ConvertCommand[];
  /** Resolves with the process of the next start, once the runner listens to it. */
  next(): Promise<FakeProcess>;
} {
  const commands: ConvertCommand[] = [];
  const waiting: ((proc: FakeProcess) => void)[] = [];
  const ready: FakeProcess[] = [];
  return {
    commands,
    start(command) {
      commands.push(command);
      const proc = new FakeProcess();
      const waiter = waiting.shift();
      if (waiter !== undefined) waiter(proc);
      else ready.push(proc);
      return proc;
    },
    async next() {
      const proc =
        ready.shift() ?? (await new Promise<FakeProcess>((resolve) => waiting.push(resolve)));
      // The runner listens to the process a step after its start answers.
      await settle();
      return proc;
    },
  };
}

/** A clock the test moves, with the timers a heartbeat uses. */
export function fakeClock(): {
  now: () => number;
  timers: ConvertTimers;
  /** Moves the clock on in steps of `step` milliseconds, firing the timers that come due. */
  advance(ms: number, step?: number): void;
  /** Timers still set. */
  active(): number;
} {
  let time = 1_000_000;
  let nextId = 1;
  const intervals = new Map<number, { callback: () => void; every: number; due: number }>();
  return {
    now: () => time,
    timers: {
      setInterval(callback, ms) {
        const id = nextId++;
        intervals.set(id, { callback, every: ms, due: time + ms });
        return id;
      },
      clearInterval(handle) {
        intervals.delete(handle as number);
      },
    },
    advance(ms, step = 50) {
      const end = time + ms;
      while (time < end) {
        time = Math.min(end, time + step);
        for (const interval of [...intervals.values()]) {
          while (interval.due <= time) {
            interval.due += interval.every;
            interval.callback();
          }
        }
      }
    },
    active: () => intervals.size,
  };
}

/** Lets pending promise steps run. */
export async function settle(turns = 20): Promise<void> {
  for (let i = 0; i < turns; i += 1) await Promise.resolve();
}
