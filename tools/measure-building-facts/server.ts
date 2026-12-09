/**
 * The target's vanilla dedicated server for the measuring tool: the jar from
 * `tools/run-fabric-server`'s cache, a scratch run folder, a console to send commands to, and
 * the game's own classes unpacked from the jar for the one helper that reads them.
 *
 * Only erasable TypeScript syntax and `node:` imports (run under plain `node`).
 */
import { spawn } from 'node:child_process';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { unzipSync } from 'fflate';

/** A running server: its lines so far, a way to send a command and wait for an answer. */
export interface Console {
  lines: string[];
  send(command: string): void;
  /** Waits for a line at or after index `from` that matches; `undefined` after `seconds`. */
  waitFor(pattern: RegExp, from: number, seconds: number): Promise<string | undefined>;
  /** Sends `command` and waits for a line that matches. */
  run(command: string, pattern: RegExp, seconds?: number): Promise<string | undefined>;
  /** Ends the process at once, when a measurement has failed and nothing is worth saving. */
  kill(): void;
  exited: Promise<number | null>;
}

/** The line the server prints when it is ready for commands. */
export const DONE = /\bDone \(\d/;
/** A command's own answer on the console, or the parser's complaint about it. */
export const ANSWER = /System chat: |<--\[HERE\]|Unknown or incomplete command|Incorrect argument/;

async function freePort(): Promise<number> {
  return new Promise((resolvePort, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      probe.close(() => {
        if (address !== null && typeof address === 'object') resolvePort(address.port);
        else reject(new Error('no free port'));
      });
    });
  });
}

/** Makes `runDir` a server folder: the jar, the EULA and a flat world's settings. */
export async function prepareServer(runDir: string, jar: string): Promise<void> {
  await mkdir(runDir, { recursive: true });
  await copyFile(jar, join(runDir, 'server.jar'));
  await writeFile(join(runDir, 'eula.txt'), 'eula=true\n');
  const properties: Record<string, string> = {
    'online-mode': 'false',
    'server-port': String(await freePort()),
    'generate-structures': 'false',
    'spawn-protection': '0',
    'enable-query': 'false',
    'enable-rcon': 'false',
    'sync-chunk-writes': 'true',
    'level-type': 'minecraft\\:flat',
    'level-seed': '1',
    'spawn-monsters': 'false',
    'max-tick-time': '-1',
  };
  await writeFile(
    join(runDir, 'server.properties'),
    `${Object.entries(properties)
      .map(([key, value]) => `${key}=${value}`)
      .join('\n')}\n`,
  );
}

/** Starts the server in `runDir` with `extra` arguments after `nogui`. */
export function startServer(
  java: string,
  runDir: string,
  extra: readonly string[] = [],
  echo = false,
): Console {
  const lines: string[] = [];
  const waiters: { pattern: RegExp; from: number; resolve: (line: string) => void }[] = [];
  const child = spawn(java, ['-Xmx2G', '-jar', 'server.jar', 'nogui', ...extra], {
    cwd: runDir,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  const onLine = (line: string): void => {
    lines.push(line);
    if (echo) process.stdout.write(`  | ${line}\n`);
    for (const waiter of [...waiters]) {
      if (lines.length - 1 >= waiter.from && waiter.pattern.test(line)) {
        waiters.splice(waiters.indexOf(waiter), 1);
        waiter.resolve(line);
      }
    }
  };
  createInterface({ input: child.stdout }).on('line', onLine);
  createInterface({ input: child.stderr }).on('line', onLine);
  const exited = new Promise<number | null>((resolveExit, reject) => {
    child.once('error', reject);
    child.once('close', (code) => resolveExit(code));
  });
  const console: Console = {
    lines,
    exited,
    send(command) {
      child.stdin.write(`${command}\n`);
    },
    kill() {
      if (child.exitCode === null) child.kill('SIGKILL');
    },
    waitFor(pattern, from, seconds) {
      const earlier = lines.slice(from).find((line) => pattern.test(line));
      if (earlier !== undefined) return Promise.resolve(earlier);
      return new Promise<string | undefined>((resolveLine) => {
        const waiter = {
          pattern,
          from,
          resolve: (line: string) => {
            clearTimeout(timer);
            resolveLine(line);
          },
        };
        const timer = setTimeout(() => {
          const index = waiters.indexOf(waiter);
          if (index >= 0) waiters.splice(index, 1);
          resolveLine(undefined);
        }, seconds * 1000);
        waiters.push(waiter);
      });
    },
    run(command, pattern, seconds = 60) {
      const from = lines.length;
      console.send(command);
      return console.waitFor(pattern, from, seconds);
    },
  };
  return console;
}

/** Sends a command and fails, with the server's last lines, when no matching line comes. */
export async function mustRun(
  server: Console,
  command: string,
  pattern: RegExp,
  seconds = 60,
): Promise<string> {
  const answer = await server.run(command, pattern, seconds);
  if (answer === undefined) {
    throw new Error(
      `the server did not answer "${command}" within ${seconds} s; its last lines:\n${server.lines.slice(-15).join('\n')}`,
    );
  }
  return answer;
}

/** Stops the server and waits for it to exit. */
export async function stopServer(server: Console): Promise<number | null> {
  server.send('stop');
  return server.exited;
}

/**
 * Unpacks the game's own jar and its libraries out of the server's bundler jar into `dir`, and
 * returns the class path. Nothing unpacked is kept: `dir` lies in the scratch folder.
 */
export async function unpackGameClasses(jar: string, dir: string): Promise<string[]> {
  const files = unzipSync(new Uint8Array(await readFile(jar)), {
    filter: (file) =>
      file.name.endsWith('.jar') &&
      (file.name.startsWith('META-INF/versions/') || file.name.startsWith('META-INF/libraries/')),
  });
  const paths: string[] = [];
  for (const [name, bytes] of Object.entries(files).sort(([a], [b]) => (a < b ? -1 : 1))) {
    const path = join(dir, ...name.split('/'));
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, bytes);
    paths.push(path);
  }
  if (paths.length === 0) throw new Error(`${jar} holds no nested jars: not a bundler jar`);
  return paths;
}

/** Runs a single-file Java program and returns its standard output. */
export async function runJava(
  java: string,
  classPath: readonly string[],
  source: string,
  cwd: string,
): Promise<string> {
  const child = spawn(
    java,
    ['-cp', classPath.join(process.platform === 'win32' ? ';' : ':'), source],
    // The game's classes start its logging, which makes a `logs` folder where it runs.
    { cwd, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  let out = '';
  let err = '';
  child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
    out += chunk;
  });
  child.stderr.setEncoding('utf8').on('data', (chunk: string) => {
    err += chunk;
  });
  const code = await new Promise<number | null>((resolveExit, reject) => {
    child.once('error', reject);
    child.once('close', resolveExit);
  });
  if (code !== 0) throw new Error(`java ${source} exited with ${code}:\n${err.slice(-2000)}`);
  return out;
}
