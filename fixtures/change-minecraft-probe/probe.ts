/**
 * The B1223 spike's probe (ADR 0150; `docs/PLAN-change-minecraft.md`): how the game takes a file at Minecraft's own
 * path, measured on one target. Answers in `docs/reference/spikes/b1223/README.md`.
 *
 * Run from the repository root with JDK 25 as `JAVA_HOME` (Node >= 22.18 strips types; only erasable TypeScript and
 * `node:` imports, plus the run-fabric-server helpers):
 *
 *   node fixtures/change-minecraft-probe/probe.ts --mc 26.3 [--steps server,client,world,mod-broken] [--update]
 *
 * 1. Builds, under `engine-mod/parity/build/change-probe/<mc>/`, the mod jar `msm_change_probe` from `mod/`, the broken
 *    mod jar from `mod-broken/`, the data packs `datapack/` and `datapack-broken/`, the resource pack `resourcepack/`
 *    and the world packs `world/v1`, `world/v2` and `world/broken`, adding MSM's own generated pictures (one colour
 *    each), structure templates (blocks of one kind), placeholder sound files and every `pack.mcmeta` (the formats and
 *    data version from `packages/targets`; no version is written here). Nothing of Minecraft's is read or copied.
 * 2. `server`: the parity jar (`./gradlew -p parity jar`) and `tools/run-fabric-server` run `OverrideProbeTest` on a
 *    GameTest server with the probe mod (`--no-runtime`).
 * 3. `client`: `./gradlew -p parity runClient` with `client-probe.init.gradle` (the client GameTest property and the
 *    probe mod) runs `OverrideProbeClientGameTest` under Xvfb with Mesa's EGL.
 * 4. `world`: a vanilla dedicated server, its console only: a new world with `world/v1` in `datapacks/` (a Map's
 *    route), then the same world with `world/v2` in its place (an open world, a pack added to an existing world), then
 *    a new world with `world/broken`.
 * 5. `mod-broken`: a plain Fabric server with the broken mod jar.
 *
 * The readings go to `<build>/measured.json`; the run passes when they equal this target's section of
 * `docs/reference/spikes/b1223/measured.json` (`--update` writes the section instead).
 */
import { spawn } from 'node:child_process';
import { copyFile, cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync, gzipSync } from 'node:zlib';
import { freePort, serverProperties } from '../../tools/run-fabric-server/index.ts';
import { DONE, serverJar, startServer } from '../../tools/run-fabric-server/vanilla-datapack.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const STEPS = ['server', 'client', 'world', 'mod-broken', 'paper'] as const;
type Step = (typeof STEPS)[number];

interface Facts {
  mc: string;
  resource: [number, number];
  data: [number, number];
  dataVersion: number;
  loader: string;
  fabricApi: string;
}

function log(message: string): void {
  process.stdout.write(`[change-probe] ${message}\n`);
}

// Facts --------------------------------------------------------------------------------------------------------------

/** The target's pack formats and data version (`packages/targets`), and its Fabric facts (`engine-mod/versions`). */
export async function readFacts(mc: string): Promise<Facts> {
  const target = await readFile(
    join(ROOT, 'packages/targets', `mc-${mc}`, 'src/target.ts'),
    'utf8',
  );
  const format = (name: string): [number, number] => {
    const match = new RegExp(`${name}: \\{ major: (\\d+), minor: (\\d+) \\}`).exec(target);
    if (match === null) throw new Error(`no ${name} pack format in mc-${mc}'s target.ts`);
    return [Number(match[1]), Number(match[2])];
  };
  const dataVersion = /dataVersion: (\d+)/.exec(target);
  if (dataVersion === null) throw new Error(`no dataVersion in mc-${mc}'s target.ts`);
  const properties = await readFile(join(ROOT, 'engine-mod/versions', `${mc}.properties`), 'utf8');
  const property = (name: string): string => {
    const match = new RegExp(`^${name}=(.+)$`, 'm').exec(properties);
    if (match === null) throw new Error(`no ${name} in engine-mod/versions/${mc}.properties`);
    return match[1].trim();
  };
  return {
    mc,
    resource: format('resource'),
    data: format('data'),
    dataVersion: Number(dataVersion[1]),
    loader: property('loader_version'),
    fabricApi: property('fabric_api_version'),
  };
}

