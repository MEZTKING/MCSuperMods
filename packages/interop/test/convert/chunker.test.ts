import { describe, expect, it } from 'vitest';
import {
  type ChunkerEvent,
  cachedChunker,
  childEnvironment,
  chunkerArguments,
  chunkerDir,
  chunkerDownloader,
  heapFor,
  lineSplitter,
  runChunker,
} from '../../src/convert/index';
import {
  BEDROCK_FORMAT,
  CACHE,
  ConvertMemoryFs,
  fakeClock,
  fakeStarter,
  JAR,
  jar,
  RUN_FACTS,
  release,
  SCRATCH,
  settle,
  sha256,
} from './helpers';

const JAR_PATH = `${CACHE}/chunker/x/converter.jar`;
const INPUT = `${SCRATCH}/source`;
const OUTPUT = `${SCRATCH}/out-1`;

function args(extra: Partial<Parameters<typeof chunkerArguments>[0]> = {}): string[] {
  return chunkerArguments({
    jar: JAR_PATH,
    input: INPUT,
    output: OUTPUT,
    format: BEDROCK_FORMAT,
    heapMb: 2048,
    settings: RUN_FACTS.settings,
    ...extra,
  });
}

describe('cachedChunker', () => {
  it('downloads the jar once, keeps it under its checksum and then answers from the cache', async () => {
    const fs = new ConvertMemoryFs();
    const wanted = await release();
    const asked: string[] = [];
    const download = async (url: string): Promise<Uint8Array> => {
      asked.push(url);
      return JAR;
    };
    const first = await cachedChunker(wanted, { files: fs, cacheDir: CACHE, download });
    expect(first).toEqual({
      ok: true,
      jarPath: `${CACHE}/chunker/${wanted.sha256}/${wanted.asset}`,
      sha256: wanted.sha256,
      cached: false,
    });
    expect(asked).toEqual([wanted.url]);
    expect(fs.files.get(`${chunkerDir(CACHE, wanted.sha256)}/${wanted.asset}`)).toEqual(JAR);

    const second = await cachedChunker(wanted, { files: fs, cacheDir: CACHE, download });
    expect(second).toMatchObject({ ok: true, cached: true });
    expect(asked).toHaveLength(1);
  });

  it('refuses a download with another checksum and keeps nothing of it', async () => {
    const fs = new ConvertMemoryFs();
    const wanted = await release();
    // The same size, other bytes: only the hash tells.
    const other = JAR.slice();
    other[other.length - 1] = (other[other.length - 1] as number) ^ 0xff;
    const result = await cachedChunker(wanted, {
      files: fs,
      cacheDir: CACHE,
      download: async () => other,
    });
    expect(result).toMatchObject({ ok: false, code: 'convert.checksum-mismatch' });
    expect(fs.under(CACHE)).toEqual([]);
    expect(fs.log.filter((line) => line.startsWith('write'))).toEqual([]);
  });

  it('refuses a download of another size without hashing it', async () => {
    const fs = new ConvertMemoryFs();
    const wanted = await release();
    let hashed = 0;
    const result = await cachedChunker(wanted, {
      files: fs,
      cacheDir: CACHE,
      download: async () => jar('something longer than the converter'),
      sha256: async (bytes) => {
        hashed += 1;
        return sha256(bytes);
      },
    });
    expect(result).toMatchObject({ ok: false, code: 'convert.checksum-mismatch' });
    expect(hashed).toBe(0);
    expect(fs.under(CACHE)).toEqual([]);
  });

  it('deletes a cached file whose bytes are no longer the pinned ones and downloads again', async () => {
    const fs = new ConvertMemoryFs();
    const wanted = await release();
    const jarPath = `${chunkerDir(CACHE, wanted.sha256)}/${wanted.asset}`;
    fs.seed(jarPath, jar('tampered with'));
    const result = await cachedChunker(wanted, {
      files: fs,
      cacheDir: CACHE,
      download: async () => JAR,
    });
    expect(result).toMatchObject({ ok: true, cached: false });
    expect(fs.log[0]).toBe(`remove ${jarPath}`);
    expect(fs.files.get(jarPath)).toEqual(JAR);
  });

  it('deletes the tampered cached file even when the new download is refused', async () => {
    const fs = new ConvertMemoryFs();
    const wanted = await release();
    const jarPath = `${chunkerDir(CACHE, wanted.sha256)}/${wanted.asset}`;
    fs.seed(jarPath, jar('tampered with'));
    const result = await cachedChunker(wanted, {
      files: fs,
      cacheDir: CACHE,
      download: async () => jar('tampered again'),
    });
    expect(result).toMatchObject({ ok: false, code: 'convert.checksum-mismatch' });
    expect(fs.under(CACHE)).toEqual([]);
  });

  it('answers a failed download and a page that is not a jar as a failed download', async () => {
    const fs = new ConvertMemoryFs();
    const wanted = await release();
    const offline = await cachedChunker(wanted, {
      files: fs,
      cacheDir: CACHE,
      download: async () => {
        throw new Error('offline');
      },
    });
    expect(offline).toMatchObject({ ok: false, code: 'convert.download-failed' });
    expect(offline.ok === false && offline.message).toContain('offline');
    const page = await cachedChunker(wanted, {
      files: fs,
      cacheDir: CACHE,
      download: async () => new TextEncoder().encode('<html>Not found</html>'),
    });
    expect(page).toMatchObject({ ok: false, code: 'convert.download-failed' });
    expect(fs.under(CACHE)).toEqual([]);
  });

  it('refuses facts that do not describe a release, before any download', async () => {
    const fs = new ConvertMemoryFs();
    let asked = 0;
    const download = async (): Promise<Uint8Array> => {
      asked += 1;
      return JAR;
    };
    const bad = [
      await release({ sha256: 'abc' }),
      await release({ asset: '../converter.jar' }),
      await release({ asset: 'converter.exe' }),
      await release({ size: 0 }),
      await release({ url: 'http://downloads.example.org/converter.jar' }),
      await release({ url: 'https://elsewhere.example.com/converter.jar' }),
    ];
    for (const wanted of bad) {
      const result = await cachedChunker(wanted, { files: fs, cacheDir: CACHE, download });
      expect(result).toMatchObject({ ok: false, code: 'convert.bad-release' });
    }
    const relative = await cachedChunker(await release(), {
      files: fs,
      cacheDir: 'downloads',
      download,
    });
    expect(relative).toMatchObject({ ok: false, code: 'convert.bad-release' });
    expect(asked).toBe(0);
  });
});

