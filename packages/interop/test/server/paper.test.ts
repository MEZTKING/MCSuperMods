import { describe, expect, it } from 'vitest';
import {
  acceptServerEula,
  cachedPaperServer,
  ensureServer,
  isPaperUrl,
  listServers,
  PAPER_SERVER_CACHE,
  type PaperFetch,
  paperBuildUrl,
  paperDownloader,
  paperJarPath,
  paperStartCommand,
  paperUserAgent,
  parsePaperBuild,
  parseServerMarker,
  planServerStart,
  recipeFor,
  ServerError,
  serverLogState,
  serverMarkerText,
  serverStateAfter,
} from '../../src/index';
import {
  CACHE,
  fakeDownloader,
  jar,
  MOD_PROJECT,
  PLAIN_PROJECT,
  RELEASE,
  SERVERS,
  ServerMemoryFs,
  serverDeps,
  serverRecipe,
  sha256,
  text,
} from './helpers';

/**
 * A local Paper server (ADR 0134 D7, B789): the pinned build from PaperMC's service through an
 * injected downloader (no network), its checksum, the cache, the folder with the plugin and no
 * mods, and the start command.
 */

const BUILD = 273;
const PAPER_JAR = jar('paper server build 273');
const PLUGIN = jar('gem_hunt paper plugin');
const DIR = `${SERVERS}/gem_hunt-9.1-paper`;
const AT = '2026-12-06T10:00:00Z';

async function put(fs: ServerMemoryFs, path: string, bytes: Uint8Array): Promise<void> {
  await fs.mkdirp(path.slice(0, path.lastIndexOf('/')));
  await fs.writeFile(path, bytes);
}

async function code(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof ServerError) return error.code;
    throw error;
  }
  return 'no error';
}

async function wantedBuild() {
  return { mcVersion: RELEASE.mcVersion, build: BUILD, sha256: await sha256(PAPER_JAR) };
}

/** Fill's answers for the build: its record, then the jar at the address it names. */
async function fillRoutes(
  options: { recordSha?: string; jarBytes?: Uint8Array; url?: string } = {},
): Promise<Map<string, Uint8Array | Error>> {
  const sum = options.recordSha ?? (await sha256(PAPER_JAR));
  const url =
    options.url ?? `https://fill-data.papermc.io/v1/objects/${sum}/paper-9.1-${BUILD}.jar`;
  const record = {
    id: BUILD,
    channel: 'STABLE',
    downloads: {
      'server:default': {
        name: `paper-9.1-${BUILD}.jar`,
        checksums: { sha256: sum },
        size: PAPER_JAR.length,
        url,
      },
    },
  };
  return new Map<string, Uint8Array | Error>([
    [paperBuildUrl('9.1', BUILD), new TextEncoder().encode(JSON.stringify(record))],
    [url, options.jarBytes ?? PAPER_JAR],
  ]);
}

/** The recipe of a Paper server: the server action for a game without mods. */
const paperRecipe = (project = PLAIN_PROJECT) => serverRecipe(project, RELEASE);

async function paperOptions(plugin = PLUGIN, fileName = 'gem_hunt-1.0.0-paper.jar') {
  return {
    paper: { build: BUILD, sha256: await sha256(PAPER_JAR), plugin: { fileName, bytes: plugin } },
  };
}

