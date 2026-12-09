import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  isWorldOpen,
  lockedInodes,
  PROC_LOCKS_PATH,
  type WorldLockFileSystem,
} from '../../src/index';

/** What the B1112 spike recorded while a server of each target had a world open (CQ10). */
const RESULTS = new URL('../../../../docs/reference/spikes/b1112/results/', import.meta.url);
const recorded = readdirSync(RESULTS)
  .filter((name) => name.startsWith('cq10-lock-') && name.endsWith('.txt'))
  .map((name) => [name, readFileSync(new URL(name, RESULTS), 'utf8')] as const);

const encode = (text: string): Uint8Array => new TextEncoder().encode(text);

/** The inode of `session.lock` in a recording: the one `lslocks` names beside the game's PID. */
function gameLock(text: string): { pid: string; inode: string } {
  const pid = /^java\s+(\d+)\s+POSIX\s+WRITE\s+\d+\s+\S*session\.lock\s*$/m.exec(text)?.[1] ?? '';
  const line = new RegExp(`^\\d+: POSIX\\s+ADVISORY\\s+WRITE ${pid} \\S+:(\\d+) 0 EOF\\s*$`, 'm');
  return { pid, inode: line.exec(text)?.[1] ?? '' };
}

/** A machine that answers from a table. */
function machine(
  platform: string,
  files: Record<string, Uint8Array | null | Error>,
  inodes: Record<string, bigint | number | null | Error> = {},
): WorldLockFileSystem & { asked: string[] } {
  const asked: string[] = [];
  const answer = <T>(table: Record<string, T | Error>, path: string): T | null => {
    asked.push(path);
    const value = table[path];
    if (value instanceof Error) throw value;
    return value ?? null;
  };
  return {
    platform,
    asked,
    inode: async (path) => answer(inodes, path),
    readFile: async (path) => answer(files, path),
  };
}

const coded = (code: string): Error => Object.assign(new Error(`${code}: refused`), { code });
const LOCK = '/saves/world/session.lock';

describe('lockedInodes', () => {
  it('has the recordings to read', () => {
    expect(recorded.length).toBeGreaterThanOrEqual(2);
  });

  it.each(recorded)('finds the game’s lock in %s and leaves the flock locks out', (_name, text) => {
    const { pid, inode } = gameLock(text);
    expect(pid).not.toBe('');
    expect(inode).not.toBe('');
    const inodes = lockedInodes(text);
    expect(inodes.has(inode)).toBe(true);
    // Every FLOCK line's inode is absent unless a POSIX line names it too.
    const flocked = [...text.matchAll(/^\d+: FLOCK\s+ADVISORY\s+WRITE \d+ \S+:(\d+) /gm)].map(
      (match) => match[1] as string,
    );
    expect(flocked.length).toBeGreaterThan(0);
    for (const other of flocked) expect(inodes.has(other)).toBe(false);
    const posix = [...text.matchAll(/^\d+: POSIX\s+ADVISORY\s+WRITE \d+ \S+:(\d+) /gm)].map(
      (match) => match[1] as string,
    );
    expect([...inodes].sort()).toEqual([...new Set(posix)].sort());
  });

  it('reads the kinds of line the kernel writes', () => {
    const text = [
      '1: POSIX  ADVISORY  WRITE 100 fe:00:11 0 EOF',
      '2: POSIX  ADVISORY  READ  100 fe:00:12 0 EOF',
      '3: FLOCK  ADVISORY  WRITE 100 fe:00:13 0 EOF',
      '4: OFDLCK ADVISORY  WRITE 100 fe:00:14 0 EOF',
      '5: POSIX  MANDATORY WRITE 100 08:01:15 0 9',
      '5: -> POSIX  ADVISORY  WRITE 101 fe:00:16 0 EOF',
      '6: LEASE  ACTIVE    WRITE 100 fe:00:17 0 EOF',
      'not a line',
      '',
    ].join('\r\n');
    expect([...lockedInodes(text)].sort()).toEqual(['11', '14', '15']);
    expect(lockedInodes('').size).toBe(0);
  });
});