describe('chunkerDownloader', () => {
  it('follows redirects, on the release hosts only', async () => {
    const wanted = await release();
    const calls: { url: string; redirect: string; headers: Record<string, string> }[] = [];
    const download = chunkerDownloader(wanted, {
      fetch: async (url, init) => {
        calls.push({ url, redirect: init.redirect, headers: init.headers });
        return {
          ok: true,
          status: 200,
          url: 'https://assets.example.net/blob/123?sig=abc',
          arrayBuffer: async () => JAR.slice().buffer,
        };
      },
    });
    expect(await download(wanted.url)).toEqual(JAR);
    expect(calls).toEqual([{ url: wanted.url, redirect: 'follow', headers: {} }]);
  });

  it('refuses an address or a redirect off the hosts, an error status and too many bytes', async () => {
    const wanted = await release();
    const answer = (url: string, bytes: Uint8Array, ok = true) => ({
      fetch: async () => ({
        ok,
        status: ok ? 200 : 404,
        url,
        arrayBuffer: async () => bytes.slice().buffer,
      }),
    });
    await expect(
      chunkerDownloader(wanted, answer(wanted.url, JAR))('https://elsewhere.example.com/a.jar'),
    ).rejects.toThrow(/not the converter's release/);
    await expect(
      chunkerDownloader(wanted, answer('https://elsewhere.example.com/a.jar', JAR))(wanted.url),
    ).rejects.toThrow(/led outside/);
    await expect(
      chunkerDownloader(wanted, answer(wanted.url, JAR, false))(wanted.url),
    ).rejects.toThrow(/HTTP 404/);
    await expect(
      chunkerDownloader(
        wanted,
        answer(wanted.url, jar('much longer than the pinned jar')),
      )(wanted.url),
    ).rejects.toThrow(/larger/);
  });
});

describe('heapFor', () => {
  const heap = {
    smallMb: 2048,
    largeMb: 4096,
    largeWorldBytes: 1024 ** 3,
    largeNeedsMemoryBytes: 8 * 1024 ** 3,
  };

  it('gives the small heap up to the size, the large one above it with enough memory', () => {
    expect(heapFor(100 * 1024 ** 2, 4 * 1024 ** 3, heap)).toEqual({
      megabytes: 2048,
      mayBeTooLarge: false,
    });
    expect(heapFor(1024 ** 3, 4 * 1024 ** 3, heap)).toEqual({
      megabytes: 2048,
      mayBeTooLarge: false,
    });
    expect(heapFor(1024 ** 3 + 1, 8 * 1024 ** 3, heap)).toEqual({
      megabytes: 4096,
      mayBeTooLarge: false,
    });
  });

  it('warns for a large world on a computer with too little, or unknown, memory', () => {
    expect(heapFor(3 * 1024 ** 3, 8 * 1024 ** 3 - 1, heap)).toEqual({
      megabytes: 2048,
      mayBeTooLarge: true,
    });
    expect(heapFor(3 * 1024 ** 3, null, heap)).toEqual({ megabytes: 2048, mayBeTooLarge: true });
  });
});

describe('chunkerArguments', () => {
  it('writes the heap, the jar, the folders, the format and every setting, as an array', () => {
    const list = args();
    expect(list.slice(0, 9)).toEqual([
      '-Xmx2048m',
      '-jar',
      JAR_PATH,
      '-i',
      INPUT,
      '-o',
      OUTPUT,
      '-f',
      BEDROCK_FORMAT,
    ]);
    expect(list[9]).toBe('-c');
    expect(JSON.parse(list[10] as string)).toEqual(RUN_FACTS.settings);
    // Every key of the facts is on the command line, in a fixed order.
    expect(Object.keys(JSON.parse(list[10] as string))).toEqual(
      Object.keys(RUN_FACTS.settings).sort(),
    );
    expect(list).toHaveLength(11);
    expect(list).not.toContain('-p');
  });

  it('adds the mapping as a file or as its JSON', () => {
    expect(args({ mapping: { file: `${SCRATCH}/mapping.json` } }).slice(-2)).toEqual([
      '-m',
      `${SCRATCH}/mapping.json`,
    ]);
    expect(args({ mapping: { json: '{"identifiers":[]}' } }).slice(-2)).toEqual([
      '-m',
      '{"identifiers":[]}',
    ]);
  });

  it('refuses relative folders, a name that is not a format, a silly heap and missing settings', () => {
    expect(() => args({ input: 'source' })).toThrow(/not absolute/);
    expect(() => args({ output: '../out' })).toThrow(/not absolute/);
    expect(() => args({ jar: 'converter.jar' })).toThrow(/not absolute/);
    expect(() => args({ mapping: { file: 'mapping.json' } })).toThrow(/not absolute/);
    expect(() => args({ format: 'java; rm -rf' })).toThrow(/format name/);
    expect(() => args({ heapMb: 12 })).toThrow(/heap size/);
    expect(() => args({ settings: {} })).toThrow(/empty/);
    expect(() =>
      args({ settings: { mapConversion: 'yes' } as unknown as Record<string, boolean> }),
    ).toThrow(/converter setting/);
  });
});

describe('childEnvironment', () => {
  it('drops the two Java option variables, in any case, and unset entries', () => {
    expect(
      childEnvironment({
        PATH: '/usr/bin',
        JAVA_TOOL_OPTIONS: '-Xmx64g',
        _JAVA_OPTIONS: '-Dx=y',
        java_tool_options: '-Xmx1g',
        JAVA_HOME: '/opt/java',
        EMPTY: undefined,
      }),
    ).toEqual({ PATH: '/usr/bin', JAVA_HOME: '/opt/java' });
  });
});

describe('lineSplitter', () => {
  it('splits on line feeds, Windows line ends and lone carriage returns, across pieces', () => {
    const lines: string[] = [];
    const splitter = lineSplitter((line) => lines.push(line));
    splitter.push('one\ntwo\r');
    expect(lines).toEqual(['one']);
    splitter.push('\nthr');
    expect(lines).toEqual(['one', 'two']);
    splitter.push('ee\r\n10.00%\r20.00%\rlast');
    expect(lines).toEqual(['one', 'two', 'three', '10.00%', '20.00%']);
    splitter.end();
    expect(lines).toEqual(['one', 'two', 'three', '10.00%', '20.00%', 'last']);
  });

  it('gives a trailing carriage return its line at the end', () => {
    const lines: string[] = [];
    const splitter = lineSplitter((line) => lines.push(line));
    splitter.push('done\r');
    splitter.end();
    expect(lines).toEqual(['done']);
  });
});

describe('runChunker', () => {
  function setup() {
    const fs = new ConvertMemoryFs();
    fs.seed(`${INPUT}/level.dat`, 'level');
    const starter = fakeStarter();
    const clock = fakeClock();
    const events: ChunkerEvent[] = [];
    const options = {
      java: '/opt/java/bin/java',
      scratch: SCRATCH,
      files: fs,
      facts: RUN_FACTS,
      env: { PATH: '/usr/bin', JAVA_TOOL_OPTIONS: '-Dproxy=1', _JAVA_OPTIONS: '-Xmx9g' },
      onProgress: (event: ChunkerEvent) => events.push(event),
      now: clock.now,
      timers: clock.timers,
    };
    return { fs, starter, clock, events, options };
  }

  it('starts Java with the arguments as they are, without a shell, in the scratch folder', async () => {
    const { starter, options } = setup();
    const list = args({ mapping: { file: `${SCRATCH}/mapping.json` } });
    const run = runChunker(starter.start, list, options);
    const proc = await starter.next();
    proc.print(
      'Converting from Java 99.1.0 to Bedrock 1.99.10\n100.00%\nConversion complete! Took 0h 0m 1s 2ms\n',
    );
    proc.exit(0);
    expect(await run).toMatchObject({ ok: true });
    expect(starter.commands).toHaveLength(1);
    const command = starter.commands[0];
    // One entry an argument, in order, nothing joined or quoted: a spawn with an array.
    expect(command?.program).toBe('/opt/java/bin/java');
    expect(command?.args).toEqual(list);
    expect(command?.cwd).toBe(SCRATCH);
    expect(Object.keys(command ?? {}).sort()).toEqual(['args', 'cwd', 'env', 'program']);
  });

  it('gives the child an environment with neither Java option variable', async () => {
    const { starter, options } = setup();
    const run = runChunker(starter.start, args(), options);
    const proc = await starter.next();
    proc.exit(1);
    await run;
    expect(starter.commands[0]?.env).toEqual({ PATH: '/usr/bin' });
  });

  it('reads the versions, the progress, the packing step and what had no mapping', async () => {
    const { fs, starter, events, options } = setup();
    const run = runChunker(starter.start, args(), options);
    const proc = await starter.next();
    // The output folder is there for the converter before it starts.
    expect(fs.dirs.has(OUTPUT)).toBe(true);
    proc.print('WARNING: A terminally deprecated method in sun.misc.Unsafe has been called\r\n');
    proc.print('WARNING: Please consider reporting this to the maintainers\r\n');
    proc.print('Converting from Java 99.1.0 to Bedrock 1.99.10\r\n');
    proc.print('1.25%\r\n62.4');
    proc.print('0%\r\nMissing entity mapping for COW\r\n');
    proc.print('Missing block mapping for {id:"minecraft:odd_bricks"}\n');
    proc.print('Missing block entity mapping for minecraft:odd_box\n');
    proc.print('Missing entity mapping for COW\nMissing entity mapping for BAT\n');
    proc.print('Missing biome mapping for minecraft:the_void\n');
    proc.print('Compacting world, this may take a while...\n');
    proc.print('Finished compacting world.\n100.00%\n');
    proc.print('Conversion complete! Took 0h 0m 45s 835ms\n');
    fs.seed(`${OUTPUT}/level.dat`, 'converted');
    proc.exit(0);
    const result = await run;
    expect(result).toMatchObject({
      ok: true,
      code: 0,
      from: 'Java 99.1.0',
      to: 'Bedrock 1.99.10',
      percent: 100,
      outOfMemory: false,
      missing: {
        block: ['{id:"minecraft:odd_bricks"}'],
        blockEntity: ['minecraft:odd_box'],
        entity: ['BAT', 'COW'],
        biome: ['minecraft:the_void'],
      },
    });
    expect(events.filter((event) => event.kind !== 'heartbeat')).toEqual([
      {
        kind: 'started',
        line: 'Converting from Java 99.1.0 to Bedrock 1.99.10',
        from: 'Java 99.1.0',
        to: 'Bedrock 1.99.10',
      },
      { kind: 'progress', percent: 1.25 },
      { kind: 'progress', percent: 62.4 },
      { kind: 'step', step: 'packing' },
      { kind: 'step', step: 'packed' },
      { kind: 'progress', percent: 100 },
    ]);
    // The result is kept, and the answer's last lines hold no progress figure.
    expect(fs.files.has(`${OUTPUT}/level.dat`)).toBe(true);
    expect(result.lastLines.at(-1)).toBe('Conversion complete! Took 0h 0m 45s 835ms');
    expect(result.lastLines.some((line) => line.endsWith('%'))).toBe(false);
  });

  it('does not take a WARNING line that looks like the last line for the end', async () => {
    const { fs, starter, options } = setup();
    const run = runChunker(starter.start, args(), options);
    const proc = await starter.next();
    proc.print('WARNING: Conversion complete! Took no time\n');
    proc.exit(0);
    expect(await run).toMatchObject({ ok: false, reason: 'incomplete' });
    expect(fs.dirs.has(OUTPUT)).toBe(false);
  });

  it('deletes the output after a non-zero exit and keeps the last lines', async () => {
    const { fs, starter, options } = setup();
    const run = runChunker(starter.start, args(), options);
    const proc = await starter.next();
    fs.seed(`${OUTPUT}/level.dat`, 'half');
    fs.seed(`${OUTPUT}/db/000003.log`, 'half');
    const lines = Array.from({ length: 60 }, (_, index) => `line ${index}`);
    proc.print(`Converting from Java 99.1.0 to Bedrock 1.99.10\n${lines.join('\n')}\n`);
    proc.print('java.lang.OutOfMemoryError: Java heap space\nFailed with exception\n');
    proc.exit(1);
    const result = await run;
    expect(result).toMatchObject({
      ok: false,
      reason: 'failed',
      code: 1,
      outOfMemory: true,
      outputRemoved: true,
    });
    expect(result.ok === false && result.message).toContain('too large');
    expect(fs.under(OUTPUT)).toEqual([]);
    expect(fs.dirs.has(OUTPUT)).toBe(false);
    expect(result.lastLines).toHaveLength(40);
    expect(result.lastLines.slice(-2)).toEqual([
      'java.lang.OutOfMemoryError: Java heap space',
      'Failed with exception',
    ]);
    // The input, MSM's copy, is not touched.
    expect(fs.files.has(`${INPUT}/level.dat`)).toBe(true);
  });

  it('takes exit status 0 without the last line for a failure and deletes the output', async () => {
    const { fs, starter, options } = setup();
    const run = runChunker(starter.start, args(), options);
    const proc = await starter.next();
    fs.seed(`${OUTPUT}/level.dat`, 'looks finished');
    proc.print('Converting from Java 99.1.0 to Bedrock 1.99.10\n100.00%\n');
    proc.exit(0);
    const result = await run;
    expect(result).toMatchObject({ ok: false, reason: 'incomplete', code: 0, outputRemoved: true });
    expect(fs.under(OUTPUT)).toEqual([]);
  });

  it('takes the last line with a non-zero exit, or with no status at all, for a failure', async () => {
    for (const code of [143, 1, null]) {
      const { fs, starter, options } = setup();
      const run = runChunker(starter.start, args(), options);
      const proc = await starter.next();
      fs.seed(`${OUTPUT}/level.dat`, 'x');
      proc.print('Conversion complete! Took 0h 0m 1s 0ms\n');
      proc.exit(code);
      expect(await run).toMatchObject({ ok: false, reason: 'failed', code, outputRemoved: true });
      expect(fs.under(OUTPUT)).toEqual([]);
    }
  });

  it('on cancel ends the process and deletes the output', async () => {
    const { fs, starter, options } = setup();
    const controller = new AbortController();
    const run = runChunker(starter.start, args(), { ...options, signal: controller.signal });
    const proc = await starter.next();
    proc.print('Converting from Java 99.1.0 to Bedrock 1.99.10\n40.00%\n');
    fs.seed(`${OUTPUT}/level.dat`, 'half');
    fs.seed(`${OUTPUT}/db/000003.log`, 'half');
    controller.abort();
    const result = await run;
    expect(proc.killed).toBe(1);
    expect(result).toMatchObject({
      ok: false,
      reason: 'cancelled',
      code: null,
      percent: 40,
      outputRemoved: true,
    });
    expect(fs.under(OUTPUT)).toEqual([]);
    expect(fs.dirs.has(OUTPUT)).toBe(false);
  });

  it('a cancel wins over a run that ended well at the same moment', async () => {
    const { fs, starter, options } = setup();
    const controller = new AbortController();
    const run = runChunker(starter.start, args(), { ...options, signal: controller.signal });
    const proc = await starter.next();
    proc.onKill = () => {};
    proc.print('Conversion complete! Took 0h 0m 1s 0ms\n');
    fs.seed(`${OUTPUT}/level.dat`, 'whole');
    controller.abort();
    proc.exit(0);
    expect(await run).toMatchObject({ ok: false, reason: 'cancelled' });
    expect(fs.under(OUTPUT)).toEqual([]);
  });

  it('cancelled before the start: nothing is started and the output folder is gone', async () => {
    const { fs, starter, options } = setup();
    const controller = new AbortController();
    controller.abort();
    const result = await runChunker(starter.start, args(), {
      ...options,
      signal: controller.signal,
    });
    expect(result).toMatchObject({ ok: false, reason: 'cancelled' });
    expect(starter.commands).toEqual([]);
    expect(fs.dirs.has(OUTPUT)).toBe(false);
  });

  it('deletes the output when the starter throws', async () => {
    const { fs, options } = setup();
    const result = await runChunker(
      () => {
        throw new Error('spawn /opt/java/bin/java ENOENT');
      },
      args(),
      options,
    );
    expect(result).toMatchObject({ ok: false, reason: 'not-started', outputRemoved: true });
    expect(result.ok === false && result.message).toContain('ENOENT');
    expect(fs.dirs.has(OUTPUT)).toBe(false);
    const rejected = await runChunker(
      async () => Promise.reject(new Error('EACCES')),
      args(),
      options,
    );
    expect(rejected).toMatchObject({ ok: false, reason: 'not-started' });
    expect(fs.dirs.has(OUTPUT)).toBe(false);
  });

  it('says so when the output could not be deleted', async () => {
    const { fs, starter, options } = setup();
    fs.stuck.add(OUTPUT);
    const run = runChunker(starter.start, args(), options);
    const proc = await starter.next();
    proc.exit(1);
    expect(await run).toMatchObject({ ok: false, reason: 'failed', outputRemoved: false });
  });

  it('sends a heartbeat at least every two seconds through a silent stretch', async () => {
    const { starter, clock, events, options } = setup();
    const run = runChunker(starter.start, args(), options);
    const proc = await starter.next();
    await settle();
    proc.print('Converting from Java 99.1.0 to Bedrock 1.99.10\n62.40%\n');
    proc.print('Compacting world, this may take a while...\n');
    // 214 seconds without a line, as the packing of a large Bedrock world goes.
    clock.advance(214_000);
    const beats = events.filter((event) => event.kind === 'heartbeat');
    expect(beats.length).toBeGreaterThanOrEqual(107);
    let previous = 0;
    for (const beat of beats) {
      expect(beat.elapsedMs - previous).toBeLessThanOrEqual(2000);
      previous = beat.elapsedMs;
    }
    expect(beats.at(-1)).toEqual({ kind: 'heartbeat', elapsedMs: 214_000, quietMs: 214_000 });
    proc.print('Finished compacting world.\n100.00%\nConversion complete! Took 0h 3m 35s 0ms\n');
    proc.exit(0);
    expect(await run).toMatchObject({ ok: true, durationMs: 214_000 });
    // The timer is cleared with the process: no heartbeat after the end.
    expect(clock.active()).toBe(0);
  });

  it('never beats slower than two seconds, whatever is asked', async () => {
    const { starter, clock, events, options } = setup();
    const run = runChunker(starter.start, args(), { ...options, heartbeatMs: 60_000 });
    const proc = await starter.next();
    await settle();
    clock.advance(10_000);
    expect(events.filter((event) => event.kind === 'heartbeat')).toHaveLength(5);
    proc.exit(1);
    await run;
  });

  it('a listener that throws does not end the run', async () => {
    const { starter, options } = setup();
    const run = runChunker(starter.start, args(), {
      ...options,
      onProgress: () => {
        throw new Error('listener');
      },
    });
    const proc = await starter.next();
    proc.print(
      'Converting from Java 99.1.0 to Bedrock 1.99.10\n5.00%\nConversion complete! Took 1s\n',
    );
    proc.exit(0);
    expect(await run).toMatchObject({ ok: true, percent: 5 });
  });

  it('starts nothing and deletes nothing when a folder is outside the scratch folder', async () => {
    const { fs, starter, options } = setup();
    fs.seed('/home/alex/saves/My World/level.dat', 'the user world');
    const outside = [
      args({ output: '/home/alex/saves/My World' }),
      args({ input: '/home/alex/saves/My World' }),
      args({ output: `${SCRATCH}/../other` }),
      args({ output: `${INPUT}/out` }),
      args({ output: SCRATCH }),
    ];
    for (const list of outside) {
      const result = await runChunker(starter.start, list, options);
      expect(result).toMatchObject({ ok: false, reason: 'outside-scratch', outputRemoved: false });
    }
    expect(starter.commands).toEqual([]);
    expect(fs.log).toEqual([]);
    expect(fs.files.has('/home/alex/saves/My World/level.dat')).toBe(true);
  });

  it('starts nothing and deletes nothing when the output folder already holds something', async () => {
    const { fs, starter, options } = setup();
    fs.seed(`${OUTPUT}/level.dat`, 'an earlier result');
    const result = await runChunker(starter.start, args(), options);
    expect(result).toMatchObject({ ok: false, reason: 'output-not-empty', outputRemoved: false });
    expect(starter.commands).toEqual([]);
    expect(fs.files.has(`${OUTPUT}/level.dat`)).toBe(true);
    expect(fs.log).toEqual([]);
  });
});
