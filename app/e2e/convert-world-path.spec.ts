/**
 * The Convert a world path (ADR 0146; brief B1149): a scratch Java world to Bedrock and back in
 * the built app, with a stand-in converter, so the run needs neither Java nor the network.
 *
 * Everything the tests read is made here: a scratch save ("Castle") in a Minecraft folder of the
 * test's own, in the target's layout; the Bedrock world the stand-in hands back, made by the
 * Bedrock reader's own test writer (`packages/interop/test/bedrock/`); and the stand-in itself, a
 * Node script the app runs with Electron's Node in place of `java -jar` (`MSM_E2E_CONVERTER`).
 * The script prints the converter's lines (the first line, figures, the compaction lines, the
 * last line), copies a prepared world into its `-o` folder, and logs its arguments; a control
 * file beside it says whether it finishes, fails or never ends. The jobs process, the backup,
 * the copy, the counts, the report and the `.mcworld` packing are the app's own.
 *
 * 1. A refusal: **Choose a world folder…** on a folder that is not a world.
 * 2. Castle to Bedrock with a converter that never ends: the panel **What will not come along**
 *    before **Convert**, the still-working sign, **Cancel**: no `.mcworld`, no scratch folder, the
 *    stand-in stopped.
 * 3. Castle to Bedrock again, to a `.mcworld`: the steps fill in, the compaction sentence, the
 *    report view; the `.mcworld` holds the world, and Castle is untouched.
 * 4. That `.mcworld` back to Java, into the Minecraft folder's saves: a new world with its report.
 */

import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { REPORT_FILE } from '@msm/interop';
import type { BuildingFacts, ConversionFacts } from '@msm/plugin-api';
import { builtInTargets, defaultTargetId, targetById } from '@msm/targets';
import {
  NbtCompound,
  NbtDouble,
  NbtFile,
  NbtInt,
  NbtIntArray,
  NbtList,
  NbtLong,
  NbtString,
  type NbtTag,
} from 'deepslate/nbt';
import { expect, type Locator, type Page, test } from 'playwright/test';
import { converterWorld } from '../../packages/interop/test/bedrock/fixtures';
import { type LaunchedApp, launchApp, newProjectInFolder } from './fixtures';

const OVERWORLD = 'minecraft:overworld';
const STONE = 'minecraft:stone';

let base: string | undefined;
let facts: BuildingFacts;
let conversion: ConversionFacts;
let dataVersion: number;
let mcVersion: string;
/**
 * The target whose Java worlds the converter writes itself (no game upgrade, no licence to
 * accept): a Bedrock world comes back to it in step 4. The default target may need the game's
 * upgrade after the converter (ADR 0149 D5 made 26.4 the default; B1216).
 */
let converterJavaId: string;
const launches: LaunchedApp[] = [];

test.beforeAll(async () => {
  const bundle = targetById(defaultTargetId);
  if (bundle?.target.loadBuildingFacts === undefined) throw new Error('No building facts.');
  if (bundle.target.loadConversionFacts === undefined) throw new Error('No conversion facts.');
  facts = await bundle.target.loadBuildingFacts();
  conversion = await bundle.target.loadConversionFacts();
  dataVersion = bundle.target.dataVersion;
  mcVersion = bundle.target.mcVersion;
  for (const entry of builtInTargets) {
    const own = await entry.target.loadConversionFacts?.();
    if (own?.formats.javaIsOwn === true) {
      converterJavaId = entry.target.id;
      break;
    }
  }
  if (converterJavaId === undefined) throw new Error('No target the converter writes itself.');
});

test.afterEach(async () => {
  for (const launched of launches.splice(0)) await launched.close();
  if (base !== undefined) rmSync(base, { recursive: true, force: true, maxRetries: 5 });
  base = undefined;
});

// ---------------------------------------------------------------------------------------------
// Worlds the tests make
// ---------------------------------------------------------------------------------------------