describe('isWorldOpen', () => {
  describe('on Linux', () => {
    const [, text] = recorded[0] as (typeof recorded)[number];
    const { inode } = gameLock(text);

    it('says open when the lock file’s inode holds a write lock', async () => {
      const fs = machine('linux', { [PROC_LOCKS_PATH]: encode(text) }, { [LOCK]: BigInt(inode) });
      expect(await isWorldOpen(fs, '/saves/world')).toBe('open');
      expect(fs.asked).toEqual([LOCK, PROC_LOCKS_PATH]);
      const asNumber = machine(
        'linux',
        { [PROC_LOCKS_PATH]: encode(text) },
        { [LOCK]: Number(inode) },
      );
      expect(await isWorldOpen(asNumber, '/saves/world/')).toBe('open');
    });

    it('says closed when the file is there but nothing locks it', async () => {
      const fs = machine('linux', { [PROC_LOCKS_PATH]: encode(text) }, { [LOCK]: 424242n });
      expect(await isWorldOpen(fs, '/saves/world')).toBe('closed');
    });

    it('says closed for a world that was never opened, without reading the locks', async () => {
      const fs = machine('linux', { [PROC_LOCKS_PATH]: encode(text) });
      expect(await isWorldOpen(fs, '/saves/world')).toBe('closed');
      expect(fs.asked).toEqual([LOCK]);
    });

    it('says unknown when the list of locks cannot be had', async () => {
      const none = machine('linux', {}, { [LOCK]: BigInt(inode) });
      expect(await isWorldOpen(none, '/saves/world')).toBe('unknown');
      const refused = machine('linux', { [PROC_LOCKS_PATH]: coded('EACCES') }, { [LOCK]: 1n });
      expect(await isWorldOpen(refused, '/saves/world')).toBe('unknown');
      const noStat = machine(
        'linux',
        { [PROC_LOCKS_PATH]: encode(text) },
        { [LOCK]: coded('EIO') },
      );
      expect(await isWorldOpen(noStat, '/saves/world')).toBe('unknown');
    });
  });

  describe('on Windows', () => {
    const lock = 'C:\\saves\\world/session.lock';

    it('says closed when the three bytes read, or the file is not there', async () => {
      const fs = machine('win32', { [lock]: new Uint8Array([0xe2, 0x98, 0x83]) });
      expect(await isWorldOpen(fs, 'C:\\saves\\world')).toBe('closed');
      expect(fs.asked).toEqual([lock]);
      expect(await isWorldOpen(machine('win32', {}), 'C:\\saves\\world\\')).toBe('closed');
    });

    it.each(['EBUSY', 'EPERM'])('says open when the read is refused with %s', async (code) => {
      const fs = machine('win32', { [lock]: coded(code) });
      expect(await isWorldOpen(fs, 'C:\\saves\\world')).toBe('open');
    });

    it('says unknown for any other failure', async () => {
      expect(
        await isWorldOpen(machine('win32', { [lock]: coded('EIO') }), 'C:\\saves\\world'),
      ).toBe('unknown');
      expect(
        await isWorldOpen(machine('win32', { [lock]: new Error('no code') }), 'C:\\saves\\world'),
      ).toBe('unknown');
    });
  });

  it('says unknown anywhere else, without touching a file', async () => {
    for (const platform of ['darwin', 'freebsd', '']) {
      const fs = machine(platform, { [LOCK]: new Uint8Array(3) }, { [LOCK]: 5n });
      expect(await isWorldOpen(fs, '/saves/world')).toBe('unknown');
      expect(fs.asked).toEqual([]);
    }
  });

  /** The real machine, as the app's main process will hand it over. */
  const nodeMachine: WorldLockFileSystem = {
    platform: process.platform,
    inode: async (path) => {
      try {
        return (await stat(path, { bigint: true })).ino;
      } catch (error) {
        if ((error as { code?: string }).code === 'ENOENT') return null;
        throw error;
      }
    },
    readFile: async (path) => {
      try {
        return new Uint8Array(await readFile(path));
      } catch (error) {
        if ((error as { code?: string }).code === 'ENOENT') return null;
        throw error;
      }
    },
  };
  const canLock =
    process.platform === 'linux' &&
    existsSync(PROC_LOCKS_PATH) &&
    spawnSync('python3', ['-c', 'import fcntl']).status === 0;

  it.runIf(canLock)(
    'sees a real fcntl lock held by another process, and its release',
    async () => {
      const dir = await mkdtemp(join(tmpdir(), 'msm-world-lock-'));
      try {
        expect(await isWorldOpen(nodeMachine, dir)).toBe('closed');
        const lock = join(dir, 'session.lock');
        // The game leaves the file behind when it closes: there, but not locked.
        await writeFile(lock, new Uint8Array([0xe2, 0x98, 0x83]));
        expect(await isWorldOpen(nodeMachine, dir)).toBe('closed');

        // What the game does (ADR 0145 A6): a write lock on the whole file, held while open.
        const child = spawn(
          'python3',
          [
            '-c',
            [
              'import fcntl, sys',
              'f = open(sys.argv[1], "r+b")',
              'fcntl.lockf(f, fcntl.LOCK_EX | fcntl.LOCK_NB)',
              'print("locked", flush=True)',
              'sys.stdin.read()',
            ].join('\n'),
            lock,
          ],
          { stdio: ['pipe', 'pipe', 'inherit'] },
        );
        const exited = new Promise<void>((resolve) => child.once('exit', () => resolve()));
        try {
          await new Promise<void>((resolve, reject) => {
            child.stdout.once('data', () => resolve());
            child.once('exit', () => reject(new Error('The locking process stopped early.')));
            child.once('error', reject);
          });
          expect(await isWorldOpen(nodeMachine, dir)).toBe('open');
          // Looking did not disturb the lock or the file.
          expect(await isWorldOpen(nodeMachine, dir)).toBe('open');
          expect([...(await readFile(lock))]).toEqual([0xe2, 0x98, 0x83]);
        } finally {
          child.stdin.end();
          await exited;
        }
        expect(await isWorldOpen(nodeMachine, dir)).toBe('closed');
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    },
    20_000,
  );
});