// MSM's own generated files ------------------------------------------------------------------------------------------

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of bytes) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** An RGBA PNG; `colour(x, y)` gives `[r, g, b, a]`. */
export function png(
  width: number,
  height: number,
  colour: (x: number, y: number) => number[],
): Buffer {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = colour(x, y);
      const at = y * (width * 4 + 1) + 1 + x * 4;
      raw[at] = r;
      raw[at + 1] = g;
      raw[at + 2] = b;
      raw[at + 3] = a;
    }
  }
  const chunk = (type: string, data: Buffer): Buffer => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(data.length, 0);
    head.write(type, 4, 'ascii');
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
    return Buffer.concat([head, data, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const solid = (r: number, g: number, b: number) => (): number[] => [r, g, b, 255];

/** A structure template of `size` filled with one block, gzipped NBT as `place template` reads it. */
export function template(
  size: [number, number, number],
  block: string,
  dataVersion: number,
): Buffer {
  const parts: Buffer[] = [];
  const byte = (n: number) => parts.push(Buffer.from([n]));
  const int = (n: number) => {
    const b = Buffer.alloc(4);
    b.writeInt32BE(n, 0);
    parts.push(b);
  };
  const name = (text: string) => {
    const bytes = Buffer.from(text, 'utf8');
    const length = Buffer.alloc(2);
    length.writeUInt16BE(bytes.length, 0);
    parts.push(length, bytes);
  };
  const intList = (key: string, values: number[]) => {
    byte(9);
    name(key);
    byte(3);
    int(values.length);
    for (const value of values) int(value);
  };
  byte(10);
  name('');
  byte(3);
  name('DataVersion');
  int(dataVersion);
  intList('size', size);
  byte(9);
  name('palette');
  byte(10);
  int(1);
  // The palette's keys are `id` and `properties` from data version 5006 on (both targets; B547's Y12).
  byte(8);
  name('id');
  name(block);
  byte(0);
  byte(9);
  name('blocks');
  byte(10);
  int(size[0] * size[1] * size[2]);
  for (let x = 0; x < size[0]; x++) {
    for (let y = 0; y < size[1]; y++) {
      for (let z = 0; z < size[2]; z++) {
        intList('pos', [x, y, z]);
        byte(3);
        name('state');
        int(0);
        byte(0);
      }
    }
  }
  byte(9);
  name('entities');
  byte(0);
  int(0);
  byte(0);
  return gzipSync(Buffer.concat(parts));
}

/** MSM's placeholder for a sound file: the game only checks that it is there until it is played. */
const TONE = Buffer.from('OggS MSM change probe placeholder: never played\n', 'utf8');

const TOWN_CENTRES = [
  'plains_fountain_01',
  'plains_meeting_point_1',
  'plains_meeting_point_2',
  'plains_meeting_point_3',
];

async function put(file: string, bytes: Buffer | string): Promise<void> {
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, bytes);
}

function mcmeta(
  format: [number, number],
  description: string,
  filter?: [string, string][],
): string {
  const pack: Record<string, unknown> = {
    pack: { description, max_format: format, min_format: format, pack_format: format[0] },
  };
  if (filter !== undefined) {
    pack.filter = { block: filter.map(([namespace, path]) => ({ namespace, path })) };
  }
  return `${JSON.stringify(pack, null, 2)}\n`;
}

/** Filters as a path pattern that matches the file with or without its extension. */
const filtered = (path: string): string => `${path.replaceAll('.', '\\.')}(\\.json)?`;

/** Builds every pack and jar under `build`; returns the jars. */
export async function build(
  facts: Facts,
  out: string,
): Promise<{ mod: string; broken: string; filter: string }> {
  await rm(out, { recursive: true, force: true });
  const packs = join(out, 'packs');
  // The mod.
  const mod = join(out, 'mod');
  await cp(join(HERE, 'mod'), mod, { recursive: true });
  await put(
    join(mod, 'pack.mcmeta'),
    mcmeta(facts.data, 'MSM change probe (mod)', [
      ['minecraft', filtered('recipe/fishing_rod')],
      ['minecraft', filtered('advancement/recipes/tools/fishing_rod')],
      ['minecraft', filtered('advancement/nether/fast_travel')],
      ['minecraft', filtered('loot_table/blocks/sand')],
    ]),
  );
  const assets = join(mod, 'assets');
  await put(
    join(assets, 'msm_change_probe/textures/font/probe_mod.png'),
    png(8, 8, (x) => (x < 7 ? [255, 255, 255, 255] : [0, 0, 0, 0])),
  );
  await put(
    join(assets, 'msm_change_probe/textures/probe/probe_mod.png'),
    png(16, 16, solid(120, 40, 160)),
  );
  await put(
    join(assets, 'msm_change_probe/textures/probe/g2.png'),
    png(16, 16, solid(230, 120, 20)),
  );
  await put(
    join(assets, 'minecraft/textures/gui/sprites/widget/button_highlighted.png'),
    png(200, 20, solid(90, 90, 90)),
  );
  for (let i = 0; i < 6; i++) {
    await put(
      join(assets, `minecraft/textures/gui/title/background/panorama_${i}.png`),
      png(64, 64, solid(255, 0, 255)),
    );
  }
  await put(join(assets, 'msm_change_probe/sounds/probe/mod_tone.ogg'), TONE);
  for (const name of TOWN_CENTRES) {
    await put(
      join(mod, `data/minecraft/structure/village/plains/town_centers/${name}.nbt`),
      template([3, 2, 3], 'minecraft:lodestone', facts.dataVersion),
    );
  }
  // The data packs.
  const datapack = join(packs, 'datapack');
  await cp(join(HERE, 'datapack'), datapack, { recursive: true });
  await put(
    join(datapack, 'pack.mcmeta'),
    mcmeta(facts.data, 'MSM change probe (data pack)', [
      ['minecraft', filtered('recipe/flint_and_steel')],
      ['minecraft', filtered('advancement/recipes/tools/flint_and_steel')],
      ['minecraft', filtered('advancement/story/cure_zombie_villager')],
      ['minecraft', filtered('loot_table/blocks/dirt')],
      ['msm_change_probe', filtered('recipe/probe_hidden')],
    ]),
  );
  for (const name of TOWN_CENTRES) {
    await put(
      join(datapack, `data/minecraft/structure/village/plains/town_centers/${name}.nbt`),
      template([3, 3, 3], 'minecraft:crying_obsidian', facts.dataVersion),
    );
  }
  const broken = join(packs, 'datapack-broken');
  await cp(join(HERE, 'datapack-broken'), broken, { recursive: true });
  await put(join(broken, 'pack.mcmeta'), mcmeta(facts.data, 'MSM change probe (broken files)'));
  for (const [folder, description] of [
    ['datapack-broken-tag', 'MSM change probe (a broken tag)'],
    ['datapack-g7', 'MSM change probe (JSON with comments)'],
  ]) {
    await cp(join(HERE, folder), join(packs, folder), { recursive: true });
    await put(join(packs, folder, 'pack.mcmeta'), mcmeta(facts.data, description));
  }
  // A pack that only takes out one of Minecraft's recipes, its recipe advancement left in.
  // A pack that only takes out an advancement with a child.
  await put(
    join(packs, 'datapack-parent', 'pack.mcmeta'),
    mcmeta(facts.data, 'MSM change probe (an advancement with a child taken out)', [
      ['minecraft', filtered('advancement/story/mine_stone')],
    ]),
  );
  await put(
    join(packs, 'datapack-clock', 'pack.mcmeta'),
    mcmeta(facts.data, 'MSM change probe (a recipe taken out alone)', [
      ['minecraft', filtered('recipe/clock')],
    ]),
  );
  // The resource packs (their pack.mcmeta is written by the client test).
  const rp = join(packs, 'resourcepack');
  await cp(join(HERE, 'resourcepack'), rp, { recursive: true });
  const rpAssets = join(rp, 'assets');
  await put(
    join(rpAssets, 'msm_change_probe/textures/font/probe_pack.png'),
    png(16, 8, (x) =>
      (x >= 0 && x < 3) || (x >= 8 && x < 11) ? [255, 255, 255, 255] : [0, 0, 0, 0],
    ),
  );
  await put(
    join(rpAssets, 'msm_change_probe/textures/probe/probe_pack.png'),
    png(16, 16, solid(20, 160, 160)),
  );
  await put(
    join(rpAssets, 'msm_change_probe/textures/probe/g2.png'),
    png(32, 32, solid(20, 120, 230)),
  );
  for (const sprite of ['button', 'button_disabled']) {
    await put(
      join(rpAssets, `minecraft/textures/gui/sprites/widget/${sprite}.png`),
      png(200, 20, solid(60, 110, 60)),
    );
  }
  for (let i = 0; i < 6; i++) {
    await put(
      join(rpAssets, `minecraft/textures/gui/title/background/panorama_${i}.png`),
      png(64, 64, solid(0, 255, 0)),
    );
  }
  await put(join(rpAssets, 'msm_change_probe/sounds/probe/pack_tone.ogg'), TONE);
  await cp(join(HERE, 'resourcepack-g7'), join(packs, 'resourcepack-g7'), { recursive: true });
  // The world packs.
  for (const name of ['v1', 'v2', 'broken']) {
    const world = join(packs, 'world', name);
    await cp(join(HERE, 'world', name), world, { recursive: true });
    await put(join(world, 'pack.mcmeta'), mcmeta(facts.data, `MSM change probe (world ${name})`));
  }
  // The jars.
  const modJar = join(out, 'msm_change_probe.jar');
  const brokenDir = join(out, 'mod-broken');
  await cp(join(HERE, 'mod-broken'), brokenDir, { recursive: true });
  await put(join(brokenDir, 'pack.mcmeta'), mcmeta(facts.data, 'MSM change probe (broken mod)'));
  const brokenJar = join(out, 'msm_change_probe_broken.jar');
  // A mod whose pack.mcmeta takes out one of Minecraft's recipes alone, its recipe advancement left in.
  const filterDir = join(out, 'mod-filter');
  await put(
    join(filterDir, 'fabric.mod.json'),
    `${JSON.stringify({ ...JSON.parse(await readFile(join(HERE, 'mod-broken/fabric.mod.json'), 'utf8')), id: 'msm_change_probe_filter', name: 'MSM change probe (recipe filter)', description: "A pack.mcmeta that takes out one of Minecraft's recipes alone, for the B1223 spike (fixtures/change-minecraft-probe). No code." }, null, 2)}\n`,
  );
  await put(
    join(filterDir, 'pack.mcmeta'),
    mcmeta(facts.data, 'MSM change probe (recipe filter)', [
      ['minecraft', filtered('recipe/fishing_rod')],
    ]),
  );
  // Fabric gives a mod a pack only when it has data or assets: one empty tag of its own.
  await put(
    join(filterDir, 'data/msm_change_probe_filter/tags/block/empty.json'),
    '{\n  "values": []\n}\n',
  );
  const filterJar = join(out, 'msm_change_probe_filter.jar');
  await jar(mod, modJar);
  await jar(brokenDir, brokenJar);
  await jar(filterDir, filterJar);
  return { mod: modJar, broken: brokenJar, filter: filterJar };
}

async function jar(folder: string, file: string): Promise<void> {
  const tool = join(javaHome(), 'bin', 'jar');
  const code = await exec(
    tool,
    ['--create', '--no-manifest', '--file', file, '-C', folder, '.'],
    ROOT,
  );
  if (code !== 0) throw new Error(`jar exited with ${code} for ${folder}`);
}

function javaHome(): string {
  const home = process.env.JAVA_HOME;
  if (home === undefined || home === '') throw new Error('set JAVA_HOME to a JDK 25');
  return home;
}

function exec(
  command: string,
  args: string[],
  cwd: string,
  env: Record<string, string> = {},
  lines?: string[],
): Promise<number | null> {
  return new Promise((resolveExit, reject) => {
    log(`running ${command} ${args.join(' ')}`);
    const child = spawn(command, args, {
      cwd,
      env: { ...process.env, ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const take = (chunk: Buffer) => {
      const text = chunk.toString('utf8');
      process.stdout.write(text);
      if (lines !== undefined) lines.push(...text.split('\n'));
    };
    child.stdout.on('data', take);
    child.stderr.on('data', take);
    child.once('error', reject);
    child.once('close', (code) => resolveExit(code));
  });
}

// The steps ----------------------------------------------------------------------------------------------------------

/** Log lines that name the probe's packs or files and say something went wrong, without their time stamps. */
export function problems(lines: readonly string[]): string[] {
  const found = new Set<string>();
  for (const line of lines) {
    if (line.includes('[msm_change_probe]')) continue;
    if (!/WARN|ERROR|Exception|Couldn't|Failed|Unknown|Missing|Invalid|not found/i.test(line))
      continue;
    if (
      !/msm_change_probe|msm_probe|minecraft:(recipe|tags|loot|advancement|story|compass|flowers|gravel|gui|shaders)|dimension_type|optifine|gui\.fsh/i.test(
        line,
      )
    )
      continue;
    found.add(
      line
        .replace(/^\s*\| /, '')
        .replace(/^\[[^\]]*\] \[[^\]]*\]( \([^)]*\))?:? ?/, '')
        .replace(/^.*?(WARN|ERROR)\]:? ?/, '$1 ')
        .replace(/\/(tmp|home|root)\/\S+/g, '<path>')
        .slice(0, 300),
    );
  }
  return [...found].sort();
}

async function serverStep(facts: Facts, out: string, modJar: string): Promise<unknown> {
  const engine = join(ROOT, 'engine-mod');
  const gradle = await exec('./gradlew', ['-p', 'parity', 'jar', `-Pmc=${facts.mc}`, '-q'], engine);
  if (gradle !== 0) throw new Error('the parity jar did not build');
  const libs = join(engine, 'parity/build/libs');
  const parityJar = (await readdir(libs)).find((name) => name.endsWith(`+mc${facts.mc}.jar`));
  if (parityJar === undefined) throw new Error(`no parity jar for ${facts.mc} in ${libs}`);
  const readings = join(out, 'server.json');
  const lines: string[] = [];
  const code = await exec(
    'node',
    [
      'tools/run-fabric-server/index.ts',
      '--jar',
      modJar,
      '--no-runtime',
      '--gametest',
      join(libs, parityJar),
      '--gametest-filter',
      'msm_parity_tests:override_probe_test_*',
      '--minecraft',
      facts.mc,
      '--loader',
      facts.loader,
      '--fabric-api',
      facts.fabricApi,
      '--work',
      join(out, 'server-run'),
      '--report',
      join(out, 'server-report.xml'),
    ],
    ROOT,
    { MSM_CHANGE_PROBE_PACKS: join(out, 'packs'), MSM_CHANGE_PROBE_OUT: readings },
    lines,
  );
  log(
    `the GameTest server's check ended with ${code} (its log rules fail on the broken pack's lines by design)`,
  );
  return { readings: JSON.parse(await readFile(readings, 'utf8')), log: problems(lines) };
}

async function clientStep(facts: Facts, out: string, modJar: string): Promise<unknown> {
  const engine = join(ROOT, 'engine-mod');
  const readings = join(out, 'client.json');
  const lines: string[] = [];
  const code = await exec(
    'xvfb-run',
    [
      '-a',
      '-s',
      '-screen 0 1280x720x24',
      './gradlew',
      '-p',
      'parity',
      'runClient',
      `-Pmc=${facts.mc}`,
      '--init-script',
      join(HERE, 'client-probe.init.gradle'),
    ],
    engine,
    {
      MSM_CHANGE_PROBE_PACKS: join(out, 'packs'),
      MSM_CHANGE_PROBE_OUT: readings,
      MSM_CHANGE_PROBE_MOD: modJar,
      SDL_VIDEO_FORCE_EGL: '1',
      LIBGL_ALWAYS_SOFTWARE: '1',
    },
    lines,
  );
  if (code !== 0) throw new Error(`the client probe ended with ${code}`);
  return { readings: JSON.parse(await readFile(readings, 'utf8')), log: problems(lines) };
}

/** One vanilla server start on `runDir`: the commands in order, each with the first answer, polled while unloaded. */
async function vanillaRun(
  facts: Facts,
  runDir: string,
  commands: string[],
  seconds = 300,
  serverJarPath?: string,
): Promise<{ started: boolean; answers: Record<string, string>; lines: string[] }> {
  const options = {
    java: join(javaHome(), 'bin', 'java'),
    memory: '2G',
    minecraft: facts.mc,
    cacheDir: join(homedir(), '.cache', 'msm-fabric-server'),
  };
  const jarPath = serverJarPath ?? (await serverJar(options));
  await copyFile(jarPath, join(runDir, 'server.jar'));
  await writeFile(join(runDir, 'eula.txt'), 'eula=true\n');
  await writeFile(join(runDir, 'server.properties'), serverProperties(await freePort()));
  const server = startServer(options, runDir, false);
  const answers: Record<string, string> = {};
  const done = await Promise.race([
    server.waitFor(DONE, 0, seconds),
    server.exited.then(() => undefined),
  ]);
  if (done !== undefined) {
    for (const command of commands) {
      const deadline = Date.now() + 60_000;
      for (;;) {
        const from = server.lines.length;
        server.send(command);
        const line = await server.waitFor(
          /System chat: |Unknown or incomplete|Incorrect argument/,
          from,
          15,
        );
        const answer =
          line === undefined
            ? 'no answer'
            : line
                .replace(/^.*System chat: /, '')
                .replace(new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g'), '');
        const waiting = command.startsWith('execute if loaded') && answer === 'Test failed';
        if ((waiting || /not loaded/i.test(answer)) && Date.now() < deadline) {
          await new Promise((wake) => setTimeout(wake, 1000));
          continue;
        }
        answers[command] = answer;
        break;
      }
    }
    server.send('stop');
  }
  await server.exited;
  return { started: done !== undefined, answers, lines: server.lines };
}

/** A Map's route and an open world: the world packs on a vanilla server's console. */
async function worldStep(facts: Facts, out: string): Promise<unknown> {
  const packs = join(out, 'packs', 'world');
  const runDir = join(out, 'world-run');
  await rm(runDir, { recursive: true, force: true });
  await mkdir(join(runDir, 'world', 'datapacks'), { recursive: true });
  await cp(join(packs, 'v1'), join(runDir, 'world/datapacks/msm_probe_world_v1'), {
    recursive: true,
  });
  const checks = (x: number) => [
    `forceload add ${x} 0`,
    // A chunk forceloaded just now may still be generating: wait until it is whole.
    `execute if loaded ${x} 20 0`,
    `execute if block ${x} 20 0 minecraft:sandstone`,
    `execute if block ${x} 20 0 minecraft:red_sandstone`,
    `execute if block ${x} 50 0 minecraft:air`,
    `execute if block ${x} 36 0 minecraft:water`,
  ];
  const first = await vanillaRun(facts, runDir, [
    'datapack list enabled',
    ...checks(0),
    'setblock 0 300 0 minecraft:stone',
    'setblock 0 250 0 minecraft:stone',
  ]);
  // The same world with v2 in v1's place: a pack the world has never seen, and the changed files in an open world.
  await rm(join(runDir, 'world/datapacks/msm_probe_world_v1'), { recursive: true, force: true });
  await cp(join(packs, 'v2'), join(runDir, 'world/datapacks/msm_probe_world_v2'), {
    recursive: true,
  });
  const second = await vanillaRun(facts, runDir, [
    'datapack list enabled',
    'datapack list available',
    ...checks(0),
    ...checks(4096),
    'setblock 0 300 0 minecraft:stone',
  ]);
  // A broken dimension type in a new world.
  const brokenDir = join(out, 'world-broken-run');
  await rm(brokenDir, { recursive: true, force: true });
  await mkdir(join(brokenDir, 'world', 'datapacks'), { recursive: true });
  await cp(join(packs, 'broken'), join(brokenDir, 'world/datapacks/msm_probe_world_broken'), {
    recursive: true,
  });
  const broken = await vanillaRun(facts, brokenDir, ['datapack list enabled'], 180);
  const outcome = (run: {
    started: boolean;
    answers: Record<string, string>;
    lines: string[];
  }) => ({
    started: run.started,
    answers: run.answers,
    log: problems(run.lines).concat(
      run.lines
        .filter((line) =>
          /safe ?mode|Failed to load datapacks|Errors in registry|Registry loading errors/i.test(
            line,
          ),
        )
        .map((line) => line.replace(/^.*?\]: /, '').slice(0, 300)),
    ),
  });
  return { newWorld: outcome(first), openWorld: outcome(second), brokenNewWorld: outcome(broken) };
}

/** A mod jar alone on a plain Fabric server: does it start? */
async function modBrokenStep(
  facts: Facts,
  out: string,
  brokenJar: string,
  name: string,
): Promise<unknown> {
  const lines: string[] = [];
  const code = await exec(
    'node',
    [
      'tools/run-fabric-server/index.ts',
      '--jar',
      brokenJar,
      '--no-runtime',
      '--minecraft',
      facts.mc,
      '--loader',
      facts.loader,
      '--fabric-api',
      facts.fabricApi,
      '--work',
      join(out, `${name}-run`),
      '--timeout',
      '300',
    ],
    ROOT,
    {},
    lines,
  );
  return {
    started: lines.some((line) => DONE.test(line)),
    checkExit: code,
    log: problems(lines).concat(
      lines
        .filter((line) =>
          /safe ?mode|Failed to load datapacks|Errors in registry|Registry loading errors|Unbound values|crashed/i.test(
            line,
          ),
        )
        .map((line) =>
          line
            .replace(/^\s*\| /, '')
            .replace(/^.*?\]: /, '')
            .replace(/\/(tmp|home|root)\/\S+/g, '<path>')
            .slice(0, 300),
        ),
    ),
  };
}

