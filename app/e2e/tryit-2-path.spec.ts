/**
 * The Try it follow-ups path (ADR 0147; plan `docs/PLAN-try-it-follow-ups.md`, brief B1177),
 * under SwiftShader WebGL. B1160 made this file; B1177 fills it.
 *
 * Everything the test reads is made here: a copy of `fixtures/sample-mod` with the sample mob's
 * Glow Golem (2 health, standing still), a lamp block of its own, a smelting recipe, a portal
 * with its frame, key and flat dimension; and a scratch save ("Nether Test") in a Minecraft folder
 * of the test's own, in the target's layout (never a Mojang file): a single player whose file says
 * they last stood in the Nether on dirt over netherrack, with a poppy and a bottom slab ahead and
 * a furnace beside them holding raw iron and coal. The e2e app has no Minecraft jar, so every
 * Minecraft block here comes from the save, and the furnace smelts by the project's own recipe.
 *
 * 1. **From my world**: the save's **Dimension** defaults to the Nether, where its player last
 *    stood; **Where I last stood** loads the area with the furnace's items.
 * 2. Walking through the poppy and onto the slab, read from the position (real shapes, D2).
 * 3. The furnace has smelted the raw iron by the project's recipe; its working screen (no
 *    Mock-up label) shows the Ruby (D3).
 * 4. The lamp placed in front: "Light here" counts its block light; the **Light and night**
 *    switch turns the drawing off and on; broken, its light goes (D7).
 * 5. **Sounds**: without the Minecraft folder they stay captions, and the panel says so (D8).
 * 6. The Glow Golem hatched and hit twice with the hand: hurt, then dead, its drops listed, and
 *    gone 20 ticks after (D4, A6).
 * 7. The portal's frame built with the chat box, lit with its key, stood in (the wait shown) and
 *    travelled through to its flat dimension; **Back** returns to the Nether (D9, A8).
 * 8. The Ruby Purse in the off hand (F) and the Ruby Crown put on with the use key: their events'
 *    lines (D6, A11).
 * 9. The Maple Sapling grown into a tree with **Grow** (D12).
 *
 * Three findings are worked around here and named where they are: the Nether area reads sky light
 * 15 (the light engine hears a Sky choice, not the ground's dimension); the picker lists a
 * portal's igniter only when it runs while held; the hotbar covers **Wear** at this window size.
 */

import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import type { BuildingFacts } from '@msm/plugin-api';
import { defaultTargetId, targetById } from '@msm/targets';
import {
  NbtByte,
  NbtCompound,
  NbtDouble,
  NbtFile,
  NbtFloat,
  NbtInt,
  NbtIntArray,
  NbtList,
  NbtLong,
  NbtLongArray,
  NbtString,
  type NbtTag,
} from 'deepslate/nbt';
import { expect, type Locator, type Page, test } from 'playwright/test';
import { appDir, type LaunchedApp, launchApp, toolbarMenu } from './fixtures';
import { WEBGL_ARGS } from './search-helpers';

const MOD = 'msm_sample_mod';
const MOB = 'msm_sample_mob';
const NETHER = 'minecraft:the_nether';
const OVERWORLD = 'minecraft:overworld';
const WORLD = 'Nether Test';
const LAMP = `${MOD}:glow_lamp`;
const SAPLING = `${MOD}:maple_sapling`;
const EGG = `${MOB}:glow_golem_spawn_egg`;
const PURSE = `${MOD}:ruby_purse`;
const CROWN = `${MOD}:ruby_crown`;
const KEY = `${MOD}:sky_key`;
const FRAME = `${MOD}:sky_stone`;
const PORTAL = `${MOD}:sky_portal`;
/** Where the save's player last stood: the area is centred here, the feet 8 above its floor. */
const STOOD = { x: 24.5, y: 65, z: 24.5 } as const;
/** The area's corner in the save: the centre less 24 across, the feet less 9 down. */
const ORIGIN = { x: 0, y: 56, z: 0 } as const;
/** The player's UUID as the save's four ints, and as its file's name. */
const UUID_INTS = [0x12345678, 0x9abcdef0, 0x0fedcba9, 0x87654321] as const;
const UUID = '12345678-9abc-def0-0fed-cba987654321';