function levelDat(name: string): Uint8Array {
  const data = new NbtCompound()
    .set('LevelName', new NbtString(name))
    .set('DataVersion', new NbtInt(dataVersion))
    .set('LastPlayed', new NbtLong(BigInt(Date.UTC(2026, 10, 1))))
    .set('Version', new NbtCompound().set('Name', new NbtString(mcVersion)))
    .set(
      'spawn',
      new NbtCompound()
        .set('dimension', new NbtString(OVERWORLD))
        .set('pos', new NbtIntArray([0, 64, 0])),
    )
    .set(
      'Player',
      new NbtCompound()
        .set('Dimension', new NbtString(OVERWORLD))
        .set('Pos', new NbtList<NbtTag>([8.5, 64, 8.5].map((n) => new NbtDouble(n)))),
    );
  return new NbtFile('', new NbtCompound().set('Data', data), 'gzip', false, undefined).write();
}

/** A finished chunk as the target's game marks one: stone below y 64, air above. */
function chunk(cx: number, cz: number): Uint8Array {
  const sections = new NbtList<NbtTag>();
  for (let y = -4; y <= 19; y += 1) {
    sections.add(
      new NbtCompound()
        .set('Y', new NbtInt(y))
        .set(
          'block_states',
          new NbtCompound().set(
            'palette',
            new NbtList([
              new NbtCompound().set('Name', new NbtString(y < 4 ? STONE : 'minecraft:air')),
            ]),
          ),
        ),
    );
  }
  const root = new NbtCompound()
    .set('DataVersion', new NbtInt(dataVersion))
    .set('xPos', new NbtInt(cx))
    .set('yPos', new NbtInt(-4))
    .set('zPos', new NbtInt(cz))
    .set(facts.save.statusKey, new NbtString(facts.save.fullStatus))
    .set('sections', sections)
    .set('block_entities', new NbtList<NbtTag>([]));
  return new NbtFile('', root, 'none', false, undefined).write();
}

/** A region file holding the given chunks (zlib), keyed by world chunk coordinates. */
function region(chunks: [number, number, Uint8Array][]): Uint8Array {
  const parts: Uint8Array[] = [];
  const header = new Uint8Array(8192);
  let sector = 2;
  for (const [cx, cz, nbt] of chunks) {
    const data = deflateSync(nbt);
    const sectors = Math.ceil((data.length + 5) / 4096);
    const stored = new Uint8Array(sectors * 4096);
    new DataView(stored.buffer).setUint32(0, data.length + 1);
    stored[4] = 2;
    stored.set(data, 5);
    new DataView(header.buffer).setUint32(
      (((cz & 31) << 5) | (cx & 31)) * 4,
      (sector << 8) | sectors,
    );
    parts.push(stored);
    sector += sectors;
  }
  const out = new Uint8Array(sector * 4096);
  out.set(header);
  let offset = 8192;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

/** A Java world of the target's layout: chunks (0..2, 0..2) finished, stone below y 64. */
function javaWorld(dir: string, name: string): string {
  const folders = facts.save.folders.current[OVERWORLD];
  if (folders === undefined) throw new Error('The target has no Overworld layout.');
  const regionDir = join(dir, ...folders.region.split('/'));
  mkdirSync(regionDir, { recursive: true });
  writeFileSync(join(dir, 'level.dat'), levelDat(name));
  const chunks: [number, number, Uint8Array][] = [];
  for (let cx = 0; cx <= 2; cx += 1) {
    for (let cz = 0; cz <= 2; cz += 1) chunks.push([cx, cz, chunk(cx, cz)]);
  }
  writeFileSync(join(regionDir, 'r.0.0.mca'), region(chunks));
  return dir;
}

/** A Bedrock world as a converter leaves one, from the reader's own test writer. */
function bedrockWorld(dir: string): string {
  for (const [path, bytes] of converterWorld().files) {
    const file = join(dir, ...path.split('/'));
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, bytes);
  }
  return dir;
}

/** Every file under `dir`, as paths relative to it. */
function filesUnder(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(dir.length + 1))
    .sort();
}

