/**
 * The safety net of ADR 0156 D2 and D9: two kinds whose id spaces do not meet never write a file
 * at the same output path for the same id. One element of every built-in kind is lowered at one
 * id (`demo:x`) on every built-in target, from the kind's default data and from the data of each
 * of its templates; for every pair of kinds whose spaces do not meet, no output file is in common
 * (a file two kinds merge key by key, such as a language file, by key; a tag, which takes the
 * union of its values, not at all). Kinds holding `*` (the whole project, which clashes with
 * every kind anyway) are skipped and listed. Minecraft's own file kinds hold their registry
 * (B1242b); MSM's own kinds hold the spaces B1242g measured (`docs/reference/spikes/b1242g/`).
 *
 * Over core's clash fixture (`packages/core/test/fixtures/shared-ids/`, where an `msm:block`, a
 * recipe and a loot table share `demo:ruby_block`), the Fabric mod jar and the vanilla packs
 * export with no `lowering.conflict`; and the Java project eject keeps its field names unique in
 * every class when a block shares its name with a recipe and MSM's other kinds.
 */
import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createElement,
  type DirEntry,
  defaultKindRegistry,
  ElementKindRegistry,
  idSpacesOf,
  loadProject,
  type ProjectFileSystem,
  spacesMeet,
  utf8,
  WHOLE_PROJECT_SPACE,
} from '@msm/core';
import type {
  Element,
  ElementKind,
  Exporter,
  Json,
  OutputFile,
  Plugin,
  Project,
  TargetFacts,
} from '@msm/plugin-api';
import blocksItemsPlugin from '@msm/plugin-blocks-items';
import controlsPlugin from '@msm/plugin-controls';
import dataPackPlugin, {
  type AnyDataFolderKey,
  dataFolder,
  isVersionedDataFolder,
} from '@msm/plugin-datapack';
import entitiesPlugin from '@msm/plugin-entities';
import gamesPlugin from '@msm/plugin-games';
import libraryPlugin from '@msm/plugin-library';
import modelsAnimPlugin from '@msm/plugin-models-anim';
import resourcePackPlugin from '@msm/plugin-resourcepack';
import rulesPlugin from '@msm/plugin-rules';
import scriptingPlugin from '@msm/plugin-scripting';
import structuresPlugin from '@msm/plugin-structures';
import worldgenPlugin from '@msm/plugin-worldgen';
import { builtInTargets, type TargetBundle } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import {
  createFabricContentJarExporter,
  createJavaProjectExporter,
  createMemorySink,
  dataPackExporter,
  resourcePackExporter,
  runExport,
} from '../src/index';
import { indexesFor } from './helpers';

const plugins: readonly Plugin[] = [
  resourcePackPlugin,
  dataPackPlugin,
  structuresPlugin,
  worldgenPlugin,
  blocksItemsPlugin,
  entitiesPlugin,
  modelsAnimPlugin,
  scriptingPlugin,
  rulesPlugin,
  controlsPlugin,
  gamesPlugin,
  libraryPlugin,
];

/** The plugins whose `minecraft:*` kinds hold their registry (ADR 0156 D2). */
const MINECRAFT_FILE_PLUGINS = new Set([
  resourcePackPlugin.id,
  dataPackPlugin.id,
  structuresPlugin.id,
  worldgenPlugin.id,
]);

const ID = 'demo:x';

/**
 * The id spaces of MSM's own kinds (ADR 0156 D9, measured by B1242g: the registries
 * `msm_runtime` registers an element's id in and the Minecraft file kinds whose files the
 * element writes at its own id). `*` is the whole project: those kinds name things inside
 * commands (scoreboard objectives, teams, boss bars, functions) that no output path shows, or
 * belong to a brief that has not measured them yet.
 */