let base: string | undefined;
let facts: BuildingFacts;
let dataVersion: number;
const launches: LaunchedApp[] = [];

test.beforeAll(async () => {
  const bundle = targetById(defaultTargetId);
  if (bundle?.target.loadBuildingFacts === undefined) throw new Error('No building facts.');
  facts = await bundle.target.loadBuildingFacts();
  dataVersion = bundle.target.dataVersion;
});

test.afterEach(async () => {
  for (const launched of launches.splice(0)) await launched.close();
  if (base !== undefined) rmSync(base, { recursive: true, force: true, maxRetries: 5 });
  base = undefined;
});

// ---------------------------------------------------------------------------------------------
// The project
// ---------------------------------------------------------------------------------------------

const META = { createdAt: '2026-12-09T00:00:00.000Z' };

function writeElement(
  projectDir: string,
  namespace: string,
  folder: string,
  path: string,
  element: object,
): void {
  const file = join(projectDir, 'content', namespace, folder, `${path}.json`);
  mkdirSync(join(file, '..'), { recursive: true });
  writeFileSync(file, `${JSON.stringify(element, null, 2)}\n`);
}

/**
 * The sample mod with the sample mob's Glow Golem, a lamp block, a smelting recipe for raw iron,
 * and the Sky Portal (a frame of Sky Stone, lit with the Sky Key, to a flat dimension of its own).
 */
function makeProject(projectDir: string): void {
  const fixtures = join(appDir, '..', 'fixtures');
  cpSync(join(fixtures, 'sample-mod'), projectDir, { recursive: true });
  // The sample mob's content but its mod file (the sample mod's names the mod).
  cpSync(join(fixtures, 'sample-mob', 'content', MOB), join(projectDir, 'content', MOB), {
    recursive: true,
    filter: (source) => !source.includes(`${MOB}/mod`),
  });
  cpSync(join(fixtures, 'sample-mob', 'assets', MOB), join(projectDir, 'assets', MOB), {
    recursive: true,
  });
  const manifestPath = join(projectDir, 'msm.project.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
    namespaces: string[];
    plugins: string[];
  };
  manifest.namespaces = [...new Set([...manifest.namespaces, MOB])].sort();
  manifest.plugins = [...new Set([...manifest.plugins, 'msm.entities', 'msm.models-anim'])].sort();
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

  // The golem: 2 health, no healing, standing where it hatched (it only looks at you).
  const golemPath = join(projectDir, 'content', MOB, 'entity', 'glow_golem.json');
  const golem = JSON.parse(readFileSync(golemPath, 'utf8')) as {
    data: { components: Record<string, unknown> };
  };
  const components = golem.data.components;
  components['msm:health'] = { max: 2 };
  delete components['msm:on_tick'];
  components['msm:ai_goals'] = { goals: [{ distance: 8, type: 'look_at_player' }] };
  writeFileSync(golemPath, `${JSON.stringify(golem, null, 2)}\n`);

  writeElement(projectDir, MOD, 'block', 'glow_lamp', {
    data: {
      components: { 'msm:light_emitter': { level: 15 } },
      display_name: 'Glow Lamp',
      format: 1,
      item: { creative_tab: 'minecraft:building_blocks' },
      loot: 'self',
      model: 'minecraft:block/glowstone',
      sound_type: 'glass',
    },
    formatVersion: 1,
    id: LAMP,
    kind: 'msm:block',
    meta: META,
  });
  writeElement(projectDir, MOD, 'recipe', 'ruby_from_raw_iron', {
    data: {
      category: 'misc',
      cookingtime: 20,
      experience: 0.1,
      ingredient: 'minecraft:raw_iron',
      result: { id: `${MOD}:ruby` },
      type: 'minecraft:smelting',
    },
    formatVersion: 1,
    id: `${MOD}:ruby_from_raw_iron`,
    kind: 'minecraft:recipe',
    meta: META,
  });
  writeElement(projectDir, MOD, 'block', 'sky_stone', {
    data: {
      display_name: 'Sky Stone',
      format: 1,
      item: { creative_tab: 'minecraft:building_blocks' },
      loot: 'self',
      model: 'minecraft:block/end_stone',
      sound_type: 'stone',
    },
    formatVersion: 1,
    id: FRAME,
    kind: 'msm:block',
    meta: META,
  });
  writeElement(projectDir, MOD, 'block', 'sky_portal', {
    data: {
      destination: `${MOD}:sky_realm`,
      display_name: 'Sky Portal',
      format: 1,
      frame: FRAME,
      igniter: KEY,
      textures: { portal: `${MOD}:block/maple_leaves` },
      travel: { delay_ticks: 20, scale: 1 },
      type: 'portal',
    },
    formatVersion: 1,
    id: PORTAL,
    kind: 'msm:block',
    meta: META,
  });
  // The picker lists a project item only when it runs while held or worn (`hotbar.ts`
  // `heldWornThings`), not when it is a portal's igniter: the key hums while held so it can be
  // picked (a finding for the close; the line belongs in `hotbar.ts` `projectThings`).
  writeElement(projectDir, MOD, 'item', 'sky_key', {
    data: {
      components: {
        'msm:while_held': { event: `${MOD}:sky_key_hum`, interval_ticks: 200 },
      },
      creative_tab: 'minecraft:tools_and_utilities',
      events: {
        [`${MOD}:sky_key_hum`]: {
          actions: [{ sound: 'minecraft:block.portal.ambient', type: 'play_sound' }],
        },
      },
      display_name: 'Sky Key',
      format: 1,
      model: 'minecraft:item/tripwire_hook',
    },
    formatVersion: 1,
    id: KEY,
    kind: 'msm:item',
    meta: META,
  });
  writeElement(projectDir, MOD, 'dimension', 'sky_realm', {
    data: {
      generator: {
        settings: {
          biome: 'minecraft:plains',
          features: false,
          lakes: false,
          layers: [
            { block: 'minecraft:bedrock', height: 1 },
            { block: 'minecraft:dirt', height: 3 },
            { block: 'minecraft:grass_block', height: 1 },
          ],
          structure_overrides: [],
        },
        type: 'minecraft:flat',
      },
      type: OVERWORLD,
    },
    formatVersion: 1,
    id: `${MOD}:sky_realm`,
    kind: 'minecraft:dimension',
    meta: META,
  });
}