describe('Paper from PaperMC', () => {
  it('names the app, its version and its repository, nothing else', () => {
    expect(paperUserAgent('1.5.20')).toBe(
      'MCSuperMods/1.5.20 (+https://github.com/MEZTKING/MCSuperMods)',
    );
    expect(() => paperUserAgent('1.5 beta; user=alex')).toThrow(ServerError);
  });

  it('asks Fill for the pinned build only, never the latest', () => {
    expect(paperBuildUrl('9.1', BUILD)).toBe(
      'https://fill.papermc.io/v3/projects/paper/versions/9.1/builds/273',
    );
    expect(() => paperBuildUrl('9.1', 0)).toThrow(ServerError);
    expect(isPaperUrl('https://fill-data.papermc.io/v1/objects/x/paper.jar')).toBe(true);
    expect(isPaperUrl('https://api.papermc.io/v2/projects/paper')).toBe(false);
    expect(isPaperUrl('http://fill.papermc.io/v3/projects/paper')).toBe(false);
    expect(isPaperUrl('https://example.com/paper.jar')).toBe(false);
  });

  it('reads a build record and refuses one that names another host or build', async () => {
    const routes = await fillRoutes();
    const record = JSON.parse(text(routes.get(paperBuildUrl('9.1', BUILD)) as Uint8Array));
    expect(parsePaperBuild(record, BUILD)).toMatchObject({ build: BUILD, channel: 'STABLE' });
    expect(() => parsePaperBuild(record, 274)).toThrow(ServerError);
    const elsewhere = JSON.parse(JSON.stringify(record));
    elsewhere.downloads['server:default'].url = 'https://example.com/paper.jar';
    expect(() => parsePaperBuild(elsewhere, BUILD)).toThrow(ServerError);
  });

  it('downloads with only the User-Agent header and stays on PaperMC', async () => {
    const seen: { url: string; headers: Record<string, string> }[] = [];
    const fetchFn: PaperFetch = async (url, init) => {
      seen.push({ url, headers: init.headers });
      return {
        ok: true,
        status: 200,
        url,
        arrayBuffer: async () => PAPER_JAR.slice().buffer,
      };
    };
    const download = paperDownloader('1.5.20', fetchFn);
    expect(await download('https://fill-data.papermc.io/v1/objects/a/paper.jar')).toEqual(
      PAPER_JAR,
    );
    expect(seen).toEqual([
      {
        url: 'https://fill-data.papermc.io/v1/objects/a/paper.jar',
        headers: { 'User-Agent': 'MCSuperMods/1.5.20 (+https://github.com/MEZTKING/MCSuperMods)' },
      },
    ]);
    await expect(download('https://example.com/paper.jar')).rejects.toThrow(/not PaperMC/);
    const redirected = paperDownloader('1.5.20', async () => ({
      ok: true,
      status: 200,
      url: 'https://example.com/elsewhere.jar',
      arrayBuffer: async () => PAPER_JAR.slice().buffer,
    }));
    await expect(redirected('https://fill.papermc.io/v3/projects/paper')).rejects.toThrow(
      /outside PaperMC/,
    );
  });
});

describe('the Paper download cache', () => {
  it('compares the checksum before keeping the jar, and a second start asks nothing', async () => {
    const fs = new ServerMemoryFs();
    const net = fakeDownloader(await fillRoutes());
    const wanted = await wantedBuild();
    const first = await cachedPaperServer({ fs, cacheDir: CACHE, download: net.download }, wanted);
    expect(first).toMatchObject({ build: BUILD, cached: false });
    expect(first.repoDir).toBe(`${CACHE}/${PAPER_SERVER_CACHE}/${wanted.sha256}`);
    expect(first.jarPath).toBe(paperJarPath(CACHE, wanted.sha256));
    expect(fs.files.get(first.jarPath)).toEqual(PAPER_JAR);
    expect(net.calls).toHaveLength(2);
    expect(net.calls[0]).toBe(paperBuildUrl('9.1', BUILD));

    const again = await cachedPaperServer({ fs, cacheDir: CACHE, download: net.download }, wanted);
    expect(again.cached).toBe(true);
    expect(net.calls).toHaveLength(2);
  });

  it('refuses a build whose record names another checksum, and keeps nothing', async () => {
    const fs = new ServerMemoryFs();
    const net = fakeDownloader(await fillRoutes({ recordSha: 'a'.repeat(64) }));
    expect(
      await code(
        cachedPaperServer({ fs, cacheDir: CACHE, download: net.download }, await wantedBuild()),
      ),
    ).toBe('server.checksum-mismatch');
    expect(net.calls).toHaveLength(1);
    expect([...fs.files.keys()].filter((path) => path.startsWith(CACHE))).toEqual([]);
  });

  it('refuses downloaded bytes with another checksum in words, and keeps nothing', async () => {
    const fs = new ServerMemoryFs();
    const net = fakeDownloader(await fillRoutes({ jarBytes: jar('something else') }));
    let message = '';
    try {
      await cachedPaperServer({ fs, cacheDir: CACHE, download: net.download }, await wantedBuild());
    } catch (error) {
      expect(error).toBeInstanceOf(ServerError);
      expect((error as ServerError).code).toBe('server.checksum-mismatch');
      message = (error as Error).message;
    }
    expect(message).toBe(
      'The Paper server PaperMC offers as build 273 is not the one MCSuperMods expects, so it was not used. Nothing was changed.',
    );
    expect([...fs.files.keys()].filter((path) => path.startsWith(CACHE))).toEqual([]);
  });

  it('says a failed download or an answer that is not a jar in words', async () => {
    const fs = new ServerMemoryFs();
    const offline = fakeDownloader(new Map());
    expect(
      await code(
        cachedPaperServer({ fs, cacheDir: CACHE, download: offline.download }, await wantedBuild()),
      ),
    ).toBe('server.download-failed');
    const html = fakeDownloader(await fillRoutes({ jarBytes: new TextEncoder().encode('<html>') }));
    expect(
      await code(
        cachedPaperServer({ fs, cacheDir: CACHE, download: html.download }, await wantedBuild()),
      ),
    ).toBe('server.download-failed');
  });

  it('downloads again when the cached jar was changed', async () => {
    const fs = new ServerMemoryFs();
    const wanted = await wantedBuild();
    await put(fs, paperJarPath(CACHE, wanted.sha256), jar('tampered'));
    const net = fakeDownloader(await fillRoutes());
    const got = await cachedPaperServer({ fs, cacheDir: CACHE, download: net.download }, wanted);
    expect(got.cached).toBe(false);
    expect(fs.files.get(got.jarPath)).toEqual(PAPER_JAR);
  });
});