const MSM_SPACES: Readonly<Record<string, readonly string[]>> = {
  'msm:block': [
    'block',
    'item',
    'block_definition',
    'item_definition',
    'block_entity_type',
    'recipe_type',
    'recipe_serializer',
    'block_sound_set',
  ],
  'msm:item': ['item', 'item_definition', 'entity_type', 'recipe'],
  'msm:effect': ['mob_effect'],
  'msm:potion': ['potion'],
  'msm:particle': ['particle_type', 'particle'],
  'msm:creative_tab': ['creative_mode_tab'],
  'msm:fluid': ['fluid', 'block', 'block_definition', 'msm:bucket'],
  'msm:mod': ['msm:mod'],
  'msm:biome_addition': ['msm:biome_addition'],
  'msm:loot_addition': ['msm:loot_addition'],
  'msm:vanilla_block_rules': ['msm:vanilla_block_rules'],
  'msm:screen': ['msm:screen'],
  'msm:entity': ['entity_type', 'msm:bucket'],
  'msm:vehicle': ['entity_type', 'item', 'item_definition'],
  'msm:villager_profession': ['villager_profession', 'point_of_interest_type'],
  'msm:villager_type': ['villager_type'],
  'msm:geo_model': ['geo_model'],
  'msm:animation': ['animation'],
  'msm:script': ['msm:script'],
  'msm:command': ['msm:command'],
  'msm:game_rule': ['game_rule'],
  'msm:stat': ['custom_stat'],
  'msm:key_bind': ['msm:key_bind'],
  'msm:hud': ['msm:hud'],
  'msm:rules': ['*'],
  'msm:world_setup': ['*'],
  'msm:one_block': ['*'],
  'msm:team': ['*'],
  'msm:objective': ['*'],
  'msm:timer': ['*'],
  'msm:area': ['*'],
  'msm:game': ['*'],
  'msm:kit': ['*'],
  'msm:story': ['*'],
  'msm:main_lobby': ['*'],
  'msm:building': ['*'],
  'msm:world_design': ['*'],
};

const registry = new ElementKindRegistry();
const kinds: { kind: ElementKind; plugin: Plugin }[] = [];
for (const plugin of plugins) {
  for (const kind of plugin.contributes.elementKinds ?? []) {
    registry.register(kind);
    kinds.push({ kind, plugin });
  }
}
const spacesOf = (kindId: string) => idSpacesOf(registry, kindId);

/** The element's files, or none when lowering fails. */
async function lowered(kind: ElementKind, data: Json, target: TargetFacts): Promise<OutputFile[]> {
  try {
    return await kind.lower(createElement({ id: ID, kind: kind.id, data }), target);
  } catch {
    return [];
  }
}

/**
 * What two elements could both write, by layer: a file's path, or for a file merged key by key
 * (`merge: 'object'`, such as a language file) its path and each key.
 */
function placesOf(files: readonly OutputFile[]): string[] {
  const places: string[] = [];
  for (const file of files) {
    const contents = file.contents;
    if (
      file.merge === 'object' &&
      typeof contents === 'object' &&
      contents !== null &&
      !Array.isArray(contents) &&
      !(contents instanceof Uint8Array)
    ) {
      for (const key of Object.keys(contents)) places.push(`${file.layer} ${file.path}#${key}`);
    } else {
      places.push(`${file.layer} ${file.path}`);
    }
  }
  return places;
}

/**
 * The places one element of `kind` at {@link ID} writes on `target`, from the kind's default data
 * and from the data of each of its templates that supports the target.
 */
async function pathsOf(
  kind: ElementKind,
  target: TargetFacts,
): Promise<{ places: string[]; files: number }> {
  const fallback = kind.defaultDataFor === undefined ? kind.defaultData : undefined;
  const data = structuredClone(
    (kind.defaultDataFor !== undefined ? await kind.defaultDataFor(target) : fallback) ?? {},
  ) as Json;
  const own = await lowered(kind, data, target);
  const places = new Set(placesOf(own));
  let files = own.length;
  const [namespace, path] = ID.split(':') as [string, string];
  const templates = plugins
    .flatMap((plugin) => plugin.contributes.elementTemplates ?? [])
    .filter((entry) => entry.kind === kind.id && (entry.supports?.(target) ?? true));
  for (const template of templates) {
    let templateData: Json;
    try {
      templateData = await template.data({
        id: ID,
        namespace,
        path,
        projectNamespace: namespace,
        namespaces: [namespace],
        kindDefault: data,
        target,
      });
    } catch {
      continue;
    }
    const made = await lowered(kind, templateData, target);
    files += made.length;
    for (const place of placesOf(made)) places.add(place);
  }
  return { places: [...places].sort(), files };
}

