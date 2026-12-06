/**
 * One headless Paper server (B787): the launcher's first unpacking into the cache, the run
 * folder, `server.properties`, the start, the console through standard input, `Done (`, the
 * answers to console commands and the stop.
 *
 * The cache folder of a build (`fill.ts`, `<cache>/<sha256>`) holds `paper.jar` and, after
 * {@link ensureUnpacked}, Paper's own `cache/` (Mojang's server jar, from piston-data.mojang.com),
 * `libraries/` and `versions/`. A run folder links to those three and to the jar, so a second run
 * downloads nothing. `eula.txt` is written only in the run folder, a throwaway the tool owns.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { PAPER_JAR } from './fill.ts';

/** The folders Paper's launcher fills on its first start, kept in the cache. */
export const LAUNCHER_FOLDERS = ['cache', 'libraries', 'versions'] as const;

/** Written in the cache folder once the launcher has unpacked everything. */
export const UNPACKED_MARKER = '.unpacked';

/** Written in a run folder the tool made, so only such a folder is ever emptied. */
export const RUN_MARKER = '.run-paper-server';

/** The server's settings (ADR 0134, "Rules the briefs kept": test server settings). */
export function serverProperties(options: {
  port: number;
  levelType: string | undefined;
  /** More `key=value` lines a check suite asks for (B790: a flat world, command blocks). */
  extra?: readonly string[];
}): string {
  const lines = [
    'online-mode=false',
    'server-ip=127.0.0.1',
    `server-port=${options.port}`,
    'white-list=false',
    'enforce-whitelist=false',
    'spawn-protection=0',
    'motd=MSM run-paper-server',
    // Sixteen stand-ins for the tick time reading (B790) and the players of a test.
    'max-players=20',
    // The stand-ins send no movement: one left in the air (a game's lobby, a test's place) is
    // not kicked for flying, as the GameTest's stand-ins are not.
    'allow-flight=true',
  ];
  if (options.levelType !== undefined) {
    if (!/^[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(options.levelType)) {
      throw new Error(`not a world type id: ${options.levelType}`);
    }
    lines.push(`level-type=${options.levelType}`);
  }
  for (const line of options.extra ?? []) {
    if (!/^[a-z0-9-]+=[^\n]*$/.test(line)) throw new Error(`not a server.properties line: ${line}`);
    lines.push(line);
  }
  return `${lines.join('\n')}\n`;
}

/** The arguments that start Paper headless. */
export function serverArguments(
  memory: string,
  jar: string,
  extra: readonly string[] = [],
): string[] {
  return [`-Xmx${memory}`, ...extra, '-jar', jar, '--nogui'];
}

async function runJava(java: string, args: string[], cwd: string): Promise<number | null> {
  return new Promise<number | null>((resolveExit, reject) => {
    const child = spawn(java, args, { cwd, stdio: ['ignore', 'ignore', 'ignore'] });
    child.once('error', reject);
    child.once('close', resolveExit);
  });
}

/**
 * Lets Paper's launcher download Mojang's server jar, patch it and unpack the libraries into the
 * cache folder once (`-Dpaperclip.patchonly=true`: it stops before starting a server).
 */
export async function ensureUnpacked(
  dir: string,
  java: string,
  say: (message: string) => void,
): Promise<{ unpacked: boolean; seconds: number }> {
  if (existsSync(join(dir, UNPACKED_MARKER))) {
    say('cached Paper libraries and patched server');
    return { unpacked: false, seconds: 0 };
  }
  for (const folder of LAUNCHER_FOLDERS)
    await rm(join(dir, folder), { recursive: true, force: true });
  say("Paper's launcher: downloading Mojang's server jar and patching it (once per build)");
  const started = Date.now();
  const code = await runJava(java, ['-Dpaperclip.patchonly=true', '-jar', PAPER_JAR], dir);
  const missing = LAUNCHER_FOLDERS.filter((folder) => !existsSync(join(dir, folder)));
  if (code !== 0 || missing.length > 0) {
    throw new Error(
      `Paper's launcher exited with ${String(code)}${missing.length > 0 ? ` and made no ${missing.join(', ')}` : ''}`,
    );
  }
  await writeFile(join(dir, UNPACKED_MARKER), `${new Date().toISOString()}\n`);
  const seconds = (Date.now() - started) / 1000;
  say(`unpacked in ${seconds.toFixed(1)} s`);
  return { unpacked: true, seconds };
}

/**
 * The stand-ins' chat barrier (`msm_paper_sync <n>`, an unknown command typed so that its error
 * comes back after every earlier packet, B790) is left out of the server's spam count, as
 * Spigot's own `/skill` is: a GameTest stand-in's commands are never counted, and a round's
 * barriers alone would get the stand-ins kicked (`disconnect.spam`). Paper fills in every other
 * setting of `spigot.yml` with its defaults.
 */
export const SPIGOT_YML = 'commands:\n  spam-exclusions:\n  - /skill\n  - /msm_paper_sync\n';

/**
 * Makes a fresh run folder: refuses a folder with files the tool did not make, empties one it
 * did, links the cached jar and launcher folders, and writes `eula.txt`, `server.properties`,
 * `spigot.yml` ({@link SPIGOT_YML}), the plugin jar into `plugins/` and the data pack into `world/datapacks/`.
 */
export async function prepareRunDir(options: {
  workDir: string;
  paperDir: string;
  properties: string;
  datapack: string | undefined;
  plugin?: string | undefined;
}): Promise<string> {
  const runDir = resolve(options.workDir);
  if (existsSync(runDir)) {
    const entries = await readdir(runDir);
    if (entries.length > 0 && !entries.includes(RUN_MARKER)) {
      throw new Error(
        `${runDir} is not empty and was not made by run-paper-server; pick another --work`,
      );
    }
    for (const entry of entries) await rm(join(runDir, entry), { recursive: true, force: true });
  }
  await mkdir(runDir, { recursive: true });
  await writeFile(
    join(runDir, RUN_MARKER),
    'A throwaway Paper server folder made by tools/run-paper-server.\n',
  );
  for (const name of [PAPER_JAR, ...LAUNCHER_FOLDERS]) {
    await symlink(join(resolve(options.paperDir), name), join(runDir, name));
  }
  // The EULA is accepted only here: a throwaway folder the tool made and empties at each run.
  await writeFile(join(runDir, 'eula.txt'), 'eula=true\n');
  await writeFile(join(runDir, 'server.properties'), options.properties);
  await writeFile(join(runDir, 'spigot.yml'), SPIGOT_YML);
  if (options.datapack !== undefined) {
    await mkdir(join(runDir, 'world', 'datapacks'), { recursive: true });
    await copyFile(
      options.datapack,
      join(runDir, 'world', 'datapacks', basename(options.datapack)),
    );
  }
  if (options.plugin !== undefined) {
    await mkdir(join(runDir, 'plugins'), { recursive: true });
    await copyFile(options.plugin, join(runDir, 'plugins', basename(options.plugin)));
  }
  return runDir;
}

/** Drops ANSI colour and style codes. */
export function stripColours(line: string): string {
  // biome-ignore lint/suspicious/noControlCharactersInRegex: the escape character starts every code
  return line.replace(/\u001b\[[0-9;]*[A-Za-z]/g, '');
}

/** The console's answer to a command: the text after `System chat: `. */
export const ANSWER = /System chat: (.*)$/;
export const DONE = /\bDone \((\d+(?:\.\d+)?)s\)/;

/** A pattern or a test for one line. */
export type LineMatcher = RegExp | ((line: string) => boolean);

export function matchesLine(matcher: LineMatcher, line: string): boolean {
  return typeof matcher === 'function' ? matcher(line) : matcher.test(line);
}

/** A running server: its lines so far, the console, and the answers to commands. */
export interface ServerConsole {
  lines: string[];
  send(command: string): void;
  /** The first line from index `from` on matching `pattern`, or `undefined` after `seconds`. */
  waitFor(pattern: LineMatcher, from: number, seconds: number): Promise<string | undefined>;
  exited: Promise<number | null>;
  kill(): void;
}

/** Starts the server with its console on standard input; every line is kept (and echoed). */
export function startServer(options: {
  java: string;
  memory: string;
  runDir: string;
  echo: (line: string) => void;
}): ServerConsole {
  const lines: string[] = [];
  const waiters: {
    pattern: LineMatcher;
    from: number;
    resolve: (line: string | undefined) => void;
  }[] = [];
  const child = spawn(options.java, serverArguments(options.memory, PAPER_JAR), {
    cwd: options.runDir,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  // A server is never left behind when the tool ends early.
  const killOnExit = (): void => {
    child.kill('SIGKILL');
  };
  process.once('exit', killOnExit);
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => {
      killOnExit();
      process.exit(130);
    });
  }
  // Paper colours its console even into a pipe; the colour codes are dropped.
  const onLine = (raw: string): void => {
    const line = stripColours(raw);
    lines.push(line);
    options.echo(line);
    for (const waiter of [...waiters]) {
      if (lines.length - 1 >= waiter.from && matchesLine(waiter.pattern, line)) {
        waiters.splice(waiters.indexOf(waiter), 1);
        waiter.resolve(line);
      }
    }
  };
  createInterface({ input: child.stdout }).on('line', onLine);
  createInterface({ input: child.stderr }).on('line', onLine);
  let closed = false;
  const exited = new Promise<number | null>((resolveExit, reject) => {
    child.once('error', reject);
    child.once('close', (code) => {
      process.off('exit', killOnExit);
      // A line still awaited never comes: its wait ends now, not at its timeout (B790: a check
      // batch of hundreds of probes on a server that died would otherwise wait for each).
      closed = true;
      for (const waiter of waiters.splice(0)) waiter.resolve(undefined);
      resolveExit(code);
    });
  });
  return {
    lines,
    exited,
    send(command) {
      if (!child.stdin.destroyed) child.stdin.write(`${command}\n`);
    },
    kill() {
      child.kill('SIGKILL');
    },
    waitFor(pattern, from, seconds) {
      const earlier = lines.slice(from).find((line) => matchesLine(pattern, line));
      if (earlier !== undefined) return Promise.resolve(earlier);
      if (closed) return Promise.resolve(undefined);
      return new Promise<string | undefined>((resolveLine) => {
        const waiter = {
          pattern,
          from,
          resolve: (line: string | undefined) => {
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
  };
}

/**
 * Console commands with their answers. Each command's answer is the first `System chat:` line
 * after it that matches the pattern the caller gives, so a stray line (a join message, a save)
 * is never taken for one; commands run in order, so pipelined answers come back in order.
 */
export class Commands {
  readonly server: ServerConsole;
  readonly seconds: number;

  constructor(server: ServerConsole, seconds = 5) {
    this.server = server;
    this.seconds = seconds;
  }

  /** Sends `command` and returns the text of its answer matching `pattern`, or `undefined`. */
  async ask(command: string, pattern: RegExp): Promise<string | undefined> {
    const [answer] = await this.askEach([[command, pattern]]);
    return answer;
  }

  /** Sends every command at once and returns their answers matching `pattern`, in order. */
  askAll(commands: readonly string[], pattern: RegExp): Promise<(string | undefined)[]> {
    return this.askEach(commands.map((command) => [command, pattern] as const));
  }

  /** Sends every command at once and returns each one's answer matching its own pattern. */
  async askEach(
    questions: readonly (readonly [string, RegExp])[],
  ): Promise<(string | undefined)[]> {
    let index = this.server.lines.length;
    for (const [command] of questions) this.server.send(command);
    const answers: (string | undefined)[] = [];
    for (const [, pattern] of questions) {
      const isAnswer = (line: string): boolean => {
        const text = ANSWER.exec(line)?.[1];
        return text !== undefined && pattern.test(text);
      };
      const line = await this.server.waitFor(isAnswer, index, this.seconds);
      if (line === undefined) {
        answers.push(undefined);
        continue;
      }
      index = this.server.lines.indexOf(line, index) + 1;
      answers.push(ANSWER.exec(line)?.[1]);
    }
    return answers;
  }

  /** Sends commands whose answers are not read (and waits for none). */
  run(...commands: string[]): void {
    for (const command of commands) this.server.send(command);
  }
}