describe('a Paper server folder', () => {
  it('holds the plugin in plugins/, no mods, no launcher, statistics off, and no EULA', async () => {
    const fs = new ServerMemoryFs();
    const recipe = paperRecipe();
    const launcherCalls = { n: 0 };
    const made = await ensureServer(
      serverDeps(fs, recipe, launcherCalls),
      SERVERS,
      recipe,
      await paperOptions(),
    );
    expect(made).toMatchObject({
      folder: 'gem_hunt-9.1-paper',
      serverDir: DIR,
      name: 'MCSuperMods Paper Server gem_hunt (9.1)',
      kind: 'paper',
      created: true,
      launcher: { installer: 'paper-273', written: false },
      mods: { files: [], removed: [] },
      plugins: { files: ['gem_hunt-1.0.0-paper.jar'], removed: [] },
      eula: 'missing',
    });
    expect(launcherCalls.n).toBe(0);
    expect(fs.serverViolations).toEqual([]);
    expect(fs.files.get(`${DIR}/plugins/gem_hunt-1.0.0-paper.jar`)).toEqual(PLUGIN);
    expect(text(fs.files.get(`${DIR}/plugins/bStats/config.yml`) as Uint8Array)).toMatch(
      /^enabled: false$/m,
    );
    expect(fs.dirs.has(`${DIR}/mods`)).toBe(false);
    expect(fs.files.has(`${DIR}/fabric-server-launch.jar`)).toBe(false);
    expect(fs.files.has(`${DIR}/eula.txt`)).toBe(false);
    const marker = parseServerMarker(text(fs.files.get(`${DIR}/.msm-server.json`) as Uint8Array));
    expect(marker).toMatchObject({
      kind: 'paper',
      loader: null,
      launcher: null,
      paper: { build: BUILD, sha256: await sha256(PAPER_JAR) },
      plugins: { 'gem_hunt-1.0.0-paper.jar': await sha256(PLUGIN) },
    });
    expect(await listServers(fs, SERVERS)).toMatchObject([
      { folder: 'gem_hunt-9.1-paper', kind: 'paper', loaderVersion: '273' },
    ]);
  });

  it('never says a Paper server is not supported, whatever loader the recipe names', async () => {
    const fs = new ServerMemoryFs();
    const recipe = { ...paperRecipe(), loader: { kind: 'none' as const, version: null } };
    expect(
      await code(ensureServer(serverDeps(fs, recipe), SERVERS, recipe, await paperOptions())),
    ).toBe('no error');
    // A Fabric server still needs Fabric.
    expect(await code(ensureServer(serverDeps(fs, recipe), SERVERS, recipe))).toBe(
      'server.loader-not-supported',
    );
  });

  it('refuses a recipe with mods and a plugin that is not a jar', async () => {
    const fs = new ServerMemoryFs();
    const withMods = serverRecipe(MOD_PROJECT, RELEASE);
    expect(
      await code(ensureServer(serverDeps(fs, withMods), SERVERS, withMods, await paperOptions())),
    ).toBe('server.bad-recipe');
    const recipe = paperRecipe();
    expect(
      await code(
        ensureServer(
          serverDeps(fs, recipe),
          SERVERS,
          recipe,
          await paperOptions(new TextEncoder().encode('not a jar')),
        ),
      ),
    ).toBe('server.no-plugin');
    expect(
      await code(
        ensureServer(
          serverDeps(fs, recipe),
          SERVERS,
          recipe,
          await paperOptions(PLUGIN, '../escape.jar'),
        ),
      ),
    ).toBe('server.bad-recipe');
  });

  it('lives beside the Fabric server of the same project', async () => {
    const fs = new ServerMemoryFs();
    const recipe = paperRecipe();
    const fabric = await ensureServer(serverDeps(fs, recipe), SERVERS, recipe);
    const paper = await ensureServer(serverDeps(fs, recipe), SERVERS, recipe, await paperOptions());
    expect(fabric.folder).toBe('gem_hunt-9.1');
    expect(paper.folder).toBe('gem_hunt-9.1-paper');
    const again = await ensureServer(serverDeps(fs, recipe), SERVERS, recipe, await paperOptions());
    expect(again).toMatchObject({ folder: 'gem_hunt-9.1-paper', created: false });
  });

  it('replaces its own plugin, removes its old names and refuses a plugin it did not put there', async () => {
    const fs = new ServerMemoryFs();
    const recipe = paperRecipe();
    await ensureServer(serverDeps(fs, recipe), SERVERS, recipe, await paperOptions());
    const newer = jar('gem_hunt paper plugin, newer');
    const renamed = await ensureServer(
      serverDeps(fs, recipe),
      SERVERS,
      recipe,
      await paperOptions(newer, 'gem_hunt-1.1.0-paper.jar'),
    );
    expect(renamed.plugins).toEqual({
      files: ['gem_hunt-1.1.0-paper.jar'],
      removed: ['gem_hunt-1.0.0-paper.jar'],
    });
    expect(fs.files.has(`${DIR}/plugins/gem_hunt-1.0.0-paper.jar`)).toBe(false);
    const changed = jar('gem_hunt paper plugin, changed again');
    await ensureServer(
      serverDeps(fs, recipe),
      SERVERS,
      recipe,
      await paperOptions(changed, 'gem_hunt-1.1.0-paper.jar'),
    );
    expect(fs.files.get(`${DIR}/plugins/gem_hunt-1.1.0-paper.jar`)).toEqual(changed);

    // A plugin of the user's own with the same name stays, byte for byte.
    const theirs = jar('their own plugin');
    await put(fs, `${DIR}/plugins/other-paper.jar`, theirs);
    expect(
      await code(
        ensureServer(
          serverDeps(fs, recipe),
          SERVERS,
          recipe,
          await paperOptions(PLUGIN, 'other-paper.jar'),
        ),
      ),
    ).toBe('server.foreign-file');
    expect(fs.files.get(`${DIR}/plugins/other-paper.jar`)).toEqual(theirs);
  });

  it("keeps the user's own statistics setting", async () => {
    const fs = new ServerMemoryFs();
    const recipe = paperRecipe();
    await ensureServer(serverDeps(fs, recipe), SERVERS, recipe, await paperOptions());
    const own = new TextEncoder().encode('enabled: true\n');
    fs.files.set(`${DIR}/plugins/bStats/config.yml`, own);
    await ensureServer(serverDeps(fs, recipe), SERVERS, recipe, await paperOptions());
    expect(fs.files.get(`${DIR}/plugins/bStats/config.yml`)).toEqual(own);
  });

  it("keeps a Fabric marker's text as it was", async () => {
    const fs = new ServerMemoryFs();
    const recipe = serverRecipe();
    await ensureServer(serverDeps(fs, recipe), SERVERS, recipe);
    const markerText = text(fs.files.get(`${SERVERS}/gem_hunt-9.1/.msm-server.json`) as Uint8Array);
    expect(markerText).not.toContain('"paper"');
    expect(markerText).not.toContain('"plugins"');
    const marker = parseServerMarker(markerText);
    expect(marker).not.toBeNull();
    expect(serverMarkerText(marker as NonNullable<typeof marker>)).toBe(markerText);
  });
});