describe('Minecraft’s own file kinds hold their registry (ADR 0156 D2)', () => {
  it('declares one space, the registry, on every minecraft: kind of the four plugins', () => {
    const minecraft = kinds.filter(
      ({ kind, plugin }) =>
        kind.id.startsWith('minecraft:') && MINECRAFT_FILE_PLUGINS.has(plugin.id),
    );
    expect(minecraft.length).toBeGreaterThan(80);
    for (const { kind } of minecraft) {
      expect(kind.idSpaces, kind.id).toEqual([kind.registry ?? defaultKindRegistry(kind.id)]);
    }
  });
});

describe('MSM’s own kinds hold the spaces they use (ADR 0156 D9)', () => {
  it('declares the measured spaces on each msm: kind, and none on the kinds holding `*`', () => {
    const own = kinds.filter(({ kind }) => !kind.id.startsWith('minecraft:'));
    expect(own.map(({ kind }) => kind.id).sort()).toEqual(Object.keys(MSM_SPACES).sort());
    for (const { kind } of own) {
      const expected = MSM_SPACES[kind.id];
      if (expected?.[0] === WHOLE_PROJECT_SPACE) expect(kind.idSpaces, kind.id).toBeUndefined();
      else expect(kind.idSpaces, kind.id).toEqual(expected);
    }
  });

  it('keeps kinds that share a registry or a derived id clashing', () => {
    const meet = (a: string, b: string) => spacesMeet(spacesOf(a), spacesOf(b));
    // Two entity types with one id crash the game.
    expect(meet('msm:entity', 'msm:vehicle')).toBe(true);
    expect(meet('msm:item', 'msm:entity')).toBe(true); // a boat is an entity type
    // A block, an item, a vehicle and a fluid all register items or blocks.
    expect(meet('msm:block', 'msm:item')).toBe(true);
    expect(meet('msm:block', 'msm:fluid')).toBe(true);
    expect(meet('msm:item', 'msm:vehicle')).toBe(true);
    expect(meet('msm:block', 'minecraft:block_definition')).toBe(true);
    expect(meet('msm:item', 'minecraft:item_definition')).toBe(true);
    expect(meet('msm:particle', 'minecraft:particle')).toBe(true);
    // A fluid's bucket and a mob's bucket are both the item `<id>_bucket`.
    expect(meet('msm:fluid', 'msm:entity')).toBe(true);
    // A boat item writes its recipe at its own id.
    expect(meet('msm:item', 'minecraft:recipe')).toBe(true);
  });

  it('lets a block, a mob or an effect share its name with a recipe, a loot table or a tag', () => {
    const meet = (a: string, b: string) => spacesMeet(spacesOf(a), spacesOf(b));
    for (const own of ['msm:block', 'msm:entity', 'msm:effect', 'msm:potion']) {
      for (const minecraft of [
        'minecraft:recipe',
        'minecraft:loot_table',
        'minecraft:tag/block',
        'minecraft:tag/item',
        'minecraft:advancement',
      ]) {
        expect(meet(own, minecraft), `${own} and ${minecraft}`).toBe(false);
      }
    }
    expect(meet('msm:item', 'minecraft:loot_table')).toBe(false);
    expect(meet('msm:entity', 'msm:geo_model')).toBe(false);
    expect(meet('msm:block', 'msm:entity')).toBe(false);
  });
});

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle.target] as const))(
  'one element of every kind at one id on %s',
  (_id, target) => {
    it('writes no output file (or key of a merged file) of two kinds whose spaces do not meet', async () => {
      const skipped: string[] = [];
      const paths = new Map<string, string[]>();
      const silent: string[] = [];
      for (const { kind } of kinds) {
        if (spacesOf(kind.id).includes(WHOLE_PROJECT_SPACE)) {
          skipped.push(kind.id);
          continue;
        }
        const { places, files } = await pathsOf(kind, target);
        paths.set(kind.id, places);
        // A kind of a folder the target's game does not read writes nothing there by design
        // (ADR 0158 A4; `datapack.not-in-this-version` says why): not counted as silent.
        const folder = kind.id.replace(/^minecraft:(tag\/)?/, '') as AnyDataFolderKey;
        const absent = isVersionedDataFolder(folder) && dataFolder(target, folder) === undefined;
        if (files === 0 && !absent) silent.push(kind.id);
      }
      // Kinds holding `*` clash with every kind, so they never share an id: skipped and listed.
      expect(skipped.sort()).toEqual(
        Object.keys(MSM_SPACES)
          .filter((id) => MSM_SPACES[id]?.[0] === WHOLE_PROJECT_SPACE)
          .sort(),
      );
      console.info(`Kinds holding * (skipped, ${skipped.length}): ${skipped.join(', ')}`);

      const shared: string[] = [];
      const entries = [...paths];
      for (let i = 0; i < entries.length; i++) {
        const [a, aPlaces] = entries[i] as [string, string[]];
        for (let j = i + 1; j < entries.length; j++) {
          const [b, bPlaces] = entries[j] as [string, string[]];
          if (spacesMeet(spacesOf(a), spacesOf(b))) continue;
          for (const place of aPlaces)
            if (bPlaces.includes(place)) shared.push(`${a} and ${b}: ${place}`);
        }
      }
      expect(shared).toEqual([]);
      // Nearly every kind writes something, so the check above is not empty.
      expect(silent.length).toBeLessThan(paths.size / 10);
    });
  },
);