/**
 * The checks of the Paper step: the world data in the probe's pack (a new world's land and height), tags merged and
 * replaced, and a block's drops with its loot table taken out by the pack's filter, all read on the console.
 */
const PAPER_CHECKS = [
  'datapack list enabled',
  'forceload add 0 0',
  'execute if block 0 20 0 minecraft:sandstone',
  'setblock 0 300 0 minecraft:stone',
  'setblock 0 100 0 minecraft:emerald_block',
  'execute if block 0 100 0 #minecraft:dirt',
  'setblock 1 100 0 minecraft:coarse_dirt',
  'execute if block 1 100 0 #minecraft:dirt',
  'setblock 2 100 0 minecraft:white_wool',
  'execute if block 2 100 0 #minecraft:wool',
  'setblock 3 100 0 minecraft:coal_block',
  'execute if block 3 100 0 #minecraft:wool',
  'setblock 0 99 0 minecraft:dirt',
  'loot spawn 0 102 0 mine 0 99 0',
  'setblock 1 99 0 minecraft:gravel',
  'loot spawn 1 102 0 mine 1 99 0',
];

/**
 * S14 on Paper: the probe's data pack (with `world/v1`'s land) as the data half of a Paper plugin, and the same pack in
 * a world's `datapacks/` on plain Paper, each on a new world. `--paper-jar` is Paper's jar of the target's build (its
 * SHA-256 is the target's Paper fact); `--paper-plugin` an MSM-exported Paper plugin whose `msm_pack/` is replaced by
 * the probe's pack (the MSM runtime's classes and its `msm/paper/index.json` are kept).
 */
