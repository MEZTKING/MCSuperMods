// Throwaway (B1112): a vanilla dedicated server on a console, after tools/run-fabric-server's pattern.
import { spawn } from 'node:child_process';
import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

export const JAVA = process.env.JAVA ?? '/tmp/claude-0/s/250447040010/scratchpad/jdk/jdk-25.0.5.1+2/bin/java';
export const CACHE = `${process.env.HOME}/.cache/msm-fabric-server`;
export const JARS: Record<string, string> = {
  '26.3': `${CACHE}/minecraft-server-26.3.jar`,
  '26.4': `${CACHE}/minecraft-server-26.4-snapshot-7.jar`,
  '1.18': '/tmp/claude-0/s/250447040010/scratchpad/b1112-dl/server-1.18.jar',
  '1.21.11': '/tmp/claude-0/s/250447040010/scratchpad/b1112-dl/server-1.21.11.jar',
};
export const JAVA21 = '/usr/lib/jvm/java-21-openjdk-amd64/bin/java';

export interface Server {
  lines: string[];
  exited: Promise<number | null>;
  pid: number;
  send(command: string): void;
  waitFor(pattern: RegExp, from: number, seconds: number): Promise<string | undefined>;
  run(command: string, pattern: RegExp, seconds?: number): Promise<string | undefined>;
}

export async function prepare(dir: string, version: string, props: Record<string, string> = {}): Promise<void> {
  await mkdir(dir, { recursive: true });
  await copyFile(JARS[version] as string, join(dir, 'server.jar'));
  await writeFile(join(dir, 'eula.txt'), 'eula=true\n');
  const base: Record<string, string> = {
    'online-mode': 'false',
    'server-port': String(30000 + Math.floor(Math.random() * 20000)),
    'generate-structures': 'false',
    'spawn-protection': '0',
    'enable-query': 'false',
    'enable-rcon': 'false',
    'sync-chunk-writes': 'true',
    'level-type': 'minecraft\\:flat',
    ...props,
  };
  await writeFile(join(dir, 'server.properties'), Object.entries(base).map(([k, v]) => `${k}=${v}`).join('\n') + '\n');
}

export function start(dir: string, extra: string[] = [], echo = false, java = JAVA): Server {
  const lines: string[] = [];
  const waiters: { pattern: RegExp; from: number; resolve: (l: string | undefined) => void }[] = [];
  const child = spawn(java, ['-Xmx2G', '-jar', 'server.jar', 'nogui', ...extra], { cwd: dir, stdio: ['pipe', 'pipe', 'pipe'] });
  const onLine = (line: string) => {
    lines.push(line);
    if (echo) process.stdout.write(`  | ${line}\n`);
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
    send(command) {
      child.stdin.write(`${command}\n`);
    },
    waitFor(pattern, from, seconds) {
      const earlier = lines.slice(from).find((l) => pattern.test(l));
      if (earlier !== undefined) return Promise.resolve(earlier);
      return new Promise((res) => {
        const timer = setTimeout(() => {
          const i = waiters.indexOf(w);
          if (i >= 0) waiters.splice(i, 1);
          res(undefined);
        }, seconds * 1000);
        const w = { pattern, from, resolve: (l: string | undefined) => { clearTimeout(timer); res(l); } };
        waiters.push(w);
      });
    },
    run(command, pattern, seconds = 30) {
      const from = lines.length;
      server.send(command);
      return server.waitFor(pattern, from, seconds);
    },
  };
  return server;
}

export const DONE = /\bDone \(\d/;
export const ANY = /System chat: |Unknown|Incorrect|Invalid|Failed|failed|not loaded|Could not|Can't|No |Test (passed|failed)|<--\[HERE\]/;

export async function stop(server: Server): Promise<number | null> {
  server.send('stop');
  return server.exited;
}