const FIXTURE = fileURLToPath(new URL('../../core/test/fixtures/shared-ids/', import.meta.url));

const readOnly = async (): Promise<never> => {
  throw new Error('The clash fixture is read only.');
};

/** Core's clash fixture as a read-only project folder. */
function fixtureFs(root: string): ProjectFileSystem {
  const resolve = (path: string) => join(root, ...path.split('/'));
  return {
    readFile: async (path) => new Uint8Array(await readFile(resolve(path))),
    async readDir(path) {
      const entries = await readdir(resolve(path), { withFileTypes: true });
      return entries
        .filter((entry) => entry.isFile() || entry.isDirectory())
        .map(
          (entry): DirEntry => ({
            name: entry.name,
            kind: entry.isDirectory() ? 'directory' : 'file',
          }),
        );
    },
    exists: async (path) =>
      stat(resolve(path)).then(
        () => true,
        () => false,
      ),
    writeFile: readOnly,
    mkdirp: readOnly,
    remove: readOnly,
  };
}

const meta = { msmVersion: '0.1.0', plugins: plugins.map((plugin) => plugin.id) };
const noAsset = async (): Promise<Uint8Array> => {
  throw new Error('The clash fixture has no assets.');
};

/** Exports `project` with `exporter` on `bundle`'s target. */
async function exportWith(
  bundle: TargetBundle,
  project: Project,
  exporter: Exporter,
  options: Record<string, Json> = {},
) {
  const { schemaIndex, registries } = await indexesFor(bundle);
  const sink = createMemorySink();
  const report = await runExport({
    project,
    registry,
    target: bundle.target,
    schemaIndex,
    registries,
    exporter,
    sink,
    readAsset: noAsset,
    meta,
    options,
  });
  return { report, files: sink.files() };
}

const CONFLICTS = new Set(['lowering.conflict', 'lowering.merge-conflict', 'element.duplicate-id']);

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle] as const))(
  'core’s clash fixture with an msm:block, a recipe and a loot table of one name on %s',
  (_id, bundle) => {
    it('loads every element and exports the mod jar and the vanilla packs with no conflict', async () => {
      const { project, problems } = await loadProject(fixtureFs(FIXTURE), registry);
      expect(problems).toEqual([]);
      const holders = project.namespaces
        .flatMap((namespace) => namespace.elements)
        .filter((element) => element.id === 'demo:ruby_block')
        .map((element) => element.kind);
      expect(holders).toEqual(['minecraft:loot_table', 'minecraft:recipe', 'msm:block']);

      const jar = await exportWith(
        bundle,
        project,
        createFabricContentJarExporter({ loadRuntimeJar: async () => utf8.encode('PK stub') }),
        { separateRuntime: true },
      );
      expect(jar.report.problems.filter((problem) => CONFLICTS.has(problem.code))).toEqual([]);
      expect(jar.report.ok).toBe(true);
      const jarPaths = [...jar.files.keys()];
      for (const path of [
        'msm/demo/block/ruby_block.json',
        `assets/demo/${bundle.target.folders.resource.block_definition}/ruby_block.json`,
        `data/demo/${bundle.target.folders.data.recipe}/ruby_block.json`,
        `data/demo/${bundle.target.folders.data.loot_table}/ruby_block.json`,
        `data/demo/${bundle.target.folders.data.loot_table}/blocks/ruby_block.json`,
      ]) {
        expect(
          jarPaths.some((entry) => entry.endsWith(path)),
          path,
        ).toBe(true);
      }

      for (const exporter of [resourcePackExporter, dataPackExporter]) {
        const pack = await exportWith(bundle, project, exporter);
        expect(
          pack.report.problems.filter((problem) => CONFLICTS.has(problem.code)),
          exporter.id,
        ).toEqual([]);
        expect(pack.report.ok, exporter.id).toBe(true);
      }
    });
  },
);