describe('starting a Paper server', () => {
  it('needs the EULA and the cached jar with its checksum, then runs Paper from the cache', async () => {
    const fs = new ServerMemoryFs();
    const recipe = paperRecipe();
    await ensureServer(serverDeps(fs, recipe), SERVERS, recipe, await paperOptions());
    const wanted = await wantedBuild();

    // Not downloaded yet.
    expect(await planServerStart({ fs }, SERVERS, DIR, '/java', { cacheDir: CACHE })).toMatchObject(
      { ok: false, code: 'server.download-failed' },
    );
    // A changed jar in the cache is never started.
    await put(fs, paperJarPath(CACHE, wanted.sha256), jar('tampered'));
    expect(await planServerStart({ fs }, SERVERS, DIR, '/java', { cacheDir: CACHE })).toMatchObject(
      { ok: false, code: 'server.checksum-mismatch' },
    );
    fs.files.set(paperJarPath(CACHE, wanted.sha256), PAPER_JAR);
    expect(await planServerStart({ fs }, SERVERS, DIR, '/java', { cacheDir: CACHE })).toMatchObject(
      { ok: false, code: 'server.eula-needed' },
    );
    await acceptServerEula(fs, SERVERS, DIR, { accepted: true, at: AT });
    const plan = await planServerStart({ fs }, SERVERS, DIR, '/java', { cacheDir: CACHE });
    expect(plan).toMatchObject({ ok: true, port: 25565, levelName: 'world' });
    if (!plan.ok) throw new Error('unreachable');
    expect(plan.command).toEqual({
      program: '/java',
      args: [
        '-Xmx2048M',
        `-DbundlerRepoDir=${CACHE}/paper-server/${wanted.sha256}`,
        '-jar',
        `${CACHE}/paper-server/${wanted.sha256}/paper.jar`,
        '--nogui',
      ],
      cwd: DIR,
    });
    // Without the cache folder it cannot be planned.
    expect(await planServerStart({ fs }, SERVERS, DIR, '/java')).toMatchObject({ ok: false });
  });

  it('refuses odd start options', () => {
    expect(() =>
      paperStartCommand({ java: '/java', serverDir: DIR, jarPath: '', repoDir: '/r' }),
    ).toThrow(ServerError);
    expect(() =>
      paperStartCommand({
        java: '/java',
        serverDir: DIR,
        jarPath: '/j',
        repoDir: '/r',
        memoryMb: 1,
      }),
    ).toThrow(ServerError);
  });
});