/** Every file under `dir` with its bytes, to see that nothing changed. */
function snapshot(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const path of filesUnder(dir)) {
    out[path] = readFileSync(join(dir, path)).toString('base64');
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// The stand-in converter
// ---------------------------------------------------------------------------------------------

type Behaviour = 'done' | 'hang';

/**
 * The stand-in: prints the lines the converter prints (the words of the facts' console
 * patterns), copies the prepared world of the edition `-f` names into `-o`, logs its arguments
 * and its process id. Plain JavaScript, run by Electron's Node.
 */
const CONVERTER_SCRIPT = `
import { appendFileSync, cpSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const control = JSON.parse(readFileSync(join(here, 'control.json'), 'utf8'));
const args = process.argv.slice(2);
const arg = (flag) => args[args.indexOf(flag) + 1];
const toBedrock = arg('-f') === control.bedrockFormat;
appendFileSync(join(here, 'runs.log'), JSON.stringify({ pid: process.pid, args }) + '\\n');
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const say = (line) => process.stdout.write(line + '\\n');

say(toBedrock
  ? 'Converting from Java ' + control.java + ' to Bedrock ' + control.bedrock
  : 'Converting from Bedrock ' + control.bedrock + ' to Java ' + control.java);
say('12.50%');
if (control.behaviour === 'hang') {
  setInterval(() => {}, 1000);
} else {
  await sleep(300);
  say('40.00%');
  if (toBedrock) {
    say('62.00%');
    say('Compacting world, this may take a while...');
    await sleep(2500);
    say('Finished compacting world.');
  } else {
    await sleep(1500);
  }
  cpSync(toBedrock ? control.bedrockWorld : control.javaWorld, arg('-o'), { recursive: true });
  say('100.00%');
  say('Conversion complete! Took 0h 0m 3s 12ms');
  process.exitCode = 0;
}
`;

interface Base {
  minecraftDir: string;
  saves: string;
  castle: string;
  outDir: string;
  msmHome: string;
  converterDir: string;
}

function makeBase(): Base {
  base = mkdtempSync(join(tmpdir(), 'msm-e2e-convert-world-'));
  const minecraftDir = join(base, 'minecraft');
  const saves = join(minecraftDir, 'saves');
  const castle = javaWorld(join(saves, 'Castle'), 'Castle');
  const prepared = join(base, 'prepared');
  const converterDir = join(base, 'converter');
  mkdirSync(converterDir, { recursive: true });
  writeFileSync(join(converterDir, 'convert.mjs'), CONVERTER_SCRIPT);
  writeFileSync(
    join(converterDir, 'control.json'),
    JSON.stringify({
      behaviour: 'done',
      bedrockFormat: conversion.formats.bedrock.format,
      java: conversion.formats.java.name.replace(/^Java /, ''),
      bedrock: conversion.formats.bedrock.name.replace(/^Bedrock /, ''),
      bedrockWorld: bedrockWorld(join(prepared, 'bedrock')),
      javaWorld: javaWorld(join(prepared, 'java'), 'Out'),
    }),
  );
  return {
    minecraftDir,
    saves,
    castle,
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
    converterDir,
  };
}

function setBehaviour(made: Base, behaviour: Behaviour): void {
  const file = join(made.converterDir, 'control.json');
  const control = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
  writeFileSync(file, JSON.stringify({ ...control, behaviour }));
}

/** The stand-in's runs so far: its process id and arguments. */
function runsOf(made: Base): { pid: number; args: string[] }[] {
  const file = join(made.converterDir, 'runs.log');
  if (!existsSync(file)) return [];
  return readFileSync(file, 'utf8')
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => JSON.parse(line) as { pid: number; args: string[] });
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
  } catch {
    return false;
  }
  try {
    const stat = readFileSync(`/proc/${pid}/stat`, 'utf8');
    return stat.slice(stat.lastIndexOf(')') + 2, stat.lastIndexOf(')') + 3) !== 'Z';
  } catch {
    return process.platform !== 'linux';
  }
}

// ---------------------------------------------------------------------------------------------
// Driving the dialog
// ---------------------------------------------------------------------------------------------

async function launch(made: Base, pickFiles: readonly string[]): Promise<Page> {
  mkdirSync(made.msmHome, { recursive: true });
  writeFileSync(
    join(made.msmHome, 'settings.json'),
    JSON.stringify({ minecraftDir: made.minecraftDir }),
  );
  const projectDir = join(base as string, 'project');
  mkdirSync(projectDir, { recursive: true });
  mkdirSync(made.outDir, { recursive: true });
  const launched = await launchApp({
    pickFiles,
    converter: join(made.converterDir, 'convert.mjs'),
    reuse: { projectDir, outDir: made.outDir, msmHome: made.msmHome },
  });
  launches.push(launched);
  await newProjectInFolder(launched.window);
  await expect(launched.window.getByTestId('toolbar-home')).toBeVisible();
  return launched.window;
}