/**
 * The fields a Java source declares: `static` fields by class body text, as `<NAME>`. Generated
 * classes hold one registered thing a field.
 */
function staticFields(source: string): string[] {
  const fields: string[] = [];
  const pattern =
    /^\s*(?:public |private |protected )?static (?:final )?[\w.<>?, [\]]+? ([A-Za-z_][A-Za-z0-9_]*)\s*(?:=|;)/gm;
  for (const match of source.matchAll(pattern)) fields.push(match[1] as string);
  return fields;
}

/** MSM's own kinds whose things the eject writes as Java, besides the block. */
const EJECTED_SHARERS = [
  'msm:effect',
  'msm:potion',
  'msm:particle',
  'msm:creative_tab',
  'msm:stat',
  'msm:game_rule',
  'msm:command',
  'msm:entity',
] as const;

describe.each(
  builtInTargets
    .filter((bundle) => bundle.target.javaProject !== undefined || bundle.target.loadJavaProject)
    .map((bundle) => [bundle.target.id, bundle] as const),
)('the Java project eject on %s', (_id, bundle) => {
  it('keeps field names unique in every class when a block shares its name', async () => {
    const element = async (kindId: string, data?: Json): Promise<Element> => {
      const kind = registry.get(kindId) as ElementKind;
      const fallback =
        kind.defaultDataFor === undefined
          ? kind.defaultData
          : await kind.defaultDataFor(bundle.target);
      return createElement({
        id: 'demo:ruby',
        kind: kindId,
        data: structuredClone(data ?? fallback ?? {}) as Json,
      });
    };
    const elements = [
      await element('msm:block'),
      await element('minecraft:recipe', {
        type: 'minecraft:crafting_shapeless',
        ingredients: ['minecraft:emerald'],
        result: { id: 'demo:ruby' },
      }),
      await element('minecraft:loot_table', {
        pools: [{ rolls: 1, entries: [{ type: 'minecraft:item', name: 'demo:ruby' }] }],
      }),
      ...(await Promise.all(EJECTED_SHARERS.map((kindId) => element(kindId)))),
      await element('msm:villager_type', { format: 1, biomes: ['minecraft:plains'] }),
    ];
    const project: Project = {
      formatVersion: 1,
      name: 'Shared names',
      namespaces: [{ name: 'demo', elements, assets: [] }],
      targets: [bundle.target.id],
      plugins: plugins.map((plugin) => plugin.id),
      settings: {},
    };
    const { report, files } = await exportWith(bundle, project, createJavaProjectExporter());
    expect(report.problems.filter((problem) => problem.severity === 'error')).toEqual([]);
    // No two things write one file of the project.
    expect(new Set(report.files).size).toBe(report.files.length);
    const sources = [...files].filter(([path]) => path.endsWith('.java'));
    expect(sources.length).toBeGreaterThan(1);
    const repeated: string[] = [];
    let seen = 0;
    for (const [path, bytes] of sources) {
      const fields = staticFields(utf8.decode(bytes));
      seen += fields.length;
      const once = new Set<string>();
      for (const field of fields) {
        if (once.has(field)) repeated.push(`${path}: ${field}`);
        once.add(field);
      }
    }
    expect(repeated).toEqual([]);
    // The block, its item and the others each have their field: the check above is not empty.
    expect(seen).toBeGreaterThan(EJECTED_SHARERS.length);
  });
});
