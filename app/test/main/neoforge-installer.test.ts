import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { RecipeTargetFacts } from '@msm/interop';
import { createNodeInstallFileSystem } from '@msm/interop/node';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  installNeoForgeClient,
  installNeoForgeServerFiles,
  type RunJava,
} from '../../src/main/platform/neoforge-installer';

/**
 * NeoForge's pinned installer in main (ADR 0159 D6, B1414): the official launcher's client
 * install, refused when the installer that came has another SHA-256 than the target's facts, and
 * the profile checked after the run; the server install once a build. The installer is made-up
 * bytes and the run a stub that writes what the real one would.
 */

const BUILD = '9.9.0.1-beta';
const INSTALLER = new TextEncoder().encode('made-up neoforge installer');
const sha256Of = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

function target(sha256 = sha256Of(INSTALLER)): RecipeTargetFacts {
  return {
    mcVersion: '9.9-msm-test',
    channel: 'release',
    java: 25,
    neoforge: {
      version: BUILD,
      channel: 'beta',
      installer: {
        url: `https://msm-made-up.invalid/neoforge-${BUILD}-installer.jar`,
        sha256,
        bytes: INSTALLER.length,
      },
      launchers: {
        checked: '2026-12-16',
        prism: { uid: 'msm.made-up.neoforge', offersPinned: true },
        multimc: { uid: 'msm.made-up.neoforge', offersPinned: true },
        polymc: { uid: 'msm.made-up.neoforge.polymc', offersPinned: true },
        official: {
          installClientArgument: '--install-client',
          profileFile: 'launcher_profiles.json',
        },
      },
    },
  } as RecipeTargetFacts;
}

let temp: string;
let gameDir: string;

beforeEach(async () => {
  temp = await mkdtemp(join(tmpdir(), 'msm-neoforge-installer-'));
  gameDir = join(temp, '.minecraft');
  await mkdir(gameDir, { recursive: true });
  await writeFile(join(gameDir, 'launcher_profiles.json'), '{"profiles":{}}\n');
});

afterEach(async () => {
  await rm(temp, { recursive: true, force: true });
});

/** A run that adds the profile the real installer adds (`neoforge-<build>`). */
const addsProfile: RunJava = async (_java, args) => {
  const dir = args.at(-1) ?? '';
  await writeFile(
    join(dir, 'launcher_profiles.json'),
    JSON.stringify({
      profiles: {
        NeoForge: { name: 'NeoForge', type: 'custom', lastVersionId: `neoforge-${BUILD}` },
      },
    }),
  );
  return { code: 0, timedOut: false, tail: ['The client installed.'] };
};

function deps(runJava: RunJava, download = vi.fn(async () => INSTALLER)) {
  return {
    fs: createNodeInstallFileSystem({ rename: true }),
    cacheDir: join(temp, 'downloads'),
    download,
    findJava: async () =>
      ({
        ok: true,
        java: { program: '/made-up/java', version: 25, source: 'path' },
      }) as never,
    runJava,
  };
}