async function paperStep(
  facts: Facts,
  out: string,
  paperJar: string,
  plugin: string,
): Promise<unknown> {
  const pack = join(out, 'paper-pack');
  await rm(pack, { recursive: true, force: true });
  await cp(join(out, 'packs', 'datapack'), pack, { recursive: true });
  await cp(join(out, 'packs', 'world', 'v1', 'data'), join(pack, 'data'), { recursive: true });
  // The plugin: the exported jar with the probe's pack as its data half.
  const unpacked = join(out, 'paper-plugin');
  await rm(unpacked, { recursive: true, force: true });
  await mkdir(unpacked, { recursive: true });
  const tool = join(javaHome(), 'bin', 'jar');
  if ((await exec(tool, ['--extract', '--file', resolve(plugin)], unpacked)) !== 0) {
    throw new Error(`could not unpack ${plugin}`);
  }
  await rm(join(unpacked, 'msm_pack'), { recursive: true, force: true });
  await cp(pack, join(unpacked, 'msm_pack'), { recursive: true });
  const pluginJar = join(out, 'msm_change_probe-paper.jar');
  await jar(unpacked, pluginJar);
  const run = async (name: string, place: (runDir: string) => Promise<void>) => {
    const runDir = join(out, name);
    await rm(runDir, { recursive: true, force: true });
    await mkdir(runDir, { recursive: true });
    await place(runDir);
    const result = await vanillaRun(facts, runDir, PAPER_CHECKS, 600, resolve(paperJar));
    return {
      started: result.started,
      answers: result.answers,
      log: problems(result.lines),
    };
  };
  const asPlugin = await run('paper-plugin-run', async (runDir) => {
    await mkdir(join(runDir, 'plugins'), { recursive: true });
    await copyFile(pluginJar, join(runDir, 'plugins', 'msm_change_probe-paper.jar'));
  });
  const asWorldPack = await run('paper-world-run', async (runDir) => {
    await cp(pack, join(runDir, 'world', 'datapacks', 'msm_change_probe_datapack'), {
      recursive: true,
    });
  });
  return { plugin: asPlugin, worldPack: asWorldPack };
}

