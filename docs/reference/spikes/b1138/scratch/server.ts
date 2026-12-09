// Throwaway (B1138): a vanilla dedicated server on a console, after tools/run-fabric-server's pattern.
// Paths come from the environment so nothing of this machine is written here:
//   JAVA25      a Java 25 `java` (the 26.x servers need it)
//   SERVER_JARS the folder tools/run-fabric-server caches the server jars in
import { spawn } from 'node:child_process';
import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

export const JAVA = process.env.JAVA25 ?? 'java';
export const CACHE = process.env.SERVER_JARS ?? `${process.env.HOME}/.cache/msm-fabric-server`;
export const JARS: Record<string, string> = {
  '26.3': `${CACHE}/minecraft-server-26.3.jar`,
  '26.4': `${CACHE}/minecraft-server-26.4-snapshot-7.jar`,
};

export interface Server {
  lines: string[];
  exited: Promise<number | null>;
  pid: number;
  port: number;
  send(command: string): void;
  waitFor(pattern: RegExp, from: number, seconds: number): Promise<string | undefined>;
  run(command: string, pattern?: RegExp, seconds?: number): Promise<string | undefined>;
}

export async function prepare(dir: string, version: string, props: Record<string, string> = {}): Promise<number> {
  await mkdir(dir, { recursive: true });
  if (JARS[version]) await copyFile(JARS[version] as string, join(dir, 'server.jar'));
  await writeFile(join(dir, 'eula.txt'), 'eula=true\n');
  const port = 30000 + Math.floor(Math.random() * 20000);
  const base: Record<string, string> = {
    'online-mode': 'false',
    'server-port': String(port),
    'spawn-protection': '0',
    'enable-query': 'false',
    'enable-rcon': 'false',
    'sync-chunk-writes': 'true',
    'network-compression-threshold': '-1',
    'max-tick-time': '-1',
    'white-list': 'false',
    'pause-when-empty-seconds': '-1',
    ...props,
  };
  await writeFile(join(dir, 'server.properties'), `${Object.entries(base).map(([k, v]) => `${k}=${v}`).join('\n')}\n`);
  return port;
}

export function start(dir: string, port: number, opts: { extra?: string[]; echo?: boolean; jvm?: string[]; jar?: string } = {}): Server {
  const lines: string[] = [];
  const waiters: { pattern: RegExp; resolve: (l: string | undefined) => void }[] = [];
  const child = spawn(JAVA, ['-Xmx3G', ...(opts.jvm ?? []), '-jar', opts.jar ?? 'server.jar', 'nogui', ...(opts.extra ?? [])], {
    cwd: dir,
    stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env, JAVA_TOOL_OPTIONS: '', _JAVA_OPTIONS: '' },
  });
  const onLine = (line: string) => {
    lines.push(line);
    if (opts.echo) process.stdout.write(`  | ${line}\n`);
    for (const w of [...waiters]) {
      if (w.pattern.test(line)) {
        waiters.splice(waiters.indexOf(w), 1);
        w.resolve(line);
      }
    }
  };
  createInterface({ input: child.stdout }).on('line', onLine);
  createInterface({ input: child.stderr }).on('line', onLine);
  const exited = new Promise<number | null>((res) => child.once('close', (c) => res(c)));
  const server: Server = {
    lines,
    exited,
    pid: child.pid ?? -1,
    port,
    send(command) {
      child.stdin.write(`${command}\n`);
    },
    waitFor(pattern, from, seconds) {
      const earlier = lines.slice(from).find((l) => pattern.test(l));
      if (earlier !== undefined) return Promise.resolve(earlier);
      return new Promise((res) => {
        const w = {
          pattern,
          resolve: (l: string | undefined) => {
            clearTimeout(timer);
            res(l);
          },
        };
        const timer = setTimeout(() => {
          const i = waiters.indexOf(w);
          if (i >= 0) waiters.splice(i, 1);
          res(undefined);
        }, seconds * 1000);
        waiters.push(w);
      });
    },
    run(command, pattern = ANY, seconds = 30) {
      const from = lines.length;
      server.send(command);
      return server.waitFor(pattern, from, seconds);
    },
  };
  return server;
}

export const DONE = /\bDone \(\d/;
/** Any line a console command answers with (the game prints its feedback without a prefix on a console). */
export const ANY = /\[Server thread\/(INFO|WARN|ERROR)\]|<--\[HERE\]/;

export async function stop(server: Server): Promise<number | null> {
  server.send('stop');
  return server.exited;
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
