import { readFile } from 'node:fs/promises';
import type { DataFormName, Json, OutputFile } from '@msm/plugin-api';
import { createSchemaIndex, isVersionInRange, parseVanillaMcdocSymbols } from '@msm/schemas';
import { describe, expect, it } from 'vitest';
import { target } from '../src/index';

async function readJson(relative: string): Promise<Record<string, unknown>> {
  const text = await readFile(new URL(relative, import.meta.url), 'utf8');
  return JSON.parse(text) as Record<string, unknown>;
}

describe('target mc-1.21.11', () => {
  it('is a release target of the older line (ADR 0158 D3)', () => {
    expect(target.channel).toBe('release');
    expect(target.support).toBe('older');
    expect(target.previous).toBeUndefined();
    expect(target.java).toBe(21);
  });

  it('leaves out the facts measured on 26.x only (ADR 0158 A1)', () => {
    for (const key of [
      'geckolib',
      'paper',
      'redstone',
      'client',
      'placeTemplate',
      'javaProject',
      'loadJavaProject',
      'loadPreviewFacts',
      'loadBuildingFacts',
      'loadConversionFacts',
      'loadBedrockAddonFacts',
      'changes',
      'loadChanges',
    ] as const)
      expect(target[key], key).toBeUndefined();
    // Moving a mod both ways (B1381): the older end of the chain gives both hooks.
    expect(typeof target.migrateFrom).toBe('function');
    expect(typeof target.migrateTo).toBe('function');
    expect(target.worldgen.designer).toBeUndefined();
    expect(target.gameRules?.defaults).toBeUndefined();
    expect(target.items?.dispenseBehaviours).toBeUndefined();
  });

  it('has Fabric facts and no GeckoLib (ADR 0158 D2, A7; B1382)', () => {
    expect(target.fabric?.loader).toBe('0.20.1');
    expect(target.fabric?.api).toBe(`0.141.7+${target.mcVersion}`);
    expect(target.fabric?.minecraftDependency).toBe(`~${target.mcVersion}`);
    expect(target.fabric?.apiModrinth?.fileName).toBe(`fabric-api-${target.fabric?.api}.jar`);
    expect(target.geckolib).toBeUndefined();
  });

  it('derives its id from the Minecraft version', () => {
    expect(target.id).toBe(`mc-${target.mcVersion}`);
  });

  it('pins vanilla-mcdoc to a full commit sha', () => {
    expect(target.mcdocRef).toMatch(/^[0-9a-f]{40}$/);
  });

  it('matches the vendored vanilla-mcdoc ref', async () => {
    const source = await readJson('../vendor/vanilla-mcdoc/SOURCE.json');
    expect(source.ref).toBe(target.mcdocRef);
    const symbols = await readJson('../vendor/vanilla-mcdoc/symbols.json');
    expect(symbols.ref).toBe(target.mcdocRef);
  });

  it('matches the vendored mcmeta refs', async () => {
    const source = await readJson('../vendor/mcmeta/SOURCE.json');
    const refs = source.refs as { summary: string; registries: string };
    expect(refs.summary).toBe(`${target.mcmetaRef}-summary`);
    expect(refs.registries).toBe(`${target.mcmetaRef}-registries`);
  });

  it('names every resource pack folder', () => {
    expect(target.folders.resource).toEqual({
      model: 'models',
      block_definition: 'blockstates',
      item_definition: 'items',
      lang: 'lang',
      sounds_file: 'sounds.json',
      textures: 'textures',
      atlases: 'atlases',
      font: 'font',
    });
    for (const name of Object.values(target.folders.resource)) {
      expect(name).toMatch(/^[a-z_]+(\.json)?$/);
    }
  });

  it('names every data pack folder as a single path segment', () => {
    expect(target.folders.data).toEqual({
      recipe: 'recipe',
      loot_table: 'loot_table',
      advancement: 'advancement',
      predicate: 'predicate',
      item_modifier: 'item_modifier',
      function: 'function',
      tags: 'tags',
      enchantment: 'enchantment',
      damage_type: 'damage_type',
      dimension_type: 'dimension_type',
      chat_type: 'chat_type',
      jukebox_song: 'jukebox_song',
      banner_pattern: 'banner_pattern',
      painting_variant: 'painting_variant',
      trim_material: 'trim_material',
      trim_pattern: 'trim_pattern',
      dialog: 'dialog',
      structure: 'structure',
      dimension: 'dimension',
      worldgen: 'worldgen',
      villager_trade: 'villager_trade',
      trade_set: 'trade_set',
      wolf_variant: 'wolf_variant',
      cat_variant: 'cat_variant',
      pig_variant: 'pig_variant',
      cow_variant: 'cow_variant',
      chicken_variant: 'chicken_variant',
      frog_variant: 'frog_variant',
      zombie_nautilus_variant: 'zombie_nautilus_variant',
      wolf_sound_variant: 'wolf_sound_variant',
      cat_sound_variant: 'cat_sound_variant',
      pig_sound_variant: 'pig_sound_variant',
      cow_sound_variant: 'cow_sound_variant',
      chicken_sound_variant: 'chicken_sound_variant',
      instrument: 'instrument',
      enchantment_provider: 'enchantment_provider',
      trial_spawner: 'trial_spawner',
      timeline: 'timeline',
      world_clock: 'world_clock',
      decorated_pot_pattern: 'decorated_pot_pattern',
      block_transformer: 'block_transformer',
      test_environment: 'test_environment',
      test_instance: 'test_instance',
      sulfur_cube_archetype: 'sulfur_cube_archetype',
      context_int_provider: 'context_int_provider',
      context_float_provider: 'context_float_provider',
    });
    for (const name of Object.values(target.folders.data)) {
      expect(name).not.toBe('');
      expect(name).not.toContain('/');
      expect(name).not.toContain('\\');
      expect(name).not.toMatch(/^\.\.?$/);
      expect(name).toMatch(/^[a-z0-9_.-]+$/);
    }
  });

  it('lists the nine vanilla armour materials, each a vanilla equipment asset', async () => {
    const registries = (await readJson('../vendor/mcmeta/registries.json')) as Record<
      string,
      string[]
    >;
    expect(target.items?.armorMaterials).toEqual([
      'leather',
      'copper',
      'chainmail',
      'iron',
      'gold',
      'diamond',
      'turtle_scute',
      'netherite',
      'armadillo_scute',
    ]);
    for (const name of target.items?.armorMaterials ?? []) {
      expect(registries.equipment).toContain(name);
    }
  });

  it('lists the projectile items and the saddle tag (ADR 0070 D7, ADR 0071 D4)', () => {
    expect(target.entities?.projectileItems).toEqual([
      'minecraft:arrow',
      'minecraft:tipped_arrow',
      'minecraft:spectral_arrow',
      'minecraft:snowball',
      'minecraft:egg',
      'minecraft:blue_egg',
      'minecraft:brown_egg',
      'minecraft:experience_bottle',
      'minecraft:fire_charge',
      'minecraft:firework_rocket',
      'minecraft:splash_potion',
      'minecraft:lingering_potion',
      'minecraft:trident',
      'minecraft:wind_charge',
    ]);
    expect(target.entities?.saddleTag).toBe('minecraft:can_equip_saddle');
  });

  it('lists the container sounds and machine recipe types (ADR 0074 D7, ADR 0075 D7)', async () => {
    const registries = (await readJson('../vendor/mcmeta/registries.json')) as Record<
      string,
      string[]
    >;
    expect(target.blocks?.containerSounds).toEqual({
      open: 'minecraft:block.barrel.open',
      close: 'minecraft:block.barrel.close',
    });
    expect(target.blocks?.machineRecipeTypes).toEqual([
      'minecraft:smelting',
      'minecraft:blasting',
      'minecraft:smoking',
      'minecraft:campfire_cooking',
    ]);
    const sounds = target.blocks?.containerSounds;
    for (const id of [sounds?.open, sounds?.close]) {
      expect(registries.sound_event, id).toContain(id?.slice('minecraft:'.length));
    }
    for (const id of target.blocks?.machineRecipeTypes ?? []) {
      expect(registries.recipe_type, id).toContain(id.slice('minecraft:'.length));
    }
  });

  it('lists the portal sounds and particle (ADR 0077 D7)', async () => {
    const registries = (await readJson('../vendor/mcmeta/registries.json')) as Record<
      string,
      string[]
    >;
    const portal = target.blocks?.portal;
    expect(portal).toEqual({
      ambientSound: 'minecraft:block.portal.ambient',
      travelSound: 'minecraft:block.portal.travel',
      triggerSound: 'minecraft:block.portal.trigger',
      particle: 'minecraft:portal',
    });
    for (const id of [portal?.ambientSound, portal?.travelSound, portal?.triggerSound]) {
      expect(registries.sound_event, id).toContain(id?.slice('minecraft:'.length));
    }
    expect(registries.particle_type).toContain(portal?.particle.slice('minecraft:'.length));
  });

  it('names no compost provider: 1.21.11 has no context_int_provider registry (ADR 0060 D4)', async () => {
    const registries = (await readJson('../vendor/mcmeta/registries.json')) as Record<
      string,
      string[]
    >;
    expect(registries.context_int_provider).toBeUndefined();
    expect(target.items?.compostProviders).toBeUndefined();
  });

  it('reads none of the fifteen versioned data folders, and lacks each one (ADR 0158 A4)', async () => {
    const registries = (await readJson('../vendor/mcmeta/registries.json')) as Record<
      string,
      string[]
    >;
    const files = Object.keys(
      ((await readJson('../vendor/mcmeta/files.json')).files ?? {}) as Record<string, string>,
    );
    expect(target.folders.dataSince).toBeUndefined();
    for (const key of [
      'villager_trade',
      'trade_set',
      'cat_sound_variant',
      'pig_sound_variant',
      'cow_sound_variant',
      'chicken_sound_variant',
      'world_clock',
      'block_transformer',
      'sulfur_cube_archetype',
      'context_int_provider',
      'context_float_provider',
      'worldgen/block_state_provider',
      'worldgen/material_condition',
      'worldgen/material_rule',
      'dispense_behavior',
    ]) {
      // The surface rule's conditions and rules are code registries of their types here (26.x
      // names those `*_type`), so only their folders are missing.
      if (key !== 'worldgen/material_condition' && key !== 'worldgen/material_rule')
        expect(registries[key], key).toBeUndefined();
      expect(
        files.some((path) => path.startsWith(`data/minecraft/${key}/`)),
        key,
      ).toBe(false);
    }
    // A built-in registry of 24 patterns here, with no folder: data packs cannot add one.
    expect(registries.decorated_pot_pattern).toHaveLength(24);
    expect(files.some((path) => path.startsWith('data/minecraft/decorated_pot_pattern/'))).toBe(
      false,
    );
  });

  it('renames the two world generation folders and their tag folders (ADR 0158 A4)', async () => {
    const registries = (await readJson('../vendor/mcmeta/registries.json')) as Record<
      string,
      string[]
    >;
    const files = Object.keys(
      ((await readJson('../vendor/mcmeta/files.json')).files ?? {}) as Record<string, string>,
    );
    expect(target.folders.dataRenamed).toEqual({
      'worldgen/feature': 'worldgen/configured_feature',
      'worldgen/carver': 'worldgen/configured_carver',
      'tags/worldgen/feature': 'tags/worldgen/configured_feature',
      'tags/worldgen/carver': 'tags/worldgen/configured_carver',
    });
    for (const [from, to] of Object.entries(target.folders.dataRenamed ?? {})) {
      // The new name is a registry of this version (its tag folder the registry's), holding
      // vanilla's own files where it has any; the old name holds none.
      expect(registries[to.replace(/^tags\//, '')], to).toBeDefined();
      expect(
        files.some((path) => path.startsWith(`data/minecraft/${from}/`)),
        from,
      ).toBe(false);
      if (!to.startsWith('tags/'))
        expect(
          files.some((path) => path.startsWith(`data/minecraft/${to}/`)),
          to,
        ).toBe(true);
    }
    // `worldgen/feature` and `worldgen/carver` are this version's registries of feature and
    // carver types, not of configured ones.
    expect(registries['worldgen/feature']).toContain('ore');
    expect(registries['worldgen/configured_feature']).toContain('ore_iron');
  });

  it('maps the data kinds sweep 2 keys it has to registry folders world data loads (ADR 0106 D1)', async () => {
    const registries = (await readJson('../vendor/mcmeta/registries.json')) as Record<
      string,
      string[]
    >;
    for (const key of ['test_environment', 'test_instance'] as const) {
      expect(target.folders.data[key]).toBe(key);
      expect(registries[key]?.length, key).toBeGreaterThan(0);
      expect(target.dev?.worldDataFolders, key).toContain(target.folders.data[key]);
    }
    for (const key of [
      'decorated_pot_pattern',
      'block_transformer',
      'sulfur_cube_archetype',
      'context_int_provider',
      'context_float_provider',
    ] as const) {
      expect(target.dev?.worldDataFolders, key).not.toContain(target.folders.data[key]);
    }
  });

  it('maps the data kinds sweep keys it has to registry folders (ADR 0064 D5)', async () => {
    const keys = [
      'wolf_variant',
      'cat_variant',
      'pig_variant',
      'cow_variant',
      'chicken_variant',
      'frog_variant',
      'zombie_nautilus_variant',
      'wolf_sound_variant',
      'instrument',
      'enchantment_provider',
      'trial_spawner',
      'timeline',
    ] as const;
    const registries = (await readJson('../vendor/mcmeta/registries.json')) as Record<
      string,
      string[]
    >;
    for (const key of keys) {
      expect(target.folders.data[key]).toBe(key);
      expect(registries[key]?.length, key).toBeGreaterThan(0);
    }
  });

  it('matches the vendored mcmeta data version', async () => {
    const version = await readJson('../vendor/mcmeta/version.json');
    expect(target.dataVersion).toBe(version.data_version);
    expect(Number.isInteger(target.dataVersion)).toBe(true);
  });

  it('lists the dimension height bounds of the vendored mcdoc (ADR 0100 D5)', async () => {
    type Range = { min: number; max: number };
    type Field = {
      key?: string;
      type: {
        valueRange?: Range;
        attributes?: { name: string; value?: { value?: { value?: unknown } } }[];
      };
    };
    const symbols = (await readJson('../vendor/vanilla-mcdoc/symbols.json')) as {
      mcdoc: Record<string, { fields: Field[] }>;
    };
    const fields = symbols.mcdoc['::java::data::worldgen::dimension::DimensionType']?.fields ?? [];
    const field = (key: string): Field['type'] => {
      const found = fields.find((entry) => entry.key === key);
      if (found === undefined) throw new Error(`no ${key}`);
      return found.type;
    };
    const divisor = (type: Field['type']): unknown =>
      type.attributes?.find((entry) => entry.name === 'divisible_by')?.value?.value?.value;
    const facts = target.worldgen.dimensionHeight;
    expect(facts).toEqual({ minY: -2032, maxY: 2031, step: 16 });
    if (facts === undefined) return;
    expect(field('min_y').valueRange?.min).toBe(facts.minY);
    expect(field('min_y').valueRange?.max).toBe(facts.maxY);
    expect(field('height').valueRange?.min).toBe(facts.step);
    expect(field('height').valueRange?.max).toBe(facts.maxY - facts.minY + 1);
    expect(divisor(field('min_y'))).toBe(facts.step);
    expect(divisor(field('height'))).toBe(facts.step);
  });

  it('lists every environment attribute of the vendored registries (ADR 0100 D5)', async () => {
    const registries = (await readJson('../vendor/mcmeta/registries.json')) as Record<
      string,
      string[]
    >;
    const expected = (registries.environment_attribute ?? []).map((id) => `minecraft:${id}`).sort();
    expect(target.worldgen.environmentAttributes).toEqual(expected);
    expect(target.worldgen.environmentAttributes).toHaveLength(45);
    expect(target.worldgen.environmentAttributes).not.toContain(
      'minecraft:gameplay/natural_mob_spawns',
    );
  });

  it('lists the fluid model and tags of this version (ADR 0099 D4)', async () => {
    const registries = (await readJson('../vendor/mcmeta/registries.json')) as Record<
      string,
      string[]
    >;
    // Two fluids per liquid: the flowing ids are registered and in the vanilla tags' members.
    expect(target.blocks?.fluidModel).toBe('two_fluids');
    expect(registries.fluid).toEqual(['empty', 'flowing_lava', 'flowing_water', 'lava', 'water']);
    expect(target.blocks?.fluidTags).toEqual({
      water: ['minecraft:water'],
      lava: ['minecraft:lava'],
    });
    expect(registries['tag/fluid']).not.toContain('swimmable');
  });

  it('lists the block sound names and model of this version (ADR 0105 D5)', async () => {
    const registries = (await readJson('../vendor/mcmeta/registries.json')) as Record<
      string,
      string[]
    >;
    const soundTypes = target.blocks?.soundTypes ?? [];
    expect(soundTypes).toEqual([...new Set(soundTypes)].sort());
    expect(target.blocks?.soundModel).toBe('sound_type');
    // No `block_sound_set` registry on 1.21.11; the names are the `SoundType` constants (the
    // jar test in `all/test/block-facts.test.ts` reads them).
    expect(registries.block_sound_set).toBeUndefined();
    expect(target.dev?.worldDataFolders).not.toContain('block_sound_set');
    expect(soundTypes).toHaveLength(123);
    for (const name of ['stone', 'wood', 'amethyst', 'twisting_vines', 'empty']) {
      expect(soundTypes, name).toContain(name);
    } // The runtime builds a block's own `SoundType`, filling events from `sound_type` itself.
    expect(target.blocks?.soundSetEvents).toBeUndefined();
  });

  it("lists vanilla's block pairs over registered blocks (ADR 0105 D4, D5)", async () => {
    const registries = (await readJson('../vendor/mcmeta/registries.json')) as Record<
      string,
      string[]
    >;
    const blocks = new Set((registries.block ?? []).map((name) => `minecraft:${name}`));
    const pairs: Readonly<Record<string, Readonly<Record<string, string>>>> | undefined =
      target.blocks?.vanillaPairs === undefined ? undefined : { ...target.blocks.vanillaPairs };
    expect(pairs).toBeDefined();
    const sizes = Object.fromEntries(
      Object.entries(pairs ?? {}).map(([kind, map]) => [kind, Object.keys(map).length]),
    );
    // Read on 2026-12-16 by calling the game's own maps (`AxeItem`, `ShovelItem`, `HoeItem`,
    // `HoneycombItem`, `WeatheringCopper`) on 1.21.11: no poplar wood on this version.
    expect(sizes).toEqual({ strip: 23, flatten: 6, till: 5, wax: 60, age: 45 });
    for (const [kind, map] of Object.entries(pairs ?? {})) {
      const entries = Object.entries(map);
      expect(Object.keys(map), kind).toEqual(Object.keys(map).sort());
      for (const [from, into] of entries) {
        expect(blocks.has(from), `${kind} ${from}`).toBe(true);
        expect(blocks.has(into), `${kind} ${into}`).toBe(true);
        expect(from, kind).not.toBe(into);
      }
    }
    // Waxing and ageing are one-to-one: the axe's wax-off and scrape rules are their reverse.
    for (const kind of ['wax', 'age'] as const) {
      const into = Object.values(pairs?.[kind] ?? {});
      expect(new Set(into).size, kind).toBe(into.length);
    }
    expect(target.blocks?.vanillaPairs?.strip['minecraft:oak_log']).toBe(
      'minecraft:stripped_oak_log',
    );
    expect(target.blocks?.vanillaPairs?.flatten['minecraft:grass_block']).toBe(
      'minecraft:dirt_path',
    );
    expect(target.blocks?.vanillaPairs?.till['minecraft:coarse_dirt']).toBe('minecraft:dirt');
    expect(target.blocks?.vanillaPairs?.wax['minecraft:copper_block']).toBe(
      'minecraft:waxed_copper_block',
    );
    expect(target.blocks?.vanillaPairs?.age['minecraft:copper_block']).toBe(
      'minecraft:exposed_copper',
    );
  });

  it('names no plant soil or stem tags: 1.21.11 has none of them (ADR 0103 D5)', async () => {
    const registries = (await readJson('../vendor/mcmeta/registries.json')) as Record<
      string,
      string[]
    >;
    expect(target.blocks?.plantSoils).toBeUndefined();
    expect(target.blocks?.stemTags).toBeUndefined();
    for (const tag of [
      'supports_sugar_cane',
      'supports_cactus',
      'supports_bamboo',
      'supports_big_dripleaf',
      'supports_small_dripleaf',
      'cannot_support_kelp',
      'supports_melon_stem',
    ]) {
      expect(registries['tag/block'], tag).not.toContain(tag);
    }
  });

  it('lists the points of interest of this version and no trade sets (ADR 0098 D2, D5)', async () => {
    const registries = (await readJson('../vendor/mcmeta/registries.json')) as Record<
      string,
      string[]
    >;
    expect(target.entities?.vanillaTradeSets).toBeUndefined();
    expect(registries.trade_set).toBeUndefined();
    expect(registries.point_of_interest_type).toHaveLength(21);
    expect(Object.keys(target.entities?.vanillaJobSites ?? {})).toEqual(
      (registries.point_of_interest_type ?? []).map((id) => `minecraft:${id}`),
    );
    expect(target.entities?.vanillaJobSites?.['minecraft:librarian']).toEqual([
      'minecraft:lectern',
    ]);
    expect(target.entities?.vanillaJobSites?.['minecraft:home']).toHaveLength(16);
  });

  it('lists the feature decoration steps in the vendored mcdoc order', async () => {
    const symbols = (await readJson('../vendor/vanilla-mcdoc/symbols.json')) as {
      mcdoc: Record<string, { kind: string; values?: { value: unknown }[] }>;
    };
    const step = symbols.mcdoc['::java::data::worldgen::DecorationStep'];
    expect(step?.kind).toBe('enum');
    expect(target.worldgen.featureSteps).toEqual(step?.values?.map((entry) => entry.value));
    expect(target.worldgen.featureSteps).toHaveLength(11);
  });

  it('names no biome attributes: the spawns are no attribute on 1.21.11 (ADR 0100 D5)', async () => {
    const registries = (await readJson('../vendor/mcmeta/registries.json')) as Record<
      string,
      string[]
    >;
    // The colours are attributes here, but `BiomeAttributeFacts.naturalMobSpawns` has none to
    // name: a biome's spawns are its own `spawners` and `spawn_costs` fields.
    expect(target.worldgen.biomeAttributes).toBeUndefined();
    expect(registries.environment_attribute).toContain('visual/sky_color');
    expect(registries.environment_attribute).not.toContain('gameplay/natural_mob_spawns');
  });

  it('lists the data components that name data pack registry entries, as the mcdoc does', async () => {
    const symbols = (await readJson('../vendor/vanilla-mcdoc/symbols.json')) as {
      mcdoc: Record<string, unknown>;
      'mcdoc/dispatcher': Record<string, Record<string, unknown>>;
    };
    // The game's data pack (dynamic) registries a data component can name (ADR 0050).
    // On 1.21.11 the decorated pot patterns are a built-in registry, and the block transformers
    // and the cat, chicken, cow and pig sound variants do not exist.
    const dataPack = new Set([
      'banner_pattern',
      'cat_variant',
      'chicken_variant',
      'cow_variant',
      'damage_type',
      'enchantment',
      'frog_variant',
      'instrument',
      'jukebox_song',
      'painting_variant',
      'pig_variant',
      'trim_material',
      'trim_pattern',
      'wolf_sound_variant',
      'wolf_variant',
      'zombie_nautilus_variant',
    ]);
    type Node = Record<string, unknown>;
    const attribute = (node: Node, name: string): Node | undefined =>
      (node.attributes as Node[] | undefined)?.find((entry) => entry.name === name)?.value as
        | Node
        | undefined;
    const literal = (value: Node | undefined): unknown =>
      value?.kind === 'literal' ? (value.value as Node).value : undefined;
    const registriesOf = (node: unknown, seen: Set<string>, out: Set<string>): void => {
      if (Array.isArray(node)) {
        for (const entry of node) registriesOf(entry, seen, out);
        return;
      }
      if (typeof node !== 'object' || node === null) return;
      const value = node as Node;
      // Only what this version has: a node gated out of 1.21.11 names nothing here.
      const gate = (name: string): string | undefined => {
        const found = literal(attribute(value, name));
        return typeof found === 'string' ? found : undefined;
      };
      if (!isVersionInRange(target.mcVersion, gate('since'), gate('until'))) return;
      const id = attribute(value, 'id');
      const named =
        id?.kind === 'tree' ? literal((id.values as Record<string, Node>).registry) : literal(id);
      if (typeof named === 'string') out.add(named);
      if (value.kind === 'reference') {
        const path = value.path as string;
        if (seen.has(path)) return;
        seen.add(path);
        registriesOf(symbols.mcdoc[path], seen, out);
        return;
      }
      for (const [key, child] of Object.entries(value)) {
        if (key !== 'attributes') registriesOf(child, seen, out);
      }
    };
    const components = symbols['mcdoc/dispatcher']['minecraft:data_component'] ?? {};
    const keys = createSchemaIndex(parseVanillaMcdocSymbols(symbols), {
      mcVersion: target.mcVersion,
    }).dispatcherKeys('minecraft:data_component');
    const derived = Object.entries(components)
      .filter(([id, schema]) => {
        if (!keys.includes(id)) return false;
        const out = new Set<string>();
        registriesOf(schema, new Set(), out);
        return [...out].some((registry) => dataPack.has(registry));
      })
      .map(([id]) => id)
      .sort();
    expect(target.items?.dataPackComponents).toEqual(derived);
  });
  it('has the vanilla tool numbers for every tier and tool type', () => {
    const tools = target.items?.vanillaTools ?? {};
    const tiers = ['wooden', 'stone', 'copper', 'iron', 'golden', 'diamond', 'netherite'];
    expect(Object.keys(tools)).toEqual(tiers);
    for (const tier of tiers) {
      expect(Object.keys(tools[tier] ?? {})).toEqual([
        'sword',
        'pickaxe',
        'axe',
        'shovel',
        'hoe',
        'spear',
      ]);
    }
    expect(tools.iron?.sword).toEqual({
      attackDamage: 6,
      attackSpeed: 1.6,
      durability: 250,
      enchantability: 14,
    });
    expect(tools.diamond?.pickaxe?.miningSpeed).toBe(8);
  });

  it('lists the particle types that take options, as the vendored mcdoc and mcmeta do (ADR 0080 D9)', async () => {
    const symbols = parseVanillaMcdocSymbols(
      await readJson('../vendor/vanilla-mcdoc/symbols.json'),
    );
    const index = createSchemaIndex(symbols, { mcVersion: target.mcVersion });
    const registries = (await readJson('../vendor/mcmeta/registries.json')) as Record<
      string,
      string[]
    >;
    const facts = target.particles;
    expect(facts?.withOptions).toEqual([
      'minecraft:block',
      'minecraft:block_crumble',
      'minecraft:block_marker',
      'minecraft:bubble_column_up',
      'minecraft:current_down',
      'minecraft:dragon_breath',
      'minecraft:dust',
      'minecraft:dust_color_transition',
      'minecraft:dust_pillar',
      'minecraft:effect',
      'minecraft:entity_effect',
      'minecraft:falling_dust',
      'minecraft:flash',
      'minecraft:instant_effect',
      'minecraft:item',
      'minecraft:sculk_charge',
      'minecraft:shriek',
      'minecraft:tinted_leaves',
      'minecraft:trail',
      'minecraft:vibration',
    ]);
    // The dispatcher keys available in this version (`since`/`until` honoured), without the
    // `%none`/`%unknown` fallbacks, are exactly the types that take options.
    const keys = index
      .dispatcherKeys('minecraft:particle')
      .filter((key) => !key.startsWith('%'))
      .map((key) => `minecraft:${key}`);
    expect([...(facts?.withOptions ?? [])].sort()).toEqual(keys);
    for (const id of facts?.withOptions ?? []) {
      expect(registries.particle_type, id).toContain(id.slice('minecraft:'.length));
    }
    expect(facts?.descriptionFolder).toBe('particles');
    expect(facts?.textureFolder).toBe('particle');
  });

  it('sets the test world game rules and the world data folders (ADR 0084 D10)', async () => {
    const registries = (await readJson('../vendor/mcmeta/registries.json')) as Record<
      string,
      string[]
    >;
    const commands = (await readJson('../vendor/mcmeta/commands.json')) as {
      children: Record<string, { children?: Record<string, unknown> }>;
    };
    const facts = target.dev;
    expect(facts?.gameRules).toEqual({
      advanceTime: 'advance_time',
      advanceWeather: 'advance_weather',
      spawnMobs: 'spawn_mobs',
      keepInventory: 'keep_inventory',
    });
    for (const id of Object.values(facts?.gameRules ?? {})) {
      expect(registries.game_rule, id).toContain(id);
      expect(Object.keys(commands.children.gamerule?.children ?? {}), id).toContain(id);
    }
    // `RegistryDataLoader.WORLDGEN_REGISTRIES` and `DIMENSION_REGISTRIES` of 1.21.11, read by
    // calling the game with its Loom-cached jar (2026-12-16, B1375): 38 world registries plus
    // `dimension`, the world generation folders under this version's names.
    expect(facts?.worldDataFolders).toEqual([
      'banner_pattern',
      'cat_variant',
      'chat_type',
      'chicken_variant',
      'cow_variant',
      'damage_type',
      'dialog',
      'dimension',
      'dimension_type',
      'enchantment',
      'enchantment_provider',
      'frog_variant',
      'instrument',
      'jukebox_song',
      'painting_variant',
      'pig_variant',
      'test_environment',
      'test_instance',
      'timeline',
      'trial_spawner',
      'trim_material',
      'trim_pattern',
      'wolf_sound_variant',
      'wolf_variant',
      'worldgen/biome',
      'worldgen/configured_carver',
      'worldgen/configured_feature',
      'worldgen/density_function',
      'worldgen/flat_level_generator_preset',
      'worldgen/multi_noise_biome_source_parameter_list',
      'worldgen/noise',
      'worldgen/noise_settings',
      'worldgen/placed_feature',
      'worldgen/processor_list',
      'worldgen/structure',
      'worldgen/structure_set',
      'worldgen/template_pool',
      'worldgen/world_preset',
      'zombie_nautilus_variant',
    ]);
    for (const folder of facts?.worldDataFolders ?? []) {
      expect(Object.keys(registries), folder).toContain(folder);
    }
  });

  it('leaves out the control facts until measured in a 1.21.11 client (ADR 0088 D9)', () => {
    // B406's dump was taken in a running 26.3 client, whose keyboard codes are SDL scancodes;
    // 1.21.11 keys by GLFW codes. Key binds keep working without key names (B1375).
    expect(target.controls).toBeUndefined();
  });

  it('sets the vehicle facts of ADR 0090 D3 and D4', () => {
    expect(target.vehicles).toEqual({
      modes: ['ground', 'water', 'amphibious', 'air', 'hover'],
      maxSpeed: 3,
    });
  });

  it("lists vanilla's placed feature order per step (ADR 0097 D1)", async () => {
    const order = target.worldgen.vanillaFeatureOrder;
    expect(order).toBeDefined();
    if (order === undefined) return;
    expect(Object.keys(order)).toEqual([...target.worldgen.featureSteps]);
    const registries = (await readJson('../vendor/mcmeta/registries.json')) as Record<
      string,
      string[]
    >;
    const placed = new Set(registries['worldgen/placed_feature']);
    let total = 0;
    for (const [step, ids] of Object.entries(order)) {
      expect(new Set(ids).size, step).toBe(ids.length);
      for (const id of ids) {
        expect(id, step).toMatch(/^minecraft:/);
        expect(placed.has(id.slice('minecraft:'.length)), id).toBe(true);
      }
      total += ids.length;
    }
    expect(total).toBe(205);
    // Ores, then vegetation, where vanilla runs them; the vendored file names its source.
    expect(order.underground_ores?.[0]).toBe('minecraft:ore_dirt');
    expect(order.vegetal_decoration?.indexOf('minecraft:patch_pumpkin')).toBeLessThan(
      order.vegetal_decoration?.indexOf('minecraft:patch_sugar_cane') ?? -1,
    );
    const source = (await readJson('../vendor/worldgen/feature-order.json')).source as {
      ref: string;
    };
    expect(source.ref).toBe('1.21.11-summary');
  });

  it('sets the game kit facts B547 measured on 26.3, as 1.21.11 has them (ADR 0113 D8)', () => {
    expect(target.worlds).toEqual({
      // No `dimension_origin` on 1.21.11 (its vendored registry): a start island is refused.
      structurePlacements: ['minecraft:concentric_rings', 'minecraft:random_spread'],
      voidBiome: 'minecraft:the_void',
      floatingIslandsSettings: 'minecraft:floating_islands',
      // this version loads an empty `positions` list.
      fixedPlacementShape: { type: 'minecraft:fixed_placement', minPositions: 0 },
      firstJoinCriterion: 'minecraft:tick',
    });
    // B547 Y10's three, then B720 K1's three (plugin API 1.27.0).
    expect(target.scoreboard?.criteria).toEqual([
      'deathCount',
      'dummy',
      'health',
      'playerKillCount',
      'totalKillCount',
      'trigger',
    ]);
    expect(target.scoreboard?.displaySlots.slice(0, 3)).toEqual(['list', 'sidebar', 'below_name']);
    expect(target.scoreboard?.displaySlots).toHaveLength(19);
    expect(target.scoreboard?.renderTypes).toEqual(['integer', 'hearts']);
    expect(target.scoreboard?.numberFormats).toEqual(['blank', 'fixed', 'styled']);
    const forms = target.commands?.forms;
    // 49 game kit forms of 1.22.0, then the five Rules forms and 26 game kit lines of 1.26.0,
    // then the 37 lines of the community game types of 1.27.0, the 15 of batch 2 (1.33.0) and the
    // nine of batch 3 (1.34.0), then the 13 of the Rules' function route (1.43.0, B1098).
    expect(Object.keys(forms ?? {})).toHaveLength(154);
    expect(forms?.xp_add_levels).toBe('xp add <players> <amount> levels');
    expect(forms?.weather_for).toBe('weather <weather> <seconds>s');
    expect(forms?.set_fire).toBe('data merge entity <entities> {Fire:<ticks>s}');
    expect(forms?.teleport).toBe('tp <entities> <x> <y> <z>');
    expect(forms?.place_template).toBe(
      'place template <template> <x> <y> <z> [rotation] [mirror] [integrity] [seed]',
    );
    expect(forms?.worldborder_set_over_seconds).toBe('worldborder set <width> <seconds>s');
    expect(forms?.random_value).toBe('random value <min>..<max> [sequence]');
    // The inline item modifier keyed by `function` (26.x's `type`), and the team colour parser
    // `minecraft:color` (26.x's `minecraft:team_color`), both from 1.21.11's own data.
    expect(target.commands?.fragments?.lodestone_tracker_modifier).toMatch(
      /^\{function:"minecraft:set_components",/,
    );
    expect(target.commands?.argumentTypes?.team_colour).toEqual({ parser: 'minecraft:color' });
  });
  it("sets the community game types' data forms B1398 measured on a 1.21.11 server", () => {
    const forms = target.dataForms;
    // Every form 26.x has: each loaded and fired on a vanilla 1.21.11 server (B1398).
    expect(Object.keys(forms ?? {}).sort()).toEqual(
      [
        'consume_item_with_data',
        'dialog_choice_input',
        'dialog_choice_option',
        'dialog_command_button',
        'dialog_template_button',
        'entity_is_type',
        'player_has_advancement',
        'player_head_of_this',
        'player_hurt_by_team',
        'player_in_box',
        'player_interacted_with_tagged',
        'player_killed_by_projectile',
        'player_killed_entity',
      ].sort(),
    );
    const text = JSON.stringify(forms);
    // 1.21.11's shapes: conditions keyed by `condition`, entity predicates by field, a loot
    // entry's `functions` keyed by `function`.
    expect(text).not.toMatch(/"minecraft:(entity_type|type_specific\/player|nbt|team|location)":/);
    expect(forms?.entity_is_type).toEqual({
      condition: 'minecraft:entity_properties',
      entity: 'this',
      predicate: { type: '<entity_type>' },
    });
    // An advancement criterion's entity test is a list of conditions: a single condition would
    // be read as an empty entity predicate, which matches every entity.
    expect(forms?.player_killed_entity).toEqual({
      trigger: 'minecraft:player_killed_entity',
      conditions: { entity: ['<entity_condition>'] },
    });
    expect(forms?.player_head_of_this).toEqual({
      type: 'minecraft:item',
      name: 'minecraft:player_head',
      functions: [{ function: 'minecraft:fill_player_head', entity: 'this' }],
    });
    expect(forms?.player_hurt_by_team).toEqual({
      trigger: 'minecraft:entity_hurt_player',
      conditions: { damage: { source_entity: { team: '<team>' } } },
    });
  });
  it('gives the data forms to the game as B1398 measured them, through convertLowered', () => {
    const forms: Partial<Record<DataFormName, Json>> = target.dataForms ?? {};
    // Every form filled as the games fill it, in the files they go in.
    const fill = (value: Json, values: Readonly<Record<string, Json>>): Json => {
      if (typeof value === 'string') {
        const key = /^<([a-z0-9_]+)>$/.exec(value)?.[1];
        return key === undefined ? value : (values[key] as Json);
      }
      if (Array.isArray(value)) return value.map((item) => fill(item, values));
      if (typeof value === 'object' && value !== null) {
        return Object.fromEntries(
          Object.entries(value).map(([key, item]) => [key, fill(item, values)]),
        );
      }
      return value;
    };
    const form = (name: DataFormName, values: Readonly<Record<string, Json>> = {}): Json =>
      fill(forms[name] as Json, values);
    const zombie = form('entity_is_type', { entity_type: 'minecraft:zombie' });
    const guard = form('player_has_advancement', { advancements: { 'demo:story/root': true } });
    const advancement = (criterion: Json): Json => ({
      criteria: { c: criterion },
      rewards: { function: 'demo:fired' },
    });
    const criteria: Record<string, Json> = {
      kill: form('player_killed_entity', { entity_condition: zombie }),
      eat: form('consume_item_with_data', {
        item: 'minecraft:milk_bucket',
        custom_data: '{msm_heart:1b}',
      }),
      found: form('player_hurt_by_team', { team: 'demo.seek' }),
      talk: form('player_interacted_with_tagged', {
        player_condition: guard,
        entity_nbt: '{Tags:["demo.anna"]}',
      }),
      tower: form('player_in_box', {
        advancements: { 'demo:story/root': true },
        x: { min: 20, max: 23 },
        y: { min: -61, max: -55 },
        z: { min: 20, max: 23 },
      }),
    };
    const files: OutputFile[] = [
      ...Object.entries(criteria).map(([name, criterion]) => ({
        path: `data/demo/advancement/${name}.json`,
        layer: 'datapack' as const,
        contents: advancement(criterion),
      })),
      { path: 'data/demo/predicate/guard.json', layer: 'datapack', contents: guard },
      {
        path: 'data/demo/loot_table/head.json',
        layer: 'datapack',
        contents: {
          type: 'minecraft:command',
          pools: [{ rolls: 1, entries: [form('player_head_of_this')] }],
        },
      },
    ];
    const converted = target.convertLowered?.(files);
    expect(converted?.problems).toEqual([]);
    // Each is already in 1.21.11's shape, so the game gets it as written.
    expect(converted?.files.map((file) => file.contents)).toEqual(
      files.map((file) => file.contents),
    );
    // The projectile tag is written in the current formats' spelling (`#`): the conversion
    // gives the game the tag without it, the form B1398's server loaded and fired (with `#` a
    // 1.21.11 server refuses the file; a bare id is a damage kind in the current formats).
    const shot = target.convertLowered?.([
      {
        path: 'data/demo/advancement/shot.json',
        layer: 'datapack',
        contents: advancement(
          form('player_killed_by_projectile', { entity_condition: zombie, expected: true }),
        ),
      },
    ]);
    expect(shot?.problems).toEqual([]);
    expect(shot?.files[0]?.contents).toEqual(
      advancement({
        trigger: 'minecraft:player_killed_entity',
        conditions: {
          entity: [zombie],
          killing_blow: { tags: [{ id: 'minecraft:is_projectile', expected: true }] },
        },
      }),
    );
  });
  it('sets the dye colour values B619 measured (ADR 0121 D5; plugin API 1.25.0)', async () => {
    const dyes = target.dyes ?? {};
    // Keyed by the dye names, in the game's order.
    expect(Object.keys(dyes)).toEqual([...(target.blocks?.dyeColours ?? [])]);
    for (const value of Object.values(dyes)) expect(value).toMatch(/^#[0-9a-f]{6}$/);
    expect(dyes.white).toBe('#f9fffe');
    expect(dyes.black).toBe('#1d1d21');
    expect(dyes.red).toBe('#b02e26');
    // The spike's reading of 26.3's DyeColor (26.4 has no accessor and draws the same values).
    const spike = JSON.parse(
      await readFile(
        new URL('../../../../docs/reference/spikes/b619/results/client-26.3.json', import.meta.url),
        'utf8',
      ),
    ) as { 'dyes.textureDiffuseColor': Record<string, string> };
    const measured = Object.fromEntries(
      Object.entries(spike['dyes.textureDiffuseColor']).map(([name, hex]) => [
        name,
        hex.toLowerCase(),
      ]),
    );
    expect(dyes).toEqual(measured);
  });
});