// Main ---------------------------------------------------------------------------------------------------------------

async function main(): Promise<number> {
  const argv = process.argv.slice(2);
  const mcAt = argv.indexOf('--mc');
  if (mcAt < 0 || argv[mcAt + 1] === undefined) {
    process.stdout.write(
      'Usage: node fixtures/change-minecraft-probe/probe.ts --mc <version> [--steps a,b] [--update]\n',
    );
    return 2;
  }
  const mc = argv[mcAt + 1];
  const stepsAt = argv.indexOf('--steps');
  const steps = (stepsAt >= 0 ? argv[stepsAt + 1].split(',') : [...STEPS]) as Step[];
  const update = argv.includes('--update');
  const facts = await readFacts(mc);
  const out = join(ROOT, 'engine-mod/parity/build/change-probe', mc);
  const jars = await build(facts, out);
  const measured: Record<string, unknown> = {};
  if (steps.includes('server')) measured.server = await serverStep(facts, out, jars.mod);
  if (steps.includes('client')) measured.client = await clientStep(facts, out, jars.mod);
  if (steps.includes('world')) measured.world = await worldStep(facts, out);
  if (steps.includes('paper')) {
    const paperAt = argv.indexOf('--paper-jar');
    const pluginAt = argv.indexOf('--paper-plugin');
    if (paperAt < 0 || pluginAt < 0) {
      log(
        'paper: skipped (it needs --paper-jar and --paper-plugin, and runs on a target with Paper facts only)',
      );
    } else {
      measured.paper = await paperStep(facts, out, argv[paperAt + 1], argv[pluginAt + 1]);
    }
  }
  if (steps.includes('mod-broken')) {
    measured.modBroken = await modBrokenStep(facts, out, jars.broken, 'mod-broken');
    measured.modFilter = await modBrokenStep(facts, out, jars.filter, 'mod-filter');
  }
  await writeFile(join(out, 'measured.json'), `${JSON.stringify(measured, null, 2)}\n`);
  const answersFile = join(ROOT, 'docs/reference/spikes/b1223/measured.json');
  let all: Record<string, Record<string, unknown>> = {};
  try {
    all = JSON.parse(await readFile(answersFile, 'utf8')) as Record<
      string,
      Record<string, unknown>
    >;
  } catch {
    all = {};
  }
  const key = `mc-${mc}`;
  if (update) {
    all[key] = { ...(all[key] ?? {}), ...measured };
    const sorted = Object.fromEntries(Object.entries(all).sort(([a], [b]) => a.localeCompare(b)));
    await writeFile(answersFile, `${JSON.stringify(sorted, null, 2)}\n`);
    log(`wrote ${steps.join(', ')} of ${key} to ${answersFile}`);
    return 0;
  }
  let failed = 0;
  for (const step of Object.keys(measured)) {
    const want = JSON.stringify(all[key]?.[step]);
    const got = JSON.stringify(measured[step]);
    if (want === got) {
      log(`${step}: as measured before`);
    } else {
      failed++;
      log(`${step}: differs from ${key} in ${answersFile} (see ${join(out, 'measured.json')})`);
    }
  }
  return failed === 0 ? 0 : 1;
}

const invoked = process.argv[1];
if (invoked !== undefined && resolve(invoked) === fileURLToPath(import.meta.url)) {
  main().then(
    (code) => {
      process.exitCode = code;
    },
    (error: unknown) => {
      process.stderr.write(
        `${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`,
      );
      process.exitCode = 1;
    },
  );
}