// ---------------------------------------------------------------------------------------------
// The save
// ---------------------------------------------------------------------------------------------

/** A block of the save, with every property its state has. */
interface SaveBlock {
  readonly name: string;
  readonly properties?: Readonly<Record<string, string>>;
}

const NETHERRACK: SaveBlock = { name: 'minecraft:netherrack' };
const DIRT: SaveBlock = { name: 'minecraft:dirt' };
const AIR: SaveBlock = { name: 'minecraft:air' };
const POPPY: SaveBlock = { name: 'minecraft:poppy' };
const SLAB: SaveBlock = {
  name: 'minecraft:stone_slab',
  properties: { type: 'bottom', waterlogged: 'false' },
};
const FURNACE: SaveBlock = {
  name: 'minecraft:furnace',
  properties: { facing: 'west', lit: 'false' },
};
/** Ahead of the player (south, +Z): the poppy, then the slab. */
const POPPY_AT = { x: 24, y: 65, z: 26 } as const;
const SLAB_AT = { x: 24, y: 65, z: 28 } as const;
/** On the player's left (east, +X), two blocks away. */
const FURNACE_AT = { x: 26, y: 65, z: 24 } as const;

/** The save's block at a world position. */
function blockAt(x: number, y: number, z: number): SaveBlock {
  const at = (p: { x: number; y: number; z: number }): boolean =>
    p.x === x && p.y === y && p.z === z;
  if (at(POPPY_AT)) return POPPY;
  if (at(SLAB_AT)) return SLAB;
  if (at(FURNACE_AT)) return FURNACE;
  if (y === 64) return DIRT;
  if (y < 64) return NETHERRACK;
  return AIR;
}

function stateKey(block: SaveBlock): string {
  return `${block.name}${JSON.stringify(block.properties ?? {})}`;
}