/** Opens Convert a world from Home's tile. */
async function openDialog(window: Page): Promise<Locator> {
  await window.getByTestId('toolbar-home').click();
  await window.getByTestId('home').getByTestId('home-tile-convert-world').click();
  const dialog = window.getByTestId('convert-world-dialog');
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Chooses an option of a select by a test on its value, and returns that value. */
async function chooseBy(select: Locator, test: (value: string) => boolean): Promise<string> {
  const values = await select
    .locator('option')
    .evaluateAll((options) =>
      options.map((option) => (option as unknown as { value: string }).value),
    );
  const value = values.find(test);
  if (value === undefined) throw new Error(`No option fits; there are ${values.join(', ')}`);
  await select.selectOption(value);
  return value;
}

/** Castle, to Bedrock, to a `.mcworld` file: the plan, up to **Convert**. */
async function planCastleToBedrock(dialog: Locator): Promise<void> {
  const from = dialog.getByTestId('convert-world-from');
  await expect(from.locator('option', { hasText: 'Castle' })).toHaveCount(1, { timeout: 30_000 });
  await from.selectOption({
    label: (await from.locator('option', { hasText: 'Castle' }).textContent()) ?? '',
  });
  const bedrock = dialog.getByTestId(
    `convert-world-to-format:${conversion.formats.bedrock.format}`,
  );
  await expect(bedrock).toBeVisible({ timeout: 60_000 });
  await bedrock.check();
  await expect(dialog.getByTestId('convert-world-survey')).toBeHidden({ timeout: 60_000 });
  await chooseBy(dialog.getByTestId('convert-world-where'), (value) => value === 'choose-mcworld');
  await expect(dialog.getByTestId('convert-world-where')).toHaveValue(/^chosen:/, {
    timeout: 30_000,
  });
  // What will not come along is said before the run, and Convert is under it.
  const panel = dialog.getByTestId('convert-world-panel');
  await expect(panel).toBeVisible();
  await expect(panel).toContainText('What will not come along');
  await expect(dialog.getByTestId('convert-world-start')).toBeEnabled({ timeout: 30_000 });
}

// ---------------------------------------------------------------------------------------------
// The test
// ---------------------------------------------------------------------------------------------

test('a Java world to Bedrock and back, a cancel that leaves nothing, and a refusal', async () => {
  test.setTimeout(300_000);
  const made = makeBase();
  const mcworldName = `Castle (${conversion.formats.bedrock.name}).mcworld`;
  const mcworld = join(made.outDir, mcworldName);
  const before = snapshot(made.castle);
  const window = await launch(made, [mcworld]);
  const scratch = join(made.msmHome, 'convert-scratch');

  // 1. A refusal: a folder that is not a world (the e2e folder picker gives the project's).
  let dialog = await openDialog(window);
  await expect(dialog.getByTestId('convert-world-converter')).toContainText('MIT licence');
  await dialog.getByTestId('convert-world-choose-folder').click();
  await expect(dialog.getByRole('alert')).toBeVisible({ timeout: 30_000 });
  await expect(dialog.getByTestId('convert-world-start')).toBeDisabled();

  // 2. A converter that never ends, stopped by Cancel: nothing is left behind.
  setBehaviour(made, 'hang');
  await planCastleToBedrock(dialog);
  await dialog.getByTestId('convert-world-start').click();
  const progress = dialog.getByTestId('convert-world-progress');
  await expect(progress).toBeVisible();
  await expect(dialog.getByTestId('convert-world-still-working')).toBeVisible();
  await expect.poll(() => runsOf(made).length, { timeout: 60_000 }).toBe(1);
  await expect(progress).toContainText('Converting', { timeout: 30_000 });
  // The close button is gone while a run goes on: only Cancel stops it.
  await expect(dialog.getByTestId('convert-world-close')).toHaveCount(0);
  await dialog.getByTestId('convert-world-cancel').click();
  const stopped = dialog.getByTestId('convert-world-report');
  await expect(stopped).toBeVisible({ timeout: 60_000 });
  await expect(stopped).toContainText('no half-made world was left behind');
  const hung = runsOf(made)[0] as { pid: number; args: string[] };
  await expect.poll(() => alive(hung.pid), { timeout: 30_000 }).toBe(false);
  expect(filesUnder(made.outDir)).toEqual([]);
  expect(filesUnder(scratch)).toEqual([]);
  // Every setting is passed, with the stand-in jar in place of the converter's.
  expect(hung.args).toContain('-c');
  expect(hung.args[hung.args.indexOf('-f') + 1]).toBe(conversion.formats.bedrock.format);
  expect(hung.args.find((arg) => arg.startsWith('-Xmx'))).toBeDefined();
  await dialog.getByTestId('convert-world-close').click();
  await expect(dialog).toBeHidden();

  // 3. Castle to Bedrock, to a .mcworld file.
  setBehaviour(made, 'done');
  dialog = await openDialog(window);
  await planCastleToBedrock(dialog);
  await dialog.getByTestId('convert-world-start').click();
  await expect(dialog.getByTestId('convert-world-still-working')).toBeVisible();
  await expect(
    dialog.getByText(/Packing the Bedrock world\. This can take several minutes/),
  ).toBeVisible({ timeout: 60_000 });
  const report = dialog.getByTestId('convert-world-report');
  await expect(report).toBeVisible({ timeout: 120_000 });
  await expect(report).toContainText(`Made Castle (${conversion.formats.bedrock.name})`);
  await expect(report).toContainText('Your world was backed up first.');
  await expect(report.getByTestId('convert-world-open-report')).toBeVisible();
  expect(filesUnder(made.outDir)).toEqual(
    [mcworldName, `Castle (${conversion.formats.bedrock.name}) - ${REPORT_FILE}`].sort(),
  );
  const zipped = readFileSync(mcworld);
  expect(zipped.subarray(0, 4)).toEqual(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
  expect(zipped.includes(Buffer.from('level.dat'))).toBe(true);
  expect(zipped.includes(Buffer.from('levelname.txt'))).toBe(true);
  expect(filesUnder(scratch)).toEqual([]);
  // The source world was only read, and a backup was made of it.
  expect(snapshot(made.castle)).toEqual(before);
  expect(filesUnder(join(made.msmHome, 'backups')).some((path) => path.endsWith('.zip'))).toBe(
    true,
  );
  await dialog.getByTestId('convert-world-close').click();
  await expect(dialog).toBeHidden();

  // 4. The .mcworld back to Java, into the Minecraft folder's saves.
  dialog = await openDialog(window);
  await dialog.getByTestId('convert-world-choose-mcworld').click();
  await expect(dialog.getByTestId('convert-world-to')).toBeVisible({ timeout: 60_000 });
  await expect(dialog.getByTestId('convert-world-survey')).toBeHidden({ timeout: 60_000 });
  // The Java version the converter writes itself, so no game run or licence is needed.
  await dialog.getByTestId(`convert-world-to-java:${converterJavaId}`).check();
  await expect(dialog.getByTestId('convert-world-survey')).toBeHidden({ timeout: 60_000 });
  await chooseBy(dialog.getByTestId('convert-world-where'), (value) => value.startsWith('saves:'));
  await expect(dialog.getByTestId('convert-world-start')).toBeEnabled({ timeout: 30_000 });
  await dialog.getByTestId('convert-world-start').click();
  const back = dialog.getByTestId('convert-world-report');
  await expect(back).toBeVisible({ timeout: 120_000 });
  await expect(back).toContainText('Made ');
  const made2 = readdirSync(made.saves).filter((name) => name !== 'Castle');
  expect(made2).toHaveLength(1);
  const result = join(made.saves, made2[0] as string);
  expect(existsSync(join(result, 'level.dat'))).toBe(true);
  expect(existsSync(join(result, REPORT_FILE))).toBe(true);
  expect(readFileSync(join(result, REPORT_FILE), 'utf8')).toContain('MSM');
  const backRun = runsOf(made).at(-1) as { pid: number; args: string[] };
  expect(backRun.args[backRun.args.indexOf('-f') + 1]).toBe(conversion.formats.java.format);
  // Only the chosen .mcworld's unpacked copy stays, read again by another run while the app
  // is open (main's `worldDirOf`); the next run's scratch folder clears it.
  expect(filesUnder(scratch).filter((path) => !path.startsWith('survey-'))).toEqual([]);
  expect(snapshot(made.castle)).toEqual(before);
});
