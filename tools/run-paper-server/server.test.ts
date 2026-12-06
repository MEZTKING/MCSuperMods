import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, readlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  Commands,
  DONE,
  LAUNCHER_FOLDERS,
  matchesLine,
  prepareRunDir,
  RUN_MARKER,
  type ServerConsole,
  SPIGOT_YML,
  serverArguments,
  serverProperties,
  stripColours,
} from './server.ts';

describe('server settings', () => {
  it('writes the test server settings of docs/PLAN-paper.md section 3', () => {
    const text = serverProperties({ port: 25601, levelType: 'msm_sample:sky' });
    const lines = text.trim().split('\n');
    for (const line of [
      'online-mode=false',
      'server-ip=127.0.0.1',
      'server-port=25601',
      'white-list=false',
      'level-type=msm_sample:sky',
    ]) {
      expect(lines).toContain(line);
    }
    expect(serverProperties({ port: 1, levelType: undefined })).not.toMatch(/level-type/);
    expect(() => serverProperties({ port: 1, levelType: 'bad\nmotd=x' })).toThrow(
      /not a world type id/,
    );
  });

  it("lets sixteen stand-ins in, keeps them when they hang in the air and adds a suite's lines", () => {
    const lines = serverProperties({
      port: 1,
      levelType: 'minecraft:flat',
      extra: [
        'enable-command-block=true',
        'generator-settings={"layers":[],"biome":"minecraft:plains"}',
      ],
    })
      .trim()
      .split('\n');
    expect(lines).toContain('max-players=20');
    expect(lines).toContain('allow-flight=true');
    expect(lines).toContain('spawn-protection=0');
    expect(lines.slice(-2)).toEqual([
      'enable-command-block=true',
      'generator-settings={"layers":[],"biome":"minecraft:plains"}',
    ]);
    expect(() =>
      serverProperties({ port: 1, levelType: undefined, extra: ['motd=a\nwhite-list=true'] }),
    ).toThrow(/not a server.properties line/);
    expect(() => serverProperties({ port: 1, levelType: undefined, extra: ['Bad Key=1'] })).toThrow(
      /not a server.properties line/,
    );
  });

  it('starts Paper headless with the heap given', () => {
    expect(serverArguments('2G', 'paper.jar')).toEqual(['-Xmx2G', '-jar', 'paper.jar', '--nogui']);
  });

  it('drops colour codes and finds Done', () => {
    const line = '[12:16:20 INFO]: System chat: \u001b[91mTest failed\u001b[0m';
    expect(stripColours(line)).toBe('[12:16:20 INFO]: System chat: Test failed');
    expect(DONE.exec('[12:00:00 INFO]: Done (26.34s)! For help, type "help"')?.[1]).toBe('26.34');
    expect(matchesLine((l) => l.startsWith('a'), 'ab')).toBe(true);
    expect(matchesLine(/b$/, 'ab')).toBe(true);
  });
});

describe('prepareRunDir', () => {
  it('makes a throwaway folder with links to the cache, the EULA and the data pack', async () => {
    const root = await mkdtemp(join(tmpdir(), 'msm-paper-run-'));
    const paperDir = join(root, 'cache', 'sha');
    await mkdir(paperDir, { recursive: true });
    const pack = join(root, 'pack.zip');
    await writeFile(pack, 'zip');
    const runDir = await prepareRunDir({
      workDir: join(root, 'work'),
      paperDir,
      properties: 'online-mode=false\n',
      datapack: pack,
    });
    expect(await readFile(join(runDir, 'eula.txt'), 'utf8')).toBe('eula=true\n');
    expect(await readFile(join(runDir, 'server.properties'), 'utf8')).toBe('online-mode=false\n');
    expect(await readFile(join(runDir, 'spigot.yml'), 'utf8')).toBe(SPIGOT_YML);
    expect(SPIGOT_YML).toContain('  - /msm_paper_sync\n');
    expect(await readFile(join(runDir, 'world', 'datapacks', 'pack.zip'), 'utf8')).toBe('zip');
    for (const name of ['paper.jar', ...LAUNCHER_FOLDERS]) {
      expect(await readlink(join(runDir, name))).toBe(join(paperDir, name));
    }
    expect(existsSync(join(runDir, RUN_MARKER))).toBe(true);

    // A second run empties the folder it made.
    await writeFile(join(runDir, 'world', 'level.dat'), 'old');
    await prepareRunDir({ workDir: runDir, paperDir, properties: '', datapack: undefined });
    expect(existsSync(join(runDir, 'world'))).toBe(false);
    expect(existsSync(join(runDir, 'plugins'))).toBe(false);
    const jar = join(root, 'ns-1.0.0-paper.jar');
    await writeFile(jar, 'jar');
    await prepareRunDir({
      workDir: runDir,
      paperDir,
      properties: '',
      datapack: undefined,
      plugin: jar,
    });
    expect(await readFile(join(runDir, 'plugins', 'ns-1.0.0-paper.jar'), 'utf8')).toBe('jar');
    expect(existsSync(join(runDir, 'world'))).toBe(false);
  });

  it('refuses a folder with files it did not make', async () => {
    const root = await mkdtemp(join(tmpdir(), 'msm-paper-run-'));
    await writeFile(join(root, 'notes.txt'), 'mine');
    await expect(
      prepareRunDir({ workDir: root, paperDir: root, properties: '', datapack: undefined }),
    ).rejects.toThrow(/not made by run-paper-server/);
    expect(await readFile(join(root, 'notes.txt'), 'utf8')).toBe('mine');
  });
});

/** A console that answers each command with the lines `answer` gives, after a stray line. */
function fakeConsole(answer: (command: string) => string[]): ServerConsole & { sent: string[] } {
  const lines: string[] = [];
  const sent: string[] = [];
  return {
    lines,
    sent,
    exited: Promise.resolve(0),
    kill: () => {},
    send(command) {
      sent.push(command);
      lines.push('[12:00:00 INFO]: msmskyfirst joined the game');
      for (const text of answer(command)) lines.push(`[12:00:00 INFO]: System chat: ${text}`);
    },
    async waitFor(pattern, from) {
      return lines.slice(from).find((line) => matchesLine(pattern, line));
    },
  };
}

describe('Commands', () => {
  it('returns each answer in order, skipping lines that do not match', async () => {
    const server = fakeConsole((command) =>
      command.startsWith('execute')
        ? ['Test passed, count: 1']
        : ['There are 2 team(s): [Red], [Blue]'],
    );
    const commands = new Commands(server, 0.05);
    expect(
      await commands.askEach([
        ['team list', /^There/],
        ['execute if entity @a', /^Test/],
        ['team list', /^There/],
      ]),
    ).toEqual([
      'There are 2 team(s): [Red], [Blue]',
      'Test passed, count: 1',
      'There are 2 team(s): [Red], [Blue]',
    ]);
    expect(server.sent).toEqual(['team list', 'execute if entity @a', 'team list']);
  });

  it('gives undefined for a command whose answer never comes', async () => {
    const server = fakeConsole(() => ['Unknown or incomplete command']);
    const commands = new Commands(server, 0.05);
    expect(await commands.ask('execute if block 0 0 0 stone', /^Test/)).toBeUndefined();
    commands.run('stop');
    expect(server.sent).toEqual(['execute if block 0 0 0 stone', 'stop']);
  });
});