describe("the official launcher's route", () => {
  it('refuses a made-up installer whose SHA-256 is not the one in the facts, and runs nothing', async () => {
    const run = vi.fn(addsProfile);
    await expect(
      installNeoForgeClient(deps(run), target('cd'.repeat(32)), gameDir),
    ).rejects.toThrow(
      'The NeoForge installer that came is not the one MCSuperMods expects, so it was not run. Try again later.',
    );
    expect(run).not.toHaveBeenCalled();
    // Nothing kept in the cache under the expected name.
    const kept = await readdir(join(temp, 'downloads')).catch(() => [] as string[]);
    for (const folder of kept) {
      const inside = await readdir(join(temp, 'downloads', folder), { recursive: true });
      expect(inside.filter((name) => String(name).endsWith('.jar'))).toEqual([]);
    }
  });

  it('runs the checked installer for the game folder and finds the profile it wrote', async () => {
    const run = vi.fn(addsProfile);
    const download = vi.fn(async () => INSTALLER);
    const result = await installNeoForgeClient(deps(run, download), target(), gameDir);
    expect(result).toEqual({ installed: true, profile: 'NeoForge' });
    expect(run).toHaveBeenCalledTimes(1);
    const [java, args, cwd] = run.mock.calls[0] ?? [];
    expect(java).toBe('/made-up/java');
    expect(args?.[0]).toBe('-jar');
    expect(args?.slice(2)).toEqual(['--install-client', gameDir]);
    expect(cwd).toBe(gameDir);
    expect(await readFile(args?.[1] ?? '')).toEqual(Buffer.from(INSTALLER));
    const profiles = JSON.parse(await readFile(join(gameDir, 'launcher_profiles.json'), 'utf8'));
    expect(profiles.profiles.NeoForge.lastVersionId).toBe(`neoforge-${BUILD}`);

    // A second time the profile is there: nothing is downloaded or run again.
    expect(await installNeoForgeClient(deps(run, download), target(), gameDir)).toEqual({
      installed: false,
      profile: 'NeoForge',
    });
    expect(run).toHaveBeenCalledTimes(1);
    expect(download).toHaveBeenCalledTimes(1);
  });

  it("says so when the installer fails or adds no profile, and when the launcher's file is missing", async () => {
    await expect(
      installNeoForgeClient(
        deps(async () => ({ code: 1, timedOut: false, tail: ['Something broke'] })),
        target(),
        gameDir,
      ),
    ).rejects.toThrow(
      'The NeoForge installer stopped with an error ("Something broke"). Try again.',
    );
    await expect(
      installNeoForgeClient(
        deps(async () => ({ code: 0, timedOut: false, tail: [] })),
        target(),
        gameDir,
      ),
    ).rejects.toThrow(
      'The NeoForge installer finished without adding its profile to the Minecraft Launcher. Start the launcher once, then try again.',
    );
    await expect(
      installNeoForgeClient(
        deps(async () => ({ code: null, timedOut: true, tail: [] })),
        target(),
        gameDir,
      ),
    ).rejects.toThrow('The NeoForge installer did not finish in time. Try again.');
    await rm(join(gameDir, 'launcher_profiles.json'));
    const run = vi.fn(addsProfile);
    await expect(installNeoForgeClient(deps(run), target(), gameDir)).rejects.toThrow();
    expect(run).not.toHaveBeenCalled();
  });
});

describe('the server install', () => {
  const installer = {
    url: `https://msm-made-up.invalid/neoforge-${BUILD}-installer.jar`,
    sha256: sha256Of(INSTALLER),
    bytes: INSTALLER.length,
    fileName: `neoforge-${BUILD}-installer.jar`,
  };

  it('installs once a build and leaves its marker', async () => {
    const serverDir = join(temp, 'server');
    await mkdir(serverDir, { recursive: true });
    const run = vi.fn<RunJava>(async (_java, args, cwd) => {
      expect(args).toContain('--install-server');
      const dir = join(cwd, 'libraries', 'net', 'neoforged', 'neoforge', BUILD);
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, 'unix_args.txt'), '-made-up\n');
      return { code: 0, timedOut: false, tail: [] };
    });
    const { findJava: _, ...rest } = deps(run);
    expect(
      await installNeoForgeServerFiles(rest, installer, BUILD, serverDir, '/made-up/java', false),
    ).toBe(true);
    expect(await readdir(serverDir)).toContain(`.msm-neoforge-installed-${BUILD}`);
    expect(
      await installNeoForgeServerFiles(rest, installer, BUILD, serverDir, '/made-up/java', false),
    ).toBe(false);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('refuses an installer with another SHA-256 before running it', async () => {
    const run = vi.fn<RunJava>(async () => ({ code: 0, timedOut: false, tail: [] }));
    const { findJava: _, ...rest } = deps(run);
    await expect(
      installNeoForgeServerFiles(
        rest,
        { ...installer, sha256: 'ef'.repeat(32) },
        BUILD,
        join(temp, 'server'),
        '/made-up/java',
        false,
      ),
    ).rejects.toThrow('not the one MCSuperMods expects');
    expect(run).not.toHaveBeenCalled();
  });
});
