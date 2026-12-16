/**
 * Golden over the committed client batch project (`fixtures/sample-client`, ADR 0142 D15; plan
 * B1015): one project with every feature of the client batch, namespace `msm_sample_client`.
 *
 * Built from the library's examples as the Creator builds them, with a few additions:
 *
 * - **A workshop** (`example_msm_workshop`): `stone_crusher` (one input, fuel, two outputs: a
 *   byproduct by chance; here `default_time` 20 and an `on_finish` that runs the script) and
 *   `alloy_furnace` (two inputs, fuel, one output), each in a screen of its own with MSM's own
 *   pictures, and `display_pedestal` (`msm:display`: the item in slot 0 turning above its top).
 * - **The archers' camp** (`example_msm_archers_camp`): `camp_archer`, drawn with GeckoLib where
 *   the target has it, holding a bow (`msm:held_items`) and pulling it while it aims (no `aim`
 *   animation: the fixed pose), in four looks of which the captain has a model of its own and
 *   scale 1.25, and `smoke_bomb`, a thrown item with a `trail`.
 * - **Crate with its own screen** (`example_msm_screen`): `tool_crate`.
 * - Hand-written here: `crossbow_archer` (the runtime's own renderer, a crossbow, a small flame
 *   over its head and smoke while it has a target: `msm:particles`), `lid_chest` (a chest whose
 *   lid model opens while a player looks inside; `on_open` runs the script), `sparkling_wand`
 *   (`msm:held_particles`), `bog_water` (a fluid with its own `fog`), `sea_portal` (a portal with
 *   its own `travel.overlay`: a sea-green tint and its own entry sound), the function
 *   `room_of_pedestals` (200 pedestals with a diamond each, for the frame-time check), the script
 *   `workshop` (Script API 1.9: `setVariant`, `variant`, `playBlockAnimation`, `Container.role`),
 *   the key bind `call_captain` (Y) with the HUD line `captain_line`, and the `msm:mod`.
 *
 * - The fixture equals the project built now; `UPDATE_GOLDENS=1` rewrites it (the README is
 *   hand-written).
 * - Every element validates with zero problems, the plugins' project validators report nothing
 *   on every target, and the functions pass the offline mcfunction checker.
 * - The content jar exports with no error or warning (an `auto` mob on a target without GeckoLib
 *   gives an info line), holds every definition, screen and script, and its SHA-256 is pinned per
 *   target in two time zones (`test/fixtures/<target id>/sample-client-jar.sha256`).
 * - With `MSM_RUNTIME_JAR` and `MSM_SAMPLE_CLIENT_OUT` (plus `MSM_GECKOLIB_JAR` on a target with
 *   GeckoLib) the jar is exported with the real runtime and written to that folder as
 *   `msm_sample_client.jar`, next to `fabric-facts.json` for `tools/run-fabric-server` and
 *   `SampleClientParityTest`.
 */
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createElement,
  createEmptyProject,
  createMemoryFileSystem,
  type DirEntry,
  ElementKindRegistry,
  loadProject,
  type MemoryFileSystem,
  type ProjectFileSystem,
  registerPlugin,
  saveProject,
  utf8,
} from '@msm/core';
import type {
  ContentBundle,
  ContentBundleAsset,
  ContentBundleElement,
  Element,
  GeckolibFacts,
  Json,
  JsonObject,
  Plugin,
  Problem,
  Project,
  ResourceLocation,
  TargetFacts,
} from '@msm/plugin-api';
import blocksItemsPlugin, {
  blockGeneratedModelIds,
  blockItemIdOf,
  fluidCompanionIds,
} from '@msm/plugin-blocks-items';
import controlsPlugin from '@msm/plugin-controls';
import dataPackPlugin from '@msm/plugin-datapack';
import entitiesPlugin from '@msm/plugin-entities';
import { artSkinPng, boxesOfGeoModel, libraryExamples } from '@msm/plugin-library';
import modelsAnimPlugin from '@msm/plugin-models-anim';
import resourcePackPlugin from '@msm/plugin-resourcepack';
import scriptingPlugin from '@msm/plugin-scripting';
import {
  createSchemaIndex,
  MSM_SCHEMA_REFS,
  parseVanillaMcdocSymbols,
  type RegistryIndex,
  type SchemaIndex,
  validateJson,
} from '@msm/schemas';
import { createMcfunctionService, type McfunctionService } from '@msm/schemas/mcfunction';
import { builtInTargets, readVendoredJson, type TargetBundle } from '@msm/targets';
import { unzipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { nestedGeckolibPath } from '../src/fabric-content-jar/index';
import {
  createFabricContentJarExporter,
  createZipSink,
  type FabricContentJarOptions,
  fluidProfessionIdsOf,
  nestedRuntimePath,
  runExport,
} from '../src/index';
import { registryIndexOn, renamedOf } from './on-target';
import { typescriptTranspile } from './sample-java';
import { defaultTarget, selectedTarget } from './selected-target';

// Building the examples' pictures and exporting with scripts takes a few seconds.
vi.setConfig({ testTimeout: 60_000 });

const update = process.env.UPDATE_GOLDENS === '1';

const here = dirname(fileURLToPath(import.meta.url));
const fixturesRoot = join(here, 'fixtures');
const sampleRoot = join(here, '..', '..', '..', 'fixtures', 'sample-client');
const NAMESPACE = 'msm_sample_client';
const PROJECT_NAME = 'MSM Sample Client';
const NOW = '2026-12-07T00:00:00.000Z';
/** Files of the fixture that the test does not generate. */
const HAND_WRITTEN = new Set(['README.md']);

/** Two zones on opposite sides of the date line, so a local-time leak changes the bytes. */
const TIME_ZONES = ['Pacific/Kiritimati', 'America/Los_Angeles'] as const;

/** The plugins the sample needs, in the app's registration order. */
const PLUGINS: readonly Plugin[] = [
  resourcePackPlugin,
  dataPackPlugin,
  blocksItemsPlugin,
  entitiesPlugin,
  modelsAnimPlugin,
  scriptingPlugin,
  controlsPlugin,
];
const VALIDATORS = PLUGINS.flatMap((plugin) => plugin.contributes.validators ?? []);

const registry = new ElementKindRegistry();
for (const plugin of PLUGINS) registerPlugin(registry, plugin);

const meta = {
  msmVersion: '1.5.23',
  plugins: [
    'msm.blocks-items',
    'msm.controls',
    'msm.datapack',
    'msm.entities',
    'msm.models-anim',
    'msm.scripting',
  ],
};
const stubRuntimeJar = utf8.encode('PK stub msm_runtime jar for the sample-client golden');
const stubGeckolibJar = utf8.encode('PK stub GeckoLib jar for the sample-client golden');

type JsonRecord = { [key: string]: Json };

const ns = (path: string): ResourceLocation => `${NAMESPACE}:${path}`;
const nameOf = (id: string): string => id.slice(id.indexOf(':') + 1);

// The project -----------------------------------------------------------------------------

/** What the lid chest's `on_open`, the crusher's `on_finish` and the key bind run. */
const LID_OPENED = ns('lid_opened');
const CRUSHER_FINISHED = ns('crusher_finished');
const CALL_CAPTAIN = ns('call_captain');
const CAPTAIN_LINE = ns('captain_line');

/** The library example `id` built into this namespace, as the Creator builds it. */
async function example(id: string): Promise<ContentBundle> {
  const found = libraryExamples.find((entry) => entry.id === id);
  if (found === undefined) throw new Error(`no library example ${id}`);
  return structuredClone(
    await found.build({
      namespace: NAMESPACE,
      projectName: PROJECT_NAME,
      target: defaultTarget().target,
      values: {},
    }),
  );
}

/** The element `id` of `elements`; throws when it is missing. */
function find(elements: ContentBundleElement[], id: string): JsonRecord {
  const found = elements.find((entry) => entry.id === id);
  if (found === undefined) throw new Error(`no element ${id}`);
  return found.data as JsonRecord;
}

const componentsIn = (data: JsonRecord): JsonRecord => data.components as JsonRecord;

/** The lid chest's own model: the lid, a plate on top of the block hinged at its back edge. */
const LID_MODEL: JsonRecord = {
  format_version: '1.12.0',
  'minecraft:geometry': [
    {
      description: {
        identifier: 'geometry.msm_sample_client.lid_chest',
        texture_width: 64,
        texture_height: 32,
        visible_bounds_width: 2,
        visible_bounds_height: 2,
        visible_bounds_offset: [0, 1, 0],
      },
      bones: [
        {
          name: 'lid',
          pivot: [0, 16, 7],
          cubes: [{ origin: [-7, 16, -7], size: [14, 3, 14], uv: [0, 0] }],
        },
        {
          name: 'latch',
          parent: 'lid',
          pivot: [0, 16, -7],
          cubes: [{ origin: [-1, 14, -8], size: [2, 4, 1], uv: [0, 17] }],
        },
      ],
    },
  ],
};

/** `open` stands the lid up while a player looks inside; `bounce` hops it once (the script). */
const LID_ANIMATIONS: JsonRecord = {
  format_version: '1.8.0',
  animations: {
    open: {
      loop: 'hold_on_last_frame',
      animation_length: 0.3,
      bones: { lid: { rotation: { '0.0': [0, 0, 0], '0.3': [80, 0, 0] } } },
    },
    bounce: {
      animation_length: 0.5,
      bones: { lid: { position: { '0.0': [0, 0, 0], '0.25': [0, 2, 0], '0.5': [0, 0, 0] } } },
    },
  },
};

/** The workshop's script (Script API 1.9), as TypeScript lines. */
const WORKSHOP_SCRIPT = [
  'import { msm } from "msm:runtime";',
  '',
  'const ARCHER = "msm_sample_client:camp_archer";',
  '',
  '// The nearest camp archer within 16 blocks of the player becomes the captain: its own',
  '// model and a quarter taller (Entity.variant and setVariant, Script API 1.9).',
  'function callCaptain(player: any): string {',
  '  let nearest: any = undefined;',
  '  let best = 257;',
  '  for (const entity of player.world.entitiesNear(player.pos, 16)) {',
  '    if (entity.type !== ARCHER) continue;',
  '    const dx = entity.pos.x - player.pos.x;',
  '    const dz = entity.pos.z - player.pos.z;',
  '    if (dx * dx + dz * dz < best) {',
  '      best = dx * dx + dz * dz;',
  '      nearest = entity;',
  '    }',
  '  }',
  '  if (nearest === undefined) return "No camp archer is near.";',
  '  const was = nearest.variant;',
  '  const made = nearest.setVariant("captain");',
  '  return "Captain called: " + made + " (was " + was + ", now " + nearest.variant + ").";',
  '}',
  '',
  '// The key bind "Call the captain" (Y) runs this; so does "!captain" in chat.',
  `msm.actions.define("${CALL_CAPTAIN}", (e) => {`,
  '  if (e.player !== undefined) e.player.sendMessage(callCaptain(e.player));',
  '});',
  '',
  'msm.events.on("player.chat", (e) => {',
  '  if (e.message === "!captain") e.player.sendMessage(callCaptain(e.player));',
  '});',
  '',
  "// The lid chest's on_open: its lid hops once (World.playBlockAnimation), and the script",
  "// reads the role of the chest's first slot (Container.role).",
  `msm.actions.define("${LID_OPENED}", (e) => {`,
  '  const sent = e.world.playBlockAnimation(e.pos, "bounce");',
  '  const chest = e.world.getContainer(e.pos);',
  '  const role = chest === undefined ? "none" : chest.role(0);',
  '  e.world.runCommand("say The lid chest bounces: " + sent + ", its first slot is " + role + ".", e.pos);',
  '});',
  '',
  "// The crusher's on_finish: the roles of its four slots, in order.",
  `msm.actions.define("${CRUSHER_FINISHED}", (e) => {`,
  '  const crusher = e.world.getContainer(e.pos);',
  '  if (crusher === undefined) return;',
  '  const roles: string[] = [];',
  '  for (let slot = 0; slot < crusher.size; slot++) roles.push(String(crusher.role(slot)));',
  '  e.world.runCommand("say The crusher finishes; its slots are " + roles.join(", ") + ".", e.pos);',
  '});',
];

/** 200 pedestals of 20 by 10, each showing a diamond, two blocks in front of the player. */
const ROOM_OF_PEDESTALS = [
  '# 200 display pedestals, 20 by 10, each showing a diamond: stand back and watch the frame time.',
  'fill ~2 ~-1 ~2 ~23 ~-1 ~13 minecraft:smooth_stone',
  `fill ~3 ~ ~3 ~22 ~ ~12 ${ns('display_pedestal')}{Items:[{Slot:0b,id:"minecraft:diamond",count:1}]} replace`,
];

/** Everything hand-written here, besides the examples. */
function ownBundle(campArcher: JsonRecord): ContentBundle {
  const archerModel = componentsIn(campArcher)['msm:animated_model'] as JsonRecord;
  const crossbowArcherData: JsonRecord = {
    format: 1,
    display_name: 'Crossbow Archer',
    base: 'monster',
    category: 'monster',
    size: { width: 0.9, height: 1.6 },
    spawn_egg: { texture: ns('item/crossbow_archer_spawn_egg') },
    sounds: {
      ambient: 'minecraft:entity.pillager.ambient',
      hurt: 'minecraft:entity.pillager.hurt',
      death: 'minecraft:entity.pillager.death',
    },
    components: {
      'msm:health': { max: 24 },
      'msm:movement': { speed: 0.28, follow_range: 20 },
      'msm:ranged_attack': {
        projectile: 'minecraft:arrow',
        damage: 3,
        speed: 1.6,
        interval_ticks: 50,
        charge_ticks: 25,
        range: 15,
        sound: 'minecraft:item.crossbow.shoot',
      },
      'msm:held_items': { main_hand: { id: 'minecraft:crossbow' }, drop_chance: 0.085 },
      'msm:particles': {
        bone: 'head',
        emitters: [
          {
            particle: 'minecraft:small_flame',
            rate: 0.25,
            offset: [0, 0.6, 0],
            spread: [0.05, 0, 0.05],
            motion: [0, 0.01, 0],
          },
          {
            particle: 'minecraft:smoke',
            rate: 1,
            offset: [0, 0.5, 0],
            spread: [0.2, 0.1, 0.2],
            when: 'angry',
          },
        ],
      },
      'msm:ai_goals': {
        goals: [
          { type: 'ranged_attack', strafe: true, targets: ['minecraft:player'], retaliate: true },
          { type: 'wander' },
          { type: 'look_at_player' },
          { type: 'look_around' },
        ],
      },
      'msm:animated_model': {
        model: archerModel.model as string,
        animations: archerModel.animations as string,
        texture: ns('entity/crossbow_archer'),
        renderer: 'vanilla',
        scale: archerModel.scale as number,
        idle: 'idle',
        walk: 'walk',
        shoot: 'shoot',
        hands: { right: 'right_arm', left: 'left_arm' },
      },
    },
  };
  const elements: ContentBundleElement[] = [
    {
      id: ns('mod'),
      kind: 'msm:mod',
      data: {
        mod_id: NAMESPACE,
        version: '1.0.0',
        name: PROJECT_NAME,
        description:
          'Sample client batch: own screens, a two-input machine and a byproduct, a pedestal and a lid, archers holding a bow and a crossbow, variants with their own model, particles from mobs, hands and a thrown item, a fluid with its own fog, a portal with its own overlay, a script and a key bind.',
        authors: ['MCSuperMods'],
        licence: 'MIT',
      },
    },
    { id: ns('crossbow_archer'), kind: 'msm:entity', data: crossbowArcherData },
    {
      id: ns('lid_chest'),
      kind: 'msm:block',
      data: {
        format: 1,
        display_name: 'Lid Chest',
        type: 'horizontal',
        sound_type: 'wood',
        loot: 'self',
        item: { creative_tab: 'minecraft:functional_blocks' },
        textures: {
          front: 'minecraft:block/spruce_planks',
          side: 'minecraft:block/spruce_planks',
          top: 'minecraft:block/spruce_planks',
        },
        components: {
          'msm:breakable': { hardness: 2.5, resistance: 2.5, tool: 'axe', requires_tool: false },
          'msm:container': { layout: 'chest', rows: 3, on_open: LID_OPENED },
          'msm:display': {
            model: {
              geometry: ns('lid_chest_model'),
              texture: ns('block/lid_chest'),
              animations: ns('lid_chest_animations'),
              play: { open: 'open' },
            },
          },
        },
        events: { [LID_OPENED]: { actions: [{ type: 'run_script', handler: LID_OPENED }] } },
      },
    },
    { id: ns('lid_chest_model'), kind: 'msm:geo_model', data: LID_MODEL },
    { id: ns('lid_chest_animations'), kind: 'msm:animation', data: LID_ANIMATIONS },
    {
      id: ns('sparkling_wand'),
      kind: 'msm:item',
      data: {
        format: 1,
        model: 'minecraft:item/blaze_rod',
        display_name: 'Sparkling Wand',
        max_stack_size: 1,
        rarity: 'uncommon',
        creative_tab: 'minecraft:tools_and_utilities',
        components: {
          'msm:held_particles': {
            emitters: [
              {
                particle: 'minecraft:end_rod',
                rate: 0.5,
                offset: [0, 0.4, 0],
                spread: [0.1, 0.1, 0.1],
                motion: [0, 0.01, 0],
              },
            ],
            hand: 'either',
          },
        },
      },
    },
    {
      id: ns('bog_water'),
      kind: 'msm:fluid',
      data: {
        format: 1,
        behaves_like: 'water',
        flow: { tick_delay: 5, slope_distance: 4, drop_off: 1, infinite: true },
        tint: 0x4a6b2a,
        fog: { colour: 0x2f4a1c, start: 0, end: 6 },
        display_name: 'Bog Water',
        bucket_display_name: 'Bog Water Bucket',
        textures: {
          still: 'minecraft:block/water_still',
          flowing: 'minecraft:block/water_flow',
          overlay: 'minecraft:block/water_overlay',
          bucket: 'minecraft:item/water_bucket',
        },
      },
    },
    {
      id: ns('sea_portal'),
      kind: 'msm:block',
      data: {
        format: 1,
        display_name: 'Sea Portal',
        type: 'portal',
        frame: 'minecraft:prismarine_bricks',
        destination: 'minecraft:the_nether',
        travel: {
          overlay: { tint: 0x3fbfa8, sound: 'minecraft:block.beacon.activate', wobble: false },
        },
        particles: { color: 0x3fbfa8 },
      },
    },
    {
      id: ns('room_of_pedestals'),
      kind: 'minecraft:function',
      data: { lines: ROOM_OF_PEDESTALS },
    },
    { id: ns('workshop'), kind: 'msm:script', data: { lines: WORKSHOP_SCRIPT } },
    {
      id: CALL_CAPTAIN,
      kind: 'msm:key_bind',
      data: {
        format: 1,
        display_name: 'Call the captain',
        default_key: 'key.keyboard.y',
        category: 'sample_client',
        category_name: 'Sample client',
        cooldown_ticks: 20,
        'msm:on_press': ns('captain_pressed'),
        'msm:on_release': ns('captain_released'),
        events: {
          [ns('captain_pressed')]: {
            actions: [
              { type: 'run_script', handler: CALL_CAPTAIN },
              { type: 'set_hud', hud: CAPTAIN_LINE, value: 'The captain is coming' },
              { type: 'show_hud', hud: CAPTAIN_LINE },
            ],
          },
          [ns('captain_released')]: { actions: [{ type: 'hide_hud', hud: CAPTAIN_LINE }] },
        },
      },
    },
    {
      id: CAPTAIN_LINE,
      kind: 'msm:hud',
      data: {
        format: 1,
        type: 'text',
        anchor: 'top',
        offset: [0, 20],
        value: { source: 'set' },
        show: 'always',
        starts_hidden: true,
        color: '#ffd070',
      },
    },
  ];
  const lidBoxes = boxesOfGeoModel(LID_MODEL as JsonObject) ?? [];
  const assets: ContentBundleAsset[] = [
    {
      namespace: NAMESPACE,
      path: 'textures/block/lid_chest.png',
      bytes: artSkinPng({
        colour: [150, 102, 54],
        layout: { width: 64, height: 32, boxes: [...lidBoxes] },
      }),
    },
  ];
  return { elements, assets };
}

/** The sample's elements and assets: the three examples, edited, and {@link ownBundle}. */
async function sampleBundle(): Promise<ContentBundle> {
  const workshop = await example('example_msm_workshop');
  const camp = await example('example_msm_archers_camp');
  const crate = await example('example_msm_screen');

  // The crusher works in a second, and its on_finish runs the script.
  const crusher = find(workshop.elements, ns('stone_crusher'));
  const machine = componentsIn(crusher)['msm:machine'] as JsonRecord;
  machine.default_time = 20;
  machine.on_finish = CRUSHER_FINISHED;
  crusher.events = {
    [CRUSHER_FINISHED]: { actions: [{ type: 'run_script', handler: CRUSHER_FINISHED }] },
  };

  const campArcher = find(camp.elements, ns('camp_archer'));
  const own = ownBundle(campArcher);
  const archerGeometry = camp.elements.find((entry) => entry.id === ns('entity/camp_archer'));
  own.assets.push(
    {
      namespace: NAMESPACE,
      path: 'textures/entity/crossbow_archer.png',
      bytes: artSkinPng({
        colour: [70, 92, 60],
        layout: {
          width: 64,
          height: 64,
          boxes: [...(boxesOfGeoModel((archerGeometry?.data ?? {}) as JsonObject) ?? [])],
        },
      }),
    },
    {
      namespace: NAMESPACE,
      path: 'textures/item/crossbow_archer_spawn_egg.png',
      bytes: (
        camp.assets.find(
          (asset) => asset.path === 'textures/item/camp_archer_spawn_egg.png',
        ) as ContentBundleAsset
      ).bytes,
    },
  );
  return {
    elements: [...own.elements, ...workshop.elements, ...camp.elements, ...crate.elements],
    assets: [...own.assets, ...workshop.assets, ...camp.assets, ...crate.assets],
  };
}

/** Builds the sample into a project the way the app's `newProject` does, then saves it. */
async function buildSample(): Promise<MemoryFileSystem> {
  const bundle = await sampleBundle();
  const project = createEmptyProject(PROJECT_NAME, {
    targets: [defaultTarget().target.id],
    plugins: PLUGINS.filter((plugin) => (plugin.contributes.elementKinds ?? []).length > 0).map(
      (plugin) => plugin.id,
    ),
  });
  const namespace = {
    name: NAMESPACE,
    elements: [] as Element[],
    assets: [] as { path: string; mediaType: string }[],
  };
  for (const entry of bundle.elements) {
    namespace.elements.push(
      createElement({
        id: entry.id as Element['id'],
        kind: entry.kind,
        data: structuredClone(entry.data),
        now: () => NOW,
        ...(entry.notes === undefined ? {} : { notes: entry.notes }),
        ...(entry.tags === undefined ? {} : { tags: entry.tags }),
      }),
    );
  }
  const fs = createMemoryFileSystem();
  for (const asset of bundle.assets) {
    expect(asset.namespace).toBe(NAMESPACE);
    const file = `assets/${NAMESPACE}/${asset.path}`;
    await fs.mkdirp(file.slice(0, file.lastIndexOf('/')));
    await fs.writeFile(file, asset.bytes);
    namespace.assets.push({ path: asset.path, mediaType: 'image/png' });
  }
  project.namespaces.push(namespace);
  await saveProject(fs, project, registry);
  return fs;
}

const resolvePath = (path: string): string => join(sampleRoot, ...path.split('/'));
const readOnly = async (): Promise<never> => {
  throw new Error('The sample project is read-only in tests.');
};

/** A read-only file system over the fixture directory. */
const sampleFs: ProjectFileSystem = {
  readFile: async (path) => new Uint8Array(await readFile(resolvePath(path))),
  async readDir(path) {
    const entries = await readdir(resolvePath(path), { withFileTypes: true });
    return entries
      .filter((entry) => entry.isFile() || entry.isDirectory())
      .map(
        (entry): DirEntry => ({
          name: entry.name,
          kind: entry.isDirectory() ? 'directory' : 'file',
        }),
      );
  },
  async exists(path) {
    try {
      await stat(resolvePath(path));
      return true;
    } catch {
      return false;
    }
  },
  writeFile: readOnly,
  mkdirp: readOnly,
  remove: readOnly,
};

async function listFiles(root: string, prefix = ''): Promise<string[]> {
  let entries: import('node:fs').Dirent[];
  try {
    entries = await readdir(join(root, prefix), { withFileTypes: true });
  } catch {
    return [];
  }
  const out: string[] = [];
  for (const entry of entries) {
    const path = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
    if (entry.isDirectory()) out.push(...(await listFiles(root, path)));
    else if (entry.isFile()) out.push(path);
  }
  return out.sort();
}

async function loadSample(): Promise<Project> {
  const { project, problems } = await loadProject(sampleFs, registry);
  expect(problems).toEqual([]);
  return project;
}

const elementsOf = (project: Project): Element[] =>
  project.namespaces.flatMap((namespace) => namespace.elements);

const componentsOf = (element: Element): JsonRecord =>
  (element.data as { components?: JsonRecord }).components ?? {};

const namesOfKind = (project: Project, kind: string): string[] =>
  elementsOf(project)
    .filter((element) => element.kind === kind)
    .map((element) => nameOf(element.id))
    .sort();

// Registries and checkers -------------------------------------------------------------------

/**
 * The project's own ids per registry, as the app derives them: element ids under their kind's
 * registry, each block's item and generated models, each machine's recipe type and serialiser,
 * each mob's spawn egg and its model, the fluid's block, bucket and models, and the textures.
 */
function projectIds(project: Project, target: TargetFacts): Record<string, string[]> {
  const ids: Record<string, string[]> = {};
  const add = (name: string, id: string): void => {
    ids[name] = [...(ids[name] ?? []), id];
  };
  const elements = elementsOf(project);
  const companions = fluidProfessionIdsOf(elements, target.blocks?.fluidModel === 'two_fluids');
  for (const [name, list] of Object.entries(companions)) for (const id of list) add(name, id);
  for (const element of elements) {
    const name = registry.get(element.kind)?.registry;
    if (name === undefined) {
      if (element.kind.startsWith('minecraft:'))
        add(element.kind.slice('minecraft:'.length), element.id);
      continue;
    }
    add(name, element.id);
    if (element.kind === 'msm:block') {
      const itemId = blockItemIdOf(element.id, element.data);
      if (itemId !== undefined) add('item', itemId);
      for (const id of blockGeneratedModelIds(element.id, element.data as Json)) add('model', id);
      if (componentsOf(element)['msm:machine'] !== undefined) {
        add('recipe_type', element.id);
        add('recipe_serializer', element.id);
      }
    }
    if (element.kind === 'msm:entity') {
      add('item', `${element.id}_spawn_egg`);
      add('model', ns(`item/${nameOf(element.id)}_spawn_egg`));
    }
    if (element.kind === 'msm:fluid') {
      const path = nameOf(element.id);
      const fluid = fluidCompanionIds(element.id, element.data as Json);
      for (const id of fluid.block ?? []) add('block', id);
      for (const id of fluid.item ?? []) add('item', id);
      add('model', ns(`block/${path}`));
      add('model', ns(`item/${path}_bucket`));
    }
  }
  for (const namespace of project.namespaces) {
    for (const asset of namespace.assets) {
      const match = /^textures\/(.+)\.png$/.exec(asset.path);
      if (match !== null) add('texture', `${namespace.name}:${match[1]}`);
    }
  }
  for (const [name, list] of Object.entries(ids)) ids[name] = [...new Set(list)].sort();
  return ids;
}

const nodeReadFile = async (url: URL): Promise<Uint8Array> => readFile(url);

interface TargetContext {
  schemaIndex: SchemaIndex;
  registries: RegistryIndex;
  mcfunction: McfunctionService;
  functionIds: Record<string, string[]>;
}

async function contextFor(bundle: TargetBundle, project: Project): Promise<TargetContext> {
  const read = (key: Parameters<typeof readVendoredJson>[1]) =>
    readVendoredJson(bundle, key, nodeReadFile);
  const [symbols, vanilla, commands, blocks] = await Promise.all([
    read('vanillaMcdocSymbols'),
    read('mcmetaRegistries'),
    read('mcmetaCommands'),
    read('mcmetaBlocks'),
  ]);
  const ids = projectIds(project, bundle.target);
  return {
    schemaIndex: createSchemaIndex(parseVanillaMcdocSymbols(symbols), {
      mcVersion: bundle.target.mcVersion,
      ...renamedOf(bundle.target),
    }),
    registries: registryIndexOn({
      vanilla: vanilla as Record<string, string[]>,
      project: ids,
    }),
    mcfunction: await createMcfunctionService(
      { commands, blocks, registries: vanilla as Record<string, string[]> },
      { mcVersion: bundle.target.mcVersion },
    ),
    functionIds: {
      block: ids.block ?? [],
      function: ids.function ?? [],
      'tag/function': ['minecraft:load', 'minecraft:tick'],
    },
  };
}

const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');
const sha512 = (bytes: Uint8Array): string => createHash('sha512').update(bytes).digest('hex');

/** Runs `body` with `process.env.TZ` set to `zone`, restoring the previous value after. */
async function inTimeZone<T>(zone: string, body: () => Promise<T>): Promise<T> {
  const previous = process.env.TZ;
  process.env.TZ = zone;
  try {
    return await body();
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
}

/** The `version` of the `fabric.mod.json` inside a mod jar. */
function jarModVersion(jar: Uint8Array): string {
  const files = unzipSync(jar, { filter: (file) => file.name === 'fabric.mod.json' });
  const modJson = files['fabric.mod.json'];
  if (modJson === undefined) throw new Error('The runtime jar has no fabric.mod.json');
  const version = (JSON.parse(utf8.decode(modJson)) as { version?: unknown }).version;
  if (typeof version !== 'string') throw new Error('The runtime fabric.mod.json has no version');
  return version;
}

/**
 * The GeckoLib jar at `path`: read when its SHA-512 matches the facts, else downloaded from
 * the facts' URL, checked and written there (so CI can cache the file).
 */
async function geckolibJar(path: string, facts: GeckolibFacts): Promise<Uint8Array> {
  try {
    const bytes = new Uint8Array(await readFile(path));
    if (sha512(bytes) === facts.sha512) return bytes;
  } catch {
    // Not there yet: download it below.
  }
  const response = await fetch(facts.url, { redirect: 'follow' });
  if (!response.ok) throw new Error(`GET ${facts.url} returned HTTP ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  const actual = sha512(bytes);
  if (actual !== facts.sha512) {
    throw new Error(`${facts.url}: SHA-512 ${actual} does not match the target's ${facts.sha512}`);
  }
  await mkdir(dirname(path), { recursive: true });
  await writeFile(`${path}.part`, bytes);
  await rename(`${path}.part`, path);
  return bytes;
}

// What the sample holds ---------------------------------------------------------------------

const BLOCK_NAMES = [
  'alloy_furnace',
  'display_pedestal',
  'lid_chest',
  'sea_portal',
  'stone_crusher',
  'tool_crate',
];
const ENTITY_NAMES = ['camp_archer', 'crossbow_archer'];
const ITEM_NAMES = ['smoke_bomb', 'sparkling_wand'];
const SCREEN_NAMES = ['alloy_furnace_screen', 'stone_crusher_screen', 'tool_crate_screen'];

/**
 * What the runtime's registration line counts (measured on both targets): the six blocks, and nine items: the
 * blocks' items but the portal's (which has none), two eggs and the two items (the fluid's bucket is not counted).
 */
const EXPECTED_BLOCKS = BLOCK_NAMES.length;
const EXPECTED_ITEMS = BLOCK_NAMES.length - 1 + ENTITY_NAMES.length + ITEM_NAMES.length;
const EXPECTED_ENTITIES = ENTITY_NAMES.length;

// Tests -------------------------------------------------------------------------------------

describe('sample client project', () => {
  it('equals the examples and the additions saved as a project', async () => {
    const generated = (await buildSample()).snapshot();
    if (update) {
      for (const path of await listFiles(sampleRoot)) {
        if (!HAND_WRITTEN.has(path)) await rm(join(sampleRoot, ...path.split('/')));
      }
      await rm(join(sampleRoot, 'content'), { recursive: true, force: true });
      await rm(join(sampleRoot, 'assets'), { recursive: true, force: true });
      for (const [path, bytes] of Object.entries(generated)) {
        const file = join(sampleRoot, ...path.split('/'));
        await mkdir(dirname(file), { recursive: true });
        await writeFile(file, bytes);
      }
    }
    const onDisk = (await listFiles(sampleRoot)).filter((path) => !HAND_WRITTEN.has(path));
    expect(onDisk).toEqual(Object.keys(generated).sort());
    for (const [path, bytes] of Object.entries(generated)) {
      const file = new Uint8Array(await readFile(join(sampleRoot, ...path.split('/'))));
      expect(Buffer.from(file).equals(Buffer.from(bytes)), path).toBe(true);
    }
  });

  it('holds every feature of the client batch', async () => {
    const project = await loadSample();
    expect(project.name).toBe(PROJECT_NAME);
    expect(namesOfKind(project, 'msm:block')).toEqual(BLOCK_NAMES);
    expect(namesOfKind(project, 'msm:entity')).toEqual(ENTITY_NAMES);
    expect(namesOfKind(project, 'msm:item')).toEqual(ITEM_NAMES);
    expect(namesOfKind(project, 'msm:screen')).toEqual(SCREEN_NAMES);
    expect(namesOfKind(project, 'msm:fluid')).toEqual(['bog_water']);
    expect(namesOfKind(project, 'msm:script')).toEqual(['workshop']);
    expect(namesOfKind(project, 'msm:key_bind')).toEqual(['call_captain']);
    expect(namesOfKind(project, 'msm:hud')).toEqual(['captain_line']);
    const byName = new Map(elementsOf(project).map((element) => [nameOf(element.id), element]));
    const components = (name: string): JsonRecord =>
      componentsOf(byName.get(name) as Element) as JsonRecord;
    const dataOf = (name: string): JsonRecord => (byName.get(name) as Element).data as JsonRecord;
    // Screens and machines with more slots (D2, D3).
    expect((components('alloy_furnace')['msm:machine'] as JsonRecord).slots).toEqual({
      inputs: 2,
      outputs: 1,
    });
    expect((components('stone_crusher')['msm:machine'] as JsonRecord).slots).toEqual({
      inputs: 1,
      outputs: 2,
    });
    expect((components('tool_crate')['msm:container'] as JsonRecord).screen).toBe(
      ns('tool_crate_screen'),
    );
    // Displays (D4): items on the pedestal, a model on the lid chest.
    expect(components('display_pedestal')['msm:display']).toMatchObject({
      items: [{ slot: 0 }],
    });
    expect(components('lid_chest')['msm:display']).toMatchObject({
      model: { play: { open: 'open' } },
    });
    // Held items and the aim pose (D6): a bow drawn with GeckoLib where it can be, a crossbow
    // drawn by the runtime; neither animation set has `aim`.
    expect(components('camp_archer')['msm:held_items']).toMatchObject({
      main_hand: { id: 'minecraft:bow' },
    });
    expect(components('crossbow_archer')['msm:held_items']).toMatchObject({
      main_hand: { id: 'minecraft:crossbow' },
    });
    expect(components('camp_archer')['msm:animated_model']).toMatchObject({ renderer: 'auto' });
    expect(components('crossbow_archer')['msm:animated_model']).toMatchObject({
      renderer: 'vanilla',
    });
    const animations = dataOf('entity/camp_archer_animations');
    expect(Object.keys(animations.animations as JsonRecord)).not.toContain('aim');
    // Variants with their own model (D7).
    const variants = (components('camp_archer')['msm:variants'] as JsonRecord)
      .variants as JsonRecord[];
    expect(variants.find((variant) => variant.id === 'captain')).toMatchObject({
      geometry: ns('entity/camp_archer_captain'),
      scale: 1.25,
    });
    // Emitters (D8): a mob's, a hand's and a thrown item's trail.
    expect(components('crossbow_archer')['msm:particles']).toBeDefined();
    expect(components('sparkling_wand')['msm:held_particles']).toBeDefined();
    expect((components('smoke_bomb')['msm:throwable'] as JsonRecord).trail).toBeDefined();
    // A fluid's own fog (D5) and a portal's own overlay with its own sound (D9).
    expect(dataOf('bog_water').fog).toBeDefined();
    expect((dataOf('sea_portal').travel as JsonRecord).overlay).toMatchObject({
      sound: 'minecraft:block.beacon.activate',
    });
    // Script API 1.9 (D12).
    const script = (dataOf('workshop').lines as string[]).join('\n');
    for (const member of ['setVariant(', '.variant', 'playBlockAnimation(', '.role(']) {
      expect(script, member).toContain(member);
    }
  });
});

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle] as const))(
  'sample client export (%s)',
  (_id, bundle) => {
    const { target } = bundle;
    const geckolib = target.geckolib;
    let context: TargetContext;

    beforeAll(async () => {
      context = await contextFor(bundle, await loadSample());
    }, 120_000);

    async function validateText(file: { language?: string; contents: unknown; path: string }) {
      if (file.language !== 'mcfunction') return [];
      const source = utf8.decode(file.contents as Uint8Array).replace(/\n$/, '');
      const found = await context.mcfunction.check(source, {
        uri: `file:///msm/${file.path}`,
        projectIds: context.functionIds,
      });
      return found.map(
        (problem): Problem => ({
          severity: problem.severity,
          code: problem.code,
          message: `line ${problem.line + 1}: ${problem.message}`,
          file: file.path,
        }),
      );
    }

    async function exportJar(
      factory: FabricContentJarOptions = {
        loadRuntimeJar: async () => stubRuntimeJar,
        loadGeckolibJar: async () => stubGeckolibJar,
      },
    ): Promise<{ jar: Uint8Array; problems: Problem[] }> {
      const sink = createZipSink();
      const report = await runExport({
        project: await loadSample(),
        registry,
        target,
        schemaIndex: context.schemaIndex,
        registries: context.registries,
        exporter: createFabricContentJarExporter({
          ...factory,
          transpileScript: typescriptTranspile,
        }),
        sink,
        readAsset: (namespace, path) => sampleFs.readFile(`assets/${namespace}/${path}`),
        meta,
        validateText,
      });
      expect(report.problems.filter((problem) => problem.severity !== 'info')).toEqual([]);
      expect(report.ok).toBe(true);
      return { jar: sink.finish(), problems: report.problems };
    }

    it('validates every element with zero problems', async () => {
      // Element data is written in the current formats: on an older target (one that converts

      // its lowered files, ADR 0158 A5) the exported files, checked below, are its game's.

      if (bundle.target.convertLowered !== undefined) return;
      const problems: string[] = [];
      for (const element of elementsOf(await loadSample())) {
        const kind = registry.get(element.kind);
        if (kind === undefined) throw new Error(`unknown kind ${element.kind}`);
        const hidden = kind.hiddenPaths ?? [];
        const node = context.schemaIndex.resolveSchemaRef(kind.schema);
        for (const problem of validateJson(element.data, node, {
          registries: context.registries,
        })) {
          if (hidden.some((path) => problem.path === path || problem.path.startsWith(`${path}/`))) {
            continue;
          }
          problems.push(`${element.id} ${problem.path} ${problem.code}: ${problem.message}`);
        }
      }
      expect(problems).toEqual([]);
    });

    it('passes every project validator with no problems at all', async () => {
      const elements = elementsOf(await loadSample());
      const found = (
        await Promise.all(
          VALIDATORS.map((validator) =>
            validator.validate({ elements, target, registry: context.registries }),
          ),
        )
      ).flat();
      expect(found).toEqual([]);
    });

    it('holds the definitions, screens, models and the script, all valid', async () => {
      const { jar, problems } = await exportJar();
      const files = unzipSync(jar);
      const paths = Object.keys(files).sort();
      const definitions = paths.filter((path) => path.startsWith(`msm/${NAMESPACE}/`));
      for (const path of [
        ...BLOCK_NAMES.map((name) => `msm/${NAMESPACE}/block/${name}.json`),
        ...ENTITY_NAMES.map((name) => `msm/${NAMESPACE}/entity/${name}.json`),
        ...ITEM_NAMES.map((name) => `msm/${NAMESPACE}/item/${name}.json`),
        ...SCREEN_NAMES.map((name) => `msm/${NAMESPACE}/screen/${name}.json`),
        `msm/${NAMESPACE}/fluid/bog_water.json`,
        `msm/${NAMESPACE}/key_bind/call_captain.json`,
        `msm/${NAMESPACE}/hud/captain_line.json`,
        `msm/${NAMESPACE}/script/workshop.js`,
      ]) {
        expect(definitions, path).toContain(path);
      }
      for (const path of [
        `assets/${NAMESPACE}/geckolib/models/lid_chest_model.geo.json`,
        `assets/${NAMESPACE}/geckolib/animations/lid_chest_animations.animation.json`,
        `assets/${NAMESPACE}/geckolib/models/entity/camp_archer_captain.geo.json`,
        `assets/${NAMESPACE}/textures/gui/container/alloy_furnace.png`,
        `assets/${NAMESPACE}/textures/block/lid_chest.png`,
        `data/${NAMESPACE}/${target.folders.data.function}/room_of_pedestals.mcfunction`,
      ]) {
        expect(paths, path).toContain(path);
      }
      const json = (path: string): Json => JSON.parse(utf8.decode(files[path] as Uint8Array));
      const invalid: string[] = [];
      const check = (path: string, ref: string): void => {
        for (const problem of validateJson(json(path), context.schemaIndex.resolveSchemaRef(ref), {
          registries: context.registries,
        })) {
          invalid.push(`${path} ${problem.path} ${problem.code}: ${problem.message}`);
        }
      };
      for (const name of BLOCK_NAMES) {
        check(`msm/${NAMESPACE}/block/${name}.json`, MSM_SCHEMA_REFS.blockDefinition);
      }
      expect(invalid).toEqual([]);
      const script = utf8.decode(files[`msm/${NAMESPACE}/script/workshop.js`] as Uint8Array);
      expect(script).not.toMatch(/\b(let|const|class)\s/);

      const modJson = json('fabric.mod.json') as {
        id: string;
        depends: Record<string, string>;
      };
      expect(modJson.id).toBe(NAMESPACE);
      expect(modJson.depends.msm_runtime).toBe(`>=${meta.msmVersion}`);
      const runtimePath = nestedRuntimePath(meta.msmVersion);
      expect(files[runtimePath]).toEqual(stubRuntimeJar);
      if (geckolib !== undefined) {
        // The camp archer (`auto`) draws with GeckoLib, nested; the crossbow archer with the runtime.
        expect(files[nestedGeckolibPath(geckolib)]).toEqual(stubGeckolibJar);
        expect(problems.filter((problem) => problem.severity === 'info')).toEqual([]);
      } else {
        expect(paths.filter((path) => path.startsWith('META-INF/jars/'))).toEqual([runtimePath]);
      }
    });

    describe('content jar', () => {
      const hashFile = join(fixturesRoot, target.id, 'sample-client-jar.sha256');
      const savedZone = process.env.TZ;
      afterAll(() => {
        expect(process.env.TZ).toBe(savedZone);
      });

      it('has the recorded SHA-256 in two time zones', async () => {
        const offsets: number[] = [];
        const hashes: string[] = [];
        for (const zone of TIME_ZONES) {
          await inTimeZone(zone, async () => {
            offsets.push(new Date(2000, 0, 1).getTimezoneOffset());
            hashes.push(sha256((await exportJar()).jar));
          });
        }
        expect(new Set(offsets).size).toBe(TIME_ZONES.length);
        expect(new Set(hashes).size).toBe(1);
        const actual = hashes[0] as string;
        if (update) {
          await mkdir(dirname(hashFile), { recursive: true });
          await writeFile(hashFile, `${actual}\n`);
        }
        const expected = (await readFile(hashFile, 'utf8')).trim();
        expect(actual).toBe(expected);
      });
    });

    const runtimeJarPath = process.env.MSM_RUNTIME_JAR;
    const geckolibJarPath = process.env.MSM_GECKOLIB_JAR;
    const outDir = process.env.MSM_SAMPLE_CLIENT_OUT;
    it.runIf(
      runtimeJarPath !== undefined &&
        outDir !== undefined &&
        bundle === selectedTarget() &&
        (geckolib === undefined || geckolibJarPath !== undefined),
    )(
      'writes the jar with the real runtime (and GeckoLib) for the headless server check',
      async () => {
        const fabric = target.fabric;
        if (fabric === undefined) throw new Error(`${target.id} has no Fabric facts`);
        const runtimeJar = new Uint8Array(await readFile(runtimeJarPath as string));
        const runtimeVersion = jarModVersion(runtimeJar);
        const realGeckolib =
          geckolib === undefined
            ? undefined
            : await geckolibJar(geckolibJarPath as string, geckolib);
        const { jar } = await exportJar({
          loadRuntimeJar: async () => runtimeJar,
          loadGeckolibJar: async () => realGeckolib ?? stubGeckolibJar,
          runtimeVersion,
        });
        await mkdir(outDir as string, { recursive: true });
        await writeFile(join(outDir as string, `${NAMESPACE}.jar`), jar);
        const facts = {
          expectBlocks: EXPECTED_BLOCKS,
          expectItems: EXPECTED_ITEMS,
          expectEntities: EXPECTED_ENTITIES,
          expectScripts: 1,
          fabricApi: fabric.api,
          ...(geckolib === undefined
            ? {}
            : {
                geckolib: {
                  fileName: geckolib.fileName,
                  sha512: geckolib.sha512,
                  url: geckolib.url,
                },
              }),
          java: target.java,
          loader: fabric.loader,
          minecraft: target.mcVersion,
          runtimeVersion,
        };
        await writeFile(
          join(outDir as string, 'fabric-facts.json'),
          `${JSON.stringify(facts, null, 2)}\n`,
        );
        const files = unzipSync(jar);
        expect(files[nestedRuntimePath(runtimeVersion)]).toEqual(runtimeJar);
        if (geckolib !== undefined) {
          expect(files[nestedGeckolibPath(geckolib)]).toEqual(realGeckolib);
        }
      },
      120_000,
    );
  },
);