/** A 16-cubed section's `block_states`: a palette and the indices packed as the game packs them. */
function blockStates(cx: number, sy: number, cz: number): NbtCompound {
  const palette: SaveBlock[] = [];
  const keys = new Map<string, number>();
  const indices: number[] = [];
  for (let y = 0; y < 16; y += 1) {
    for (let z = 0; z < 16; z += 1) {
      for (let x = 0; x < 16; x += 1) {
        const block = blockAt(cx * 16 + x, sy * 16 + y, cz * 16 + z);
        const key = stateKey(block);
        let index = keys.get(key);
        if (index === undefined) {
          index = palette.length;
          keys.set(key, index);
          palette.push(block);
        }
        indices.push(index);
      }
    }
  }
  const states = new NbtCompound().set(
    'palette',
    new NbtList<NbtTag>(
      palette.map((block) => {
        const entry = new NbtCompound().set('Name', new NbtString(block.name));
        if (block.properties !== undefined) {
          const properties = new NbtCompound();
          for (const [key, value] of Object.entries(block.properties)) {
            properties.set(key, new NbtString(value));
          }
          entry.set('Properties', properties);
        }
        return entry;
      }),
    ),
  );
  if (palette.length > 1) {
    const bits = Math.max(4, Math.ceil(Math.log2(palette.length)));
    const perLong = Math.floor(64 / bits);
    const longs = new Array<bigint>(Math.ceil(4096 / perLong)).fill(0n);
    indices.forEach((index, i) => {
      const long = Math.floor(i / perLong);
      const shift = BigInt((i % perLong) * bits);
      longs[long] = (longs[long] as bigint) | (BigInt(index) << shift);
    });
    states.set('data', new NbtLongArray(longs.map((value) => BigInt.asIntN(64, value))));
  }
  return states;
}

/** The furnace's block entity: raw iron to smelt and coal to burn. */
function furnaceEntity(): NbtCompound {
  const stack = (slot: number, id: string): NbtCompound =>
    new NbtCompound()
      .set('Slot', new NbtByte(slot))
      .set('id', new NbtString(id))
      .set('count', new NbtInt(1));
  return new NbtCompound()
    .set('id', new NbtString('minecraft:furnace'))
    .set('x', new NbtInt(FURNACE_AT.x))
    .set('y', new NbtInt(FURNACE_AT.y))
    .set('z', new NbtInt(FURNACE_AT.z))
    .set(
      'Items',
      new NbtList<NbtTag>([stack(0, 'minecraft:raw_iron'), stack(1, 'minecraft:coal')]),
    );
}