describe("Paper's log lines", () => {
  const ESC = '\u001b';
  it('reads the states through colour codes and the launcher lines', () => {
    expect(serverLogState('Downloading mojang_26.3.jar')).toBe('downloading');
    expect(serverLogState('Applying patches')).toBe('downloading');
    expect(serverLogState('[12:05:23 INFO]: Done (14.822s)! For help, type "help"')).toBe(
      'running',
    );
    expect(
      serverLogState(`${ESC}[0m[12:05:23 INFO]: ${ESC}[32mDone (14.822s)! For help, type "help"`),
    ).toBe('running');
    expect(
      serverLogState(
        '[12:54:09 INFO]: You need to agree to the EULA in order to run the server. Go to eula.txt for more info.',
      ),
    ).toBe('eula-needed');
    expect(serverLogState('[13:01:02 WARN]: **** FAILED TO BIND TO PORT!')).toBe('port-taken');
    expect(serverLogState('[13:01:02 INFO]: <Ann> Done (1s)!')).toBeNull();
    expect(serverStateAfter('port-taken', '[13:01:03 INFO]: Stopping server')).toBe('port-taken');
  });
});

describe('the Plain instance joining a server', () => {
  it('takes a join address, so a game without mods joins a Paper server', () => {
    const recipe = recipeFor(
      { kind: 'plain', join: { host: '127.0.0.1', port: 25566 } },
      PLAIN_PROJECT,
      RELEASE,
    );
    expect(recipe).toMatchObject({
      purpose: 'plain',
      loader: { kind: 'none' },
      mods: [],
      world: null,
      join: { host: '127.0.0.1', port: 25566 },
    });
    expect(() =>
      recipeFor(
        {
          kind: 'plain',
          join: { host: '127.0.0.1', port: 25566 },
          world: { folder: 'w', source: '/w' },
        },
        PLAIN_PROJECT,
        RELEASE,
      ),
    ).toThrow();
    expect(recipeFor({ kind: 'plain' }, PLAIN_PROJECT, RELEASE).join).toBeNull();
  });
});