/** A finished Nether chunk (sections 0 to 15). */
function chunk(cx: number, cz: number): Uint8Array {
  const sections = new NbtList<NbtTag>();
  for (let y = 0; y < 16; y += 1) {
    sections.add(
      new NbtCompound().set('Y', new NbtInt(y)).set('block_states', blockStates(cx, y, cz)),
    );
  }
  const inChunk = Math.floor(FURNACE_AT.x / 16) === cx && Math.floor(FURNACE_AT.z / 16) === cz;
  const root = new NbtCompound()
    .set('DataVersion', new NbtInt(dataVersion))
    .set('xPos', new NbtInt(cx))
    .set('yPos', new NbtInt(0))
    .set('zPos', new NbtInt(cz))
    .set(facts.save.statusKey, new NbtString(facts.save.fullStatus))
    .set('sections', sections)
    .set('block_entities', new NbtList<NbtTag>(inChunk ? [furnaceEntity()] : []));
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

/** A synthetic gzip `level.dat` naming a single player by UUID (26.x), spawn in the Overworld. */
function levelDat(): Uint8Array {
  const data = new NbtCompound()
    .set('LevelName', new NbtString(WORLD))
    .set('DataVersion', new NbtInt(dataVersion))
    .set('LastPlayed', new NbtLong(BigInt(Date.UTC(2026, 11, 1))))
    .set('Version', new NbtCompound().set('Name', new NbtString('9.9-msm-test')))
    .set('singleplayer_uuid', new NbtIntArray([...UUID_INTS]))
    .set(
      'spawn',
      new NbtCompound()
        .set('dimension', new NbtString(OVERWORLD))
        .set('pos', new NbtIntArray([0, 64, 0])),
    );
  return new NbtFile('', new NbtCompound().set('Data', data), 'gzip', false, undefined).write();
}

/** The single player's file: they last stood in the Nether, looking south. */
function playerDat(): Uint8Array {
  const root = new NbtCompound()
    .set('Dimension', new NbtString(NETHER))
    .set('Pos', new NbtList<NbtTag>([STOOD.x, STOOD.y, STOOD.z].map((n) => new NbtDouble(n))))
    .set('Rotation', new NbtList<NbtTag>([new NbtFloat(0), new NbtFloat(0)]));
  return new NbtFile('', root, 'gzip', false, undefined).write();
}

/** The scratch save: the Nether's chunks (0..2, 0..2) and the single player's file. */
function makeWorld(saves: string): void {
  const world = join(saves, WORLD);
  const folders = facts.save.folders.current[NETHER];
  if (folders === undefined) throw new Error('The target has no Nether layout.');
  const regionDir = join(world, ...folders.region.split('/'));
  mkdirSync(regionDir, { recursive: true });
  writeFileSync(join(world, 'level.dat'), levelDat());
  mkdirSync(join(world, 'players', 'data'), { recursive: true });
  writeFileSync(join(world, 'players', 'data', `${UUID}.dat`), playerDat());
  const chunks: [number, number, Uint8Array][] = [];
  for (let cx = 0; cx <= 2; cx += 1) {
    for (let cz = 0; cz <= 2; cz += 1) chunks.push([cx, cz, chunk(cx, cz)]);
  }
  writeFileSync(join(regionDir, 'r.0.0.mca'), region(chunks));
}

// ---------------------------------------------------------------------------------------------
// Driving Try it
// ---------------------------------------------------------------------------------------------

/** Presses keys on the test area's picture (it holds the keys). */
async function press(canvas: Locator, ...codes: string[]): Promise<void> {
  for (const code of codes) await canvas.press(code);
}

/** Puts a project thing in the selected hotbar slot through the picker. */
async function hold(window: Page, id: string): Promise<void> {
  await window.getByTestId('tryit-picker-open').click();
  await window.getByTestId(`tryit-picker-item-${id}`).click();
  await expect(window.getByTestId('tryit-picker')).toBeHidden();
}

/** The readout's position as numbers (area coordinates). */
async function position(state: Locator): Promise<[number, number, number]> {
  const text = (await state.getAttribute('data-position')) ?? '0 0 0';
  return text.split(' ').map(Number) as [number, number, number];
}

/** Presses ArrowDown until the pointer is on a block whose state starts with `name`. */
async function lookDownTo(canvas: Locator, state: Locator, name: string): Promise<void> {
  for (let i = 0; i < 8; i += 1) {
    if ((await state.getAttribute('data-pointed'))?.startsWith(name) === true) return;
    await press(canvas, 'ArrowDown');
  }
  await expect(state).toHaveAttribute('data-pointed', new RegExp(`^${name}`));
}

/** Looks level (up as far as it goes, then six steps of 15 degrees down), then `down` steps down. */
async function levelThenDown(canvas: Locator, down: number): Promise<void> {
  await press(
    canvas,
    ...Array<string>(8).fill('ArrowUp'),
    ...Array<string>(6 + down).fill('ArrowDown'),
  );
}

/** Moves the paused clock on by `count` ticks. */
async function steps(canvas: Locator, count: number): Promise<void> {
  for (let i = 0; i < count; i += 1) await press(canvas, 'KeyN');
}

test('Try it follow-ups: the Nether from my world, shapes, a furnace, light, sounds, a mob, a tree, hands and armour, a portal', async () => {
  test.setTimeout(300_000);
  base = mkdtempSync(join(tmpdir(), 'msm-tryit-2-'));
  const folders = {
    projectDir: join(base, MOD),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  const minecraftDir = join(base, 'minecraft');
  makeWorld(join(minecraftDir, 'saves'));
  makeProject(folders.projectDir);
  mkdirSync(folders.msmHome, { recursive: true });
  writeFileSync(join(folders.msmHome, 'settings.json'), JSON.stringify({ minecraftDir }));
  const launched = await launchApp({ reuse: folders, args: WEBGL_ARGS });
  launches.push(launched);
  const { window } = launched;
  await window.waitForLoadState('domcontentloaded');
  await toolbarMenu(window, 'toolbar-open-project');
  await expect(window.getByTestId(`element-row-${LAMP}`)).toBeVisible();

  await window.keyboard.press('F6');
  const view = window.getByTestId('tryit-view');
  await expect(view).toBeVisible();
  const state = window.getByTestId('tryit-state');
  const canvas = window.getByTestId('tryit-canvas');
  const log = window.getByTestId('tryit-log');
  await window.getByTestId('tryit-card-close').click();

  // 1. From my world: the Nether, where the save's player last stood. --------------------------
  await window.getByTestId('tryit-ground-change').click();
  const grounds = window.getByTestId('tryit-grounds');
  await grounds.getByTestId('tryit-ground-world').click();
  const item = grounds.getByTestId('tryit-world-item');
  await expect(item).toHaveCount(1, { timeout: 30_000 });
  await expect(item).toContainText(WORLD);
  await item.click();
  await expect(grounds.getByTestId('tryit-world-dimension')).toHaveValue(NETHER, {
    timeout: 30_000,
  });
  await grounds.getByTestId('tryit-world-centre-last').check();
  await grounds.getByTestId('tryit-ground-apply').click();
  await expect(grounds).toBeHidden({ timeout: 60_000 });
  await expect(state).toHaveAttribute('data-ground', 'world');
  await expect(state).toHaveAttribute('data-position', '24.50 9.00 24.50');

  // Pause the clock: each N is one tick from here, the same on every machine.
  await window.getByTestId('tryit-clock-pause').click();
  await expect(state).toHaveAttribute('data-paused', 'true');

  // 2. Through the poppy and onto the slab (real shapes). -------------------------------------
  // The furnace smelts while the clock runs: give it the 20 ticks of the project's recipe now.
  await steps(canvas, 30);
  await canvas.focus();
  await window.keyboard.down('KeyW');
  for (let i = 0; i < 80; i += 1) {
    const [, , z] = await position(state);
    if (z > SLAB_AT.z - ORIGIN.z + 0.4) break;
    await press(canvas, 'KeyN');
  }
  await window.keyboard.up('KeyW');
  await steps(canvas, 10);
  const [, y, z] = await position(state);
  // Past the poppy, which a full cube would have stopped, and standing half a block up.
  expect(z).toBeGreaterThan(SLAB_AT.z - ORIGIN.z);
  expect(y).toBeCloseTo(SLAB_AT.y - ORIGIN.y + 0.5, 2);
  // Back to where the area started, for the rest.
  await window.keyboard.down('KeyS');
  for (let i = 0; i < 80; i += 1) {
    const [, , back] = await position(state);
    if (back < STOOD.z - ORIGIN.z + 0.1) break;
    await press(canvas, 'KeyN');
  }
  await window.keyboard.up('KeyS');
  await steps(canvas, 10);

  // 3. The furnace has smelted the raw iron into a Ruby by the project's recipe. ---------------
  // It stands on the left (east): a quarter turn faces it.
  await press(canvas, ...Array<string>(6).fill('ArrowLeft'));
  await lookDownTo(canvas, state, 'minecraft:furnace');
  await press(canvas, 'KeyC');
  const screen = window.getByTestId('tryit-screen');
  await expect(screen).toBeVisible();
  await expect(screen).toHaveAttribute('data-working', 'true');
  await expect(window.getByTestId('tryit-screen-label')).toBeHidden();
  const slot = (item: string): Locator =>
    screen.locator(`[data-testid="tryit-screen-slot"][data-item="${item}"]`);
  await expect(slot(`${MOD}:ruby`)).toHaveCount(1);
  await expect(slot('minecraft:raw_iron')).toHaveCount(0);
  await window.getByTestId('tryit-screen-close').click();
  await expect(screen).toBeHidden();

  // 4. Light: the lamp's light reaches the feet. ------------------------------------------------
  // Face west (a half turn), level, then down at the dirt two blocks away.
  await press(canvas, ...Array<string>(12).fill('ArrowRight'));
  await levelThenDown(canvas, 3);
  await expect(state).toHaveAttribute('data-pointed', /^minecraft:dirt/);
  const here = window.getByTestId('tryit-light-here');
  // The Nether has no sky light in the game, but the area's light engine is told only by a
  // chosen Sky (`setSkylight`), not by the ground's dimension, so the save's Nether reads sky 15
  // here (a finding for the close; the line belongs in TryItView.tsx). Only block light is read.
  await expect(here).toHaveAttribute('data-block', '0');
  await hold(window, LAMP);
  await canvas.focus();
  await press(canvas, 'KeyC');
  await expect(state).toHaveAttribute('data-pointed', LAMP);
  await steps(canvas, 2);
  await expect
    .poll(async () => Number(await here.getAttribute('data-block')), { timeout: 10_000 })
    .toBeGreaterThan(10);
  await expect(here).toContainText(/^Light here: \d+ from blocks, \d+ from the sky/);
  const lightSwitch = window.getByTestId('tryit-light');
  const lit = window.getByTestId('tryit-light-state');
  await expect(lightSwitch).toBeChecked();
  await expect(lit).toHaveAttribute('data-lit', 'on', { timeout: 10_000 });
  await lightSwitch.uncheck();
  await expect(lit).toHaveAttribute('data-lit', 'off', { timeout: 10_000 });
  await lightSwitch.check();
  await expect(lit).toHaveAttribute('data-lit', 'on', { timeout: 10_000 });
  // The lamp is broken again; its light goes with it.
  await canvas.focus();
  await press(canvas, 'KeyX');
  await expect(state).toHaveAttribute('data-pointed', /^minecraft:dirt/);
  await steps(canvas, 2);
  await expect(here).toHaveAttribute('data-block', '0', { timeout: 10_000 });

  // 5. Sounds: without Minecraft's sounds they stay captions, and the switch says so. ----------
  const sounds = window.getByTestId('tryit-sounds');
  await expect(sounds).toBeChecked();
  await expect(window.getByTestId('tryit-sounds-need-folder')).toContainText(
    "Minecraft's sounds need the Minecraft folder; until then they show as captions.",
  );
  await sounds.uncheck();
  await expect(sounds).not.toBeChecked();
  await sounds.check();
  await expect(sounds).toBeChecked();

  // 6. The Glow Golem: hurt by the hand, then dead, its drops listed, gone 20 ticks later. -----
  await hold(window, EGG);
  await canvas.focus();
  await press(canvas, 'KeyC');
  await expect(state).toHaveAttribute('data-entities', '1');
  await expect(state).toHaveAttribute('data-pointed', /^mob /);
  // The attack cooldown: the hand is fully charged 5 ticks after the held item changed.
  await steps(canvas, 12);
  await press(canvas, 'KeyX');
  await expect(log).toContainText('You hit Glow Golem for 1; it has 1 of 2 health.');
  // The hurt window is 10 ticks: wait it out, then the second hit kills.
  await steps(canvas, 12);
  await press(canvas, 'KeyX');
  await expect(log).toContainText('You hit Glow Golem for 1; it died.');
  await expect(log).toContainText(/Would drop \d+ .+; nothing is given in the preview\./);
  await expect(state).toHaveAttribute('data-entities', '1');
  await steps(canvas, 21);
  await expect(state).toHaveAttribute('data-entities', '0');

  // 7. The portal: a frame from the chat box, lit with its key, travelled through and back. ----
  // The frame stands three blocks north of the player: a quarter turn right faces it.
  await press(canvas, ...Array<string>(6).fill('ArrowRight'));
  await levelThenDown(canvas, 0);
  await press(canvas, 'KeyT');
  const input = window.getByTestId('tryit-chat-input');
  await expect(input).toBeFocused();
  await input.fill(`/fill ~-1 ~-1 ~-3 ~2 ~3 ~-3 ${FRAME}`);
  await input.press('Enter');
  await input.fill('/fill ~ ~ ~-3 ~1 ~2 ~-3 minecraft:air');
  await input.press('Enter');
  await input.press('Escape');
  await expect(window.getByTestId('tryit-chat')).toBeHidden();
  await hold(window, KEY);
  await canvas.focus();
  await lookDownTo(canvas, state, FRAME);
  await press(canvas, 'KeyC');
  await expect(log).toContainText('You lit Sky Portal (2 by 3).');
  // Walk into it: the wait shows, then (the clock running) the travel.
  await levelThenDown(canvas, 0);
  await window.keyboard.down('KeyW');
  const waiting = window.getByTestId('tryit-travel-waiting');
  for (let i = 0; i < 60; i += 1) {
    if (await waiting.isVisible()) break;
    await press(canvas, 'KeyN');
  }
  await window.keyboard.up('KeyW');
  await expect(waiting).toContainText('In Sky Portal:');
  await expect(waiting).toContainText('In creative it is at once.');
  await window.getByTestId('tryit-clock-pause').click();
  const where = window.getByTestId('tryit-travel-where');
  await expect(where).toBeVisible({ timeout: 60_000 });
  await window.getByTestId('tryit-clock-pause').click();
  await expect(state).toHaveAttribute('data-paused', 'true');
  await expect(where).toHaveAttribute('data-dimension', `${MOD}:sky_realm`);
  await expect(where).toContainText('(a window of it).');
  await window.getByTestId('tryit-travel-back').click();
  await expect(where).toBeHidden({ timeout: 60_000 });
  await expect(state).toHaveAttribute('data-ground', 'world');
  // Out of the portal again, backwards to where the area started.
  await canvas.focus();
  await window.keyboard.down('KeyS');
  for (let i = 0; i < 80; i += 1) {
    const [, , back] = await position(state);
    if (back > STOOD.z - ORIGIN.z - 0.1) break;
    await press(canvas, 'KeyN');
  }
  await window.keyboard.up('KeyS');
  await expect(where).toBeHidden();

  // 8. The off hand and armour. --------------------------------------------------------------
  await hold(window, PURSE);
  await canvas.focus();
  await press(canvas, 'KeyF');
  await expect(window.getByTestId('tryit-off-hand')).toHaveAttribute('data-thing', PURSE);
  await expect(log).toContainText('You swapped hands: Ruby Purse in the off hand');
  await hold(window, CROWN);
  // **Wear** shows for an item that can be worn. At the test window's size the hotbar covers it
  // (a finding for the close: `panels/WornSlots.tsx` and the hotbar share the bottom edge), so the
  // crown goes on as the game puts armour on: the use key with nothing pointed at.
  await expect(window.getByTestId('tryit-wear')).toHaveAttribute(
    'title',
    'Put Ruby Crown on (head)',
  );
  await canvas.focus();
  await press(canvas, ...Array<string>(8).fill('ArrowUp'));
  await expect(state).toHaveAttribute('data-pointed', 'nothing');
  await press(canvas, 'KeyC');
  await expect(window.getByTestId('tryit-worn-head')).toHaveAttribute('data-thing', CROWN);
  await expect(log).toContainText('You put on Ruby Crown');
  await canvas.focus();
  await steps(canvas, 12);
  await expect(log).toContainText(
    'You held Ruby Purse in your off hand (every 0.5 seconds), so its event',
  );
  await expect(log).toContainText(
    `You wore Ruby Crown (every 0.5 seconds), so its event "${MOD}:crown" ran.`,
  );
  // 9. The Maple Sapling grows into a tree. -----------------------------------------------------
  await press(canvas, ...Array<string>(6).fill('ArrowLeft'));
  await levelThenDown(canvas, 3);
  await expect(state).toHaveAttribute('data-pointed', /^minecraft:dirt/);
  await hold(window, SAPLING);
  await canvas.focus();
  const blocksBefore = Number(await state.getAttribute('data-blocks'));
  await press(canvas, 'KeyC');
  await expect(state).toHaveAttribute('data-blocks', String(blocksBefore + 1));
  // The sapling is small: a little higher points at it rather than the dirt in front of it.
  await press(canvas, 'ArrowUp');
  await expect(state).toHaveAttribute('data-pointed', new RegExp(`^${SAPLING}`));
  await press(canvas, 'KeyG', 'KeyG');
  await expect(log).toContainText(
    'Maple Sapling grew into a tree (about right; the game’s tree may differ)',
    { timeout: 30_000 },
  );
  await expect
    .poll(async () => Number(await state.getAttribute('data-blocks')))
    .toBeGreaterThan(blocksBefore + 4);
});
